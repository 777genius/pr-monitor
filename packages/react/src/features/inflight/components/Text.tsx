import { Tooltip } from "@heroui/react";
import {
  type ComponentProps,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { OverlayContainer } from "react-aria";
import { useOverlayPosition } from "react-aria/useOverlayPosition";
import { useTooltip } from "react-aria/useTooltipTrigger";
import {
  TooltipContext,
  type TooltipTriggerState,
  TooltipTriggerStateContext,
  useSlottedContext,
} from "react-aria-components";
import { useBoardOverlayBoundary, useOpenUrl, usePrUrl } from "../lib/context.js";
import { tokens } from "../lib/text.js";
import { TextTip } from "./Tips.js";

type TriggerProps = Omit<ComponentProps<typeof Tooltip.Trigger>, "children">;

interface BoardTooltipSurfaceProps {
  children: ReactNode;
  state: TooltipTriggerState;
  targetRef: RefObject<Element | null>;
  id: string | undefined;
  onExited: () => void;
}

/** RAC Tooltip.Content does not forward boundaryElement to useOverlayPosition in 1.22.1. */
function BoardTooltipSurface({
  children,
  state,
  targetRef,
  id,
  onExited,
}: BoardTooltipSurfaceProps) {
  const boundary = useBoardOverlayBoundary();
  const overlayRef = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(true);
  const open = state.isOpen;
  const skipAnimation = state.shouldSkipAnimation;
  const { overlayProps, placement, triggerAnchorPoint } = useOverlayPosition({
    ...boundary,
    targetRef,
    overlayRef,
    placement: "top",
    offset: 3,
    isOpen: open,
    onClose: () => state.close(true),
  });
  const { tooltipProps } = useTooltip(id === undefined ? {} : { id }, state);
  const ready = placement !== null;

  useLayoutEffect(() => {
    const element = overlayRef.current;
    if (element === null) {
      return;
    }
    if (open) {
      element.style.removeProperty("opacity");
      if (!ready || !entering) {
        return;
      }
    }
    const finish = () => {
      if (open) {
        setEntering(false);
      } else {
        onExited();
      }
    };
    const animations = skipAnimation || !ready ? [] : element.getAnimations();
    if (animations.length === 0) {
      finish();
      return;
    }
    let current = true;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (current) {
        if (!open) {
          // HeroUI's exit keyframe has no fill; do not flash the final frame.
          element.style.opacity = "0";
        }
        finish();
      }
    });
    return () => {
      current = false;
    };
  }, [open, ready, entering, skipAnimation, onExited]);

  return (
    <div
      {...tooltipProps}
      ref={overlayRef}
      data-rac=""
      data-placement={placement ?? undefined}
      data-entering={open && ready && entering && !skipAnimation ? true : undefined}
      data-exiting={!open && !skipAnimation ? true : undefined}
      className="tooltip max-w-xl break-normal text-sm"
      style={
        {
          ...overlayProps.style,
          visibility: ready ? undefined : "hidden",
          "--trigger-anchor-point": triggerAnchorPoint
            ? `${triggerAnchorPoint.x}px ${triggerAnchorPoint.y}px`
            : undefined,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

/** Keep HeroUI's trigger state, aria-describedby and portal; replace only positioning. */
function BoardTooltipContent({ children }: { children: ReactNode }) {
  const state = useContext(TooltipTriggerStateContext);
  const trigger = useSlottedContext(TooltipContext);
  const open = state?.isOpen === true;
  const [retained, setRetained] = useState(false);
  useLayoutEffect(() => {
    if (open) {
      setRetained(true);
    }
  }, [open]);
  const onExited = useCallback(() => setRetained(false), []);
  if (state === null || trigger?.triggerRef === undefined || (!open && !retained)) {
    return null;
  }
  return (
    <OverlayContainer>
      <BoardTooltipSurface
        state={state}
        targetRef={trigger.triggerRef}
        id={"id" in trigger && typeof trigger.id === "string" ? trigger.id : undefined}
        onExited={onExited}
      >
        {children}
      </BoardTooltipSurface>
    </OverlayContainer>
  );
}

/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export function Hint({
  content,
  children,
  disabled = false,
  ...trigger
}: TriggerProps & { content: ReactNode; children?: ReactNode; disabled?: boolean }) {
  return (
    <Tooltip delay={200} closeDelay={0} isDisabled={disabled}>
      <Tooltip.Trigger {...trigger}>{children}</Tooltip.Trigger>
      <BoardTooltipContent>{content}</BoardTooltipContent>
    </Tooltip>
  );
}

/** Single-line text that reveals its full content on pointer or keyboard focus when cut. */
export function Truncate({ text, className = "" }: { text: string; className?: string }) {
  const id = useId();
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    // HeroUI owns the trigger ref used for focus and positioning; preserve that ref.
    const element = document.getElementById(id);
    if (element === null) {
      return;
    }
    const measure = () => {
      setCut(element.scrollWidth > element.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.ownerDocument.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      element.ownerDocument.fonts.removeEventListener("loadingdone", measure);
    };
  }, [id, text, className]);
  return (
    <Hint
      id={id}
      content={<TextTip text={text} />}
      disabled={!cut}
      className={`truncate ${className}`}
      onPointerEnter={(e: PointerEvent<HTMLDivElement>) => {
        setCut(e.currentTarget.scrollWidth > e.currentTarget.clientWidth);
      }}
    >
      {text}
    </Hint>
  );
}

/** Text with every "#1234" turned into a link to that PR. */
export function Linked({ text }: { text: string }) {
  return (
    <>
      {tokens(text, /(#\d+)/).map(({ part, at }) => {
        const m = /^#(\d+)$/.exec(part);
        return m ? <PrLink key={at} n={Number(m[1])} /> : <span key={at}>{part}</span>;
      })}
    </>
  );
}

/** Every PR number on the board opens that PR on GitHub. */
export function PrLink({ n, className = "" }: { n: number; className?: string }) {
  const url = usePrUrl();
  const openUrl = useOpenUrl();
  return (
    <a
      className={`pr-link num ${className}`}
      href={url(n)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openUrl(url(n));
      }}
    >
      #{n}
    </a>
  );
}

import { Tooltip } from "@heroui/react";
import {
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useState,
} from "react";
import { useBoardOverlayBoundary, useOpenUrl, usePrUrl } from "../lib/context.js";
import { tokens } from "../lib/text.js";
import { TextTip } from "./Tips.js";

type TriggerProps = Omit<ComponentProps<typeof Tooltip.Trigger>, "children">;

/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export function Hint({
  content,
  children,
  disabled = false,
  ...trigger
}: TriggerProps & { content: ReactNode; children?: ReactNode; disabled?: boolean }) {
  const boundary = useBoardOverlayBoundary();
  return (
    <Tooltip delay={200} closeDelay={0} isDisabled={disabled}>
      <Tooltip.Trigger {...trigger}>{children}</Tooltip.Trigger>
      <Tooltip.Content {...boundary} placement="top" className="max-w-xl break-normal text-sm">
        {content}
      </Tooltip.Content>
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

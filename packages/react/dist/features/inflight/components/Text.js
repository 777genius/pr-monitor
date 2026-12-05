import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Tooltip } from "@heroui/react";
import { useCallback, useContext, useId, useLayoutEffect, useRef, useState, } from "react";
import { OverlayContainer } from "react-aria";
import { useTooltip } from "react-aria/useTooltipTrigger";
import { useSlottedContext } from "react-aria-components";
// HeroUI's Tooltip.Trigger uses the Tooltip subpath. Consume the same React Aria
// context entrypoint so Vite cannot split the provider from its content consumer.
import { TooltipContext, TooltipTriggerStateContext, } from "react-aria-components/Tooltip";
import { useBoardTooltipPosition } from "../lib/board-tooltip-position.js";
import { useOpenUrl, usePrUrl } from "../lib/context.js";
import { tokens } from "../lib/text.js";
import { TextTip } from "./Tips.js";
function useTooltipAnimation(overlayRef, state, ready, onExited) {
    const [entering, setEntering] = useState(true);
    const open = state.isOpen;
    const skipAnimation = state.shouldSkipAnimation;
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
            }
            else {
                onExited();
            }
        };
        const animations = skipAnimation || !ready ? [] : element.getAnimations();
        if (animations.length === 0) {
            finish();
            return;
        }
        let current = true;
        const finishAnimations = async () => {
            await Promise.allSettled(animations.map((animation) => animation.finished));
            if (current) {
                if (!open) {
                    // HeroUI's exit keyframe has no fill; do not flash the final frame.
                    element.style.opacity = "0";
                }
                finish();
            }
        };
        void finishAnimations();
        return () => {
            current = false;
        };
    }, [open, ready, entering, skipAnimation, onExited]);
    return entering;
}
/** Preserve React Aria tooltip accessibility while using the board-bound positioner. */
function BoardTooltipSurface({ children, state, targetRef, id, onExited, }) {
    const overlayRef = useRef(null);
    const open = state.isOpen;
    const skipAnimation = state.shouldSkipAnimation;
    const position = useBoardTooltipPosition(open, targetRef, overlayRef);
    const { tooltipProps } = useTooltip(id === undefined ? {} : { id }, state);
    const ready = position !== null;
    const entering = useTooltipAnimation(overlayRef, state, ready, onExited);
    return (_jsx("div", { ...tooltipProps, ref: overlayRef, "data-rac": "", "data-placement": position?.placement, "data-entering": open && ready && entering && !skipAnimation ? true : undefined, "data-exiting": !open && !skipAnimation ? true : undefined, className: "tooltip max-w-xl break-normal text-sm", style: {
            position: "absolute",
            width: "max-content",
            left: position?.x ?? 0,
            top: position === null ? 0 : position.top,
            bottom: position?.bottom,
            zIndex: 100000,
            overflow: position?.overflow ?? "visible",
            visibility: ready ? undefined : "hidden",
            "--trigger-anchor-point": position?.anchor,
        }, children: children }));
}
/** Keep HeroUI's trigger state, aria-describedby and portal; replace only positioning. */
function BoardTooltipContent({ children }) {
    const state = useContext(TooltipTriggerStateContext);
    const trigger = useSlottedContext(TooltipContext);
    const open = state?.isOpen === true;
    const [retained, setRetained] = useState(false);
    useLayoutEffect(() => {
        if (open) {
            setRetained(true);
        }
    }, [open]);
    const onExited = useCallback(() => {
        setRetained(false);
    }, []);
    if (state === null || trigger?.triggerRef === undefined || (!open && !retained)) {
        return null;
    }
    return (_jsx(OverlayContainer, { children: _jsx(BoardTooltipSurface, { state: state, targetRef: trigger.triggerRef, id: "id" in trigger && typeof trigger.id === "string" ? trigger.id : undefined, onExited: onExited, children: children }) }));
}
/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export function Hint({ content, children, disabled = false, ...trigger }) {
    return (_jsxs(Tooltip, { delay: 200, closeDelay: 0, isDisabled: disabled, children: [_jsx(Tooltip.Trigger, { ...trigger, children: children }), _jsx(BoardTooltipContent, { children: content })] }));
}
/** Single-line text that reveals its full content on pointer or keyboard focus when cut. */
export function Truncate({ text, className = "" }) {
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
    return (_jsx(Hint, { id: id, content: _jsx(TextTip, { text: text }), disabled: !cut, className: `truncate ${className}`, onPointerEnter: (e) => {
            setCut(e.currentTarget.scrollWidth > e.currentTarget.clientWidth);
        }, children: text }));
}
/** Text with every "#1234" turned into a link to that PR. */
export function Linked({ text }) {
    return (_jsx(_Fragment, { children: tokens(text, /(#\d+)/).map(({ part, at }) => {
            const m = /^#(\d+)$/.exec(part);
            return m ? _jsx(PrLink, { n: Number(m[1]) }, at) : _jsx("span", { children: part }, at);
        }) }));
}
/** Every PR number on the board opens that PR on GitHub. */
export function PrLink({ n, className = "" }) {
    const url = usePrUrl();
    const openUrl = useOpenUrl();
    return (_jsxs("a", { className: `pr-link num ${className}`, href: url(n), target: "_blank", rel: "noreferrer", onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openUrl(url(n));
        }, children: ["#", n] }));
}
//# sourceMappingURL=Text.js.map
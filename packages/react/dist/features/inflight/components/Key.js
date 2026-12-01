import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Globe02Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { STAGE_FILL, STAGE_INK } from "../lib/stage.js";
import { meaning } from "../lib/key.js";
/** The mark itself, drawn small in the same style it has on the timeline. */
function Swatch({ mark }) {
    if (mark.kind === "stage") {
        const failed = mark.outcome === "failure";
        const cancelled = mark.outcome === "cancelled";
        return (_jsx("span", { className: `ksw-bar${failed ? " failed" : ""}${cancelled ? " cancelled" : ""}`, style: {
                background: cancelled
                    ? "transparent"
                    : failed
                        ? "var(--stage-failure)"
                        : STAGE_FILL[mark.stage],
            } }));
    }
    if (mark.kind === "projection") {
        return (_jsx("span", { className: "ksw-proj", style: { color: mark.overdue ? "var(--attention)" : STAGE_INK[mark.stage] } }));
    }
    if (mark.kind === "marker") {
        return _jsx("span", { className: `ksw-marker marker-${mark.marker}${mark.ok ? "" : " failed"}` });
    }
    if (mark.kind === "activity") {
        return _jsx("span", { className: "ksw-line" });
    }
    if (mark.kind === "local") {
        return _jsx("span", { className: `ksw-local${mark.failed ? " failed" : ""}` });
    }
    return (_jsx("span", { className: "ksw-deploy", children: _jsx(Globe02Icon, { size: 11 }) }));
}
/** The first row of every timeline tooltip: the mark and what it means. */
export function KeyRow({ mark }) {
    return (_jsxs("div", { className: "key-row", children: [_jsx("span", { className: "key-sw", children: _jsx(Swatch, { mark: mark }) }), _jsx("span", { className: "key-meaning", children: meaning(mark) })] }));
}
//# sourceMappingURL=Key.js.map
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { ApiIcon, AppleIcon, ChartLineData01Icon, DiscordIcon, Mic01Icon, SlackIcon, TelegramIcon, WhatsappIcon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { formatBytes, IMAGE_STATE_LABEL, imageState } from "../lib/images.js";
import { formatClock, ms } from "../lib/time.js";
const ICON = {
    api: ApiIcon,
    voice: Mic01Icon,
    discord: DiscordIcon,
    slack: SlackIcon,
    telegram: TelegramIcon,
    whatsapp: WhatsappIcon,
    imessage: AppleIcon,
    grafana: ChartLineData01Icon,
    generic: ApiIcon,
};
/** A tag the way people say it: the release tag as is, a commit sha cut to seven characters. */
const shortTag = (tag) => (/^[0-9a-f]{40}$/.test(tag) ? tag.slice(0, 7) : tag);
function ImageIcon({ kind }) {
    const Icon = ICON[kind];
    return (_jsx("span", { className: "image-icon", children: _jsx(Icon, { size: 14 }) }));
}
/** The images one master commit built: tag, when, how big, and whether production runs it now. */
export function BuiltImages({ builds, registry }) {
    return (_jsx("div", { className: "image-list", children: builds.map((b) => {
            const state = imageState(b, registry);
            return (_jsxs("div", { className: "image-row", children: [_jsx(ImageIcon, { kind: b.kind }), _jsx("span", { className: "image-name", children: b.label }), _jsx("span", { className: "image-tag num", children: shortTag(b.tag) }), _jsxs("span", { className: "image-meta num", children: [hasText(b.createdAt) ? `built ${formatClock(ms(b.createdAt))}` : "", hasNonZeroNumber(b.sizeBytes) ? ` · ${formatBytes(b.sizeBytes)}` : ""] }), _jsx("span", { className: `image-state s-${state}`, children: IMAGE_STATE_LABEL[state] })] }, b.repo));
        }) }));
}
/** Where the board learned what an image runs: the service saying so, or the registry's last deployed tag. */
const SOURCE_NOTE = {
    health: "reported by the service",
    registry: "per the registry",
};
/** What production runs right now, image by image, and how the board knows. */
export function LiveImages({ live }) {
    return (_jsx("div", { className: "image-list", children: live.map((l) => (_jsxs("div", { className: "image-row", children: [_jsx(ImageIcon, { kind: l.kind }), _jsx("span", { className: "image-name", children: l.label }), _jsx("span", { className: "image-tag num", children: hasText(l.tag)
                        ? shortTag(l.tag)
                        : hasText(l.commit)
                            ? l.commit.slice(0, 7)
                            : l.observationOnly === true
                                ? "identity unknown"
                                : "built before the window" }), _jsx("span", { className: "image-meta", children: SOURCE_NOTE[l.source] }), l.observationOnly === true ? (_jsx("span", { className: `image-state ${l.source === "health" && l.healthy === true && hasText(l.commit) ? "s-live" : l.healthy === false ? "s-down" : ""}`, children: l.status ?? "unknown" })) : l.healthy === false ? (_jsx("span", { className: "image-state s-down", children: l.status })) : (_jsx("span", { className: "image-state s-live", children: l.source === "health" ? (l.status ?? "running") : "deployed" }))] }, l.repo))) }));
}
//# sourceMappingURL=ImageList.js.map
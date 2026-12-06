import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export const panelStyle = {
    color: "var(--color-text, inherit)",
    fontFamily: "inherit",
    fontSize: 13,
    lineHeight: 1.5,
};
export const mutedStyle = { opacity: 0.72, fontSize: 12 };
export const border = "1px solid var(--color-border, rgba(127, 127, 127, 0.24))";
export const cellStyle = {
    textAlign: "left",
    padding: "9px 12px",
    borderBottom: border,
    verticalAlign: "top",
};
const toneColors = {
    neutral: "var(--color-text, inherit)",
    positive: "var(--pr-monitor-positive, #16834b)",
    warning: "var(--pr-monitor-warning, #b97605)",
    negative: "var(--pr-monitor-negative, #d34848)",
};
export function Badge({ children, tone = "neutral", }) {
    return (_jsx("span", { style: {
            display: "inline-block",
            padding: "2px 7px",
            border,
            borderRadius: 5,
            color: toneColors[tone],
            fontSize: 11,
            fontWeight: 600,
            boxSizing: "border-box",
            maxWidth: "100%",
            overflowWrap: "anywhere",
            whiteSpace: "normal",
        }, children: children }));
}
export function readableStatus(value) {
    return value.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase());
}
export function ExecutionBadge({ status, conclusion, historical = false, }) {
    const label = status === "completed" ? readableStatus(conclusion ?? "unknown") : readableStatus(status);
    const tone = historical
        ? "neutral"
        : status !== "completed"
            ? "neutral"
            : conclusion === "success"
                ? "positive"
                : conclusion === "failure" || conclusion === "timed_out" || conclusion === "startup_failure"
                    ? "negative"
                    : "warning";
    return _jsx(Badge, { tone: tone, children: label });
}
function safeGitHubUrl(value) {
    if (value === null) {
        return null;
    }
    try {
        const url = new URL(value);
        return url.protocol === "https:" &&
            url.hostname === "github.com" &&
            url.port === "" &&
            url.username === "" &&
            url.password === ""
            ? url.href
            : null;
    }
    catch {
        return null;
    }
}
export function GitHubLink({ url, children, onOpenUrl, }) {
    const href = safeGitHubUrl(url);
    if (href === null) {
        return _jsx("span", { children: children });
    }
    return (_jsx("a", { href: href, target: "_blank", rel: "noopener noreferrer", style: { color: "inherit", textUnderlineOffset: 3 }, onClick: onOpenUrl
            ? (event) => {
                event.preventDefault();
                onOpenUrl(href);
            }
            : undefined, children: children }));
}
export function Timestamp({ value }) {
    const timestamp = value === null ? Number.NaN : Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        return _jsx("span", { children: "Unknown" });
    }
    const iso = new Date(timestamp).toISOString();
    return _jsxs("time", { dateTime: iso, children: [iso.slice(0, 19).replace("T", " "), " UTC"] });
}
export function FailureNotice({ error }) {
    return (_jsxs("div", { role: "alert", style: { padding: "10px 12px", border, borderRadius: 6, margin: "8px 0" }, children: [_jsxs("strong", { children: [readableStatus(error.kind), "."] }), " ", error.message, error.retryAt !== null ? (_jsxs("div", { style: mutedStyle, children: ["Next permitted attempt: ", _jsx(Timestamp, { value: error.retryAt })] })) : null] }));
}
//# sourceMappingURL=presentation.js.map
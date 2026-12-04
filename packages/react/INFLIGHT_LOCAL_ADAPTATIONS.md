# Local adaptations to the pinned Inflight source

The upstream Inflight source remains pinned and attributed in `INFLIGHT_SOURCE_MANIFEST.json`. These narrow adaptations are kept separate from the upstream source mapping:

- `src/features/inflight/components/PanelCards.tsx`: display the observed token total alongside cost and context; distinguish transcript-derived active-turn, pending-tool, agent-response-pending and wait-for-user states. Labels deliberately do not claim that a local process is alive.
- `packages/core/src/features/pull-request-lifecycle/application/models/repository-board.ts`: define the bounded local-session projection contract, including per-branch activity, relative folder, redacted previews and nullable metrics.
- `packages/core/src/features/pull-request-lifecycle/application/inflight/repository-board-projection.ts`: admit sessions only for the exact registered worktree/tracking-commit match; retain sessions that visited another branch; clamp timestamps to the PR evidence window; omit absolute paths and invalid metrics.

The Inflight board stylesheet is stored with the other package styles outside the TypeScript source root and is copied into the distribution as the separate `@pr-monitor/react/inflight.css` public entrypoint; each host imports it once in its own renderer bundle. The board component does not create an implicit global CSS side effect. Fonts, Conductor and OpenCode image files are stored as package assets outside the TypeScript source root and copied into the same relative distribution layout. Image URLs resolve relative to the installed ESM module, so no host-specific image loader is required.

The Desktop host adapter owns filesystem access and secret redaction. The React package receives only the bounded projection. Unknown cost/token/context values remain `null`; no synthetic zero values or process-liveness claims are introduced.

## Native host and source qualification

The imported presentation is split into focused components and hooks to satisfy the repository's existing function, file-size and complexity gates. The split preserves element order, classes, keys and interaction handlers. Explicit nullable-value checks retain the upstream truthiness behavior. The Core projection and shared algorithms have the corresponding source adaptations recorded in their manifest.

The pinned HeroUI 3.2.8 browser stylesheet is parsed with PostCSS and bundled as `heroui-scoped.css`. It needs no consumer Tailwind compiler. Rules and themes live under `@scope (.inflight-board)`; keyframes, layers and global custom-property registrations are namespaced. React Aria portals mount inside the board's scope. The original Allo font and local icons are retained. The host's controls and document styles have independent ownership.

Original board styles follow HeroUI in the `inflight-board` cascade layer. A normal, scoped `all: revert-layer` boundary excludes the host's unlayered resets inside the board, including scrollbar pseudo-elements, while keeping the original theme, focus and component priorities. Inline layout and SVG presentation attributes retain their native priority; the boundary does not reset custom properties or change the host document. Compiled root selectors use `:scope`, local animation names are namespaced, and standard scrollbar properties reset to `auto` so the original 12px WebKit scrollbar determines the timeline viewport. Declaration lengths in `rem` resolve against the original 14px root, and both font slots use Allo; media-query units remain unchanged. Packed style contracts and paired native screenshots qualify separate parts of this boundary.

Functional HeroUI `:host(...)` conditions become `:scope:is(...)`, preserving valid selector lists and the board root's dark theme tokens. The six layout utilities used by the original dither canvases are included in the scoped package stylesheet, so the canvas no longer depends on a host Tailwind build. Tooltips and Display/dropdown popovers use the existing React Aria portal container as their collision boundary. The mounted root updates that provider once it exists; server rendering leaves the optional boundary absent. This keeps embedded overlays within their owning board without introducing a second root context or changing the original tooltip content.

Board preferences use the host project key. Replacing that key remounts the board state and retires the previous listeners and timers. An optional controlled clock supports deterministic replays; the normal display retains the original snapshot geometry and five-second freshness clock. Host session actions accept only opaque observed IDs and are optional; the host resolves and authorizes the registered session before navigation.

The unchanged original baseline resolves React and React DOM 19.3.1 from its frozen upstream lock. This package uses the host cohort's pinned React 19.2.5 and HeroUI 3.2.8. This is an explicit dependency adaptation; markup comparisons alone do not establish native visual parity. The paired Electron comparison uses the original frozen build as its independent baseline.

## Observed forecasts and focused keyboard dismissal

The optional board observation hook acknowledges only forecast rows intersecting the active visible board viewport. It shares the native GitHub freshness cutoff, retains the original snapshot geometry/effective clock, and emits bounded generation metadata and PR numbers at the original two-minute interval. The host recomputes predictions and owns persistence; the renderer cannot supply predicted endpoints. Hidden, inactive and stale boards do not emit samples. Observed accuracy remains distinct from replay/calibration.

Escape now dismisses an open run sheet when focus remains on its actual opening control. The window listener respects already-handled events, preserves the editable-field exclusion for ordinary navigation shortcuts, and retains original board shortcuts from focused buttons and links. Run sheet disposal restores focus to the connected opening element; element order and presentation markup are unchanged.

Truncated text is measured after layout and when its trigger resizes or fonts finish loading. Its tooltip is therefore enabled before the first keyboard focus, without requiring a prior pointer hover. The existing HeroUI trigger retains ownership of its focus and positioning refs, and the text, classes and element geometry remain unchanged. The native focus matrix checks this path and Escape dismissal.

The scoped `text-sm` utility preserves the original Tailwind unitless line-height ratio (`1.25 / 0.875`). Inheriting a fixed 17.5px line-height in the 13px tooltip body compressed multi-line content in the paired Electron receipts from run 47209656298. The original 14px root sizing, tooltip text, collision checks and visual thresholds are unchanged.

# Local adaptations to the pinned Inflight source

The upstream Inflight source remains pinned and attributed in `INFLIGHT_SOURCE_MANIFEST.json`. These narrow adaptations are kept separate from the upstream source mapping:

- `src/features/inflight/components/PanelCards.tsx`: display the observed token total alongside cost and context; distinguish transcript-derived active-turn, pending-tool, agent-response-pending and wait-for-user states. Labels deliberately do not claim that a local process is alive.
- `packages/core/src/features/pull-request-lifecycle/application/models/repository-board.ts`: define the bounded local-session projection contract, including per-branch activity, relative folder, redacted previews and nullable metrics.
- `packages/core/src/features/pull-request-lifecycle/application/inflight/repository-board-projection.ts`: admit sessions only for the exact registered worktree/tracking-commit match; retain sessions that visited another branch; clamp timestamps to the PR evidence window; omit absolute paths and invalid metrics.

The Inflight board stylesheet is stored with the other package styles outside the TypeScript source root and is copied into the distribution as the separate `@pr-monitor/react/inflight.css` public entrypoint; each host imports it once in its own renderer bundle. The board component does not create an implicit global CSS side effect. Fonts, Conductor and OpenCode image files are stored as package assets outside the TypeScript source root and copied into the same relative distribution layout. Image URLs resolve relative to the installed ESM module, so no host-specific image loader is required.

The Desktop host adapter owns filesystem access and secret redaction. The React package receives only the bounded projection. Unknown cost/token/context values remain `null`; no synthetic zero values or process-liveness claims are introduced.

# Agent instructions

Read [implementation plan](docs/plans/pr-monitor-implementation-plan.md), [architecture](docs/architecture/README.md), [organization engineering quality standard](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md), [FMS v1.1](https://github.com/agent-teams-ai/.github/blob/main/docs/architecture/feature-module-standard/v1.1.md), [repository admission](https://github.com/agent-teams-ai/.github/blob/main/docs/repository-admission.md), [Identity plan](https://github.com/agent-teams-ai/identity/blob/main/docs/plans/identity-service-implementation-plan.md) and [Get Modular CMS](https://github.com/agent-teams-ai/get-modular/blob/main/docs/architecture/common-assembly.md#consumer-module-standard).

Follow Clean Architecture, SOLID, DRY and feature ownership. TypeScript >=7.0.2 in maintained source, compiler and parser. Use exact compatible dependencies, strict checks, full FMS/CMS on first real modules and Engineering Foundation as dev-only. Never create empty scaffolding, weaken gates, claim unexecuted E2E or silently migrate a pinned standard. Do not refactor contributor-owned host code unnecessarily. Host owns credentials, sessions, permissions and UI navigation; PR Monitor core does not. Keep plans, executed evidence and accepted decisions distinct. Use Draft PR, independent approval before code merge, and verify remote commits.

## Native verification routes

Read the repository-owned profile in `architecture/foundation/feature-modules.json` and the current implementation plan before edits. The owner's continuation authorizes the bounded library implementation, a separate Agent Teams Electron integration PR, and a separate Review Router GitHub App/realtime integration PR. Desktop prefers an authenticated `gh` and otherwise offers a host-owned GitHub Device Flow without a new server. Review Router reuses its existing GitHub App. Follow each host's gates; production deployment and changes to live authorization registrations are separate actions.

- During edits, run `pnpm check:changed` for Foundation's changed-file route; this invokes the repository-owned gate rather than an ad hoc replacement.
- After a focused coherent change, run `pnpm check:fast` against freshly built source. It covers the declared architecture, type/lint/coverage checks and semantic tests.
- Before a code review or merge, run `pnpm check` for the complete build, static gates, tests, packed-artifact checks and formatting. A successful narrow command is not the full result.
- Run the owning host's native Electron and packaged checks for integration changes. Library HTTP fixtures or React server rendering alone do not establish Desktop E2E.

The released Foundation/Stack versions are selected explicitly in the manifests. Central organization registration is separate from these executable local gates; this public `777genius` repository must not claim automatic organization admission. Keep source pins and the current central compatibility limitation in the architecture record.

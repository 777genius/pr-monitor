---
id: plan.pr-monitor
status: implementation
approval: owner-continuation
created: 2026-11-28
revision: 11
---

# PR Monitor — implementation plan, revision 11

## Goal

Implement one reusable GitHub PR and Actions monitor, integrate it as a separate Agent Teams Electron feature and integrate Review Router through its existing GitHub App. The owner explicitly authorized implementation, host PRs, fixes, end-to-end verification and merge after successful gates. The later clarification requires authenticated `gh` first on Desktop, a separate serverless GitHub login fallback, and near-realtime Review Router updates.

Keep the product read-only. Show a project/repository PR list, current-head checks, recent workflow attempts/jobs, review history, independent CI/review/merge lanes, elapsed time, source freshness and failures. All-repository aggregation, ETA, GitLab, merge/retry operations and a generic plugin platform remain outside this bounded first version.

## Authority and reviewed sources

Follow Clean Architecture, SOLID, DRY, FMS v1.1 and the public Get Modular CMS. The [architecture register](../architecture/README.md) records immutable source revisions, released dependency versions, the adopted machine-readable profile and the central admission compatibility limitation. Identity is the reference for dependency direction and trust boundaries, not a new dependency or an SCM authorization provider.

The initial plan incorrectly treated Identity main as executable guidance, Review Router's canonical repository as unresolved, Desktop's sidebar as navigation, and repository-group scanning as supplying resolved Git identity. Source inspection corrected these assumptions. The actual consumers are `777genius/agent-teams-ai` and `777genius/review-router-ai`.

## Ownership

| Owner                | Feature                  | Responsibility                                                                          |
| -------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `@pr-monitor/core`   | `pull-request-lifecycle` | Read models, reader port, durations and pure lifecycle projection                       |
| `@pr-monitor/github` | `github-pull-requests`   | Validated bounded GitHub reads, API mapping and real static composition                 |
| `@pr-monitor/react`  | `timeline`               | Data/callback presentation, accessible list/history and parallel lanes                  |
| Agent Teams Desktop  | `pr-monitor`             | Project binding, CLI/device auth, main/preload IPC, navigation and polling              |
| Review Router        | `pr-monitor`             | Existing actor/repository authorization, App transport, durable invalidation and web UI |

Core has no runtime dependencies. Hosts call public package exports and share status rules. There is no Electron package, Review Router wrapper package, custom dependency container, new database, token service or new backend solely for this feature. Each real feature has only the layers it uses; executable ownership and import checks reject scaffolding that merely resembles the standard.

## Delivery sequence

| Phase | Concrete work                                                                       | Acceptance                                                                                                       |
| ----- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| P0    | Audit source, select released cohort, adopt actual FMS/CMS profile and native gates | Pinned sources; positive/negative architecture fixtures; all maintained source checked                           |
| P1    | Core projection and GitHub reader                                                   | Head/attempt/provider identity, incomplete data, authorization/rate/offline behavior and bounded requests        |
| P2    | React list/timeline and reusable composition                                        | Accessible SSR regressions; no UI token/fetch; real Get Modular wiring and clean packed consumer                 |
| P3    | Desktop feature and CLI/device login                                                | Host-native gates, isolated credentials and cancellation, actual Electron main/preload/renderer scenario         |
| P4    | Review Router feature and App realtime                                              | Actor/tenant/repository checks, verified webhook invalidation, actual SSE/browser refresh scenario               |
| P5    | Independent review, remote checks and PR delivery                                   | Review tied to final source; successful required CI; merge authorized code and verify resulting default branches |

P3 and P4 can proceed in parallel after the public package contract stabilizes. Ship the three tarballs as one source-identified cohort through existing host vendor conventions. Public npm publication is not necessary to consume the module. No public release is claimed while manifests remain `UNLICENSED`.

## Desktop implementation

Reuse the existing repository/worktree membership from `performScanWithWorktreeGrouping`. That scan intentionally skips remote identity resolution; resolve the selected registered path lazily through the existing `gitIdentityResolver`. Do not add another scanner or accept arbitrary renderer paths. Integrate through the host tab and pane mechanism; `Sidebar.tsx` is a task sidebar, not the application navigation contract.

The main process probes the active credential with `gh api --hostname github.com --method GET /user --jq '{id: .id}'` and validates the bounded durable user ID. This supports authenticated CLI versions predating the JSON auth-status option. Invoke the existing CLI execution/path helpers and use an allowlisted relative GET path for repository reads.

Revision 11 explicitly replaces the initial token-free transport design after review demonstrated an A→B→A account-switch race: checking identity before and after separate CLI processes cannot bind the intervening read. Before each repository GET, main obtains the current token with the official `gh auth token --hostname github.com`, validates `/user` under that exact token and requires the granted user ID. Both requests use the same private child-process `GH_TOKEN` binding. Keep the credential only for that bounded operation; never persist it, place it in argv/global environment, return it to the renderer, log it or retain it in the reader/cache. Disable inherited CLI tracing and replace secret-bearing subprocess errors. The existing consent, fixed-host/read-path restrictions and account/context cancellation remain required. This changes the draft's credential custody mechanism without broadening the user's GitHub grant.

GitHub CLI owns credential storage and refresh. Reacquire tokens on demand because refreshable CLI credentials may rotate or expire; environment tokens are not refreshed by `gh`. CLI 2.80 supports the needed token command and environment precedence. Do not use a stored token for another inactive account as fallback. Bind the reader/cache to the granted durable account ID and invalidate it on observed authorization or project context changes. See the [official token command](https://cli.github.com/manual/gh_auth_token), [environment contract](https://cli.github.com/manual/gh_help_environment) and [refreshable credential guidance](https://docs.github.com/en/github-cli/github-cli/authenticating-with-github-cli#using-expiring-refreshable-tokens).

If CLI authorization is unavailable, offer a separate GitHub Device Flow. A dedicated registered public Client ID is required; no client secret or new server is needed. Keep device codes, access tokens and refresh tokens in main. Expose only user-facing verification information and an opaque attempt ID. Honor provider polling intervals, `slow_down`, denial, expiry and cancellation. Reuse the host's encryption service in a separate credential-store instance inaccessible through the existing renderer credential API; refuse insecure storage.

An ordinary OAuth `repo` scope grants broader permissions than this module uses. UI and documentation must describe the actual grant and must not call that token read-only. A GitHub App Device Flow may use finer installation permissions, but it still needs an explicitly configured dedicated registration. Do not borrow `gh`'s Client ID or silently repurpose Review Router's App.

The repository monitor uses bounded polling, pauses while hidden, cancels obsolete reads and rejects stale selection responses. Both IPC and local HTTP reads preserve host repository authorization; HTTP cannot establish a native auth grant. Sender trust includes the expected top-frame URL/origin, not just a WebContents ID.

## Review Router implementation

Reuse the existing signed-in actor, workspace/repository visibility and installation-scoped Octokit factory. Human session identity alone never grants repository access. Recheck the allowed installation/repository on every read and while a browser stream remains connected. Never send an installation token or raw webhook payload to the browser.

The audited main branch has no existing dashboard PR SSE stream. Its App profiles already subscribe to relevant check/workflow events, but some event types are ignored before durable recording. Add a small typed extension after raw-body signature verification that records normalized monitor events through the existing webhook delivery owner. Keep supported event handling and delivery fencing intact; no new schema or event bus.

A feature-owned authenticated SSE endpoint observes processed durable records for the exact installation/repository and emits invalidation IDs. The planned two-second durable-record observation and thirty-second bounded API reconciliation are explicit latency/robustness choices, not a claim of a direct in-memory push bus. The browser invalidates only its matching query and refetches the shared reader snapshot. Reconnect and missed-event recovery must not broaden authorization.

## Correctness invariants

- One snapshot belongs to one repository, PR and head SHA. Recheck the PR head after loading; expose a changed head as stale.
- Preserve distinct workflow run IDs and check IDs. A newer attempt supersedes only the same run, never another run sharing a workflow definition.
- Treat CI, reviews and merge blockers independently. Observed green CI is not a branch-protection or merge-permission verdict.
- Do not turn unknown, partial, unavailable, skipped or neutral data into PASS.
- Use actual job/check execution timestamps. Workflow `updated_at` and commit-status posting time are not completion/execution timestamps.
- Keep historical data visibly stale after a failed refresh and freeze its running durations at `fetchedAt`.
- Bound pagination, expanded runs/attempts, request budgets, cache size, body size, timeouts and retries. Report truncation.
- Keep tokens, provider error bodies, authorization headers and raw App deliveries out of renderer DTOs and logs.

## Verification and seven passes

The [seven-pass record](../reviews/seven-pass-review-2026-11-28.md) distinguishes original planning self-review from actual implementation findings and regression coverage. Independent review is a separate gate; author passes are not independent approval.

`pnpm check` is the library's complete route: clean build, strict native TypeScript 7, typed lint, architecture/topology fixtures, full Foundation checks, semantic/HTTP/assembly/SSR tests, clean packed installation and formatting. Linux, Windows and macOS CI execute that same route. Source and emitted test inventories must agree; stale outputs cannot count as current tests.

Desktop qualification must exercise actual Electron main/preload/renderer in a disposable project using the host's `pnpm dev:mcp` workflow and its packaged/native gates. HTTP fixtures or React SSR alone are insufficient. Review Router qualification must prove signature and tenant isolation plus a delivered event causing the visible PR state to refresh through the real stream. Fixtures do not establish a production account grant or deployment.

CI queues and running jobs are waited to completion through normal mechanisms. A failed check is investigated and fixed. An owner action is reported only after independent code, review, documentation and verification have been exhausted.

## Current execution record

The package implementation and native local bootstrap exist. On source `6aeb6a479be4c7ed7dd10b7d51886a24e5c3567b`, the complete local `pnpm check` passed 39 semantic, loopback HTTP, real Get Modular and React SSR tests, all seven Foundation capabilities and the packed-consumer check. Review fixes reserve the final head request within the 100-request budget, preserve the latest cooldown deadline, measure relative limits after response receipt, validate calendar dates and distinguish malformed UTF-8 from network failures. Cleanup errors cannot hide an observed authorization or rate-limit status.

The later real browser scenario exposed a shared status badge overflowing its lane at a 900-pixel viewport. The small presentation correction bounds and wraps badge text without changing lane semantics. A browser containment assertion reproduces the prior defect. Native package builds, the native test-project compile and all 39 semantic tests passed on the correction through direct constituent commands; the complete wrapper was terminated under local memory pressure, so final full qualification remains required.

The initial Linux and macOS matrix jobs passed. Windows exposed checkout CRLF conversion of the raw FMS profile; `.gitattributes` now preserves LF without changing the recorded digest or gate. Remote qualification of the final source is still required; prior jobs and local checks do not certify a later changed tree.

The integrations are tracked in [Agent Teams Desktop PR #1320](https://github.com/777genius/agent-teams-ai/pull/1320) and [Review Router PR #1036](https://github.com/777genius/review-router-ai/pull/1036). Both are ready for normal CI. Each PR records its exact source, executed checks and remaining native qualification. Review Router's component browser proves signed invalidation, visible SSE updates, cooldown and revoked-access clearing; its separate actual Next/session/App/PostgreSQL 17 harness remains a distinct required qualification. The Desktop owner requires `Full qualification`; Review Router requires `Quality Gates` and `Dedicated Release Authority PG17 contract`, with up-to-date branches. No branch protection is changed for this work.

GitHub settings inspection found no dedicated Desktop login registration; the existing Review Router App has Device Flow disabled and remains untouched. Device protocol/storage tests and all other implementation proceed independently. A real fallback login requires a dedicated authorized registration and subsequent human consent; fixture credentials are never substituted for that registration.

The earlier 2,100–3,900 production-LOC estimate preceded the explicit Device Flow and realtime requirements. It is retained only as historical planning context. Prefer small feature-owned implementations and measure actual scope in each PR instead of using the estimate as a correctness claim.

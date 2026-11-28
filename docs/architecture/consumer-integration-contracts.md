# Consumer integration contracts — proposed

Status: proposed; this is a design contract, not a published package API.

## Keep the smallest public surface

```ts
type RepositoryKey = { provider: "github"; owner: string; repo: string };
type PullRequestKey = RepositoryKey & { number: number };
type SnapshotRequest = { repository: RepositoryKey; signal?: AbortSignal };

interface PullRequestReader {
  list(request: SnapshotRequest): Promise<readonly PullRequestSummary[]>;
  get(request: { pullRequest: PullRequestKey; signal?: AbortSignal }): Promise<PullRequestSnapshot>;
}
interface ReviewTimelineEnricher {
  events(request: { pullRequest: PullRequestKey; headSha: string }): Promise<readonly ReviewEvent[]>;
}
```

The types above are illustrative. Actual types, error unions and FMS-owned public exports must be qualified against the accepted Get Modular CMS before release. A renderer receives **serializable view models only**; `AbortSignal` is for host/service calls and never sent through Electron IPC.

## Consumer A: Agent Teams Desktop

- Existing `get-repository-groups` IPC and `projectScanner.scanWithWorktreeGrouping()` already own repository grouping. Do not re-scan all projects or duplicate repository identity.
- The **main process** detects and validates GitHub remotes, owns the credential provider, invokes GitHub adapter and returns minimal sanitized DTOs through an allowlisted, input-validated IPC bridge.
- The **preload** exposes only bounded read operations for the current project/repository; no generic GitHub proxy, arbitrary URL, token getter or shell command bridge.
- The **renderer** renders list/detail, status freshness and parallel CI/review/merge lanes, reusing current routing and design components. No Octokit, GitHub token, `gh` command or direct API call in renderer.
- Host chooses existing auth mechanisms first. `gh` credential access must be explicit and scoped; Device Flow is a future fallback, not a mandatory second login system.
- Feature is optional: missing GitHub remote, auth, or network must not prevent project opening or local Agent Teams functionality.

## Consumer B: Review Router

- Its backend supplies the already-authorized GitHub App installation-scoped reader and review-round enrichment. PR Monitor never mints or stores installation tokens.
- Existing webhook/reconciliation mechanisms own freshness and delivery. PR Monitor only projects normalized events and exposes UI callbacks.
- A user session alone does not confer access to an installation. Verify tenant/installation/repository membership at the host boundary before every read.
- No shared session, OAuth consent, or new Keycloak login flow is required to add this monitoring feature.

## Data and state guarantees

- `snapshotAt`, `headSha`, `runId`, `runAttempt` and source timestamp are explicit. UI must not combine an old head SHA's green CI with a new head.
- `queued`, `in_progress`, `completed` and conclusions `success`, `failure`, `cancelled`, `timed_out`, `neutral`, `skipped`, `action_required` remain distinct. Unknown is not pass.
- Review approvals may become stale after pushes; do not claim merge-ready from CI alone.
- Fetch errors are typed and recoverable: unauthorized, forbidden, not found, rate limited, offline, partial response and unknown.
- Durations use source timestamps, with explicit missing values; do not infer a prediction from wall-clock time.

## Get Modular adoption boundary

The **host** assembles `PullRequestReader`, optional `ReviewTimelineEnricher`, lifecycle projection and React presentation using the accepted static composition surface. `core` is independent of the framework and runtime, while package-level composition exports feature-owned groups. Avoid a custom container, service locator, lifecycle kernel or dynamic plugin system. Verify current published package contracts, exact pins and positive/negative CMS fixtures before any claim of compliance.

## Acceptance and negative cases

1. One source snapshot renders identically in Desktop and Review Router when review enrichment is absent.
2. Review Router adds review rounds without altering core GitHub DTO ownership.
3. Wrong repository or installation never leaks another repo's PRs.
4. Old SHA and rerun attempts remain distinguishable.
5. Revoked credential, offline and rate limit do not crash host UI or expose secrets.
6. Unknown and skipped checks never become a fabricated PASS.
7. No new dependency from core to Electron, React, Octokit, Identity, Keycloak or Get Modular.

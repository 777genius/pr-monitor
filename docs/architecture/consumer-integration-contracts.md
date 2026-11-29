# Consumer integration contracts

Status: implemented library API; host-specific qualification is recorded in each integration PR. Public types live in the package entrypoints and are the authority when a snippet omits fields.

## Reader and presentation boundary

```ts
interface PullRequestReader {
  readonly list: (request: {
    readonly repository: RepositoryKey;
    readonly page?: number;
    readonly signal?: AbortSignal;
  }) => Promise<ReaderResult<PullRequestPage>>;
  readonly get: (request: {
    readonly pullRequest: PullRequestKey;
    readonly signal?: AbortSignal;
  }) => Promise<ReaderResult<PullRequestSnapshot>>;
}
```

`PullRequestKey` contains `{ repository, number }`. `ReaderResult<T>` is `{ ok: true, value: T } | { ok: false, error: ReaderError }`. A list page contains `items`, `nextPage` and `fetchedAt`. A detail snapshot contains the PR, checks, workflow runs/attempts/jobs, reviews, provider merge observation, per-source coverage, `fetchedAt` and explicit issues.

The reader is host-side. `AbortSignal` stays in the host and is never serialized over Electron IPC. A renderer receives only the serializable result and supplies it to `PullRequestList` or `PullRequestTimeline`. The React components accept selection/navigation callbacks and an explicit clock; they do not obtain credentials or initiate reads.

Three connection modes share the same implementation:

1. Call `createGitHubReader` with a host-owned `GitHubTransport` such as CLI or existing Octokit.
2. Use `createFetchTransport` inside a trusted host with a host-owned token getter.
3. Bind `GitHubHost` in the public static Get Modular assembly and include `githubGroup`, rooting at `githubModule`.

The third mode is a real feature-owned declaration, contracts, module and group, verified with preparation, namespace, wiring, smoke and isolation tests. It does not force a container dependency into Core or create a parallel reader implementation. There is no unused review-enricher port; Review Router adds product-specific information in its own feature when needed.

## Agent Teams Desktop

The canonical host is [777genius/agent-teams-ai](https://github.com/777genius/agent-teams-ai). Integration belongs to `src/features/pr-monitor` with contracts, application coordination, main adapters/composition, preload and renderer. Shared shell files only register the feature, typed bridge and tab.

Repository grouping is already owned by `performScanWithWorktreeGrouping`, which does not resolve Git identity. Resolve only a selected registered worktree through `gitIdentityResolver`. Accept a host-owned project/worktree identifier, not an arbitrary filesystem path or GitHub URL from the renderer.

Prefer an already authenticated `gh` and use the host's runtime discovery and bounded CLI execution. Probe the active credential through a fixed GitHub `/user` GET that selects the durable numeric user ID. Before every repository GET, obtain the current credential with `gh auth token --hostname github.com`, validate `/user` with that exact credential and require the granted ID. Supply the same token to both CLI requests only through a private child-process `GH_TOKEN` environment. Separate before/after probes alone cannot prevent an A→B→A account-switch race; retain those probes as additional account/context fences.

GitHub CLI owns storage and refresh; main owns the short-lived credential binding for one request. Never persist CLI token output, cache it for a grant, expose it to the renderer, put it in argv/global environment or forward raw subprocess errors. Disable inherited authentication tracing. Reacquire on demand because current CLI credentials may expire or rotate; an environment token does not auto-refresh. This route supports CLI 2.80 without the newer JSON auth-status option and adds no GitHub permissions. Validate the exported `isGitHubReadPath` boundary and the authorized repository before retrieving a credential or executing a read. The [plan revision](../plans/pr-monitor-implementation-plan.md#desktop-implementation) records why the original token-free draft changed.

If necessary, a separate host Device Flow defaults to the existing Review Router App's public Client ID, following the owner's clarification recorded in the [implementation plan](../plans/pr-monitor-implementation-plan.md#desktop-implementation). A separate registration, client secret or new server is not required. Custom GitHub or OAuth registrations use paired Client ID and application-kind overrides and do not inherit the default installation link. The main process owns polling, expiry, refresh and a dedicated encrypted store. It returns a short verification code/URL and an opaque attempt handle, never the device code or tokens. Describe the actual App permissions or OAuth scope honestly: the module's GET-only behavior does not reduce the existing App's broader write grant or a classic OAuth token's granted write scope.

IPC is allowlisted and sender-validated against the intended top frame and exact renderer URL. The local HTTP counterpart is read-only and cannot grant consent; it reuses the host's loopback/origin policy. Readers are scoped to a grant, cancelled and discarded on changes, and never reused across accounts or project contexts. Polling pauses while hidden. Stale selection responses cannot overwrite a newer selection.

The host tab/pane system owns navigation. The task sidebar is not repurposed. Missing GitHub remote, auth or network produces a recoverable feature state without preventing other Desktop work.

## Review Router

The canonical host is [777genius/review-router-ai](https://github.com/777genius/review-router-ai). Its server supplies the existing signed-in actor and repository visibility checks, then obtains an installation-scoped client through its existing GitHub App factory. PR Monitor never mints or stores installation credentials.

Every read and stream is scoped to the actor's allowed workspace, installation and repository. Reconnection and long-lived streams must recheck access; an Identity session is not an installation grant. Build transport paths from validated identities, use the shared read-path policy and keep provider credentials/server internals out of returned errors.

The inspected host has durable verified webhook deliveries but no existing dashboard PR event stream. A narrow typed hook after signature verification records supported monitor events through that existing owner. The host's authenticated SSE endpoint observes durable processed records and sends only invalidation IDs. Browser updates invalidate the exact authorized repository query and use the same reader. Bounded reconciliation recovers missed events. The SDK has no realtime transport, event bus or persistence.

## Shared semantic guarantees

The same snapshot projects identically in both hosts. Head SHA, run ID and attempt are explicit; an old successful result cannot silently become a new head's CI. Current approvals refer to the current head, and changes requested remain distinct. Mergeability and branch policy are provider facts rather than deductions from CI.

Failures are discriminated: unauthorized, forbidden, not found, rate limited, offline, invalid response/request, aborted or unknown. Partial data is represented by coverage and issues, not a success-shaped empty list. Error messages are fixed and sanitized.

Cache lifetime never exceeds the host's grant lifetime. A new account/tenant/grant gets a new reader; cancellation prevents revoked or obsolete requests from winning a race. Requests are bounded and ETag cache entries are revalidated.

## Host acceptance cases

| Risk                                       | Required evidence                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| Cross-account, tenant or repository access | Negative authorization tests and cache/request cancellation                        |
| Old head or workflow attempt               | Shared semantic regressions plus visible host update                               |
| Missing, revoked, denied or expired auth   | Recoverable UI, no token in DTO/log, no unbounded retries                          |
| Skipped, neutral or incomplete CI          | No fabricated pass or merge-ready state                                            |
| Missed/reconnected Review Router event     | Scoped SSE invalidation and bounded reconciliation                                 |
| Packaging/API drift                        | Fresh three-package cohort installed through curated exports, native host checks   |
| UI boundary bypass                         | Actual Electron main/preload/renderer E2E; actual Review Router stream/browser E2E |

# PR Monitor

A reusable, read-only GitHub pull request and Actions timeline. CI, reviews and merge blockers remain separate observations. Hosts own repository authorization, credentials, navigation and refresh; the library owns validated snapshots and their presentation.

## Packages

| Package              | Responsibility                                                                               | Public entrypoints                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `@pr-monitor/core`   | Immutable read models, lifecycle projection and durations                                    | `@pr-monitor/core`                                                                  |
| `@pr-monitor/github` | Bounded GitHub reads, API validation, SHA/attempt correlation                                | `@pr-monitor/github`, `@pr-monitor/github/module`                                   |
| `@pr-monitor/react`  | Accessible PR list/timeline and original Inflight board, supplied through data and callbacks | `@pr-monitor/react`, `@pr-monitor/react/inflight`, `@pr-monitor/react/inflight.css` |

Core has no runtime dependencies. React presentation does not fetch, authenticate or poll. The GitHub adapter accepts a host transport, so the same reader can use Electron's authenticated `gh`, a host-owned token, or Review Router's existing GitHub App client. No new server is required by the packages.

## Connect a reader

```ts
import { createFetchTransport, createGitHubReader } from "@pr-monitor/github";

const reader = createGitHubReader({
  transport: createFetchTransport({
    getToken: () => hostCredentialStore.getGitHubToken(),
  }),
});

const repository = { provider: "github", owner: "777genius", repo: "pr-monitor" } as const;
const result = await reader.list({ repository });
if (result.ok) {
  renderPullRequests(result.value.items);
} else {
  showReadError(result.error);
}
```

`hostCredentialStore`, `renderPullRequests` and `showReadError` belong to your application. Run credential access in the trusted host, never the Electron renderer or a public browser bundle. Create a reader per authorization grant and discard it when the account, tenant, permissions or repository context changes. Pass an `AbortSignal` to cancel obsolete host requests.

For an existing transport, pass a `GitHubTransport` directly. It receives an allowlisted relative API path, headers and an optional signal, and returns `{ status, headers, body }`. The package exports `isGitHubReadPath` for a host that must validate the same path boundary without duplicating it. The host still checks that the caller is authorized for the requested repository.

For Get Modular, bind `GitHubHost` and assemble `githubGroup` with `githubModule` as the root. The feature owns its contracts, declaration, implementation and group; there is no custom container. The [executable composition examples](packages/github/tests/module/composition.test.ts) cover preparation, wiring, namespaces, transport replacement and rejection of a missing host binding.

## Render in a host

```tsx
import { PullRequestList, PullRequestTimeline } from "@pr-monitor/react";

<PullRequestList items={page.items} onSelect={selectPullRequest} />;
<PullRequestTimeline
  snapshot={snapshot}
  now={new Date().toISOString()}
  refreshing={refreshing}
  error={readError}
  onOpenUrl={openValidatedGitHubUrl}
/>;
```

The host supplies its clock, loading/error state, selection and navigation. Desktop uses bounded polling that pauses while hidden. Review Router owns its GitHub App webhook invalidation and browser update stream. The shared packages contain neither polling timers nor token storage.

### Render the original Inflight board

The original Inflight React board is a separate public entrypoint. Load its stylesheet once from the host renderer, then render the component with the validated snapshot and host-owned callbacks:

```tsx
import "@pr-monitor/react/inflight.css";
import { InflightBoard } from "@pr-monitor/react/inflight";
```

The host supplies the repository-scoped board snapshot, refresh state/action, project key and validated external-link action. The component does not authenticate, fetch GitHub data, access local files or own host polling. Importing the stylesheet separately keeps CSS loading explicit for Electron and Web hosts.

## Correctness and limits

- A snapshot belongs to one repository, PR and head SHA. A head change during loading is explicit and makes the observation stale.
- Independent workflow run IDs remain independent; only attempts of the same run supersede one another. Matrix jobs and recent previous attempts are retained within declared limits.
- Green CI describes the observed sources, not branch-protection approval or permission to merge. Neutral, skipped, unknown and incomplete sources do not become a fabricated pass.
- Job timestamps support queue/execution duration. Workflow `updated_at` is not a completion timestamp, and legacy commit-status timestamps are not execution times.
- Pagination, job expansion, total requests and cached responses are bounded. `createFetchTransport` also caps response bodies at 4 MiB and HTTP requests at 20 seconds. Hosts supplying custom transports or credential providers must enforce their own size and time limits. Truncation and unavailable sources are visible.
- A host can retain a historical snapshot after a transient refresh failure, with an explicit error and frozen running durations. Authorization loss requires clearing the host's private observations and recreating its reader when access is granted again.

The default reader expands up to three pages per source, four workflow runs and two attempts per run. Callers can choose documented bounded limits. GitHub.com is the supported provider/host in this version.

## Development and delivery

Use the Node version in `.node-version` and pnpm 11.25.0:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
```

The complete route builds clean outputs, runs native TypeScript 7 and typed lint, enforces FMS/CMS and dependency boundaries, executes semantic/HTTP/Get Modular/React tests, installs packed packages in a clean consumer, and checks formatting. CI runs the same route on Linux, Windows and macOS.

This repository is the source of an unpublished `0.2.0` package cohort. The shared Core and React packages import Inflight revision `55f9859add5a5e968b5af95940d7ab7524abef64`; the GitHub adapter supplies repository evidence through the shared contracts. The [source manifests and replay receipts](upstream/inflight/README.md) record the original files and integration changes. Agent Teams Desktop is the current Inflight consumer and consumes the three verified tarballs together through its existing vendor convention. Hosted Web adoption, GitLab support and a public package release remain outside this increment. Package manifests use `UNLICENSED` pending an explicit distribution-license decision.

- [Implementation plan and acceptance](docs/plans/pr-monitor-implementation-plan.md)
- [Architecture, source pins and adoption boundary](docs/architecture/README.md)
- [Desktop and Review Router integration contracts](docs/architecture/consumer-integration-contracts.md)
- [Seven implementation review passes](docs/reviews/seven-pass-review-2026-11-28.md)
- [Foundation bootstrap evidence](docs/reviews/foundation-bootstrap-review.md)
- [Agent instructions](AGENTS.md)

## Browser declaration compatibility

The Inflight browser entrypoint uses HeroUI 3.2.8 and React Aria Components 1.22.1. With the pinned native TypeScript compiler and `exactOptionalPropertyTypes`, these dependencies report TS2320 inside their published declarations (including `GroupProps`, `OverlayArrowProps`, and HeroUI variant interfaces). The browser build and mixed source graph therefore use `skipLibCheck`; source checking, exact optional properties, strict indexed access, typed lint, and packed-consumer checks remain enabled. The independent `tsconfig.node-quality.json` check retains `skipLibCheck: false` and NodeNext for Core, GitHub, the legacy React timeline and tooling. The Core/GitHub builds also retain strict declaration checking. Remove the browser compatibility setting after the pinned dependency declarations pass the same native compiler without it. No runtime dependency version or declaration shim is changed.

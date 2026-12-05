# Architecture register

Status: implementation authorized by the owner's continuation and Desktop/Review Router clarification on 2026-11-28. This record describes local adoption; it does not certify organization admission or a production release.

## Decisions

| Decision                            | Implementation consequence                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Read-only PR and Actions monitoring | No merge/retry APIs, generic GitHub proxy, new service, SDK persistence, ETA or plugin runtime                      |
| Three feature-owned packages        | `pull-request-lifecycle` in Core, `github-pull-requests` in GitHub, `timeline` in React                             |
| Host-owned authorization            | Electron main owns CLI/device credentials; Review Router server owns App installation credentials and tenant checks |
| Independent lifecycle lanes         | CI, review and merge blockers are projected independently from a SHA-bound snapshot                                 |
| Static Get Modular composition      | The GitHub feature owns its contracts/declaration/module/group; Core and React retain ordinary fixed dependencies   |
| Small host integrations             | Existing navigation, repository discovery, secure storage and GitHub App factories remain their owners              |
| Explicit incomplete observations    | Typed errors, coverage, truncation, freshness and cancellation remain public data                                   |

Dependencies point toward Core. Core imports no framework or infrastructure. GitHub implements Core's reader port using an injected transport. React renders Core's models and projections. Host adapters select transport and bind it through the actual Get Modular contracts. No host recreates status rules.

The public `@pr-monitor/github/module` export is optional for a direct factory consumer. Consumers using Get Modular receive the same reader implementation, not a second facade or a different lifecycle model. Cross-package access is through curated entrypoints, not source paths.

## Owner-approved Inflight target architecture — 2026-12-01

The decisions above describe the bounded initial 0.1.0 delivery. The owner has approved the following target for the Inflight evolution. It is an architectural direction, not a claim of completed integrations or permission to expand an active PR's implementation scope.

- **One original Inflight UI for Desktop and Web.** Maintain the upstream-pinned React board in the shared `@pr-monitor/react/inflight` entrypoint. Host shells may adapt navigation, authorization, layout boundaries and data availability, but must not fork the board, duplicate its behavior or replace the original visual design. Preserve the existing list/timeline entrypoint for current consumers and compatibility.
- **One lifecycle and forecasting engine.** Keep canonical PR/MR lifecycle evidence and the pure Inflight projection, DAG, forecast and backtest in Core. React and hosts consume those projections rather than maintaining competing calculations.
- **Independent SCM adapters.** Keep GitHub-specific API/transport/Actions semantics in the GitHub adapter. A future GitLab adapter maps merge requests, pipelines, jobs and merge trains into shared contracts; evolve the contracts incrementally when actual GitLab requirements demonstrate a need. Do not embed provider APIs or provider-specific authorization in the shared UI, and do not introduce speculative abstractions or a second backend. GitLab support is not delivered by the current GitHub-only cohort.
- **Host-owned data and authority.** Desktop uses its existing native CLI/Device Flow, IPC and project authorization. Web hosts use their existing server-side authorization and data adapters (including Review Router's existing GitHub App). Reuse the board and Core; never move host credentials or native filesystem access into browser presentation code. Web can provide server/runtime observations through the same bounded contracts.
- **Runtime-dependent agent evidence.** Worktree, session, token/cost/context and deployment/production observations are optional, host-authorized, scoped and freshness-aware. Provide only evidence available to the selected runtime. Missing or incomplete data is explicitly unavailable or partial, never a synthetic zero, successful state or process-liveness claim.
- **Upstream fidelity and verification.** Preserve pinned original source/asset provenance and keep integration patches narrowly scoped and traceable. Compare the original and embedded board using identical fixtures, fonts, viewport and clock; qualify interactions, incomplete data, parallel/retried jobs, forecast/backtest correctness and actual host E2E before claiming parity. Publish and consume only the same fully qualified Core/GitHub/React package cohort. Keep strict repository checks intact; verify the existing timeline continues to work.

Delivery boundary: [PR Monitor #3](https://github.com/777genius/pr-monitor/pull/3) and [Desktop #1327](https://github.com/777genius/agent-teams-ai/pull/1327) deliver the shared Inflight board and its Desktop consumer first. [Review Router #1036](https://github.com/777genius/review-router-ai/pull/1036) retains its existing baseline cohort and separate E2E scope. Hosted Web/Review Router Inflight adoption and GitLab support require separately scoped implementation and host/provider acceptance; they must reuse the shared UI and engine, not reimplement them.

## Local FMS and CMS adoption

The machine-readable authority is [feature-modules.json](../../architecture/foundation/feature-modules.json). It records production roots, real features, actual layers, test ownership, public surfaces and the GitHub composition boundary. It deliberately omits empty layer directories. The source dependency policy and generated topology enforce these boundaries; negative fixtures reject invalid imports, unowned source and orphan composition modules.

Engineering Foundation, FMS conformance and Stack Toolchain remain development dependencies. The Foundation registry, dev-only boundary, source-coverage scope, architecture, topology, strict native typecheck and typed lint are required gates. Maintained tests and tools are included in the repository's native TypeScript/lint scope. The test runner compares source and emitted inventories after a clean build.

The central organization's admission checker currently expects an older Stack/source-coverage contract than the released cohort used here. `centralAdmission` therefore remains `pending-checker-compatibility`. We keep the released local gates enabled and do not claim registration, suppress the mismatch or downgrade to the old compiler.

## Reviewed sources

| Source                                                                                                                           | Reviewed revision                          | Use                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------- |
| [Organization standard](https://github.com/agent-teams-ai/.github/tree/a9d0b5edc5a98337276a1f213dc8663fdb295beb)                 | `a9d0b5edc5a98337276a1f213dc8663fdb295beb` | Engineering quality, FMS v1.1 and admission                         |
| [Identity main](https://github.com/agent-teams-ai/identity/tree/51d19362a2085e84e086c3ff3192a0c3bb0f9da0)                        | `51d19362a2085e84e086c3ff3192a0c3bb0f9da0` | Plan and trust boundaries; main was still planning-only             |
| [Identity implementation PR](https://github.com/agent-teams-ai/identity/tree/4624f0cde026d18226da705896b4b1c944e730ce)           | `4624f0cde026d18226da705896b4b1c944e730ce` | Executable feature-profile/topology patterns, independently adapted |
| [Get Modular](https://github.com/agent-teams-ai/get-modular/tree/e5bed69b096949346b9c2ffeed24850f86abd406)                       | `e5bed69b096949346b9c2ffeed24850f86abd406` | Public static assembly and CMS                                      |
| [Engineering Foundation](https://github.com/agent-teams-ai/engineering-foundation/tree/4d61a25f867d617ec035535cb3fee3153de6071c) | `4d61a25f867d617ec035535cb3fee3153de6071c` | Released native gate behavior                                       |
| [Agent Teams Desktop](https://github.com/777genius/agent-teams-ai/tree/589e3cf5cf59fd8d1e3224e8ed6df8ebeaf1e65c)                 | `589e3cf5cf59fd8d1e3224e8ed6df8ebeaf1e65c` | Initial host integration baseline                                   |
| [Review Router](https://github.com/777genius/review-router-ai/tree/788c0f5b64057366abb72f3aad8a8fad7932e48f)                     | `788c0f5b64057366abb72f3aad8a8fad7932e48f` | Initial App/session/repository/webhook audit                        |

The FMS v1.1 document digest is `sha256:cfa088ef7396139554fe5e3bcc839271b23299c6b60c569a3a7f1cd7c9f0bc6c`. Get Modular's reviewed CMS digest is in the adoption profile. Moving upstream heads are not silently treated as the reviewed source.

## Qualified dependency cohort

| Component                                               | Exact selected version             |
| ------------------------------------------------------- | ---------------------------------- |
| Node / pnpm                                             | 24.22.3 / 11.25.0                  |
| Engineering Foundation / FMS package / Stack Toolchain  | 4.1.0 / 0.4.5 / 0.4.0              |
| Get Modular Core and Assembly / Conformance / Resources | 0.8.0 / 0.5.2 / 0.2.2              |
| Native TypeScript / Oxlint / typed lint backend / Oxfmt | 7.0.2 / 1.83.0 / 7.0.2001 / 0.74.0 |
| React and React DOM                                     | 19.2.5                             |

React 19.2.5 is the common host cohort: Review Router already uses it; Desktop receives the necessary patch upgrade from 19.2.4. This avoids duplicate React installations and satisfies the current Foundation exact-catalog peer policy. The lockfiles and actual host gates, not this table alone, establish compatibility.

## Operational boundaries

The reader cache belongs to one host authorization grant. A host discards the reader and aborts pending work on account, tenant, repository or grant changes. A cached ETag response is revalidated before use; an authorization failure clears cached source data. The library never treats a cached token or Identity sign-in as repository authorization.

### Opt-in immutable repository binding for Desktop Inflight

`GitHubReaderOptions.expectedRepositoryId` is an optional trusted host input, including through the existing `GitHubHost` Get Modular capability. The host obtains a repository node ID under the connected account before creating the grant, creates a fresh reader bound to that ID, and discards the reader on revocation or identity changes. The existing public repository-board reader with a one-call GraphQL budget can provide the connect witness; its inventory and detail coverage remain explicitly partial. No renderer-provided ID authorizes a read.

With the option present, every repository inventory response must carry the expected `repository.id` before any rows, details, CI or historical cache are admitted. A mismatch returns `invalid_request` and removes that board's retained state. Hosts must also check the returned board identity and current lease before local/runtime observation, production reads, persisted accuracy data or publication. Repository names continue to select the documented API route, but names alone never authorize the new repository-wide cache. The existing GraphQL repository object carries its node ID in the same response; no additional API operation, authentication service or undocumented immutable REST route is introduced.

`PullRequestSummary.repositoryId` is additive provenance from the same REST PR payload's `base.repo.node_id`. When the option is set, list items and the initial and final selected-PR responses require this identity. Existing consumers that omit the option retain the original behavior. An empty list does not establish repository identity and cannot serve as a connect witness.

This boundary does not claim atomic repository provenance for every pre-existing child REST check, status or review response. Those envelopes do not all carry a repository ID; separate before/after name probes cannot prove an intervening A→B→A replacement did not occur. The current increment binds the new board/cache boundary and the selected PR's own response identity without replacing the legacy provider. Regression tests cover rejection before child/detail reads, same-name replacement, final PR identity change, Get Modular propagation and historical-cache retirement. Their execution results and the host's grant-race/native qualification must be recorded separately from this design.

### Bounded shipping and production observations for Inflight

The additive `RepositoryBoardSnapshot.shipping` contract carries provider-attested default-branch runs, bounded positive commit ancestry and exact job-to-deployment relations. It does not infer shipping from a newer timestamp, a branch name or a successful generic workflow. A single default-branch push inventory page supplies candidates; this read is restricted to the observed default branch and every returned run must carry the granted repository node ID. The reader considers at most four candidate runs, reads at most one page of 100 jobs for each exact run attempt, and sends one fixed GraphQL batch. These optional reads occur after inventory, details, queue checks and stage history, using the existing total limits of 60 REST and 40 GraphQL requests. They reserve no additional slots and cannot reduce the established inventory or queue reserves. Budget exhaustion or absent proof remains explicit partial or unavailable coverage.

The fixed batch uses documented [WorkflowRun](https://docs.github.com/en/graphql/reference/actions#workflowrun), [CheckSuite and CheckRun](https://docs.github.com/en/graphql/reference/checks), [Commit history](https://docs.github.com/en/graphql/reference/commits) and [Deployment](https://docs.github.com/en/graphql/reference/deployments) fields. It verifies the run node and canonical URL, attempt, workflow identity, event, created time, state, repository node ID, default branch and exact commit in the same response. Each ancestry result is limited to 100 commits. Positive inclusion proves that a merged PR belongs to that build even when history is truncated; an absent merge commit remains unknown. Each REST [specific-attempt job](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt) must match a CheckRun node nested under that verified run, including repository, name, timestamps and result. A provider that exposes a different node type is left unmatched. Run and check identity never depend on the nullable 32-bit GraphQL `databaseId`; the workflow's bounded identifier is checked separately. Foreign repository identity is a terminal `invalid_request`, while malformed or incomplete optional proof cannot be published as a shipping relation.

The original Inflight `shippedBy`, shared-PR groups and prior-build history are populated only from admitted proof. A configured workflow or an unambiguous selected-environment deployment identifies the shipping workflow. An actual target deployment can select a later proven run when an earlier build never deployed that target; a genuine earlier target deployment is retained. Earlier non-deploying runs of that workflow become historical only with positive inclusion of their immutable heads. Replacing a cancelled run also requires that same workflow and positive inclusion. Independent workflow failures retain their current meaning. The shared pure `repositoryBoardProductionCommit` selector gives the host the same candidate used by projection and outcome scoring, with an exact default-branch merge fallback when shipping proof is absent. A deployment stage requires either exact CheckRun-to-Deployment evidence for the selected environment or the existing trusted workflow/job-name policy, bounded to the host's 25 distinct jobs. Successful deployment and successful health are separate observations: completed deployment may score an observed live forecast, but does not by itself assert that the commit is currently live. Missing, expired, unhealthy or rolled-back health remains visible. Outcome admission also requires the exact selected run, commit, included PR merge, environment, completed job and an actual successful report timestamp after that job started.

Production observation retains the existing single `registry` value and adds optional `registries`. Core deduplicates configured images and maps at most four into the original per-commit build arrays and live observations, retaining each image's digest, revision and manifest platforms. A failed or revision-unbound image cannot inherit healthy/current status from the selected target or a successful sibling. The host owns registry configuration, request limits, authorization and freshness. These DTO additions do not introduce a multi-environment engine, authentication flow, service or new publication channel.

The fixed fields have been checked against the official schema, and the REST Actions job/CheckRun node identity bridge has been observed on a public run. This is not an authenticated live GraphQL acceptance result. Maintained raw-reader and projection fixtures exercise the proof and unknown paths; exact-cohort CI, native Desktop, paired visual and packaged qualification remain separate acceptance evidence.

The SDK limits each detail read to 100 API requests, its cache to 96 responses, and source expansion to documented maximums. Fetch transport fixes the destination to `api.github.com`, uses GET, rejects redirects, times out after 20 seconds and caps successful bodies at 4 MiB. Hosts adding CLI or Octokit transports retain their own process/network limits and repository authorization checks.

The CI lane aggregates observed current-head checks and independent workflow runs. It is deliberately not a required-check policy engine. An old independent failed run may remain a failure even if another run of the same workflow passed; latest attempts supersede only their own run. Merge readiness is never inferred from this lane.

The repository currently distributes a verified local tarball cohort to its host PRs. Public registry publication, a distribution license and production deployment are separate decisions. No release or production authentication is implied by local fixtures or packed-consumer tests.

## Paradev implementation reference (2026-12-02; advisory)

[Central source-pinned research dossier](https://github.com/agent-teams-ai/engineering-research/blob/bac02d07ee3bce3a0b4b2efd318ce0510c9597e7/docs/competitors/competitor-watchlist.md#paradev-targeted-source-audit-2026-12-02) (PD-12/17). Study the integrated PR/diff/status/feedback UX and actionable attention. Preserve the read-only monitor boundary, host-owned actions and required Git protections, and existing Inflight upstream parity; no competing review engine or event feed is mandated.

Reference only: inspected source and documented claims, no executed competitor benchmark or adoption. Reconcile current owner evidence, existing contracts and counterexamples before considering a change; no new implementation is authorized by this link.

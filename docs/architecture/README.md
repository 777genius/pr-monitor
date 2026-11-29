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

The SDK limits each detail read to 100 API requests, its cache to 96 responses, and source expansion to documented maximums. Fetch transport fixes the destination to `api.github.com`, uses GET, rejects redirects, times out after 20 seconds and caps successful bodies at 4 MiB. Hosts adding CLI or Octokit transports retain their own process/network limits and repository authorization checks.

The CI lane aggregates observed current-head checks and independent workflow runs. It is deliberately not a required-check policy engine. An old independent failed run may remain a failure even if another run of the same workflow passed; latest attempts supersede only their own run. Merge readiness is never inferred from this lane.

The repository currently distributes a verified local tarball cohort to its host PRs. Public registry publication, a distribution license and production deployment are separate decisions. No release or production authentication is implied by local fixtures or packed-consumer tests.

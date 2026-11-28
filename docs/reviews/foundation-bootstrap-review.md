# Foundation bootstrap review — 2026-11-28

Status: reviewed working-tree configuration. This records the checked configuration and local evidence, not approval of a future PR head, remote CI run, release, or production deployment.

## Scope and conclusions

The bootstrap uses released Engineering Foundation 4.1.0, Feature Module Standard 0.4.5, Stack Toolchain 0.4.0, Get Modular Core/Assembly 0.8.0 and Conformance 0.5.2. Exact catalog pins and the generated pnpm lock preserve the installed dependency cohort. The initial bootstrap used React and React DOM 19.2.4, matching the then-selected Desktop host; the common-host follow-up below records the later cohort change. TypeScript is 7.0.2 in the qualified Stack installation; the canonical typecheck selected Stack's qualified TS7-based `tsrs` engine during this review.

Production package manifests contain no Foundation, FMS, Stack or conformance dependency. Core has no runtime dependencies. GitHub depends on Core and the actual Get Modular assembly/core packages. React depends on Core and declares the tested React peer. Development-only policy and the native Foundation assertions enforce the tooling boundary.

GitHub is the only assembly-bearing module. Its public module entrypoint exposes the feature-owned static group, the root module handle and contract descriptors. The root handle is a declared FMS composition surface because consumers must name it in `roots`; the feature group remains the module's owner. Core and React retain fixed ordinary dependencies without additional assembly wrappers.

## Mandatory CI route

The workflow runs `pnpm check` on Ubuntu, Windows and macOS. Each job installs the exact Node version from `.node-version`, pnpm 11.25.0, and the frozen lock with lifecycle scripts disabled. The route is a fresh clean build followed by static gates, semantic tests, an isolated packed-consumer installation and formatting. `check:fast` also rebuilds before running emitted tests.

The always-running aggregate `Required checks` succeeds only when the complete matrix succeeds. Matrix fail-fast and workflow cancellation are disabled. Repository branch protection and success of the eventual remote head remain separate facts to verify during PR delivery.

Action references were rechecked through the official repositories' `refs/tags/v6` on this date:

| Action                                                      | Immutable commit in CI                     |
| ----------------------------------------------------------- | ------------------------------------------ |
| [actions/checkout](https://github.com/actions/checkout)     | `d23441a48e516b6c34aea4fa41551a30e30af803` |
| [actions/setup-node](https://github.com/actions/setup-node) | `249970729cb0ef3589644e2896645e5dc5ba9c38` |

## Source and test coverage

The source topology is projected from the accepted FMS profile and checked against its SHA256, with a repository-wide census. Only `.test-build` and packed artifacts are declared excluded roots. Tools use an explicit development boundary; they are not hidden behind a broad excluded-root entry.

Foundation's quality execution governs production source. Maintained tests and tooling are additionally included in the native whole-repository typecheck and typed lint configuration. These scopes are distinct. Direct TypeScript 7.0.2 `--listFilesOnly` output and Oxlint 1.83.0 `--debug=files` output both included every one of the 46 maintained `.ts`/`.tsx` files present at this observation; neither comparison found a missing file. New files still need the required gates for the final head.

The test runner compares the complete source `*.test.ts`/`*.test.tsx` inventory against emitted `*.test.js` files before execution, requires tests for each package and propagates native failures or timeouts. The canonical build removes all previous `dist` and `.test-build` output first. This prevents a missing or removed test from silently using a stale emitted inventory. Running an emitted-test command alone after changing source is not a substitute for the canonical build route.

The packed-consumer check builds no alternate implementation. It packs the three real package outputs, installs them in a fresh temporary directory with exact React/React DOM, and executes a maintained, typechecked consumer through public exports. Explicit local tarball overrides resolve the still-unpublished internal cohort; otherwise pnpm correctly attempts to fetch nested Core from the registry. The consumer imports Core, GitHub, `@pr-monitor/github/module` and React, performs a read through an injected transport and renders React server markup. It does not establish Electron or Review Router E2E, registry publication, or authenticated production access.

## Executed local evidence

| Check                                     | Observed result                                           |
| ----------------------------------------- | --------------------------------------------------------- |
| Native toolchain doctor                   | Passed with the pinned compiler and lint/format tools     |
| Native typecheck                          | Passed                                                    |
| Tooling-only native typed lint            | Passed                                                    |
| FMS and declared CMS module layout        | Passed for all three packages                             |
| Architecture regression witnesses         | 6 passed, including rejected orphan CMS module            |
| Topology drift check                      | Passed                                                    |
| Foundation source-coverage scope          | Passed                                                    |
| Full Foundation check                     | All seven activated capabilities passed, zero diagnostics |
| Compiled semantic/HTTP/assembly/SSR tests | 30 passed, none skipped, after inventory hardening        |
| Clean packed-consumer installation        | Passed against the initial React/React DOM 19.2.4 cohort  |

Product source was still receiving final reviewed edits during this record. The final complete `pnpm check`, fresh tarball cohort and all native CI jobs must be rerun for the exact delivery head.

## Limits retained explicitly

The central organization admission checker currently expects an older Stack/source-coverage contract. The repository records `pending-checker-compatibility` and does not claim organization admission. Local released checks remain active; their rules were not downgraded for central compatibility.

Native Stack formatting checks its supported file families. Foundation's separate opt-in complete physical format-authority mechanism is not activated, so this review makes no all-file format-closure claim. Registry publication, licensing beyond the owner's current `UNLICENSED` choice, production credentials and production deployment are also outside this bootstrap evidence.

## Reviewed configuration fingerprints

These fingerprints identify the reviewed configuration observation; any subsequent change needs its owning gate and review.

| File                                                   | SHA256                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| `package.json`                                         | `e591a9c6b7e772e548e38507fc6287189b4b51a6c68d5198d19772a26658ceeb` |
| `.github/workflows/ci.yml`                             | `86044993248f373ec33a578407cd6b8b8efa7f6c555f3b1723c285d5948612af` |
| `tools/run-tests.ts`                                   | `55a920abb0b44fa06d6e6feeb46ebd852fdad7d1d0baa8e593997288a308fc48` |
| `tools/check-packed.ts`                                | `71e86501297d75bb7a77e2235f62f6e6aac8f3c62bbf4c23e8e34f01452074a3` |
| `architecture/foundation/feature-modules.json`         | `853cef165870771f2d02c1671149761803e73524f89607b1cacf6f764086e6ef` |
| `architecture/foundation/quality-source-topology.json` | `c7e78e2daa5646ca7fc7953af7742a4d9f3eb1ba4c5bf60cc0c5319f8058273e` |
| `toolchain.config.json`                                | `79dc7d2a50db7ce26174ed1b4c72dc38a87400848030ce7be6bb4399aa70a5e8` |

## Common-host cohort follow-up

After the owner explicitly included Review Router, the selected React/React DOM cohort changed from 19.2.4 to 19.2.5. Review Router already uses 19.2.5; Desktop receives the necessary patch update. A fresh clean packed-consumer installation and all 30 semantic/HTTP/assembly/SSR tests passed with 19.2.5. The earlier 19.2.4 observations above remain historical evidence, not the final selected cohort. The parent also reruns the complete native route before publishing the delivery head.

---
id: plan.pr-monitor
status: proposed
date: 2026-11-28
owner: 777genius/pr-monitor
revision: 7
---

# PR Monitor — implementation plan, revision 7

## Goal and boundaries

A reusable **read-only** GitHub PR / Actions timeline, first in **Agent Teams Desktop**, then **Review Router**. Project-specific list and PR detail first; all-repository view later. Show elapsed time, queue wait, job execution, review iterations, merge blockers, stale data and failures. Visual inspiration: Inflight; do not copy its code without verified licensing.

**No** new IAM, backend service, database, custom event bus, dynamic plugin platform, forecast ETA, GitLab adapter or merge/retry write operations in MVP. This repository is planning-only until native gates and actual source are added.

## Architecture authority

Read and follow:
- [Organization engineering standard](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md), [governance](https://github.com/agent-teams-ai/.github/blob/main/GOVERNANCE.md), [new repository admission](https://github.com/agent-teams-ai/.github/blob/main/docs/repository-admission.md), [FMS v1.1](https://github.com/agent-teams-ai/.github/blob/main/docs/architecture/feature-module-standard/v1.1.md).
- [Identity implementation plan](https://github.com/agent-teams-ai/identity/blob/main/docs/plans/identity-service-implementation-plan.md) and active Identity PRs: copy the **trust-boundary discipline**, not Identity's business model. Identity/Keycloak owns user authentication, products own SCM grants and sessions.
- [Get Modular CMS](https://github.com/agent-teams-ai/get-modular/blob/main/docs/architecture/common-assembly.md#consumer-module-standard), its public static composition contracts, [Engineering Foundation](https://github.com/agent-teams-ai/engineering-foundation) as dev-only. Refresh exact released package versions, pinned source heads, compatibility and admission before implementation.
- Audit actual Agent Teams frontend/main-process GitHub/auth/navigation code and Review Router GitHub App/review events before writing host adapters. **Adapt existing contributor-owned code, do not broadly refactor it.**

Repo is under `777genius`, not `agent-teams-ai`: explicitly adopt relevant organization policy locally; do not claim automatic inheritance or registration.

## Ownership and dependency direction

```text
Agent Teams renderer ─┐
                      ├─ host adapter → @pr-monitor/react → @pr-monitor/core
Review Router web ────┘                                  ↑
             GitHub App server / Desktop main → @pr-monitor/github
```

- `core`: feature `pull-request-lifecycle`; immutable snapshot/view model, durations, stage projection and semantic provider ports. No React, Electron, HTTP, Octokit, Get Modular or Identity dependencies.
- `github`: feature `github-pull-requests`; GitHub API mapping, bounded pagination, conditional fetches, rate limits, SHA and attempt correlation. No credential storage.
- `react`: feature `timeline`; accessible list, lanes and details; only data/callback props. No direct API or tokens.
- Host-owned integration: Desktop Electron main process, existing local credentials and navigation; Review Router existing GitHub App and review-event APIs. Do **not** create Electron/Review Router distribution packages without demonstrated reuse.

Full FMS v1.1, feature-owned public entrypoints, actual repository-local profile, topology fixtures, strict TS >=7.0.2 and Get Modular CMS static host composition are **implementation requirements**. No empty production packages to fake adoption. Engineering Foundation only for development/conformance. One shared lifecycle model, no duplicated status logic in hosts.

## Authorization and security

Desktop: recognize valid GitHub HTTPS/SSH remotes; use existing host credential integration or consented `gh auth`; Device Flow only if no suitable existing route. Check scopes/SSO; do not copy CLI tokens into a second store. Never put tokens in renderer, Zustand, URLs, logs or AI agent prompts. If app-owned credentials are necessary, use existing OS-secure host storage and verify safe Linux backend; refuse insecure fallback.

Review Router: existing installation access token server-side, scoped to permitted installations and repositories; no second end-user GitHub login solely for PR monitoring. Identity login does not imply GitHub repository permission. Read-only least privilege. Handle 401/403/404, revoked grants, secondary rate limits and offline.

## Data correctness and UX

CI, reviews and merge eligibility are overlapping facts, not one mutually exclusive state machine. Render parallel lanes. Correlate checks and workflow runs with **head SHA**, run ID and **attempt**; distinguish queued, running, completed and conclusions: success, failure, cancelled, timed_out, neutral, skipped, action_required. Skipped/neutral are **not** PASS by default. Never call a PR ready just because CI is green: approvals, branch protection, conflicts and merge queue matter.

Show queue duration, job execution duration and PR wall-clock age separately. Preserve timestamps and source freshness; show unknown/partial instead of fabricated ETA. Support pagination, reruns, matrix jobs and long-running workflows. Desktop: bounded polling/backoff and pause when hidden; Review Router: reuse existing webhook/SSE where available, reconcile after missed events. No authoritative central persistence in v1.

## Delivery sequence and gates

| Phase | Deliverable | Production LOC (estimate) | Evidence |
|---|---|---:|---|
| P0 | Source audit, owner ADR, exact stack/tooling pins, actual FMS/CMS profile and native bootstrap | 0–250 | Local architecture/admission checks, recorded source SHAs |
| P1 | Core lifecycle and GitHub adapter | 650–1,050 | Strict TS, contract fixtures, SHA/attempt/permission tests |
| P2 | React list, parallel timeline, detail panel | 600–1,000 | Accessibility, deterministic UI tests |
| P3 | Agent Teams project page, remote detection, auth reuse | 300–650 | Real packaged Windows/macOS E2E, offline and token isolation |
| P4 | Review Router GitHub App/review-round adapter | 300–650 | Installation scoping and review/webhook E2E |
| P5 | All-repository view, limits and release hardening | 250–500 | Large-repo, concurrency, rate-limit and cross-repo E2E |

**Production estimate:** 2,100–3,900 LOC; tests/tooling ~1,000–2,000 LOC, ±40% before consumer code audit. Complexity 6/10; confidence 5/10. No guarantee of these numbers.

## Seven rounds of adversarial self-review

1. **Scope:** cut generic observability platform and new backend; GitHub read-only.
2. **Identity:** separated human sign-in from SCM authorization and token custody.
3. **Modularity:** three real capability boundaries, static Get Modular composition; no empty packages or dynamic lifecycle.
4. **UX:** replaced misleading linear PR state with concurrent CI/review/merge lanes.
5. **Correctness:** introduced SHA/attempt correlation, queue timing and non-PASS skipped/neutral.
6. **Consumer compatibility:** keep existing Agent Teams and Review Router auth/UI; use narrow host adapters.
7. **Release discipline:** deferred GitLab, ETA, persistence and write APIs; added source audit, native gates, independent review and packaged E2E.

These are **seven author review passes**, not seven independent approvals or executed tests.

## Acceptance checklist and open questions

- Identify the actual Agent Teams desktop repo/branch and existing frontend extension points; verify Review Router installation permissions.
- Refresh source baselines and exact compatible public Get Modular / Foundation / FMS versions. Pin reviewed revisions and dependency lock.
- Obtain owner acceptance for ADRs; enforce full FMS/CMS with real production features and positive/negative fixtures.
- Validate GitHub remote parsing, missing/revoked scopes, offline, rate limits, stale SHA, reruns, skipped/neutral, merge blockers, matrix jobs, and multi-repo isolation.
- Run real native checks, integration tests and packaged Desktop E2E before calling code ready. Independent APPROVED required for code merge; CI queue is not failure.
- Maintain Draft PR until implementation scope is accepted; do not merge the planning PR without explicit owner review.

## Consumer source audit — 2026-11-28 (partial, verified)

- Canonical Desktop repository is **[777genius/agent-teams-ai](https://github.com/777genius/agent-teams-ai)** per its `AGENTS.md`; the app identifies as version `2.19.0`, Electron main entry `dist-electron/main/index.cjs`, `pnpm` development commands and Node `>=24.15.0 <25 || >=26 <27`. Respect its AGENTS/CLAUDE/critical guardrails and `pnpm dev:mcp` for UI qualification, not browser-mode shortcuts.
- Existing main-process IPC entry points include `src/main/ipc/projects.ts`, `src/main/ipc/handlers.ts`, `src/main/ipc/review.ts`, `src/main/ipc/extensions.ts`. These are **candidates for audit**, not proven extension contracts. No renderer-side token transport is authorized.
- Review Router canonical source is not yet verified: `agent-teams-ai/review-router-ai` was inaccessible via the current GitHub connection. Do not infer current GitHub App scopes or backend contract.
- This evidence does **not** establish local builds, packaged E2E or accepted FMS/CMS adoption. Next inspect specific IPC/preload/renderer navigation code and exact lock versions before editing Desktop.

## Desktop integration audit — verified source entrypoints

Read the current `777genius/agent-teams-ai` main source. `src/main/ipc/projects.ts` already registers `get-projects` and `get-repository-groups`, and its handler calls `projectScanner.scanWithWorktreeGrouping()`. Reuse this repository grouping; do not add a competing repository scanner. `src/preload/index.ts` and `src/preload/constants/ipcChannels.ts` are the bridge surfaces to inspect before exposing a read-only, validated PR-monitor IPC method. `src/renderer/App.tsx` and `src/renderer/components/layout/Sidebar.tsx` are navigation surfaces to inspect before adding the page. Existing `src/main/ipc/handlers.ts` controls handler registration; avoid direct renderer-to-GitHub API requests.

**Qualification caveat:** these are observed file paths and actual project IPC behavior, not an accepted host extension contract. Confirm branch freshness and tests before editing host code. Electron packaged E2E must use sandbox projects per Desktop `AGENTS.md`; the `pnpm dev:mcp` path is for development UI verification, not packaged release evidence.

### Minimal Desktop E2E acceptance scenario
1. Fixture repo with GitHub HTTPS remote and authorized read-only credential → project PR page appears and returns one PR with current SHA.
2. Equivalent SSH remote → same repo identity; non-GitHub remote → page hidden or unsupported state.
3. Workflow queued → running → success and separate review pending → green CI does not claim merge-ready.
4. Workflow rerun attempt 2 and updated PR head → historical attempt remains visible, old SHA is not presented as current.
5. Missing/revoked auth, rate limit, disconnected network → bounded failure/stale UI, no token in renderer logs or IPC payloads.
6. Windows and macOS packaged Electron E2E must verify the real main/preload/renderer boundary; simulated API tests alone do not qualify packaged E2E.

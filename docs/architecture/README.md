# Architecture register

**Status: proposed, not accepted ADRs.**

- D1: Read-only GitHub PR + Actions timeline. No new backend, database, ETA or write actions in v1.
- D2: Feature-owned `core` (domain projections and ports), `github` (transport mapping), `react` (presentation). No generic plugin runtime.
- D3: Host-owned credentials: Desktop existing `gh` / secure local integration; Review Router existing server-side GitHub App. Identity account is not an SCM grant.
- D4: CI, review and merge readiness are **parallel lanes**, not one linear PR status. Preserve head SHA and workflow attempt.
- D5: Get Modular static composition and full FMS v1.1 with repository-local adoption profile and executable gates at first real production implementation.
- D6: Agent Teams Desktop first, Review Router second. Adapt existing host-owned code; no sweeping refactor.

Before code, audit the current consumer repositories, pin exact reviewed source revisions, and obtain owner approval for product-specific ADRs.

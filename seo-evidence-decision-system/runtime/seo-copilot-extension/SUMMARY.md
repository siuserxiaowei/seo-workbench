# SEO Evidence Decision System: Summary

## What This Is

This Chrome extension and local Workbench form an evidence-led SEO component library. It turns local crawl results and user-authorized/imported SEO evidence into bounded decisions, tasks, reports, and verification records.

Its central rule is simple: unknown is not zero, healthy, indexed, ranked, or complete.

## Current Capability

- Local crawl: HTTP, robots, sitemap, canonical, and bounded JavaScript-rendered DOM capture.
- Data paths: GSC service-account setup/sync path and user imports for GSC, GA4/conversions, Semrush, SERP samples, logs, PageSpeed, and AI observations.
- Evidence controls: source/provenance boundaries, raw-versus-rendered separation, task proof requirements, verifier receipts, and outcome states that do not use causal language without an eligible controlled estimate.
- Workflow V2: one real Visibility Tree vertical slice. The other five trees explicitly return `not_applicable`; they are not presented as implemented.
- UI controls: no first-screen overall SEO score. Length and H1 signals are contextual observations, not search-engine rules.

## Data And MCP Boundary

There is currently no registered SEO MCP connector. The system must not claim live MCP access to Google Search Console, GA4, Semrush, AI providers, server logs, or SERP providers.

`POST /api/seo-data-capabilities/build` requires a host and derives available evidence from host-scoped Workbench records. Client-provided `availableSurfaces` cannot manufacture data availability. A configured connector is reported as `connector_ready_needs_collection`, not as collected provider data.

## Integrity Repairs In This Release

- V2 rejects hostless snapshots instead of mixing records from different sites.
- Imported/unverified site audits cannot create direct V2 access or noindex blockers.
- The verifier manifest is the only suite inventory; empty selections and unknown suites fail closed.
- The full command is `node scripts/run-verifiers.mjs --suite=all --include-privileged` and includes CLI-only verifiers.
- SQLite mirrors preserve V2 workflow, rule-evaluation, change-proposal, and UX-guard collections.
- Privileged verifier assertion failures remain failures; they are not automatically relabeled as local permission problems.
- The popup does not invent an offline verifier-suite fallback.

## Verification

At the time of this update, the current worktree passed:

```text
node verify-prd-v2.mjs
2029 PASS / 0 FAIL

node scripts/run-verifiers.mjs --suite=all --include-privileged
4818 PASS / 0 FAIL
```

These checks verify implementation contracts and local fixtures. They do not prove live indexing, rankings, clicks, revenue, backlinks, AI citations, or SEO outcomes.

## References

- Product and implementation plan: `PRD-seo-evidence-decision-system-v2.md`
- Research and rule ledgers: `references/seo-v2/`
- Installation and operational guidance: `README.md`

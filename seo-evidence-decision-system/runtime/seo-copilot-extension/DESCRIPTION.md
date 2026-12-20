# SEO Evidence Decision System: Description

## Purpose

SEO Evidence Decision System is an evidence-first SEO workbench and Chrome extension for reviewing a website without converting missing data into confident recommendations. It is designed for beginners, SEO operators, developers, experts, managers, and screen-reader users.

It separates four things that ordinary SEO checklists frequently blur:

1. A local observation from an inference.
2. A configured integration from collected evidence.
3. A proposed change from an approved application or external publication.
4. An observed metric change from a causal SEO outcome.

## Runtime Surface

The local Workbench provides bounded crawl and evidence processing for:

- HTTP response, headers, robots, sitemap, canonical, internal links, and local raw HTML.
- Chrome/CDP rendered-DOM capture with raw/rendered comparison and network-policy receipts.
- GSC readiness and a service-account collection path, plus import paths for GSC, GA4/conversions, Semrush, SERP evidence, logs, PageSpeed/CrUX, and dated AI observations.
- Task, proof, report, backup/restore, verifier-run, and outcome-validation records.

No existing endpoint grants target-site mutation, deployment, ranking guarantees, indexing guarantees, provider authentication, or publication permission.

## Data Contract

The data capability endpoint is:

```text
POST /api/seo-data-capabilities/build
```

It requires `host`, `site`, or `url`. It maps a registered problem category to required and optional evidence surfaces. The server, not the request body, determines available surfaces from host-scoped Workbench records. It distinguishes:

- `available`: corresponding local evidence is present under the current contract.
- `connector_ready_needs_collection`: a route is configured, but no usable evidence was collected.
- `needs_data`: no usable evidence exists.
- `not_configured`: no SEO MCP connector is registered in this runtime.

An imported GSC export can be a usable local imported artifact but does not prove provider identity, property ownership, completeness, or a live API response. A local crawl does not prove Google indexing or ranking.

## Workflow V2 Boundary

`POST /api/seo-workflow-tree/v2/build` creates a host-scoped V2 snapshot. It currently implements only a Visibility Tree vertical slice:

- Access
- Indexability and canonical
- Discovery
- Interpretation boundary
- Index-worthiness boundary

The Demand & Relevance, Experience & Conversion, Authority & Citation, Experiment & Outcome, and Governance & Research trees intentionally return `not_applicable` until evaluators are implemented. Imported/unverified crawl records remain `needs_data` for direct blocker decisions.

## Operational Commands

```bash
node verify-prd-v2.mjs
node scripts/run-verifiers.mjs --suite=all --include-privileged
```

The manifest currently registers 66 verifiers. `verify-prd-v2.mjs` and `verify-outcome-validation-v2.mjs` are CLI/CI-only; the normal Workbench suite inventory comes solely from `verifier-manifest.mjs`.

## Non-Claims

This project does not currently provide a live SEO MCP connector. It does not independently query Semrush, GA4, Google Search Console, AI Search, server logs, or a SERP provider just because a connector path exists. It does not claim that a technical repair has produced an SEO result without suitable follow-up evidence and, for causal language, an eligible controlled estimate.

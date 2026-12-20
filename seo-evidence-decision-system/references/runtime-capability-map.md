# SEO Runtime Capability Map

Review baseline: 2026-07-31. Re-audit the source and run current verifiers before relying on any row. This file records a dated source review, not a permanent capability claim.

## Capability States

```text
specified -> source_present -> exported -> wired_to_reachable_entrypoint
-> integration_fixture_verified -> runtime_verified -> production_observed
```

Never infer a later state from an earlier one. A focused verifier PASS covers only its named assertions on its bound source state.

## Reviewed State

| Area | Strongest supported state | Boundary to keep visible |
|---|---|---|
| Decision Record 2.3 schema, mode/summary validator, deterministic summary renderer and strict ISO time parser | `integration_fixture_verified` | It validates four mode contexts, all-material-decision summary coverage/counts, Chinese and English score-first/false-completeness guards, impossible calendar dates, SEO/operational/review/release priority separation, array/nested unknown preservation, ledger-backed high-risk artifacts, page/egress context, no public proxy, allowlisted inference adapters, and an externally pinned trust root for causal language. The renderer CLI executes the complete validator before restating summary fields; neither component authenticates source truth, collects site evidence, or proves SEO outcomes. |
| Decision Record 2.2 to 2.3 migration | `integration_fixture_verified` | The migrator preserves old decisions, requires explicit mode/context/summary facts, validates the final candidate, refuses approval injection, mode relabeling, invalid calendar dates, unsafe integers, source/facts aliases and existing output paths. No production records were discovered, migrated, or certified by these fixtures. |
| Evidence envelope and computation receipt validation | `integration_fixture_verified` | Artifact consistency and declared reviewer events do not prove source truth, identity, ranking, citation or causality. |
| Research source capture and adoption registry | `integration_fixture_verified` for offline source-hash, claim-schema, claim-digest, source/claim binding and maturity-proof rejection | Three redistributable OKF snapshots resolve to packaged source bytes. Seven SEJ/SEO ProCheck partial observations resolve only to packaged receipts binding URL, revision, access date and observed remote-body hash; the remote bodies are not bundled, so those receipts do not provide offline semantic re-review. Two additional OKF sources remain unavailable. All 39 claims are `under_review` with pending accuracy review; both adoptions remain `specified` with null evaluators and pending semantic review. Similar local modules and green general selftests do not upgrade them. |
| Conversion Insights thresholds | `integration_fixture_verified` for P2 investigation output | Session, zero-conversion and engagement thresholds do not prove a conversion problem or authorize CTA/copy/link changes. |
| Imported On Page Ideas | `integration_fixture_verified` for P2 proposal ceilings | Vendor priority remains provenance; it cannot authorize apply or prove effect. |
| Outcome Validation V2.1 | `integration_fixture_verified` for supplied-artifact gates | It validates supplied model artifacts in direct fixtures. The normal Workbench state shape does not yet provision a trusted evidence ledger or independently pinned attester registry, so the positive causal path is not production-reachable; fail closed below causal language. Neither component executes BSTS or DiD. |
| Crawler, Site Audit and Collector unknown preservation | `integration_fixture_verified` for reviewed fail-closed cases | Fixtures cover malformed/failed/empty/truncated sitemap, partial/capped crawl, graph coverage, locale failure, URL-only/blank-body rows, sitemap membership, unknown status and component consumers. This is not a production crawl receipt or complete crawler conformance claim. |
| Target-page JavaScript rendering through Site Crawl | `integration_fixture_verified` for the 2026-07-31 local fixture scope | The popup calls `POST /api/site-crawl` with bounded rendering; raw fetch and local Chrome/CDP use the same SEO-field parser, persist per-page hashes/browser/timestamps/final URL/main-document evidence and raw/rendered comparisons to JSON and SQLite, survive restart readback, and feed the Workflow Tree, report, popup and screen-reader summary. Site Audit readback, crawl completion, Workflow Tree, reports and capabilities consume the shared per-page truth audit; aggregate-only or internally inconsistent saved rows remain `needs_data`. Missing, failed, partial and not-requested measurements remain `null`, `unavailable`, `partial`, `not_requested` or `needs_data`; an observed delta is P2 manual review and creates no automatic repair task. This proves only the saved local-Chrome fixture scope, not Googlebot rendering, indexation, ranking, traffic, conversion, revenue or production-wide coverage. |
| Crawl/render network target policy and process lifecycle | `integration_fixture_verified` for enumerated URL/DNS classes, redirect/sitemap checks, CDP request interception and direct child close receipts | Production rejects non-HTTP(S), URL userinfo, localhost, loopback/private/link-local/metadata/multicast/reserved addresses and mixed public/private DNS unless an exact server-owned private-host allowlist applies. Chrome Script/Stylesheet/XHR/Fetch or Document requests rejected by policy make capture partial/unavailable rather than healthy. Entry targets, redirect hops, child sitemaps and final browser URLs are rechecked. DNS prechecks and CDP interception do **not** pin the raw HTTP or Chrome socket to a prevalidated IP, so complete DNS-rebinding closure is not proven. Direct Chrome and verifier Workbench children use bounded `SIGTERM -> SIGKILL -> close` confirmation, but an outer harness killed with `SIGKILL` cannot run in-process cleanup. |
| URL Inspection, URL Inventory, Sitemap Diagnostics, GSC readiness and Impact/Effort severity | `source_present` or mixed fixture coverage | Re-run the complete P0/P1 production-intent, affected-scope and denominator gate at every consumer. |
| Backlink import, alert and proof consumers | under audit | Full/partial snapshot semantics, stable link identity, alert reopening, proof binding, truncation disclosure and duplicate-confidence controls require current verification. |
| Verifier runner, proof attach and PRD Coverage | mixed integration fixture coverage | Current fixtures require nonzero assertions, current source-tree fingerprints and freshness, and reject failed proof attachment; production run history and unknown live-claim display still require a fresh release audit. |
| Target-site UX Guard, six-tree V2 API, governance collections, change state machine and independent apply/publish approvals | `specified` unless a current entrypoint receipt proves more | Do not describe these as running product capabilities. |
| Search ranking, indexation, traffic, AI citation, conversion and revenue outcomes | `awaiting_followup` unless separate later measurements exist | Task completion, deployment and technical PASS never establish these outcomes. |

## Release Check

- Freeze or hash the current source tree before a release verdict.
- Enumerate verifiers from a manifest and compare the manifest with disk.
- Require structured result schema, nonzero assertions, zero failures, source/dependency hashes and freshness.
- Run each verifier independently; preserve `passed`, `failed` and `indeterminate` rather than reducing everything to exit code.
- Treat incomplete, concurrently changing or unbound runs as `needs_data`.
- Keep the output statement scoped: tests verify declared fixture behavior, not production SEO effect.

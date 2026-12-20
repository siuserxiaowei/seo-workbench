# SEO Decision Contract

## Mode And Scope

Route the task before requesting fields:

- `target_site`: owned site, locale, page roles, conversion paths, evidence window and mutation authority.
- `tool_library`: repository, entrypoint, dependency/consumer chain, fixtures and verification scope; do not invent site observations or SEO impact.
- `research_ingestion`: fixed source revision, claim locator, license, egress, mechanism and forbidden extrapolations.
- `outcome_review`: intervention, primary metric, comparable windows, instrumentation, control/counterfactual, confounders and guardrails.

Only a genuine full-site audit runs all six trees. Focused modes run applicable trees plus Governance & Research and identify omitted branches without fabricating empty gates.

Decision Record `2.3` makes routing machine-verifiable. Every document carries `mode` and the corresponding `modeContext`. Tool-library and research records use `outcomeEvaluation.state=not_measured`, keep target-site mutation and SEO outcome outside scope, and cannot include target observations or changes. Outcome-review records require declared intervention, metric, windows, instrumentation, control/counterfactual, confounders and guardrails.

## Truth Table

| Collection | Value state | Strongest conclusion |
|---|---|---|
| `unavailable` | `unknown`, `value=null` | `needs_data` |
| `partial` | `observed_subset` or `unknown`, with coverage counts | scoped observation or `manual_review` |
| `available`, target scope incomplete | `observed_subset` | scoped observation |
| `available`, target scope complete | `observed` or `not_applicable` | bounded pass/action decision |

Never turn failed transport, empty body, missing row/column, blank cell, permission failure, truncated sitemap, incomplete graph, or failed locale target into zero, false, empty, pass, clean, healthy, no links, or no demand.

When a row mixes known and unknown metrics, store each field as `{state,value,unit,sourceRef,observedAt}`. `unknown` and `not_applicable` always use `value=null`; known sessions do not make blank conversions equal zero and do not authorize a zero-CVR task.

Transport, inventory, and graph completeness are separate. A successful page does not make a failed sitemap available; one successful row does not make a partial crawl clean; reaching `maxPages` does not prove zero orphans; and an unavailable hreflang target cannot prove a missing return tag. Sitemap evidence retains root/child request status, errors, parsed URL count, truncation, and expected/observed/failed child counts. Imported booleans are strict tri-state; blank, malformed, absent, and `unknown` stay null. URL-only imports remain unavailable until HTTP/body or declared equivalent evidence exists. Screen-reader summaries report needs-data coverage before any healthy verdict.

## Evidence Roles

- `observationRefs`: direct or imported target-site facts for the scope/window.
- `ruleSupportRefs`: protocol, official, research, model, heuristic, or vendor support.
- `implementationProofRefs`: source, export, wiring, integration and runtime receipts.
- `technicalVerificationRefs`: current technical postconditions.
- `outcomeMetricRefs`: later comparable search, UX or business measurements.

These roles are not interchangeable.

Decision Record `2.3` separates `seoImpactPriority`, `operationalPriority`, `reviewPriority`, and `releaseBlocking`. Connector/readiness/verifier urgency belongs to operations; approval urgency belongs to review; a release blocker needs a policy ID, block type, and evidence. None of these silently upgrades SEO impact.

## Severity

P0/P1 require production scope, direct observation, current time, affected count and denominator, credible impact, acceptance, validation and high confidence. `needs_data`, `manual_review`, inferred roles, vendor claims, local heuristics, and experiment hypotheses cannot create P0/P1 or blockers.

Imported severity and upstream task priority are untrusted. Re-evaluate them at every consumer; score aggregation, issue counts, Impact/Effort totals or a source task labelled P0 cannot bypass the contract. Data-readiness urgency is operational priority, not SEO impact priority.

## Runtime

```text
specified -> source_present -> exported -> wired_to_reachable_entrypoint
-> integration_fixture_verified -> runtime_verified -> production_observed
```

Runtime verification requires an entrypoint receipt, target evaluator, acceptance IDs, source hash, nonzero assertions, negative fixtures and zero failures. A PASS covers only its receipt.

Evidence verification is current only when its artifact resolves and the observed hash matches a binding over the current evidence ID, claim ID, canonical payload hash, source-snapshot hash and generation ID. An unresolved, duplicate, stale, rejected, pending or replayed artifact cannot upgrade a verification tier or close work.

For GSC, GA4, Semrush, and similar sources, keep `collectionState`, `evidenceTier`, `integrityStatus`, and `providerVerified` separate. A locally hash-bound user export is usable `imported_export` evidence, not a provider-authenticated response. A source label, familiar columns, `verified=true`, successful parser, or hash-shaped receipt cannot upgrade it to `provider_verified`; that requires the trusted runtime to resolve a current first-party/provider collection artifact with nonzero assertions and zero failures.

P0/P1 observations and active rules, blocked/release-policy evidence, technical PASS receipts, UX Guard artifacts, rollback plans, site-level new-page approvals and inference artifacts must resolve through their applicable registries and the integrity-checked ledger. A local Decision document cannot mint its own trusted attester or policy authority.

Network collection records connector/version, destination hosts, data categories, cookie/credential state, disclosure/consent, public-proxy use, and a bound request log. Public proxy egress is forbidden. Destination egress without disclosure, consent, and a resolvable request log is not accepted evidence.

## Whole-Page UX And Destructive Changes

Every visible proposal includes a whole-page utility brief: page job, audience, primary task, search-intent fit, first-viewport promise, primary CTA, navigation role, reading flow, visual density, mobile constraints, screen-reader path, UI-freeze state, user benefit, and UX cost. Reject score-only changes, CTA competition, mobile or screen-reader regression, and visible work while `uiFrozen=true`.

Visible, merge, noindex, delete, redirect, disavow, rewrite, and new-page decisions stay at `propose`/`patch_preview`. Require applicable evidence, before/after UX and accessibility review, separate apply/publish approvals, and prebuilt rollback.

Decision Records never carry apply/publish/rollback authority. Those actions require a distinct, proposal-hash-bound, scoped, expiring, single-use approval record from a configured trust source.

## Screen-Reader Summary

The structured `reportSummary` states collection state/window/coverage, strongest permitted conclusion, top risk or evidence gap, next action, separate apply/publish state, and every material decision ID. Its state and counts are checked against the complete decision set; it cannot select a convenient subset or wash unknown evidence into zero. Run `node scripts/render-report-summary.mjs <decision-file.json> --locale=zh-CN`. The CLI executes the complete Decision validator before rendering and emits those fields in that order as the first user-facing paragraph, followed by the bound decision IDs. It preserves null counts as unknown and uses strict ISO calendar windows. It must not start with a score or issue count, call partial evidence healthy/clean, or introduce approval, runtime, page-creation, blocker, or Outcome authority through prose.

Decision Record `2.2` input is not accepted directly by the `2.3` validator. Run `node scripts/migrate-decision-record.mjs <v2.2.json> --facts <facts.json> --out <v2.3.json>`. Migration never infers mode, locale, template, evidence window, UI state, outcome state, or approval from old decisions. It validates the final candidate with the complete `2.3` contract, rejects integers outside JavaScript's lossless range, refuses output aliases and existing destinations, and never overwrites the source or facts file. Missing, contradictory, invalid-calendar, or invalid-candidate facts return `needs_input` and produce no migrated output.

## Outcome

Technical PASS alone is `awaiting_followup`. Missing data is not `no_measurable_change`; that state requires a predeclared, passing equivalence test whose interval is wholly inside valid materiality bounds. Outcome directions require later comparable metrics. Causality additionally requires traceable implementation proof, source-bound predeclared definition and post-change outcome artifacts, direction consistency, a verified computation receipt, control/counterfactual, pre-period fit, diagnostics, interval, guardrails and confounder review.

Inferential outcomes require a reviewed versioned adapter from the local allowlist. Arbitrary method labels cannot produce `likely_improvement`, `regressed`, or `no_measurable_change`.

Consequential references use real SHA-256 digests; placeholders such as `sha256:madeup` are invalid. For causal language, every artifact must resolve through an integrity-checked evidence ledger. The receipt binds every declared input and the outcome, contains a passing nonzero assertion result, and uses an active independent computation verifier in an externally pinned attester registry and trust root. A self-written `verified=true`, human-looking actor string, document-supplied trust root, arbitrary evidence IDs, or a matching experiment ID is insufficient.

## Acceptance

- Unknown stays unknown.
- Partial never supports full-scope pass/zero/healthy.
- P0/P1 has direct production evidence and denominator.
- New pages remain disabled by default.
- Visible/destructive work remains proposal-only.
- Runtime claims do not skip evidence levels.
- Technical proof is not an SEO outcome.
- Prose summaries introduce no stronger claim than validated Decision Records.

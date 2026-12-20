# SEO Copilot Runtime Integration

> v2.6 local revision · 2026-12-20. The source import below describes the original snapshot. See [changes](../CHANGELOG-2.6.md) for local modifications and [verification](../TESTS-2.6.md) for the checks actually run.

This directory preserves the browser-extension and local Workbench runtime from `/Users/mac/Desktop/seo-evidence-decision-system-bade386.zip`, imported on 2026-08-04.

- Source archive SHA-256: `8d0f1ef69627228c682c4640bf34bc7583eb0700fe8f79da625d57f720fc6028`
- Imported path: `seo-copilot-extension/`
- Imported source files: 174
- The runtime is an implementation source for `tool_library` verification. It does not replace this Skill's Decision Record 2.3 schemas, research ledgers, approval controls, or fail-closed validators.

## Boundaries

The Chrome extension requests `<all_urls>` so it can inspect the user-selected active tab. Review its `manifest.json`, load it only in a dedicated development profile, and enable the local Workbench only with an explicit local token. Do not paste credentials into the popup or commit credentials, tokens, Workbench databases, captured production pages, screenshots, or generated reports.

The optional Google Search Console path accepts only a backend-held service-account key **path** and should remain disabled unless separately authorized. A local Chrome/CDP capture is local rendering evidence only: it cannot establish Googlebot behavior, indexing, ranking, traffic, conversion, revenue, or causality. The runtime produces proposals and evidence artifacts; it never grants apply, publish, deploy, redirect, noindex, merge, or delete authority.

## Verification

From `seo-copilot-extension/`, run the runtime's offline checks before using it:

```bash
node --check workbench-api.mjs
node --check popup.js
node verify-static.mjs
node verify-logic.mjs
```

Run the V2.5 governance checks from the parent Skill separately:

```bash
node scripts/selftest.mjs
node scripts/verify-migration.mjs
node scripts/validate-research-adoptions.mjs references/research-adoptions.json
node scripts/capture-research-sources.mjs references/research-adoptions.json
```

Any later runtime modification needs source review and a fresh verification receipt; the archive hash above applies only to the imported baseline.

## GLOBAL-02 Design Intelligence Adaptation

The runtime now adapts the Global 02 design-skill archive's collection architecture as a local `Design Intelligence` surface: source registry, access/policy classification, bounded queue planning, hash-only collection receipts, duplicate detection, license-evidence findings, and manual review state. The source is `/Users/mac/Desktop/GLOBAL-02-design-skills-backup-2026-07-23.zip`; it supplied workflow rules rather than a reusable website implementation, so no Global 02 site assets or proprietary UI were copied.

The UI uses the Workbench's existing accessible panel system, while the implementation remains local-first. It never executes the Global 02 runner, connects to its services, uses a logged-in browser, performs remote fetching, stores page bodies/screenshots/creative media, or turns a source registration into a design fact, license grant, SEO conclusion, or change permission. Public no-login metadata/deep-link rows may be planned only; actual collection needs explicit approval and a separately audited runner.

Verify the adaptation with:

```bash
node verify-design-intelligence.mjs
node scripts/run-verifiers.mjs --suite=quick
```

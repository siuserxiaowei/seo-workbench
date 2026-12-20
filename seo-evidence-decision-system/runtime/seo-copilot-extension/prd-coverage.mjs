import { latestVerifierResultByFile } from "./verifier-integrity.mjs";

const CLOSED_CAPABILITIES = [
  ["AITDK-style page audit", "DOM/raw HTML/robots/sitemap/canonical/hreflang/schema/images/links/page report", ["verify-static.mjs", "verify-logic.mjs"]],
  ["Accessibility / screen reader", "tab/tabpanel semantics, keyboard navigation, skip link, status announcements, top read-aloud action summary, copyable screen-reader summary, next-step focus controls, and report/Excel screen-reader action summary", ["verify-static.mjs", "verify-ui-closure.mjs", "verify-popup-runtime.mjs", "verify-browser-render.mjs", "verify-report-builder.mjs"]],
  ["UI closure / usable controls", "tab-panel parity, no duplicate ids, named buttons, referenced controls, labeled inputs, grouped workbench actions and no native prompt/confirm", ["verify-ui-closure.mjs"]],
  ["Popup runtime smoke", "full popup.js preview-mode execution with fake DOM, renderAudit, command finder, ARIA setup and no startup crash", ["verify-popup-runtime.mjs"]],
  ["Browser render smoke", "local Chrome headless renders popup.html, writes a screenshot artifact, checks runtime DOM, ARIA tabs, preview score, Workbench controls and no startup JS errors", ["verify-browser-render.mjs"]],
  ["Beginner workflow runbook", "ordered SEO workflow with copyable checklist", ["verify-static.mjs"]],
  ["Data readiness panel", "local DB-backed GSC, Semrush/Ahrefs, URL Inspection, SERP, AI Visibility, conversion, logs and PageSpeed readiness with copyable checklist, focus actions, data_readiness_setup task generation, Verification Center proof requirements, and no fake metrics", ["verify-static.mjs", "verify-logic.mjs", "verify-workbench-logic.mjs", "verify-workbench.mjs", "verify-popup-runtime.mjs", "verify-browser-render.mjs"]],
  ["CSV import diagnostics", "screen-reader friendly import failure diagnostics with row counts, placeholder/template rows, missing columns, next steps, copy action, safe local persistence without CSV text/secrets and Workbench command finder entry", ["verify-static.mjs"]],
  ["Workbench API", "local API, token, page audits, screenshots, reports, tasks, jobs, profiles", ["verify-workbench-logic.mjs", "verify-workbench.mjs"]],
  ["Local security diagnostics / Secret Vault", "localhost/token/default-token diagnostics plus AES-256-GCM local secret vault readiness, encrypted-at-rest storage, no browser secret prompt, no DB backup/export secret values", ["verify-static.mjs", "verify-secret-vault.mjs"]],
  ["Site data deletion", "host-scoped dry-run and confirmed local data deletion", ["verify-workbench-logic.mjs", "verify-static.mjs"]],
  ["Workbench DB backup / restore", "JSON backup export, restore dry-run, exact confirmation, merge de-dupe, replace guardrails", ["verify-workbench-logic.mjs", "verify-static.mjs"]],
  ["Site profile", "multi-site profiles and current-host matching", ["verify-site-profiles.mjs"]],
  ["Site audit / crawl", "bounded crawl, URL inventory, indexability, duplicate and technical tasks", ["verify-site-audit.mjs", "verify-site-crawler.mjs"]],
  ["URL Inspection CSV", "manual GSC inspection import, accepted exclusions, indexability tasks", ["verify-url-inspection.mjs"]],
  ["URL inventory / sitemap coverage", "crawl/Site Audit + URL Inspection evidence merge, sitemap gaps, accepted exclusions, URL tasks", ["verify-url-inventory.mjs", "verify-workbench-logic.mjs", "verify-report-builder.mjs"]],
  ["Target-page JavaScript rendering evidence", "bounded local Chrome capture with raw/rendered field comparison, per-page truth gates, JSON/SQLite persistence, restart readback, Chrome child-process lifecycle receipts, unknown preservation, network target policy, manual-review-only deltas, and no Googlebot or outcome overclaim", ["verify-javascript-renderer.mjs", "verify-chrome-cdp-lifecycle.mjs", "verify-rendering-truth-gates.mjs", "verify-network-target-policy.mjs", "verify-site-crawler.mjs", "verify-site-audit.mjs", "verify-workbench.mjs"]],
  ["Public sitemap diagnostics", "public XML sitemap parsing, sitemap index child URLs, sitemap 4xx/noindex/canonical tasks, reports", ["verify-sitemap-diagnostics.mjs", "verify-report-builder.mjs"]],
  ["Semrush CSV parsers", "Keyword Overview/Magic/Gap, Position Tracking, On Page Ideas, backlinks, AI visibility", ["verify-semrush-parsers.mjs"]],
  ["Keyword matrix", "keyword merge, intent, ranks, competitor URLs, landing tasks, filters, CSV, evidence", ["verify-keyword-matrix.mjs", "verify-static.mjs"]],
  ["Keyword structure map", "long-tail pattern mining, topic clusters, missing landing-page structures, structure tasks", ["verify-keyword-matrix.mjs", "verify-workbench-logic.mjs", "verify-static.mjs"]],
  ["Keyword Intelligence", "Keyword Overview/Magic imported keyword assets, questions, variations, modifiers, SERP features, trend and keyword opportunity tasks", ["verify-keyword-intelligence.mjs", "verify-report-builder.mjs", "verify-static.mjs"]],
  ["Content brief", "intent, outline, FAQ, schema, internal links, competitor/SERP evidence", ["verify-keyword-matrix.mjs", "verify-report-builder.mjs"]],
  ["Position tracking", "current/previous/difference, winners/losers/lost/new, recovery tasks", ["verify-position-tracking.mjs"]],
  ["On Page SEO Ideas", "idea aggregation, page tasks, UI, report and Excel", ["verify-on-page-ideas.mjs"]],
  ["Backlink Intelligence", "referring domains, anchor text, risk/disavow review, lost links, competitor outreach tasks", ["verify-backlink-intelligence.mjs", "verify-report-builder.mjs", "verify-static.mjs"]],
  ["AI Visibility Intelligence", "prompt observations, mention/citation gaps, competitor mentions, AI Overview rows, AI content tasks", ["verify-ai-visibility-intelligence.mjs", "verify-report-builder.mjs", "verify-static.mjs"]],
  ["GSC traffic insights", "verified rows only, CTR opportunity, ranking opportunity, cannibalization, lost clicks", ["verify-traffic-insights.mjs"]],
  ["GSC setup guide / OAuth readiness / service account readiness", "local GSC SQLite/CSV diagnostics, readonly OAuth readiness package, service-account backend-sync readiness panel, safe local key-path config, one-click GSC live proof run through network/key/list-sites/dry-run, GSC readiness setup tasks, Verification Center recognition, copyable list-sites/sync commands, runtime/browser/E2E evidence, and no OAuth/token/private-key/fake-click overclaim", ["verify-static.mjs", "verify-workbench-logic.mjs", "verify-workbench.mjs", "verify-gsc-service-account-sync.mjs", "verify-popup-runtime.mjs", "verify-browser-render.mjs", "verify-verification-center.mjs"]],
  ["Decay / freshness", "multi-snapshot GSC decay and freshness tasks with insufficient-data handling", ["verify-decay-freshness.mjs"]],
  ["Framework templates", "Next.js/Nuxt/WordPress/Shopify/static/generic guidance and reports", ["verify-framework-templates.mjs"]],
  ["Framework patch plan", "dry-run patch plan, PR body, integrity rules, no repo mutation", ["verify-framework-templates.mjs", "verify-static.mjs"]],
  ["Import wizard", "parser preview, required columns, sample rows, bad row blocking", ["verify-semrush-parsers.mjs", "verify-static.mjs"]],
  ["Evidence drawer", "row-level evidence and proof status", ["verify-static.mjs"]],
  ["External issue payloads / dry-run", "GitHub/Jira/Linear payloads and dry-run without external API calls", ["verify-static.mjs", "verify-workbench-logic.mjs"]],
  ["SQLite state / mirror", "optional SQLite state driver and relational mirror export", ["verify-workbench-logic.mjs", "verify-static.mjs"]],
  ["Competitor strategy", "missing/weak/untapped keywords, long-tail patterns, competitor pages", ["verify-competitor-strategy.mjs"]],
  ["Authority / AI visibility", "backlink risk, outreach opportunity, prompt mention/citation gaps", ["verify-authority-visibility.mjs"]],
  ["SERP evidence import", "SERP features, PAA, AI Overview presence, competitor URLs, brief enrichment", ["verify-serp-evidence.mjs"]],
  ["Conversion insights", "GA4/conversion CSV, high-traffic no-conversion tasks", ["verify-conversion-insights.mjs"]],
  ["Business Impact Forecast", "estimated click gain joined with imported conversion rate and user-provided/derived value proof; missing proof stays unavailable", ["verify-business-impact-forecast.mjs", "verify-report-builder.mjs", "verify-static.mjs"]],
  ["Outcome Validation V2", "seven-state outcome classification separates observation, uncertainty, non-causal inference, controlled causal estimates, regression, equivalence and awaiting evidence; point deltas and proof notes cannot claim improvement", ["verify-outcome-validation.mjs", "verify-report-builder.mjs", "verify-static.mjs"]],
  ["Log analysis", "server/CDN log CSV, Googlebot 4xx/5xx, crawl waste tasks", ["verify-log-analysis.mjs"]],
  ["Internal link graph", "orphan/deep/weak pages, anchor/source/target tasks", ["verify-internal-link-graph.mjs"]],
  ["PageSpeed / CWV", "PSI/CrUX/manual imports, CWV tasks, no fake CrUX", ["verify-pagespeed-insights.mjs"]],
  ["Content quality", "helpful content rubric, thin/template/intent/evidence risk", ["verify-content-quality.mjs"]],
  ["Evidence provenance / attestation", "claim-level source hashes, generation/verification separation, lifecycle review and deterministic computation receipts without a trust score", ["verify-evidence-trust.mjs"]],
  ["Impact / effort", "evidence-based impact/effort/confidence and business proof boundaries", ["verify-impact-effort.mjs"]],
  ["Entity / brand SEO", "organization/schema/sameAs/AI mention evidence checks", ["verify-entity-brand-seo.mjs"]],
  ["Local SEO", "local profile, NAP, LocalBusiness schema, city/service pages, review evidence, map-pack keyword evidence and local landing page cannibalization without live GBP/Maps claims", ["verify-local-seo.mjs"]],
  ["International SEO", "locale profile, hreflang, return tags, x-default, localized canonical, localized sitemap, mixed-language risk and cross-locale duplicate risk without live Google indexing or geo-SERP claims", ["verify-international-seo.mjs"]],
  ["Agent review", "multi-agent synthesis with inference labels", ["verify-agent-review.mjs"]],
  ["Alerts", "web-only alerts from ranking/GSC/site audit/proof/backlink/AI data", ["verify-alerts.mjs"]],
  ["Job Center / Change log", "job/snapshot history, failed job evidence, retry visibility, and workflow ledger that does not masquerade as outcome proof", ["verify-job-center.mjs", "verify-change-log.mjs"]],
  ["Schedule config", "web workbench daily/weekly config without system cron/OpenClaw notifications", ["verify-schedule-config.mjs"]],
  ["Reports", "Markdown, Excel XML, binary PDF base64, print HTML, task CSV, briefs, verification, and first-section screen-reader action summary", ["verify-report-builder.mjs"]],
  ["Export sensitivity warning", "pre-export warning, manifest, Sensitivity sheet, no secret export claims", ["verify-static.mjs", "verify-export-confirmation.mjs", "verify-report-builder.mjs"]],
  ["Verification center", "done missing proof, invalid verified, action items", ["verify-verification-center.mjs"]],
  ["PRD Coverage Center", "paginated capabilities, verifier files, latest run evidence, external limits, proof-gated PRD tasks, verifier proof attach, and external boundary proof attach", ["verify-prd-coverage.mjs", "verify-static.mjs", "verify-workbench-logic.mjs", "verify-workbench.mjs", "verify-popup-runtime.mjs", "verify-browser-render.mjs"]],
  ["Verifier Run Center", "web UI runs fixed allowlist verifier suites, stores PASS/FAIL/duration/log tail in the workbench DB and Change Log, labels result boundaries, and can convert PRD coverage action items into proof-gated tasks", ["verify-static.mjs", "verify-workbench-logic.mjs", "verify-workbench.mjs", "verify-popup-runtime.mjs", "verify-browser-render.mjs", "verify-prd-coverage.mjs"]],
  ["External Issue Live Connector", "GitHub/Jira/Linear dry-run, readiness, env-token validation, explicit CREATE EXTERNAL ISSUES confirmation, live-create route, Change Log, no secret echo, and no SEO outcome overclaim", ["verify-static.mjs", "verify-workbench-logic.mjs", "verify-workbench.mjs"]]
];

const EXTERNAL_LIMITS = [
  ["Google OAuth UI", "diagnostic closed; embedded OAuth UI not enabled", "needs OAuth app design, scopes, encrypted token storage and user approval"],
  ["OAuth refresh token encrypted storage", "encrypted vault foundation closed; embedded OAuth flow not enabled", "OAuth callback/live connectors must use the backend Secret Vault and still prove external authorization separately"],
  ["Google Request Indexing", "not automatable", "Google does not provide a general public Request Indexing API"],
  ["Semrush paid exports", "account-permission dependent", "cannot bypass Guru/Pro/export limits; only legal user-provided CSV is parsed"],
  ["Competitor real GSC clicks", "unavailable without permissions", "requires competitor-owned Search Console/GA4/server logs"],
  ["Live framework code patching", "patch plan closed; repo mutation disabled", "needs target repo, branch strategy, tests/CI and human review"],
  ["Fully relational primary DB", "JSON default plus optional SQLite state and mirror are closed", "full relational primary schema remains a migration project"]
];

function buildPrdCoverage({ exists = () => false, generatedAt = new Date().toISOString(), verifierRuns = [] } = {}) {
  const latestByFile = latestVerifierResultByFile(verifierRuns, { generatedAt });
  const capabilities = CLOSED_CAPABILITIES.map(([name, scope, verifiers]) => {
    const evidence = verifiers.map((file) => verifierEvidenceForFile(file, exists(file), latestByFile.get(file)));
    const verificationStatus = capabilityEvidenceStatus(evidence);
    return {
      name,
      declaredImplemented: true,
      status: "declared_implemented",
      verificationStatus,
      scope,
      verifiers,
      evidence,
      evidenceStatus: verificationStatus,
      latestRunAt: latestEvidenceTime(evidence)
    };
  });
  const externalLimits = EXTERNAL_LIMITS.map(([name, status, requirement]) => ({ name, status, requirement }));
  const missingVerifierFiles = capabilities.flatMap((item) => item.evidence.filter((row) => !row.exists).map((row) => row.file));
  const requiredFiles = Array.from(new Set(CLOSED_CAPABILITIES.flatMap(([, , verifiers]) => verifiers)));
  const latestEvidence = requiredFiles.map((file) => verifierEvidenceForFile(file, exists(file), latestByFile.get(file)));
  const latestPassedFiles = latestEvidence.filter((item) => item.runStatus === "passed").length;
  const latestFailedFiles = latestEvidence.filter((item) => item.runStatus === "failed").length;
  const latestLocalPermissionFiles = latestEvidence.filter((item) => item.runStatus === "local_permission_or_environment").length;
  const notRunFiles = latestEvidence.filter((item) => item.runStatus === "not_run").length;
  const indeterminateFiles = latestEvidence.filter((item) => item.runStatus === "indeterminate").length;
  const staleRunFiles = latestEvidence.filter((item) => item.runStatus === "stale_run").length;
  const implementationVerified = requiredFiles.length > 0
    && missingVerifierFiles.length === 0
    && latestPassedFiles === requiredFiles.length
    && latestFailedFiles === 0
    && latestLocalPermissionFiles === 0
    && notRunFiles === 0
    && indeterminateFiles === 0
    && staleRunFiles === 0;
  const verifiedCapabilities = capabilities.filter((item) => item.verificationStatus === "verified_by_latest_runs").length;
  const actionItems = buildPrdCoverageActionItems(capabilities, externalLimits);
  return {
    ok: implementationVerified,
    generatedAt,
    summary: {
      declaredCapabilities: capabilities.length,
      verifiedCapabilities,
      closed: null,
      externalLimits: externalLimits.length,
      missingVerifierFiles: Array.from(new Set(missingVerifierFiles)).length,
      liveClaims: null,
      liveClaimAuditStatus: "not_evaluated",
      implementationVerifierStatus: implementationVerified ? "verified_by_latest_runs" : "needs_latest_verifier_evidence"
    },
    verifierEvidence: {
      totalRequiredFiles: requiredFiles.length,
      latestPassedFiles,
      latestFailedFiles,
      latestLocalPermissionFiles,
      notRunFiles,
      indeterminateFiles,
      staleRunFiles,
      latestRunAt: latestEvidenceTime(latestEvidence),
      assertionCountUnit: "assertions",
      fileCountUnit: "files",
      note: "Run evidence comes from local Workbench verifierRuns history. PASS requires non-zero assertions plus current source hashes and freshness; file presence alone is not proof."
    },
    actionItems,
    capabilities,
    closed: capabilities,
    externalLimits,
    integrity: [
      "This coverage view lists implemented PRD capabilities, declared verifier files, and the latest local verifier run evidence when available.",
      "A verifier file being present is not treated as proof that it recently passed; runStatus=not_run means the file exists but no local run evidence was found.",
      "Legacy, zero-assertion, stale, or source-hash-mismatched runs remain indeterminate or stale and cannot close a capability.",
      "declaredImplemented is a product claim, verificationStatus is current evidence, and liveClaims remains null until a live-claim audit actually runs.",
      "External limits are shown explicitly and must not be represented as completed automation.",
      "No traffic, ranking, revenue, indexing, backlink or competitor click data is fabricated by this coverage view.",
      "A green coverage row is not a live outcome proof; run the verifier suite and inspect real data sources for current evidence."
    ]
  };
}

function buildPrdCoverageActionItems(closed = [], externalLimits = []) {
  const actions = [];
  closed.forEach((capability) => {
    const evidence = Array.isArray(capability.evidence) ? capability.evidence : [];
    const missing = evidence.filter((item) => item.runStatus === "missing_file");
    const failed = evidence.filter((item) => item.runStatus === "failed");
    const localPermission = evidence.filter((item) => item.runStatus === "local_permission_or_environment");
    const indeterminate = evidence.filter((item) => item.runStatus === "indeterminate");
    const stale = evidence.filter((item) => item.runStatus === "stale_run");
    const notRun = evidence.filter((item) => item.runStatus === "not_run");
    if (missing.length) {
      actions.push(prdAction(capability, "P0", "missing_verifier_file", `补齐 verifier 文件：${missing.map((item) => item.file).join(", ")}`, "Create or restore the missing verifier file, then run the PRD verifier suite."));
      return;
    }
    if (failed.length) {
      actions.push(prdAction(capability, "P0", "verifier_failed_latest_run", `修复失败 verifier：${failed.map((item) => item.file).join(", ")}`, failed.map((item) => item.failureNote || item.failureKind || item.file).filter(Boolean).join("; ") || "Inspect the latest verifier log tail in Verifier Run Center."));
      return;
    }
    if (localPermission.length) {
      actions.push(prdAction(capability, "P1", "local_permission_or_environment", `补本机权限/环境后重跑：${localPermission.map((item) => item.file).join(", ")}`, "This is not a product pass/fail by itself; rerun after localhost/Chrome/network permissions are available."));
      return;
    }
    if (stale.length) {
      actions.push(prdAction(capability, "P1", "verifier_stale_run", `源码或时效变化后重跑 verifier：${stale.map((item) => item.file).join(", ")}`, "The previous PASS is stale or no longer bound to the current source tree. Rerun before using it as implementation evidence."));
      return;
    }
    if (indeterminate.length) {
      actions.push(prdAction(capability, "P1", "verifier_indeterminate", `重新运行无效 verifier 证据：${indeterminate.map((item) => item.file).join(", ")}`, indeterminate.map((item) => item.failureNote || item.failureKind || item.file).filter(Boolean).join("; ") || "The latest result has no valid assertion/hash contract."));
      return;
    }
    if (notRun.length) {
      actions.push(prdAction(capability, "P1", "verifier_not_run", `运行 verifier 验证：${notRun.slice(0, 3).map((item) => item.file).join(", ")}${notRun.length > 3 ? "..." : ""}`, "Use Verifier Run Center or the README full verifier command. File presence alone is not proof."));
    }
  });
  externalLimits.forEach((item) => {
    actions.push({
      id: `prd_external_${slug(item.name)}`,
      priority: "Boundary",
      type: "external_dependency",
      capability: item.name,
      title: item.status,
      nextStep: item.requirement,
      evidenceStatus: "external_limit",
      source: "prd_external_limits"
    });
  });
  return actions.slice(0, 100);
}

function prdAction(capability, priority, type, title, nextStep) {
  return {
    id: `prd_${type}_${slug(capability.name)}`,
    priority,
    type,
    capability: capability.name,
    title,
    nextStep,
    evidenceStatus: capability.evidenceStatus || "",
    source: "prd_coverage"
  };
}

function slug(value) {
  return String(value || "item").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "item";
}

function verifierEvidenceForFile(file, exists, latest) {
  const base = {
    file,
    exists: Boolean(exists),
    runStatus: "not_run",
    latestRunId: "",
    latestRunAt: "",
    suite: "",
    passedAssertions: null,
    failedAssertions: null,
    totalAssertions: null,
    passCount: null,
    failCount: null,
    bindingStatus: "unknown",
    failureKind: "",
    failureNote: ""
  };
  if (!base.exists) return { ...base, runStatus: "missing_file" };
  if (!latest) return base;
  if (latest.resultStatus === "passed") {
    return {
      ...base,
      runStatus: "passed",
      latestRunId: latest.runId,
      latestRunAt: latest.finishedAt,
      suite: latest.suite,
      passedAssertions: latest.passedAssertions,
      failedAssertions: latest.failedAssertions,
      totalAssertions: latest.totalAssertions,
      passCount: latest.passedAssertions,
      failCount: latest.failedAssertions,
      bindingStatus: latest.bindingStatus
    };
  }
  return {
    ...base,
    runStatus: latest.resultStatus,
    latestRunId: latest.runId,
    latestRunAt: latest.finishedAt,
    suite: latest.suite,
    passedAssertions: latest.passedAssertions,
    failedAssertions: latest.failedAssertions,
    totalAssertions: latest.totalAssertions,
    passCount: latest.passedAssertions,
    failCount: latest.failedAssertions,
    bindingStatus: latest.bindingStatus,
    failureKind: latest.failureKind,
    failureNote: latest.failureNote
  };
}

function capabilityEvidenceStatus(evidence = []) {
  if (evidence.some((item) => item.runStatus === "missing_file")) return "missing_verifier_file";
  if (evidence.some((item) => item.runStatus === "failed")) return "verifier_failed_latest_run";
  if (evidence.some((item) => item.runStatus === "local_permission_or_environment")) return "local_permission_or_environment";
  if (evidence.some((item) => item.runStatus === "stale_run")) return "verifier_stale_run";
  if (evidence.some((item) => item.runStatus === "indeterminate")) return "verifier_indeterminate";
  if (evidence.some((item) => item.runStatus === "not_run")) return "verifier_files_present_run_missing";
  return "verified_by_latest_runs";
}

function latestEvidenceTime(evidence = []) {
  return evidence
    .map((item) => item.latestRunAt || "")
    .filter(Boolean)
    .sort(compareIso)
    .pop() || "";
}

function compareIso(a, b) {
  return String(a || "").localeCompare(String(b || ""));
}

export { buildPrdCoverage };

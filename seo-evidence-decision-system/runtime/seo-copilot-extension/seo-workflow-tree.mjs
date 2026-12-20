import { normalizeOutcomeValidationSnapshot } from "./outcome-validation.mjs";
import { isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";
import { buildRenderTruth } from "./render-truth.mjs";

const BEST_PRACTICE_SOURCES = [
  {
    id: "google_search_essentials",
    name: "Google Search Central / Search Essentials",
    sourceType: "official",
    url: "https://developers.google.com/search/docs/essentials",
    principles: ["crawlability", "indexability", "helpful_content", "structured_data", "policy_boundary"],
    summary: "Use Google-facing technical access, helpful content, clear links, and structured data as baseline gates."
  },
  {
    id: "google_helpful_content",
    name: "Google people-first content guidance",
    sourceType: "official",
    url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    principles: ["people_first_content", "original_evidence", "trust", "intent_satisfaction"],
    summary: "Content should satisfy real users with first-hand value, not exist only to attract search traffic."
  },
  {
    id: "google_large_site_quality",
    name: "Google large-site indexing and scaled-content pattern",
    sourceType: "official_pattern",
    url: "https://developers.google.com/search/docs/essentials/spam-policies",
    principles: ["crawl_budget", "sitemap_discovery", "scaled_content", "index_worthiness", "internal_links"],
    summary: "Technically crawlable URLs still need trust, internal links, and differentiated value before large-scale indexing is plausible."
  },
  {
    id: "semrush_workflow",
    name: "Semrush-style workflow",
    sourceType: "platform_pattern",
    url: "https://www.semrush.com/",
    principles: ["site_audit", "keyword_gap", "position_tracking", "on_page_ideas", "backlink_audit"],
    summary: "Operational SEO workflows commonly connect audit, keywords, competitors, rankings, links, and tasks."
  },
  {
    id: "ahrefs_workflow",
    name: "Ahrefs-style workflow",
    sourceType: "platform_pattern",
    url: "https://ahrefs.com/",
    principles: ["site_audit", "keyword_research", "competitor_analysis", "content_gap", "backlinks"],
    summary: "Research-led SEO workflows compare keywords, competitor pages, content gaps, links, and technical health."
  },
  {
    id: "ai_seo_agent_pattern",
    name: "AI SEO agent pattern",
    sourceType: "market_pattern",
    url: "https://www.google.com/search?q=AI+SEO+agent+workflow",
    principles: ["evidence_synthesis", "task_generation", "human_acceptance", "no_fabricated_metrics"],
    summary: "AI SEO agents are strongest when they synthesize evidence, propose actions, and leave acceptance to humans."
  }
];

const TREE_DEFINITIONS = [
  {
    id: "visibility_tree",
    name: "Visibility Tree",
    label: "可见性树",
    job: "Can crawlers and search systems access, index, consolidate, understand, and consider the site worth indexing at its current scale?",
    branches: ["crawl_index", "canonical_sitemap", "index_worthiness", "javascript_rendering", "structured_data", "local_international"]
  },
  {
    id: "growth_tree",
    name: "Growth Tree",
    label: "增长树",
    job: "Which pages, keywords, content gaps, links, AI mentions, and conversions deserve action next?",
    branches: ["keyword_demand", "content_quality", "competitor_authority", "traffic_conversion"]
  },
  {
    id: "proof_tree",
    name: "Proof Tree",
    label: "验证树",
    job: "Which work is open, which evidence exists, and what is truly accepted as fixed or improved?",
    branches: ["tasks", "proof", "outcomes", "reports"]
  }
];

function buildSeoWorkflowTree(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const evidence = collectWorkflowEvidence(db, host);
  const checks = buildWorkflowChecks(evidence);
  const trees = TREE_DEFINITIONS.map((tree) => buildTreeNode(tree, checks));
  const handoff = buildSeoHandoff(evidence, checks);
  const bestPractices = buildBestPracticeComparison(checks);
  return {
    ok: true,
    id: input.id || `seo_workflow_tree_${Date.now()}`,
    generatedAt,
    host,
    trees,
    checks,
    handoff,
    bestPractices,
    summary: summarizeWorkflowTree(trees, checks, handoff, bestPractices),
    integrity: [
      "SEO Workflow Tree is an organizing layer over local evidence; it does not create raw SEO facts.",
      "Best-practice cards summarize public official/platform/market patterns and are comparison inputs, not live rankings or guarantees.",
      "Looper status [_] means evidence or candidate exists; only traceable proof and reviewer acceptance can become [x].",
      "Readiness, issue creation, forecasts, and recommendations are not SEO outcomes until later evidence verifies them."
    ]
  };
}

function collectWorkflowEvidence(db, host) {
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const latestSiteAudit = latest(siteAudits);
  const urlInventories = filterByHost(db.urlInventories || [], host, (item) => item.host || item.site);
  const sitemapDiagnostics = filterByHost(db.sitemapDiagnostics || [], host, (item) => item.host || item.site);
  const trafficSnapshots = filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const keywordMatrices = filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site);
  const contentQuality = filterByHost(db.contentQualitySnapshots || [], host, (item) => item.host || item.site);
  const backlinkIntel = filterByHost(db.backlinkIntelligenceSnapshots || [], host, (item) => item.host || item.site);
  const aiIntel = filterByHost(db.aiVisibilityIntelligenceSnapshots || [], host, (item) => item.host || item.site);
  const conversions = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const outcomeValidation = filterByHost(db.outcomeValidationSnapshots || [], host, (item) => item.host || item.site);
  const localSeo = filterByHost(db.localSeoSnapshots || [], host, (item) => item.host || item.site);
  const internationalSeo = filterByHost(db.internationalSeoSnapshots || [], host, (item) => item.host || item.site);
  const tasks = filterTasks(db.tasks || [], host);
  const verifiedTraffic = trafficSnapshots.filter((item) => isVerifiedTraffic(item));
  const allSemrushRows = semrushImports.flatMap((item) => Array.isArray(item.rows) ? item.rows : []);
  const latestUrlInventory = latest(urlInventories);
  const latestSitemapDiagnostics = latest(sitemapDiagnostics);
  const indexWorthinessSignals = buildIndexWorthinessSignals({
    latestSiteAudit,
    latestUrlInventory,
    latestSitemapDiagnostics,
    latestContentQuality: latest(contentQuality)
  });
  return {
    host,
    latestSiteAudit,
    latestUrlInventory,
    latestSitemapDiagnostics,
    latestTraffic: latest(verifiedTraffic),
    latestKeywordMatrix: latest(keywordMatrices),
    latestContentQuality: latest(contentQuality),
    latestBacklinkIntel: latest(backlinkIntel),
    latestAiIntel: latest(aiIntel),
    latestConversion: latest(conversions),
    latestOutcomeValidation: normalizeOutcomeValidationSnapshot(latest(outcomeValidation)),
    latestLocalSeo: latest(localSeo),
    latestInternationalSeo: latest(internationalSeo),
    indexWorthinessSignals,
    tasks,
    semrushImports,
    semrushRows: allSemrushRows
  };
}

function buildWorkflowChecks(evidence) {
  const siteSummary = evidence.latestSiteAudit && evidence.latestSiteAudit.summary || {};
  const priorityCounts = siteSummary.priorityCounts || {};
  const matrixSummary = evidence.latestKeywordMatrix || {};
  const contentSummary = evidence.latestContentQuality && evidence.latestContentQuality.summary || {};
  const backlinkSummary = evidence.latestBacklinkIntel && evidence.latestBacklinkIntel.summary || {};
  const aiSummary = evidence.latestAiIntel && evidence.latestAiIntel.summary || {};
  const conversionSummary = evidence.latestConversion && evidence.latestConversion.summary || {};
  const outcomeSummary = evidence.latestOutcomeValidation && evidence.latestOutcomeValidation.summary || {};
  const worthiness = evidence.indexWorthinessSignals || {};
  const renderingTruth = auditRenderingEvidenceTruth(evidence.latestSiteAudit);
  const p0Count = nonnegativeIntegerOrNull(priorityCounts.P0);
  const sitemapTaskCount = nonnegativeIntegerOrNull(evidence.latestSitemapDiagnostics?.taskCount);
  const sitemapData = sitemapEvidence(evidence.latestSitemapDiagnostics);
  const contentReviewCount = firstNonnegativeInteger(contentSummary.manualReview, contentSummary.highRisk, contentSummary.rewriteCandidates);
  const contentNeedsData = nonnegativeIntegerOrNull(contentSummary.needsData);
  const renderingHasDeclaredSiteScope = renderScopeIsDeclared(evidence.latestSiteAudit, renderingTruth);
  return [
    check({
      id: "crawl_index_gate",
      name: "Crawl and indexability gate",
      tree: "visibility_tree",
      branch: "crawl_index",
      type: "constraint",
      level: "blueprint",
      evidence: [
        evidence.latestSiteAudit ? `site_audit:${evidence.latestSiteAudit.id || "latest"}` : "",
        evidence.latestUrlInventory ? `url_inventory:${evidence.latestUrlInventory.id || "latest"}` : ""
      ],
      requiredEvidence: ["Site Audit or crawl snapshot", "URL inventory when available"],
      pass: evidence.latestSiteAudit && p0Count === 0,
      insufficient: !evidence.latestSiteAudit || p0Count == null,
      failSignal: p0Count == null ? "P0 blocker count is unknown." : `${p0Count} P0 blocker(s) remain`,
      repairRoute: "Run Site Audit and verify directly observed P0 HTTP, robots, rendering, noindex, canonical, CDN or broad production blockers, then rerun the crawl. Title, description, H1, word count and schema absence require page-type context and cannot be P0 by themselves."
    }),
    check({
      id: "sitemap_canonical_gate",
      name: "Canonical and sitemap coverage gate",
      tree: "visibility_tree",
      branch: "canonical_sitemap",
      type: "coverage",
      level: "artifact",
      evidence: [
        evidence.latestSitemapDiagnostics ? `sitemap_diagnostics:${evidence.latestSitemapDiagnostics.id || "latest"}` : "",
        evidence.latestUrlInventory ? `url_inventory:${evidence.latestUrlInventory.id || "latest"}` : ""
      ],
      requiredEvidence: ["Sitemap diagnostics", "URL inventory"],
      pass: sitemapData.verifiedSample && sitemapTaskCount === 0,
      insufficient: !sitemapData.observed || sitemapTaskCount == null,
      manualReview: true,
      failSignal: !sitemapData.verifiedSample ? "Sitemap coverage or URL eligibility evidence is incomplete."
        : sitemapTaskCount == null ? "Sitemap/canonical task count is unknown." : `${sitemapTaskCount} sitemap/canonical observation(s) need review.`,
      repairRoute: "Verify the sitemap coverage, response and preferred URL against owner intent. Preserve intentional exclusions and obtain approval before proposing a change."
    }),
    check({
      id: "javascript_rendering_evidence_gate",
      name: "JavaScript rendering evidence gate",
      tree: "visibility_tree",
      branch: "javascript_rendering",
      type: "evidence",
      level: "artifact",
      evidence: renderingTruth.requested === true
        ? [
            `site_audit:${evidence.latestSiteAudit.id || "latest"}`,
            `rendered_dom:${renderingTruth.evidenceStatus}`,
            `rendered_page_artifacts:${renderingTruth.validAvailablePages}/${renderingTruth.counts.attemptedPages ?? "unknown"}`
          ]
        : [],
      requiredEvidence: ["Target-page local browser capture with raw HTML hash, rendered DOM hash, browser identity, timestamps and per-URL capture state"],
      pass: renderingTruth.candidatePass && renderingHasDeclaredSiteScope,
      manualReview: renderingTruth.evidenceStatus === "partial" || renderingTruth.candidatePass && !renderingHasDeclaredSiteScope,
      insufficient: !evidence.latestSiteAudit
        || !evidence.latestSiteAudit.renderingCoverage
        || ["unavailable", "not_requested", "needs_data"].includes(renderingTruth.evidenceStatus),
      failSignal: renderingTruth.candidatePass && !renderingHasDeclaredSiteScope
        ? "Complete local Chrome artifacts cover only the saved observed pages; no approved site/template denominator is declared."
        : renderingGateFailSignal(evidence.latestSiteAudit, renderingTruth),
      strongestPermittedConclusion: renderingTruth.strongestPermittedConclusion,
      inferenceBoundary: renderingTruth.boundary,
      repairRoute: "Run the target-site crawl with JavaScript rendering enabled. Review only observed raw/rendered deltas; unavailable or partial captures remain needs_data/manual_review and cannot create a Google indexing or ranking claim."
    }),
    check({
      id: "structured_data_gate",
      name: "Structured data interpretation gate",
      tree: "visibility_tree",
      branch: "structured_data",
      type: "interpretation",
      level: "artifact",
      notApplicable: true,
      evidence: [],
      requiredEvidence: ["Page-role-aware schema validation with directly observed markup and applicable rich-result guidance"],
      failSignal: "Structured data has no independent evaluator in Workflow Tree V1.",
      repairRoute: "Build a page-role-aware structured-data evaluator before this branch can influence tree readiness. JavaScript capture alone is not Schema evidence."
    }),
    check({
      id: "local_international_scope_gate",
      name: "Local and international applicability gate",
      tree: "visibility_tree",
      branch: "local_international",
      type: "applicability",
      level: "strategy",
      notApplicable: !evidence.latestLocalSeo && !evidence.latestInternationalSeo,
      pass: Boolean(evidence.latestLocalSeo || evidence.latestInternationalSeo),
      evidence: [
        evidence.latestLocalSeo ? `local_seo:${evidence.latestLocalSeo.id || "latest"}` : "",
        evidence.latestInternationalSeo ? `international_seo:${evidence.latestInternationalSeo.id || "latest"}` : ""
      ],
      requiredEvidence: ["Local SEO or International SEO snapshot when the site scope requires it"],
      failSignal: "Local/international applicability has not been evaluated.",
      repairRoute: "Declare whether local or international SEO applies; build the applicable snapshot, or keep this branch explicitly not_applicable."
    }),
    check({
      id: "index_worthiness_gate",
      name: "Index worthiness and scale gate",
      tree: "visibility_tree",
      branch: "index_worthiness",
      type: "strategy",
      level: "blueprint",
      evidence: worthiness.evidence || [],
      requiredEvidence: ["URL Inventory or sitemap diagnostics", "Internal-link/orphan evidence", "Content quality evidence for large template sets"],
      pass: worthiness.hasEvidence && worthiness.riskScore < 3,
      insufficient: !worthiness.hasEvidence,
      failSignal: worthiness.failSignal || "Index-worthiness evidence is missing.",
      repairRoute: worthiness.repairRoute || "Build URL Inventory, compare sitemap-only URLs, orphan ratio, and template/placeholder content before pushing more pages for indexing."
    }),
    check({
      id: "keyword_to_page_gate",
      name: "Keyword demand to page mapping gate",
      tree: "growth_tree",
      branch: "keyword_demand",
      type: "handoff",
      level: "strategy",
      evidence: [evidence.latestKeywordMatrix ? `keyword_matrix:${evidence.latestKeywordMatrix.id || "latest"}` : ""],
      requiredEvidence: ["Keyword matrix built from imported keyword/gap/rank rows"],
      pass: evidence.latestKeywordMatrix && Number(matrixSummary.rowCount || 0) > 0,
      insufficient: !evidence.latestKeywordMatrix,
      failSignal: "No keyword matrix evidence is available",
      repairRoute: "Import Keyword Overview/Magic/Gap/Position rows, then build Keyword Matrix and briefs."
    }),
    check({
      id: "content_quality_gate",
      name: "Content quality and intent gate",
      tree: "growth_tree",
      branch: "content_quality",
      type: "constraint",
      level: "artifact",
      evidence: [evidence.latestContentQuality ? `content_quality:${evidence.latestContentQuality.id || "latest"}` : ""],
      requiredEvidence: ["Content quality snapshot or page audit evidence"],
      pass: evidence.latestContentQuality && contentReviewCount === 0 && contentNeedsData === 0,
      insufficient: !evidence.latestContentQuality || contentReviewCount == null || contentNeedsData == null,
      failSignal: `${contentReviewCount ?? "unknown"} manual-review content candidate(s); ${contentNeedsData ?? "unknown"} page(s) need evidence`,
      repairRoute: "Confirm page type, demand, user outcomes and corpus-relative duplicate evidence, then propose the smallest user-helpful change with UX Guard. Do not auto-rewrite, merge, noindex or expand from a score."
    }),
    check({
      id: "authority_ai_gate",
      name: "Authority and AI visibility evidence gate",
      tree: "growth_tree",
      branch: "competitor_authority",
      type: "coverage",
      level: "strategy",
      evidence: [
        evidence.latestBacklinkIntel ? `backlink_intelligence:${evidence.latestBacklinkIntel.id || "latest"}` : "",
        evidence.latestAiIntel ? `ai_visibility_intelligence:${evidence.latestAiIntel.id || "latest"}` : ""
      ],
      requiredEvidence: ["Backlink rows or AI visibility prompt observations"],
      pass: authorityEvidenceIsDecisionReady(evidence.latestBacklinkIntel, evidence.latestAiIntel),
      insufficient: !evidence.latestBacklinkIntel && !evidence.latestAiIntel,
      failSignal: authorityEvidenceFailSignal(evidence.latestBacklinkIntel, evidence.latestAiIntel),
      repairRoute: "Import source-bound backlink evidence or complete dated AI observations with model/version/locale/sample metadata. Unknown mention, ownership, competitor and toxicity states remain needs_data; vendor scores only create manual-review candidates."
    }),
    check({
      id: "traffic_conversion_gate",
      name: "Traffic and conversion proof gate",
      tree: "growth_tree",
      branch: "traffic_conversion",
      type: "metric",
      level: "metric",
      evidence: [
        evidence.latestTraffic ? `gsc_traffic:${evidence.latestTraffic.id || "latest"}` : "",
        evidence.latestConversion ? `conversion:${evidence.latestConversion.id || "latest"}` : ""
      ],
      requiredEvidence: ["Verified GSC Search Analytics", "Conversion/GA4 evidence when claiming business impact"],
      pass: Boolean(evidence.latestTraffic),
      insufficient: !evidence.latestTraffic,
      failSignal: `GSC=${evidence.latestTraffic ? "available" : "missing"}, conversionRows=${Number(conversionSummary.rows || evidence.latestConversion?.rowCount || 0)}`,
      repairRoute: "Connect/import verified GSC first; import conversion/value proof before claiming business impact."
    }),
    check({
      id: "task_proof_gate",
      name: "Task proof and acceptance gate",
      tree: "proof_tree",
      branch: "proof",
      type: "status",
      level: "artifact",
      evidence: evidence.tasks.slice(0, 5).map((task) => `task:${task.id || task.title || "unknown"}`),
      requiredEvidence: ["Task queue", "Traceable proof for verified tasks"],
      pass: evidence.tasks.length > 0 && evidence.tasks.every((task) => task.status !== "verified" || hasTraceableProof(task.proof || {})),
      insufficient: evidence.tasks.length === 0,
      failSignal: `${evidence.tasks.filter((task) => task.status === "verified" && !hasTraceableProof(task.proof || {})).length} verified task(s) lack traceable proof`,
      repairRoute: "Attach proof URL, evidenceId, screenshotId, import/job/run/PR reference, then reviewer accepts."
    }),
    check({
      id: "task_queue_gate",
      name: "Task queue applicability gate",
      tree: "proof_tree",
      branch: "tasks",
      type: "status",
      level: "artifact",
      notApplicable: evidence.tasks.length === 0,
      pass: evidence.tasks.length > 0,
      evidence: evidence.tasks.slice(0, 5).map((task) => `task:${task.id || task.title || "unknown"}`),
      requiredEvidence: ["Host-scoped task queue"],
      failSignal: "No host-scoped task queue exists; this is not evidence that SEO work is complete.",
      repairRoute: "Create tasks only from traceable evidence; an empty queue remains not_applicable, not healthy."
    }),
    check({
      id: "outcome_validation_gate",
      name: "Outcome validation gate",
      tree: "proof_tree",
      branch: "outcomes",
      type: "metric",
      level: "metric",
      evidence: [evidence.latestOutcomeValidation ? `outcome_validation:${evidence.latestOutcomeValidation.id || "latest"}` : ""],
      requiredEvidence: ["Outcome Validation V2 snapshot", "Exact seven-state classification", "Later comparable evidence or explicit awaiting_followup state"],
      pass: evidence.latestOutcomeValidation
        && evidence.latestOutcomeValidation.schemaVersion === "2.0"
        && evidence.latestOutcomeValidation.evaluatorVersion === "2.1.0"
        && evidence.latestOutcomeValidation.rows?.every((row) => ["awaiting_followup", "observed_change", "statistically_uncertain", "likely_improvement", "causal_estimate_with_control", "regressed", "no_measurable_change"].includes(row.outcomeStatus)
          && (row.outcomeStatus !== "causal_estimate_with_control" || (
            row.causalLanguageAllowed === true
            && row.proofStatus === "provided"
            && row.experiment?.sourceBoundDefinition === true
            && row.experiment?.sourceBoundOutcome === true
            && row.experiment?.measurementAfterBaseline === true
            && row.experiment?.causalEvidenceBound === true
            && row.experiment?.computationReceiptValid === true
          ))),
      insufficient: !evidence.latestOutcomeValidation,
      failSignal: "Outcome evidence is missing or uses a legacy/unrecognized status contract; an observed delta is not proof of improvement.",
      repairRoute: "After implementation, import comparable evidence and rebuild Outcome Validation V2.1. Keep point deltas observational; causal labels additionally require traceable change proof, source-bound definition/outcome artifacts, post-change timing, artifact references, and a verified computation receipt."
    }),
    check({
      id: "report_proof_gate",
      name: "Report evidence boundary gate",
      tree: "proof_tree",
      branch: "reports",
      type: "governance",
      level: "artifact",
      notApplicable: true,
      evidence: [],
      requiredEvidence: ["A generated report bound to this exact host snapshot and its evidence artifacts"],
      failSignal: "No report artifact evaluator is connected to Workflow Tree V1.",
      repairRoute: "Bind a generated report to the exact host snapshot before evaluating report completeness; absence remains not_applicable."
    })
  ];
}

// Keep capture scope and observed row counts distinct in gates and exports.
// Legacy snapshots can supply observations without proving full coverage.
function sitemapEvidence(snapshot) {
  const summary = snapshot?.summary || {};
  const status = summary.coverage ?? snapshot?.sourceStatus?.fetch;
  const reported = nonnegativeIntegerOrNull(summary.urls);
  const count = firstNonnegativeInteger(summary.observedUrls, snapshot?.rowCount, snapshot?.rows?.length);
  const failed = snapshot?.fetchErrors?.length > 0 || snapshot?.truncated === true;
  const coverage = !snapshot ? "not_run"
    : failed ? (count > 0 || snapshot.sourceCount > 0 ? "partial" : "unavailable")
    : status === "available" && (reported == null || (count != null && reported !== count)) ? "partial"
    : ["available", "partial", "unavailable", "not_run"].includes(status) ? status : "unknown";
  const total = coverage === "available" ? reported : null;
  const observed = ["unavailable", "not_run"].includes(coverage) ? null : count ?? total;
  const hasSample = observed > 0 || total === 0;
  const verifiedSample = total > 0 && nonnegativeIntegerOrNull(summary.uncrawled) === 0
    && nonnegativeIntegerOrNull(summary.unknownIndexability) === 0;
  return { coverage, total, observed, hasSample, verifiedSample };
}

function buildIndexWorthinessSignals(input = {}) {
  const siteAudit = input.latestSiteAudit || {};
  const inventory = input.latestUrlInventory || {};
  const sitemap = input.latestSitemapDiagnostics || {};
  const quality = input.latestContentQuality || {};
  const inventorySummary = inventory.summary || {};
  const sitemapSummary = sitemap.summary || {};
  const qualitySummary = quality.summary || {};
  const siteSummary = siteAudit.summary || {};
  const sitemapData = sitemapEvidence(input.latestSitemapDiagnostics);
  const urlCount = firstNonnegativeInteger(inventory.rowCount, sitemapData.total, siteSummary.pages, siteAudit.pageCount);
  const indexable = firstNonnegativeInteger(inventorySummary.indexable, siteSummary.indexablePages);
  const orphanIndexable = nonnegativeIntegerOrNull(inventorySummary.orphanIndexable);
  const sitemapUncrawled = sitemapData.total > 0 ? nonnegativeIntegerOrNull(sitemapSummary.uncrawled) : null;
  const sitemapOnly = firstNonnegativeInteger(inventorySummary.sitemapOnly, sitemapUncrawled);
  const manualReviewContent = firstNonnegativeInteger(qualitySummary.manualReview, qualitySummary.highRisk, qualitySummary.rewriteCandidates);
  const contentNeedsData = nonnegativeIntegerOrNull(qualitySummary.needsData);
  const thinOrTemplateRows = Array.isArray(quality.rows)
    ? quality.rows.filter((row) => /thin|template|placeholder|scaled|duplicate/i.test(`${row.helpfulContentRisk || ""} ${row.recommendedAction || ""} ${(row.evidenceNeeded || []).join(" ")}`)).length
    : null;
  const hasEvidence = Boolean(
    input.latestUrlInventory && urlCount > 0 && indexable != null && orphanIndexable != null
    || sitemapData.verifiedSample && nonnegativeIntegerOrNull(sitemap.taskCount) === 0
    || input.latestContentQuality && manualReviewContent != null && contentNeedsData != null
  );
  const largeSet = (urlCount != null && urlCount >= 10000) || (indexable != null && indexable >= 10000);
  const veryLargeSet = (urlCount != null && urlCount >= 100000) || (indexable != null && indexable >= 100000);
  const orphanRatio = indexable > 0 && orphanIndexable != null ? orphanIndexable / indexable : null;
  const sitemapOnlyRatio = urlCount > 0 && sitemapOnly != null ? sitemapOnly / urlCount : null;
  const risks = [];
  if (veryLargeSet) risks.push(`very large URL set (${urlCount ?? indexable} URLs) needs staged indexing, trust, and hub-first strategy`);
  else if (largeSet) risks.push(`large URL set (${urlCount ?? indexable} URLs) should not be pushed as one undifferentiated sitemap batch`);
  if (orphanIndexable > 0 && ((orphanRatio != null && orphanRatio >= 0.1) || orphanIndexable >= 1000)) risks.push(`${orphanIndexable} indexable orphan URL(s) need crawlable internal paths`);
  if (sitemapOnly > 0 && ((sitemapOnlyRatio != null && sitemapOnlyRatio >= 0.2) || sitemapOnly >= 1000)) risks.push(`${sitemapOnly} sitemap-only/uncrawled URL(s) rely on weak discovery signals`);
  if ((manualReviewContent != null && manualReviewContent > 0) || (thinOrTemplateRows != null && thinOrTemplateRows > 0)) risks.push(`${manualReviewContent || thinOrTemplateRows} content candidate(s) need contextual intent and duplicate review before an indexing push`);
  if (contentNeedsData != null && contentNeedsData > 0) risks.push(`${contentNeedsData} content page(s) need page-type, demand, user-outcome or corpus evidence`);
  return {
    hasEvidence,
    urlCount,
    indexable,
    orphanIndexable,
    sitemapOnly,
    highRiskContent: manualReviewContent,
    manualReviewContent,
    contentNeedsData,
    thinOrTemplateRows,
    riskScore: risks.length,
    evidence: [
      input.latestUrlInventory ? `url_inventory:${inventory.id || "latest"} urls=${inventory.rowCount ?? "unknown"} orphan=${orphanIndexable ?? "unknown"}` : "",
      input.latestSitemapDiagnostics ? `sitemap_diagnostics:${sitemap.id || "latest"} coverage=${sitemapData.coverage} urls=${sitemapData.total ?? "unknown"} uncrawled=${sitemapUncrawled ?? "unknown"}` : "",
      input.latestContentQuality ? `content_quality:${quality.id || "latest"} manualReview=${manualReviewContent ?? "unknown"} needsData=${contentNeedsData ?? "unknown"}` : "",
      input.latestSiteAudit ? `site_audit:${siteAudit.id || "latest"}` : ""
    ].filter(Boolean),
    failSignal: risks.join("; "),
    repairRoute: risks.length
      ? "Use a lean sitemap for active, internally discoverable URLs; resolve orphan/discovery risks and contextual content evidence before small-batch indexing decisions. Do not infer index worthiness from a compatibility score or word count."
      : "Keep sitemap scope aligned with internally linked, differentiated, high-quality pages; do not treat technical indexability as automatic index-worthiness."
  };
}

function renderingGateFailSignal(siteAudit, truth = auditRenderingEvidenceTruth(siteAudit)) {
  if (!siteAudit || truth.requested !== true) return "Target-page JavaScript rendering was not requested or cannot be established; static crawl evidence cannot stand in for rendered DOM evidence.";
  if (truth.candidatePass) return "";
  return truth.strongestPermittedConclusion;
}

function auditRenderingEvidenceTruth(siteAudit) {
  const coverage = siteAudit && (siteAudit.renderingCoverage || siteAudit.summary && siteAudit.summary.renderingCoverage) || {};
  const pages = siteAudit && Array.isArray(siteAudit.pages) ? siteAudit.pages : [];
  const requested = typeof coverage.requested === "boolean" ? coverage.requested : null;
  const declaredStatus = String(coverage.evidenceStatus || "").trim().toLowerCase() || "needs_data";
  const problems = [];
  const attempted = [];
  const notAttempted = [];
  const explicitlyUnrequested = [];

  pages.forEach((page, index) => {
    const declaredEvidence = page && page.renderedEvidence && typeof page.renderedEvidence === "object" ? page.renderedEvidence : null;
    const declaredComparison = page && page.renderComparison && typeof page.renderComparison === "object" ? page.renderComparison : null;
    const pageTruth = buildRenderTruth({
      rawPage: page || {},
      renderedEvidence: declaredEvidence,
      renderComparison: declaredComparison
    });
    const evidence = pageTruth.renderedEvidence;
    if (!evidence || typeof evidence !== "object") {
      if (requested === true) problems.push(`page ${index + 1} has no renderedEvidence record`);
      return;
    }
    const state = String(evidence.captureState || "").trim().toLowerCase();
    const normalizedPage = { ...page, renderedEvidence: evidence, renderComparison: pageTruth.comparison, renderTruth: pageTruth };
    const declaredState = String(declaredEvidence && declaredEvidence.captureState || "").trim().toLowerCase();
    if (declaredState === "partial" && (!declaredEvidence.failureCode || !declaredEvidence.failureReason)) {
      pageTruth.problems.push("partial_capture_reason_missing");
      problems.push(`page ${index + 1} partial capture lacks a failure code or reason`);
    }
    if (declaredState === "available" && state !== "available") {
      pageTruth.problems.forEach((problem) => problems.push(`page ${index + 1} receipt ${humanizeRenderProblem(problem)}`));
    }
    if (declaredComparison && pageTruth.problems.includes("render_comparison_mismatch")) {
      problems.push(`page ${index + 1} saved comparison does not match the captured DOM snapshot or current raw page`);
    }
    if (["available", "partial", "unavailable", "needs_data"].includes(state)) attempted.push({ page: normalizedPage, evidence, index, state });
    else if (state === "not_requested" && evidence.failureCode === "render_limit_reached") notAttempted.push({ page, evidence, index, state });
    else if (state === "not_requested" && evidence.failureCode === "not_requested") explicitlyUnrequested.push({ page, evidence, index, state });
    else problems.push(`page ${index + 1} has an unaccounted captureState/failureCode`);
  });

  if (requested === false) {
    if (!["not_requested", "needs_data"].includes(declaredStatus)) problems.push(`aggregate status ${declaredStatus} conflicts with requested=false`);
    if (attempted.length || notAttempted.length) problems.push("page records claim a render attempt although aggregate requested=false");
    if (explicitlyUnrequested.length !== pages.length) problems.push(`${pages.length - explicitlyUnrequested.length} page record(s) lack an explicit not-requested render record`);
    explicitlyUnrequested.forEach((record) => {
      if (record.evidence.requested !== false) problems.push(`page ${record.index + 1} not-requested record does not declare requested=false`);
    });
    const measuredCountFields = ["attemptedPages", "availablePages", "partialPages", "unavailablePages", "notAttemptedPages", "observedDeltaPages", "noObservedDeltaPages"]
      .filter((field) => coverage[field] != null);
    if (measuredCountFields.length) problems.push(`not-requested rendering must keep unmeasured counts null: ${measuredCountFields.join(", ")}`);
    return renderingTruthResult({
      requested,
      declaredStatus,
      evidenceStatus: problems.length ? "needs_data" : "not_requested",
      pages,
      attempted,
      notAttempted,
      validAvailablePages: 0,
      validPartialPages: 0,
      problems,
      candidatePass: false,
      expectedCounts: unknownRenderingCounts()
    });
  }

  if (requested !== true) {
    if (attempted.length || notAttempted.length || explicitlyUnrequested.length) problems.push("per-page rendering state exists but aggregate requested is unknown");
    return renderingTruthResult({
      requested,
      declaredStatus,
      evidenceStatus: "needs_data",
      pages,
      attempted,
      notAttempted,
      validAvailablePages: 0,
      validPartialPages: 0,
      problems,
      candidatePass: false,
      expectedCounts: unknownRenderingCounts()
    });
  }

  if (explicitlyUnrequested.length) problems.push(`${explicitlyUnrequested.length} page(s) say rendering was not requested although aggregate requested=true`);
  attempted.forEach((record) => {
    if (record.evidence.requested !== true) problems.push(`page ${record.index + 1} attempted capture does not declare requested=true`);
  });
  notAttempted.forEach((record) => {
    if (record.evidence.requested !== false) problems.push(`page ${record.index + 1} render-limit record does not declare requested=false`);
  });

  const availableRecords = attempted.filter((record) => record.state === "available");
  const partialRecords = attempted.filter((record) => record.state === "partial");
  const unavailableRecords = attempted.filter((record) => record.state === "unavailable");
  const needsDataRecords = attempted.filter((record) => record.state === "needs_data");
  const capturedValidation = [...availableRecords, ...partialRecords].map((record) => ({
    record,
    problems: validateCapturedRenderRecord(record)
  }));
  capturedValidation.forEach((item) => {
    item.problems.forEach((problem) => problems.push(`page ${item.record.index + 1} ${problem}`));
  });
  unavailableRecords.forEach((record) => {
    if (!record.evidence.failureCode || !record.evidence.failureReason) problems.push(`page ${record.index + 1} unavailable capture lacks a failure code or reason`);
  });
  needsDataRecords.forEach((record) => {
    const receiptProblems = Array.isArray(record.evidence.validation?.problems) ? record.evidence.validation.problems : [];
    if (!receiptProblems.length) problems.push(`page ${record.index + 1} rendered evidence needs data without a validation reason`);
    receiptProblems.forEach((problem) => problems.push(`page ${record.index + 1} receipt ${humanizeRenderProblem(problem)}`));
  });

  const observedDeltaPages = attempted.filter((record) => record.page.renderComparison?.state === "observed" && record.page.renderComparison?.classification === "observed_render_delta").length;
  const noObservedDeltaPages = attempted.filter((record) => record.page.renderComparison?.state === "observed" && record.page.renderComparison?.classification === "no_observed_render_delta").length;
  const expectedCounts = {
    attemptedPages: attempted.length,
    availablePages: availableRecords.length,
    partialPages: partialRecords.length,
    unavailablePages: unavailableRecords.length,
    notAttemptedPages: notAttempted.length,
    observedDeltaPages,
    noObservedDeltaPages
  };
  Object.entries(expectedCounts).forEach(([field, expected]) => {
    if (!isNonNegativeInteger(coverage[field])) problems.push(`aggregate ${field} is unknown or invalid`);
    else if (Number(coverage[field]) !== expected) problems.push(`aggregate ${field}=${coverage[field]} does not match ${expected} page record(s)`);
  });
  if (isNonNegativeInteger(siteAudit.pageCount) && Number(siteAudit.pageCount) !== pages.length) {
    problems.push(`siteAudit.pageCount=${siteAudit.pageCount} does not match ${pages.length} stored page record(s)`);
  }
  if (attempted.length + notAttempted.length !== pages.length) {
    problems.push(`${pages.length - attempted.length - notAttempted.length} page record(s) are outside the attempted/not-attempted accounting`);
  }

  const expectedStatus = needsDataRecords.length
    ? "needs_data"
    : !attempted.length || availableRecords.length + partialRecords.length === 0
      ? "unavailable"
    : unavailableRecords.length > 0 || partialRecords.length > 0 || notAttempted.length > 0
      ? "partial"
      : "available";
  if (declaredStatus !== expectedStatus) problems.push(`aggregate evidenceStatus=${declaredStatus} does not match page-derived status=${expectedStatus}`);

  const validAvailablePages = capturedValidation.filter((item) => item.record.state === "available" && item.problems.length === 0).length;
  const validPartialPages = capturedValidation.filter((item) => item.record.state === "partial" && item.problems.length === 0).length;
  const partialContractInvalid = partialRecords.some((record) => record.page.renderTruth?.problems?.includes("partial_capture_reason_missing"));
  const declaredAvailableDowngraded = declaredStatus === "available" && expectedStatus !== "available";
  const evidenceStatus = partialContractInvalid || declaredAvailableDowngraded || problems.length && expectedStatus !== "partial" ? "needs_data" : expectedStatus;
  const candidatePass = evidenceStatus === "available"
    && attempted.length > 0
    && validAvailablePages === attempted.length
    && notAttempted.length === 0;
  return renderingTruthResult({
    requested,
    declaredStatus,
    evidenceStatus,
    pages,
    attempted,
    notAttempted,
    validAvailablePages,
    validPartialPages,
    problems,
    candidatePass,
    expectedCounts
  });
}

function humanizeRenderProblem(problem) {
  const labels = {
    browser_identity_incomplete: "lacks browser name/version",
    capture_timestamps_invalid: "lacks ordered capture timestamps",
    rendered_dom_receipt_incomplete: "lacks a SHA-256 rendered DOM hash, byte count, or snapshot",
    main_document_response_missing: "lacks a successful main-document response bound to the rendered final URL",
    main_document_response_unsuccessful: "main-document response was not successful",
    main_document_mime_not_html: "main-document response is not HTML",
    main_document_final_url_mismatch: "does not prove the same observed final URL",
    final_url_unconfirmed: "does not prove the same observed final URL",
    render_comparison_mismatch: "saved comparison does not match the captured DOM snapshot or current raw page",
    partial_capture_reason_missing: "partial capture lacks a failure code or reason"
  };
  return labels[problem] || String(problem || "render evidence validation failed").replace(/_/g, " ");
}

function validateCapturedRenderRecord({ page, evidence }) {
  const problems = [];
  const receiptProblems = Array.isArray(evidence.validation?.problems) ? evidence.validation.problems : [];
  receiptProblems.forEach((problem) => problems.push(`receipt ${problem}`));
  if (evidence.collector !== "local_headless_chromium_cdp") problems.push("does not identify the controlled local CDP collector");
  if (!isSha256(page.rawHtmlHash)) problems.push("lacks a SHA-256 raw HTML hash");
  if (!isSha256(evidence.renderedDomHash)) problems.push("lacks a SHA-256 rendered DOM hash");
  if (!evidence.snapshot || typeof evidence.snapshot !== "object") problems.push("lacks a rendered DOM snapshot");
  if (!String(evidence.browser?.name || "").trim() || !String(evidence.browser?.version || "").trim()) problems.push("lacks browser name/version");
  const started = Date.parse(String(evidence.startedAt || ""));
  const completed = Date.parse(String(evidence.completedAt || ""));
  if (!Number.isFinite(started) || !Number.isFinite(completed) || completed < started) problems.push("lacks ordered capture timestamps");
  const rawFinalUrl = comparableHttpUrl(page.url || page.finalUrl || "");
  const renderedFinalUrl = comparableHttpUrl(evidence.finalUrl || "");
  if (!rawFinalUrl || !renderedFinalUrl || rawFinalUrl !== renderedFinalUrl || evidence.navigationUrlObserved !== true) problems.push("does not prove the same observed final URL");
  if (!evidence.mainDocumentResponse || comparableHttpUrl(evidence.mainDocumentResponse.url || "") !== renderedFinalUrl || !isSuccessfulHttpStatus(evidence.mainDocumentResponse.status)) {
    problems.push("lacks a successful main-document response bound to the rendered final URL");
  }
  const comparison = page.renderComparison;
  if (!comparison || comparison.state !== "observed" || !["observed_render_delta", "no_observed_render_delta"].includes(comparison.classification)) {
    problems.push("lacks an observed raw/rendered comparison");
  } else {
    if (comparison.rawObserved !== true || comparison.renderedObserved !== true) problems.push("comparison does not mark both documents observed");
    if (!comparison.raw || !comparison.rendered || typeof comparison.raw !== "object" || typeof comparison.rendered !== "object") problems.push("comparison lacks raw/rendered document snapshots");
    if (comparison.raw?.domHash !== page.rawHtmlHash) problems.push("comparison raw hash does not match the page raw hash");
    if (comparison.rendered && evidence.snapshot && !sameMaterialRenderSnapshot(comparison.rendered, evidence.snapshot)) problems.push("comparison rendered snapshot does not match the captured DOM snapshot");
    const comparedRawUrl = comparison.rawFinalUrl == null ? rawFinalUrl : comparableHttpUrl(comparison.rawFinalUrl);
    const comparedRenderedUrl = comparison.renderedFinalUrl == null ? renderedFinalUrl : comparableHttpUrl(comparison.renderedFinalUrl);
    if (!comparedRawUrl || !comparedRenderedUrl || comparedRawUrl !== rawFinalUrl || comparedRenderedUrl !== renderedFinalUrl) problems.push("comparison references a different final document URL");
  }
  if (evidence.captureState === "partial" && (!evidence.failureCode || !evidence.failureReason)) problems.push("partial capture lacks a failure code or reason");
  if (evidence.captureState === "available" && (evidence.failureCode || evidence.failureReason)) problems.push("available capture contains an unresolved failure");
  if (evidence.captureState === "available" && evidence.validation?.candidatePass !== true) problems.push("available capture is not accepted by the shared render-truth contract");
  if (evidence.captureState === "partial") return problems.filter((problem) => problem === "partial capture lacks a failure code or reason");
  return problems;
}

function sameMaterialRenderSnapshot(left, right) {
  const fields = [
    "title", "description", "canonical", "robots", "h1", "h1Count", "headingCount",
    "wordCount", "contentCharacterCount", "contentFingerprint", "linkCount", "links",
    "schemaCount", "invalidSchemaCount", "schemaTypes"
  ];
  return fields.every((field) => comparableSnapshotValue(left[field]) === comparableSnapshotValue(right[field]));
}

function comparableSnapshotValue(value) {
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value && typeof value === "object") return JSON.stringify(value);
  if (value == null) return "__unknown__";
  return `${typeof value}:${String(value)}`;
}

function renderingTruthResult(input) {
  const expected = input.expectedCounts || {
    attemptedPages: input.attempted.length,
    availablePages: input.attempted.filter((item) => item.state === "available").length,
    partialPages: input.attempted.filter((item) => item.state === "partial").length,
    unavailablePages: input.attempted.filter((item) => item.state === "unavailable").length,
    notAttemptedPages: input.notAttempted.length,
    observedDeltaPages: null,
    noObservedDeltaPages: null
  };
  let strongestPermittedConclusion;
  if (input.candidatePass) {
    strongestPermittedConclusion = `Structurally complete per-page local-browser artifacts cover ${expected.availablePages}/${expected.attemptedPages} attempted page(s). This verifies only the saved local capture scope.`;
  } else if (input.evidenceStatus === "partial") {
    strongestPermittedConclusion = `Local rendered evidence is partial: available=${expected.availablePages}, partial=${expected.partialPages}, unavailable=${expected.unavailablePages}, not attempted=${expected.notAttemptedPages}. No rendered-scope healthy/pass conclusion is permitted.`;
  } else if (input.evidenceStatus === "unavailable") {
    strongestPermittedConclusion = `No usable rendered DOM artifact is available across ${expected.attemptedPages} attempted page(s).`;
  } else if (input.evidenceStatus === "not_requested") {
    strongestPermittedConclusion = "Target-page JavaScript rendering was not requested; rendered-DOM health remains unknown.";
  } else {
    strongestPermittedConclusion = input.problems.length
      ? `Rendered evidence needs data because ${input.problems.slice(0, 3).join("; ")}. No rendered-scope healthy/pass conclusion is permitted.`
      : "Rendered evidence needs data; no rendered-scope healthy/pass conclusion is permitted.";
  }
  return {
    requested: input.requested,
    declaredStatus: input.declaredStatus,
    evidenceStatus: input.evidenceStatus,
    candidatePass: input.candidatePass === true,
    aggregateConsistent: input.problems.length === 0,
    validAvailablePages: input.validAvailablePages,
    validPartialPages: input.validPartialPages,
    pageRows: input.pages.length,
    counts: expected,
    problems: input.problems,
    strongestPermittedConclusion,
    boundary: "Saved local Chrome/CDP artifacts are not Google rendering, indexing, ranking, traffic, or causality evidence; missing or inconsistent fields remain unknown."
  };
}

function unknownRenderingCounts() {
  return {
    attemptedPages: null,
    availablePages: null,
    partialPages: null,
    unavailablePages: null,
    notAttemptedPages: null,
    observedDeltaPages: null,
    noObservedDeltaPages: null
  };
}

function comparableHttpUrl(value) {
  try {
    const parsed = new URL(String(value || ""));
    if (!["http:", "https:"].includes(parsed.protocol)) return "";
    parsed.hash = "";
    if ((parsed.protocol === "https:" && parsed.port === "443") || (parsed.protocol === "http:" && parsed.port === "80")) parsed.port = "";
    if (parsed.pathname !== "/") parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function isSha256(value) {
  return /^[a-f0-9]{64}$/i.test(String(value || ""));
}

function isNonNegativeInteger(value) {
  const number = Number(value);
  return value !== "" && value != null && Number.isInteger(number) && number >= 0;
}

function isSuccessfulHttpStatus(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 200 && number < 400;
}

function check(input) {
  const evidence = (input.evidence || []).filter(Boolean);
  const result = input.notApplicable
    ? "not_applicable"
    : input.insufficient
    ? "insufficient_evidence"
    : input.pass
      ? "candidate_pass"
      : input.manualReview
        ? "manual_review"
        : "fail";
  const status = result === "candidate_pass" ? "[_]" : result === "not_applicable" ? "[-]" : "[ ]";
  return {
    id: input.id,
    name: input.name,
    type: input.type,
    bridgeLevel: input.level,
    scope: {
      tree: input.tree,
      branch: input.branch,
      level: input.level,
      selector: input.selector || "latest host evidence"
    },
    requiredEvidence: input.requiredEvidence || [],
    evidence,
    result,
    strongestPermittedConclusion: input.strongestPermittedConclusion || null,
    inferenceBoundary: input.inferenceBoundary || null,
    failSignal: result === "not_applicable"
      ? input.failSignal || "This branch is not applicable to the declared scope."
      : result === "insufficient_evidence"
      ? "Required evidence is missing."
      : result === "candidate_pass"
        ? ""
        : input.failSignal,
    repairRoute: input.repairRoute,
    looperOutputPermission: {
      canWrite: ["evidence", "candidate", "check_log", "backlog"],
      cannotWrite: ["authoritative_acceptance", "verified_outcome"]
    },
    status
  };
}

function buildTreeNode(tree, checks) {
  const treeChecks = checks.filter((item) => item.scope.tree === tree.id);
  const failing = treeChecks.filter((item) => item.result === "fail");
  const missing = treeChecks.filter((item) => item.result === "insufficient_evidence");
  const review = treeChecks.filter((item) => item.result === "manual_review");
  const candidate = treeChecks.filter((item) => item.result === "candidate_pass");
  const notApplicable = treeChecks.filter((item) => item.result === "not_applicable");
  const coveredBranches = new Set(treeChecks.map((item) => item.scope.branch));
  const uncoveredBranches = tree.branches.filter((branch) => !coveredBranches.has(branch));
  return {
    ...tree,
    status: uncoveredBranches.length || missing.length ? "needs_evidence" : failing.length ? "blocked" : review.length ? "manual_review" : "candidate_ready",
    counts: {
      checks: treeChecks.length,
      candidate: candidate.length,
      failing: failing.length,
      missing: missing.length,
      manualReview: review.length,
      notApplicable: notApplicable.length,
      uncoveredBranches: uncoveredBranches.length
    },
    uncoveredBranches,
    checks: treeChecks.map((item) => item.id),
    primaryNextStep: failing[0]?.repairRoute || missing[0]?.repairRoute || review[0]?.repairRoute || "Keep evidence fresh and wait for reviewer acceptance before marking outcomes verified."
  };
}

function buildSeoHandoff(evidence, checks) {
  const failing = checks.filter((item) => item.result === "fail");
  const missing = checks.filter((item) => item.result === "insufficient_evidence");
  const review = checks.filter((item) => item.result === "manual_review");
  const candidate = checks.filter((item) => item.result === "candidate_pass");
  return {
    id: `seo_handoff_${hashText(`${evidence.host}:${checks.map((item) => item.result).join(":")}`)}`,
    openLines: failing.slice(0, 8).map((item) => ({ checkId: item.id, title: item.name, repairRoute: item.repairRoute, failSignal: item.failSignal })),
    missingEvidence: missing.slice(0, 8).map((item) => ({ checkId: item.id, title: item.name, requiredEvidence: item.requiredEvidence })),
    reviewLines: review.slice(0, 8).map((item) => ({ checkId: item.id, title: item.name, repairRoute: item.repairRoute, reason: item.failSignal })),
    candidateClosedLines: candidate.slice(0, 8).map((item) => ({ checkId: item.id, title: item.name, evidence: item.evidence })),
    mustCarryForward: [
      "Do not treat [_] candidate checks as [x] accepted outcomes.",
      "Keep P0 visibility blockers ahead of growth experiments.",
      "Indexable and sitemap-listed pages are not automatically index-worthy at large scale.",
      "Protect the visible page and conversion path: content, component, navigation and link changes require desktop/mobile UX Guard and approval.",
      "Use later comparable GSC/ranking/conversion evidence before reporting an observed outcome; a causal claim needs a credible counterfactual and diagnostics."
    ],
    forbiddenDrift: [
      "Do not use estimates as verified clicks.",
      "Do not treat readiness or dry-run diagnostics as live traffic proof.",
      "Do not treat sitemap-only discovery as proof that Google considers a URL important.",
      "Do not treat title, description, H1, word-count, schema or vendor-score heuristics as P0/P1 search-engine rules.",
      "Do not add visible SEO copy, FAQ blocks, headings or internal links without first-viewport, CTA, mobile, accessibility and overlap review.",
      "Do not treat created external issues as fixed SEO work.",
      "Do not invent competitor URLs, backlinks, AI mentions, rankings, or revenue."
    ],
    nextCycleSetup: buildNextCycleSetup(failing, missing, review)
  };
}

function buildNextCycleSetup(failing, missing, review = []) {
  const routes = [...failing, ...missing, ...review].map((item) => item.repairRoute).filter(Boolean);
  return unique(routes).slice(0, 6);
}

function buildBestPracticeComparison(checks) {
  return BEST_PRACTICE_SOURCES.map((source) => {
    const matchedChecks = checks.filter((checkRow) => source.principles.some((principle) => checkMatchesPrinciple(checkRow, principle)));
    const failing = matchedChecks.filter((item) => item.result === "fail").length;
    const missing = matchedChecks.filter((item) => item.result === "insufficient_evidence").length;
    const candidate = matchedChecks.filter((item) => item.result === "candidate_pass").length;
    const manualReview = matchedChecks.filter((item) => item.result === "manual_review").length;
    const applicableCount = matchedChecks.filter((item) => item.result !== "not_applicable").length;
    const fitKnown = applicableCount > 0 && !missing && !manualReview;
    return {
      ...source,
      matchedChecks: matchedChecks.map((item) => item.id),
      candidate,
      failing,
      missing,
      manualReview,
      bestPracticeFit: fitKnown ? Math.round((candidate / applicableCount) * 100) : null,
      recommendation: failing
        ? "Resolve failing checks before treating this practice area as healthy."
        : missing
          ? "Add missing evidence before drawing conclusions from this practice area."
          : manualReview
            ? "Manual review remains open; no best-practice fit score or healthy conclusion is permitted."
            : applicableCount
              ? "Use as a candidate practice area; still requires reviewer acceptance and later outcome proof."
              : "No applicable evaluator is available for this practice area."
    };
  });
}

function checkMatchesPrinciple(checkRow, principle) {
  const haystack = `${checkRow.id} ${checkRow.name} ${checkRow.scope.tree} ${checkRow.scope.branch} ${(checkRow.requiredEvidence || []).join(" ")}`.toLowerCase();
  const aliases = {
    crawlability: ["crawl", "site audit"],
    indexability: ["index", "canonical", "sitemap"],
    helpful_content: ["content", "intent"],
    structured_data: ["schema", "structured"],
    crawl_budget: ["scale", "crawl", "sitemap", "index worthiness"],
    sitemap_discovery: ["sitemap", "orphan", "discovery"],
    scaled_content: ["template", "placeholder", "content", "scaled"],
    index_worthiness: ["index worthiness", "worth indexing", "index-worthy"],
    internal_links: ["internal", "orphan", "link"],
    people_first_content: ["content", "quality", "intent"],
    original_evidence: ["proof", "evidence"],
    trust: ["proof", "authority"],
    intent_satisfaction: ["intent", "keyword"],
    site_audit: ["site audit", "crawl", "sitemap"],
    keyword_gap: ["keyword", "matrix"],
    position_tracking: ["traffic", "rank", "gsc"],
    on_page_ideas: ["content", "page"],
    backlink_audit: ["backlink", "authority"],
    keyword_research: ["keyword"],
    competitor_analysis: ["competitor", "authority"],
    content_gap: ["content", "keyword"],
    backlinks: ["backlink", "authority"],
    evidence_synthesis: ["proof", "evidence", "outcome"],
    task_generation: ["task", "proof"],
    human_acceptance: ["proof", "acceptance", "verified"],
    no_fabricated_metrics: ["traffic", "conversion", "proof"]
  }[principle] || [principle];
  return aliases.some((alias) => haystack.includes(alias));
}

function summarizeWorkflowTree(trees, checks, handoff, bestPractices) {
  return {
    trees: trees.length,
    checks: checks.length,
    candidate: checks.filter((item) => item.result === "candidate_pass").length,
    failing: checks.filter((item) => item.result === "fail").length,
    missingEvidence: checks.filter((item) => item.result === "insufficient_evidence").length,
    manualReview: checks.filter((item) => item.result === "manual_review").length,
    openLines: handoff.openLines.length,
    bestPracticeSources: bestPractices.length,
    bestPracticeAverageFit: bestPractices.some((item) => item.bestPracticeFit != null)
      ? Math.round(bestPractices.filter((item) => item.bestPracticeFit != null).reduce((sum, item) => sum + item.bestPracticeFit, 0) / bestPractices.filter((item) => item.bestPracticeFit != null).length)
      : null,
    treeStatusCounts: countBy(trees, "status")
  };
}

function isVerifiedTraffic(snapshot) {
  return isVerifiedGscTrafficSnapshot(snapshot) && Array.isArray(snapshot.rows);
}

function authorityEvidenceIsDecisionReady(backlinkSnapshot, aiSnapshot) {
  const backlinkSummary = backlinkSnapshot && backlinkSnapshot.summary || {};
  const aiSummary = aiSnapshot && aiSnapshot.summary || {};
  const backlinkReady = Boolean(backlinkSnapshot && (
    Number(backlinkSummary.analyticsRows || backlinkSummary.auditRows || backlinkSummary.domainRows || 0) > 0
    || backlinkSummary.riskAssessmentStatus === "available"
  ));
  const aiReady = Boolean(aiSnapshot && Number(aiSummary.observedMentions || 0) > 0 && Number(aiSummary.needsData || 0) === 0);
  return backlinkReady || aiReady;
}

function authorityEvidenceFailSignal(backlinkSnapshot, aiSnapshot) {
  if (!backlinkSnapshot && !aiSnapshot) return "No backlink or AI visibility comparison evidence is available.";
  const backlinkSummary = backlinkSnapshot && backlinkSnapshot.summary || {};
  const aiSummary = aiSnapshot && aiSnapshot.summary || {};
  const parts = [];
  if (backlinkSnapshot) parts.push(`backlink risk assessment=${backlinkSummary.riskAssessmentStatus || "unknown"}`);
  if (aiSnapshot) parts.push(`AI observed mentions=${Number(aiSummary.observedMentions || 0)}, needs data=${Number(aiSummary.needsData || aiSummary.unknownMentions || 0)}`);
  return `${parts.join("; ")}. Imported rows alone are not a healthy-state conclusion.`;
}

function hasTraceableProof(proof = {}) {
  const text = `${proof.note || ""} ${proof.url || ""} ${proof.evidenceId || ""} ${proof.screenshotId || ""}`;
  if (proof.url || proof.evidenceId || proof.screenshotId) return true;
  return /\b(ev|evidence|import|job|run|PR|https?:\/\/|screenshot|snapshot|verifier)\b/i.test(text);
}

function filterByHost(rows, host, valueFn) {
  if (!host) return [];
  return rows.filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host;
  });
}

function filterTasks(tasks, host) {
  if (!host) return [];
  return tasks.filter((task) => task.host === host || normalizeHost(task.site) === host || hostFromUrl(task.url) === host);
}

function latest(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  return [...rows].sort((left, right) => evidenceTime(right) - evidenceTime(left))[0] || null;
}

function evidenceTime(row = {}) {
  for (const value of [row.completedAt, row.createdAt, row.generatedAt, row.updatedAt, row.timestamp]) {
    const parsed = Date.parse(String(value || ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function nonnegativeIntegerOrNull(value) {
  const number = Number(value);
  return value !== "" && value != null && Number.isInteger(number) && number >= 0 ? number : null;
}

function firstNonnegativeInteger(...values) {
  for (const value of values) {
    const normalized = nonnegativeIntegerOrNull(value);
    if (normalized != null) return normalized;
  }
  return null;
}

function renderScopeIsDeclared(siteAudit, truth) {
  if (!siteAudit || !truth?.candidatePass) return false;
  const coverage = siteAudit.crawlCoverage || siteAudit.crawl || {};
  const observed = nonnegativeIntegerOrNull(coverage.crawledPages);
  const discovered = nonnegativeIntegerOrNull(coverage.discoveredUrls);
  const attempted = nonnegativeIntegerOrNull(truth.counts?.attemptedPages);
  return observed != null && discovered != null && attempted != null
    && observed === discovered
    && attempted === observed
    && coverage.evidenceStatus === "available";
}

function unique(rows) {
  return [...new Set(rows)];
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  BEST_PRACTICE_SOURCES,
  TREE_DEFINITIONS,
  auditRenderingEvidenceTruth,
  sitemapEvidence,
  buildSeoWorkflowTree
};

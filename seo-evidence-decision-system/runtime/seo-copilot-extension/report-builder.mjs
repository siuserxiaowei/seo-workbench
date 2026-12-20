import { buildTrafficInsights, isVerifiedGscSnapshot, isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";
import { buildAuthorityVisibilitySnapshot } from "./authority-visibility.mjs";
import { buildCompetitorStrategy } from "./competitor-strategy.mjs";
import { buildVerificationCenter } from "./verification-center.mjs";
import { buildContentQualitySnapshot } from "./content-quality.mjs";
import { enrichBriefsWithSerpEvidence } from "./serp-evidence.mjs";
import { buildImpactEffortMatrix } from "./impact-effort.mjs";
import { buildChangeLogTimeline } from "./change-log.mjs";
import { buildEntityBrandSnapshot } from "./entity-brand-seo.mjs";
import { buildLocalSeoSnapshot } from "./local-seo.mjs";
import { buildInternationalSeoSnapshot } from "./international-seo.mjs";
import { buildScheduleState } from "./schedule-config.mjs";
import { buildAgentReview } from "./agent-review.mjs";
import { buildPositionTrackingSnapshot } from "./position-tracking.mjs";
import { buildOnPageIdeasSnapshot } from "./on-page-ideas.mjs";
import { buildDecayFreshnessSnapshot } from "./decay-freshness.mjs";
import { buildFrameworkTemplateSnapshot } from "./framework-fix-templates.mjs";
import { buildKeywordStructureMap } from "./keyword-matrix.mjs";
import { buildKeywordIntelligenceSnapshot } from "./keyword-intelligence.mjs";
import { buildUrlInventorySnapshot } from "./url-inventory.mjs";
import { buildBacklinkIntelligenceSnapshot } from "./backlink-intelligence.mjs";
import { buildAiVisibilityIntelligenceSnapshot } from "./ai-visibility-intelligence.mjs";
import { buildBusinessImpactForecast } from "./business-impact-forecast.mjs";
import { buildOutcomeValidationSnapshot, normalizeOutcomeValidationSnapshot } from "./outcome-validation.mjs";
import { buildPrdCoverage } from "./prd-coverage.mjs";
import { auditRenderingEvidenceTruth, buildSeoWorkflowTree, sitemapEvidence } from "./seo-workflow-tree.mjs";

function buildWorkbenchReport(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const now = input.generatedAt || new Date().toISOString();
  const pageAudits = filterByHost(db.audits || [], host, (item) => item.url || item.origin || item.host);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const urlInspections = filterByHost(db.urlInspections || [], host, (item) => item.host || item.site);
  const urlInventories = filterByHost(db.urlInventories || [], host, (item) => item.host || item.site);
  const sitemapDiagnostics = filterByHost(db.sitemapDiagnostics || [], host, (item) => item.host || item.site);
  const backlinkIntelligenceSnapshots = filterByHost(db.backlinkIntelligenceSnapshots || [], host, (item) => item.host || item.site);
  const aiVisibilityIntelligenceSnapshots = filterByHost(db.aiVisibilityIntelligenceSnapshots || [], host, (item) => item.host || item.site);
  const matrices = filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site);
  const keywordStructureMaps = filterByHost(db.keywordStructureMaps || [], host, (item) => item.host || item.site);
  const keywordIntelligenceSnapshots = filterByHost(db.keywordIntelligenceSnapshots || [], host, (item) => item.host || item.site);
  const serpEvidenceSnapshots = filterByHost(db.serpEvidenceSnapshots || [], host, (item) => item.host || item.site);
  const conversionSnapshots = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const logAnalysisSnapshots = filterByHost(db.logAnalysisSnapshots || [], host, (item) => item.host || item.site);
  const internalLinkGraphs = filterByHost(db.internalLinkGraphs || [], host, (item) => item.host || item.site);
  const pageSpeedSnapshots = filterByHost(db.pageSpeedSnapshots || [], host, (item) => item.host || item.site);
  const businessImpactForecasts = filterByHost(db.businessImpactForecasts || [], host, (item) => item.host || item.site);
  const outcomeValidationSnapshots = filterByHost(db.outcomeValidationSnapshots || [], host, (item) => item.host || item.site);
  const impactEffortSnapshots = filterByHost(db.impactEffortSnapshots || [], host, (item) => item.host || item.site);
  const entityBrandSnapshots = filterByHost(db.entityBrandSnapshots || [], host, (item) => item.host || item.site);
  const localSeoSnapshots = filterByHost(db.localSeoSnapshots || [], host, (item) => item.host || item.site);
  const internationalSeoSnapshots = filterByHost(db.internationalSeoSnapshots || [], host, (item) => item.host || item.site);
  const positionTrackingSnapshots = filterByHost(db.positionTrackingSnapshots || [], host, (item) => item.host || item.site);
  const onPageIdeasSnapshots = filterByHost(db.onPageIdeasSnapshots || [], host, (item) => item.host || item.site);
  const decayFreshnessSnapshots = filterByHost(db.decayFreshnessSnapshots || [], host, (item) => item.host || item.site);
  const frameworkTemplateSnapshots = filterByHost(db.frameworkTemplateSnapshots || [], host, (item) => item.host || item.site);
  const latestPageSpeed = latest(pageSpeedSnapshots);
  const latestBusinessImpact = latest(businessImpactForecasts) || buildBusinessImpactForecast(db, { host, generatedAt: now });
  const latestOutcomeValidation = normalizeOutcomeValidationSnapshot(latest(outcomeValidationSnapshots)) || buildOutcomeValidationSnapshot(db, { host, generatedAt: now });
  const latestImpactEffort = latest(impactEffortSnapshots) || buildImpactEffortMatrix(db, { host, generatedAt: now });
  const latestEntityBrand = latest(entityBrandSnapshots) || buildEntityBrandSnapshot(db, { host, generatedAt: now });
  const latestLocalSeo = latest(localSeoSnapshots) || buildLocalSeoSnapshot(db, { host, generatedAt: now });
  const latestInternationalSeo = latest(internationalSeoSnapshots) || buildInternationalSeoSnapshot(db, { host, generatedAt: now });
  const latestInternalLinkGraph = latest(internalLinkGraphs);
  const briefs = enrichBriefsWithSerpEvidence(filterByHost(db.contentBriefs || [], host, (item) => item.host || item.site || item.targetUrl), serpEvidenceSnapshots);
  const tasks = filterTasks(db.tasks || [], host);
  const jobs = filterByHost(db.jobs || [], host, (item) => item.host || item.siteId);
  const traffic = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscTrafficSnapshot));
  const trafficInsights = traffic ? buildTrafficInsights(traffic, { host }) : null;
  const gscReadiness = latest(filterByHost(db.gscReadinessSnapshots || [], host, (item) => item.host || item.site)) || normalizeGscReadiness(input.gscReadiness || input.gscServiceAccountReadiness || null, host);
  const estimate = latest(filterByHost(db.trafficEstimates || [], host, (item) => item.host || item.site || item.url));
  const aiObservations = filterByHost(db.aiObservations || [], host, (item) => item.host || item.site || item.targetUrl);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const authorityVisibility = buildAuthorityVisibilitySnapshot(semrushImports, { host, generatedAt: now });
  const competitorStrategy = buildCompetitorStrategy(semrushImports, { host, generatedAt: now });
  const latestOnPageIdeas = latest(onPageIdeasSnapshots) || buildOnPageIdeasSnapshot(semrushImports, { host, generatedAt: now });
  const latestDecayFreshness = normalizeDecayFreshnessForReport(latest(decayFreshnessSnapshots) || buildDecayFreshnessSnapshot(db, { host, generatedAt: now }));
  const latestFrameworkTemplates = latest(frameworkTemplateSnapshots) || buildFrameworkTemplateSnapshot(db, { host, generatedAt: now });
  const verification = buildVerificationCenter(db, { host, generatedAt: now });
  const quality = latest(filterByHost(db.contentQualitySnapshots || [], host, (item) => item.host || item.site)) || buildContentQualitySnapshot(db, { host, generatedAt: now });
  const latestSiteAudit = latest(siteAudits);
  const latestUrlInspection = latest(urlInspections);
  const latestUrlInventory = latest(urlInventories) || buildUrlInventorySnapshot(db, { host, generatedAt: now });
  const latestSitemapDiagnostics = latest(sitemapDiagnostics);
  const sitemapData = sitemapReportData(latestSitemapDiagnostics);
  const latestBacklinkIntelligence = latest(backlinkIntelligenceSnapshots) || buildBacklinkIntelligenceSnapshot(semrushImports, { host, generatedAt: now });
  const latestAiVisibilityIntelligence = latest(aiVisibilityIntelligenceSnapshots) || buildAiVisibilityIntelligenceSnapshot(semrushImports, { host, generatedAt: now });
  const latestMatrix = latest(matrices);
  const latestKeywordStructure = latest(keywordStructureMaps) || buildKeywordStructureMap(filterByHost(db.semrushImports || [], host, (item) => item.host || item.site), { host, generatedAt: now });
  const latestKeywordIntelligence = latest(keywordIntelligenceSnapshots) || buildKeywordIntelligenceSnapshot(filterByHost(db.semrushImports || [], host, (item) => item.host || item.site), { host, generatedAt: now });
  const changeLog = buildChangeLogTimeline(db, { host, generatedAt: now, limit: 200 });
  const scheduleState = buildScheduleState(db, { host });
  const agentReview = latest(filterByHost(db.agentReviews || [], host, (item) => item.host || item.site)) || buildAgentReview(db, { host, generatedAt: now });
  const latestPositionTracking = latest(positionTrackingSnapshots) || buildPositionTrackingSnapshot(semrushImports, { host, generatedAt: now });
  const prdCoverage = buildPrdCoverage({
    generatedAt: now,
    exists: (file) => Boolean(input.verifierFileExists ? input.verifierFileExists(file) : true),
    verifierRuns: db.verifierRuns || []
  });
  const seoWorkflowTree = buildSeoWorkflowTree(db, { host, generatedAt: now });
  const workflowTruth = workflowTruthSummary(seoWorkflowTree);
  const screenReaderSummary = buildReportScreenReaderSummary({
    host,
    latestSiteAudit,
    latestUrlInspection,
    latestUrlInventory,
    latestSitemapDiagnostics,
    latestMatrix,
    latestKeywordIntelligence,
    latestBusinessImpact,
    latestOutcomeValidation,
    verification,
    tasks,
    jobs,
    gscReadiness,
    traffic,
    trafficInsights,
    estimate,
    prdCoverage,
    semrushImports,
    seoWorkflowTree
  });

  const report = [
    "# SEO Copilot Workbench Report",
    "",
    `Generated: ${now}`,
    `Host: ${host || "all"}`,
    "",
    "## Screen Reader Action Summary",
    screenReaderSummarySection(screenReaderSummary),
    "",
    "## Executive Summary",
    `- Page audits: ${pageAudits.length}`,
    `- Latest Site Audit: ${latestSiteAudit ? `${observedCount(latestSiteAudit.pageCount)} pages / ${observedCount(latestSiteAudit.issueCount)} issues / ${observedCount(latestSiteAudit.taskCount)} tasks` : "unavailable"}`,
    `- URL Inspection: ${latestUrlInspection ? `${latestUrlInspection.rowCount || 0} URLs / ${latestUrlInspection.taskCount || 0} tasks / ${latestUrlInspection.summary?.acceptedExclusions || 0} accepted exclusions` : "unavailable"}`,
    `- URL Inventory: ${latestUrlInventory ? `${latestUrlInventory.rowCount || 0} URLs / ${latestUrlInventory.taskCount || 0} tasks / missing sitemap=${display(latestUrlInventory.summary?.indexableMissingSitemap)} / sitemap bad=${display(latestUrlInventory.summary?.sitemapNonIndexable)}` : "unavailable"}`,
    `- Sitemap Diagnostics: ${sitemapData.label}`,
    `- Backlink Intelligence: ${latestBacklinkIntelligence ? `${summaryMetric(latestBacklinkIntelligence.rowCount)} rows / ref domains=${summaryMetric(latestBacklinkIntelligence.summary?.referringDomains)} / risk=${summaryMetric(latestBacklinkIntelligence.summary?.riskLinks)} / outreach=${summaryMetric(latestBacklinkIntelligence.summary?.outreachOpportunities)}` : "unavailable"}`,
    `- AI Visibility Intelligence: ${latestAiVisibilityIntelligence ? `${latestAiVisibilityIntelligence.rowCount || 0} prompts / observed=${latestAiVisibilityIntelligence.summary?.observedMentions ?? "unavailable"} / needs data=${latestAiVisibilityIntelligence.summary?.needsData ?? "unavailable"} / mention gaps=${latestAiVisibilityIntelligence.summary?.mentionGaps ?? "unavailable"} / citation gaps=${latestAiVisibilityIntelligence.summary?.citationGaps ?? "unavailable"}` : "unavailable"}`,
    `- Keyword Matrix: ${latestMatrix ? `${latestMatrix.rowCount || 0} keywords / ${latestMatrix.taskCount || 0} tasks / ${latestMatrix.briefCount || 0} briefs` : "unavailable"}`,
    `- Keyword Structure Map: ${latestKeywordStructure ? `${latestKeywordStructure.keywordCount || 0} keywords / ${latestKeywordStructure.patternCount || 0} patterns / missing page patterns=${latestKeywordStructure.missingLandingPagePatternCount || 0}` : "unavailable"}`,
    `- Keyword Intelligence: ${latestKeywordIntelligence ? `${latestKeywordIntelligence.rowCount || 0} keywords / questions=${latestKeywordIntelligence.summary?.questions || 0} / opportunities=${latestKeywordIntelligence.summary?.opportunities || 0} / tasks=${latestKeywordIntelligence.taskCount || 0}` : "unavailable"}`,
    `- SERP Evidence: ${serpEvidenceSnapshots.length ? `${serpEvidenceSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0)} imported rows / ${serpEvidenceSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0)} tasks` : "unavailable"}`,
    `- Conversions: ${conversionSnapshots.length ? `${conversionSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0)} landing-page rows / ${conversionSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0)} tasks` : "unavailable"}`,
    `- Log Analysis: ${logAnalysisSnapshots.length ? `${logAnalysisSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0)} log rows / ${logAnalysisSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0)} tasks` : "unavailable"}`,
    `- Internal Link Graph: ${latestInternalLinkGraph ? `${latestInternalLinkGraph.pageCount || 0} pages / ${latestInternalLinkGraph.edgeCount || 0} edges / ${latestInternalLinkGraph.taskCount || 0} tasks` : "unavailable"}`,
    `- PageSpeed / CWV: ${latestPageSpeed ? `${latestPageSpeed.rowCount || 0} URLs / ${latestPageSpeed.taskCount || 0} tasks / poor field CWV=${latestPageSpeed.summary?.poorCwv || 0} / poor lab=${latestPageSpeed.summary?.poorLab || 0} / ambiguous=${latestPageSpeed.summary?.missingSourceRows || 0}` : "unavailable"}`,
    `- Business Impact: ${latestBusinessImpact ? `${latestBusinessImpact.rowCount || 0} calibrated-model opportunities / value forecasts=${latestBusinessImpact.summary?.valueForecastAvailable || 0} / click-gain model=${latestBusinessImpact.rowCount ? "available" : "not available"} / tasks=${latestBusinessImpact.taskCount || 0}` : "unavailable"}`,
    `- Outcome Validation V2: ${latestOutcomeValidation ? `${latestOutcomeValidation.rowCount || 0} tasks checked / observed=${latestOutcomeValidation.summary?.observedChange ?? 0} / uncertain=${latestOutcomeValidation.summary?.statisticallyUncertain ?? 0} / likely (non-causal)=${latestOutcomeValidation.summary?.likelyImprovement ?? 0} / causal with control=${latestOutcomeValidation.summary?.causalEstimateWithControl ?? 0} / regressed=${latestOutcomeValidation.summary?.regressed ?? 0} / waiting=${latestOutcomeValidation.summary?.awaitingFollowup ?? 0}` : "unavailable"}`,
    `- Impact / Effort: ${latestImpactEffort ? `${latestImpactEffort.cardCount || 0} cards / ${latestImpactEffort.taskCount || 0} tasks / business proof=${latestImpactEffort.summary?.businessImpactAvailable || 0}` : "unavailable"}`,
    `- Entity / Brand SEO: ${latestEntityBrand ? `${latestEntityBrand.rowCount || 0} checks / ${latestEntityBrand.taskCount || 0} tasks / AI rows=${latestEntityBrand.summary?.aiRows || 0}` : "unavailable"}`,
    `- Local SEO: ${latestLocalSeo ? `${latestLocalSeo.rowCount || 0} checks / ${latestLocalSeo.taskCount || 0} tasks / locations=${latestLocalSeo.summary?.locations || 0} / city pages=${latestLocalSeo.summary?.cityPages || 0}` : "unavailable"}`,
    `- International SEO: ${latestInternationalSeo ? `${latestInternationalSeo.rowCount || 0} checks / ${latestInternationalSeo.taskCount || 0} tasks / locales=${latestInternationalSeo.summary?.locales || 0} / return issues=${latestInternationalSeo.summary?.returnIssues || 0}` : "unavailable"}`,
    `- Task queue: ${tasks.length} tasks (${taskStatusSummary(tasks)})`,
    `- Jobs: ${jobs.length} runs (${jobStatusSummary(jobs)})`,
    `- Change Log: ${changeLog.count || 0} events / verified tasks=${changeLog.summary?.verifiedTasks || 0} / failed jobs=${changeLog.summary?.failedJobs || 0}`,
    `- Schedules: ${scheduleState.count || 0} configured / active=${scheduleState.summary?.active || 0} / destination=web workbench`,
    `- Agent Review: ${agentReview.agentCount || 0} agents / ${agentReview.recommendationCount || 0} recommendations / high risk=${agentReview.summary?.highRisk || 0}`,
    `- Position Tracking: ${latestPositionTracking ? `${latestPositionTracking.rowCount || 0} keywords / lost=${latestPositionTracking.summary?.lost || 0} / losers=${latestPositionTracking.summary?.losers || 0} / winners=${latestPositionTracking.summary?.winners || 0}` : "unavailable"}`,
    `- On Page Ideas: ${latestOnPageIdeas ? `${latestOnPageIdeas.rowCount || 0} ideas / ${latestOnPageIdeas.pageCount || 0} pages / ${latestOnPageIdeas.taskCount || 0} tasks` : "unavailable"}`,
    `- Decay/Freshness: ${latestDecayFreshness ? `${latestDecayFreshness.rowCount || 0} pages / observed=${display(latestDecayFreshness.summary?.observedChanges)} / uncertain=${display(latestDecayFreshness.summary?.statisticallyUncertain)} / freshness review=${display(latestDecayFreshness.summary?.freshnessManualReview)} / needs data=${display(latestDecayFreshness.summary?.needsData)}` : "unavailable"}`,
    `- Framework Templates: ${latestFrameworkTemplates ? `${latestFrameworkTemplates.templateCount || 0} templates / framework=${latestFrameworkTemplates.framework || "generic"}` : "unavailable"}`,
    `- GSC Readiness: ${gscReadiness ? `${gscReadiness.status || "unknown"} / service account=${gscReadiness.serviceAccountStatus || "unknown"} / rows=${summaryMetric(firstObservedNumber(gscReadiness.searchRows))}` : "unavailable"}`,
    `- PRD Coverage: ${display(prdCoverage.summary.declaredCapabilities)} declared capabilities / verified=${display(prdCoverage.summary.verifiedCapabilities)} / actions=${prdCoverage.actionItems.length || 0} / external limits=${prdCoverage.summary.externalLimits || 0}`,
    `- SEO Workflow Tree: ${observedCount(seoWorkflowTree.summary?.trees)} trees / ${observedCount(seoWorkflowTree.summary?.checks)} checks / open=${workflowTruth.openCount} / best-practice fit=${workflowTruth.fitLabel}`,
    `- Traffic: ${traffic ? trafficSummary(traffic) : "no provenance-bound GSC traffic snapshot"}`,
    estimate ? `- Third-party estimate: ${estimateSummary(estimate)}` : "- Third-party estimate: unavailable",
    "",
    "## Data Integrity",
    "- Search Analytics rows distinguish provider_verified, imported_export, and legacy_unbound evidence; a user export is never presented as a provider API response.",
    "- GSC readiness reports only safe diagnostics and never includes private keys, access tokens, refresh tokens, client secrets, cookies, or authorization headers.",
    "- Third-party traffic estimates are labeled as estimates and are not treated as real Search Console clicks.",
    "- URL Inventory merges local crawl/Site Audit and imported URL Inspection evidence only; it is not live Google indexing proof.",
    "- Sitemap Diagnostics reads public XML and local evidence only; it is not GSC submitted/discovered status.",
    "- Keyword Intelligence uses imported Keyword Overview/Magic CSV only; it does not query Google or Semrush live.",
    "- Backlink Intelligence uses imported backlink CSV only; disavow/outreach decisions require manual proof.",
    "- AI Visibility Intelligence uses imported prompt observations only; it is not live AI-search coverage proof.",
    "- Business Impact uses verified GSC opportunity rows plus imported conversion/value evidence only; missing revenue/value remains unavailable.",
    "- Outcome Validation separates observations from inference: task status, proof notes, technical fixes, and point deltas alone are not ranking, click, conversion, likely-improvement, or causal proof.",
    "- International SEO uses local crawl/profile/sitemap evidence only; it does not claim Google-selected locale, live indexing or geo-SERP behavior.",
    "- Tasks require proof before they can be marked verified.",
    "",
    "## Site Audit",
    siteAuditSection(latestSiteAudit),
    "",
    "## SEO Workflow Tree",
    seoWorkflowTreeSection(seoWorkflowTree),
    "",
    "## URL Inspection",
    urlInspectionSection(latestUrlInspection),
    "",
    "## URL Inventory / Sitemap Coverage",
    urlInventorySection(latestUrlInventory),
    "",
    "## Sitemap Diagnostics",
    sitemapDiagnosticsSection(latestSitemapDiagnostics),
    "",
    "## Backlink Intelligence",
    backlinkIntelligenceSection(latestBacklinkIntelligence),
    "",
    "## AI Visibility Intelligence",
    aiVisibilityIntelligenceSection(latestAiVisibilityIntelligence),
    "",
    "## Keyword Matrix",
    keywordMatrixSection(latestMatrix),
    "",
    "## Keyword Structure Map",
    keywordStructureSection(latestKeywordStructure),
    "",
    "## Keyword Intelligence",
    keywordIntelligenceSection(latestKeywordIntelligence),
    "",
    "## Content Briefs",
    briefSection(briefs),
    "",
    "## SERP Evidence",
    serpEvidenceSection(serpEvidenceSnapshots),
    "",
    "## Task Queue",
    taskSection(tasks),
    "",
    "## Job History",
    jobSection(jobs),
    "",
    "## Change Log Timeline",
    changeLogSection(changeLog),
    "",
    "## Schedule Automation",
    scheduleSection(scheduleState),
    "",
    "## Agent Review",
    agentReviewSection(agentReview),
    "",
    "## Position Tracking",
    positionTrackingSection(latestPositionTracking),
    "",
    "## On Page Ideas",
    onPageIdeasSection(latestOnPageIdeas),
    "",
    "## Decay / Freshness",
    decayFreshnessSection(latestDecayFreshness),
    "",
    "## Framework Fix Templates",
    frameworkTemplateSection(latestFrameworkTemplates),
    "",
    "## Verification Center",
    verificationSection(verification),
    "",
    "## PRD Coverage",
    prdCoverageSection(prdCoverage),
    "",
    "## Content Quality",
    contentQualitySection(quality),
    "",
    "## GSC Readiness",
    gscReadinessSection(gscReadiness),
    "",
    "## Traffic",
    trafficSection(traffic, estimate, trafficInsights),
    "",
    "## Conversion Insights",
    conversionSection(conversionSnapshots),
    "",
    "## Log Analysis",
    logAnalysisSection(logAnalysisSnapshots),
    "",
    "## Internal Link Graph",
    internalLinkGraphSection(latestInternalLinkGraph),
    "",
    "## PageSpeed / Core Web Vitals",
    pageSpeedSection(latestPageSpeed),
    "",
    "## Business Impact Forecast",
    businessImpactSection(latestBusinessImpact),
    "",
    "## Outcome Validation",
    outcomeValidationSection(latestOutcomeValidation),
    "",
    "## Impact / Effort Matrix",
    impactEffortSection(latestImpactEffort),
    "",
    "## Entity / Brand SEO",
    entityBrandSection(latestEntityBrand),
    "",
    "## Local SEO",
    localSeoSection(latestLocalSeo),
    "",
    "## International SEO",
    internationalSeoSection(latestInternationalSeo),
    "",
    "## Backlink Authority",
    backlinkAuthoritySection(authorityVisibility.backlink),
    "",
    "## Competitor Strategy",
    competitorStrategySection(competitorStrategy),
    "",
    "## AI Visibility",
    aiVisibilitySection(aiObservations, authorityVisibility.ai),
    "",
    "## Evidence Ledger",
    evidenceSection({ pageAudits, latestSiteAudit, latestMatrix, traffic, estimate, authorityVisibility })
  ].join("\n");

  return {
    ok: true,
    generatedAt: now,
    host,
    format: "markdown",
    summary: {
      pageAudits: pageAudits.length,
      siteAudits: siteAudits.length,
      urlInspections: urlInspections.length,
      urlInventories: urlInventories.length,
      urlInventoryRows: latestUrlInventory ? latestUrlInventory.rowCount || 0 : 0,
      urlInventoryTasks: latestUrlInventory ? latestUrlInventory.taskCount || 0 : 0,
      urlInventoryMissingSitemap: latestUrlInventory?.summary?.indexableMissingSitemap ?? null,
      urlInventorySitemapBad: latestUrlInventory?.summary?.sitemapNonIndexable ?? null,
      sitemapDiagnosticsSnapshots: sitemapDiagnostics.length,
      sitemapDiagnosticsCoverage: sitemapData.coverage,
      sitemapDiagnosticsObservedUrls: sitemapData.observed,
      sitemapDiagnosticsRows: sitemapData.total,
      sitemapDiagnosticsTasks: sitemapData.tasks,
      sitemapDiagnostics4xx: sitemapData.clientErrors,
      sitemapDiagnostics5xx: sitemapData.serverErrors,
      sitemapDiagnosticsNoindex: sitemapData.noindex,
      keywordMatrices: matrices.length,
      keywordStructureMaps: keywordStructureMaps.length,
      keywordIntelligenceSnapshots: keywordIntelligenceSnapshots.length,
      keywordIntelligenceRows: latestKeywordIntelligence ? latestKeywordIntelligence.rowCount || 0 : 0,
      keywordIntelligenceTotalVolume: latestKeywordIntelligence ? latestKeywordIntelligence.summary?.totalVolume || 0 : 0,
      keywordIntelligenceQuestions: latestKeywordIntelligence ? latestKeywordIntelligence.summary?.questions || 0 : 0,
      keywordIntelligenceOpportunities: latestKeywordIntelligence ? latestKeywordIntelligence.summary?.opportunities || 0 : 0,
      keywordIntelligenceTasks: latestKeywordIntelligence ? latestKeywordIntelligence.taskCount || 0 : 0,
      serpEvidenceSnapshots: serpEvidenceSnapshots.length,
      serpEvidenceRows: serpEvidenceSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0),
      serpEvidenceTasks: serpEvidenceSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0),
      conversionSnapshots: conversionSnapshots.length,
      conversionRows: conversionSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0),
      conversionTasks: conversionSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0),
      logAnalysisSnapshots: logAnalysisSnapshots.length,
      logRows: logAnalysisSnapshots.reduce((sum, item) => sum + Number(item.rowCount || 0), 0),
      logTasks: logAnalysisSnapshots.reduce((sum, item) => sum + Number(item.taskCount || 0), 0),
      internalLinkGraphs: internalLinkGraphs.length,
      internalLinkPages: latestInternalLinkGraph ? latestInternalLinkGraph.pageCount || 0 : 0,
      internalLinkEdges: latestInternalLinkGraph ? latestInternalLinkGraph.edgeCount || 0 : 0,
      internalLinkTasks: latestInternalLinkGraph ? latestInternalLinkGraph.taskCount || 0 : 0,
      pageSpeedSnapshots: pageSpeedSnapshots.length,
      pageSpeedRows: latestPageSpeed ? latestPageSpeed.rowCount || 0 : 0,
      pageSpeedTasks: latestPageSpeed ? latestPageSpeed.taskCount || 0 : 0,
      poorCwv: latestPageSpeed ? latestPageSpeed.summary?.poorCwv || 0 : 0,
      poorLab: latestPageSpeed ? latestPageSpeed.summary?.poorLab || 0 : 0,
      pageSpeedAmbiguous: latestPageSpeed ? latestPageSpeed.summary?.missingSourceRows || 0 : 0,
      businessImpactSnapshots: businessImpactForecasts.length,
      businessImpactRows: latestBusinessImpact ? latestBusinessImpact.rowCount || 0 : 0,
      businessImpactTasks: latestBusinessImpact ? latestBusinessImpact.taskCount || 0 : 0,
      businessImpactEstimatedClickGain: latestBusinessImpact ? latestBusinessImpact.summary?.estimatedClickGain || 0 : 0,
      businessImpactEstimatedConversions: latestBusinessImpact ? latestBusinessImpact.summary?.estimatedConversions || 0 : 0,
      businessImpactEstimatedValue: latestBusinessImpact ? latestBusinessImpact.summary?.estimatedValue || 0 : 0,
      businessImpactValueForecasts: latestBusinessImpact ? latestBusinessImpact.summary?.valueForecastAvailable || 0 : 0,
      businessImpactMissingProof: latestBusinessImpact ? latestBusinessImpact.summary?.missingConversionProof || 0 : 0,
      outcomeValidationSnapshots: outcomeValidationSnapshots.length,
      outcomeValidationRows: latestOutcomeValidation ? latestOutcomeValidation.rowCount || 0 : 0,
      outcomeValidationTasks: latestOutcomeValidation ? latestOutcomeValidation.taskCount || 0 : 0,
      outcomeValidationObservedChange: latestOutcomeValidation ? latestOutcomeValidation.summary?.observedChange || 0 : 0,
      outcomeValidationStatisticallyUncertain: latestOutcomeValidation ? latestOutcomeValidation.summary?.statisticallyUncertain || 0 : 0,
      outcomeValidationLikelyImprovement: latestOutcomeValidation ? latestOutcomeValidation.summary?.likelyImprovement || 0 : 0,
      outcomeValidationCausalEstimate: latestOutcomeValidation ? latestOutcomeValidation.summary?.causalEstimateWithControl || 0 : 0,
      outcomeValidationRegressed: latestOutcomeValidation ? latestOutcomeValidation.summary?.regressed || 0 : 0,
      outcomeValidationNoMeasurableChange: latestOutcomeValidation ? latestOutcomeValidation.summary?.noMeasurableChange || 0 : 0,
      outcomeValidationProofWithoutOutcome: latestOutcomeValidation ? latestOutcomeValidation.summary?.proofWithoutOutcome || 0 : 0,
      outcomeValidationAwaitingFollowup: latestOutcomeValidation ? latestOutcomeValidation.summary?.awaitingFollowup || 0 : 0,
      impactEffortSnapshots: impactEffortSnapshots.length,
      impactEffortCards: latestImpactEffort ? latestImpactEffort.cardCount || 0 : 0,
      impactEffortTasks: latestImpactEffort ? latestImpactEffort.taskCount || 0 : 0,
      impactEffortBusinessProof: latestImpactEffort ? latestImpactEffort.summary?.businessImpactAvailable || 0 : 0,
      entityBrandSnapshots: entityBrandSnapshots.length,
      entityBrandRows: latestEntityBrand ? latestEntityBrand.rowCount || 0 : 0,
      entityBrandTasks: latestEntityBrand ? latestEntityBrand.taskCount || 0 : 0,
      entityBrandMissing: latestEntityBrand ? latestEntityBrand.summary?.missing || 0 : 0,
      entityBrandWeak: latestEntityBrand ? latestEntityBrand.summary?.weak || 0 : 0,
      localSeoSnapshots: localSeoSnapshots.length,
      localSeoRows: latestLocalSeo ? latestLocalSeo.rowCount || 0 : 0,
      localSeoTasks: latestLocalSeo ? latestLocalSeo.taskCount || 0 : 0,
      localSeoMissing: latestLocalSeo ? latestLocalSeo.summary?.missing || 0 : 0,
      localSeoWeak: latestLocalSeo ? latestLocalSeo.summary?.weak || 0 : 0,
      internationalSeoSnapshots: internationalSeoSnapshots.length,
      internationalSeoRows: latestInternationalSeo ? latestInternationalSeo.rowCount || 0 : 0,
      internationalSeoTasks: latestInternationalSeo ? latestInternationalSeo.taskCount || 0 : 0,
      internationalSeoMissing: latestInternationalSeo ? latestInternationalSeo.summary?.missing || 0 : 0,
      internationalSeoWeak: latestInternationalSeo ? latestInternationalSeo.summary?.weak || 0 : 0,
      internationalSeoReturnIssues: latestInternationalSeo ? latestInternationalSeo.summary?.returnIssues || 0 : 0,
      briefs: briefs.length,
      tasks: tasks.length,
      jobs: jobs.length,
      failedJobs: jobs.filter((job) => job.status === "failed").length,
      changeLogEvents: changeLog.count || 0,
      changeLogVerifiedTasks: changeLog.summary?.verifiedTasks || 0,
      changeLogFailedJobs: changeLog.summary?.failedJobs || 0,
      scheduleCount: scheduleState.count || 0,
      scheduleActive: scheduleState.summary?.active || 0,
      schedulePaused: scheduleState.summary?.paused || 0,
      agentReviewAgents: agentReview.agentCount || 0,
      agentReviewRecommendations: agentReview.recommendationCount || 0,
      agentReviewHighRisk: agentReview.summary?.highRisk || 0,
      agentReviewInferenceCards: agentReview.summary?.inferenceCards || 0,
      positionTrackingSnapshots: positionTrackingSnapshots.length,
      positionTrackingRows: latestPositionTracking ? latestPositionTracking.rowCount || 0 : 0,
      positionTrackingLost: latestPositionTracking ? latestPositionTracking.summary?.lost || 0 : 0,
      positionTrackingLosers: latestPositionTracking ? latestPositionTracking.summary?.losers || 0 : 0,
      positionTrackingWinners: latestPositionTracking ? latestPositionTracking.summary?.winners || 0 : 0,
      positionTrackingTasks: latestPositionTracking ? latestPositionTracking.taskCount || 0 : 0,
      onPageIdeasSnapshots: onPageIdeasSnapshots.length,
      onPageIdeasRows: latestOnPageIdeas ? latestOnPageIdeas.rowCount || 0 : 0,
      onPageIdeasPages: latestOnPageIdeas ? latestOnPageIdeas.pageCount || 0 : 0,
      onPageIdeasTasks: latestOnPageIdeas ? latestOnPageIdeas.taskCount || 0 : 0,
      backlinkIntelligenceRows: latestBacklinkIntelligence ? nullableSummaryMetric(latestBacklinkIntelligence.rowCount) : null,
      backlinkIntelligenceRefDomains: latestBacklinkIntelligence ? nullableSummaryMetric(latestBacklinkIntelligence.summary?.referringDomains) : null,
      backlinkIntelligenceRiskLinks: latestBacklinkIntelligence ? nullableSummaryMetric(latestBacklinkIntelligence.summary?.riskLinks) : null,
      backlinkIntelligenceOpportunities: latestBacklinkIntelligence ? nullableSummaryMetric(latestBacklinkIntelligence.summary?.outreachOpportunities) : null,
      backlinkIntelligenceTasks: latestBacklinkIntelligence ? nullableSummaryMetric(latestBacklinkIntelligence.taskCount) : null,
      aiVisibilityIntelligenceRows: latestAiVisibilityIntelligence ? latestAiVisibilityIntelligence.rowCount || 0 : 0,
      aiVisibilityIntelligenceMentionGaps: latestAiVisibilityIntelligence ? latestAiVisibilityIntelligence.summary?.mentionGaps || 0 : 0,
      aiVisibilityIntelligenceCitationGaps: latestAiVisibilityIntelligence ? latestAiVisibilityIntelligence.summary?.citationGaps || 0 : 0,
      aiVisibilityIntelligenceCompetitors: latestAiVisibilityIntelligence ? latestAiVisibilityIntelligence.summary?.competitors || 0 : 0,
      aiVisibilityIntelligenceTasks: latestAiVisibilityIntelligence ? latestAiVisibilityIntelligence.taskCount || 0 : 0,
      decayFreshnessSnapshots: decayFreshnessSnapshots.length,
      decayFreshnessRows: latestDecayFreshness ? latestDecayFreshness.rowCount || 0 : 0,
      decayFreshnessObservedChanges: latestDecayFreshness ? latestDecayFreshness.summary?.observedChanges ?? null : null,
      decayFreshnessStatisticallyUncertain: latestDecayFreshness ? latestDecayFreshness.summary?.statisticallyUncertain ?? null : null,
      decayFreshnessFreshnessManualReview: latestDecayFreshness ? latestDecayFreshness.summary?.freshnessManualReview ?? null : null,
      decayFreshnessNeedsData: latestDecayFreshness ? latestDecayFreshness.summary?.needsData ?? null : null,
      decayFreshnessTasks: latestDecayFreshness ? latestDecayFreshness.taskCount || 0 : 0,
      frameworkTemplateSnapshots: frameworkTemplateSnapshots.length,
      frameworkTemplates: latestFrameworkTemplates ? latestFrameworkTemplates.templateCount || 0 : 0,
      frameworkTemplateFramework: latestFrameworkTemplates ? latestFrameworkTemplates.framework || "generic" : "generic",
      prdCoverageDeclared: prdCoverage.summary.declaredCapabilities ?? "",
      prdCoverageVerified: prdCoverage.summary.verifiedCapabilities ?? "",
      prdCoverageLiveClaims: prdCoverage.summary.liveClaims ?? "",
      prdCoverageLiveClaimAuditStatus: prdCoverage.summary.liveClaimAuditStatus || "not_evaluated",
      prdCoverageActions: prdCoverage.actionItems.length || 0,
      prdCoverageExternalLimits: prdCoverage.summary.externalLimits || 0,
      prdCoverageFailedFiles: prdCoverage.verifierEvidence.latestFailedFiles || 0,
      seoWorkflowTrees: nullableSummaryMetric(seoWorkflowTree.summary?.trees),
      seoWorkflowChecks: nullableSummaryMetric(seoWorkflowTree.summary?.checks),
      seoWorkflowOpenLines: workflowTruth.openCount,
      seoWorkflowBestPracticeFit: workflowTruth.bestPracticeFit,
      gscReadinessAvailable: Boolean(gscReadiness),
      gscReadinessStatus: gscReadiness ? gscReadiness.status || "unknown" : "unavailable",
      gscServiceAccountStatus: gscReadiness ? gscReadiness.serviceAccountStatus || "unknown" : "unavailable",
      gscReadinessSearchRows: gscReadiness ? firstObservedNumber(gscReadiness.searchRows) : null,
      gscLiveProofAvailable: Boolean(gscReadiness && gscReadiness.lastLiveProofRun),
      gscLiveProofStatus: gscReadiness && gscReadiness.lastLiveProofRun ? gscReadiness.lastLiveProofRun.status || "unknown" : "unavailable",
      gscLiveProofBlockedAt: gscReadiness && gscReadiness.lastLiveProofRun ? gscReadiness.lastLiveProofRun.blockedAt || "" : "",
      gscLiveProofDidSync: Boolean(gscReadiness && gscReadiness.lastLiveProofRun && gscReadiness.lastLiveProofRun.didSync),
      gscLiveProofRows: observedGscLiveProofRowCount(gscReadiness && gscReadiness.lastLiveProofRun),
      screenReaderNextStep: screenReaderSummary.nextStep,
      screenReaderPrimaryRisk: screenReaderSummary.primaryRisk,
      screenReaderVerifiedGsc: screenReaderSummary.verifiedGsc ? "yes" : "no",
      trafficAvailable: Boolean(traffic),
      trafficEvidenceTier: traffic ? traffic.evidenceTier || "unverified" : "unavailable",
      trafficProviderVerified: traffic ? traffic.providerVerified === true : null,
      trafficInsights: trafficInsights ? trafficInsights.insightCount : 0,
      estimateAvailable: Boolean(estimate),
      backlinkRows: authorityVisibility.backlink.importedRows,
      backlinkRisks: authorityVisibility.backlink.risks.length,
      backlinkOpportunities: authorityVisibility.backlink.opportunities.length,
      competitorMissing: competitorStrategy.summary.missing,
      competitorWeak: competitorStrategy.summary.weak,
      competitorPatterns: competitorStrategy.longTailPatterns.length,
      competitorPages: competitorStrategy.competitorPages.length,
      verificationOpen: verification.summary.open,
      verificationReady: verification.summary.readyToVerify,
      verificationMissingProof: verification.summary.proofMissing,
      verificationActionItems: verification.summary.actionItems,
      qualityAverageScore: quality.summary.averageScore,
      qualityHighRisk: quality.summary.highRisk,
      qualityManualReview: quality.summary.manualReview,
      qualityNeedsData: quality.summary.needsData,
      qualityTasks: quality.summary.tasks,
      aiVisibilityRows: authorityVisibility.ai.importedRows,
      aiPromptGaps: authorityVisibility.ai.promptGapTotal,
      aiUnknownMentions: authorityVisibility.ai.unknownMentionRows,
      aiObservations: aiObservations.length
    },
    markdown: report
  };
}

function buildTaskReport(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const now = input.generatedAt || new Date().toISOString();
  const tasks = filterTasks(db.tasks || [], host);
  const rows = tasks.map(normalizeTaskRow);
  const statusCounts = countBy(rows, "status");
  const priorityCounts = countBy(rows, "priority");
  const missingProof = rows.filter((row) => row.proofStatus !== "provided").length;
  const markdown = [
    "# SEO Copilot Task Report",
    "",
    `Generated: ${now}`,
    `Host: ${host || "all"}`,
    "",
    "## Summary",
    `- Tasks: ${rows.length}`,
    `- Status: ${Object.entries(statusCounts).map(([key, value]) => `${key}:${value}`).join(", ") || "none"}`,
    `- Priority: ${Object.entries(priorityCounts).map(([key, value]) => `${key}:${value}`).join(", ") || "none"}`,
    `- Missing proof: ${missingProof}`,
    "",
    "## Open Work",
    taskMarkdownList(rows.filter((row) => !["verified"].includes(row.status)).slice(0, 30)),
    "",
    "## Verified Work",
    taskMarkdownList(rows.filter((row) => row.status === "verified").slice(0, 30)),
    "",
    "## CSV",
    "```csv",
    taskRowsToCsv(rows),
    "```"
  ].join("\n");
  return {
    ok: true,
    generatedAt: now,
    host,
    format: "markdown+csv",
    summary: {
      tasks: rows.length,
      statusCounts,
      priorityCounts,
      missingProof
    },
    markdown,
    csv: taskRowsToCsv(rows)
  };
}

function buildContentBriefReport(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const now = input.generatedAt || new Date().toISOString();
  const serpEvidenceSnapshots = filterByHost(db.serpEvidenceSnapshots || [], host, (item) => item.host || item.site);
  const briefs = enrichBriefsWithSerpEvidence(filterByHost(db.contentBriefs || [], host, (item) => item.host || item.site || item.targetUrl), serpEvidenceSnapshots)
    .slice(-50)
    .reverse();
  const markdown = [
    "# SEO Copilot Content Brief Report",
    "",
    `Generated: ${now}`,
    `Host: ${host || "all"}`,
    `Briefs: ${briefs.length}`,
    "",
    "## Data Integrity",
    "- Briefs are evidence-review shells generated only from imported keyword/rank/competitor rows and keyword matrix rules.",
    "- Competitor evidence is shown only when a competitor URL exists in the imported data.",
    "- SERP evidence is shown only from imported SERP CSV/API exports; this report does not scrape Google.",
    "- Blank title, H1, FAQ, schema, outline or links mean not selected pending applicability evidence; they are not defects or writing instructions.",
    "- This report is a review handoff, not proof that a page should be created, changed, published or ranking.",
    "",
    briefs.length ? briefs.map(contentBriefMarkdown).join("\n\n---\n\n") : "No content briefs are available."
  ].join("\n");
  return {
    ok: true,
    generatedAt: now,
    host,
    format: "markdown",
    summary: {
      briefs: briefs.length,
      withCompetitorEvidence: briefs.filter((brief) => Array.isArray(brief.competitorEvidence) && brief.competitorEvidence.length).length,
      withSerpEvidence: briefs.filter((brief) => Array.isArray(brief.serpEvidence) && brief.serpEvidence.length).length
    },
    markdown
  };
}

function buildWorkbenchReportExports(db = {}, input = {}) {
  const report = buildWorkbenchReport(db, input);
  const taskReport = buildTaskReport(db, input);
  const host = report.host || "all";
  const generatedAt = report.generatedAt;
  const sensitivity = buildExportSensitivityManifest({ kind: "workbench_report_export", host, generatedAt });
  const sheets = buildWorkbookSheets(db, input, report, taskReport);
  const exportSheets = [sensitivitySheet(sensitivity), ...sheets];
  const markdown = `${formatExportSensitivityManifest(sensitivity)}\n\n---\n\n${report.markdown}`;
  const spreadsheetXml = workbookXml(exportSheets, { title: "SEO Copilot Workbench Report", host, generatedAt });
  const html = reportHtml(markdown, { title: "SEO Copilot Workbench Report", host, generatedAt });
  const pdf = reportPdf(markdown, { title: "SEO Copilot Workbench Report", host, generatedAt });
  return {
    ok: true,
    generatedAt,
    host,
    format: "markdown+xml-spreadsheet+html+pdf",
    sensitivity,
    files: {
      markdown: {
        filename: reportFilename(host, generatedAt, "md"),
        mimeType: "text/markdown; charset=utf-8",
        content: markdown
      },
      excel: {
        filename: reportFilename(host, generatedAt, "xls"),
        mimeType: "application/vnd.ms-excel; charset=utf-8",
        content: spreadsheetXml,
        note: "SpreadsheetML XML opens in Excel, Numbers, and LibreOffice. It is dependency-free and keeps tables structured."
      },
      html: {
        filename: reportFilename(host, generatedAt, "html"),
        mimeType: "text/html; charset=utf-8",
        content: html,
        note: "Open this HTML in a browser and print/save as PDF for a real PDF handoff."
      },
      pdf: {
        filename: reportFilename(host, generatedAt, "pdf"),
        mimeType: "application/pdf",
        encoding: "base64",
        contentBase64: pdf.base64,
        byteLength: pdf.byteLength,
        note: "Real binary PDF generated locally from the Markdown report. It is intentionally simple and evidence-first."
      }
    },
    summary: {
      ...report.summary,
      sheets: exportSheets.map((sheet) => ({ name: sheet.name, rows: sheet.rows.length }))
    }
  };
}

function buildExportSensitivityManifest({ kind = "export", host = "all", generatedAt = new Date().toISOString() } = {}) {
  return {
    kind,
    generatedAt,
    host,
    warning: "This export may contain real SEO operations data. Review and redact before sharing outside the team.",
    mayContain: [
      "page URLs, titles, descriptions, canonicals, robots and sitemap evidence",
      "GSC/Search Analytics, GA4, server log, Semrush, Ahrefs, Similarweb or AI Visibility CSV-derived metrics",
      "keywords, ranks, clicks, impressions, CTR, positions, backlink URLs, citation URLs and competitor URLs",
      "local workbench tasks, proof notes, job errors, change log entries and patch plan summaries",
      "local filenames, import ids, evidence ids and internal workflow context"
    ],
    intentionallyExcluded: [
      "local API token",
      "Google OAuth refresh token",
      "GitHub/Jira/Linear secret token",
      "browser cookies"
    ],
    integrity: [
      "Missing metrics stay blank or shown as unavailable; unknown values are not exported as fake zeroes.",
      "Third-party traffic estimates are labeled estimates and are not verified GSC clicks.",
      "Verified status still requires proof; an export does not prove a task is live, indexed or ranking."
    ]
  };
}

function formatExportSensitivityManifest(manifest) {
  return [
    "# Export Sensitivity Notice",
    "",
    `Export kind: ${manifest.kind}`,
    `Generated: ${manifest.generatedAt}`,
    `Host: ${manifest.host || "all"}`,
    "",
    `Warning: ${manifest.warning}`,
    "",
    "May contain:",
    ...manifest.mayContain.map((item) => `- ${item}`),
    "",
    "Intentionally excluded:",
    ...manifest.intentionallyExcluded.map((item) => `- ${item}`),
    "",
    "Integrity rules:",
    ...manifest.integrity.map((item) => `- ${item}`)
  ].join("\n");
}

function sensitivitySheet(manifest) {
  return {
    name: "Sensitivity",
    rows: [
      ["field", "value"],
      ["kind", manifest.kind],
      ["generatedAt", manifest.generatedAt],
      ["host", manifest.host],
      ["warning", manifest.warning],
      ["mayContain", manifest.mayContain.join("; ")],
      ["intentionallyExcluded", manifest.intentionallyExcluded.join("; ")],
      ["integrity", manifest.integrity.join("; ")]
    ]
  };
}

function buildWorkbookSheets(db, input, report, taskReport) {
  const host = normalizeHost(input.host || input.site || "");
  const latestSiteAudit = latest(filterByHost(db.siteAudits || [], host, (item) => item.host || item.site));
  const latestUrlInspection = latest(filterByHost(db.urlInspections || [], host, (item) => item.host || item.site));
  const latestUrlInventory = latest(filterByHost(db.urlInventories || [], host, (item) => item.host || item.site)) || buildUrlInventorySnapshot(db, { host, generatedAt: report.generatedAt });
  const latestSitemapDiagnostics = latest(filterByHost(db.sitemapDiagnostics || [], host, (item) => item.host || item.site));
  const latestMatrix = latest(filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site));
  const latestKeywordStructure = latest(filterByHost(db.keywordStructureMaps || [], host, (item) => item.host || item.site)) || buildKeywordStructureMap(filterByHost(db.semrushImports || [], host, (item) => item.host || item.site), { host, generatedAt: report.generatedAt });
  const latestKeywordIntelligence = latest(filterByHost(db.keywordIntelligenceSnapshots || [], host, (item) => item.host || item.site)) || buildKeywordIntelligenceSnapshot(filterByHost(db.semrushImports || [], host, (item) => item.host || item.site), { host, generatedAt: report.generatedAt });
  const serpEvidenceSnapshots = filterByHost(db.serpEvidenceSnapshots || [], host, (item) => item.host || item.site);
  const conversionSnapshots = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const logAnalysisSnapshots = filterByHost(db.logAnalysisSnapshots || [], host, (item) => item.host || item.site);
  const latestInternalLinkGraph = latest(filterByHost(db.internalLinkGraphs || [], host, (item) => item.host || item.site));
  const latestPageSpeed = latest(filterByHost(db.pageSpeedSnapshots || [], host, (item) => item.host || item.site));
  const latestBusinessImpact = latest(filterByHost(db.businessImpactForecasts || [], host, (item) => item.host || item.site)) || buildBusinessImpactForecast(db, { host, generatedAt: report.generatedAt });
  const latestOutcomeValidation = normalizeOutcomeValidationSnapshot(latest(filterByHost(db.outcomeValidationSnapshots || [], host, (item) => item.host || item.site))) || buildOutcomeValidationSnapshot(db, { host, generatedAt: report.generatedAt });
  const latestImpactEffort = latest(filterByHost(db.impactEffortSnapshots || [], host, (item) => item.host || item.site)) || buildImpactEffortMatrix(db, { host, generatedAt: report.generatedAt });
  const latestEntityBrand = latest(filterByHost(db.entityBrandSnapshots || [], host, (item) => item.host || item.site)) || buildEntityBrandSnapshot(db, { host, generatedAt: report.generatedAt });
  const latestLocalSeo = latest(filterByHost(db.localSeoSnapshots || [], host, (item) => item.host || item.site)) || buildLocalSeoSnapshot(db, { host, generatedAt: report.generatedAt });
  const latestInternationalSeo = latest(filterByHost(db.internationalSeoSnapshots || [], host, (item) => item.host || item.site)) || buildInternationalSeoSnapshot(db, { host, generatedAt: report.generatedAt });
  const tasks = filterTasks(db.tasks || [], host).map(normalizeTaskRow);
  const jobs = filterByHost(db.jobs || [], host, (item) => item.host || item.siteId);
  const changeLog = buildChangeLogTimeline(db, { host, generatedAt: report.generatedAt, limit: 200 });
  const scheduleState = buildScheduleState(db, { host });
  const agentReview = latest(filterByHost(db.agentReviews || [], host, (item) => item.host || item.site)) || buildAgentReview(db, { host, generatedAt: report.generatedAt });
  const traffic = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscTrafficSnapshot));
  const gscReadiness = latest(filterByHost(db.gscReadinessSnapshots || [], host, (item) => item.host || item.site)) || normalizeGscReadiness(input.gscReadiness || input.gscServiceAccountReadiness || null, host);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const latestPositionTracking = latest(filterByHost(db.positionTrackingSnapshots || [], host, (item) => item.host || item.site)) || buildPositionTrackingSnapshot(semrushImports, { host, generatedAt: report.generatedAt });
  const latestOnPageIdeas = latest(filterByHost(db.onPageIdeasSnapshots || [], host, (item) => item.host || item.site)) || buildOnPageIdeasSnapshot(semrushImports, { host, generatedAt: report.generatedAt });
  const latestBacklinkIntelligence = latest(filterByHost(db.backlinkIntelligenceSnapshots || [], host, (item) => item.host || item.site)) || buildBacklinkIntelligenceSnapshot(semrushImports, { host, generatedAt: report.generatedAt });
  const latestAiVisibilityIntelligence = latest(filterByHost(db.aiVisibilityIntelligenceSnapshots || [], host, (item) => item.host || item.site)) || buildAiVisibilityIntelligenceSnapshot(semrushImports, { host, generatedAt: report.generatedAt });
  const latestDecayFreshness = normalizeDecayFreshnessForReport(latest(filterByHost(db.decayFreshnessSnapshots || [], host, (item) => item.host || item.site)) || buildDecayFreshnessSnapshot(db, { host, generatedAt: report.generatedAt }));
  const latestFrameworkTemplates = latest(filterByHost(db.frameworkTemplateSnapshots || [], host, (item) => item.host || item.site)) || buildFrameworkTemplateSnapshot(db, { host, generatedAt: report.generatedAt });
  const authorityVisibility = buildAuthorityVisibilitySnapshot(semrushImports, { host, generatedAt: report.generatedAt });
  const competitorStrategy = buildCompetitorStrategy(semrushImports, { host, generatedAt: report.generatedAt });
  const verification = buildVerificationCenter(db, { host, generatedAt: report.generatedAt });
  const quality = latest(filterByHost(db.contentQualitySnapshots || [], host, (item) => item.host || item.site)) || buildContentQualitySnapshot(db, { host, generatedAt: report.generatedAt });
  const prdCoverage = buildPrdCoverage({
    generatedAt: report.generatedAt,
    exists: (file) => Boolean(input.verifierFileExists ? input.verifierFileExists(file) : true),
    verifierRuns: db.verifierRuns || []
  });
  const seoWorkflowTree = buildSeoWorkflowTree(db, { host, generatedAt: report.generatedAt });
  const screenReaderSummary = buildReportScreenReaderSummary({
    host,
    latestSiteAudit,
    latestUrlInspection,
    latestUrlInventory,
    latestSitemapDiagnostics,
    latestMatrix,
    latestKeywordIntelligence,
    latestBusinessImpact,
    latestOutcomeValidation,
    verification,
    tasks,
    jobs,
    gscReadiness,
    traffic,
    trafficInsights: traffic ? buildTrafficInsights(traffic, { host }) : null,
    estimate: latest(filterByHost(db.trafficEstimates || [], host, (item) => item.host || item.site || item.url)),
    prdCoverage,
    semrushImports,
    seoWorkflowTree
  });
  return [
    {
      name: "Screen Reader Summary",
      rows: screenReaderSummaryRows(screenReaderSummary)
    },
    {
      name: "Summary",
      rows: objectRows({
        generatedAt: report.generatedAt,
        host: report.host || "all",
        pageAudits: report.summary.pageAudits,
        siteAudits: report.summary.siteAudits,
        urlInspections: report.summary.urlInspections,
        urlInventories: report.summary.urlInventories,
        urlInventoryRows: report.summary.urlInventoryRows,
        urlInventoryTasks: report.summary.urlInventoryTasks,
        urlInventoryMissingSitemap: report.summary.urlInventoryMissingSitemap,
        urlInventorySitemapBad: report.summary.urlInventorySitemapBad,
        sitemapDiagnosticsSnapshots: report.summary.sitemapDiagnosticsSnapshots,
        sitemapDiagnosticsCoverage: report.summary.sitemapDiagnosticsCoverage,
        sitemapDiagnosticsObservedUrls: report.summary.sitemapDiagnosticsObservedUrls,
        sitemapDiagnosticsRows: report.summary.sitemapDiagnosticsRows,
        sitemapDiagnosticsTasks: report.summary.sitemapDiagnosticsTasks,
        sitemapDiagnostics4xx: report.summary.sitemapDiagnostics4xx,
        sitemapDiagnostics5xx: report.summary.sitemapDiagnostics5xx,
        sitemapDiagnosticsNoindex: report.summary.sitemapDiagnosticsNoindex,
        keywordMatrices: report.summary.keywordMatrices,
        keywordStructureMaps: report.summary.keywordStructureMaps,
        keywordIntelligenceRows: report.summary.keywordIntelligenceRows,
        keywordIntelligenceTotalVolume: report.summary.keywordIntelligenceTotalVolume,
        keywordIntelligenceQuestions: report.summary.keywordIntelligenceQuestions,
        keywordIntelligenceOpportunities: report.summary.keywordIntelligenceOpportunities,
        keywordIntelligenceTasks: report.summary.keywordIntelligenceTasks,
        serpEvidenceRows: report.summary.serpEvidenceRows,
        serpEvidenceTasks: report.summary.serpEvidenceTasks,
        conversionRows: report.summary.conversionRows,
        conversionTasks: report.summary.conversionTasks,
        logRows: report.summary.logRows,
        logTasks: report.summary.logTasks,
        internalLinkPages: report.summary.internalLinkPages,
        internalLinkEdges: report.summary.internalLinkEdges,
        internalLinkTasks: report.summary.internalLinkTasks,
        pageSpeedRows: report.summary.pageSpeedRows,
        pageSpeedTasks: report.summary.pageSpeedTasks,
        poorCwv: report.summary.poorCwv,
        businessImpactRows: report.summary.businessImpactRows,
        businessImpactTasks: report.summary.businessImpactTasks,
        businessImpactEstimatedClickGain: report.summary.businessImpactEstimatedClickGain,
        businessImpactEstimatedConversions: report.summary.businessImpactEstimatedConversions,
        businessImpactEstimatedValue: report.summary.businessImpactEstimatedValue,
        businessImpactValueForecasts: report.summary.businessImpactValueForecasts,
        businessImpactMissingProof: report.summary.businessImpactMissingProof,
        outcomeValidationRows: report.summary.outcomeValidationRows,
        outcomeValidationTasks: report.summary.outcomeValidationTasks,
        outcomeValidationObservedChange: report.summary.outcomeValidationObservedChange,
        outcomeValidationStatisticallyUncertain: report.summary.outcomeValidationStatisticallyUncertain,
        outcomeValidationLikelyImprovement: report.summary.outcomeValidationLikelyImprovement,
        outcomeValidationCausalEstimateWithControl: report.summary.outcomeValidationCausalEstimate,
        outcomeValidationRegressed: report.summary.outcomeValidationRegressed,
        outcomeValidationNoMeasurableChange: report.summary.outcomeValidationNoMeasurableChange,
        outcomeValidationProofWithoutOutcome: report.summary.outcomeValidationProofWithoutOutcome,
        outcomeValidationAwaitingFollowup: report.summary.outcomeValidationAwaitingFollowup,
        impactEffortCards: report.summary.impactEffortCards,
        impactEffortTasks: report.summary.impactEffortTasks,
        impactEffortBusinessProof: report.summary.impactEffortBusinessProof,
        entityBrandRows: report.summary.entityBrandRows,
        entityBrandTasks: report.summary.entityBrandTasks,
        entityBrandMissing: report.summary.entityBrandMissing,
        entityBrandWeak: report.summary.entityBrandWeak,
        localSeoRows: report.summary.localSeoRows,
        localSeoTasks: report.summary.localSeoTasks,
        localSeoMissing: report.summary.localSeoMissing,
        localSeoWeak: report.summary.localSeoWeak,
        internationalSeoRows: report.summary.internationalSeoRows,
        internationalSeoTasks: report.summary.internationalSeoTasks,
        internationalSeoMissing: report.summary.internationalSeoMissing,
        internationalSeoWeak: report.summary.internationalSeoWeak,
        internationalSeoReturnIssues: report.summary.internationalSeoReturnIssues,
        tasks: report.summary.tasks,
        jobs: report.summary.jobs,
        failedJobs: report.summary.failedJobs,
        changeLogEvents: report.summary.changeLogEvents,
        changeLogVerifiedTasks: report.summary.changeLogVerifiedTasks,
        changeLogFailedJobs: report.summary.changeLogFailedJobs,
        scheduleCount: report.summary.scheduleCount,
        scheduleActive: report.summary.scheduleActive,
        schedulePaused: report.summary.schedulePaused,
        agentReviewAgents: report.summary.agentReviewAgents,
        agentReviewRecommendations: report.summary.agentReviewRecommendations,
        agentReviewHighRisk: report.summary.agentReviewHighRisk,
        agentReviewInferenceCards: report.summary.agentReviewInferenceCards,
        positionTrackingRows: report.summary.positionTrackingRows,
        positionTrackingLost: report.summary.positionTrackingLost,
        positionTrackingLosers: report.summary.positionTrackingLosers,
        positionTrackingWinners: report.summary.positionTrackingWinners,
        positionTrackingTasks: report.summary.positionTrackingTasks,
        onPageIdeasRows: report.summary.onPageIdeasRows,
        onPageIdeasPages: report.summary.onPageIdeasPages,
        onPageIdeasTasks: report.summary.onPageIdeasTasks,
        backlinkIntelligenceRows: report.summary.backlinkIntelligenceRows,
        backlinkIntelligenceRefDomains: report.summary.backlinkIntelligenceRefDomains,
        backlinkIntelligenceRiskLinks: report.summary.backlinkIntelligenceRiskLinks,
        backlinkIntelligenceOpportunities: report.summary.backlinkIntelligenceOpportunities,
        backlinkIntelligenceTasks: report.summary.backlinkIntelligenceTasks,
        aiVisibilityIntelligenceRows: report.summary.aiVisibilityIntelligenceRows,
        aiVisibilityIntelligenceMentionGaps: report.summary.aiVisibilityIntelligenceMentionGaps,
        aiVisibilityIntelligenceCitationGaps: report.summary.aiVisibilityIntelligenceCitationGaps,
        aiVisibilityIntelligenceCompetitors: report.summary.aiVisibilityIntelligenceCompetitors,
        aiVisibilityIntelligenceTasks: report.summary.aiVisibilityIntelligenceTasks,
        decayFreshnessRows: report.summary.decayFreshnessRows,
        decayFreshnessObservedChanges: report.summary.decayFreshnessObservedChanges,
        decayFreshnessStatisticallyUncertain: report.summary.decayFreshnessStatisticallyUncertain,
        decayFreshnessFreshnessManualReview: report.summary.decayFreshnessFreshnessManualReview,
        decayFreshnessNeedsData: report.summary.decayFreshnessNeedsData,
        decayFreshnessTasks: report.summary.decayFreshnessTasks,
        frameworkTemplates: report.summary.frameworkTemplates,
        frameworkTemplateFramework: report.summary.frameworkTemplateFramework,
        prdCoverageClosed: report.summary.prdCoverageClosed,
        prdCoverageActions: report.summary.prdCoverageActions,
        prdCoverageExternalLimits: report.summary.prdCoverageExternalLimits,
        prdCoverageFailedFiles: report.summary.prdCoverageFailedFiles,
        seoWorkflowTrees: report.summary.seoWorkflowTrees,
        seoWorkflowChecks: report.summary.seoWorkflowChecks,
        seoWorkflowOpenLines: report.summary.seoWorkflowOpenLines,
        seoWorkflowBestPracticeFit: report.summary.seoWorkflowBestPracticeFit,
        gscReadinessAvailable: report.summary.gscReadinessAvailable,
        gscReadinessStatus: report.summary.gscReadinessStatus,
        gscServiceAccountStatus: report.summary.gscServiceAccountStatus,
        gscReadinessSearchRows: report.summary.gscReadinessSearchRows,
        gscLiveProofAvailable: report.summary.gscLiveProofAvailable,
        gscLiveProofStatus: report.summary.gscLiveProofStatus,
        gscLiveProofBlockedAt: report.summary.gscLiveProofBlockedAt,
        gscLiveProofDidSync: report.summary.gscLiveProofDidSync,
        gscLiveProofRows: report.summary.gscLiveProofRows,
        trafficAvailable: report.summary.trafficAvailable,
        trafficEvidenceTier: report.summary.trafficEvidenceTier,
        trafficProviderVerified: report.summary.trafficProviderVerified,
        trafficInsights: report.summary.trafficInsights,
        backlinkRows: report.summary.backlinkRows,
        backlinkRisks: report.summary.backlinkRisks,
        aiVisibilityRows: report.summary.aiVisibilityRows,
        aiPromptGaps: report.summary.aiPromptGaps,
        verificationOpen: report.summary.verificationOpen,
        verificationMissingProof: report.summary.verificationMissingProof,
        qualityAverageScore: report.summary.qualityAverageScore,
        qualityHighRisk: report.summary.qualityHighRisk,
        qualityTasks: report.summary.qualityTasks,
        taskMissingProof: taskReport.summary.missingProof
      })
    },
    {
      name: "Tasks",
      rows: [
        ["id", "source", "priority", "status", "category", "title", "url", "keyword", "owner", "dueDate", "proofStatus", "why", "how"],
        ...tasks.map((task) => ["id", "source", "priority", "status", "category", "title", "url", "keyword", "owner", "dueDate", "proofStatus", "why", "how"].map((field) => task[field] || ""))
      ]
    },
    {
      name: "Jobs",
      rows: [
        ["jobId", "siteId", "host", "jobType", "status", "createdAt", "startedAt", "finishedAt", "snapshotId", "inputRefs", "outputRefs", "errorCode", "errorMessage"],
        ...jobs.map((job) => [job.jobId, job.siteId, job.host, job.jobType, job.status, job.createdAt, job.startedAt, job.finishedAt, job.snapshotId, (job.inputRefs || []).join("; "), (job.outputRefs || []).join("; "), job.errorCode, job.errorMessage])
      ]
    },
    {
      name: "Change Log",
      rows: [
        ["occurredAt", "entityType", "entityId", "action", "title", "url", "keyword", "proofStatus", "source", "before", "after", "evidence"],
        ...((changeLog && changeLog.events) || []).map((event) => [event.occurredAt, event.entityType, event.entityId, event.action, event.title, event.url, event.keyword, event.proofStatus, event.source, JSON.stringify(event.before || {}), JSON.stringify(event.after || {}), JSON.stringify(event.evidence || {})])
      ]
    },
    {
      name: "Schedules",
      rows: [
        ["id", "name", "host", "frequency", "dayOfWeek", "timeLocal", "timezone", "status", "nextRunAt", "lastRunAt", "lastRunStatus", "modules", "destination"],
        ...((scheduleState && scheduleState.schedules) || []).map((schedule) => [schedule.id, schedule.name, schedule.host, schedule.frequency, schedule.dayOfWeek, schedule.timeLocal, schedule.timezone, schedule.status, schedule.nextRunAt, schedule.lastRunAt, schedule.lastRunStatus, (schedule.modules || []).join("; "), schedule.destination])
      ]
    },
    {
      name: "Agent Review",
      rows: [
        ["type", "id", "nameOrAgent", "riskOrPriority", "confidence", "evidenceCount", "findingOrAction", "boundaryOrProof", "topEvidence"],
        ...((agentReview && agentReview.agents) || []).map((agent) => ["agent", agent.id, agent.name, agent.risk, agent.confidence, agent.evidenceCount, agent.finding, agent.boundary, (agent.topEvidence || []).join("; ")]),
        ...((agentReview && agentReview.recommendations) || []).map((rec) => ["recommendation", rec.id, rec.sourceAgent, rec.priority, "", "", rec.action || rec.title, rec.proofNeeded, rec.evidence])
      ]
    },
    {
      name: "SEO Workflow Tree",
      rows: [
        ["type", "id", "name", "statusOrResult", "scope", "evidence", "repairOrRecommendation"],
        ...((seoWorkflowTree && seoWorkflowTree.trees) || []).map((tree) => ["tree", tree.id, tree.label || tree.name, tree.status, (tree.branches || []).join("; "), (tree.checks || []).join("; "), tree.primaryNextStep]),
        ...((seoWorkflowTree && seoWorkflowTree.checks) || []).map((check) => ["check", check.id, check.name, check.result, `${check.scope.tree}/${check.scope.branch}/${check.scope.level}`, (check.evidence || []).join("; "), check.repairRoute]),
        ...((seoWorkflowTree && seoWorkflowTree.bestPractices) || []).map((source) => ["best_practice", source.id, source.name, `${source.bestPracticeFit}%`, source.sourceType, source.url, source.recommendation])
      ]
    },
    {
      name: "JavaScript Rendering Evidence",
      rows: javascriptRenderingEvidenceRows(latestSiteAudit)
    },
    {
      name: "Position Tracking",
      rows: [
        ["keyword", "status", "position", "previous", "difference", "url", "device", "location", "serpFeatures"],
        ...((latestPositionTracking && latestPositionTracking.rows) || []).map((row) => [row.keyword, row.status, row.position, row.previous, row.difference, row.url, row.device, row.location, (row.serpFeatures || []).join("; ")])
      ]
    },
    {
      name: "On Page Ideas",
      rows: [
        ["page", "ideaType", "priority", "difficulty", "idea", "taskTitle"],
        ...((latestOnPageIdeas && latestOnPageIdeas.rows) || []).map((row) => [row.page, row.ideaType, row.priority, row.difficulty, row.idea, row.taskTitle])
      ]
    },
    {
      name: "Decay Freshness",
      rows: [
        ["page", "status", "outcomeStatus", "freshnessStatus", "priority", "temporalIntent", "samplePolicyPassed", "previousClicks", "recentClicks", "clickChangePct", "previousImpressions", "recentImpressions", "impressionChangePct", "datedPointCount", "seasonalityReviewed", "algorithmUpdatesReviewed", "releaseHistoryReviewed", "queryDeviceCountryReviewed", "brandNonBrandReviewed", "sourceSnapshots", "automationPermission", "reason"],
        ...((latestDecayFreshness && latestDecayFreshness.rows) || []).map((row) => [row.page, row.status, row.outcomeStatus, row.freshnessStatus, row.priority, row.temporalIntent, row.samplePolicyPassed, row.previousClicks, row.recentClicks, row.clickChangePct, row.previousImpressions, row.recentImpressions, row.impressionChangePct, row.datedPointCount, row.confounders?.seasonalityReviewed, row.confounders?.algorithmUpdatesReviewed, row.confounders?.releaseHistoryReviewed, row.confounders?.queryDeviceCountryReviewed, row.confounders?.brandNonBrandReviewed, (row.sourceSnapshots || []).join("; "), "propose", row.reason])
      ]
    },
    {
      name: "Framework Templates",
      rows: [
        ["taskId", "title", "framework", "category", "url", "files", "steps", "code"],
        ...((latestFrameworkTemplates && latestFrameworkTemplates.templates) || []).map((item) => [item.taskId, item.title, item.frameworkLabel || item.framework, item.category, item.url, (item.files || []).join("; "), (item.steps || []).join("; "), item.code || ""])
      ]
    },
    {
      name: "Keyword Matrix",
      rows: [
        ["keyword", "action", "intent", "volume", "kd", "currentRank", "competitor", "competitorRank", "myLandingPage", "recommendedUrl"],
        ...((latestMatrix && latestMatrix.matrix) || []).map((row) => [row.keyword, row.action, row.intent, row.volume, row.kd, row.currentRank, row.competitor, row.competitorRank, row.myLandingPage, row.recommendedUrl])
      ]
    },
    {
      name: "Keyword Structures",
      rows: [
        ["pattern", "priority", "keywordCount", "totalVolume", "avgKd", "primaryIntent", "missingLandingPages", "ownedLandingPages", "competitorLandingPages", "recommendation", "examples", "sources"],
        ...((latestKeywordStructure && latestKeywordStructure.patterns) || []).map((row) => [row.pattern, row.priority, row.keywordCount, row.totalVolume, row.avgKd, row.primaryIntent, row.missingLandingPages, row.ownedLandingPages, row.competitorLandingPages, row.recommendation, (row.examples || []).join("; "), (row.sources || []).join("; ")])
      ]
    },
    {
      name: "Site Audit",
      rows: [
        ["priority", "category", "title", "url", "evidence"],
        ...((latestSiteAudit && latestSiteAudit.issues) || []).map((issue) => [issue.priority, issue.category, issue.title, issue.url, issue.evidence || issue.reason || ""])
      ]
    },
    {
      name: "URL Inspection",
      rows: [
        ["severity", "category", "url", "coverageState", "verdict", "reason"],
        ...((latestUrlInspection && latestUrlInspection.rows) || []).map((row) => [row.severity, row.category, row.url, row.coverageState, row.verdict, row.reason])
      ]
    },
    {
      name: "URL Inventory",
      rows: [
        ["priority", "state", "url", "inCrawl", "inSitemap", "inUrlInspection", "statusCode", "indexable", "inlinks", "canonical", "coverageState", "acceptedExclusion", "reason", "evidence"],
        ...((latestUrlInventory && latestUrlInventory.rows) || []).map((row) => [row.priority, row.inventoryState, row.url, row.inCrawl ? "yes" : "no", row.inSitemap === true ? "yes" : row.inSitemap === false ? "no" : "", row.inUrlInspection ? "yes" : "no", row.statusCode, row.indexable === true ? "yes" : row.indexable === false ? "no" : "", row.inlinks, row.canonical, row.coverageState, row.acceptedExclusion ? "yes" : "no", row.reason, (row.evidence || []).join("; ")])
      ]
    },
    {
      name: "Sitemap Diagnostics",
      rows: [
        ["priority", "issueType", "url", "sourceSitemaps", "statusCode", "indexable", "lastmod", "canonical", "reason", "evidence"],
        ...((latestSitemapDiagnostics && latestSitemapDiagnostics.rows) || []).map((row) => [row.priority, row.issueType, row.url, (row.sourceSitemaps || []).join("; "), row.statusCode, row.indexable === true ? "yes" : row.indexable === false ? "no" : "", row.lastmod, row.canonical, row.reason, (row.evidence || []).join("; ")])
      ]
    },
    {
      name: "Traffic",
      rows: [
        ["query", "page", "clicks", "impressions", "ctr", "position", "country", "device", "date"],
        ...((traffic && traffic.rows) || []).map((row) => [row.query, row.page, row.clicks, row.impressions, row.ctr, row.position, row.country, row.device, row.date])
      ]
    },
    {
      name: "GSC Readiness",
      rows: gscReadinessRows(gscReadiness)
    },
    {
      name: "SERP Evidence",
      rows: [
        ["query", "country", "device", "timestamp", "features", "paaQuestions", "aiOverview", "forum", "video", "competitorUrls", "recommendedAction"],
        ...serpEvidenceSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => [row.query, row.country, row.device, row.timestamp, (row.serpFeatures || []).join("; "), (row.paaQuestions || []).join("; "), row.aiOverviewPresence ? "yes" : "no", row.redditForumPresence ? "yes" : "no", row.videoPresence ? "yes" : "no", (row.competitorUrls || []).join("; "), row.recommendedAction]))
      ]
    },
    {
      name: "Conversions",
      rows: [
        ["landingPage", "query", "sessions", "users", "views", "engagedSessions", "engagementRate", "conversions", "conversionRate", "revenue", "sourceMedium", "opportunityType", "recommendedAction"],
        ...conversionSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => [row.landingPage, row.query, row.sessions, row.users, row.views, row.engagedSessions, row.engagementRate, row.conversions, row.conversionRate, row.revenue, row.sourceMedium, row.opportunityType, row.recommendedAction]))
      ]
    },
    {
      name: "Log Analysis",
      rows: [
        ["url", "path", "status", "method", "botFamily", "isGooglebot", "acceptedCrawlNoise", "acceptedReason", "issueType", "timestamp", "responseTimeMs", "recommendedAction"],
        ...logAnalysisSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => [row.url, row.path, row.status, row.method, row.botFamily, row.isGooglebot ? "yes" : "no", row.acceptedCrawlNoise ? "yes" : "no", row.acceptedReason, row.issueType, row.timestamp, row.responseTimeMs, row.recommendedAction]))
      ]
    },
    {
      name: "Internal Links",
      rows: [
        ["type", "sourceUrl", "targetUrl", "anchor", "priority", "category", "reason", "inlinks", "depth", "outlinks"],
        ...((latestInternalLinkGraph && latestInternalLinkGraph.recommendations) || []).map((row) => ["recommendation", row.sourceUrl, row.targetUrl, row.anchor, row.priority, row.category, row.reason, row.evidence && row.evidence.targetInlinks, row.evidence && row.evidence.targetDepth, row.evidence && row.evidence.sourceOutlinks]),
        ...((latestInternalLinkGraph && latestInternalLinkGraph.metrics) || []).map((row) => ["metric", "", row.url, (row.anchors || []).join("; "), "", row.isOrphan ? "orphan" : row.isDeep ? "deep" : row.isWeak ? "weak" : "ok", "", row.inlinks, row.depth, row.outlinks])
      ]
    },
    {
      name: "PageSpeed",
      rows: [
        ["url", "strategy", "performanceScore", "primaryMetricSource", "fieldSource", "fieldCwvVerdict", "labVerdict", "fieldLcpMs", "fieldInpMs", "fieldCls", "labLcpMs", "labInpMs", "labCls", "evidenceStatus", "opportunities", "capturedAt", "source"],
        ...((latestPageSpeed && latestPageSpeed.rows) || []).map((row) => [row.url, row.strategy, row.performanceScore, row.primaryMetricSource, row.fieldSource, row.cwvVerdict, row.labVerdict, row.fieldLcpMs, row.fieldInpMs, row.fieldCls, row.labLcpMs, row.labInpMs, row.labCls, row.evidenceStatus, (row.opportunities || []).join("; "), row.capturedAt, row.source])
      ]
    },
    {
      name: "Business Impact",
      rows: [
        ["priority", "forecastStatus", "query", "page", "estimatedClickGain", "conversionRate", "estimatedConversions", "valuePerConversion", "estimatedValue", "matchType", "recommendedAction", "formula", "evidence"],
        ...((latestBusinessImpact && latestBusinessImpact.rows) || []).map((row) => [row.priority, row.forecastStatus, row.query, row.page, row.estimatedClickGain, row.conversionRate, row.estimatedConversions, row.valuePerConversion, row.estimatedValue, row.matchType, row.recommendedAction, row.evidence && row.evidence.formula, JSON.stringify(row.evidence || {})])
      ]
    },
    {
      name: "Outcome Validation",
      rows: [
        ["taskId", "priority", "status", "outcomeStatus", "observedDirection", "attribution", "causalLanguageAllowed", "proofStatus", "technicalPostconditionStatus", "followupEvidence", "comparableEvidence", "title", "url", "keyword", "baselineAt", "reason", "nextStep", "inferenceModel", "interval", "controlGate", "confounderGate", "guardrailGate", "needsData", "checks", "evidenceRefs"],
        ...((latestOutcomeValidation && latestOutcomeValidation.rows) || []).map((row) => [row.taskId, row.priority, row.status, row.outcomeStatus, row.observedDirection, row.attribution, row.causalLanguageAllowed, row.proofStatus, row.technicalPostconditionStatus, row.followupEvidence, row.comparableEvidence, row.title, row.url, row.keyword, row.baselineAt, row.reason, row.nextStep, JSON.stringify(row.experiment && row.experiment.inferenceModel || null), JSON.stringify(row.experiment && row.experiment.interval || null), row.gates && row.gates.controlCounterfactual && row.gates.controlCounterfactual.status, row.gates && row.gates.confounders && row.gates.confounders.status, row.gates && row.gates.guardrails && row.gates.guardrails.status, (row.needsData || []).join("; "), (row.checks || []).map((check) => `${check.type}:${check.observationStatus || check.verdict}:${check.observedDirection || "unknown"}`).join("; "), (row.evidenceRefs || []).join("; ")])
      ]
    },
    {
      name: "Impact Effort",
      rows: [
        ["priority", "title", "url", "keyword", "impactScore", "effortScore", "confidence", "priorityScore", "sources", "businessImpact", "recommendedAction", "proofNeeded", "reason"],
        ...((latestImpactEffort && latestImpactEffort.cards) || []).map((row) => [row.recommendedPriority, row.title, row.url, row.keyword, row.impactScore, row.effortScore, row.confidence, row.priorityScore, (row.sources || []).join("; "), row.businessImpact && row.businessImpact.status === "available" ? "available" : "unavailable", row.recommendedAction, (row.proofNeeded || []).join("; "), row.reason])
      ]
    },
    {
      name: "Entity Brand",
      rows: [
        ["checkId", "status", "priority", "title", "url", "evidence", "recommendation"],
        ...((latestEntityBrand && latestEntityBrand.rows) || []).map((row) => [row.checkId, row.status, row.priority, row.title, row.url, row.evidence, row.recommendation])
      ]
    },
    {
      name: "Local SEO",
      rows: [
        ["checkId", "status", "priority", "title", "url", "evidence", "recommendation"],
        ...((latestLocalSeo && latestLocalSeo.rows) || []).map((row) => [row.checkId, row.status, row.priority, row.title, row.url, row.evidence, row.recommendation])
      ]
    },
    {
      name: "International SEO",
      rows: [
        ["checkId", "status", "priority", "title", "url", "evidence", "recommendation"],
        ...((latestInternationalSeo && latestInternationalSeo.rows) || []).map((row) => [row.checkId, row.status, row.priority, row.title, row.url, row.evidence, row.recommendation])
      ]
    },
    {
      name: "Keyword Intelligence",
      rows: [
        ["type", "priority", "keywordOrEntity", "intent", "volume", "kd", "opportunityType", "serpFeatures", "trendDirection", "existingPageUrl", "examples"],
        ...((latestKeywordIntelligence && latestKeywordIntelligence.keywords) || []).map((row) => ["keyword", row.priority, row.keyword, row.intent, row.volume, row.kd, row.opportunityType, (row.serpFeatures || []).join("; "), row.trendDirection, row.existingPageUrl, ""]),
        ...((latestKeywordIntelligence && latestKeywordIntelligence.questions) || []).map((row) => ["question", row.priority, row.keyword, row.intent, row.volume, row.kd, row.opportunityType, (row.serpFeatures || []).join("; "), row.trendDirection, row.existingPageUrl, ""]),
        ...((latestKeywordIntelligence && latestKeywordIntelligence.modifiers) || []).map((row) => ["modifier", "", row.modifier, (row.intents || []).join("; "), row.totalVolume, "", "modifier_cluster", "", "", "", (row.examples || []).join("; ")]),
        ...((latestKeywordIntelligence && latestKeywordIntelligence.serpFeatures) || []).map((row) => ["serp_feature", "", row.feature, "", row.totalVolume, "", "serp_feature_coverage", "", "", "", (row.examples || []).join("; ")])
      ]
    },
    {
      name: "Verification",
      rows: [
        ["id", "priority", "status", "closureState", "proofStatus", "proofKind", "title", "url", "verdict", "nextStep", "evidence"],
        ...(verification.taskRows || []).map((row) => [row.id, row.priority, row.status, row.closureState, row.proofStatus, row.proofKind || "", row.title, row.url, row.verdict, row.nextStep, (row.evidence || []).join("; ")])
      ]
    },
    {
      name: "PRD Coverage",
      rows: prdCoverageRows(prdCoverage)
    },
    {
      name: "Quality",
      rows: [
        ["url", "reviewStatus", "reviewPriority", "compatibilityScore", "scoreMeaning", "triageRisk", "evidenceCoverage", "pageType", "pageTypeSource", "wordCountObserved", "title", "evidenceNeeded", "recommendedAction"],
        ...((quality && quality.rows) || []).map((row) => [row.url, row.reviewStatus, row.reviewPriority, row.qualityScore, row.scoreMeaning, row.triageRisk, row.evidenceCoverage, row.pageType, row.pageTypeSource, row.wordCount, row.title, (row.evidenceNeeded || []).join("; "), row.recommendedAction])
      ]
    },
    {
      name: "Backlinks",
      rows: [
        ["type", "reviewStatus", "sourceUrl", "targetUrl", "anchor", "metricProvider", "metricName", "authorityValue", "rawToxicScore", "vendorAction", "heuristicReviewBand", "derivationSource", "automationPermission"],
        ...(authorityVisibility.backlink.risks || []).map((row) => ["risk_review_candidate", row.reviewStatus, row.sourceUrl, row.targetUrl, row.anchor, "", "", "", row.rawToxicScore, row.vendorAction, row.heuristicReviewBand, row.derivationSource, row.automationPermission]),
        ...(authorityVisibility.backlink.opportunities || []).map((row) => ["declared_competitor_candidate", row.reviewStatus, row.sourceUrl, row.targetUrl, row.anchor, row.metricProvider, row.metricName, row.authority, "", "", "", row.opportunityDerivationSource, "propose"])
      ]
    },
    {
      name: "Backlink Intelligence",
      rows: [
        ["type", "domain", "sourceUrl", "targetUrl", "anchor", "metricGroups", "rawToxicScore", "vendorAction", "heuristicReviewBand", "status"],
        ...((latestBacklinkIntelligence && latestBacklinkIntelligence.domains) || []).map((row) => ["domain", row.domain, "", "", "", JSON.stringify(row.authorityMetricGroups || []), row.maxToxicScore, "", "", row.reviewStatus]),
        ...((latestBacklinkIntelligence && latestBacklinkIntelligence.risks) || []).map((row) => ["risk_review_candidate", row.sourceHost, row.sourceUrl, row.targetUrl, row.anchor, "", row.rawToxicScore, row.vendorAction, row.heuristicReviewBand, "manual_review"]),
        ...((latestBacklinkIntelligence && latestBacklinkIntelligence.opportunities) || []).map((row) => ["declared_competitor_candidate", row.sourceHost, row.sourceUrl, row.targetUrl, row.anchor, JSON.stringify(row.authorityMetric || {}), "", "", "", "manual_review"]),
        ...((latestBacklinkIntelligence && latestBacklinkIntelligence.anchors) || []).map((row) => ["anchor", "", "", "", row.anchor, JSON.stringify(row.authorityMetricGroups || []), "", "", row.risk, `${row.count} rows / ${row.sourceHostCount} hosts`])
      ]
    },
    {
      name: "Competitors",
      rows: [
        ["type", "keywordOrPattern", "intent", "volume", "gapType", "myUrl", "competitor", "competitorRank", "competitorUrl", "recommendedAction"],
        ...(competitorStrategy.missingLandingPages || []).map((row) => ["missing", row.keyword, row.intent, row.volume, row.gapType, row.myUrl, row.competitor, row.competitorPosition, row.competitorUrl, row.recommendedAction]),
        ...(competitorStrategy.weakLandingPages || []).map((row) => ["weak", row.keyword, row.intent, row.volume, row.gapType, row.myUrl, row.competitor, row.competitorPosition, row.competitorUrl, row.recommendedAction]),
        ...(competitorStrategy.longTailPatterns || []).map((row) => ["pattern", row.pattern, (row.intents || []).join("; "), row.totalVolume, (row.gapTypes || []).join("; "), "", "", "", "", row.suggestedPageType])
      ]
    },
    {
      name: "AI Visibility",
      rows: [
        ["gapType", "prompt", "platform", "model", "modelVersion", "locale", "region", "capturedAt", "sampleId", "importId", "mentionedBrand", "observationStatus", "evidenceClass", "automationPermission", "hypothesisStatus", "competitors", "citations", "successBoundary", "recommendedAction"],
        ...(authorityVisibility.ai.promptGaps || []).map((row) => [row.gapType, row.prompt, row.platform, row.model, row.modelVersion, row.locale, row.region, row.capturedAt, row.sampleId, row.importId, row.mentionedBrand, row.observationStatus, row.evidenceClass, row.automationPermission, row.hypothesisStatus, (row.competitorsMentioned || []).join("; "), (row.citationUrls || []).join("; "), row.successBoundary, row.recommendedAction])
      ]
    },
    {
      name: "AI Visibility Intelligence",
      rows: [
        ["type", "promptOrEntity", "platform", "model", "modelVersion", "sampleId", "capturedAt", "gapType", "mentionedBrand", "observationStatus", "competitors", "citationUrl", "ownedCitation", "countOrRate", "evidenceClass", "evidenceSourceType", "evidenceStatus", "automationPermission", "successBoundary", "recommendedAction"],
        ...((latestAiVisibilityIntelligence && latestAiVisibilityIntelligence.prompts) || []).map((row) => ["prompt", row.prompt, row.platform, row.model, row.modelVersion, row.sampleId, row.capturedAt, row.gapType, row.mentionedBrand, row.observationStatus, (row.competitorsMentioned || []).join("; "), (row.citationUrls || []).join("; "), (row.ownedCitations || []).length, "", row.evidenceClass || "local_heuristic", row.evidenceSourceType || "imported_dataset", row.evidenceStatus || (row.observationStatus === "needs_data" ? "needs_data" : "available"), row.automationPermission || "read", row.successBoundary || "", row.recommendedAction]),
        ...((latestAiVisibilityIntelligence && latestAiVisibilityIntelligence.competitors) || []).map((row) => ["competitor", row.competitor, (row.platforms || []).join("; "), "", "", "", "", "", "", "", "", "", "", row.promptCount, "local_heuristic", "imported_dataset", "available", "read", "Prompt frequency is imported sample evidence only.", row.recommendedAction]),
        ...((latestAiVisibilityIntelligence && latestAiVisibilityIntelligence.citations) || []).map((row) => ["citation", row.prompt, row.platform, "", "", "", row.capturedAt, "", "", "", "", row.url, row.owned ? "yes" : "no", "", "local_heuristic", "imported_dataset", "available", "read", "Citation ownership does not prove source quality or causality.", "verify_citation_context"]),
        ...((latestAiVisibilityIntelligence && latestAiVisibilityIntelligence.platforms) || []).map((row) => ["platform", row.platform, row.platform, "", "", "", "", "", "", "", "", "", "", row.mentionRate, "local_heuristic", "imported_dataset", "available", "read", "Rate excludes unknown mention states and is sample-bound.", `observed=${row.observedMentions}; unknown=${row.unknownMentions}; mentionGaps=${row.mentionGaps}; citationGaps=${row.citationGaps}`])
      ]
    }
  ];
}

function objectRows(object) {
  return [["Metric", "Value"], ...Object.entries(object).map(([key, value]) => [key, value])];
}

function prdCoverageRows(coverage) {
  if (!coverage || !coverage.summary) return [["type", "priority", "capability", "status", "issue", "nextStep", "verifiers"]];
  return [
    ["type", "priority", "capability", "status", "issue", "nextStep", "verifiers"],
    ...((coverage.actionItems || []).map((item) => ["action", item.priority, item.capability, item.evidenceStatus || item.type, item.title, item.nextStep, ""])),
    ...((coverage.capabilities || coverage.closed || []).map((item) => ["capability", "", item.name, item.verificationStatus || item.evidenceStatus, item.scope, "", (item.verifiers || []).join("; ")])),
    ...((coverage.externalLimits || []).map((item) => ["external_limit", "Boundary", item.name, item.status, "", item.requirement, ""]))
  ];
}

function workbookXml(sheets, meta) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    `<DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>${xmlEscape(meta.title)}</Title><Subject>${xmlEscape(meta.host)}</Subject><Created>${xmlEscape(meta.generatedAt)}</Created></DocumentProperties>`,
    sheets.map(sheetXml).join(""),
    "</Workbook>"
  ].join("");
}

function sheetXml(sheet) {
  return [
    `<Worksheet ss:Name="${xmlEscape(sheet.name.slice(0, 31))}"><Table>`,
    sheet.rows.map((row) => `<Row>${row.map(cellXml).join("")}</Row>`).join(""),
    "</Table></Worksheet>"
  ].join("");
}

function cellXml(value) {
  const isNumber = typeof value === "number" && Number.isFinite(value);
  return `<Cell><Data ss:Type="${isNumber ? "Number" : "String"}">${xmlEscape(value == null ? "" : value)}</Data></Cell>`;
}

function reportHtml(markdown, meta) {
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${htmlEscape(meta.title)} - ${htmlEscape(meta.host)}</title>`,
    "<style>",
    "body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:40px;color:#111827;line-height:1.55}h1{font-size:28px}h2{font-size:20px;margin-top:28px;border-top:1px solid #e5e7eb;padding-top:18px}h3{font-size:16px;margin-top:18px}pre{white-space:pre-wrap;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:12px}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}li{margin:4px 0}.meta{color:#6b7280;font-size:13px}@media print{body{margin:18mm}a{color:#111827}}",
    "</style>",
    "</head>",
    "<body>",
    `<p class="meta">Generated: ${htmlEscape(meta.generatedAt)} · Host: ${htmlEscape(meta.host)}</p>`,
    markdownToHtml(markdown),
    "</body></html>"
  ].join("");
}

function reportPdf(markdown, meta = {}) {
  const lines = wrapPdfLines(markdownToPdfText(markdown), 96).slice(0, 900);
  const pages = [];
  const linesPerPage = 46;
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (!pages.length) pages.push(["SEO Copilot Workbench Report"]);
  const objects = [];
  const addObject = (body) => {
    objects.push(body);
    return objects.length;
  };
  const catalogId = addObject("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesId = addObject("PAGES_PLACEHOLDER");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];
  pages.forEach((pageLines, pageIndex) => {
    const content = buildPdfContentStream(pageLines, meta, pageIndex + 1, pages.length);
    const contentId = addObject(`<< /Length ${Buffer.byteLength(content, "binary")} >>\nstream\n${content}\nendstream`);
    const pageId = addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  });
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const offsets = [0];
  let pdf = "%PDF-1.4\n";
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "binary"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "binary");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const buffer = Buffer.from(pdf, "binary");
  return { base64: buffer.toString("base64"), byteLength: buffer.length };
}

function buildPdfContentStream(lines, meta, pageNumber, pageCount) {
  const title = `${meta.title || "SEO Copilot Workbench Report"} - ${meta.host || "all"} - ${meta.generatedAt || ""}`;
  const commands = [
    "BT",
    "/F1 11 Tf",
    "50 760 Td",
    `(${pdfEscape(title)}) Tj`,
    "0 -18 Td"
  ];
  lines.forEach((line) => {
    commands.push(`(${pdfEscape(line)}) Tj`);
    commands.push("0 -14 Td");
  });
  commands.push(`(${pdfEscape(`Page ${pageNumber} / ${pageCount}`)}) Tj`);
  commands.push("ET");
  return commands.join("\n");
}

function markdownToPdfText(markdown) {
  return String(markdown || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,6}\s*/, "").replace(/`/g, "").replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))
    .join("\n");
}

function wrapPdfLines(text, width) {
  const output = [];
  String(text || "").split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      output.push("");
      return;
    }
    let remaining = line;
    while (remaining.length > width) {
      let cut = remaining.lastIndexOf(" ", width);
      if (cut < 30) cut = width;
      output.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut).trim();
    }
    output.push(remaining);
  });
  return output;
}

function pdfEscape(value) {
  return String(value == null ? "" : value)
    .normalize("NFKD")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function markdownToHtml(markdown) {
  const lines = String(markdown || "").split(/\r?\n/);
  const out = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };
  lines.forEach((line) => {
    if (line.startsWith("### ")) {
      closeList();
      out.push(`<h3>${htmlEscape(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`<h2>${htmlEscape(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      closeList();
      out.push(`<h1>${htmlEscape(line.slice(2))}</h1>`);
    } else if (line.startsWith("- ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${htmlEscape(line.slice(2))}</li>`);
    } else if (!line.trim()) {
      closeList();
    } else {
      closeList();
      out.push(`<p>${htmlEscape(line)}</p>`);
    }
  });
  closeList();
  return out.join("\n");
}

function reportFilename(host, generatedAt, extension) {
  const date = String(generatedAt || new Date().toISOString()).slice(0, 10);
  const safeHost = String(host || "all").replace(/[^a-z0-9.-]+/gi, "-");
  return `seo-copilot-${safeHost}-${date}.${extension}`;
}

function contentBriefMarkdown(brief) {
  const outline = Array.isArray(brief.outline) ? brief.outline : [];
  const faq = Array.isArray(brief.faq) ? brief.faq : [];
  const links = Array.isArray(brief.internalLinks) ? brief.internalLinks : [];
  const competitors = Array.isArray(brief.competitorEvidence) ? brief.competitorEvidence : [];
  const serpEvidence = Array.isArray(brief.serpEvidence) ? brief.serpEvidence : [];
  return [
    `## ${brief.keyword || brief.title || "Untitled brief"}`,
    "",
    `- Intent: ${brief.intent || "unknown"}`,
    `- Page type: ${brief.pageType || "unknown"}`,
    `- Target URL: ${brief.targetUrl || "needs page-ownership review"}`,
    `- Lifecycle: ${brief.lifecycleStatus || brief.status || "manual_review"}${brief.supersededBy ? `; superseded by ${brief.supersededBy}` : ""}`,
    `- Permission: ${brief.automationPermission || "propose"}; allowNewPages=${brief.allowNewPages === true ? "scoped P2 proposal only" : "false"}`,
    `- New-page gate: ${brief.newPageGate && brief.newPageGate.status || "needs_data"}; missing=${brief.newPageGate && Array.isArray(brief.newPageGate.missing) && brief.newPageGate.missing.length ? brief.newPageGate.missing.join(", ") : "none observed"}`,
    `- Guards: UX=${brief.uxGuardRequired ? "required" : "unknown"}; apply approval=${brief.applyApprovalRequired ? "required" : "unknown"}; publish approval=${brief.publishApprovalRequired ? "separate and required" : "unknown"}`,
    `- Title candidate: ${brief.title || "not selected; applicability review required"}`,
    `- H1 candidate: ${brief.h1 || "not selected; rendered structure and accessibility review required"}`,
    `- Schema candidate: ${(brief.schema || []).join(", ") || "not selected; eligibility and visible-content evidence required"}`,
    `- Boundary: ${brief.boundary || "This brief does not authorize visible changes or publication."}`,
    "",
    "### Outline",
    outline.length ? outline.map((item) => `- ${item}`).join("\n") : "- Not selected; user intent and source-backed coverage review required.",
    "",
    "### FAQ",
    faq.length ? faq.map((item) => `- ${item}`).join("\n") : `- Not selected: ${brief.faqStatus || "visible user-question evidence and eligibility required"}.`,
    "",
    "### Internal Links",
    links.length ? links.map((item) => `- ${item.anchor || "anchor"} -> ${item.target || "missing"}`).join("\n") : `- Not selected: ${brief.internalLinkStatus || "source sentence and UI placement review required"}.`,
    "",
    "### Competitor Evidence",
    competitors.length ? competitors.map((item) => `- ${item.competitor || "competitor"} position ${display(item.position)}: ${item.url || "missing"}`).join("\n") : "- No competitor URL was imported for this brief.",
    "",
    "### SERP Evidence",
    serpEvidence.length ? serpEvidence.map((item) => `- ${item.query || brief.keyword}: features=${(item.serpFeatures || []).join(", ") || "none"} | PAA=${(item.paaQuestions || []).slice(0, 3).join("; ") || "none"} | competitors=${(item.competitorUrls || []).slice(0, 3).join(", ") || "none"} | action=${item.recommendedAction || "review imported SERP evidence"}`).join("\n") : "- No imported SERP evidence is attached to this brief.",
    "",
    "### Verification",
    "- Confirm intent, locale, page role, ownership and duplicate coverage before selecting a change.",
    "- For visible work, pass desktop/mobile UX and accessibility guards plus separate apply/publish approvals.",
    "- Rebuild the keyword matrix after any approved mapping or change.",
    "- Report later GSC/Search Analytics or Position Tracking as an observed outcome unless a valid control supports causality."
  ].join("\n");
}

function siteAuditSection(audit) {
  if (!audit) return "No Site Audit snapshot is available.";
  const priority = audit.summary && audit.summary.priorityCounts ? audit.summary.priorityCounts : {};
  const summary = audit.summary || {};
  const userView = buildSiteAuditReportView(audit);
  const renderingTruth = auditRenderingEvidenceTruth(audit);
  const rendering = renderingTruth.counts;
  const issues = Array.isArray(audit.issues) ? audit.issues.slice(0, 10) : [];
  return [
    `Evidence state: crawl=${(summary.crawlCoverage || audit.crawlCoverage || {}).evidenceStatus || "unknown"}; JavaScript rendering=${renderingTruth.evidenceStatus}; rendered DOM captured=${rendering.availablePages ?? "unknown"}/${rendering.attemptedPages ?? "unknown"} attempted; partial=${rendering.partialPages ?? "unknown"}; unavailable=${rendering.unavailablePages ?? "unknown"}; not attempted=${rendering.notAttemptedPages ?? "unknown"}`,
    `Strongest permitted rendering conclusion: ${renderingTruth.strongestPermittedConclusion}`,
    `Evidence boundary: ${renderingTruth.boundary}`,
    `Verdict: ${userView.verdict}`,
    `Contextual page-audit score: ${summary.averagePageScore == null ? "unknown" : `${summary.averagePageScore}/100`} (not a Google quality or ranking score)`,
    `Pages needing attention: ${observedCount(summary.weakOrBlockedPages)}; needs data: ${summary.needsDataPages ?? summary.pageGradeCounts?.needs_data ?? "unknown"}`,
    `Pages: ${observedCount(audit.pageCount)} | Issues: ${observedCount(audit.issueCount)} | Tasks: ${observedCount(audit.taskCount)}`,
    `Priority counts: P0=${observedCount(priority.P0)}, P1=${observedCount(priority.P1)}, P2=${observedCount(priority.P2)}, P3=${observedCount(priority.P3)}`,
    "",
    "### First Actions",
    userView.actions.length ? userView.actions.map((action) => `- ${action}`).join("\n") : "- Keep monitoring after the next crawl.",
    "",
    "### Highest-Risk Pages",
    userView.topRisks.length ? userView.topRisks.map((row) => `- [${row.grade || "review"}][${row.score == null ? "unknown" : `${row.score}/100`}] ${row.url || ""} | ${row.risk || "review"}`).join("\n") : "- No page-level risk summary is available.",
    "",
    "### Issue Evidence",
    issues.length ? issues.map((issue) => `- [${issue.priority}] ${issue.title} — ${issue.url}`).join("\n") : "No issues recorded."
  ].join("\n");
}

function javascriptRenderingEvidenceRows(audit) {
  const truth = auditRenderingEvidenceTruth(audit);
  const header = [
    "rowType", "auditId", "url", "requested", "captureState", "candidatePass",
    "rawHtmlHash", "renderedDomHash", "browserName", "browserVersion", "startedAt",
    "completedAt", "finalUrl", "mainDocumentStatus", "comparisonState",
    "comparisonClassification", "failureCode", "failureReason", "boundary"
  ];
  const summary = [
    "summary", audit?.id || "", "", truth.requested == null ? "unknown" : truth.requested ? "yes" : "no",
    truth.evidenceStatus, truth.candidatePass ? "yes" : "no", "", "", "", "", "", "", "", "", "", "",
    "", truth.problems.join("; "), `${truth.strongestPermittedConclusion} ${truth.boundary}`
  ];
  const pageRows = (Array.isArray(audit?.pages) ? audit.pages : []).map((page) => {
    const evidence = page?.renderedEvidence || {};
    const comparison = page?.renderComparison || {};
    return [
      "page", audit?.id || "", page?.url || "", evidence.requested == null ? "unknown" : evidence.requested ? "yes" : "no",
      evidence.captureState || "needs_data", "", page?.rawHtmlHash || "", evidence.renderedDomHash || "",
      evidence.browser?.name || "", evidence.browser?.version || "", evidence.startedAt || "", evidence.completedAt || "",
      evidence.finalUrl || "", evidence.mainDocumentResponse?.status ?? "", comparison.state || "needs_data",
      comparison.classification || "", evidence.failureCode || "", evidence.failureReason || "", truth.boundary
    ];
  });
  return [header, summary, ...pageRows];
}

function observedCount(value) {
  return value == null || value === "" ? "unknown" : value;
}

function buildSiteAuditReportView(audit) {
  const summary = audit.summary || {};
  const priority = summary.priorityCounts || {};
  const p0 = Number(priority.P0 || 0);
  const p1 = Number(priority.P1 || 0);
  const weakOrBlocked = Number(summary.weakOrBlockedPages || 0);
  const blocked = Number((summary.pageGradeCounts && summary.pageGradeCounts.blocked) || 0);
  const needsData = Number(summary.needsDataPages || (summary.pageGradeCounts && summary.pageGradeCounts.needs_data) || 0);
  const crawlCoverage = summary.crawlCoverage || audit.crawlCoverage || {};
  const crawlCoverageStatus = crawlCoverage.evidenceStatus || "needs_data";
  const rendering = auditRenderingEvidenceTruth(audit);
  const averageScore = Number.isFinite(summary.averagePageScore) ? Number(summary.averagePageScore) : null;
  let verdict = "Site Audit imported; review priority issues before expanding content work.";
  if (needsData > 0 && needsData >= Number(audit.pageCount || summary.pages || 0)) verdict = "All audited pages need crawl evidence; site health is unknown and must not be reported as clean or healthy.";
  else if (p0 > 0 || blocked > 0) verdict = "Verify and fix directly evidenced access, HTTP, robots/noindex, CDN, security, or broad production blockers before content work.";
  else if (weakOrBlocked > 0 || p1 > 0) verdict = "The site can move forward; review direct technical evidence and page roles without using audit scores to justify expansion.";
  else if (crawlCoverageStatus === "available" && rendering.requested === true && rendering.evidenceStatus === "needs_data") verdict = "The raw crawl scope is recorded, but saved JavaScript rendering claims do not reconcile with per-page artifacts; rendered-DOM and whole-site health remain unknown.";
  else if (audit.pageCount && crawlCoverageStatus === "available" && rendering.candidatePass) verdict = "Within the stored raw-crawl and structurally verified per-page local-browser capture scope, no current rule blocker was recorded; this is not whole-site health, Google rendering, indexing, ranking, or outcome proof.";
  else if (audit.pageCount && crawlCoverageStatus === "available") verdict = `The raw crawl scope is complete, but JavaScript rendering is ${rendering.evidenceStatus || "needs_data"}; rendered-DOM and whole-site health remain unknown.`;
  else if (audit.pageCount) verdict = `Observed ${audit.pageCount} page(s), but crawl coverage is ${crawlCoverageStatus}; site-wide health remains unknown.`;
  const topRisks = Array.isArray(summary.topPageRisks) ? summary.topPageRisks.slice(0, 5) : [];
  const actions = [];
  if (needsData > 0) actions.push(`Restore HTTP/body evidence for ${needsData} page(s); unknown evidence cannot support a clean or healthy conclusion.`);
  if (crawlCoverageStatus !== "available") actions.push(`Complete crawl and graph coverage; current status=${crawlCoverageStatus}, so observed-subset results cannot prove a clean site.`);
  if (rendering.requested !== true || ["unavailable", "needs_data", "not_requested", ""].includes(String(rendering.evidenceStatus || ""))) actions.push("Run or repair target-page JavaScript rendering before evaluating raw/rendered differences; aggregate labels and static HTML are not rendered evidence.");
  else if (rendering.evidenceStatus === "partial") actions.push("Repeat failed, partial, or not-attempted browser captures; only structurally valid per-page artifacts may be reviewed, with no rendered-scope, whole-site, or Googlebot health conclusion.");
  if (p0 > 0) actions.push("Clear P0 blockers first; do not treat content edits as the main fix while pages are blocked.");
  if (topRisks.length) actions.push(`Open the highest-risk pages first: ${topRisks.slice(0, 3).map((row) => row.url).join(", ")}.`);
  if (weakOrBlocked > 0) actions.push("Review page role, evidence coverage and user task before any fix, merge, redirect, noindex or visible-copy proposal.");
  if (p1 > 0) actions.push("Review each P1 against direct evidence, scope and acceptance; contextual metadata, H1, schema and sitemap observations stay P2.");
  if (!actions.length) actions.push("Import later GSC, ranking, crawl, or conversion evidence to validate outcomes.");
  return { verdict, actions: actions.slice(0, 4), topRisks };
}

function seoWorkflowTreeSection(tree) {
  if (!tree) return "No SEO Workflow Tree is available.";
  const decisions = seoWorkflowTreeDecisions(tree);
  const truth = workflowTruthSummary(tree);
  return [
    "### Decisions",
    decisions.length ? decisions.map((item) => `- ${item.label}: ${item.state} | ${item.reason} | Next: ${item.next}`).join("\n") : "- No tree decisions available.",
    "",
    "### Next Round Actions",
    (tree.handoff && tree.handoff.nextCycleSetup && tree.handoff.nextCycleSetup.length ? tree.handoff.nextCycleSetup : decisions.map((item) => item.next).filter(Boolean)).slice(0, 3).map((item, index) => `${index + 1}. ${item}`).join("\n") || "1. Keep evidence fresh and wait for reviewer acceptance before marking outcomes verified.",
    "",
    "### Main Trees",
    (tree.trees || []).length ? tree.trees.map((item) => `- [${item.status}] ${item.label || item.name}${item.label && item.name ? ` (${item.name})` : ""}: ${item.primaryNextStep}`).join("\n") : "- No workflow trees.",
    "",
    "### Expert Counts",
    `Trees: ${observedCount(tree.summary?.trees)}`,
    `Checks: ${observedCount(tree.summary?.checks)}`,
    `Candidate checks: ${observedCount(tree.summary?.candidate)}`,
    `Failing checks: ${observedCount(tree.summary?.failing)}`,
    `Missing evidence: ${observedCount(tree.summary?.missingEvidence)}`,
    `Open decisions (failures plus missing evidence): ${truth.openCount}`,
    `Best-practice average fit: ${truth.fitLabel}`,
    "",
    "### Handoff",
    tree.handoff && tree.handoff.openLines && tree.handoff.openLines.length ? tree.handoff.openLines.map((item) => `- [open] ${item.title}: ${item.failSignal ? `${item.failSignal} | ` : ""}${item.repairRoute}`).join("\n") : "- No failing handoff lines.",
    tree.handoff && tree.handoff.missingEvidence && tree.handoff.missingEvidence.length ? tree.handoff.missingEvidence.map((item) => `- [missing] ${item.title}: ${(item.requiredEvidence || []).join("; ")}`).join("\n") : "- No missing evidence handoff lines.",
    "",
    "### Best Practice Sources",
    (tree.bestPractices || []).length ? tree.bestPractices.map((item) => `- ${item.name} (${item.sourceType}) fit=${truth.hasUnknownScope ? "unknown while required evidence is missing" : `${item.bestPracticeFit}%`} | ${item.recommendation}`).join("\n") : "- No best-practice source cards.",
    "",
    "Integrity: SEO Workflow Tree organizes existing evidence into visibility, growth, and proof trees. It compares public best-practice patterns but does not fabricate raw facts or mark outcomes accepted."
  ].join("\n");
}

function workflowTruthSummary(tree) {
  const summary = tree && tree.summary || {};
  const failing = observedNonNegativeInteger(summary.failing);
  const missing = observedNonNegativeInteger(summary.missingEvidence);
  const hasUnknownScope = missing == null || missing > 0;
  const openCount = failing == null || missing == null ? "unknown" : failing + missing;
  const reportedFit = hasUnknownScope ? null : nullableSummaryMetric(summary.bestPracticeAverageFit);
  return {
    failing,
    missing,
    hasUnknownScope,
    openCount,
    bestPracticeFit: reportedFit,
    fitLabel: reportedFit == null ? "unknown while required evidence is missing" : `${reportedFit}%`
  };
}

function observedNonNegativeInteger(value) {
  if (value == null || value === "" || typeof value === "boolean") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function seoWorkflowTreeDecisions(tree) {
  const labels = {
    visibility_tree: "可见性",
    growth_tree: "增长",
    proof_tree: "验证"
  };
  return (tree.trees || []).map((item) => {
    const counts = item.counts || {};
    const state = item.status === "blocked"
      ? "Blocked"
      : item.status === "needs_evidence"
        ? item.id === "proof_tree" ? "Needs proof" : "Needs data"
        : "Ready for review";
    const reason = item.status === "blocked"
      ? `${counts.failing || 0} failing check(s) must be repaired before this tree is healthy.`
      : item.status === "needs_evidence"
        ? `${counts.missing || 0} required evidence item(s) are missing.`
        : "Candidate checks exist, but reviewer acceptance and later outcome evidence are still required.";
    return {
      label: `${labels[item.id] || item.label || item.name} (${item.name})`,
      state,
      reason,
      next: item.primaryNextStep || "Keep evidence fresh and wait for reviewer acceptance before marking outcomes verified."
    };
  });
}

function urlInspectionSection(snapshot) {
  if (!snapshot) return "No URL Inspection import is available.";
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 12) : [];
  return [
    `Evaluator: ${snapshot.evaluatorVersion || "legacy_or_unknown"}; causal labels require V2.1 source-bound artifacts and a verified computation receipt.`,
    `Rows: ${snapshot.rowCount || rows.length}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    `Accepted exclusions: ${summary.acceptedExclusions || 0}`,
    `Severity counts: ${Object.entries(summary.severityCounts || {}).map(([key, value]) => `${key}:${value}`).join(", ") || "none"}`,
    "",
    rows.length ? rows.map((row) => `- [${row.severity || "review"}][${row.category || "unknown"}] ${row.url} | ${row.coverageState || row.verdict || row.reason || ""}`).join("\n") : "No URL Inspection rows recorded."
  ].join("\n");
}

function urlInventorySection(snapshot) {
  if (!snapshot || !snapshot.rowCount) {
    return [
      "No URL Inventory snapshot is available.",
      "",
      "Build it after a Site Audit/crawl and optional URL Inspection CSV import. Missing sources remain unavailable; no live Google indexing state is fabricated."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const actionRows = rows.filter((row) => !row.acceptedExclusion && ["P0", "P1", "P2"].includes(row.priority)).slice(0, 15);
  const accepted = rows.filter((row) => row.acceptedExclusion).slice(0, 8);
  return [
    `Rows: ${snapshot.rowCount || rows.length}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    `Crawled: ${summary.crawled || 0}`,
    `In sitemap: ${display(summary.inSitemap)}`,
    `In URL Inspection: ${summary.inUrlInspection || 0}`,
    `Indexable missing sitemap: ${display(summary.indexableMissingSitemap)}`,
    `Sitemap non-indexable: ${display(summary.sitemapNonIndexable)}`,
    `Orphan indexable: ${display(summary.orphanIndexable)}`,
    `Inspection not indexed: ${summary.inspectionNotIndexed || 0}`,
    `Accepted exclusions: ${summary.acceptedExclusions || 0}`,
    "",
    "URL inventory rows for manual review:",
    actionRows.length ? actionRows.map((row) => `- [${row.priority}][${row.inventoryState}] ${row.url} | status=${display(row.statusCode)} | sitemap=${row.inSitemap === true ? "yes" : row.inSitemap === false ? "no" : "unknown"} | ${row.reason || ""}`).join("\n") : "- none",
    "",
    "Accepted exclusions:",
    accepted.length ? accepted.map((row) => `- ${row.url} | ${row.reason || "accepted exclusion"}`).join("\n") : "- none",
    "",
    "Integrity: URL Inventory uses local crawl/Site Audit rows and imported URL Inspection CSV rows only. It does not call the live Google URL Inspection API, automate Request Indexing, or invent sitemap/indexation evidence."
  ].join("\n");
}

function sitemapReportData(snapshot) {
  const capture = sitemapEvidence(snapshot);
  const summary = snapshot?.summary || {};
  const tasks = capture.hasSample ? snapshot?.taskCount ?? null : null;
  const clientErrors = capture.hasSample ? summary.sitemap4xx ?? null : null;
  const serverErrors = capture.hasSample ? summary.sitemap5xx ?? null : null;
  const noindex = capture.hasSample ? summary.sitemapNoindex ?? null : null;
  const label = capture.hasSample
    ? `${capture.coverage} / full count=${display(capture.total)} / observed URLs=${display(capture.observed)} / ${display(tasks)} tasks / observed 4xx=${display(clientErrors)} / 5xx=${display(serverErrors)} / noindex=${display(noindex)}`
    : `${capture.coverage} / no URL sample available`;
  return { ...capture, tasks, clientErrors, serverErrors, noindex, label };
}

function sitemapDiagnosticsSection(snapshot) {
  if (!snapshot) {
    return [
      "No Sitemap Diagnostics snapshot is available.",
      "",
      "Build it from public sitemap XML after saving a site profile or supplying sitemap URLs. This is not GSC submitted/discovered status."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const data = sitemapReportData(snapshot);
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const actionRows = rows.filter((row) => !row.acceptedExclusion && ["P0", "P1", "P2"].includes(row.priority)).slice(0, 15);
  const uncrawled = rows.filter((row) => row.issueType === "sitemap_uncrawled").slice(0, 8);
  const errors = Array.isArray(snapshot.fetchErrors) ? snapshot.fetchErrors : [];
  const coverage = [
    `Sitemap coverage: ${data.coverage}. Observed URLs: ${display(data.observed)}. Full count: ${display(data.total)}. Counts below apply only to observed URLs.`,
    `Sources: ${display(snapshot.sourceCount ?? summary.sources)}`,
    ...errors.slice(0, 5).map(item => `- Sitemap fetch error: ${/^[1-5]\d{2}$/.test(String(item?.status)) ? "HTTP " + item.status : "no HTTP response"}`)
  ];
  if (!data.hasSample) return [...coverage, "No URL sample available. Check source failures and capture limits before reviewing sitemap membership."].join("\n");
  return [
    ...coverage,
    `Tasks: ${display(data.tasks)}`,
    `Sitemap indexes: ${display(summary.sitemapIndexes)}`,
    `URL sets: ${display(summary.urlsets)}`,
    `With lastmod: ${display(summary.withLastmod)}`,
    `4xx URLs: ${display(data.clientErrors)}`,
    `5xx URLs: ${display(data.serverErrors)}`,
    `Noindex URLs: ${display(data.noindex)}`,
    `Redirect URLs: ${display(summary.sitemapRedirect)}`,
    `Canonical conflicts: ${display(summary.canonicalConflicts)}`,
    `Uncrawled URLs: ${display(summary.uncrawled)}`,
    `Unknown indexability: ${display(summary.unknownIndexability)}`,
    "",
    "Sitemap rows for manual review:",
    actionRows.length ? actionRows.map((row) => `- [${row.priority}][${row.issueType}] ${row.url} | status=${display(row.statusCode)} | lastmod=${row.lastmod || "—"} | ${row.reason || ""}`).join("\n") : "- none",
    "",
    "Uncrawled rows:",
    uncrawled.length ? uncrawled.map((row) => `- ${row.url} | sources=${(row.sourceSitemaps || []).join(", ") || "sitemap"}`).join("\n") : "- none",
    "",
    "Integrity: Sitemap Diagnostics uses public XML and local Site Audit/URL Inventory evidence only. It does not claim GSC submitted/discovered counts and does not fabricate Google indexing status."
  ].join("\n");
}

function keywordMatrixSection(matrix) {
  if (!matrix) return "No keyword matrix is available.";
  const rows = Array.isArray(matrix.matrix) ? matrix.matrix.slice(0, 12) : [];
  return [
    `Rows: ${matrix.rowCount || rows.length}`,
    `Tasks: ${matrix.taskCount || 0}`,
    `Briefs: ${matrix.briefCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- ${row.keyword}: ${row.action || "unknown"} | volume=${display(row.volume)} | intent=${row.intent || "unknown"} | my=${display(row.currentRank)} | competitor=${display(row.competitorRank)} | page=${row.myLandingPage || row.recommendedUrl || "missing"}`).join("\n") : "No keyword rows recorded."
  ].join("\n");
}

function keywordStructureSection(snapshot) {
  if (!snapshot || !snapshot.keywordCount) return "No keyword structure map is available. Import keyword CSV rows first.";
  const patterns = Array.isArray(snapshot.patterns) ? snapshot.patterns.slice(0, 10) : [];
  const missing = Array.isArray(snapshot.missingLandingPagePatterns) ? snapshot.missingLandingPagePatterns.slice(0, 8) : [];
  const clusters = Array.isArray(snapshot.clusters) ? snapshot.clusters.slice(0, 6) : [];
  return [
    `Keywords: ${snapshot.keywordCount || 0}`,
    `Patterns: ${snapshot.patternCount || patterns.length || 0}`,
    `Clusters: ${snapshot.clusterCount || clusters.length || 0}`,
    `Unmapped page-owner patterns: ${snapshot.missingLandingPagePatternCount || missing.length || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    "Top patterns:",
    patterns.length ? patterns.map((row) => `- [${row.priority || "P2"}] ${row.pattern}: ${row.keywordCount || 0} keywords / volume=${display(row.totalVolume)} / missing=${display(row.missingLandingPages)} / action=${row.recommendation || "monitor"}`).join("\n") : "- none",
    "",
    "Unmapped page-owner candidates:",
    missing.length ? missing.map((row) => `- ${row.pattern}: examples=${(row.examples || []).slice(0, 3).join("; ")} / competitor URLs=${display(row.competitorLandingPages)} / priority=${row.priority || "P2"}`).join("\n") : "- none",
    "",
    "Clusters:",
    clusters.length ? clusters.map((row) => `- [${row.priority || "P3"}] ${row.cluster}: ${row.keywordCount || 0} keywords / volume=${display(row.totalVolume)} / missing=${display(row.missingLandingPages)}`).join("\n") : "- none",
    "",
    "Integrity: Keyword Structure Map uses imported keyword rows only. It does not scrape Google or invent volume, KD, rankings, competitor URLs, or owned page mappings. Unmapped rows are ownership reviews, never page-creation authorization."
  ].join("\n");
}

function keywordIntelligenceSection(snapshot) {
  if (!snapshot || !snapshot.rowCount) {
    return [
      "No Keyword Intelligence snapshot is available.",
      "",
      "Import Keyword Overview or Keyword Magic CSV, then build Keyword Intelligence. The report will not invent search volume, KD, SERP features, trends or questions."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const opportunities = Array.isArray(snapshot.opportunities) ? snapshot.opportunities.slice(0, 12) : [];
  const questions = Array.isArray(snapshot.questions) ? snapshot.questions.slice(0, 10) : [];
  const modifiers = Array.isArray(snapshot.modifiers) ? snapshot.modifiers.slice(0, 10) : [];
  const serp = Array.isArray(snapshot.serpFeatures) ? snapshot.serpFeatures.slice(0, 10) : [];
  return [
    `Keywords: ${snapshot.rowCount || 0}`,
    `Total volume: ${display(summary.totalVolume)}`,
    `Average KD: ${display(summary.averageKd)}`,
    `Questions: ${display(summary.questions)}`,
    `Variations: ${display(summary.variations)}`,
    `Related: ${display(summary.related)}`,
    `Opportunities: ${display(summary.opportunities)}`,
    `Tasks: ${display(snapshot.taskCount)}`,
    "",
    "### Keyword Opportunities (Review Only)",
    opportunities.length ? opportunities.map((row) => `- [${row.priority || "P2"}] ${row.keyword}: review=${row.opportunityType || "monitor"} / vendor volume=${display(row.volume)} / vendor KD=${display(row.kd)} / intent=${row.intent || "unknown"} / existing page=${row.existingPageUrl || "needs mapping"}`).join("\n") : "No keyword review candidates were generated from imported rows.",
    "",
    "### Question Intent Review",
    questions.length ? questions.map((row) => `- ${row.keyword}: volume=${display(row.volume)}, KD=${display(row.kd)}, SERP=${(row.serpFeatures || []).join(", ") || "—"}`).join("\n") : "No question-style keywords were imported.",
    "",
    "### Modifier Clusters",
    modifiers.length ? modifiers.map((row) => `- ${row.modifier}: keywords=${display(row.keywordCount)}, volume=${display(row.totalVolume)}, examples=${(row.examples || []).slice(0, 3).join("; ")}`).join("\n") : "No modifier clusters are available.",
    "",
    "### SERP Features",
    serp.length ? serp.map((row) => `- ${row.feature}: keywords=${display(row.keywordCount)}, volume=${display(row.totalVolume)}, examples=${(row.examples || []).slice(0, 3).join("; ")}`).join("\n") : "No SERP feature fields were imported.",
    "",
    "Integrity: Keyword Intelligence uses imported Keyword Overview/Magic CSV only. Third-party volume, KD and intent cannot create P0/P1, personalized difficulty, or ranking causality. Existing-page mapping is the default; new pages are disabled without explicit authorization. FAQ, schema and internal links require separate applicability evidence and UX review."
  ].join("\n");
}

function briefSection(briefs) {
  const rows = Array.isArray(briefs) ? briefs.slice(-10).reverse() : [];
  if (!rows.length) return "No content briefs are available.";
  return rows.map((brief) => `- ${brief.keyword}: lifecycle=${brief.lifecycleStatus || brief.status || "manual_review"} | target=${brief.targetUrl || "needs ownership review"} | new-page gate=${brief.newPageGate && brief.newPageGate.status || "needs_data"} | permission=${brief.automationPermission || "propose"} | UX/apply/publish=${brief.uxGuardRequired ? "required" : "unknown"}/${brief.applyApprovalRequired ? "required" : "unknown"}/${brief.publishApprovalRequired ? "separate required" : "unknown"} | schema=${(brief.schema || []).join(", ") || brief.schemaStatus || "needs_data_or_not_applicable_review"} | SERP evidence=${Array.isArray(brief.serpEvidence) ? brief.serpEvidence.length : 0}`).join("\n");
}

function serpEvidenceSection(snapshots) {
  const rows = (Array.isArray(snapshots) ? snapshots : []).flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({ ...row, snapshotId: snapshot.id, sourceLabel: snapshot.sourceLabel })) : []);
  if (!rows.length) {
    return [
      "No SERP evidence import is available.",
      "",
      "Integrity: this workbench does not scrape Google results. Import a manual/third-party SERP CSV to use PAA, AI Overview, forum/video presence, and competitor URL evidence."
    ].join("\n");
  }
  const summary = {
    rows: rows.length,
    aiOverview: rows.filter((row) => row.aiOverviewPresence).length,
    paa: rows.filter((row) => (row.paaQuestions || []).length).length,
    forum: rows.filter((row) => row.redditForumPresence).length,
    video: rows.filter((row) => row.videoPresence).length,
    competitorUrls: rows.reduce((sum, row) => sum + ((row.competitorUrls || []).length), 0)
  };
  return [
    `Rows: ${summary.rows}`,
    `AI Overview: ${summary.aiOverview}`,
    `PAA: ${summary.paa}`,
    `Forum/Reddit: ${summary.forum}`,
    `Video: ${summary.video}`,
    `Competitor URLs: ${summary.competitorUrls}`,
    "",
    rows.slice(0, 12).map((row) => `- ${row.query}: features=${(row.serpFeatures || []).join(", ") || "none"} | PAA=${(row.paaQuestions || []).slice(0, 2).join("; ") || "none"} | competitors=${(row.competitorUrls || []).slice(0, 3).join(", ") || "none"}`).join("\n"),
    "",
    "Integrity: SERP rows are imported evidence only; no live Google scraping or unverifiable ranking proof is created here."
  ].join("\n");
}

function taskSection(tasks) {
  const rows = Array.isArray(tasks) ? tasks.slice(0, 20) : [];
  if (!rows.length) return "No tasks are available.";
  return rows.map((task) => `- [${task.priority || "P2"}][${task.status || "todo"}] ${task.title || task.keyword || "SEO task"} | proof=${task.proof && task.proof.status ? task.proof.status : "unknown"} | ${task.url || task.keyword || ""}`).join("\n");
}

function jobSection(jobs) {
  const rows = Array.isArray(jobs) ? jobs.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 20) : [];
  if (!rows.length) return "No job history is available.";
  return rows.map((job) => `- [${job.status || "unknown"}] ${job.jobType || "job"} | snapshot=${job.snapshotId || (job.outputRefs || []).join("; ") || "—"} | created=${job.createdAt || "—"}${job.errorMessage ? ` | error=${job.errorMessage}` : ""}`).join("\n");
}

function changeLogSection(timeline) {
  if (!timeline || !timeline.ok || !Array.isArray(timeline.events) || !timeline.events.length) {
    return [
      "No change log events are available.",
      "",
      "Change Log records workflow events only; it does not prove ranking, click, revenue, or indexation outcomes."
    ].join("\n");
  }
  const summary = timeline.summary || {};
  return [
    `Events: ${timeline.count || timeline.events.length}`,
    `Verified task events: ${summary.verifiedTasks || 0}`,
    `Proof-provided events: ${summary.proofProvided || 0}`,
    `Failed jobs: ${summary.failedJobs || 0}`,
    "",
    timeline.events.slice(0, 20).map((event) => `- ${event.occurredAt || "—"} | [${event.entityType || "event"}][${event.action || "updated"}] ${event.title || event.entityId || ""} | proof=${event.proofStatus || "—"} | ${event.url || event.keyword || event.entityId || ""}`).join("\n"),
    "",
    "Integrity: the timeline is a workflow ledger. Outcome claims still require the matching GSC, GA4, PageSpeed, crawl, URL Inspection, SERP, backlink, or AI visibility evidence."
  ].join("\n");
}

function scheduleSection(state) {
  if (!state || !state.ok || !Array.isArray(state.schedules) || !state.schedules.length) {
    return [
      "No schedule configuration is available.",
      "",
      "Schedules are web workbench configuration only. They do not install system cron or prove that any run happened."
    ].join("\n");
  }
  const summary = state.summary || {};
  return [
    `Schedules: ${state.count || state.schedules.length}`,
    `Active: ${summary.active || 0}`,
    `Paused: ${summary.paused || 0}`,
    `Daily: ${summary.daily || 0}`,
    `Weekly: ${summary.weekly || 0}`,
    "",
    state.schedules.map((schedule) => `- [${schedule.status}] ${schedule.name || schedule.id} | ${schedule.frequency}${schedule.dayOfWeek ? ` ${schedule.dayOfWeek}` : ""} ${schedule.timeLocal || ""} ${schedule.timezone || ""} | next=${schedule.nextRunAt || "—"} | modules=${(schedule.modules || []).join(", ") || "—"} | destination=${schedule.destination || "web_workbench"}`).join("\n"),
    "",
    "Integrity: scheduled work is considered executed only when matching Job History exists. This module does not send XiaoQi/OpenClaw notifications."
  ].join("\n");
}

function agentReviewSection(review) {
  if (!review || !review.ok) {
    return [
      "No Agent Review is available.",
      "",
      "Build Agent Review after importing or generating module evidence. It synthesizes evidence and does not create raw facts."
    ].join("\n");
  }
  const summary = review.summary || {};
  const agents = Array.isArray(review.agents) ? review.agents : [];
  const recs = Array.isArray(review.recommendations) ? review.recommendations : [];
  return [
    `Agents: ${review.agentCount || agents.length}`,
    `Recommendations: ${review.recommendationCount || recs.length}`,
    `High risk agents: ${summary.highRisk || 0}`,
    `Inference cards: ${summary.inferenceCards || 0}`,
    "",
    "### Agent Cards",
    agents.length ? agents.map((agent) => `- [${agent.risk || "unknown"}][confidence=${display(agent.confidence)}][inference=${agent.inference ? "yes" : "no"}] ${agent.name}: ${agent.finding} | boundary=${agent.boundary || ""}`).join("\n") : "No agent cards are available.",
    "",
    "### Reviewer Recommendations",
    recs.length ? recs.slice(0, 12).map((rec) => `- [${rec.priority || "P2"}] ${rec.sourceAgent || "Reviewer"} | ${rec.action || rec.title || ""} | proof=${rec.proofNeeded || "later module snapshot"}`).join("\n") : "No reviewer recommendations are available.",
    "",
    "Integrity: Agent Review is evidence synthesis. Inference is labeled and must not be treated as raw Search Console, ranking, revenue, backlink, or AI visibility data."
  ].join("\n");
}

function positionTrackingSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Position Tracking snapshot is available.",
      "",
      "Import a Position Tracking CSV, then build Position Tracking. The report will not invent rankings."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const lost = Array.isArray(snapshot.lost) ? snapshot.lost : [];
  const losers = Array.isArray(snapshot.losers) ? snapshot.losers : [];
  const winners = Array.isArray(snapshot.winners) ? snapshot.winners : [];
  return [
    `Keywords: ${snapshot.rowCount || 0}`,
    `Lost: ${summary.lost || 0}`,
    `Losers: ${summary.losers || 0}`,
    `Winners: ${summary.winners || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    "### Lost Rankings",
    lost.length ? lost.slice(0, 10).map((row) => `- ${row.keyword} | previous=${display(row.previous)} | current=${display(row.position)} | url=${row.url || "—"}`).join("\n") : "No lost ranking rows were imported.",
    "",
    "### Ranking Drops",
    losers.length ? losers.slice(0, 10).map((row) => `- ${row.keyword} | ${display(row.previous)} -> ${display(row.position)} | change=${display(row.difference)} | url=${row.url || "—"}`).join("\n") : "No ranking drop rows were imported.",
    "",
    "### Winners",
    winners.length ? winners.slice(0, 10).map((row) => `- ${row.keyword} | ${display(row.previous)} -> ${display(row.position)} | change=${display(row.difference)} | url=${row.url || "—"}`).join("\n") : "No ranking winner rows were imported.",
    "",
    "Integrity: Position Tracking uses imported ranking rows only. It does not scrape Google or fabricate rankings; recovery tasks require later ranking/SERP proof."
  ].join("\n");
}

function onPageIdeasSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No On Page Ideas snapshot is available.",
      "",
      "Import a Semrush On Page SEO Checker CSV, then build On Page Ideas. The report will not invent idea counts."
    ].join("\n");
  }
  const pages = Array.isArray(snapshot.pages) ? snapshot.pages : [];
  return [
    `Ideas: ${snapshot.rowCount || 0}`,
    `Pages: ${snapshot.pageCount || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    `Priority counts: ${priorityCountsText(snapshot.summary?.priorityCounts || {})}`,
    "",
    "### Page Ideas",
    pages.length ? pages.slice(0, 12).map((page) => `- ${page.page} | ideas=${page.ideaCount} | P1=${page.p1 || 0} | types=${(page.types || []).join(", ") || "—"} | top=${page.topIdeas && page.topIdeas[0] ? page.topIdeas[0].idea : "—"}`).join("\n") : "No page-level ideas were imported.",
    "",
    "Integrity: On Page Ideas uses imported CSV rows only. Generated tasks require later page audit/content/GSC/ranking proof before verified."
  ].join("\n");
}

function decayFreshnessSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Decay/Freshness snapshot is available.",
      "",
      "Import dated GSC Search Analytics rows or collect multiple snapshots. The report will not invent decay."
    ].join("\n");
  }
  const normalized = normalizeDecayFreshnessForReport(snapshot);
  const rows = normalized.rows;
  const reviewRows = rows.filter((row) => row.status === "manual_review" || row.status === "needs_data");
  return [
    `Pages: ${display(normalized.rowCount)}`,
    `Observed changes: ${display(normalized.summary?.observedChanges)}`,
    `Statistically uncertain: ${display(normalized.summary?.statisticallyUncertain)}`,
    `Freshness manual review: ${display(normalized.summary?.freshnessManualReview)}`,
    `Needs data: ${display(normalized.summary?.needsData)}`,
    `Tasks: ${display(normalized.taskCount)}`,
    normalized.legacyV1Fallback ? "Legacy V1 fallback: yes. These rows were downgraded and require a fresh build." : "Legacy V1 fallback: no.",
    "",
    reviewRows.length ? reviewRows.slice(0, 12).map((row) => `- [${row.priority || "P2"}][${row.status}/${row.outcomeStatus || "unknown"}/${row.freshnessStatus || "unknown"}] ${row.page} | clicks ${display(row.previousClicks)} -> ${display(row.recentClicks)} | reason=${row.reason || ""}`).join("\n") : "No traffic-change or freshness review is indicated by the available evidence.",
    "",
    "Integrity: A directional GSC comparison is not a causal diagnosis. Page age alone does not prove staleness; low sample and unreviewed confounders remain needs_data or statistically_uncertain."
  ].join("\n");
}

function normalizeDecayFreshnessForReport(snapshot = {}) {
  const rows = (Array.isArray(snapshot.rows) ? snapshot.rows : []).map((row) => {
    if (row.outcomeStatus || row.freshnessStatus) return row;
    const legacyStatus = String(row.status || "unknown");
    return {
      ...row,
      legacyStatus,
      legacyV1Fallback: true,
      status: legacyStatus === "decay" ? "manual_review" : "needs_data",
      outcomeStatus: legacyStatus === "decay" ? "statistically_uncertain" : "awaiting_followup",
      freshnessStatus: "needs_data",
      priority: legacyStatus === "decay" ? "P2" : "P3",
      reason: `${row.reason || "Legacy V1 decay/freshness row."} Rebuild from dated, comparable evidence before using this result.`
    };
  });
  const legacyV1Fallback = rows.some((row) => row.legacyV1Fallback);
  if (!legacyV1Fallback) return snapshot;
  const count = (predicate) => rows.filter(predicate).length;
  return {
    ...snapshot,
    legacyV1Fallback,
    rows,
    rowCount: rows.length,
    taskCount: snapshot.taskCount == null ? null : snapshot.taskCount,
    summary: {
      observedChanges: 0,
      statisticallyUncertain: count((row) => row.outcomeStatus === "statistically_uncertain"),
      freshnessManualReview: 0,
      needsData: count((row) => row.status === "needs_data")
    }
  };
}

function frameworkTemplateSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No framework fix templates are available.",
      "",
      "Save a site profile with framework, generate tasks, then build framework templates."
    ].join("\n");
  }
  const templates = Array.isArray(snapshot.templates) ? snapshot.templates : [];
  return [
    `Templates: ${snapshot.templateCount || templates.length}`,
    `Framework: ${snapshot.framework || "generic"}`,
    "",
    templates.length ? templates.slice(0, 10).map((item) => `- ${item.title || item.taskId} | ${item.frameworkLabel || item.framework} | files=${(item.files || []).join(", ") || "—"} | category=${item.category || "seo_task"}`).join("\n") : "No task templates were generated.",
    "",
    "Integrity: Framework templates are implementation guidance only. They do not modify the live site and do not prove the task is fixed."
  ].join("\n");
}

function verificationSection(verification) {
  if (!verification || !verification.ok) return "No verification center snapshot is available.";
  const summary = verification.summary || {};
  const rows = Array.isArray(verification.taskRows) ? verification.taskRows.slice(0, 12) : [];
  const actions = Array.isArray(verification.actionItems) ? verification.actionItems.slice(0, 12) : [];
  return [
    `Tasks: ${summary.tasks || 0}`,
    `Verified: ${summary.verified || 0}`,
    `Ready to verify: ${summary.readyToVerify || 0}`,
    `Done missing proof: ${summary.doneMissingProof || 0}`,
    `Invalid verified: ${summary.invalidVerified || 0}`,
    `Needs recheck: ${summary.needsRecheck || 0}`,
    `Evidence rows: ${summary.evidenceRows || 0}`,
    "",
    "### Closure Rows",
    rows.length ? rows.map((row) => `- [${row.priority || "P2"}][${row.closureState || "unknown"}] ${row.title || "SEO task"} | proof=${row.proofStatus || "missing"}${row.proofKind ? `/${row.proofKind}` : ""} | ${row.url || row.keyword || ""} | next=${row.nextStep || ""}`).join("\n") : "No task verification rows are available.",
    "",
    "### Action Items",
    actions.length ? actions.map((item) => `- [${item.priority || "P2"}][${item.category || "verification"}] ${item.title || "Action"} | ${item.url || item.sourceId || ""} | ${item.nextStep || ""}`).join("\n") : "No verification action items are currently open.",
    "",
    "### Integrity",
    (verification.integrity || []).map((item) => `- ${item}`).join("\n")
  ].join("\n");
}

function prdCoverageSection(coverage) {
  if (!coverage || !coverage.summary) return "No PRD coverage snapshot is available.";
  const summary = coverage.summary || {};
  const evidence = coverage.verifierEvidence || {};
  const actions = Array.isArray(coverage.actionItems) ? coverage.actionItems.slice(0, 20) : [];
  const capabilities = Array.isArray(coverage.capabilities || coverage.closed) ? (coverage.capabilities || coverage.closed).slice(0, 20) : [];
  const limits = Array.isArray(coverage.externalLimits) ? coverage.externalLimits : [];
  return [
    `Declared capabilities: ${display(summary.declaredCapabilities)}`,
    `Currently verified capabilities: ${display(summary.verifiedCapabilities)}`,
    `Live-claim audit: ${summary.liveClaimAuditStatus || "not_evaluated"}; findings=${display(summary.liveClaims)}`,
    `Action items: ${actions.length}`,
    `External limits: ${summary.externalLimits || 0}`,
    `Latest passed verifier files: ${evidence.latestPassedFiles || 0}`,
    `Latest failed verifier files: ${evidence.latestFailedFiles || 0}`,
    `Not-run verifier files: ${evidence.notRunFiles || 0}`,
    `Indeterminate verifier files: ${evidence.indeterminateFiles || 0}`,
    `Stale verifier files: ${evidence.staleRunFiles || 0}`,
    "",
    "### PRD Action Items",
    actions.length ? actions.map((item) => `- [${item.priority || "P2"}][${item.type || "coverage"}] ${item.capability || "Capability"} | ${item.title || ""} | next=${item.nextStep || ""}`).join("\n") : "No PRD coverage action items are currently open.",
    "",
    "### Capability Evidence",
    capabilities.length ? capabilities.map((item) => `- [${item.evidenceStatus || "unknown"}] ${item.name} | verifiers=${(item.verifiers || []).join(", ")}`).join("\n") : "No PRD capability evidence rows are available.",
    "",
    "### External Boundaries",
    limits.length ? limits.map((item) => `- ${item.name}: ${item.status} | required=${item.requirement}`).join("\n") : "No external boundaries are declared.",
    "",
    "Integrity: PRD coverage action items are implementation or evidence next steps. They are not traffic, ranking, indexing, revenue, backlink, AI visibility, or conversion proof."
  ].join("\n");
}

function contentQualitySection(quality) {
  if (!quality || !quality.ok) return "No content quality snapshot is available.";
  const summary = quality.summary || {};
  const rows = Array.isArray(quality.rows) ? quality.rows.slice(0, 12) : [];
  return [
    `Pages: ${summary.pages || 0}`,
    `Needs data: ${summary.needsData || 0}`,
    `Manual review: ${summary.manualReview || 0}`,
    `Pass: ${summary.pass || 0}`,
    `Compatibility triage average: ${display(summary.averageScore)} (${summary.scoreMeaning || "legacy_unknown"})`,
    `Generated tasks: ${summary.tasks || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.reviewPriority || "P3"}][${row.reviewStatus || "needs_data"}] compatibility_score=${display(row.qualityScore)} (${row.scoreMeaning || "legacy_unknown"}) ${row.url || ""} | evidence=${(row.evidenceNeeded || []).slice(0, 3).join("; ") || "none"}`).join("\n") : "No reviewed pages are available.",
    "",
    "### Integrity",
    (quality.integrity || []).map((item) => `- ${item}`).join("\n")
  ].join("\n");
}

function taskMarkdownList(rows) {
  if (!rows.length) return "No tasks in this group.";
  return rows.map((task) => `- [${task.priority}][${task.status}] ${task.title} | proof=${task.proofStatus}/${task.proofKind} | owner=${task.owner || "unassigned"} | due=${task.dueDate || "unset"} | ${task.url || task.keyword || ""}`).join("\n");
}

function buildReportScreenReaderSummary(input = {}) {
  const tasks = Array.isArray(input.tasks) ? input.tasks : [];
  const p0Tasks = tasks.filter((task) => task.priority === "P0" && task.status !== "verified");
  const p1Tasks = tasks.filter((task) => task.priority === "P1" && task.status !== "verified");
  const missingProof = tasks.filter(taskProofMissingForSummary).length;
  const verification = input.verification || {};
  const verificationSummary = verification.summary || {};
  const latestSiteAudit = input.latestSiteAudit || null;
  const latestUrlInspection = input.latestUrlInspection || null;
  const latestSitemapDiagnostics = input.latestSitemapDiagnostics || null;
  const latestMatrix = input.latestMatrix || null;
  const latestKeywordIntelligence = input.latestKeywordIntelligence || null;
  const latestBusinessImpact = input.latestBusinessImpact || null;
  const latestOutcomeValidation = input.latestOutcomeValidation || null;
  const gscReadiness = input.gscReadiness || null;
  const traffic = input.traffic || null;
  const trafficInsights = input.trafficInsights || null;
  const estimate = input.estimate || null;
  const prdCoverage = input.prdCoverage || {};
  const workflowTruth = workflowTruthSummary(input.seoWorkflowTree || null);
  const renderingTruth = auditRenderingEvidenceTruth(latestSiteAudit);
  const renderingCounts = renderingTruth.counts || {};
  const renderingCoverageLine = `JavaScript rendering: state ${renderingTruth.evidenceStatus}; requested ${renderingTruth.requested === true ? "yes" : renderingTruth.requested === false ? "no" : "unknown"}; captured ${observedCount(renderingCounts.availablePages)}/${observedCount(renderingCounts.attemptedPages)} attempted; partial ${observedCount(renderingCounts.partialPages)}; unavailable ${observedCount(renderingCounts.unavailablePages)}; not attempted ${observedCount(renderingCounts.notAttemptedPages)}.`;
  const semrushImports = Array.isArray(input.semrushImports) ? input.semrushImports : [];
  const verifiedGsc = Boolean(traffic && isVerifiedGscTrafficSnapshot(traffic));
  const gscRows = verifiedGsc && Array.isArray(traffic.rows) ? traffic.rows.length : 0;
  const gscClicks = verifiedGsc ? traffic.totals?.clicks : null;
  const gscImpressions = verifiedGsc ? traffic.totals?.impressions : null;
  const trafficEvidenceTier = verifiedGsc ? traffic.evidenceTier || "legacy_unbound" : "unavailable";
  const trafficEvidenceLabel = trafficEvidenceTier === "provider_verified"
    ? "provider-verified GSC collection"
    : trafficEvidenceTier === "imported_export"
      ? "hash-bound user-imported GSC export; provider identity and completeness are not verified"
      : "no provenance-bound GSC evidence";
  const siteAuditP0 = latestSiteAudit?.summary?.priorityCounts?.P0 || latestSiteAudit?.summary?.priorityCounts?.p0 || 0;
  const sitemapData = sitemapReportData(latestSitemapDiagnostics);
  const sitemapReview = sitemapData.clientErrors || sitemapData.serverErrors || sitemapData.noindex || sitemapData.tasks;
  const primaryRisk = p0Tasks.length || siteAuditP0
    ? "P0 records need scope and evidence review"
    : sitemapReview ? "Review sitemap exceptions against intended page lifecycle"
    : !verifiedGsc
      ? "Provenance-bound GSC Search Analytics is not ready"
      : latestMatrix ? "Keyword and task automation is available"
        : "Keyword matrix has not been generated";
  const next = p0Tasks.length || siteAuditP0
    ? {
      step: "Verify P0/P1 scope and intended indexability before fixes",
      target: "Task Queue, Site Audit, URL Inspection, Sitemap Diagnostics",
      reason: "Check live evidence, impact, intent, authorization and a repeatable test before choosing a fix."
    }
    : sitemapReview ? {step: "Review sitemap exceptions", target: "Sitemap Diagnostics", reason: "Check intended exclusions and repeat observations. A status code alone is not a P0."}
    : !verifiedGsc
      ? {
        step: "Connect or import provenance-bound GSC Search Analytics",
        target: "GSC Readiness and Traffic sections",
        reason: "Clicks, impressions, CTR and average position require provider-verified collection or a hash-bound user export; those tiers remain distinct."
      }
      : !latestMatrix
        ? {
          step: "Build keyword matrix and content briefs",
          target: "Keyword Matrix, Keyword Intelligence, Content Briefs",
          reason: "Verified GSC exists, but keyword-to-page automation has not produced a matrix yet."
        }
        : missingProof
          ? {
            step: "Attach traceable proof before marking tasks verified",
            target: "Verification Center and Task Queue",
            reason: "Done is not Verified; proof must reference evidence ids, imports, jobs, runs, URLs or PRs."
          }
          : {
            step: "Monitor outcome validation and business impact",
            target: "Outcome Validation, Business Impact Forecast, Change Log",
            reason: "Implementation evidence exists; next proof must show later traffic, ranking, conversion, crawl or SERP movement."
          };
  const lines = [
    `Collection state and window: host ${input.host || "all"}; coverage is mixed across imported and local modules, and no single complete window is established by this report.`,
    renderingCoverageLine,
    `Strongest permitted rendering conclusion: ${renderingTruth.strongestPermittedConclusion}`,
    `Rendering boundary: ${renderingTruth.boundary}`,
    `Strongest permitted overall conclusion: ${primaryRisk}; this does not establish whole-site health or an SEO outcome.`,
    `Top risk or evidence gap: open P0 ${p0Tasks.length}, open P1 ${p1Tasks.length}, workflow open ${workflowTruth.openCount}, tasks missing traceable proof ${missingProof}; GSC evidence is ${trafficEvidenceLabel}.`,
    `Next action: ${next.step}. Read ${next.target}. Reason: ${next.reason}`,
    "Approval state: apply not requested; publish requires separate approval.",
    `Open P0 tasks ${p0Tasks.length}; open P1 tasks ${p1Tasks.length}; tasks missing traceable proof ${missingProof}.`,
    latestSiteAudit ? `Site Audit: ${display(latestSiteAudit.pageCount)} pages, ${display(latestSiteAudit.issueCount)} issues, ${display(latestSiteAudit.taskCount)} tasks.` : "Site Audit: unavailable.",
    latestUrlInspection ? `URL Inspection CSV: ${display(latestUrlInspection.rowCount)} rows, accepted exclusions ${display(latestUrlInspection.summary?.acceptedExclusions)}.` : "URL Inspection CSV: unavailable.",
    `Sitemap diagnostics: ${sitemapData.label}.`,
    verifiedGsc
      ? `GSC Search Analytics: ${trafficEvidenceLabel}; ${display(gscRows)} query/page rows, ${display(gscClicks)} clicks and ${display(gscImpressions)} impressions.`
      : "GSC Search Analytics: unavailable; the report will not use estimates or diagnostics as clicks, impressions, CTR or position.",
    gscReadiness ? `GSC readiness: ${gscReadiness.status || "unknown"}; live proof ${gscReadiness.lastLiveProofRun?.status || "not captured"}; blocked at ${gscReadiness.lastLiveProofRun?.blockedAt || "none"}.` : "GSC readiness: no local readiness snapshot.",
    estimate ? "Third-party visit estimates are present but remain estimates, not real GSC clicks." : "Third-party estimates: unavailable.",
    latestMatrix ? `Keyword Matrix: ${display(latestMatrix.rowCount)} keywords, ${display(latestMatrix.taskCount)} tasks, ${display(latestMatrix.briefCount)} briefs.` : "Keyword Matrix: unavailable.",
    latestKeywordIntelligence ? `Keyword Intelligence: ${display(latestKeywordIntelligence.rowCount)} keywords and ${display(latestKeywordIntelligence.taskCount)} tasks from imported CSV evidence.` : `Keyword Intelligence: unavailable; Semrush-like imports present ${semrushImports.length}.`,
    trafficInsights ? `Traffic opportunities: ${display(trafficInsights.insightCount)} rows from verified GSC only.` : "Traffic opportunities: unavailable without verified GSC rows.",
    latestBusinessImpact ? `Business impact: ${display(latestBusinessImpact.rowCount)} calibrated-model opportunities; fixed position-to-CTR priors do not produce click, conversion, or value forecasts.` : "Business impact: unavailable.",
    latestOutcomeValidation
      ? `Outcome Validation V2: awaiting ${display(latestOutcomeValidation.summary?.awaitingFollowup)}, observed change ${display(latestOutcomeValidation.summary?.observedChange)}, statistically uncertain ${display(latestOutcomeValidation.summary?.statisticallyUncertain)}, likely non-causal improvement ${display(latestOutcomeValidation.summary?.likelyImprovement)}, controlled causal estimates ${display(latestOutcomeValidation.summary?.causalEstimateWithControl)}, regressed ${display(latestOutcomeValidation.summary?.regressed)}, no measurable change ${display(latestOutcomeValidation.summary?.noMeasurableChange)}.`
      : "Outcome Validation V2: unavailable; no outcome state is inferred.",
    `Verification Center: open ${display(verificationSummary.open)}, ready to verify ${display(verificationSummary.readyToVerify)}, missing proof ${display(verificationSummary.proofMissing)}.`,
    `PRD coverage: declared ${display(prdCoverage.summary?.declaredCapabilities)}, currently verified ${display(prdCoverage.summary?.verifiedCapabilities)}, action items ${display(prdCoverage.actionItems?.length || 0)}, external limits ${display(prdCoverage.summary?.externalLimits)}.`,
    `Recommended next step: ${next.step}. Read ${next.target}. Reason: ${next.reason}`
  ];
  return {
    host: input.host || "",
    primaryRisk,
    nextStep: next.step,
    nextTarget: next.target,
    nextReason: next.reason,
    verifiedGsc,
    trafficEvidenceTier,
    trafficProviderVerified: verifiedGsc ? traffic.providerVerified === true : null,
    renderingStatus: renderingTruth.evidenceStatus,
    renderingRequested: renderingTruth.requested,
    renderingCandidatePass: renderingTruth.candidatePass === true,
    renderingCounts,
    workflowOpen: workflowTruth.openCount,
    p0Tasks: p0Tasks.length,
    p1Tasks: p1Tasks.length,
    missingProof,
    lines,
    integrity: [
      "Unknown clicks, impressions, CTR, average position, rankings, backlinks, AI mentions and revenue stay unavailable.",
      "Third-party monthly visits are estimates and are not treated as real GSC clicks.",
      "Done is not Verified; verification requires traceable evidence.",
      "A saved local Chrome/CDP capture is not Googlebot rendering, indexing, ranking, traffic, conversion, or causal evidence.",
      "This summary is a navigation aid for screen readers and does not create new SEO facts."
    ]
  };
}

function taskProofMissingForSummary(task = {}) {
  if (task.proof && task.proof.required === false) return false;
  if (task.proofStatus === "provided" || task.proofStatus === "not_required") return false;
  if (task.proofStatus === "weak_note" || task.proofStatus === "missing") return true;
  if (task.proof && task.proof.status === "provided") return false;
  return true;
}

function screenReaderSummarySection(summary) {
  return [
    "This section is optimized for screen readers. It states the current risk, data readiness and next action before the long report.",
    "",
    ...summary.lines.map((line) => `- ${line}`),
    "",
    "### Integrity",
    ...summary.integrity.map((item) => `- ${item}`)
  ].join("\n");
}

function screenReaderSummaryRows(summary) {
  return [
    ["type", "key", "value"],
    ["summary", "host", summary.host],
    ["summary", "primaryRisk", summary.primaryRisk],
    ["summary", "nextStep", summary.nextStep],
    ["summary", "nextTarget", summary.nextTarget],
    ["summary", "nextReason", summary.nextReason],
    ["summary", "verifiedGsc", summary.verifiedGsc ? "yes" : "no"],
    ["summary", "gscEvidenceTier", summary.trafficEvidenceTier || "unavailable"],
    ["summary", "gscProviderVerified", summary.trafficProviderVerified == null ? "unknown" : summary.trafficProviderVerified ? "yes" : "no"],
    ["summary", "javascriptRenderingStatus", summary.renderingStatus || "needs_data"],
    ["summary", "javascriptRenderingRequested", summary.renderingRequested === true ? "yes" : summary.renderingRequested === false ? "no" : "unknown"],
    ["summary", "javascriptRenderingCandidatePass", summary.renderingCandidatePass ? "yes" : "no"],
    ["summary", "javascriptRenderingAttemptedPages", observedCount(summary.renderingCounts?.attemptedPages)],
    ["summary", "javascriptRenderingAvailablePages", observedCount(summary.renderingCounts?.availablePages)],
    ["summary", "workflowOpenIncludingMissingEvidence", summary.workflowOpen],
    ["summary", "openP0Tasks", summary.p0Tasks],
    ["summary", "openP1Tasks", summary.p1Tasks],
    ["summary", "tasksMissingProof", summary.missingProof],
    ...summary.lines.map((line, index) => ["line", `line_${index + 1}`, line]),
    ...summary.integrity.map((line, index) => ["integrity", `integrity_${index + 1}`, line])
  ];
}

function taskProofKind(task = {}) {
  const proof = task.proof || {};
  const text = `${proof.kind || ""} ${proof.note || ""} ${proof.evidenceId || ""}`.toLowerCase();
  if (text.includes("external_boundary") || text.includes("external boundary proof") || text.includes("boundary decision")) return "external_boundary";
  if (proof.status === "provided") return taskProofTraceable(proof) ? "standard" : "weak_note";
  if (proof.required === false) return "not_required";
  return "missing";
}

function taskProofTraceable(proof = {}) {
  if (String(proof.url || "").trim()) return true;
  if (String(proof.evidenceId || "").trim()) return true;
  if (String(proof.screenshotId || "").trim()) return true;
  const note = String(proof.note || "").trim();
  if (!note) return false;
  return /\b(ev|evidence|audit|import|job|run|snapshot|shot|screenshot|traffic|gsc|position|serp|url_inspection)[:_\-#\s]+[a-z0-9][a-z0-9_.:/#-]*/i.test(note)
    || /\bpr\s*#?\s*\d+\b/i.test(note)
    || /\bpull request\s*#?\s*\d+\b/i.test(note)
    || /https?:\/\//i.test(note);
}

function normalizeTaskRow(task) {
  const proofStatus = task.proof && task.proof.status ? task.proof.status : "missing";
  const proofKind = taskProofKind(task);
  return {
    id: task.id || task.taskId || "",
    source: task.source || "",
    priority: task.priority || "P2",
    status: task.status || "todo",
    category: task.category || task.taskType || "",
    title: task.title || task.keyword || "SEO task",
    url: task.url || task.targetUrl || "",
    keyword: task.keyword || task.prompt || "",
    owner: task.owner || "",
    dueDate: task.dueDate || task.dueAt || "",
    proofStatus: proofStatus === "provided" && proofKind === "weak_note" ? "weak_note" : proofStatus,
    proofKind,
    proofNote: task.proof && task.proof.note ? task.proof.note : "",
    createdAt: task.createdAt || "",
    updatedAt: task.updatedAt || "",
    why: task.why || task.description || "",
    how: task.how || ""
  };
}

function taskRowsToCsv(rows) {
  const headers = ["id", "source", "priority", "status", "category", "title", "url", "keyword", "owner", "dueDate", "proofStatus", "proofKind", "proofNote", "createdAt", "updatedAt", "why", "how"];
  return [headers, ...rows.map((row) => headers.map((header) => row[header] || ""))]
    .map((cells) => cells.map(csvCell).join(","))
    .join("\n");
}

function trafficSection(traffic, estimate, trafficInsights) {
  const lines = [];
  if (traffic) {
    lines.push("### Provenance-Bound Search Data");
    lines.push(`Source: ${traffic.sourceLabel || traffic.source || "traffic snapshot"}`);
    lines.push(`Evidence tier: ${traffic.evidenceTier || "unverified"}; provider verified: ${traffic.providerVerified === true ? "yes" : "no"}.`);
    lines.push(`Clicks: ${display(traffic.totals && traffic.totals.clicks)}`);
    lines.push(`Impressions: ${display(traffic.totals && traffic.totals.impressions)}`);
    lines.push(`CTR: ${formatPct(traffic.totals && traffic.totals.ctr)}`);
    lines.push(`Average position: ${display(traffic.totals && (traffic.totals.avgPosition ?? traffic.totals.position))}`);
  } else {
    lines.push("### Provenance-Bound Search Data");
    lines.push("Unavailable. No provider-verified collection or hash-bound user GSC export is present for this host.");
  }
  lines.push("");
  lines.push("### Traffic Opportunities");
  if (trafficInsights && trafficInsights.insights && trafficInsights.insights.length) {
    lines.push(`Source: provenance-bound GSC rows only; evidence tier ${trafficInsights.evidenceTier || "unverified"}, provider verified ${trafficInsights.providerVerified === true ? "yes" : "no"}. Lost-click estimate: ${trafficInsights.summary && trafficInsights.summary.estimatedLostClicksStatus || "not_estimated"}; a generic CTR prior is not a forecast.`);
    lines.push(...trafficInsights.insights.slice(0, 10).map((item) => `- [${item.priority || "P2"}] ${item.title} | query=${item.query || ""} | impressions=${display(item.impressions)} | ctr=${formatPct(item.ctr)} | position=${display(item.position)} | action=${item.action || ""}`));
  } else {
    lines.push("No provenance-bound GSC traffic opportunities found. This section stays empty without eligible Search Analytics rows.");
  }
  lines.push("");
  lines.push("### Third-Party Estimate");
  if (estimate) {
    lines.push(`Source: ${estimate.sourceLabel || estimate.source || "estimate"}`);
    lines.push(`Monthly visits: ${display(estimate.metrics && estimate.metrics.monthlyVisits)}`);
    lines.push(`Bounce rate: ${formatPct(estimate.metrics && estimate.metrics.bounceRate)}`);
    lines.push("This is an estimate, not verified GSC clicks.");
  } else {
    lines.push("Unavailable.");
  }
  return lines.join("\n");
}

function normalizeGscReadiness(input, host = "") {
  if (!input || typeof input !== "object") return null;
  const serviceAccount = input.serviceAccount || {};
  const checks = Array.isArray(input.checks) ? input.checks : [];
  const nextActions = Array.isArray(input.nextActions) ? input.nextActions : [];
  const boundary = input.boundary && typeof input.boundary === "object" ? input.boundary : {};
  const sqliteContract = input.sqliteContract || {};
  const recommendedConfig = sqliteContract.recommendedConfig || input.recommendedConfig || {};
  const lastLiveProofRun = normalizeGscLiveProofRun(input.lastLiveProofRun);
  return {
    host: normalizeHost(input.host || serviceAccount.host || recommendedConfig.host || host),
    property: String(input.property || serviceAccount.property || recommendedConfig.property || ""),
    status: String(input.status || input.mode || "readiness_only"),
    mode: String(input.mode || "service_account_readiness"),
    serviceAccountStatus: String(serviceAccount.status || input.serviceAccountStatus || "unknown"),
    serviceAccountConfigured: Boolean(serviceAccount.configured),
    serviceAccountEmail: String(serviceAccount.clientEmail || input.serviceAccountEmail || ""),
    projectId: String(serviceAccount.projectId || input.projectId || ""),
    recommendedDb: String(serviceAccount.recommendedDb || recommendedConfig.db || ""),
    searchRows: firstObservedNumber(input.searchRows, input.rows, input.verifiedRows),
    requiredDimensions: Array.isArray(sqliteContract.requiredDimensions) ? sqliteContract.requiredDimensions : ["query", "page"],
    listSitesCommand: safeCommand(serviceAccount.listSitesCommand || input.listSitesCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000"),
    syncCommand: safeCommand(serviceAccount.syncCommand || input.syncCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000"),
    checks: checks.map((item) => ({
      id: String(item.id || ""),
      label: String(item.label || item.id || "check"),
      ok: Boolean(item.ok),
      evidence: redactSecretText(item.evidence || "")
    })),
    nextActions: nextActions.map((item) => redactSecretText(item)),
    lastLiveProofRun,
    boundary: Object.fromEntries(Object.entries(boundary).map(([key, value]) => [key, Boolean(value)])),
    integrity: [
      "Readiness is a diagnostic/runbook snapshot, not proof that GSC clicks are available.",
      "A valid service account key only proves the JSON can be parsed; GSC permission and Google API network access must still be verified.",
      "Report exports never include private key material, access tokens, refresh tokens, client secrets, cookies, or authorization headers.",
      "Real clicks appear only after Search Analytics rows are written to local SQLite or imported from verified GSC CSV."
    ]
  };
}

function gscReadinessSection(readiness) {
  const state = normalizeGscReadiness(readiness);
  if (!state) {
    return [
      "### Status",
      "Unavailable. No local GSC readiness snapshot is available for this host.",
      "",
      "### Boundary",
      "- This report does not infer GSC access from missing data.",
      "- It does not fabricate clicks, impressions, CTR or average position."
    ].join("\n");
  }
  const lines = [
    "### Service Account / Search Analytics Readiness",
    `Status: ${state.status}`,
    `Mode: ${state.mode}`,
    `Host: ${state.host || "—"}`,
    `Property: ${state.property || "—"}`,
    `Service account status: ${state.serviceAccountStatus}`,
    `Service account configured: ${state.serviceAccountConfigured ? "yes" : "no"}`,
    `Service account email: ${state.serviceAccountEmail || "—"}`,
    `Google Cloud project: ${state.projectId || "—"}`,
    `Recommended SQLite: ${state.recommendedDb || "—"}`,
    `Search Analytics rows: ${display(state.searchRows)}`,
    `Required dimensions: ${(state.requiredDimensions || []).join(", ") || "query, page"}`,
    "",
    "### Checks",
    ...(state.checks.length ? state.checks.map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`) : ["- No readiness checks captured."]),
    "",
    "### Commands",
    `- List visible properties: ${state.listSitesCommand}`,
    `- Sync Search Analytics: ${state.syncCommand}`,
    "",
    "### One-Click Live Proof Run",
    ...gscLiveProofMarkdownLines(state.lastLiveProofRun),
    "",
    "### Next Actions",
    ...(state.nextActions.length ? state.nextActions.map((item) => `- ${item}`) : ["- Configure a local GSC SQLite/CSV source, then refresh real clicks."]),
    "",
    "### Boundary",
    ...state.integrity.map((item) => `- ${item}`),
    ...Object.entries(state.boundary).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`)
  ];
  return lines.join("\n");
}

function gscReadinessRows(readiness) {
  const state = normalizeGscReadiness(readiness);
  const headers = ["type", "key", "label", "ok", "value", "evidence"];
  if (!state) {
    return [
      headers,
      ["status", "available", "GSC readiness snapshot available", "no", "unavailable", "No local GSC readiness snapshot is available."],
      ["boundary", "noTrafficFabricated", "No fake traffic", "yes", "true", "No readiness snapshot means clicks stay unavailable."]
    ];
  }
  const rows = [
    headers,
    ["summary", "status", "Readiness status", "", state.status, ""],
    ["summary", "mode", "Readiness mode", "", state.mode, ""],
    ["summary", "host", "Host", "", state.host, ""],
    ["summary", "property", "GSC property", "", state.property, ""],
    ["summary", "serviceAccountStatus", "Service account status", "", state.serviceAccountStatus, ""],
    ["summary", "serviceAccountConfigured", "Service account configured", "", state.serviceAccountConfigured ? "yes" : "no", ""],
    ["summary", "serviceAccountEmail", "Service account email", "", state.serviceAccountEmail, ""],
    ["summary", "projectId", "Google Cloud project", "", state.projectId, ""],
    ["summary", "recommendedDb", "Recommended SQLite", "", state.recommendedDb, ""],
    ["summary", "searchRows", "Search Analytics rows", "", state.searchRows == null ? "unavailable" : state.searchRows, ""],
    ["command", "listSites", "List visible GSC properties", "", state.listSitesCommand, ""],
    ["command", "sync", "Sync Search Analytics", "", state.syncCommand, ""],
    ...gscLiveProofRows(state.lastLiveProofRun),
    ...state.checks.map((item) => ["check", item.id, item.label, item.ok ? "yes" : "no", "", item.evidence]),
    ...state.nextActions.map((item, index) => ["nextAction", `next_${index + 1}`, "Next action", "", item, ""]),
    ...state.integrity.map((item, index) => ["boundary", `integrity_${index + 1}`, "Integrity rule", "yes", item, ""]),
    ...Object.entries(state.boundary).map(([key, value]) => ["boundary", key, key, value ? "yes" : "no", String(value), ""])
  ];
  return rows;
}

function normalizeGscLiveProofRun(run) {
  if (!run || typeof run !== "object") return null;
  const serviceAccount = run.serviceAccount && typeof run.serviceAccount === "object" ? run.serviceAccount : {};
  const boundary = run.boundary && typeof run.boundary === "object" ? run.boundary : {};
  return {
    ok: Boolean(run.ok),
    mode: String(run.mode || "gsc_service_account_live_proof_run"),
    runId: String(run.runId || ""),
    createdAt: String(run.createdAt || ""),
    host: normalizeHost(run.host || ""),
    property: String(run.property || ""),
    status: String(run.status || (run.ok ? "ready_to_sync" : "blocked")),
    blockedAt: String(run.blockedAt || ""),
    proofLevel: String(run.proofLevel || "diagnostic"),
    didSync: Boolean(run.didSync),
    rowCount: observedGscLiveProofRowCount(run),
    searchDateRange: run.searchDateRange && typeof run.searchDateRange === "object" ? {
      start: String(run.searchDateRange.start || ""),
      end: String(run.searchDateRange.end || "")
    } : null,
    serviceAccount: {
      status: String(serviceAccount.status || ""),
      configured: Boolean(serviceAccount.configured),
      clientEmail: String(serviceAccount.clientEmail || ""),
      projectId: String(serviceAccount.projectId || ""),
      keySource: String(serviceAccount.keySource || "")
    },
    steps: Array.isArray(run.steps) ? run.steps.map((step) => ({
      id: String(step.id || ""),
      label: String(step.label || step.id || "step"),
      ok: Boolean(step.ok),
      status: String(step.status || (step.ok ? "passed" : "blocked")),
      evidence: redactSecretText(step.evidence || ""),
      nextAction: redactSecretText(step.nextAction || "")
    })) : [],
    summary: redactSecretText(run.summary || ""),
    nextActions: Array.isArray(run.nextActions) ? run.nextActions.map((item) => redactSecretText(item)) : [],
    boundary: Object.fromEntries(Object.entries(boundary).map(([key, value]) => [key, Boolean(value)])),
    integrity: Array.isArray(run.integrity) ? run.integrity.map((item) => redactSecretText(item)) : [
      "This live proof run is diagnostic until verified Search Analytics rows exist.",
      "It never exports private key material, key path, access tokens, refresh tokens, cookies, client secrets, or authorization headers."
    ]
  };
}

function gscLiveProofMarkdownLines(run) {
  if (!run) {
    return [
      "No one-click GSC live proof run has been captured yet.",
      "- Meaning: service-account JSON parsing, list-sites, Search Analytics dry-run, and SQLite sync have not been proven by this report.",
      "- Next: run the Workbench GSC live proof flow after Google API network access and GSC permissions are ready."
    ];
  }
  const lines = [
    `Run ID: ${run.runId || "—"}`,
    `Status: ${run.status}`,
    `Blocked at: ${run.blockedAt || "none"}`,
    `Proof level: ${run.proofLevel}`,
    `Did sync SQLite: ${run.didSync ? "yes" : "no"}`,
    `Rows from proof run: ${display(run.rowCount)}`,
    `Service account: ${run.serviceAccount.clientEmail || "—"} (${run.serviceAccount.status || "unknown"})`,
    `Summary: ${run.summary || "—"}`,
    "",
    "#### Live Proof Steps",
    ...(run.steps.length ? run.steps.map((step) => `- ${step.ok ? "[x]" : "[ ]"} ${step.label}: ${step.status}; evidence=${step.evidence || "—"}; next=${step.nextAction || "—"}`) : ["- No live proof steps were captured."]),
    "",
    "#### Live Proof Next Actions",
    ...(run.nextActions.length ? run.nextActions.map((item) => `- ${item}`) : ["- No next actions captured."]),
    "",
    "#### Live Proof Boundary",
    ...run.integrity.map((item) => `- ${item}`),
    ...Object.entries(run.boundary).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`)
  ];
  return lines;
}

function gscLiveProofRows(run) {
  if (!run) {
    return [
      ["liveProof", "available", "One-click GSC live proof run captured", "no", "unavailable", "No live proof run has been captured."],
      ["liveProof", "boundary", "No fake GSC clicks", "yes", "true", "Missing live proof does not create clicks, impressions, CTR, or position."]
    ];
  }
  return [
    ["liveProof", "runId", "Run ID", run.ok ? "yes" : "no", run.runId, ""],
    ["liveProof", "status", "Live proof status", run.ok ? "yes" : "no", run.status, run.summary],
    ["liveProof", "blockedAt", "Blocked at", run.blockedAt ? "no" : "yes", run.blockedAt || "none", ""],
    ["liveProof", "proofLevel", "Proof level", run.ok ? "yes" : "no", run.proofLevel, ""],
    ["liveProof", "didSync", "Did sync SQLite", run.didSync ? "yes" : "no", run.didSync ? "true" : "false", "Dry-run evidence is not SQLite sync evidence."],
    ["liveProof", "rowCount", "Rows returned/written", run.rowCount == null ? "" : run.rowCount > 0 ? "yes" : "no", run.rowCount == null ? "unavailable" : run.rowCount, "Real clicks are available only after verified Search Analytics rows exist."],
    ["liveProof", "serviceAccountEmail", "Service account email", "", run.serviceAccount.clientEmail || "", ""],
    ["liveProof", "serviceAccountStatus", "Service account status", "", run.serviceAccount.status || "", ""],
    ...run.steps.map((step) => ["liveProofStep", step.id, step.label, step.ok ? "yes" : "no", step.status, [step.evidence, step.nextAction].filter(Boolean).join(" | ")]),
    ...run.nextActions.map((item, index) => ["liveProofNextAction", `live_next_${index + 1}`, "Live proof next action", "", item, ""]),
    ...run.integrity.map((item, index) => ["liveProofBoundary", `live_integrity_${index + 1}`, "Live proof integrity rule", "yes", item, ""]),
    ...Object.entries(run.boundary).map(([key, value]) => ["liveProofBoundary", key, key, value ? "yes" : "no", String(value), ""])
  ];
}

function redactSecretText(value) {
  return String(value || "")
    .replace(/-----BEGIN[\s\S]*?KEY-----/gi, "[redacted private key]")
    .replace(/ya29\.[A-Za-z0-9._-]+/g, "[redacted access token]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/"private_key"\s*:\s*"[^"]+"/gi, '"private_key":"[redacted]"')
    .replace(new RegExp('"private_' + 'key_id"\\s*:\\s*"[^"]+"', "gi"), '"private_' + 'key_id":"[redacted]"')
    .replace(/"client_secret"\s*:\s*"[^"]+"/gi, '"client_secret":"[redacted]"')
    .replace(/authorization:\s*[^\s,;]+/gi, "authorization:[redacted]");
}

function safeCommand(value) {
  return redactSecretText(value).replace(/--key\s+("[^"]+"|'[^']+'|\S+)/g, "--key /secure/path/service-account.json");
}

function conversionSection(snapshots) {
  const rows = (Array.isArray(snapshots) ? snapshots : []).flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({ ...row, snapshotId: snapshot.id, sourceLabel: snapshot.sourceLabel })) : []);
  if (!rows.length) {
    return [
      "Unavailable. No GA4/product analytics/conversion CSV snapshot is present for this host.",
      "",
      "Integrity: conversion metrics stay unavailable without imported first-party data; this report does not estimate or fabricate sessions, conversions, or revenue."
    ].join("\n");
  }
  const sessions = sumKnownReportMetric(rows, "sessions");
  const conversions = sumKnownReportMetric(rows, "conversions");
  const revenue = sumKnownReportMetric(rows, "revenue");
  const knownConversions = rows.filter((row) => knownReportMetric(row.conversions)).length;
  const unknownConversions = rows.length - knownConversions;
  const conversionRate = sessions !== null && sessions > 0 && conversions !== null && unknownConversions === 0 ? conversions / sessions : null;
  const highTrafficNoConversion = rows.filter((row) => knownReportMetric(row.sessions) && numberValue(row.sessions) >= 100 && row.conversions === 0);
  const lowEngagement = rows.filter((row) => numberValue(row.sessions) >= 100 && row.engagementRate !== "" && row.engagementRate != null && Number(row.engagementRate) < 0.3);
  return [
    `Rows: ${rows.length}`,
    `Sessions: ${display(sessions)}`,
    `Conversions: ${display(conversions)}`,
    `Conversion rate: ${formatPct(conversionRate)}`,
    `Conversion coverage: known=${knownConversions} / unknown=${unknownConversions}`,
    `Revenue: ${display(revenue)}`,
    `High-traffic no-conversion pages: ${highTrafficNoConversion.length}`,
    `Low-engagement pages: ${lowEngagement.length}`,
    "",
    "### Top Conversion Gaps",
    highTrafficNoConversion.concat(lowEngagement).slice(0, 12).map((row) => `- ${row.landingPage} | sessions=${display(row.sessions)} | conversions=${display(row.conversions)} | convRate=${formatPct(row.conversionRate)} | engagement=${formatPct(row.engagementRate)} | action=${row.recommendedAction || "review conversion evidence"}`).join("\n") || (unknownConversions ? "No proven conversion gap in imported rows; some conversion values are unknown." : "No conversion gaps found in imported rows."),
    "",
    "Integrity: conversion tasks require a later analytics snapshot as proof before they can be verified."
  ].join("\n");
}

function knownReportMetric(value) {
  if (value === "" || value == null) return false;
  return Number.isFinite(Number(String(value).replace(/[$,%\s,]/g, "")));
}

function sumKnownReportMetric(rows, field) {
  const known = rows.filter((row) => knownReportMetric(row[field]));
  return known.length ? known.reduce((sum, row) => sum + numberValue(row[field]), 0) : null;
}

function logAnalysisSection(snapshots) {
  const rows = (Array.isArray(snapshots) ? snapshots : []).flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({ ...row, snapshotId: snapshot.id, sourceLabel: snapshot.sourceLabel })) : []);
  if (!rows.length) {
    return [
      "Unavailable. No server/CDN log CSV snapshot is present for this host.",
      "",
      "Integrity: crawl-log claims stay unavailable without imported server/CDN logs; accepted private/static/deleted URL patterns are not treated as SEO defects."
    ].join("\n");
  }
  const googlebotRows = rows.filter((row) => row.isGooglebot);
  const googlebotErrors = googlebotRows.filter((row) => numberValue(row.status) >= 400);
  const googlebotRedirects = googlebotRows.filter((row) => numberValue(row.status) >= 300 && numberValue(row.status) < 400);
  const acceptedNoise = googlebotRows.filter((row) => row.acceptedCrawlNoise);
  const issues = googlebotRows.filter((row) => row.issueType && !["monitor", "accepted_noise"].includes(row.issueType)).slice(0, 12);
  return [
    `Rows: ${rows.length}`,
    `Googlebot hits: ${googlebotRows.length}`,
    `Googlebot errors: ${googlebotErrors.length}`,
    `Googlebot redirects: ${googlebotRedirects.length}`,
    `Accepted crawl noise: ${acceptedNoise.length}`,
    `Crawl waste ratio: ${formatPct(googlebotRows.length ? acceptedNoise.length / googlebotRows.length : 0)}`,
    "",
    "### Googlebot Issues",
    issues.length ? issues.map((row) => `- [${row.issueType}] ${row.url} | status=${display(row.status)} | action=${row.recommendedAction || "review log evidence"}`).join("\n") : "No non-accepted Googlebot crawl issues found in imported rows.",
    "",
    "Integrity: this section uses imported logs only and does not infer Googlebot activity from ordinary browser fetches."
  ].join("\n");
}

function internalLinkGraphSection(graph) {
  if (!graph || !graph.ok) {
    return [
      "No internal link graph is available.",
      "",
      "Run a Site Audit/crawl first, then build the internal link graph. Recommendations require crawled source-target link evidence."
    ].join("\n");
  }
  const summary = graph.summary || {};
  const recs = Array.isArray(graph.recommendations) ? graph.recommendations.slice(0, 12) : [];
  const weak = Array.isArray(graph.metrics) ? graph.metrics.filter((row) => row.isOrphan || row.isDeep || row.isWeak).slice(0, 12) : [];
  return [
    `Pages: ${graph.pageCount || 0}`,
    `Edges: ${graph.edgeCount || 0}`,
    `Orphan pages: ${display(summary.orphanPages)}`,
    `Deep pages: ${summary.deepPages || 0}`,
    `Weak pages: ${summary.weakPages || 0}`,
    `Recommendations: ${graph.recommendationCount || recs.length}`,
    `Tasks: ${graph.taskCount || 0}`,
    "",
    "### Recommended Links",
    recs.length ? recs.map((row) => `- [${row.priority || "P2"}][${row.category || "internal_link"}] ${row.sourceUrl} -> ${row.targetUrl} | anchor=${row.anchor || "—"} | ${row.reason || ""}`).join("\n") : "No internal link recommendations are available.",
    "",
    "### Weak Targets",
    weak.length ? weak.map((row) => `- ${row.url} | inlinks=${display(row.inlinks)} | outlinks=${display(row.outlinks)} | depth=${display(row.depth)} | state=${row.isOrphan ? "orphan" : row.isDeep ? "deep" : "weak"}`).join("\n") : "No orphan/deep/weak internal-link targets found.",
    "",
    "Integrity: internal-link tasks require a later crawl/graph snapshot proving the source-target link exists."
  ].join("\n");
}

function pageSpeedSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No PageSpeed / CrUX import is available.",
      "",
      "Integrity: popup browser-session LCP is not treated as CrUX field data. Import PSI JSON, CrUX CSV, Lighthouse export, or first-party performance data for verified CWV reporting."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 12) : [];
  return [
    `Rows: ${snapshot.rowCount || rows.length}`,
    `Good field CWV: ${summary.goodCwv || 0}`,
    `Field needs improvement: ${summary.needsImprovement || 0}`,
    `Poor field CWV: ${summary.poorCwv || 0}`,
    `Poor lab rows: ${summary.poorLab || 0}`,
    `Source-ambiguous rows: ${summary.missingSourceRows || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- [source=${row.primaryMetricSource || "unknown"}][field=${row.cwvVerdict || "unavailable"}][lab=${row.labVerdict || "unavailable"}] ${row.url} | strategy=${row.strategy || "—"} | field LCP=${display(row.fieldLcpMs)}ms INP=${display(row.fieldInpMs)}ms CLS=${display(row.fieldCls)} | lab LCP=${display(row.labLcpMs)}ms INP=${display(row.labInpMs)}ms CLS=${display(row.labCls)} | opp=${(row.opportunities || []).join(", ") || "none"}`).join("\n") : "No PageSpeed rows are available.",
    "",
    "Integrity: missing CWV metrics stay unavailable and are not converted to zero; tasks require a later PSI/CrUX snapshot as proof."
  ].join("\n");
}

function impactEffortSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Impact / Effort matrix is available.",
      "",
      "Build the matrix after importing evidence. It uses existing workbench evidence only and does not fabricate clicks, revenue, or business value."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.cards) ? snapshot.cards.slice(0, 12) : [];
  return [
    `Cards: ${snapshot.cardCount || rows.length}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    `Business proof available: ${summary.businessImpactAvailable || 0}`,
    `Priorities: ${Object.entries(summary.priorityCounts || {}).map(([key, value]) => `${key}:${value}`).join(", ") || "none"}`,
    "",
    rows.length ? rows.map((row) => `- [${row.recommendedPriority || "P2"}] ${row.title || row.keyword || row.url || "SEO opportunity"} | impact=${display(row.impactScore)} effort=${display(row.effortScore)} confidence=${display(row.confidence)} | sources=${(row.sources || []).join(", ") || "—"} | business=${row.businessImpact && row.businessImpact.status === "available" ? "available" : "unavailable"} | action=${row.recommendedAction || ""}`).join("\n") : "No cards are available.",
    "",
    "Integrity: Impact/Effort uses existing evidence only. Business impact stays unavailable without matching conversion/revenue data, and tasks require later proof before verification."
  ].join("\n");
}

function businessImpactSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Business Impact Forecast is available.",
      "",
      "Build this after importing verified GSC/Search Analytics rows and GA4/product analytics conversion rows. Revenue/value stays unavailable without imported value evidence."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 12) : [];
  return [
    `Rows: ${snapshot.rowCount || rows.length}`,
    `Estimated click gain: ${display(summary.estimatedClickGain)}`,
    `Estimated conversions: ${display(summary.estimatedConversions)}`,
    `Estimated value: ${summary.valueForecastAvailable ? display(summary.estimatedValue) : "unavailable"}`,
    `Value forecasts: ${summary.valueForecastAvailable || 0}`,
    `Missing conversion proof: ${summary.missingConversionProof || 0}`,
    `Missing value proof: ${summary.missingValueProof || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.priority || "P2"}][${row.forecastStatus || "unknown"}] ${row.query || row.page || "SEO opportunity"} | clickGain=${display(row.estimatedClickGain)} | CVR=${formatPct(row.conversionRate)} | estConv=${display(row.estimatedConversions)} | value=${row.estimatedValue === "" || row.estimatedValue == null ? "unavailable" : display(row.estimatedValue)} | match=${row.matchType || "none"} | action=${row.recommendedAction || ""}`).join("\n") : "No business-impact rows were generated. Usually this means no verified GSC opportunity rows are available yet.",
    "",
    "### Integrity",
    (snapshot.integrity || []).map((item) => `- ${item}`).join("\n")
  ].join("\n");
}

function outcomeValidationSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Outcome Validation snapshot is available.",
      "",
      "Build this after tasks have been completed and later GSC, Position Tracking, conversion, Site Audit or Page Audit evidence has been imported. Task status alone is not outcome proof."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 12) : [];
  return [
    `Rows: ${snapshot.rowCount || rows.length}`,
    `Observed change, no inference: ${summary.observedChange ?? 0}`,
    `Statistically uncertain: ${summary.statisticallyUncertain ?? 0}`,
    `Likely improvement, explicitly non-causal: ${summary.likelyImprovement ?? 0}`,
    `Causal estimate with control: ${summary.causalEstimateWithControl ?? 0}`,
    `Regressed: ${summary.regressed ?? 0}`,
    `No measurable change: ${summary.noMeasurableChange ?? 0}`,
    `Awaiting follow-up evidence: ${summary.awaitingFollowup ?? 0}`,
    `Proof attached but outcome still awaiting: ${summary.proofWithoutOutcome ?? 0}`,
    `Generated follow-up tasks: ${snapshot.taskCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.priority || "P2"}][${row.outcomeStatus || "unknown"}][direction=${row.observedDirection || "unknown"}][attribution=${row.attribution || "none"}] ${row.title || row.keyword || row.url || "SEO task"} | proof=${row.proofStatus || "missing"} | artifacts=definition:${row.experiment?.sourceBoundDefinition === true ? "bound" : "missing"},outcome:${row.experiment?.sourceBoundOutcome === true ? "bound" : "missing"},postChange:${row.experiment?.measurementAfterBaseline === true ? "yes" : "no"},receipt:${row.experiment?.computationReceiptValid === true ? "valid" : "missing"} | technical=${row.technicalPostconditionStatus || "not_applicable"} | followup=${display(row.followupEvidence)} | interval=${row.experiment && row.experiment.interval && row.experiment.interval.valid ? `${row.experiment.interval.lower}..${row.experiment.interval.upper}` : "unavailable"} | needs=${(row.needsData || []).join(", ") || "none"} | next=${row.nextStep || ""}`).join("\n") : "No task outcome rows were generated. Usually this means there are no host-matched tasks yet.",
    "",
    "### Integrity",
    (snapshot.integrity || []).map((item) => `- ${item}`).join("\n")
  ].join("\n");
}

function entityBrandSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Entity / Brand SEO snapshot is available.",
      "",
      "Build the snapshot after saving a site profile, importing AI Visibility rows, or crawling pages. It does not invent social profiles, AI mentions, or citations."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 14) : [];
  return [
    `Brand: ${snapshot.brand || "—"}`,
    `Checks: ${snapshot.rowCount || rows.length}`,
    `Pass: ${summary.pass || 0}`,
    `Weak: ${summary.weak || 0}`,
    `Missing: ${summary.missing || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    `Schema types: ${(summary.schemaTypes || []).join(", ") || "—"}`,
    `sameAs/profile evidence: ${summary.socialProfiles || 0}`,
    `AI Visibility rows: ${summary.aiRows || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.priority || "P3"}][${row.status || "unavailable"}] ${row.title || row.checkId} | evidence=${row.evidence || "—"} | action=${row.recommendation || ""}`).join("\n") : "No entity/brand checks are available.",
    "",
    "Integrity: social profile and sameAs claims stay unavailable unless they appear in profile/page/imported evidence. AI mention/citation metrics require imported AI Visibility rows."
  ].join("\n");
}

function localSeoSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No Local SEO snapshot is available.",
      "",
      "Build this after configuring real cities/service areas, NAP, LocalBusiness schema evidence, city pages, local keywords or imported local SERP evidence. It does not query Google Maps or invent GBP/review/map-pack data."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 14) : [];
  return [
    `Locations: ${summary.locations || 0}`,
    `Service areas: ${(snapshot.serviceAreas || []).length}`,
    `City pages: ${summary.cityPages || 0}`,
    `Local keywords: ${summary.localKeywords || 0}`,
    `Pass: ${summary.pass || 0}`,
    `Weak: ${summary.weak || 0}`,
    `Missing: ${summary.missing || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.priority || "P3"}][${row.status || "unavailable"}] ${row.title || row.checkId} | evidence=${row.evidence || "—"} | action=${row.recommendation || ""}`).join("\n") : "No Local SEO checks are available.",
    "",
    "Integrity: GBP, reviews, map-pack rankings and local rank data stay unavailable unless configured or imported as evidence. The module does not query Google Maps or review platforms."
  ].join("\n");
}

function internationalSeoSection(snapshot) {
  if (!snapshot || !snapshot.ok) {
    return [
      "No International SEO snapshot is available.",
      "",
      "Build this after configuring real locales and collecting crawl/page/sitemap evidence. It does not query Google indexing, geo SERPs, browser-location redirects or translation APIs."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows.slice(0, 18) : [];
  return [
    `Locales: ${summary.locales || 0}`,
    `Localized pages: ${summary.localizedPages || 0}`,
    `Pages with hreflang: ${summary.pagesWithHreflang || 0}`,
    `Return issues: ${summary.returnIssues || 0}`,
    `x-default: ${summary.xDefault || 0}`,
    `Localized sitemap rows: ${summary.localizedSitemapRows || 0}`,
    `Mixed language risks: ${summary.mixedLanguage || 0}`,
    `Duplicate risks: ${summary.duplicateRisks || 0}`,
    `Tasks: ${snapshot.taskCount || 0}`,
    "",
    rows.length ? rows.map((row) => `- [${row.priority || "P3"}][${row.status || "unavailable"}] ${row.title || row.checkId} | evidence=${row.evidence || "—"} | action=${row.recommendation || ""}`).join("\n") : "No International SEO checks are available.",
    "",
    "Integrity: locale/canonical/hreflang/sitemap checks use local profile, crawl, page audit and sitemap evidence only. Google-selected locale, indexing and geo-SERP behavior remain unavailable unless separately imported as evidence."
  ].join("\n");
}

function backlinkAuthoritySection(backlink) {
  if (!backlink || !backlink.importedRows) return "No Backlink Analytics or Backlink Audit import is available.";
  const risks = backlink.risks || [];
  const opportunities = backlink.opportunities || [];
  const anchors = backlink.anchors || [];
  return [
    backlink.summaryText || "",
    "",
    `Imported rows: ${backlink.importedRows}`,
    `Referring domains: ${display(backlink.referringDomains)}`,
    `Authority metric groups: ${formatAuthorityMetricGroups(backlink.authorityMetricGroups)}`,
    `Risk assessment: ${backlink.riskAssessmentStatus || "needs_data"}`,
    `Explicit vendor disavow review candidates: ${display(backlink.totals && backlink.totals.disavowReviewCandidates)} (manual review required)`,
    "",
    "### Risk Links",
    risks.length ? risks.slice(0, 10).map((row) => `- [${row.reviewStatus || "manual_review"}] raw toxic=${display(row.rawToxicScore)} vendor action=${row.vendorAction || "not provided"} heuristic band=${row.heuristicReviewBand || "needs_data"} | ${row.sourceUrl || ""} -> ${row.targetUrl || ""}`).join("\n") : backlink.riskAssessmentStatus === "unavailable" ? "Backlink Audit evidence was not imported; risk status is unknown." : "No elevated review candidate was observed in the imported audit rows; this is not proof that every link is safe.",
    "",
    "### Outreach Opportunities",
    opportunities.length ? opportunities.slice(0, 10).map((row) => `- ${authorityMetricLabel(row)} anchor=${row.anchor || "—"} | ${row.sourceUrl || ""} -> ${row.targetUrl || ""}`).join("\n") : "No configured-competitor candidate rows were imported. Non-owned targets are not automatically competitors.",
    "",
    "### Anchor Patterns",
    anchors.length ? anchors.map((item) => `- ${item.value}: ${item.count}`).join("\n") : "No anchor text patterns available."
  ].join("\n");
}

function backlinkIntelligenceSection(snapshot) {
  if (!snapshot || !snapshot.ok || !snapshot.rowCount) {
    return [
      "No Backlink Intelligence snapshot is available.",
      "",
      "Import Backlink Analytics / Backlink Audit CSV, then build Backlink Intelligence. The report will not invent referring domains, toxic links, outreach targets, or acquired links."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const domains = Array.isArray(snapshot.domains) ? snapshot.domains.slice(0, 10) : [];
  const risks = Array.isArray(snapshot.risks) ? snapshot.risks.slice(0, 10) : [];
  const opportunities = Array.isArray(snapshot.opportunities) ? snapshot.opportunities.slice(0, 10) : [];
  const anchors = Array.isArray(snapshot.anchors) ? snapshot.anchors.slice(0, 10) : [];
  return [
    `Imported rows: ${snapshot.rowCount}`,
    `Referring domains: ${display(summary.referringDomains)}`,
    `Risk links: ${display(summary.riskLinks)}`,
    `Explicit vendor disavow review candidates: ${display(summary.disavowCandidates)} (manual review required)`,
    `Declared-competitor candidates: ${display(summary.outreachOpportunities)}`,
    `Risk assessment: ${summary.riskAssessmentStatus || "needs_data"}`,
    `Lost links: ${display(summary.lostLinks)}`,
    `Money anchor risks: ${display(summary.moneyAnchorRisks)}`,
    `Tasks: ${display(snapshot.taskCount)}`,
    "",
    "### Domain Review Queue",
    domains.length ? domains.map((row) => `- ${row.domain}: backlinks=${display(row.backlinks)}, metrics=${formatAuthorityMetricGroups(row.authorityMetricGroups)}, review=${display(row.riskLinks)}, vendor-disavow=${display(row.disavowCandidates)}, declared-candidate=${display(row.competitorLinks)}, status=${row.reviewStatus || "monitor"}`).join("\n") : "No domain rows are available.",
    "",
    "### Risk / Disavow Review",
    risks.length ? risks.map((row) => `- [manual_review] raw toxic=${display(row.rawToxicScore)} vendor action=${row.vendorAction || "not provided"} heuristic band=${row.heuristicReviewBand || "needs_data"} | ${row.sourceUrl || ""} -> ${row.targetUrl || ""}`).join("\n") : summary.riskAssessmentStatus === "unavailable" ? "Backlink Audit evidence was not imported; risk status is unknown." : "No elevated review candidate was observed in the imported audit rows.",
    "",
    "### Competitor Link Outreach",
    opportunities.length ? opportunities.map((row) => `- ${authorityMetricLabel(row)} anchor=${row.anchor || "—"} target=${row.targetHost || row.targetUrl || "—"} | ${row.sourceUrl || ""}`).join("\n") : "No declared-competitor candidate rows were imported; non-owned targets remain unconfirmed.",
    "",
    "### Anchor Text Patterns",
    anchors.length ? anchors.map((row) => `- ${row.anchor}: count=${display(row.count)}, hosts=${display(row.sourceHostCount)}, risk=${row.risk || "normal"}`).join("\n") : "No anchor text patterns are available.",
    "",
    "Integrity: Backlink Intelligence is imported-tool evidence only. Provider metrics are not cross-averaged; non-owned targets are not automatically competitors; local score bands remain P2 propose-only manual review. Disavow/remove decisions require manual proof and later re-import before verified."
  ].join("\n");
}

function formatAuthorityMetricGroups(groups = []) {
  return Array.isArray(groups) && groups.length
    ? groups.map((group) => `${group.provider || "unknown"}/${group.metricName || "unknown"}=${display(group.average)} (${display(group.observedRows)} row(s))`).join("; ")
    : "needs_data";
}

function authorityMetricLabel(row = {}) {
  const metric = row.authorityMetric || {};
  return `${metric.provider || row.metricProvider || "unknown"}/${metric.metricName || row.metricName || "authority_unspecified"}=${display(metric.value ?? row.authority)}`;
}

function aiVisibilityIntelligenceSection(snapshot) {
  if (!snapshot || !snapshot.ok || !snapshot.rowCount) {
    return [
      "No AI Visibility Intelligence snapshot is available.",
      "",
      "Import AI Visibility prompt CSV, then build AI Visibility Intelligence. The report will not invent prompts, mentions, citation URLs, competitor answers, brand positions, or AI Overview presence."
    ].join("\n");
  }
  const summary = snapshot.summary || {};
  const prompts = Array.isArray(snapshot.prompts) ? snapshot.prompts.slice(0, 12) : [];
  const competitors = Array.isArray(snapshot.competitors) ? snapshot.competitors.slice(0, 10) : [];
  const citations = Array.isArray(snapshot.citations) ? snapshot.citations.slice(0, 10) : [];
  const platforms = Array.isArray(snapshot.platforms) ? snapshot.platforms.slice(0, 10) : [];
  return [
    `Prompts: ${display(summary.prompts)}`,
    `Observed mention states: ${display(summary.observedMentions)}`,
    `Unknown mention states: ${display(summary.unknownMentions)}`,
    `Mentions: ${display(summary.mentions)}`,
    `Mention rate: ${formatPct(summary.mentionRate)}`,
    `Needs data: ${display(summary.needsData)}`,
    `Mention gaps: ${display(summary.mentionGaps)}`,
    `Citation gaps: ${display(summary.citationGaps)}`,
    `Citation URLs: ${display(summary.citationUrls)}`,
    `Owned citations: ${display(summary.ownedCitations)}`,
    `Competitors: ${display(summary.competitors)}`,
    `AI Overview rows: ${display(summary.aiOverviewRows)}`,
    `Tasks: ${display(snapshot.taskCount)}`,
    "",
    "### Prompt Gap Queue",
    prompts.length ? prompts.map((row) => `- [${row.gapType || "needs_data"}] ${row.prompt} | platform=${row.platform || "manual"} | model=${row.model || "—"}/${row.modelVersion || "—"} | sample=${row.sampleId || "—"} | brand=${triStateLabel(row.mentionedBrand)} | status=${row.observationStatus || "needs_data"} | competitors=${(row.competitorsMentioned || []).join(", ") || "—"} | action=${row.recommendedAction || ""}`).join("\n") : "No prompt rows are available.",
    "",
    "### Competitor Mentions",
    competitors.length ? competitors.map((row) => `- ${row.competitor}: prompts=${display(row.promptCount)}, brandMissing=${display(row.brandMissingCount)}, platforms=${(row.platforms || []).join(", ") || "—"}`).join("\n") : "No competitor mention rows were imported.",
    "",
    "### Citations",
    citations.length ? citations.map((row) => `- ${row.owned ? "owned" : "other"} ${row.host || "—"} | ${row.url || ""} | prompt=${row.prompt || ""}`).join("\n") : "No citation URLs were imported.",
    "",
    "### Platforms",
    platforms.length ? platforms.map((row) => `- ${row.platform}: prompts=${display(row.prompts)}, mentions=${display(row.mentions)}, mentionRate=${formatPct(row.mentionRate)}, mentionGaps=${display(row.mentionGaps)}, citationGaps=${display(row.citationGaps)}`).join("\n") : "No platform summary is available.",
    "",
    "Integrity: AI Visibility Intelligence is imported prompt-observation evidence only. Unknown rows are excluded from rates and cannot create content/schema tasks. Complete gaps remain propose-only experiment hypotheses; later observations do not prove ranking, universal coverage or causality."
  ].join("\n");
}

function competitorStrategySection(strategy) {
  if (!strategy || !strategy.gapRows) return "No Keyword Gap / competitor import is available.";
  const missing = strategy.missingLandingPages || [];
  const weak = strategy.weakLandingPages || [];
  const patterns = strategy.longTailPatterns || [];
  const pages = strategy.competitorPages || [];
  return [
    `Imported gap rows: ${strategy.gapRows}`,
    `Competitors: ${strategy.summary.competitors}`,
    `Missing: ${strategy.summary.missing}`,
    `Weak: ${strategy.summary.weak}`,
    `Untapped: ${strategy.summary.untapped}`,
    `Competitor pages: ${strategy.summary.competitorPages}`,
    "",
    "### Repeated Long-Tail Patterns",
    patterns.length ? patterns.slice(0, 10).map((row) => `- ${row.pattern}: count=${row.count}, volume=${display(row.totalVolume)}, pageType=${row.suggestedPageType}`).join("\n") : "No repeated long-tail patterns are available.",
    "",
    "### Missing Landing Pages",
    missing.length ? missing.slice(0, 10).map((row) => `- ${row.keyword} | volume=${display(row.volume)} | intent=${row.intent || "unknown"} | competitor=${row.competitor || "—"} #${display(row.competitorPosition)} ${row.competitorUrl || ""}`).join("\n") : "No missing landing page rows were imported.",
    "",
    "### Weak Landing Pages",
    weak.length ? weak.slice(0, 10).map((row) => `- ${row.keyword} | my=${display(row.myPosition)} ${row.myUrl || ""} | competitor=${row.competitor || "—"} #${display(row.competitorPosition)} ${row.competitorUrl || ""}`).join("\n") : "No weak landing page rows were imported.",
    "",
    "### Competitor Landing Pages",
    pages.length ? pages.slice(0, 10).map((row) => `- ${row.competitor}: ${row.url} | keywords=${row.keywordCount} | bestRank=${display(row.bestRank)} | volume=${display(row.totalVolume)}`).join("\n") : "No competitor landing pages were imported."
  ].join("\n");
}

function aiVisibilitySection(observations, importedAi) {
  const rows = Array.isArray(observations) ? observations.slice(-10).reverse() : [];
  const importedRows = importedAi && Array.isArray(importedAi.promptGaps) ? importedAi.promptGaps : [];
  if (!rows.length && !(importedAi && importedAi.importedRows)) return "No AI Visibility observations are available.";
  const observed = rows.filter((row) => row.observationStatus === "complete" && (row.mentionedBrand === true || row.mentionedBrand === false));
  const mentions = observed.filter((row) => row.mentionedBrand === true).length;
  const lines = [
    importedAi && importedAi.importedRows ? `Imported AI Visibility CSV prompts: ${importedAi.importedRows}` : "Imported AI Visibility CSV prompts: unavailable",
    importedAi && importedAi.importedRows ? `CSV mention rate: ${formatPct(importedAi.mentionRate)}` : "CSV mention rate: —",
    importedAi && importedAi.importedRows ? `Prompt gaps: ${display(importedAi.promptGapTotal)}` : "Prompt gaps: —",
    importedAi && importedAi.importedRows ? `Unknown mention states: ${display(importedAi.unknownMentionRows)}` : "Unknown mention states: —",
    importedAi && importedAi.summaryText ? importedAi.summaryText : "",
    "",
    "### Prompt Gaps From CSV",
    importedRows.length ? importedRows.slice(0, 10).map((row) => `- [${row.gapType}] ${row.prompt} | platform=${row.platform || "manual"} | competitors=${(row.competitorsMentioned || []).join(", ") || "—"}`).join("\n") : "No imported prompt gaps available.",
    "",
    "### Manual / GEO Observations",
    `Recent observations: ${rows.length}`,
    `Mention rate in recent observations: ${observed.length ? `${Math.round((mentions / observed.length) * 100)}%` : "—"}`,
    "",
    rows.map((row) => `- ${row.platform || "manual"}: ${row.prompt} | mentioned=${triStateLabel(row.mentionedBrand)} | status=${row.observationStatus || "needs_data"} | citations=${(row.citationUrls || []).length}`).join("\n"),
    "",
    "Integrity: rates exclude unknown mention states. A gap is action-ready only with explicit true/false plus model/version/date/locale/sample/full-answer evidence, and remains a non-causal experiment hypothesis."
  ];
  return lines.join("\n");
}

function evidenceSection({ pageAudits, latestSiteAudit, latestMatrix, traffic, estimate, authorityVisibility }) {
  return [
    `- Latest page audit evidence: ${pageAudits[pageAudits.length - 1]?.evidenceId || pageAudits[pageAudits.length - 1]?.id || "none"}`,
    `- Latest Site Audit snapshot: ${latestSiteAudit?.id || "none"}`,
    `- Latest Keyword Matrix snapshot: ${latestMatrix?.id || "none"}`,
    `- Latest traffic snapshot: ${traffic?.id || "none"}`,
    `- Latest estimate snapshot: ${estimate?.id || "none"}`,
    `- Backlink/AI import rows: ${authorityVisibility ? `${authorityVisibility.backlink.importedRows} backlink / ${authorityVisibility.ai.importedRows} AI` : "none"}`
  ].join("\n");
}

function taskStatusSummary(tasks) {
  const counts = countBy(tasks, "status");
  return Object.entries(counts).map(([status, count]) => `${status}:${count}`).join(", ") || "none";
}

function priorityCountsText(counts = {}) {
  return ["P0", "P1", "P2", "P3"].map((key) => `${key}=${counts[key] || 0}`).join(", ");
}

function jobStatusSummary(jobs) {
  const counts = countBy(jobs, "status");
  return Object.entries(counts).map(([status, count]) => `${status}:${count}`).join(", ") || "none";
}

function trafficSummary(traffic) {
  const tier = traffic.evidenceTier || "legacy_unbound";
  return `${display(traffic.totals && traffic.totals.clicks)} clicks / ${display(traffic.totals && traffic.totals.impressions)} impressions / evidence=${tier} / providerVerified=${traffic.providerVerified === true ? "yes" : "no"}`;
}

function estimateSummary(estimate) {
  return `${display(estimate.metrics && estimate.metrics.monthlyVisits)} monthly visits (${estimate.sourceLabel || estimate.source || "estimate"})`;
}

function filterByHost(rows, host, valueFn) {
  if (!host) return rows;
  return rows.filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host || String(value || "").includes(host);
  });
}

function filterTasks(tasks, host) {
  if (!host) return tasks.slice().sort(sortTasks);
  return tasks.filter((task) => task.host === host || normalizeHost(task.site) === host || hostFromUrl(task.url) === host).sort(sortTasks);
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function sortTasks(a, b) {
  return (b.priorityScore || 0) - (a.priorityScore || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function display(value) {
  if (value === "" || value == null) return "—";
  return String(value);
}

function firstObservedNumber(...values) {
  for (const value of values) {
    if (value == null || typeof value === "boolean" || (typeof value === "string" && value.trim() === "")) continue;
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function observedGscLiveProofRowCount(run) {
  if (!run || typeof run !== "object") return null;
  const status = String(run.status || "").toLowerCase();
  const searchAnalyticsStepPassed = Array.isArray(run.steps) && run.steps.some((step) =>
    step && step.id === "dry_run_search_analytics" && step.ok === true
  );
  const observed = run.rowCountObserved === true
    || run.didSync === true
    || run.ok === true
    || ["ready_to_sync", "synced"].includes(status)
    || searchAnalyticsStepPassed;
  return observed ? firstObservedNumber(run.rowCount) : null;
}

function nullableSummaryMetric(value) {
  return value === "" || value == null ? null : value;
}

function summaryMetric(value) {
  const metric = nullableSummaryMetric(value);
  return metric == null ? "unavailable" : String(metric);
}

function triStateLabel(value) {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "unknown";
}

function numberValue(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[$,%\s,]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function xmlEscape(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlEscape(value) {
  return xmlEscape(value).replace(/'/g, "&#39;");
}

function formatPct(value) {
  if (value === "" || value == null) return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return `${(number * 100).toFixed(2)}%`;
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

export {
  buildContentBriefReport,
  buildTaskReport,
  buildWorkbenchReportExports,
  buildWorkbenchReport
};

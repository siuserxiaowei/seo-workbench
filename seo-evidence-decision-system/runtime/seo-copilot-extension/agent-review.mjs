import { isVerifiedGscSnapshot } from "./traffic-insights.mjs";
import { buildAiExperimentHypothesis, normalizeAiObservationEvidence } from "./ai-observation-contract.mjs";

function buildAgentReview(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const evidence = collectEvidence(db, host);
  const agents = [
    technicalAgent(evidence),
    gscAgent(evidence),
    keywordAgent(evidence),
    contentQualityAgent(evidence),
    competitorAgent(evidence),
    backlinkAgent(evidence),
    aiVisibilityAgent(evidence),
    uxConversionAgent(evidence),
    reviewerAgent(evidence)
  ];
  const recommendations = synthesizeRecommendations(agents, evidence);
  return {
    ok: true,
    id: input.id || `agent_review_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    agentCount: agents.length,
    recommendationCount: recommendations.length,
    agents,
    recommendations,
    summary: summarizeAgents(agents, recommendations),
    integrity: [
      "Agent Review is an evidence synthesis layer, not a source of raw facts.",
      "Every agent card labels its evidence source and uses inference only when raw evidence is incomplete.",
      "No agent fabricates clicks, rankings, revenue, links, AI mentions, or social profiles.",
      "Reviewer recommendations require later proof through the underlying module snapshots."
    ]
  };
}

function collectEvidence(db, host) {
  const latestSiteAudit = latest(filterByHost(db.siteAudits || [], host, (item) => item.host || item.site));
  const latestMatrix = latest(filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site));
  const latestTraffic = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscSnapshot));
  const latestQuality = latest(filterByHost(db.contentQualitySnapshots || [], host, (item) => item.host || item.site));
  const latestImpact = latest(filterByHost(db.impactEffortSnapshots || [], host, (item) => item.host || item.site));
  const latestEntity = latest(filterByHost(db.entityBrandSnapshots || [], host, (item) => item.host || item.site));
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const conversionSnapshots = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const pageSpeed = latest(filterByHost(db.pageSpeedSnapshots || [], host, (item) => item.host || item.site));
  const tasks = filterTasks(db.tasks || [], host);
  const rows = semrushImports.flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importKind: item.kind, importId: item.id })) : []);
  return {
    host,
    siteIssues: latestSiteAudit && Array.isArray(latestSiteAudit.issues) ? latestSiteAudit.issues : [],
    matrixRows: latestMatrix && Array.isArray(latestMatrix.matrix) ? latestMatrix.matrix : [],
    trafficRows: latestTraffic && Array.isArray(latestTraffic.rows) ? latestTraffic.rows : [],
    qualityRows: latestQuality && Array.isArray(latestQuality.rows) ? latestQuality.rows : [],
    impactCards: latestImpact && Array.isArray(latestImpact.cards) ? latestImpact.cards : [],
    entityRows: latestEntity && Array.isArray(latestEntity.rows) ? latestEntity.rows : [],
    backlinkRows: rows.filter((row) => row.sourceType === "backlink_audit" || row.sourceType === "backlink_analytics"),
    aiRows: rows.filter((row) => row.sourceType === "ai_visibility"),
    competitorRows: rows.filter((row) => row.sourceType === "keyword_gap"),
    conversionRows: conversionSnapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []),
    pageSpeedRows: pageSpeed && Array.isArray(pageSpeed.rows) ? pageSpeed.rows : [],
    tasks
  };
}

function technicalAgent(evidence) {
  const blockers = evidence.siteIssues.filter((issue) => issue.priority === "P0");
  const p1 = evidence.siteIssues.filter((issue) => issue.priority === "P1");
  return agent({
    id: "technical_seo",
    name: "Technical SEO Agent",
    confidence: evidence.siteIssues.length ? 88 : 35,
    risk: blockers.length ? "high" : p1.length ? "medium" : "low",
    evidenceCount: evidence.siteIssues.length,
    evidenceSources: ["site_audit", "page_audit"],
    finding: blockers.length ? `${blockers.length} P0 technical blocker(s) need fixing before growth work.` : p1.length ? `${p1.length} P1 technical issue(s) may affect crawl/index/understanding.` : "No P0/P1 technical issue is visible in available evidence.",
    recommendation: blockers.length ? "Fix directly observed P0 crawl, rendering, robots, noindex, CDN, security, or broad production blockers first and rerun the crawl/page audit. Metadata, heading, word-count, or schema absence needs page-type context and cannot be P0 alone." : "Keep technical checks in weekly snapshot and focus on evidence-backed content/authority opportunities.",
    boundary: "Only sees imported/crawled audit evidence; does not prove Google indexation without URL Inspection/GSC evidence.",
    topEvidence: evidence.siteIssues.slice(0, 5).map((issue) => `[${issue.priority}] ${issue.title || issue.category} ${issue.url || ""}`)
  });
}

function gscAgent(evidence) {
  const rows = evidence.trafficRows;
  const opportunities = rows.filter((row) => number(row.impressions) >= 100 && number(row.position) <= 20);
  const lowCtr = opportunities.filter((row) => number(row.clicks) / Math.max(1, number(row.impressions)) < 0.01);
  return agent({
    id: "gsc_analytics",
    name: "GSC Analytics Agent",
    confidence: rows.length ? 85 : 20,
    risk: lowCtr.length ? "medium" : "low",
    evidenceCount: rows.length,
    evidenceSources: ["gsc_search_analytics"],
    finding: rows.length ? `${rows.length} GSC query/page row(s), ${lowCtr.length} likely CTR/rank opportunity row(s).` : "No verified GSC Search Analytics rows available.",
    recommendation: rows.length ? "Prioritize high-impression query/page rows with low CTR or near-page-one rankings." : "Connect/import GSC Search Analytics before claiming click or CTR impact.",
    boundary: "Does not use third-party visits as verified clicks.",
    topEvidence: rows.slice(0, 5).map((row) => `${row.query || ""} ${row.page || ""} impressions=${display(row.impressions)} clicks=${display(row.clicks)} position=${display(row.position)}`)
  });
}

function keywordAgent(evidence) {
  const actionable = evidence.matrixRows.filter((row) => ["page_ownership_review", "review_existing_page", "review_ranking_change", "new_page_proposal"].includes(row.action));
  return agent({
    id: "keyword_intent",
    name: "Keyword Intent Agent",
    confidence: evidence.matrixRows.length ? 82 : 25,
    risk: actionable.length ? "medium" : "low",
    evidenceCount: evidence.matrixRows.length,
    evidenceSources: ["keyword_matrix", "semrush_imports"],
    finding: `${actionable.length} actionable keyword row(s) from ${evidence.matrixRows.length} matrix row(s).`,
    recommendation: actionable.length ? "Map existing pages first, then manually review intent, locale, ownership, SERP shape and user value. New pages remain proposal-only and require explicit authorization." : "Import keyword evidence or build the matrix before reviewing existing-page coverage.",
    boundary: "Vendor volume, difficulty, intent and competitor URLs create hypotheses only. They cannot create P0/P1 work, mandate a page, or authorize FAQ, schema, visible copy or publication.",
    topEvidence: actionable.slice(0, 5).map((row) => `${row.keyword} action=${row.action} volume=${display(row.volume)} intent=${row.intent || "unknown"}`)
  });
}

function contentQualityAgent(evidence) {
  const manualReview = evidence.qualityRows.filter((row) => row.reviewStatus === "manual_review" || row.helpfulContentRisk === "high" || row.rewritePriority === "P1");
  const needsData = evidence.qualityRows.filter((row) => row.reviewStatus === "needs_data" || row.helpfulContentRisk === "unknown");
  return agent({
    id: "content_quality",
    name: "Content Evidence Review Agent",
    confidence: evidence.qualityRows.length ? (needsData.length ? 45 : 68) : 20,
    risk: manualReview.length ? "medium" : needsData.length ? "unknown" : "low",
    evidenceCount: evidence.qualityRows.length,
    evidenceSources: ["content_quality", "site_audit", "page_audit"],
    finding: manualReview.length
      ? `${manualReview.length} page(s) need contextual content review; ${needsData.length} page(s) still need evidence.`
      : needsData.length
        ? `${needsData.length} page(s) need page-type, demand, user-outcome, or corpus evidence before a content decision.`
        : "No content row currently requires manual review in the available evidence.",
    recommendation: manualReview.length
      ? "Review page type, demand, user outcomes, and corpus-relative duplicate signals before proposing the smallest user-helpful change."
      : needsData.length
        ? "Collect the missing evidence; do not prescribe more words, FAQ, schema, links, merge, redirect, or noindex from a compatibility score."
        : "Monitor demand and user outcomes; no expansion is required by this review.",
    boundary: "The compatibility score is uncalibrated triage only. It is not a Google classifier, ranking score, or automatic rewrite decision.",
    topEvidence: [...manualReview, ...needsData].slice(0, 5).map((row) => `${row.url} status=${row.reviewStatus || "legacy_review"} compatibility_score=${display(row.qualityScore)} meaning=${row.scoreMeaning || "legacy_unknown"}`)
  });
}

function competitorAgent(evidence) {
  const missing = evidence.competitorRows.filter((row) => row.gapType === "missing");
  const weak = evidence.competitorRows.filter((row) => row.gapType === "weak");
  return agent({
    id: "competitor_strategy",
    name: "Competitor Strategy Agent",
    confidence: evidence.competitorRows.length ? 84 : 25,
    risk: missing.length || weak.length ? "medium" : "low",
    evidenceCount: evidence.competitorRows.length,
    evidenceSources: ["keyword_gap", "competitor_imports"],
    finding: `${missing.length} missing and ${weak.length} weak competitor keyword gap row(s).`,
    recommendation: missing.length ? "Review whether an approved existing page owns each intent before considering a separately authorized new-page proposal." : "Review weak rows against page role, intent and user value; do not prescribe a rewrite or internal link from the vendor label alone.",
    boundary: "Competitor claims require imported evidence. A gap label or competitor URL does not prove page need, cannibalization, ranking impact or the right content change.",
    topEvidence: evidence.competitorRows.slice(0, 5).map((row) => `${row.keyword} gap=${row.gapType} competitor=${row.competitor || ""} url=${row.competitorUrl || ""}`)
  });
}

function backlinkAgent(evidence) {
  const auditRows = evidence.backlinkRows.filter((row) => row.sourceType === "backlink_audit");
  const risks = auditRows.filter((row) => row.reviewStatus !== "needs_data" && (row.vendorAction === "disavow" || row.vendorAction === "remove" || ["elevated_review", "moderate_review"].includes(row.heuristicReviewBand)));
  const opportunities = evidence.backlinkRows.filter((row) => row.opportunityType === "declared_competitor_link_candidate");
  const unknown = auditRows.filter((row) => row.reviewStatus === "needs_data");
  return agent({
    id: "backlink_authority",
    name: "Backlink Authority Agent",
    confidence: auditRows.length && !unknown.length ? 68 : evidence.backlinkRows.length ? 35 : 20,
    risk: risks.length ? "manual_review" : auditRows.length && !unknown.length ? "not_observed" : "unknown",
    evidenceCount: evidence.backlinkRows.length,
    evidenceSources: ["backlink_analytics", "backlink_audit"],
    finding: auditRows.length ? `${risks.length} backlink row(s) need P2 manual review, ${unknown.length} need more risk data, and ${opportunities.length} declared-competitor candidate(s) need context review.` : "No Backlink Audit evidence is available; link-risk status is unknown.",
    recommendation: risks.length ? "Manually inspect context before any removal/disavow decision; local score bands are propose-only P2 heuristics." : opportunities.length ? "Review declared-competitor candidates in context before considering outreach." : "Import Backlink Audit evidence before making a risk claim.",
    boundary: "Vendor action, raw toxic score and local review band remain separate. Authority Score, DA and DR are provider-specific and non-owned targets are not automatically competitors.",
    topEvidence: evidence.backlinkRows.slice(0, 5).map((row) => `${row.sourceUrl || row.sourceHost || ""} -> ${row.targetUrl || ""} vendor_action=${row.vendorAction || "unknown"} review_band=${row.heuristicReviewBand || "unknown"} authority_metric=${row.metricName || row.authorityMetric && row.authorityMetric.metricName || "unknown"}:${display(row.authority)}`)
  });
}

function aiVisibilityAgent(evidence) {
  const rows = evidence.aiRows.map((row) => normalizeAiObservationEvidence(row, { host: row.host || row.site || evidence.host || "", importId: row.importId }));
  const observed = rows.filter((row) => row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false));
  const needsData = rows.filter((row) => row.observationStatus === "needs_data");
  const gaps = rows.map(buildAiExperimentHypothesis).filter(Boolean);
  const mentions = observed.filter((row) => row.mentionedBrand === true).length;
  return agent({
    id: "ai_visibility",
    name: "AI Visibility Agent",
    confidence: gaps.length ? 58 : observed.length ? 45 : 20,
    risk: gaps.length ? "review" : needsData.length ? "unknown" : observed.length ? "low" : "unknown",
    evidenceCount: rows.length,
    evidenceSources: ["ai_visibility_import", "entity_brand"],
    finding: rows.length
      ? `${mentions}/${observed.length || "—"} observed prompt sample(s) mention the brand; ${needsData.length} row(s) need data; ${gaps.length} action-ready experiment hypothesis/hypotheses.`
      : "No imported AI Visibility rows available.",
    recommendation: gaps.length
      ? "Review each prompt-level hypothesis against an existing page and user intent, require UX/apply/publish approvals for any visible change, then repeat the same documented sample."
      : needsData.length
        ? "Collect explicit mention state, model/version, date, locale, sample ID and full answer before making AI visibility or citation claims."
        : "Import comparable prompt observations before making AI visibility claims.",
    boundary: "Unknown rows never enter mention-rate denominators or risk. Complete prompt rows are samples, and hypotheses do not prove universal AI coverage, ranking or causality.",
    topEvidence: rows.slice(0, 5).map((row) => `${row.prompt || ""} mentioned=${row.mentionedBrand === true ? "yes" : row.mentionedBrand === false ? "no" : "unknown"} status=${row.observationStatus} model=${row.model || "—"}/${row.modelVersion || "—"} sample=${row.sampleId || "—"}`)
  });
}

function uxConversionAgent(evidence) {
  const conversionGaps = evidence.conversionRows.filter((row) => number(row.sessions) >= 100 && number(row.conversions) === 0);
  const poorFieldCwv = evidence.pageSpeedRows.filter((row) => row.primaryMetricSource === "field" && row.cwvVerdict === "poor");
  const poorLab = evidence.pageSpeedRows.filter((row) => row.primaryMetricSource === "lab" && row.labVerdict === "poor");
  const ambiguousPerformance = evidence.pageSpeedRows.filter((row) => row.primaryMetricSource === "unknown" || row.evidenceStatus === "source_ambiguous");
  return agent({
    id: "ux_conversion",
    name: "UX Conversion Agent",
    confidence: evidence.conversionRows.length || evidence.pageSpeedRows.length ? 74 : 20,
    risk: conversionGaps.length || poorFieldCwv.length || poorLab.length ? "medium" : ambiguousPerformance.length ? "unknown" : "low",
    evidenceCount: evidence.conversionRows.length + evidence.pageSpeedRows.length,
    evidenceSources: ["conversion_insights", "pagespeed"],
    finding: `${conversionGaps.length} high-traffic no-conversion row(s), ${poorFieldCwv.length} poor field-CWV row(s), ${poorLab.length} poor lab row(s), ${ambiguousPerformance.length} source-ambiguous performance row(s).`,
    recommendation: conversionGaps.length
      ? "Verify conversion instrumentation, then review landing intent, first-viewport promise, CTA hierarchy, and proof with UX Guard."
      : poorFieldCwv.length
        ? "Profile the affected field metric and verify a later comparable CrUX window after the smallest tested fix."
        : poorLab.length
          ? "Use repeatable lab profiling to identify a candidate fix; do not report lab improvement as field-CWV improvement."
          : "Resolve source-ambiguous performance imports or import separated CrUX field and Lighthouse lab evidence.",
    boundary: "CrUX field and Lighthouse lab evidence stay separate. Source-ambiguous rows cannot be labeled CWV, and none of these observations prove ranking or conversion impact.",
    topEvidence: [
      ...conversionGaps.slice(0, 3).map((row) => `${row.landingPage} sessions=${display(row.sessions)} conversions=${display(row.conversions)}`),
      ...poorFieldCwv.slice(0, 2).map((row) => `${row.url} field_cwv=${row.cwvVerdict}`),
      ...poorLab.slice(0, 2).map((row) => `${row.url} lab=${row.labVerdict}`),
      ...ambiguousPerformance.slice(0, 2).map((row) => `${row.url} performance_source=unknown`)
    ]
  });
}

function reviewerAgent(evidence) {
  const p0Tasks = evidence.tasks.filter((task) => task.priority === "P0" && task.status !== "verified");
  const missingProof = evidence.tasks.filter((task) => task.status === "done" && (!task.proof || task.proof.status !== "provided"));
  return agent({
    id: "seo_strategy_reviewer",
    name: "SEO Strategy Reviewer",
    confidence: evidence.tasks.length || evidence.impactCards.length ? 82 : 35,
    risk: p0Tasks.length || missingProof.length ? "high" : "medium",
    evidenceCount: evidence.tasks.length + evidence.impactCards.length,
    evidenceSources: ["task_queue", "impact_effort", "verification_center"],
    finding: `${p0Tasks.length} open P0 task(s), ${missingProof.length} done task(s) missing proof, ${evidence.impactCards.length} impact cards.`,
    recommendation: p0Tasks.length ? "Clear P0 blockers first, then execute P1 impact/effort cards." : missingProof.length ? "Attach proof before counting done tasks as closed." : "Use Impact/Effort ordering to choose the next weekly sprint.",
    boundary: "Reviewer only merges module outputs; it does not override missing evidence.",
    topEvidence: evidence.tasks.slice(0, 5).map((task) => `[${task.priority || "P2"}][${task.status || "todo"}] ${task.title || task.keyword || task.id}`)
  });
}

function synthesizeRecommendations(agents, evidence) {
  const out = [];
  const highRisk = agents.filter((agentRow) => agentRow.risk === "high");
  highRisk.forEach((agentRow) => {
    out.push(recommendation(agentRow, "P1", `${agentRow.name}: ${agentRow.recommendation}`));
  });
  evidence.impactCards.slice(0, 5).forEach((card) => {
    out.push({
      id: `agent_rec_${hashText(card.id || card.title)}`,
      priority: card.recommendedPriority || "P2",
      sourceAgent: "SEO Strategy Reviewer",
      title: card.title || "Impact/Effort card",
      action: card.recommendedAction || "",
      evidence: `Impact=${display(card.impactScore)} effort=${display(card.effortScore)} confidence=${display(card.confidence)} sources=${(card.sources || []).join(", ")}`,
      proofNeeded: (card.proofNeeded || []).join("; ") || "later module snapshot"
    });
  });
  return dedupeRecommendations(out).slice(0, 20);
}

function recommendation(agentRow, priority, action) {
  return {
    id: `agent_rec_${hashText(`${agentRow.id}:${action}`)}`,
    priority,
    sourceAgent: agentRow.name,
    title: agentRow.finding,
    action,
    evidence: agentRow.topEvidence.join(" | ") || `${agentRow.evidenceCount} evidence row(s)`,
    proofNeeded: "later underlying module snapshot"
  };
}

function agent(input) {
  return {
    id: input.id,
    name: input.name,
    confidence: input.confidence,
    risk: input.risk,
    evidenceCount: input.evidenceCount,
    evidenceSources: input.evidenceSources || [],
    finding: input.finding,
    recommendation: input.recommendation,
    boundary: input.boundary,
    topEvidence: input.topEvidence || [],
    inference: input.confidence < 60 || input.evidenceCount === 0
  };
}

function summarizeAgents(agents, recommendations) {
  return {
    agents: agents.length,
    recommendations: recommendations.length,
    highRisk: agents.filter((agentRow) => agentRow.risk === "high").length,
    mediumRisk: agents.filter((agentRow) => agentRow.risk === "medium").length,
    lowConfidence: agents.filter((agentRow) => agentRow.confidence < 50).length,
    inferenceCards: agents.filter((agentRow) => agentRow.inference).length
  };
}

function dedupeRecommendations(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function filterTasks(tasks, host) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => !host || normalizeHost(task.host || task.site || task.url || "") === host || String(task.url || "").includes(host));
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function number(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function hashText(text) {
  let hash = 0;
  const input = String(text || "");
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export {
  buildAgentReview
};

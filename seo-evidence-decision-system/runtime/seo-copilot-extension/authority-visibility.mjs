import { buildAiExperimentHypothesis, normalizeAiObservationEvidence } from "./ai-observation-contract.mjs";

function buildAuthorityVisibilitySnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const rows = collectImports(imports);
  const backlinkAnalytics = rows.filter((row) => row.sourceType === "backlink_analytics");
  const backlinkAudit = rows.filter((row) => row.sourceType === "backlink_audit");
  const aiVisibility = rows.filter((row) => row.sourceType === "ai_visibility");
  const backlink = buildBacklinkSnapshot(backlinkAnalytics, backlinkAudit, { host });
  const ai = buildAiSnapshot(aiVisibility, { host });
  return {
    ok: true,
    host,
    generatedAt: options.generatedAt || new Date().toISOString(),
    importCount: imports.length,
    backlink,
    ai,
    integrity: [
      "Backlink vendor actions, raw toxic scores and local heuristic review bands remain separate; none proves that a link should be removed or disavowed.",
      "Local backlink thresholds are P2 manual-review candidates with propose-only automation permission.",
      "Authority Score, Domain Authority and Domain Rating are provider-specific metrics and are never averaged across metric families.",
      "A non-owned backlink target is not a confirmed competitor or outreach opportunity without site configuration and contextual review.",
      "AI Visibility is computed only from imported prompt observations; it is not a claim about every AI answer on the web.",
      "Prompt-gap actions are experiment hypotheses, not promises that facts, schema, FAQ, or internal links will cause an AI mention or citation.",
      "No link, mention, citation, or traffic number is fabricated when imports are missing."
    ]
  };
}

function buildBacklinkSnapshot(analyticsRows, auditRows, options = {}) {
  const referringDomains = new Set(analyticsRows.map((row) => row.sourceHost).filter(Boolean));
  const targetPages = new Set(analyticsRows.map((row) => row.targetUrl).filter(Boolean));
  const anchors = topList(analyticsRows.map((row) => row.anchor).filter(Boolean));
  const normalizedAuditRows = auditRows.map(normalizeBacklinkAuditEvidence);
  const normalizedAnalyticsRows = analyticsRows.map((row) => normalizeBacklinkAnalyticsEvidence(row, options));
  const allRiskRows = normalizedAuditRows
    .filter(isBacklinkReviewCandidate)
    .sort(compareOptionalToxicScore);
  const riskRows = allRiskRows.slice(0, 20);
  const allDisavowReviewCandidates = normalizedAuditRows
    .filter((row) => row.vendorAction === "disavow")
    .sort(compareOptionalToxicScore);
  const disavowReviewCandidates = allDisavowReviewCandidates.slice(0, 50);
  const allDeclaredCompetitorCandidates = normalizedAnalyticsRows
    .filter((row) => row.opportunityType === "declared_competitor_link_candidate")
    .sort(compareAuthorityWithinMetric);
  const declaredCompetitorCandidates = allDeclaredCompetitorCandidates.slice(0, 50);
  const nonOwnedTargetCandidates = normalizedAnalyticsRows
    .filter((row) => row.opportunityType === "non_owned_target_candidate")
    .slice(0, 50);
  const lostLinks = analyticsRows.filter((row) => row.linkState === "lost").slice(0, 20);
  const authorityMetricGroups = summarizeAuthorityMetricGroups(normalizedAnalyticsRows);
  const riskAssessmentStatus = backlinkRiskAssessmentStatus(normalizedAuditRows);
  return {
    host: options.host || "",
    importedRows: analyticsRows.length + auditRows.length,
    analyticsRows: analyticsRows.length,
    auditRows: auditRows.length,
    referringDomains: referringDomains.size,
    targetPages: targetPages.size,
    authorityMetricGroups,
    averageAuthority: authorityMetricGroups.length === 1 ? authorityMetricGroups[0].average : null,
    authorityComparisonStatus: authorityMetricGroups.length > 1 ? "not_comparable_across_metric_families" : authorityMetricGroups.length === 1 ? "single_metric_family" : "needs_data",
    riskAssessmentStatus,
    assessedAuditRows: normalizedAuditRows.filter((row) => row.reviewStatus !== "needs_data").length,
    unknownRiskRows: normalizedAuditRows.filter((row) => row.reviewStatus === "needs_data").length,
    riskCounts: countBy(normalizedAuditRows, "heuristicReviewBand"),
    vendorActionCounts: countBy(normalizedAuditRows, "vendorAction"),
    actionCounts: countBy(normalizedAuditRows, "vendorAction"),
    linkStateCounts: countBy(analyticsRows, "linkState"),
    opportunityCounts: countBy(normalizedAnalyticsRows, "opportunityType"),
    anchors,
    risks: riskRows,
    opportunities: declaredCompetitorCandidates,
    declaredCompetitorCandidates,
    nonOwnedTargetCandidates,
    disavowReviewCandidates,
    // Compatibility alias: these remain manual-review candidates, never actions.
    disavowCandidates: disavowReviewCandidates,
    lostLinks,
    totals: {
      riskReviewCandidates: allRiskRows.length,
      disavowReviewCandidates: allDisavowReviewCandidates.length,
      declaredCompetitorCandidates: allDeclaredCompetitorCandidates.length,
      nonOwnedTargetCandidates: normalizedAnalyticsRows.filter((row) => row.opportunityType === "non_owned_target_candidate").length
    },
    truncation: {
      risks: allRiskRows.length > riskRows.length,
      disavowReviewCandidates: allDisavowReviewCandidates.length > disavowReviewCandidates.length,
      declaredCompetitorCandidates: allDeclaredCompetitorCandidates.length > declaredCompetitorCandidates.length
    },
    summaryText: backlinkSummaryText({ analyticsRows: normalizedAnalyticsRows, auditRows: normalizedAuditRows, riskAssessmentStatus, riskCount: allRiskRows.length, disavowReviewCount: allDisavowReviewCandidates.length, declaredCompetitorCount: allDeclaredCompetitorCandidates.length, nonOwnedCount: normalizedAnalyticsRows.filter((row) => row.opportunityType === "non_owned_target_candidate").length })
  };
}

function buildAiSnapshot(rows, options = {}) {
  const total = rows.length;
  const observations = rows.map((row) => normalizeAiObservationEvidence(row, { host: options.host, importId: row.importId }));
  const observedMentionRows = observations.filter((row) => row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false));
  const unknownMentionRows = observations.filter((row) => !row.metadataComplete || row.mentionedBrand === "unknown");
  const mentions = observedMentionRows.filter((row) => row.mentionedBrand === true).length;
  const ownershipEvaluated = Boolean(normalizeHost(options.host));
  const ownedCitations = ownershipEvaluated
    ? observations.reduce((sum, row) => sum + row.ownedCitations.length, 0)
    : null;
  const visibilityGaps = observations.filter((row) => row.actionReady && row.gapType === "mention_gap");
  const citationGaps = observations.filter((row) => row.actionReady && row.gapType === "citation_gap");
  const competitorMentions = topList(observations.flatMap((row) => row.competitorsMentioned || []));
  const allPromptGaps = observations.map(buildAiExperimentHypothesis).filter(Boolean);
  const promptGapLimit = 50;
  const promptGaps = allPromptGaps.slice(0, promptGapLimit);
  const needsDataRows = observations.filter((row) => row.observationStatus === "needs_data");
  return {
    host: options.host || "",
    schemaVersion: "2.0",
    importedRows: total,
    prompts: total,
    observedMentionRows: observedMentionRows.length,
    unknownMentionRows: unknownMentionRows.length,
    mentions,
    mentionRate: observedMentionRows.length ? mentions / observedMentionRows.length : null,
    ownedCitations,
    citationOwnershipStatus: ownershipEvaluated ? "evaluated" : "unknown",
    visibilityGaps: visibilityGaps.length,
    citationGaps: citationGaps.length,
    needsData: needsDataRows.length,
    observations,
    competitorMentions,
    promptGaps,
    promptGapTotal: allPromptGaps.length,
    promptGapReturned: promptGaps.length,
    promptGapLimit,
    promptGapTruncated: allPromptGaps.length > promptGaps.length,
    summaryText: aiSummaryText({ total, observed: observedMentionRows.length, unknown: unknownMentionRows.length, mentions, ownedCitations, visibilityGaps: visibilityGaps.length, citationGaps: citationGaps.length, needsData: needsDataRows.length })
  };
}

function collectImports(imports) {
  return (Array.isArray(imports) ? imports : []).flatMap((item) => {
    const rows = Array.isArray(item.rows) ? item.rows : [];
    return rows.map((row) => ({
      ...row,
      sourceType: row.sourceType || row.source_type || item.kind || "",
      importId: row.importId || item.id || "",
      importKind: item.kind || row.importKind || ""
    }));
  });
}

function backlinkSummaryText({ analyticsRows, auditRows, riskAssessmentStatus, riskCount, disavowReviewCount, declaredCompetitorCount, nonOwnedCount }) {
  if (!analyticsRows.length && !auditRows.length) return "No Backlink Analytics or Backlink Audit CSV has been imported.";
  if (riskAssessmentStatus === "unavailable") return `Backlink Analytics is available, but no Backlink Audit evidence was imported; link-risk status is unknown.${nonOwnedCount ? ` ${nonOwnedCount} non-owned targets need ownership/context review and are not confirmed competitor opportunities.` : ""}`;
  if (riskAssessmentStatus === "needs_data") return "Backlink Audit rows are present, but risk evidence is incomplete; collect the missing vendor action or score and keep the status as needs_data.";
  if (riskCount) return `${riskCount} imported backlink row(s) need P2 manual review; ${disavowReviewCount} carry an explicit vendor disavow action. No local threshold authorizes removal or disavow.`;
  if (declaredCompetitorCount) return `${declaredCompetitorCount} configured-competitor link candidate(s) need contextual outreach review; the imported target alone does not prove an opportunity.`;
  return "Backlink Audit evidence is available; no elevated local review band or explicit remove/disavow vendor action was observed. This is not proof that every backlink is safe.";
}

function normalizeBacklinkAuditEvidence(row = {}) {
  const rawToxicScore = optionalNumber(row.rawToxicScore ?? row.toxicScore);
  const vendorActionEvidence = normalizeVendorActionEvidence(row);
  const vendorAction = vendorActionEvidence.value;
  const heuristicReviewBand = row.heuristicReviewBand || heuristicBand(rawToxicScore);
  const derivationSource = vendorAction ? "vendor_export" : rawToxicScore == null ? "not_observed" : "local_heuristic";
  const reviewStatus = vendorActionEvidence.status === "untrusted_legacy_action"
    ? "needs_data"
    : row.reviewStatus || (rawToxicScore == null && !vendorAction ? "needs_data" : "manual_review");
  return {
    ...row,
    rawToxicScore,
    toxicScore: rawToxicScore,
    vendorAction,
    vendorActionRaw: vendorActionEvidence.raw,
    vendorActionEvidenceStatus: vendorActionEvidence.status,
    vendorActionEvidenceSource: vendorActionEvidence.source,
    recommendedAction: vendorAction,
    heuristicReviewBand,
    riskLevel: vendorAction === "disavow" ? "vendor_disavow_review" : vendorAction === "remove" ? "vendor_remove_review" : heuristicReviewBand,
    derivationSource,
    evidenceClass: vendorAction ? "vendor_claim" : rawToxicScore == null ? null : "local_heuristic",
    reviewStatus,
    automationPermission: "propose",
    priorityCeiling: "P2"
  };
}

function normalizeBacklinkAnalyticsEvidence(row = {}, options = {}) {
  const targetHost = row.targetHost || hostFromUrl(row.targetUrl);
  const ownHost = normalizeHost(options.host);
  let ownershipStatus = row.ownershipStatus || "unknown";
  if (ownHost && targetHost) ownershipStatus = targetHost === ownHost ? "owned" : "non_owned";
  const competitorStatus = row.competitorStatus || "unknown";
  let opportunityType = row.opportunityType || "needs_ownership_data";
  if (opportunityType === "competitor_link_opportunity" && competitorStatus !== "declared_competitor") {
    opportunityType = ownershipStatus === "non_owned" ? "non_owned_target_candidate" : "needs_ownership_data";
  }
  if (competitorStatus === "declared_competitor" && ownershipStatus === "non_owned") {
    opportunityType = "declared_competitor_link_candidate";
  }
  return {
    ...row,
    targetHost,
    ownershipStatus,
    competitorStatus,
    opportunityType,
    opportunityDerivationSource: row.opportunityDerivationSource || (ownershipStatus === "non_owned" ? "host_mismatch_only" : "host_match"),
    reviewStatus: row.reviewStatus || (ownershipStatus === "unknown" ? "needs_data" : ownershipStatus === "owned" ? "observed" : "manual_review")
  };
}

function isBacklinkReviewCandidate(row) {
  return row.reviewStatus !== "needs_data" && (row.vendorAction === "disavow" || row.vendorAction === "remove" || ["elevated_review", "moderate_review"].includes(row.heuristicReviewBand));
}

function backlinkRiskAssessmentStatus(rows = []) {
  if (!rows.length) return "unavailable";
  if (rows.every((row) => row.reviewStatus === "needs_data")) return "needs_data";
  return rows.some((row) => row.reviewStatus === "needs_data") ? "partial" : "available";
}

function normalizeVendorActionEvidence(row = {}) {
  const explicitRaw = row.vendorAction;
  const explicit = strictVendorAction(explicitRaw);
  if (explicit) return { value: explicit, raw: explicitRaw, source: "vendorAction", status: "observed" };
  if (String(explicitRaw ?? "").trim()) {
    return { value: null, raw: explicitRaw, source: "vendorAction", status: "unrecognized_explicit_action" };
  }

  const legacyRaw = row.vendorActionRaw ?? row.recommendedAction;
  if (String(legacyRaw ?? "").trim()) {
    return { value: null, raw: legacyRaw, source: "legacy_action_field", status: "untrusted_legacy_action" };
  }
  return { value: null, raw: null, source: "not_observed", status: "not_observed" };
}

function strictVendorAction(value) {
  const text = String(value ?? "").trim().toLowerCase();
  return new Set(["disavow", "remove", "keep", "review", "other"]).has(text) ? text : null;
}

function heuristicBand(score) {
  if (score == null) return "needs_data";
  if (score >= 70) return "elevated_review";
  if (score >= 45) return "moderate_review";
  return "lower_review";
}

function optionalNumber(value) {
  if (value === "" || value == null) return null;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function compareOptionalToxicScore(a, b) {
  return optionalNumber(b.rawToxicScore) == null ? -1 : optionalNumber(a.rawToxicScore) == null ? 1 : optionalNumber(b.rawToxicScore) - optionalNumber(a.rawToxicScore);
}

function compareAuthorityWithinMetric(a, b) {
  const aKey = authorityMetricKey(a);
  const bKey = authorityMetricKey(b);
  if (aKey !== bKey) return aKey.localeCompare(bKey);
  const aValue = optionalNumber(a.authority);
  const bValue = optionalNumber(b.authority);
  if (aValue == null) return 1;
  if (bValue == null) return -1;
  return bValue - aValue;
}

function summarizeAuthorityMetricGroups(rows = []) {
  const groups = new Map();
  rows.forEach((row) => {
    const metric = row.authorityMetric || { provider: row.metricProvider, metricName: row.metricName, scale: row.metricScale, value: optionalNumber(row.authority) };
    const value = optionalNumber(metric.value ?? row.authority);
    if (value == null || !metric.metricName) return;
    const key = `${metric.provider || "unknown"}|${metric.metricName}|${metric.scale || "unknown"}`;
    const group = groups.get(key) || { provider: metric.provider || null, metricName: metric.metricName, scale: metric.scale || null, values: [] };
    group.values.push(value);
    groups.set(key, group);
  });
  return Array.from(groups.values()).map((group) => ({ ...group, values: undefined, observedRows: group.values.length, average: mean(group.values) }));
}

function authorityMetricKey(row = {}) {
  return `${row.metricProvider || row.authorityMetric && row.authorityMetric.provider || "unknown"}|${row.metricName || row.authorityMetric && row.authorityMetric.metricName || "unknown"}`;
}

function mean(values = []) {
  if (!values.length) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function aiSummaryText({ total, observed, unknown, mentions, ownedCitations, visibilityGaps, citationGaps, needsData }) {
  if (!total) return "No AI Visibility prompt CSV has been imported.";
  if (!observed) return `${total} imported prompt observation(s) need mention-state and sample metadata; mention rate is unavailable.`;
  if (visibilityGaps) return `${visibilityGaps} complete prompt sample(s) explicitly did not mention the brand; treat each as an experiment hypothesis, not a coverage conclusion.`;
  if (citationGaps) return `${citationGaps} complete prompt sample(s) mentioned the brand but lacked an owned citation under the current host policy.`;
  const citationText = ownedCitations == null ? "owned citation count unavailable" : `${ownedCitations} owned citation(s)`;
  const unknownText = unknown || needsData ? `; ${Math.max(unknown, needsData)} row(s) still need data` : "";
  return `${mentions}/${observed} observed prompt sample(s) mention the brand, with ${citationText}${unknownText}.`;
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function topList(values, limit = 10) {
  const counts = values.reduce((acc, value) => {
    const key = String(value || "").trim();
    if (key) acc.set(key, (acc.get(key) || 0) + 1);
    return acc;
  }, new Map());
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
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
  buildAuthorityVisibilitySnapshot
};

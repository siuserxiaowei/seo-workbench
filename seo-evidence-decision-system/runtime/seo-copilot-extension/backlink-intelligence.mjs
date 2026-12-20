function buildBacklinkIntelligenceSnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const site = String(options.site || host || "");
  const createdAt = options.generatedAt || new Date().toISOString();
  const collection = collectBacklinkRows(imports, host);
  const rows = collection.rows;
  const analyticsRows = rows.filter((row) => row.sourceType === "backlink_analytics").map(normalizeAnalyticsRow);
  const auditRows = rows.filter((row) => row.sourceType === "backlink_audit").map(normalizeAuditRow);
  const domainRows = buildDomainRows(analyticsRows, auditRows, { host });
  const anchorRows = buildAnchorRows(analyticsRows, auditRows);
  const risks = buildRiskRows(auditRows);
  const opportunities = buildOpportunityRows(analyticsRows, { host });
  const nonOwnedTargetCandidates = analyticsRows.filter((row) => row.opportunityType === "non_owned_target_candidate").slice(0, 100);
  const lostLinks = analyticsRows.filter((row) => row.linkState === "lost").slice(0, 50);
  const newLinks = analyticsRows.filter((row) => row.linkState === "new").slice(0, 50);
  const tasks = buildBacklinkIntelligenceTasks({ risks, opportunities, lostLinks, anchorRows, host, site });
  return {
    ok: true,
    id: options.id || `backlink_intelligence_${Date.now()}`,
    createdAt,
    site,
    host,
    importCount: countBacklinkImports(imports, host),
    rowCount: analyticsRows.length + auditRows.length,
    analyticsRows: analyticsRows.length,
    auditRows: auditRows.length,
    taskCount: tasks.length,
    evidenceCoverage: collection.coverage,
    domains: domainRows,
    anchors: anchorRows,
    risks,
    opportunities,
    nonOwnedTargetCandidates,
    lostLinks,
    newLinks,
    tasks,
    summary: summarizeBacklinkIntelligence({ analyticsRows, auditRows, domainRows, anchorRows, risks, opportunities, nonOwnedTargetCandidates, lostLinks, newLinks, tasks }),
    integrity: [
      "Backlink Intelligence uses imported Backlink Analytics and Backlink Audit CSV rows only.",
      "Vendor action, raw toxic score and local heuristic review band remain separate; local thresholds never become remove or disavow actions.",
      "Authority Score, Domain Authority and Domain Rating remain provider-specific observations and are not averaged across metric families.",
      "A non-owned target is not a confirmed competitor or outreach opportunity without declared competitor scope and contextual review.",
      "Only an explicitly full snapshot replaces an earlier full snapshot from the same provider and report kind; partial or unknown snapshots merge by stable link identity and remain coverage-limited.",
      "Disavow, remove request and outreach tasks require human review, manual proof and later imported/live-link evidence before verified.",
      "No backlink count, referring-domain count, toxic score, competitor link or acquired link is fabricated when CSV evidence is missing."
    ]
  };
}

function buildBacklinkIntelligenceTasks({ risks = [], opportunities = [], lostLinks = [], anchorRows = [], host = "", site = "" } = {}) {
  const now = new Date().toISOString();
  const tasks = [];
  risks.slice(0, 50).forEach((row, index) => {
    tasks.push({
      id: `backlink_risk_review_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "backlink_intelligence",
      site,
      host,
      url: row.targetUrl || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: row.heuristicReviewBand === "elevated_review" || row.vendorAction === "disavow" ? 68 : 54,
      category: "backlink_manual_review",
      title: `Review backlink evidence from ${row.sourceHost || shortUrl(row.sourceUrl)}`,
      why: `Backlink evidence requires manual review: vendor action=${row.vendorAction || "not provided"}, raw toxic score=${display(row.rawToxicScore)}, local review band=${row.heuristicReviewBand || "needs_data"}, marker=${row.category || "unknown"}.`,
      how: "Review the source and editorial context. A vendor score alone warrants no action. Only consider human disavow review after removal attempts for considerable artificial links that caused or are likely to cause a manual action. Never upload automatically.",
      evidenceClass: row.evidenceClass || "local_heuristic",
      automationPermission: "propose",
      reviewStatus: "manual_review",
      evidence: [{ source: "backlink_audit", importId: row.importId || "", sourceUrl: row.sourceUrl, targetUrl: row.targetUrl, rawToxicScore: row.rawToxicScore, vendorAction: row.vendorAction, heuristicReviewBand: row.heuristicReviewBand, derivationSource: row.derivationSource, category: row.category }],
      verificationSteps: [
        "Open the source URL and verify whether the backlink still exists.",
        "Document the page context and why the link is harmful or harmless.",
        "If disavowed or removed, attach the disavow file row, outreach record, or updated Backlink Audit import.",
        "Re-import Backlink Audit after a later crawl before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires manual review evidence plus later Backlink Audit/removal/disavow proof." }
    });
  });
  opportunities.slice(0, 50).forEach((row, index) => {
    tasks.push({
      id: `backlink_outreach_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "backlink_intelligence",
      site,
      host,
      url: row.sourceUrl || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: numberValue(row.authority) >= 50 ? "P2" : "P3",
      priorityScore: Math.min(70, 30 + numberValue(row.authority)),
      category: "competitor_link_outreach",
      title: `Review declared-competitor link candidate from ${row.sourceHost || shortUrl(row.sourceUrl)}`,
      why: `Imported Backlink Analytics links to a site-declared competitor target. This remains a contextual candidate, not a proven outreach opportunity. ${authorityDescription(row)}, anchor=${row.anchor || "—"}, target=${row.targetHost || row.targetUrl || "—"}.`,
      how: "Inspect the referring page, decide whether Alphane has a better relevant page, then prepare outreach or digital PR only if the page is relevant.",
      evidenceClass: "vendor_claim",
      automationPermission: "propose",
      reviewStatus: "manual_review",
      evidence: [{ source: "backlink_analytics", importId: row.importId || "", sourceUrl: row.sourceUrl, targetUrl: row.targetUrl, authorityMetric: row.authorityMetric, anchor: row.anchor, opportunityType: row.opportunityType, competitorStatus: row.competitorStatus, derivationSource: row.opportunityDerivationSource }],
      verificationSteps: [
        "Open the referring page and confirm the competitor/non-owned link context.",
        "Attach outreach copy or rejection notes if outreach is attempted.",
        "Only mark verified after a live link, documented rejection, or explicit no-go review is attached.",
        "Re-import Backlink Analytics to confirm whether a new owned backlink appears."
      ],
      proof: { required: true, status: "missing", note: "Verified requires outreach outcome or live backlink proof; importing a competitor link is not acquisition proof." }
    });
  });
  lostLinks.slice(0, 30).forEach((row, index) => {
    tasks.push({
      id: `backlink_lost_reclaim_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "backlink_intelligence",
      site,
      host,
      url: row.targetUrl || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: 50,
      category: "lost_link_reclaim",
      title: `Check lost backlink from ${row.sourceHost || shortUrl(row.sourceUrl)}`,
      why: `Imported Backlink Analytics marks this link as lost. ${authorityDescription(row)}, anchor=${row.anchor || "—"}, last seen=${row.lastSeen || "—"}.`,
      how: "Check whether the referring page changed, the target URL broke, or the link was intentionally removed; reclaim only if the relationship/context still makes sense.",
      evidenceClass: "vendor_claim",
      automationPermission: "propose",
      reviewStatus: "manual_review",
      evidence: [{ source: "backlink_analytics", importId: row.importId || "", sourceUrl: row.sourceUrl, targetUrl: row.targetUrl, authorityMetric: row.authorityMetric, lastSeen: row.lastSeen, linkState: row.linkState }],
      verificationSteps: [
        "Open the source page and the old target URL.",
        "Confirm whether the link is actually missing or redirected.",
        "If reclaimed, attach live source URL proof and re-import Backlink Analytics.",
        "If not reclaimable, document the reason and close as done, not verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later live-link or Backlink Analytics proof." }
    });
  });
  anchorRows.filter((row) => row.risk === "money_anchor_concentration").slice(0, 10).forEach((row, index) => {
    tasks.push({
      id: `backlink_anchor_review_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "backlink_intelligence",
      site,
      host,
      url: "",
      evidenceId: "",
      status: "todo",
      priority: "P2",
      priorityScore: 54,
      category: "anchor_risk_review",
      title: `Review concentrated anchor text: ${row.anchor}`,
      why: `Imported backlink rows show this anchor ${row.count} times with ${row.moneyIntent ? "commercial/high-intent" : "repeated"} language.`,
      how: "Manually review the top linking pages using this anchor and decide whether the pattern is natural, brand-safe, and contextually relevant.",
      evidence: [{ source: "backlink_intelligence", anchor: row.anchor, count: row.count, sourceHosts: row.sourceHosts }],
      verificationSteps: [
        "Review a sample of source URLs using this anchor.",
        "Record whether the anchor pattern is natural or requires mitigation.",
        "Attach updated Backlink Audit or manual notes before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires manual anchor/context review." }
    });
  });
  return tasks;
}

function collectBacklinkRows(imports, host) {
  const scoped = (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "backlink_analytics" || item.kind === "backlink_audit")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host));
  const selected = selectBacklinkImports(scoped);
  const rowMap = new Map();
  selected.forEach((item) => {
    (Array.isArray(item.rows) ? item.rows : []).forEach((row, index) => {
      const enriched = {
        ...row,
        importId: row.importId || item.id || "",
        importedAt: item.importedAt || item.createdAt || "",
        observedAt: item.observedAt || item.capturedAt || "",
        snapshotScope: normalizeSnapshotScope(item.snapshotScope),
        reportProvider: importProvider(item),
        parserVersion: item.parserVersion || "unknown",
        sourceLabel: item.sourceLabel || "",
        rowEvidenceId: row.rowEvidenceId || stableLinkId(row, item, index),
        site: item.site || "",
        host: item.host || "",
        competitorHosts: row.competitorHosts || item.competitorHosts || []
      };
      const key = stableLinkId(enriched, item, index);
      const current = rowMap.get(key);
      if (!current || importTimestamp(item) >= importTimestamp(current)) rowMap.set(key, enriched);
    });
  });
  const scopes = selected.map((item) => normalizeSnapshotScope(item.snapshotScope));
  return {
    rows: Array.from(rowMap.values()),
    coverage: {
      importCount: selected.length,
      providers: Array.from(new Set(selected.map(importProvider))),
      fullSnapshots: scopes.filter((scope) => scope === "full").length,
      partialSnapshots: scopes.filter((scope) => scope === "partial").length,
      unknownSnapshots: scopes.filter((scope) => scope === "unknown").length,
      status: scopes.length && scopes.every((scope) => scope === "full") ? "full" : scopes.length ? "partial_or_unknown" : "unavailable"
    }
  };
}

function selectBacklinkImports(imports = []) {
  const groups = new Map();
  imports.forEach((item) => {
    const key = `${item.kind}|${importProvider(item)}`;
    const current = groups.get(key) || [];
    current.push(item);
    groups.set(key, current);
  });
  return Array.from(groups.values()).flatMap((group) => {
    const sorted = [...group].sort((a, b) => importTimestamp(a) - importTimestamp(b));
    const full = sorted.filter((item) => normalizeSnapshotScope(item.snapshotScope) === "full");
    const latestFull = full.length ? full[full.length - 1] : null;
    return sorted.filter((item) => item === latestFull || normalizeSnapshotScope(item.snapshotScope) !== "full");
  });
}

function normalizeSnapshotScope(value) {
  const text = String(value || "").trim().toLowerCase();
  return ["full", "partial"].includes(text) ? text : "unknown";
}

function importProvider(item = {}) {
  return String(item.provider || item.metricProvider || item.sourceProduct || item.sourceLabel || "unknown").trim().toLowerCase();
}

function stableLinkId(row = {}, item = {}, index = 0) {
  const provider = importProvider(item);
  const source = String(row.sourceUrl || "").trim().toLowerCase();
  const target = String(row.targetUrl || "").trim().toLowerCase();
  return source || target ? `${provider}|${item.kind || row.sourceType || "backlink"}|${source}|${target}` : `${provider}|${item.kind || "backlink"}|row:${index}`;
}

function importTimestamp(item = {}) {
  const parsed = Date.parse(item.importedAt || item.createdAt || "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function countBacklinkImports(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "backlink_analytics" || item.kind === "backlink_audit")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host))
    .length;
}

function buildDomainRows(analyticsRows, auditRows) {
  const map = new Map();
  analyticsRows.forEach((row) => {
    const key = row.sourceHost || hostFromUrl(row.sourceUrl);
    if (!key) return;
    const current = map.get(key) || emptyDomainRow(key);
    current.analyticsRows += 1;
    current.backlinks += 1;
    current.sourceUrls.add(row.sourceUrl);
    current.targetUrls.add(row.targetUrl);
    current.anchors.add(row.anchor);
    if (row.opportunityType === "declared_competitor_link_candidate") current.competitorLinks += 1;
    if (row.linkState === "lost") current.lostLinks += 1;
    if (row.linkState === "new") current.newLinks += 1;
    addMetricObservation(current.authorityMetricValues, row);
    map.set(key, current);
  });
  auditRows.forEach((row) => {
    const key = row.sourceHost || hostFromUrl(row.sourceUrl);
    if (!key) return;
    const current = map.get(key) || emptyDomainRow(key);
    current.auditRows += 1;
    current.sourceUrls.add(row.sourceUrl);
    current.targetUrls.add(row.targetUrl);
    current.anchors.add(row.anchor);
    if (isRiskReviewCandidate(row)) current.riskLinks += 1;
    if (row.vendorAction === "disavow") current.disavowCandidates += 1;
    if (row.rawToxicScore != null) current.toxicValues.push(row.rawToxicScore);
    map.set(key, current);
  });
  return Array.from(map.values()).map((row) => ({
    domain: row.domain,
    backlinks: row.backlinks,
    analyticsRows: row.analyticsRows,
    auditRows: row.auditRows,
    sourceUrlCount: row.sourceUrls.size,
    targetUrlCount: row.targetUrls.size,
    anchorCount: row.anchors.size,
    authorityMetricGroups: summarizeMetricMap(row.authorityMetricValues),
    averageAuthority: row.authorityMetricValues.size === 1 ? summarizeMetricMap(row.authorityMetricValues)[0].average : null,
    authorityComparisonStatus: row.authorityMetricValues.size > 1 ? "not_comparable_across_metric_families" : row.authorityMetricValues.size === 1 ? "single_metric_family" : "needs_data",
    maxToxicScore: row.toxicValues.length ? Math.max(...row.toxicValues) : null,
    riskLinks: row.riskLinks,
    disavowCandidates: row.disavowCandidates,
    competitorLinks: row.competitorLinks,
    lostLinks: row.lostLinks,
    newLinks: row.newLinks,
    reviewStatus: row.disavowCandidates || row.riskLinks || row.competitorLinks ? "manual_review" : "monitor"
  })).sort((a, b) => b.disavowCandidates - a.disavowCandidates || b.riskLinks - a.riskLinks || b.competitorLinks - a.competitorLinks || a.domain.localeCompare(b.domain));
}

function buildAnchorRows(analyticsRows, auditRows) {
  const map = new Map();
  const seenEvidence = new Set();
  [...analyticsRows, ...auditRows].forEach((row) => {
    const anchor = String(row.anchor || "").trim();
    if (!anchor) return;
    const evidenceIdentity = String(row.rowEvidenceId || stableLinkId(row, {
      provider: row.reportProvider,
      kind: row.sourceType
    })).trim();
    const dedupeKey = `${anchor.toLowerCase()}|${evidenceIdentity}`;
    if (seenEvidence.has(dedupeKey)) return;
    seenEvidence.add(dedupeKey);
    const key = anchor.toLowerCase();
    const current = map.get(key) || { anchor, count: 0, analyticsRows: 0, auditRows: 0, sourceHosts: new Set(), targetUrls: new Set(), riskLinks: 0, competitorLinks: 0, authorityMetricValues: new Map() };
    current.count += 1;
    current.sourceHosts.add(row.sourceHost || hostFromUrl(row.sourceUrl));
    current.targetUrls.add(row.targetUrl);
    if (row.sourceType === "backlink_analytics") current.analyticsRows += 1;
    if (row.sourceType === "backlink_audit") current.auditRows += 1;
    if (isRiskReviewCandidate(row)) current.riskLinks += 1;
    if (row.opportunityType === "declared_competitor_link_candidate") current.competitorLinks += 1;
    addMetricObservation(current.authorityMetricValues, row);
    map.set(key, current);
  });
  return Array.from(map.values()).map((row) => {
    const moneyIntent = isMoneyAnchor(row.anchor);
    return {
      anchor: row.anchor,
      count: row.count,
      sourceHostCount: Array.from(row.sourceHosts).filter(Boolean).length,
      targetUrlCount: Array.from(row.targetUrls).filter(Boolean).length,
      analyticsRows: row.analyticsRows,
      auditRows: row.auditRows,
      riskLinks: row.riskLinks,
      competitorLinks: row.competitorLinks,
      authorityMetricGroups: summarizeMetricMap(row.authorityMetricValues),
      averageAuthority: row.authorityMetricValues.size === 1 ? summarizeMetricMap(row.authorityMetricValues)[0].average : null,
      moneyIntent,
      risk: moneyIntent && row.count >= 3 ? "money_anchor_concentration" : row.riskLinks ? "risk_anchor_review" : "normal",
      sourceHosts: Array.from(row.sourceHosts).filter(Boolean).slice(0, 10)
    };
  }).sort((a, b) => b.riskLinks - a.riskLinks || b.count - a.count || a.anchor.localeCompare(b.anchor)).slice(0, 100);
}

function buildRiskRows(auditRows) {
  return auditRows
    .filter(isRiskReviewCandidate)
    .sort((a, b) => optionalNumber(b.rawToxicScore) - optionalNumber(a.rawToxicScore) || String(a.sourceUrl).localeCompare(String(b.sourceUrl)))
    .slice(0, 100);
}

function buildOpportunityRows(analyticsRows) {
  return analyticsRows
    .filter((row) => row.opportunityType === "declared_competitor_link_candidate")
    .sort((a, b) => authorityMetricKey(a).localeCompare(authorityMetricKey(b)) || optionalNumber(b.authority) - optionalNumber(a.authority) || String(a.sourceUrl).localeCompare(String(b.sourceUrl)))
    .slice(0, 100);
}

function summarizeBacklinkIntelligence({ analyticsRows, auditRows, domainRows, anchorRows, risks, opportunities, nonOwnedTargetCandidates = [], lostLinks, newLinks, tasks }) {
  return {
    importedRows: analyticsRows.length + auditRows.length,
    analyticsRows: analyticsRows.length,
    auditRows: auditRows.length,
    referringDomains: new Set(analyticsRows.map((row) => row.sourceHost).filter(Boolean)).size,
    backlinkRows: analyticsRows.length,
    targetPages: new Set(analyticsRows.map((row) => row.targetUrl).filter(Boolean)).size,
    authorityMetricGroups: summarizeAuthorityMetricRows(analyticsRows),
    averageAuthority: summarizeAuthorityMetricRows(analyticsRows).length === 1 ? summarizeAuthorityMetricRows(analyticsRows)[0].average : null,
    authorityComparisonStatus: summarizeAuthorityMetricRows(analyticsRows).length > 1 ? "not_comparable_across_metric_families" : summarizeAuthorityMetricRows(analyticsRows).length === 1 ? "single_metric_family" : "needs_data",
    riskAssessmentStatus: auditRows.length
      ? auditRows.every((row) => row.reviewStatus === "needs_data")
        ? "needs_data"
        : auditRows.some((row) => row.reviewStatus === "needs_data")
          ? "partial"
          : "available"
      : "unavailable",
    highRiskDomains: domainRows.filter((row) => row.riskLinks > 0 || row.disavowCandidates > 0).length,
    riskLinks: risks.length,
    disavowCandidates: risks.filter((row) => row.vendorAction === "disavow").length,
    outreachOpportunities: opportunities.length,
    competitorLinks: opportunities.length,
    nonOwnedTargetCandidates: nonOwnedTargetCandidates.length,
    lostLinks: lostLinks.length,
    newLinks: newLinks.length,
    anchors: anchorRows.length,
    moneyAnchorRisks: anchorRows.filter((row) => row.risk === "money_anchor_concentration").length,
    tasks: tasks.length
  };
}

function emptyDomainRow(domain) {
  return {
    domain,
    backlinks: 0,
    analyticsRows: 0,
    auditRows: 0,
    sourceUrls: new Set(),
    targetUrls: new Set(),
    anchors: new Set(),
    authorityMetricValues: new Map(),
    toxicValues: [],
    riskLinks: 0,
    disavowCandidates: 0,
    competitorLinks: 0,
    lostLinks: 0,
    newLinks: 0
  };
}

function normalizeAnalyticsRow(row = {}) {
  const configuredCompetitors = new Set([
    ...(Array.isArray(row.competitorHosts) ? row.competitorHosts : [])
  ].map(normalizeHost).filter(Boolean));
  let opportunityType = row.opportunityType || "needs_ownership_data";
  if (opportunityType === "competitor_link_opportunity" && row.competitorStatus !== "declared_competitor") {
    opportunityType = row.ownershipStatus === "owned" ? "own_backlink" : "non_owned_target_candidate";
  }
  if (opportunityType === "non_owned_target_candidate" && configuredCompetitors.has(row.targetHost || hostFromUrl(row.targetUrl))) {
    opportunityType = "declared_competitor_link_candidate";
  }
  return {
    ...row,
    sourceType: "backlink_analytics",
    sourceHost: row.sourceHost || hostFromUrl(row.sourceUrl),
    targetHost: row.targetHost || hostFromUrl(row.targetUrl),
    authority: optionalNumber(row.authority),
    linkState: row.linkState || "active",
    ownershipStatus: row.ownershipStatus || "unknown",
    competitorStatus: row.competitorStatus || "unknown",
    opportunityType,
    reviewStatus: row.reviewStatus || (opportunityType === "own_backlink" ? "observed" : opportunityType === "needs_ownership_data" ? "needs_data" : "manual_review")
  };
}

function normalizeAuditRow(row = {}) {
  const rawToxicScore = optionalNumber(row.rawToxicScore ?? row.toxicScore);
  const vendorActionEvidence = normalizeVendorActionEvidence(row);
  const vendorAction = vendorActionEvidence.value;
  const heuristicReviewBand = row.heuristicReviewBand || heuristicBand(rawToxicScore);
  const reviewStatus = vendorActionEvidence.status === "untrusted_legacy_action"
    ? "needs_data"
    : row.reviewStatus || (rawToxicScore == null && !vendorAction ? "needs_data" : "manual_review");
  return {
    ...row,
    sourceType: "backlink_audit",
    sourceHost: row.sourceHost || hostFromUrl(row.sourceUrl),
    targetHost: row.targetHost || hostFromUrl(row.targetUrl),
    rawToxicScore,
    toxicScore: rawToxicScore,
    vendorAction,
    vendorActionRaw: vendorActionEvidence.raw,
    vendorActionEvidenceStatus: vendorActionEvidence.status,
    vendorActionEvidenceSource: vendorActionEvidence.source,
    recommendedAction: vendorAction,
    heuristicReviewBand,
    riskLevel: vendorAction === "disavow" ? "vendor_disavow_review" : vendorAction === "remove" ? "vendor_remove_review" : heuristicReviewBand,
    derivationSource: vendorAction ? "vendor_export" : rawToxicScore == null ? "not_observed" : "local_heuristic",
    evidenceClass: vendorAction ? "vendor_claim" : rawToxicScore == null ? null : "local_heuristic",
    reviewStatus,
    automationPermission: "propose",
    priorityCeiling: "P2"
  };
}

function isMoneyAnchor(value) {
  return /\b(best|top|free|cheap|buy|pricing|alternative|alternatives|app|tool|software|ai|chat|roleplay|generator)\b/i.test(String(value || ""));
}

function isRiskReviewCandidate(row = {}) {
  return row.reviewStatus !== "needs_data" && (row.vendorAction === "disavow" || row.vendorAction === "remove" || ["elevated_review", "moderate_review"].includes(row.heuristicReviewBand));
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

function authorityDescription(row = {}) {
  const metric = row.authorityMetric || {};
  return `${metric.metricName || row.metricName || "authority metric"}=${display(metric.value ?? row.authority)} (${metric.provider || row.metricProvider || "provider unknown"})`;
}

function authorityMetricKey(row = {}) {
  const metric = row.authorityMetric || {};
  return `${metric.provider || row.metricProvider || "unknown"}|${metric.metricName || row.metricName || "unknown"}|${metric.scale || row.metricScale || "unknown"}`;
}

function addMetricObservation(map, row = {}) {
  const value = optionalNumber(row.authorityMetric?.value ?? row.authority);
  const key = authorityMetricKey(row);
  if (value == null || key.includes("|unknown|")) return;
  const current = map.get(key) || { provider: row.authorityMetric && row.authorityMetric.provider || row.metricProvider || null, metricName: row.authorityMetric && row.authorityMetric.metricName || row.metricName || null, scale: row.authorityMetric && row.authorityMetric.scale || row.metricScale || null, values: [] };
  current.values.push(value);
  map.set(key, current);
}

function summarizeMetricMap(map = new Map()) {
  return Array.from(map.values()).map((group) => ({ provider: group.provider, metricName: group.metricName, scale: group.scale, observedRows: group.values.length, average: mean(group.values) }));
}

function summarizeAuthorityMetricRows(rows = []) {
  const map = new Map();
  rows.forEach((row) => addMetricObservation(map, row));
  return summarizeMetricMap(map);
}

function mean(values = []) {
  if (!values.length) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function numberOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function optionalNumber(value) {
  if (value === "" || value == null) return null;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function numberValue(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function shortUrl(value) {
  return String(value || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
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
  buildBacklinkIntelligenceSnapshot,
  buildBacklinkIntelligenceTasks,
  summarizeBacklinkIntelligence
};

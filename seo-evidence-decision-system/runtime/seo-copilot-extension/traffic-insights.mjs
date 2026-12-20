import { classifyGscTrafficProvenance } from "./gsc-evidence.mjs";

function buildTrafficInsights(snapshot = {}, options = {}) {
  if (!isVerifiedGscSnapshot(snapshot)) {
    return emptyTrafficInsights(snapshot, options, "Traffic insights require a verified GSC/Search Analytics snapshot.");
  }
  const rows = collectRows(snapshot);
  const host = normalizeHost(options.host || snapshot.host || snapshot.site || "");
  const insights = [];
  rows.forEach((row) => {
    const impressions = finiteMetric(row.impressions);
    const clicks = finiteMetric(row.clicks);
    const ctr = row.ctr === "" || row.ctr == null
      ? clicks !== "" && impressions !== "" && impressions > 0 ? safeCtr(clicks, impressions) : ""
      : finiteMetric(normalizeCtr(row.ctr));
    const position = finiteMetric(row.position ?? row.avgPosition ?? row.avg_position);
    if (!row.query || impressions === "" || impressions <= 0) return;
    const expected = position === "" ? "" : expectedCtr(position);
    const base = {
      id: `traffic_insight_${hashText(`${row.query}:${row.page}:${impressions}:${clicks}:${position}`)}`,
      source: "verified_gsc",
      host,
      query: row.query,
      page: row.page || "",
      clicks,
      impressions,
      ctr,
      position,
      expectedCtr: expected,
      expectedCtrBasis: expected === "" ? "unknown" : "generic_unvalidated_prior",
      expectedCtrPrior: expected === "" ? null : { ...CTR_PRIOR_METADATA, value: expected },
      lostClicks: null,
      lostClicksStatus: "not_estimated",
      causal: false,
      automationPermission: "propose",
      allowNewPages: false,
      evidence: {
        snapshotId: snapshot.id || "",
        sourceLabel: snapshot.sourceLabel || snapshot.source || "GSC Search Analytics",
        dateRange: snapshot.dateRange || null
      }
    };
    if (isCtrOpportunity({ impressions, ctr, position })) {
      insights.push({
        ...base,
        type: "ctr_prior_review",
        legacyType: "ctr_opportunity",
        priority: "P2",
        gateStatus: "needs_data",
        confidence: "low",
        title: `Review CTR context for "${row.query}"`,
        reason: `Observed CTR ${formatPct(ctr)} is below a generic position-based prior of ${formatPct(expected)}. The prior is not a forecast and does not establish lost clicks or a page defect.`,
        strategy: "Segment the verified GSC rows by query intent, device, country, time window and SERP appearance; inspect the live SERP shape before proposing any snippet or visible-page change.",
        action: "investigate_ctr_context",
        requiredChecks: TRAFFIC_CONTEXT_CHECKS
      });
    }
    if (isLowRankOpportunity({ impressions, position })) {
      insights.push({
        ...base,
        type: "ranking_observation",
        legacyType: "ranking_opportunity",
        priority: "P2",
        gateStatus: "manual_review",
        confidence: "medium",
        title: `Investigate ranking context for "${row.query}"`,
        reason: `Verified GSC reports ${impressions} impressions at average position ${formatDecimal(position)}; this is an observation, not evidence that expanding copy or adding links will improve ranking.`,
        strategy: "Confirm intent, locale, device, country, time-window and SERP-shape differences, then formulate a reversible experiment if the owned page is a suitable match.",
        action: "investigate_ranking_context",
        requiredChecks: TRAFFIC_CONTEXT_CHECKS
      });
    }
  });
  const cannibalization = buildCannibalizationInsights(rows, snapshot, host);
  const all = [...insights, ...cannibalization].sort((a, b) => priorityScore(b.priority) - priorityScore(a.priority) || numberValue(b.impressions) - numberValue(a.impressions));
  return {
    ok: true,
    source: "verified_gsc",
    evidenceTier: snapshot.evidenceTier || "unverified",
    providerVerified: snapshot.providerVerified === true,
    snapshotId: snapshot.id || "",
    host,
    rowCount: rows.length,
    insightCount: all.length,
    summary: summarizeInsights(all),
    insights: all.slice(0, options.limit || 100)
  };
}

function emptyTrafficInsights(snapshot = {}, options = {}, reason = "No verified GSC rows available.") {
  const provenance = classifyGscTrafficProvenance(snapshot);
  return {
    ok: true,
    source: "verified_gsc",
    evidenceTier: provenance.evidenceTier,
    providerVerified: provenance.providerVerified,
    snapshotId: snapshot.id || "",
    host: normalizeHost(options.host || snapshot.host || snapshot.site || ""),
    rowCount: 0,
    insightCount: 0,
    summary: { total: 0, priorityCounts: {}, typeCounts: {}, estimatedLostClicks: null, estimatedLostClicksStatus: "not_estimated" },
    insights: [],
    reason,
    integrity: [
      "Traffic insights are generated only from verified GSC/Search Analytics query/page rows.",
      "Unavailable bridges, manual traffic rows, third-party estimates, and unverified snapshots do not create CTR/ranking/cannibalization tasks.",
      "Position-based CTR is a generic, site-uncalibrated heuristic used only for P2 triage; it never establishes expected performance, lost clicks, a forecast, or causal SEO impact."
    ]
  };
}

function isVerifiedGscTrafficSnapshot(snapshot = {}) {
  if (!snapshot || typeof snapshot !== "object") return false;
  if (snapshot.status && snapshot.status !== "available") return false;
  return classifyGscTrafficProvenance(snapshot).usable === true;
}

function isVerifiedGscSnapshot(snapshot = {}) {
  if (!isVerifiedGscTrafficSnapshot(snapshot)) return false;
  return collectRows(snapshot).some((row) => row.query && row.page);
}

function buildTrafficInsightTasks(insights = [], input = {}) {
  const now = new Date().toISOString();
  const host = normalizeHost(input.host || input.site || "");
  return insights.map((insight, index) => ({
    id: `traffic_task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: "traffic_insight",
    site: host || insight.host || "",
    host: host || insight.host || "",
    url: insight.page || "",
    keyword: insight.query || "",
    evidenceId: insight.id || "",
    status: "todo",
    priority: "P2",
    priorityScore: priorityScore("P2"),
    category: insight.type === "ctr_prior_review" ? "serp_ctr_review" : insight.type === "multi_page_ownership_review" ? "page_ownership_review" : "search_performance_review",
    title: insight.title || "Traffic insight task",
    why: insight.reason || "",
    how: insight.strategy || "",
    evidence: [insight.evidence || {}],
    automationPermission: "propose",
    allowNewPages: false,
    causal: false,
    causalClaim: false,
    changeProposal: {
      mode: "investigation_only",
      applyApproval: { required: true, approved: false },
      publishApproval: { required: true, approved: false, independentFromApply: true }
    },
    uxGuard: {
      required: true,
      desktopViewport: "1440x900",
      mobileViewport: "390x844",
      checks: ["visible DOM and landmark diff", "first viewport and primary CTA", "overlap and clipping", "accessibility review"]
    },
    verificationSteps: [
      "Collect segmented GSC evidence for the same query/page by device, country, locale, time window and available SERP appearance.",
      "Review query intent, page ownership and the live SERP shape; record unknown dimensions as unknown.",
      "If a change is proposed, preview it and pass desktop/mobile UX Guard before requesting apply approval.",
      "Request a separate publish approval; later observations must not be described as causal without a valid control or counterfactual."
    ],
    proof: { required: true, status: "missing", note: "Completion requires the investigation evidence. SEO improvement remains unknown until valid follow-up evidence is evaluated." }
  }));
}

function collectRows(snapshot) {
  const rows = [];
  if (Array.isArray(snapshot.rows)) rows.push(...snapshot.rows);
  if (snapshot.scope && snapshot.scope.site && Array.isArray(snapshot.scope.site.topQueries)) rows.push(...snapshot.scope.site.topQueries);
  if (snapshot.scope && snapshot.scope.page && Array.isArray(snapshot.scope.page.topQueries)) rows.push(...snapshot.scope.page.topQueries);
  const seen = new Set();
  return rows
    .map(normalizeInsightRow)
    .filter((row) => row.query)
    .filter((row) => {
      const key = `${row.query}\n${row.page}\n${row.date}\n${row.device}\n${row.country}\n${row.locale}\n${row.searchAppearance}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function normalizeInsightRow(row = {}) {
  return {
    query: String(row.query || row.keyword || "").trim(),
    page: String(row.page || row.url || "").trim(),
    clicks: numberValueOrBlank(row.clicks),
    impressions: numberValueOrBlank(row.impressions),
    ctr: row.ctr == null || row.ctr === "" ? "" : normalizeCtr(row.ctr),
    position: numberValueOrBlank(row.position ?? row.avgPosition ?? row.avg_position),
    date: String(row.date || ""),
    device: String(row.device || ""),
    country: String(row.country || ""),
    locale: String(row.locale || row.language || ""),
    searchAppearance: String(row.searchAppearance || row.search_appearance || row.serpFeature || "")
  };
}

function isCtrOpportunity({ impressions, ctr, position }) {
  if (![impressions, ctr, position].every((value) => value !== "" && Number.isFinite(Number(value)))) return false;
  if (impressions < 100 || position <= 0 || position > 12) return false;
  return ctr < expectedCtr(position) * 0.75;
}

function isLowRankOpportunity({ impressions, position }) {
  if (![impressions, position].every((value) => value !== "" && Number.isFinite(Number(value)))) return false;
  return impressions >= 250 && position >= 5 && position <= 20;
}

function buildCannibalizationInsights(rows, snapshot, host) {
  const grouped = new Map();
  rows.forEach((row) => {
    if (!row.query || !row.page) return;
    const current = grouped.get(row.query) || new Map();
    const page = current.get(row.page) || { ...row, clicks: 0, clicksKnown: true, impressions: 0, positionWeighted: 0, positionWeight: 0 };
    const impressions = numberValue(row.impressions);
    if (row.clicks === "" || row.clicks == null || !Number.isFinite(Number(row.clicks))) {
      page.clicksKnown = false;
    } else {
      page.clicks += Number(row.clicks);
    }
    page.impressions += impressions;
    if (row.position !== "" && row.position != null) {
      page.positionWeighted += numberValue(row.position) * Math.max(1, impressions);
      page.positionWeight += Math.max(1, impressions);
    }
    current.set(row.page, page);
    grouped.set(row.query, current);
  });
  const insights = [];
  grouped.forEach((pages, query) => {
    const pageRows = Array.from(pages.values()).filter((row) => row.impressions >= 50);
    if (pageRows.length < 2) return;
    const totalImpressions = pageRows.reduce((sum, row) => sum + row.impressions, 0);
    if (totalImpressions < 300) return;
    const topPages = pageRows.sort((a, b) => b.impressions - a.impressions).slice(0, 3);
    const clicksKnown = topPages.every((row) => row.clicksKnown);
    const totalClicks = clicksKnown ? topPages.reduce((sum, row) => sum + row.clicks, 0) : "";
    insights.push({
      id: `traffic_insight_${hashText(`cannibal:${query}:${topPages.map((row) => row.page).join("|")}`)}`,
      source: "verified_gsc",
      type: "multi_page_ownership_review",
      legacyType: "cannibalization_risk",
      priority: "P2",
      gateStatus: "needs_data",
      confidence: "low",
      host,
      query,
      page: topPages[0].page,
      clicks: totalClicks,
      impressions: totalImpressions,
      ctr: clicksKnown ? safeCtr(totalClicks, totalImpressions) : "",
      position: topPages[0].positionWeight ? topPages[0].positionWeighted / topPages[0].positionWeight : "",
      expectedCtr: "",
      expectedCtrBasis: "unknown",
      expectedCtrPrior: null,
      lostClicks: null,
      lostClicksStatus: "not_estimated",
      causal: false,
      automationPermission: "propose",
      allowNewPages: false,
      title: `Review page ownership for "${query}"`,
      reason: `${topPages.length} pages received impressions for the same query. This alone does not establish cannibalization because multiple intents, locales, devices, countries, time windows or SERP shapes can legitimately surface different pages.`,
      strategy: `Review ownership without merging, canonicalizing or redirecting by default. Compare intent and segmented evidence for: ${topPages.map((row) => row.page).join(", ")}`,
      action: "review_multi_page_ownership",
      decision: "cannibalization_not_established",
      prohibitedDefaultActions: ["merge", "canonical", "redirect", "noindex", "delete"],
      requiredChecks: TRAFFIC_CONTEXT_CHECKS,
      evidence: {
        snapshotId: snapshot.id || "",
        sourceLabel: snapshot.sourceLabel || snapshot.source || "GSC Search Analytics",
        pages: topPages.map((row) => row.page)
      }
    });
  });
  return insights;
}

function expectedCtr(position) {
  if (position === "" || position == null || !Number.isFinite(Number(position)) || Number(position) <= 0) return "";
  const rank = Math.max(1, Math.round(numberValue(position)));
  if (rank <= 1) return 0.28;
  if (rank === 2) return 0.16;
  if (rank === 3) return 0.11;
  if (rank === 4) return 0.08;
  if (rank === 5) return 0.06;
  if (rank <= 7) return 0.04;
  if (rank <= 10) return 0.025;
  if (rank <= 20) return 0.01;
  return 0.004;
}

const CTR_PRIOR_METADATA = Object.freeze({
  evidenceClass: "local_heuristic",
  role: "generic_unvalidated_position_ctr_prior",
  calibrationStatus: "not_calibrated_to_site",
  forecastEligible: false,
  limitations: [
    "Not calibrated to this site's query mix, country, device, time window or SERP features.",
    "Its output is a triage screen, not expected performance or a click forecast.",
    "Must not be used to assert lost clicks, ranking impact or a causal outcome."
  ]
});

const TRAFFIC_CONTEXT_CHECKS = Object.freeze([
  "query intent and multi-intent SERP",
  "locale/language",
  "device",
  "country",
  "comparable time window and seasonality",
  "SERP shape and search appearance"
]);

function summarizeInsights(insights) {
  return {
    total: insights.length,
    priorityCounts: countBy(insights, "priority"),
    typeCounts: countBy(insights, "type"),
    estimatedLostClicks: null,
    estimatedLostClicksStatus: "not_estimated"
  };
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function numberValue(value) {
  if (typeof value === "string" && value.trim().endsWith("%")) return Number(value.replace("%", "")) / 100 || 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberValueOrBlank(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text) return "";
  if (text.endsWith("%")) {
    const parsedPercent = Number(text.slice(0, -1));
    return Number.isFinite(parsedPercent) ? parsedPercent / 100 : "";
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : "";
}

function finiteMetric(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : "";
}

function normalizeCtr(value) {
  const n = numberValue(value);
  return n > 1 ? n / 100 : n;
}

function safeCtr(clicks, impressions) {
  return impressions ? clicks / impressions : 0;
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function formatPct(value) {
  return Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(1)}%` : "unknown";
}

function formatDecimal(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(1) : "unknown";
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildTrafficInsightTasks,
  buildTrafficInsights,
  expectedCtr,
  isVerifiedGscTrafficSnapshot,
  isVerifiedGscSnapshot,
  isCtrOpportunity,
  isLowRankOpportunity
};

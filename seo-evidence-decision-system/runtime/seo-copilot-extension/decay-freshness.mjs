import { isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";

const DEFAULT_REVIEW_DECLINE = -0.3;

function buildDecayFreshnessSnapshot(db = {}, options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const generatedAt = options.generatedAt || new Date().toISOString();
  const trafficSnapshots = filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscTrafficSnapshot);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const rows = buildRowsFromTraffic(trafficSnapshots, latest(siteAudits), {
    ...options,
    generatedAt,
    annotations: collectAnnotations(db, trafficSnapshots, options)
  });
  const tasks = buildDecayFreshnessTasks(rows, { host, site: options.site || host });
  const summary = summarizeRows(rows, tasks);
  return {
    ok: true,
    id: options.id || `decay_freshness_${Date.now()}`,
    createdAt: generatedAt,
    site: String(options.site || host || ""),
    host,
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary,
    integrity: [
      "Traffic-change review uses verified GSC observations; a directional comparison is not a causal diagnosis.",
      "Page age, a year token, or a review date alone does not prove that content is stale or needs rewriting.",
      "Low-sample, missing temporal-intent, seasonality, algorithm-update, dimension, and change-log evidence remains needs_data or statistically_uncertain.",
      "All tasks are P2 propose-only investigations. They do not create pages, alter visible content, or claim SEO improvement."
    ]
  };
}

function buildRowsFromTraffic(snapshots, siteAudit, options = {}) {
  const pageMap = new Map();
  (Array.isArray(snapshots) ? snapshots : []).forEach((snapshot) => {
    collectPageRows(snapshot).forEach((row, rowIndex) => {
      const page = row.page || row.url;
      if (!page) return;
      const item = pageMap.get(page) || { page, points: [], sourceSnapshots: new Set(), contexts: [] };
      const date = observationDate(row, snapshot);
      item.points.push({
        date,
        clicks: numberValueOrBlank(row.clicks),
        impressions: numberValueOrBlank(row.impressions),
        snapshotId: String(snapshot.id || ""),
        sourceRole: String(row.__sourceRole || "rows"),
        observationId: String(row.__observationId || rowIndex)
      });
      item.contexts.push(pageContextFromObservation(snapshot, row));
      item.sourceSnapshots.add(snapshot.id || "");
      pageMap.set(page, item);
    });
  });
  const crawlByUrl = new Map(((siteAudit && siteAudit.pages) || []).map((page) => [page.url, page]));
  return Array.from(pageMap.values())
    .map((item) => classifyPage(item, crawlByUrl.get(item.page), options))
    .sort(sortRows);
}

function collectPageRows(snapshot = {}) {
  const directRows = Array.isArray(snapshot.rows) ? snapshot.rows.filter((row) => row.page || row.url) : [];
  if (directRows.length) return directRows.map((row, index) => ({ ...row, __sourceRole: "rows", __observationId: index }));
  if (snapshot.scope && snapshot.scope.page && snapshot.scope.page.url && snapshot.scope.page.totals) {
    const trend = Array.isArray(snapshot.scope.page.trend) ? snapshot.scope.page.trend : [];
    if (trend.length) return trend.map((row, index) => ({ ...row, page: snapshot.scope.page.url, __sourceRole: "page_trend", __observationId: index }));
    return [{ page: snapshot.scope.page.url, ...snapshot.scope.page.totals, __sourceRole: "page_totals", __observationId: 0 }];
  }
  const topPages = Array.isArray(snapshot.topPages)
    ? snapshot.topPages
    : snapshot.scope && snapshot.scope.site && Array.isArray(snapshot.scope.site.topPages)
      ? snapshot.scope.site.topPages
      : [];
  return topPages.map((row, index) => ({ ...row, page: row.page || row.url || row.field, __sourceRole: "top_pages", __observationId: index }));
}

function classifyPage(item, crawlPage = {}, options = {}) {
  const context = mergePageContext(item.contexts, crawlPage, options, item.page);
  const points = aggregatePoints(item.points);
  const sourceSnapshots = Array.from(item.sourceSnapshots).filter(Boolean);
  const lastmod = contentLastModified(context);
  const ageDays = lastmod ? daysBetween(lastmod, options.generatedAt) : "";
  const temporalIntent = triState(firstDefined(context.temporalIntent, context.queryTemporalIntent));
  const freshnessEvidence = normalizeFreshnessEvidence(context);
  const freshnessStatus = classifyFreshness({ temporalIntent, freshnessEvidence, context });
  const comparison = comparePeriods(points, context, options);
  const overallStatus = chooseOverallStatus(comparison, freshnessStatus, points.filter((point) => point.date).length);
  const annotations = annotationsForPage(options.annotations, item.page);
  return {
    page: item.page,
    status: overallStatus,
    outcomeStatus: comparison.outcomeStatus,
    freshnessStatus,
    reviewStatus: overallStatus === "pass" || overallStatus === "not_applicable" ? overallStatus : "manual_review",
    priority: overallStatus === "manual_review" ? "P2" : "P3",
    priorityCeiling: "P2",
    recentClicks: comparison.recent.clicks,
    previousClicks: comparison.previous.clicks,
    clickChangePct: comparison.clickChangePct,
    recentImpressions: comparison.recent.impressions,
    previousImpressions: comparison.previous.impressions,
    impressionChangePct: comparison.impressionChangePct,
    pointCount: points.length,
    datedPointCount: points.filter((point) => point.date).length,
    periodPointCounts: comparison.periodPointCounts,
    lastmod,
    ageDays,
    temporalIntent,
    freshnessEvidence,
    samplePolicyPassed: comparison.samplePolicyPassed,
    confounders: {
      seasonalityReviewed: explicitBoolean(context.seasonalityReviewed),
      algorithmUpdatesReviewed: explicitBoolean(context.algorithmUpdatesReviewed ?? context.algorithmUpdateReviewed),
      releaseHistoryReviewed: explicitBoolean(context.releaseHistoryReviewed ?? context.changeLogReviewed),
      queryDeviceCountryReviewed: explicitBoolean(context.queryDeviceCountryReviewed ?? context.dimensionsReviewed),
      brandNonBrandReviewed: explicitBoolean(context.brandNonBrandReviewed)
    },
    annotations,
    sourceSnapshots,
    reason: buildReason({ comparison, freshnessStatus, temporalIntent, freshnessEvidence, ageDays, annotations }),
    recommendedAction: buildRecommendedAction({ comparison, freshnessStatus, temporalIntent })
  };
}

function comparePeriods(points, context, options) {
  const blank = {
    outcomeStatus: "awaiting_followup",
    previous: { clicks: "", impressions: "" },
    recent: { clicks: points[0] ? points[0].clicks : "", impressions: points[0] ? points[0].impressions : "" },
    clickChangePct: "",
    impressionChangePct: "",
    periodPointCounts: { previous: 0, recent: points.length },
    samplePolicyPassed: null,
    declineCandidate: false
  };
  const dated = points.filter((point) => validObservationDate(point.date));
  const distinctDates = new Set(dated.map((point) => point.date));
  if (dated.length < 2 || distinctDates.size < 2) return blank;
  const sorted = [...dated].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const mid = Math.floor(sorted.length / 2);
  const previousPoints = sorted.slice(0, Math.max(1, mid));
  const recentPoints = sorted.slice(Math.max(1, mid));
  const previous = sumPoints(previousPoints);
  const recent = sumPoints(recentPoints);
  const clickComparable = metricComparable(previousPoints, recentPoints, "clicks");
  const impressionComparable = metricComparable(previousPoints, recentPoints, "impressions");
  const clickChangePct = clickComparable ? pctChange(recent.clicks, previous.clicks) : "";
  const impressionChangePct = impressionComparable ? pctChange(recent.impressions, previous.impressions) : "";
  if (!clickComparable && !impressionComparable) return {
    ...blank,
    previous,
    recent,
    periodPointCounts: { previous: previousPoints.length, recent: recentPoints.length }
  };
  const threshold = finiteNumber(options.reviewDeclineThreshold ?? context.reviewDeclineThreshold, DEFAULT_REVIEW_DECLINE);
  const declineCandidate = (clickChangePct !== "" && clickChangePct <= threshold)
    || (impressionChangePct !== "" && impressionChangePct <= threshold);
  const samplePolicyPassed = explicitBoolean(context.minimumSamplePassed ?? context.samplePolicyPassed ?? options.minimumSamplePassed);
  const confoundersReviewed = [
    context.seasonalityReviewed,
    context.algorithmUpdatesReviewed ?? context.algorithmUpdateReviewed,
    context.releaseHistoryReviewed ?? context.changeLogReviewed,
    context.queryDeviceCountryReviewed ?? context.dimensionsReviewed,
    context.brandNonBrandReviewed
  ].every((value) => value === true);
  let outcomeStatus = "observed_change";
  if (declineCandidate) {
    outcomeStatus = samplePolicyPassed === true && confoundersReviewed ? "observed_change" : "statistically_uncertain";
  }
  return {
    outcomeStatus,
    previous,
    recent,
    clickChangePct,
    impressionChangePct,
    periodPointCounts: { previous: previousPoints.length, recent: recentPoints.length },
    samplePolicyPassed,
    declineCandidate
  };
}

function classifyFreshness({ temporalIntent, freshnessEvidence, context }) {
  if (temporalIntent === false) return "not_applicable";
  if (temporalIntent == null) return "needs_data";
  if (freshnessEvidence.outdated === true) return "manual_review";
  if (freshnessEvidence.reviewDue === true) return "manual_review";
  if (freshnessEvidence.outdated === false && freshnessEvidence.reviewDue !== true) return "pass";
  if (context.freshnessReviewed === true) return "pass";
  return "needs_data";
}

function chooseOverallStatus(comparison, freshnessStatus, datedPointCount) {
  if (comparison.outcomeStatus === "statistically_uncertain" || comparison.declineCandidate || freshnessStatus === "manual_review") return "manual_review";
  if (datedPointCount < 2 || comparison.outcomeStatus === "awaiting_followup" || freshnessStatus === "needs_data") return "needs_data";
  if (freshnessStatus === "not_applicable" && comparison.outcomeStatus === "observed_change") return "not_applicable";
  return "pass";
}

function buildDecayFreshnessTasks(rows = [], options = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((row) => row.status === "manual_review")
    .map((row, index) => {
      const trafficReview = row.outcomeStatus === "statistically_uncertain"
        || row.outcomeStatus === "observed_change" && (row.clickChangePct < 0 || row.impressionChangePct < 0);
      return {
        id: `decay_freshness_task_${hashText(`${options.host || options.site || ""}:${row.page}:${trafficReview ? "traffic" : "freshness"}`)}`,
        stableKey: `decay_freshness:${options.host || options.site || ""}:${row.page}:${trafficReview ? "traffic" : "freshness"}`,
        createdAt: now,
        updatedAt: now,
        source: "decay_freshness",
        site: options.site || "",
        host: options.host || "",
        url: row.page,
        evidenceId: (row.sourceSnapshots || []).join("; "),
        status: "todo",
        reviewStatus: "manual_review",
        priority: "P2",
        priorityScore: 50,
        priorityCeiling: "P2",
        category: trafficReview ? "traffic_change_investigation" : "freshness_evidence_review",
        title: trafficReview ? `Investigate observed traffic change: ${row.page}` : `Review temporal freshness evidence: ${row.page}`,
        why: row.reason,
        how: row.recommendedAction,
        evidenceClass: "local_heuristic",
        outcomeStatus: row.outcomeStatus,
        automationPermission: "propose",
        allowNewPages: false,
        uxGuardRequired: true,
        applyApprovalRequired: true,
        publishApprovalRequired: true,
        causalClaimAllowed: false,
        outcomeEligible: false,
        implementationTemplateEligible: false,
        evidence: [{
          source: "decay_freshness",
          page: row.page,
          previousClicks: row.previousClicks,
          recentClicks: row.recentClicks,
          clickChangePct: row.clickChangePct,
          previousImpressions: row.previousImpressions,
          recentImpressions: row.recentImpressions,
          impressionChangePct: row.impressionChangePct,
          temporalIntent: row.temporalIntent,
          freshnessEvidence: row.freshnessEvidence,
          confounders: row.confounders,
          annotations: row.annotations,
          sourceSnapshots: row.sourceSnapshots
        }],
        verificationSteps: [
          "Segment the same page by query, brand/non-brand, device, country, locale, and comparable date window; keep low samples unknown.",
          "Review seasonality, Search algorithm annotations, SERP changes, release history, tracking changes, and demand shifts before choosing a hypothesis.",
          "If a visible change is still justified, record a specific hypothesis and baseline, pass desktop/mobile UX Guard, and obtain separate apply and publish approvals.",
          "Repeat the predeclared comparison window and report observed or statistically uncertain change; do not claim causality without a valid control and diagnostics."
        ],
        proof: { required: true, status: "missing", note: "Verification requires the investigation evidence and a later comparable observation; task completion is not proof of SEO improvement." }
      };
    });
}

function summarizeRows(rows, tasks) {
  const count = (predicate) => rows.filter(predicate).length;
  return {
    pages: rows.length,
    observedChanges: count((row) => row.outcomeStatus === "observed_change"),
    statisticallyUncertain: count((row) => row.outcomeStatus === "statistically_uncertain"),
    noMeasurableChange: null,
    awaitingFollowup: count((row) => row.outcomeStatus === "awaiting_followup"),
    freshnessManualReview: count((row) => row.freshnessStatus === "manual_review"),
    freshnessNeedsData: count((row) => row.freshnessStatus === "needs_data"),
    freshnessNotApplicable: count((row) => row.freshnessStatus === "not_applicable"),
    manualReview: count((row) => row.status === "manual_review"),
    needsData: count((row) => row.status === "needs_data"),
    pass: count((row) => row.status === "pass"),
    notApplicable: count((row) => row.status === "not_applicable"),
    tasks: tasks.length,
    ready: rows.some((row) => row.status !== "needs_data")
  };
}

function mergePageContext(contexts = [], crawlPage = {}, options = {}, page) {
  const pageContexts = options.pageContexts && typeof options.pageContexts === "object" ? options.pageContexts : {};
  return [...contexts, crawlPage, pageContexts[page] || {}].reduce((acc, item) => {
    Object.entries(item || {}).forEach(([key, value]) => {
      if (value !== "" && value != null) acc[key] = value;
    });
    return acc;
  }, {});
}

function normalizeFreshnessEvidence(context = {}) {
  const reviewDueAt = firstKnown(context.reviewDueAt, context.staleAfter, context.stale_after);
  const reviewDue = context.reviewDue === true || (reviewDueAt ? Date.parse(reviewDueAt) <= Date.now() : null);
  return {
    outdated: explicitBoolean(context.outdatedEvidence ?? context.outdatedFactsObserved ?? context.factualStalenessObserved),
    reviewDue,
    reviewDueAt,
    evidenceRefs: Array.isArray(context.freshnessEvidenceRefs) ? context.freshnessEvidenceRefs : []
  };
}

function collectAnnotations(db, snapshots, options) {
  return [
    ...(Array.isArray(options.annotations) ? options.annotations : []),
    ...(Array.isArray(db.algorithmAnnotations) ? db.algorithmAnnotations : []),
    ...(Array.isArray(db.releaseAnnotations) ? db.releaseAnnotations : []),
    ...snapshots.flatMap((snapshot) => Array.isArray(snapshot.annotations) ? snapshot.annotations : [])
  ];
}

function annotationsForPage(annotations, page) {
  return (Array.isArray(annotations) ? annotations : []).filter((item) => !item.page && !item.url || item.page === page || item.url === page);
}

function buildReason({ comparison, freshnessStatus, temporalIntent, freshnessEvidence, ageDays, annotations }) {
  const parts = [];
  if (comparison.outcomeStatus === "observed_change" && comparison.declineCandidate) parts.push("A directional decline crossed the local review threshold and the declared sample/confounder checks passed; this is still an observation, not a cause.");
  if (comparison.outcomeStatus === "observed_change" && !comparison.declineCandidate) parts.push("Comparable observations are available, but no decline crossed the local review threshold. This is an observed threshold result, not an equivalence or no-change finding.");
  if (comparison.outcomeStatus === "statistically_uncertain") parts.push("A directional decline crossed the local review threshold, but sample or confounder review is incomplete; direction and cause remain uncertain.");
  if (comparison.outcomeStatus === "awaiting_followup") parts.push("At least two dated comparable GSC observations are required for a directional comparison.");
  if (temporalIntent == null) parts.push("Query temporal intent is unknown, so page age cannot establish a freshness need.");
  if (freshnessStatus === "not_applicable") parts.push("The supplied intent is non-temporal; age alone is not a degradation signal.");
  if (freshnessStatus === "manual_review") parts.push(freshnessEvidence.outdated === true ? "Supplied evidence marks facts as potentially outdated and requires human review." : "A declared review date is due; this schedules review but does not prove the claim is false.");
  if (ageDays !== "") parts.push(`Observed page age is ${ageDays} days; no universal age threshold is applied.`);
  if (annotations.length) parts.push(`${annotations.length} relevant annotation(s) must be considered before attribution.`);
  return parts.join(" ");
}

function buildRecommendedAction({ comparison, freshnessStatus, temporalIntent }) {
  if (["observed_change", "statistically_uncertain"].includes(comparison.outcomeStatus)) {
    return "Investigate query/page losses by brand, device, country, locale and date; review seasonality, algorithm/SERP and release annotations; then propose a bounded experiment only if evidence supports one. Do not rewrite, merge, redirect, or create a page from this comparison alone.";
  }
  if (freshnessStatus === "manual_review") return "Verify the time-sensitive facts and source dates. Propose only the smallest evidence-backed correction; any visible change requires desktop/mobile UX Guard and separate apply/publish approval.";
  if (temporalIntent == null) return "Classify query/page temporal intent and attach factual freshness evidence before proposing an update.";
  return "Continue comparable observation; no content change is authorized by this row.";
}

function aggregatePoints(points) {
  const observations = new Set();
  const map = new Map();
  points.forEach((point) => {
    const date = validObservationDate(point.date) ? String(point.date).slice(0, 10) : "";
    const observationKey = `${point.snapshotId || ""}\n${point.sourceRole || ""}\n${date}\n${point.observationId || ""}`;
    if (observations.has(observationKey)) return;
    observations.add(observationKey);
    const key = date ? `date:${date}` : `undated:${point.snapshotId || ""}:${point.sourceRole || ""}`;
    const current = map.get(key) || { date, clicks: "", impressions: "" };
    current.clicks = addKnown(current.clicks, point.clicks);
    current.impressions = addKnown(current.impressions, point.impressions);
    map.set(key, current);
  });
  return Array.from(map.values());
}

function observationDate(row = {}, snapshot = {}) {
  const explicit = firstKnown(row.date, row.observedAt, row.windowEnd, row.endDate);
  if (validObservationDate(explicit)) return String(explicit).slice(0, 10);
  const range = snapshot.dateRange && typeof snapshot.dateRange === "object" ? snapshot.dateRange : {};
  const rangeEnd = firstKnown(range.endDate, range.end, range.to, snapshot.windowEnd, snapshot.endDate);
  if (validObservationDate(rangeEnd)) return String(rangeEnd).slice(0, 10);
  return "";
}

function validObservationDate(value) {
  return Boolean(value && !Number.isNaN(Date.parse(String(value))));
}

function metricComparable(previousPoints, recentPoints, field) {
  return previousPoints.some((point) => point[field] !== "") && recentPoints.some((point) => point[field] !== "");
}

function pageContextFromObservation(snapshot = {}, row = {}) {
  const safeSnapshot = { ...snapshot };
  ["rows", "topPages", "scope", "capturedAt", "receivedAt", "createdAt", "importedAt", "updatedAt"].forEach((key) => delete safeSnapshot[key]);
  const safeRow = { ...row };
  delete safeRow.__sourceRole;
  delete safeRow.__observationId;
  return { ...safeSnapshot, ...safeRow };
}

function contentLastModified(context = {}) {
  if (context.lastmodSource && !/crawl|cms|sitemap|content|editorial/i.test(String(context.lastmodSource))) return "";
  const declaredModifiedAt = /crawl|cms|sitemap|content|editorial/i.test(String(context.modifiedAtSource || context.contentDateSource || ""))
    ? context.modifiedAt
    : "";
  return firstKnown(context.lastmod, context.contentModifiedAt, context.cmsModifiedAt, context.dateModified, declaredModifiedAt);
}

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function sumPoints(points) {
  return points.reduce((acc, point) => ({
    clicks: addKnown(acc.clicks, point.clicks),
    impressions: addKnown(acc.impressions, point.impressions)
  }), { clicks: "", impressions: "" });
}

function pctChange(recent, previous) {
  if (recent === "" || previous === "" || previous === 0) return "";
  return (recent - previous) / previous;
}

function sortRows(a, b) {
  return priorityScore(b.priority) - priorityScore(a.priority)
    || Math.abs(numberValue(b.clickChangePct)) - Math.abs(numberValue(a.clickChangePct));
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 25;
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host || String(value || "").includes(host);
  });
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function daysBetween(start, end) {
  const a = Date.parse(start);
  const b = Date.parse(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function addKnown(left, right) {
  if (left === "" && right === "") return "";
  return numberValue(left) + numberValue(right);
}

function numberValueOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function numberValue(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function finiteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function explicitBoolean(value) {
  return value === true ? true : value === false ? false : null;
}

function triState(value) {
  if (value === true || value === false) return value;
  return null;
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== "");
}

function firstKnown(...values) {
  return firstDefined(...values) || "";
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return normalizeHost(value);
  }
}

export {
  buildDecayFreshnessSnapshot
};

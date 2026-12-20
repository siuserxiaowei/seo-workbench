import { buildTrafficInsights, isVerifiedGscSnapshot } from "./traffic-insights.mjs";

function buildBusinessImpactForecast(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const trafficSnapshot = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscSnapshot));
  const conversionSnapshots = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const trafficInsights = trafficSnapshot ? buildTrafficInsights(trafficSnapshot, { host, limit: input.limit || 200 }) : emptyTrafficInsights(host);
  const conversionRows = conversionSnapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({
    ...row,
    snapshotId: snapshot.id || "",
    sourceLabel: snapshot.sourceLabel || snapshot.source || "Conversion CSV"
  })) : []);
  const forecastRows = (trafficInsights.insights || [])
    .filter((insight) => insight && insight.lostClicksStatus === "estimated_with_calibrated_model" && isFiniteNonNegative(insight.lostClicks))
    .map((insight) => buildForecastRow(insight, conversionRows, { host }))
    .sort((a, b) => b.priorityScore - a.priorityScore || number(b.estimatedValue) - number(a.estimatedValue) || number(b.estimatedClickGain) - number(a.estimatedClickGain))
    .slice(0, input.limit || 100);
  const tasks = buildBusinessImpactTasks(forecastRows, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `business_impact_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    source: "business_impact_forecast",
    trafficSnapshotId: trafficSnapshot && trafficSnapshot.id || "",
    conversionSnapshotCount: conversionSnapshots.length,
    rowCount: forecastRows.length,
    taskCount: tasks.length,
    rows: forecastRows,
    tasks,
    summary: summarizeForecastRows(forecastRows, tasks, {
      trafficRows: trafficSnapshot && Array.isArray(trafficSnapshot.rows) ? trafficSnapshot.rows.length : 0,
      conversionRows: conversionRows.length,
      trafficInsights: trafficInsights.insightCount || 0
    }),
    integrity: [
      "Business Impact Forecast joins verified GSC/Search Analytics opportunities with imported GA4/product analytics/conversion CSV rows.",
      "Current traffic insights intentionally do not estimate lost clicks from a fixed position-to-CTR curve, so business-impact rows remain empty until an approved calibrated model with uncertainty is supplied.",
      "Conversion rate is used only when imported conversion evidence exists for the same URL or query.",
      "Revenue/value is used only when imported conversion value, revenue proxy, or observed imported revenue per conversion exists.",
      "Missing conversion or value proof stays unavailable; this module does not fabricate revenue, conversion value, visits, clicks, or rankings."
    ]
  };
}

function buildForecastRow(insight, conversionRows, input = {}) {
  if (!insight || insight.lostClicksStatus !== "estimated_with_calibrated_model" || !isFiniteNonNegative(insight.lostClicks)) {
    throw new Error("Business-impact forecasts require an explicit calibrated click-gain estimate; unknown or not_estimated traffic observations cannot be forecast.");
  }
  const match = findBestConversionMatch(insight, conversionRows);
  const estimatedClickGain = number(insight.lostClicks);
  const conversionRateEvidence = match ? conversionRateFromRow(match) : unavailableMetric("No imported conversion row matched this query/page.");
  const valueEvidence = match ? valuePerConversionFromRow(match) : unavailableMetric("No imported conversion row matched this query/page.");
  const estimatedConversions = conversionRateEvidence.available ? roundMetric(estimatedClickGain * conversionRateEvidence.value, 4) : "";
  const estimatedValue = conversionRateEvidence.available && valueEvidence.available ? roundMetric(estimatedClickGain * conversionRateEvidence.value * valueEvidence.value, 2) : "";
  const forecastStatus = estimatedValue !== ""
    ? "value_forecast_available"
    : estimatedConversions !== ""
      ? "conversion_forecast_only"
      : "missing_conversion_proof";
  const valueStatus = valueEvidence.available ? "available" : "missing";
  const priority = priorityFor({ estimatedClickGain, estimatedConversions, estimatedValue, insightPriority: insight.priority, forecastStatus });
  return {
    id: `business_impact_${hashText(`${insight.id}:${matchKey(match)}:${estimatedClickGain}`)}`,
    host: input.host || insight.host || "",
    query: insight.query || "",
    page: insight.page || "",
    insightType: insight.type || "",
    priority,
    priorityScore: priorityScore(priority),
    forecastStatus,
    estimatedClickGain,
    estimatedConversions,
    estimatedValue,
    conversionRate: conversionRateEvidence.available ? conversionRateEvidence.value : "",
    valuePerConversion: valueEvidence.available ? valueEvidence.value : "",
    valueStatus,
    matchType: match ? match.matchType : "none",
    source: "verified_gsc_plus_conversion_csv",
    reason: forecastReason({ insight, match, conversionRateEvidence, valueEvidence, estimatedClickGain, estimatedConversions, estimatedValue }),
    recommendedAction: recommendedAction({ forecastStatus, valueStatus, estimatedClickGain, insight }),
    evidence: {
      trafficInsightId: insight.id || "",
      trafficSnapshotId: insight.evidence && insight.evidence.snapshotId || "",
      gscSourceLabel: insight.evidence && insight.evidence.sourceLabel || "GSC Search Analytics",
      conversionSnapshotId: match && match.snapshotId || "",
      conversionSourceLabel: match && match.sourceLabel || "",
      conversionLandingPage: match && match.landingPage || "",
      conversionQuery: match && match.query || "",
      conversionRateSource: conversionRateEvidence.source || "",
      valueSource: valueEvidence.source || "",
      formula: valueEvidence.available
        ? "estimated_click_gain * conversion_rate * conversion_value"
        : conversionRateEvidence.available
          ? "estimated_click_gain * conversion_rate; value unavailable"
          : "estimated click gain only; conversion/value unavailable"
    }
  };
}

function findBestConversionMatch(insight, rows) {
  const page = normalizeUrl(insight.page || "");
  const query = normalizeKeyword(insight.query || "");
  const candidates = (Array.isArray(rows) ? rows : []).map((row) => ({
    ...row,
    normalizedPage: normalizeUrl(row.landingPage || row.page || row.url || ""),
    normalizedQuery: normalizeKeyword(row.query || row.keyword || "")
  }));
  const exactPage = candidates.find((row) => page && row.normalizedPage === page);
  if (exactPage) return { ...exactPage, matchType: "page" };
  const pathPage = candidates.find((row) => page && samePath(row.normalizedPage, page));
  if (pathPage) return { ...pathPage, matchType: "page_path" };
  const exactQuery = candidates.find((row) => query && row.normalizedQuery === query);
  if (exactQuery) return { ...exactQuery, matchType: "query" };
  const partialQuery = candidates.find((row) => query && row.normalizedQuery && (query.includes(row.normalizedQuery) || row.normalizedQuery.includes(query)));
  if (partialQuery) return { ...partialQuery, matchType: "query_partial" };
  return null;
}

function conversionRateFromRow(row) {
  if (!row) return unavailableMetric("No conversion row.");
  if (row.conversionRate !== "" && row.conversionRate != null && Number.isFinite(Number(row.conversionRate))) {
    return { available: true, value: Number(row.conversionRate), source: "imported_conversion_rate" };
  }
  if (row.sessions !== "" && row.conversions !== "" && number(row.sessions) > 0) {
    return { available: true, value: number(row.conversions) / number(row.sessions), source: "derived_from_imported_conversions_and_sessions" };
  }
  return unavailableMetric("Matched conversion row has no conversion rate, sessions, or conversions.");
}

function valuePerConversionFromRow(row) {
  if (!row) return unavailableMetric("No conversion row.");
  const explicit = firstNumeric(row.conversionValue, row.valuePerConversion, row.revenueProxy, row.leadValue, row.avgOrderValue, row.aov);
  if (explicit !== "") return { available: true, value: explicit, source: "imported_conversion_value_or_revenue_proxy" };
  if (row.revenue !== "" && row.revenue != null && row.conversions !== "" && row.conversions != null && number(row.conversions) > 0) {
    return { available: true, value: number(row.revenue) / number(row.conversions), source: "derived_from_imported_revenue_per_conversion" };
  }
  return unavailableMetric("Matched conversion row has no imported conversion value, revenue proxy, or revenue per conversion.");
}

function buildBusinessImpactTasks(rows = [], input = {}) {
  const now = new Date().toISOString();
  return rows.flatMap((row, index) => {
    const tasks = [];
    if (row.forecastStatus === "missing_conversion_proof" && number(row.estimatedClickGain) >= 10) {
      tasks.push(task(row, index, now, input, {
        suffix: "business_proof_missing",
        priority: row.priority,
        category: "business_proof_missing",
        title: `Add conversion evidence for SEO opportunity: ${row.query || row.page}`,
        why: `GSC shows estimated click gain ${display(row.estimatedClickGain)}, but no matching GA4/product analytics conversion row exists.`,
        how: "Import GA4 Landing page / organic traffic / key event rows for the target URL or query, keeping blank metrics blank and real zero as 0."
      }));
    }
    if (row.forecastStatus === "conversion_forecast_only") {
      tasks.push(task(row, index, now, input, {
        suffix: "conversion_value_missing",
        priority: row.priority,
        category: "conversion_value_missing",
        title: `Add value proxy for SEO opportunity: ${row.query || row.page}`,
        why: `Estimated conversions can be calculated (${display(row.estimatedConversions)}), but imported revenue/value proof is missing.`,
        how: "Import a user-approved conversionValue, valuePerConversion, revenueProxy, leadValue, AOV, or revenue column before reporting business value."
      }));
    }
    if (row.forecastStatus === "value_forecast_available" && number(row.estimatedValue) > 0) {
      tasks.push(task(row, index, now, input, {
        suffix: "seo_revenue_opportunity",
        priority: row.priority,
        category: "seo_revenue_opportunity",
        title: `Prioritize business-impact SEO fix: ${row.query || row.page}`,
        why: `Imported evidence supports estimated click gain ${display(row.estimatedClickGain)}, estimated conversions ${display(row.estimatedConversions)}, and estimated value ${display(row.estimatedValue)}.`,
        how: "Complete the CTR/ranking/content action, then compare later GSC and conversion snapshots for the same query/page before marking verified."
      }));
    }
    return tasks;
  });
}

function task(row, index, now, input, config) {
  return {
    id: `business_impact_task_${Date.now()}_${index}_${config.suffix}`,
    createdAt: now,
    updatedAt: now,
    source: "business_impact_forecast",
    site: input.site || input.host || row.host || "",
    host: input.host || row.host || "",
    url: row.page || "",
    keyword: row.query || "",
    evidenceId: row.id,
    status: "todo",
    priority: config.priority || "P2",
    priorityScore: priorityScore(config.priority || "P2"),
    category: config.category,
    title: config.title,
    why: config.why,
    how: config.how,
    evidence: [row.evidence || {}],
    verificationSteps: [
      "Confirm the GSC/Search Analytics row and conversion CSV row are both attached to this task.",
      "Publish the SEO change or import the missing business proof requested by the task.",
      "After 14/28 days, compare the same query/page in GSC and the same landing page in GA4/product analytics.",
      "Only mark verified after attaching later GSC plus conversion/value evidence."
    ],
    proof: { required: true, status: "missing", note: "Verified requires later GSC and conversion/value proof; the forecast itself is not outcome proof." }
  };
}

function summarizeForecastRows(rows, tasks, evidenceRows) {
  const valueRows = rows.filter((row) => row.forecastStatus === "value_forecast_available");
  const conversionRows = rows.filter((row) => row.conversionRate !== "" && row.conversionRate != null);
  return {
    rows: rows.length,
    tasks: tasks.length,
    valueForecastAvailable: valueRows.length,
    conversionForecastAvailable: conversionRows.length,
    missingConversionProof: rows.filter((row) => row.forecastStatus === "missing_conversion_proof").length,
    missingValueProof: rows.filter((row) => row.forecastStatus === "conversion_forecast_only").length,
    estimatedClickGain: roundMetric(rows.reduce((sum, row) => sum + number(row.estimatedClickGain), 0), 2),
    estimatedConversions: roundMetric(rows.reduce((sum, row) => sum + number(row.estimatedConversions), 0), 4),
    estimatedValue: roundMetric(valueRows.reduce((sum, row) => sum + number(row.estimatedValue), 0), 2),
    priorityCounts: countBy(rows, "priority"),
    evidenceRows
  };
}

function recommendedAction({ forecastStatus, valueStatus, estimatedClickGain, insight }) {
  if (forecastStatus === "missing_conversion_proof") return "Import matching GA4/product analytics conversion evidence before claiming business impact.";
  if (valueStatus === "missing") return "Add user-approved value/revenue proxy, then prioritize by estimated conversions.";
  if (insight.type === "ctr_prior_review") return "Treat the calibrated forecast as a bounded experiment input; review snippet applicability and UX before proposing any change.";
  if (insight.type === "ranking_observation") return "Treat the calibrated forecast as a bounded experiment input; investigate intent, SERP shape, locale and page ownership before proposing any change.";
  return "Review the calibrated model, uncertainty interval and related SEO hypothesis before any separately approved change.";
}

function forecastReason({ insight, match, conversionRateEvidence, valueEvidence, estimatedClickGain, estimatedConversions, estimatedValue }) {
  const parts = [
    `GSC opportunity "${insight.query || ""}" has estimated click gain ${display(estimatedClickGain)}.`,
    match ? `Matched conversion evidence by ${match.matchType}: ${match.landingPage || match.query || "conversion row"}.` : "No matching conversion evidence was found.",
    conversionRateEvidence.available ? `Conversion rate ${formatPct(conversionRateEvidence.value)} from ${conversionRateEvidence.source}.` : conversionRateEvidence.reason,
    valueEvidence.available ? `Value per conversion ${display(valueEvidence.value)} from ${valueEvidence.source}.` : valueEvidence.reason
  ];
  if (estimatedConversions !== "") parts.push(`Estimated conversions ${display(estimatedConversions)}.`);
  if (estimatedValue !== "") parts.push(`Estimated value ${display(estimatedValue)}.`);
  return parts.filter(Boolean).join(" ");
}

function priorityFor({ estimatedClickGain, estimatedConversions, estimatedValue, insightPriority, forecastStatus }) {
  if (forecastStatus === "value_forecast_available" && number(estimatedValue) >= 1000) return "P1";
  if (forecastStatus === "conversion_forecast_only" && number(estimatedConversions) >= 3) return "P1";
  if (number(estimatedClickGain) >= 50 || insightPriority === "P1") return "P1";
  return "P2";
}

function emptyTrafficInsights(host) {
  return { ok: true, source: "verified_gsc", host, rowCount: 0, insightCount: 0, summary: { total: 0, estimatedLostClicks: null, estimatedLostClicksStatus: "not_estimated" }, insights: [] };
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function firstNumeric(...values) {
  for (const value of values) {
    if (value === "" || value == null) continue;
    const parsed = Number(String(value).replace(/[$,%\s,]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return "";
}

function unavailableMetric(reason) {
  return { available: false, value: "", source: "", reason };
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isFiniteNonNegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function roundMetric(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "";
  const factor = 10 ** digits;
  return Math.round(parsed * factor) / factor;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const parsed = new URL(text);
    parsed.hash = "";
    parsed.search = "";
    return parsed.href.replace(/\/$/, "").toLowerCase();
  } catch (_error) {
    return text.split("#", 1)[0].split("?", 1)[0].replace(/\/$/, "").toLowerCase();
  }
}

function samePath(left, right) {
  try {
    return new URL(left).pathname.replace(/\/$/, "") === new URL(right).pathname.replace(/\/$/, "");
  } catch (_error) {
    return false;
  }
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function matchKey(row) {
  return row ? `${row.landingPage || ""}:${row.query || ""}:${row.snapshotId || ""}` : "none";
}

function display(value) {
  if (value === "" || value == null) return "—";
  return String(value);
}

function formatPct(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? `${Math.round(parsed * 1000) / 10}%` : "—";
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildBusinessImpactForecast,
  buildBusinessImpactTasks,
  conversionRateFromRow,
  valuePerConversionFromRow
};

function parseConversionCsv(text, options = {}) {
  const rows = parseCsv(text).map((row) => normalizeConversionRow(row, options)).filter((row) => row && !isPlaceholderConversionRow(row));
  const now = options.importedAt || new Date().toISOString();
  const summary = summarizeConversionRows(rows);
  const tasks = buildConversionTasks(rows, { ...options, baselineConversionRate: summary.conversionRate });
  return {
    ok: true,
    id: options.id || `conversion_${Date.now()}`,
    importedAt: now,
    site: String(options.site || options.host || ""),
    host: normalizeHost(options.host || options.site || ""),
    source: String(options.source || "ga4_csv"),
    sourceLabel: String(options.sourceLabel || "GA4 / Conversion CSV"),
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    summary: { ...summary, tasks: tasks.length },
    tasks,
    integrity: [
      "Conversion data is imported from GA4, product analytics, first-party event logs, or a manual CSV supplied by the user.",
      "This module does not estimate or fabricate sessions, conversions, revenue, or conversion rate.",
      "Session, zero-conversion, and engagement thresholds are local P2 investigation triggers, not search-engine rules or proof that visible copy or CTA changes are needed.",
      "All visible recommendations are proposal-only and require target-site UX Guard plus separate apply and publish approvals.",
      "Conversion tasks require proof from a later analytics snapshot before they can be marked verified."
    ]
  };
}

function normalizeConversionRow(row, options = {}) {
  const landingPage = read(row, "landingPage", "landing page", "pagePath", "page path", "page", "url", "path");
  if (!landingPage) return null;
  const sessions = numberOrBlank(read(row, "sessions", "organic sessions", "visits"));
  const users = numberOrBlank(read(row, "users", "active users", "total users"));
  const views = numberOrBlank(read(row, "views", "pageviews", "screen page views"));
  const engagedSessions = numberOrBlank(read(row, "engagedSessions", "engaged sessions"));
  const engagementRate = rateOrBlank(read(row, "engagementRate", "engagement rate"));
  const avgEngagementTime = read(row, "avgEngagementTime", "average engagement time", "avg engagement time", "average session duration");
  const conversions = numberOrBlank(read(row, "conversions", "keyEvents", "key events", "goals", "purchases", "leads"));
  const conversionRate = rateOrBlank(read(row, "conversionRate", "session conversion rate", "key event rate"));
  const revenue = numberOrBlank(read(row, "revenue", "total revenue", "purchase revenue"));
  const conversionValue = numberOrBlank(read(row, "conversionValue", "conversion value", "valuePerConversion", "value per conversion", "revenueProxy", "revenue proxy", "leadValue", "lead value", "avgOrderValue", "average order value", "aov"));
  const sourceMedium = read(row, "sourceMedium", "source / medium", "session source medium", "source");
  const query = read(row, "query", "keyword", "search query");
  const device = read(row, "device", "device category") || options.device || "";
  const country = read(row, "country", "region", "market") || options.country || "";
  const date = read(row, "date", "day", "week", "month") || "";
  return {
    sourceType: "conversion",
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || landingPage),
    landingPage: normalizeLandingPage(landingPage, options),
    query,
    sessions,
    users,
    views,
    engagedSessions,
    engagementRate: engagementRate === "" ? deriveEngagementRate(engagedSessions, sessions) : engagementRate,
    avgEngagementTime,
    conversions,
    conversionRate: conversionRate === "" ? deriveRate(conversions, sessions) : conversionRate,
    revenue,
    conversionValue,
    sourceMedium,
    device,
    country,
    date,
    opportunityType: inferConversionOpportunity({ sessions, conversions, conversionRate, engagementRate, revenue, sourceMedium }),
    recommendedAction: recommendConversionAction({ sessions, conversions, conversionRate, engagementRate, revenue, sourceMedium })
  };
}

function isPlaceholderConversionRow(row) {
  const landing = String(row.landingPage || "").trim().toLowerCase();
  const query = String(row.query || "").trim().toLowerCase();
  const date = String(row.date || "").trim().toLowerCase();
  const metricFields = ["sessions", "users", "views", "engagedSessions", "engagementRate", "avgEngagementTime", "conversions", "conversionRate", "revenue", "conversionValue", "sourceMedium", "device", "country"];
  return placeholderUrl(landing)
    && (!query || query === "search query")
    && (!date || date === "yyyy-mm-dd")
    && !hasAny(row, metricFields);
}

function hasAny(row = {}, fields = []) {
  return fields.some((field) => {
    const value = row[field];
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "boolean") return value === true;
    return value !== "" && value != null && value !== "unknown" && value !== "manual";
  });
}

function placeholderUrl(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "/page" || text === "https://example.com/page" || text === "http://example.com/page") return true;
  try {
    return new URL(text).pathname.replace(/\/$/, "") === "/page";
  } catch (_error) {
    return false;
  }
}

function summarizeConversionRows(rows) {
  const sessions = sumKnown(rows, "sessions");
  const users = sumKnown(rows, "users");
  const conversions = sumKnown(rows, "conversions");
  const revenue = sumKnown(rows, "revenue");
  const weightedEngagement = weightedAverage(rows, "engagementRate", "sessions");
  const knownConversions = rows.filter((row) => isKnownMetric(row.conversions)).length;
  const unknownConversions = rows.length - knownConversions;
  const conversionRate = sessions !== "" && sessions > 0 && unknownConversions === 0 && conversions !== ""
    ? conversions / sessions
    : "";
  return {
    rows: rows.length,
    landingPages: unique(rows.map((row) => row.landingPage)).length,
    sessions,
    users,
    conversions,
    knownConversions,
    unknownConversions,
    conversionRate,
    engagementRate: weightedEngagement,
    revenue,
    highTrafficNoConversion: rows.filter((row) => number(row.sessions) >= 100 && row.conversions === 0).length,
    lowEngagement: rows.filter((row) => number(row.sessions) >= 100 && row.engagementRate !== "" && Number(row.engagementRate) < 0.3).length
  };
}

function buildConversionTasks(rows, options = {}) {
  const baseline = Number(options.baselineConversionRate || 0);
  const now = new Date().toISOString();
  return rows.flatMap((row, index) => {
    const tasks = [];
    const sessions = number(row.sessions);
    const conversions = row.conversions === "" ? null : number(row.conversions);
    const conversionRate = row.conversionRate === "" ? null : Number(row.conversionRate);
    const engagementRate = row.engagementRate === "" ? null : Number(row.engagementRate);
    if (sessions >= 100 && conversions === 0) {
      tasks.push(task(row, index, now, options, {
        suffix: "no_conversion",
        priority: "P2",
        category: "conversion_investigation",
        title: `Investigate tracking and conversion path: ${row.landingPage}`,
        why: `Imported conversion data shows ${sessions} sessions and 0 conversions for this landing page.`,
        how: "Validate event instrumentation and segment comparability first. Then review intent, first-viewport promise, existing CTA hierarchy, trust evidence and friction. Any visible-copy, CTA or navigation proposal needs desktop/mobile UX Guard and explicit approval."
      }));
    }
    if (sessions >= 100 && baseline > 0 && conversionRate > 0 && conversionRate < baseline * 0.5) {
      tasks.push(task(row, index, now, options, {
        suffix: "below_baseline",
        priority: "P2",
        category: "conversion_rate",
        title: `Improve below-baseline conversion rate: ${row.landingPage}`,
        why: `Conversion rate ${formatPct(conversionRate)} is less than half of the imported site baseline ${formatPct(baseline)}.`,
        how: "Compare equivalent page roles and segments, check instrumentation and confounders, then form one measurable hypothesis. Do not prescribe an intro, proof block or CTA change until UX review supports it."
      }));
    }
    if (sessions >= 100 && engagementRate != null && engagementRate < 0.3) {
      tasks.push(task(row, index, now, options, {
        suffix: "low_engagement",
        priority: "P2",
        category: "ux_content_match",
        title: `Fix low engagement on SEO landing page: ${row.landingPage}`,
        why: `Engagement rate is ${formatPct(engagementRate)} on an imported page with ${sessions} sessions.`,
        how: "Review whether the page answers the query, whether the first viewport matches the title, and whether navigation obscures the task. Treat the 30% threshold as a local investigation screen, not a diagnosis or permission to rewrite."
      }));
    }
    if (/organic|google|search/i.test(row.sourceMedium || "") && sessions >= 50 && conversions === 0 && conversionRate === 0) {
      tasks.push(task(row, index, now, options, {
        suffix: "organic_zero",
        priority: "P2",
        category: "seo_conversion",
        title: `Connect organic traffic to conversion path: ${row.landingPage}`,
        why: `Imported source/medium suggests organic/search traffic but no conversion was recorded.`,
        how: "Verify conversion event tracking and page ownership, then review whether a next step is already present and usable. Any proposed internal link or CTA wording is a visible navigation/copy change requiring UX Guard and approval."
      }));
    }
    return dedupeTasks(tasks);
  });
}

function task(row, index, now, options, input) {
  return {
    id: `conversion_task_${Date.now()}_${index}_${input.suffix}`,
    createdAt: now,
    updatedAt: now,
    source: "conversion_insights",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: row.landingPage,
    keyword: row.query || "",
    evidenceId: `conversion_${hashText(`${row.landingPage}:${row.date}:${input.suffix}`)}`,
    status: "todo",
    priority: input.priority,
    priorityScore: { P1: 75, P2: 50, P3: 25 }[input.priority] || 50,
    category: input.category,
    evidenceClass: "local_heuristic",
    automationPermission: "propose",
    allowNewPages: false,
    outcomeEligible: false,
    implementationTemplateEligible: false,
    changeType: "visible_copy",
    requiresUxGuard: true,
    approvalPolicy: {
      applyLocalRequired: true,
      publishExternalRequired: true,
      publishApprovalMustBeSeparate: true
    },
    severityBoundary: "P2 local investigation trigger; imported thresholds do not diagnose the cause or authorize visible changes.",
    title: input.title,
    why: input.why,
    how: input.how,
    evidence: [{ source: "conversion_csv", landingPage: row.landingPage, sessions: row.sessions, conversions: row.conversions, conversionRate: row.conversionRate, engagementRate: row.engagementRate, sourceMedium: row.sourceMedium, date: row.date }],
    verificationSteps: [
      "Attach the original GA4/product analytics/manual CSV row used for the decision.",
      "Confirm the conversion event or key event is correctly tracked.",
      "If a visible hypothesis is approved, capture 1440x900 and 390x844 before/after evidence, CTA/landmark checks, accessibility review and rollback before application.",
      "Record separate apply and publish approvals; an investigation task cannot grant either permission.",
      "After 14/28 days, compare sessions, engagement rate, conversions, and conversion rate for the same landing page."
    ],
    proof: { required: true, status: "missing", note: "Closing the investigation requires source-bound instrumentation/segment evidence. A separately approved change and later analytics snapshot are required before outcome evaluation." }
  };
}

function inferConversionOpportunity(row) {
  const sessions = number(row.sessions);
  const conversions = row.conversions === "" ? null : number(row.conversions);
  const conversionRate = row.conversionRate === "" ? null : Number(row.conversionRate);
  const engagementRate = row.engagementRate === "" ? null : Number(row.engagementRate);
  if (sessions >= 100 && conversions === 0) return "high_traffic_no_conversion";
  if (sessions >= 100 && engagementRate != null && engagementRate < 0.3) return "low_engagement";
  if (/organic|google|search/i.test(row.sourceMedium || "") && sessions >= 50 && conversions === 0 && conversionRate === 0) return "organic_no_conversion";
  return "monitor";
}

function recommendConversionAction(row) {
  const type = inferConversionOpportunity(row);
  if (type === "high_traffic_no_conversion") return "Validate conversion instrumentation and page intent before proposing any visible change.";
  if (type === "low_engagement") return "Investigate query fit and first-viewport usability before proposing any visible change.";
  if (type === "organic_no_conversion") return "Validate organic segmentation and the existing conversion path before proposing any visible change.";
  return "Monitor with later GA4/GSC snapshots before creating a task.";
}

function parseCsv(text) {
  const rows = [];
  let current = [];
  let value = "";
  let quoted = false;
  const pushValue = () => {
    current.push(value);
    value = "";
  };
  const pushRow = () => {
    pushValue();
    if (current.some((cell) => cell !== "")) rows.push(current);
    current = [];
  };
  for (let i = 0; i < String(text || "").length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (quoted && char === '"' && next === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      pushValue();
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      pushRow();
    } else {
      value += char;
    }
  }
  if (value || current.length) pushRow();
  if (!rows.length) return [];
  const headers = rows.shift().map((cell) => normalizeKey(cell));
  return rows.map((cells) => {
    const row = {};
    headers.forEach((header, index) => {
      row[header] = String(cells[index] ?? "").trim();
    });
    return row;
  });
}

function read(row, ...names) {
  for (const name of names) {
    const value = row[normalizeKey(name)];
    if (value != null && value !== "") return value;
  }
  return "";
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function numberOrBlank(value) {
  if (value == null || String(value).trim() === "") return "";
  const cleaned = String(value).replace(/[$,%\s,]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : "";
}

function rateOrBlank(value) {
  if (value == null || String(value).trim() === "") return "";
  const text = String(value).trim();
  const parsed = numberOrBlank(text);
  if (parsed === "") return "";
  return text.includes("%") ? parsed / 100 : parsed;
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function deriveRate(numerator, denominator) {
  if (numerator === "" || numerator == null || denominator === "" || denominator == null) return "";
  const den = number(denominator);
  return den ? number(numerator) / den : 0;
}

function deriveEngagementRate(engagedSessions, sessions) {
  if (engagedSessions === "" || sessions === "") return "";
  return deriveRate(engagedSessions, sessions);
}

function sumKnown(rows, field) {
  const known = rows.filter((row) => isKnownMetric(row[field]));
  return known.length ? known.reduce((sum, row) => sum + number(row[field]), 0) : "";
}

function isKnownMetric(value) {
  return value !== "" && value != null && Number.isFinite(Number(value));
}

function weightedAverage(rows, field, weightField) {
  const totals = rows.reduce((acc, row) => {
    if (row[field] === "" || row[weightField] === "") return acc;
    const weight = number(row[weightField]);
    acc.value += Number(row[field]) * weight;
    acc.weight += weight;
    return acc;
  }, { value: 0, weight: 0 });
  return totals.weight ? totals.value / totals.weight : "";
}

function normalizeLandingPage(value, options = {}) {
  const text = String(value || "").trim();
  if (/^https?:/i.test(text)) return text;
  const origin = options.origin || (options.host ? `https://${normalizeHost(options.host)}` : "");
  if (origin && text.startsWith("/")) return `${origin.replace(/\/$/, "")}${text}`;
  return text;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function dedupeTasks(tasks) {
  const seen = new Set();
  return tasks.filter((item) => {
    const key = `${item.category}:${item.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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
  buildConversionTasks,
  parseConversionCsv,
  summarizeConversionRows
};

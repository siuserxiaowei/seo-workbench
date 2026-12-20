const PERFORMANCE_METRICS = ["lcpMs", "inpMs", "cls", "fcpMs", "ttfbMs"];
const CWV_METRICS = ["lcpMs", "inpMs", "cls"];

function parsePageSpeedInput(text, options = {}) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("PageSpeed input is empty");
  if (raw.startsWith("{") || raw.startsWith("[")) return parsePageSpeedJson(raw, options);
  return parsePageSpeedCsv(raw, options);
}

function parsePageSpeedJson(text, options = {}) {
  const parsed = JSON.parse(text);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const rows = items.map((item) => normalizePsiJson(item, options)).filter((row) => row && !isPlaceholderPageSpeedRow(row));
  return buildSnapshot(rows, { ...options, sourceLabel: options.sourceLabel || "PageSpeed Insights JSON" });
}

function parsePageSpeedCsv(text, options = {}) {
  const rows = parseCsv(text).map((row) => normalizePageSpeedRow(row, options)).filter((row) => row && !isPlaceholderPageSpeedRow(row));
  return buildSnapshot(rows, { ...options, sourceLabel: options.sourceLabel || "PageSpeed / CrUX CSV" });
}

function buildSnapshot(rows, options = {}) {
  const tasks = buildPageSpeedTasks(rows, options);
  return {
    ok: true,
    id: options.id || `pagespeed_${Date.now()}`,
    importedAt: options.importedAt || new Date().toISOString(),
    site: String(options.site || options.host || ""),
    host: normalizeHost(options.host || options.site || ""),
    sourceLabel: String(options.sourceLabel || "PageSpeed / CrUX import"),
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizePageSpeedRows(rows, tasks),
    integrity: [
      "Core Web Vitals are reported only from imported PageSpeed Insights, CrUX, Lighthouse, or first-party performance exports.",
      "Browser-session LCP in the popup is not treated as CrUX field data.",
      "CrUX page/origin field metrics and Lighthouse lab metrics are preserved separately; lab-only or ambiguous imports are not labeled as field CWV.",
      "Tasks and summaries use only source-bound, typed canonical metrics; raw import fields never fill gaps from another evidence layer.",
      "Field/lab differences are observations with candidate explanations, not automatic diagnoses.",
      "Missing metrics stay unavailable and are not converted to zero."
    ]
  };
}

function normalizePsiJson(item, options = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid PageSpeed JSON row; expected an object.");
  const lighthouse = item.lighthouseResult || item.lighthouse || {};
  const audits = lighthouse.audits || {};
  const categories = lighthouse.categories || {};
  const pageField = item.loadingExperience || {};
  const originField = item.originLoadingExperience || {};
  const field = Object.keys(pageField.metrics || {}).length ? pageField : originField;
  const fieldMetrics = field.metrics || {};
  const fieldSource = Object.keys(pageField.metrics || {}).length
    ? "page"
    : Object.keys(originField.metrics || {}).length
      ? "origin"
      : "missing";
  const requestedUrl = item.id || item.requestedUrl || lighthouse.finalDisplayedUrl || lighthouse.finalUrl || options.url || "";
  if (!requestedUrl) return null;
  const strategy = item.analysisUTCTimestamp && item.configSettings && item.configSettings.emulatedFormFactor || lighthouse.configSettings && lighthouse.configSettings.formFactor || options.strategy || "";
  const fieldValues = {
    lcpMs: fieldMetricValue(fieldMetrics.LARGEST_CONTENTFUL_PAINT_MS, "time", "field LCP"),
    inpMs: fieldMetricValue(fieldMetrics.INTERACTION_TO_NEXT_PAINT, "time", "field INP"),
    cls: fieldMetricValue(fieldMetrics.CUMULATIVE_LAYOUT_SHIFT_SCORE, "cls", "field CLS"),
    fcpMs: fieldMetricValue(fieldMetrics.FIRST_CONTENTFUL_PAINT_MS, "time", "field FCP"),
    ttfbMs: fieldMetricValue(fieldMetrics.EXPERIMENTAL_TIME_TO_FIRST_BYTE, "time", "field TTFB")
  };
  const labValues = {
    lcpMs: auditMetricValue(audits["largest-contentful-paint"], "time", "lab LCP"),
    inpMs: "",
    cls: auditMetricValue(audits["cumulative-layout-shift"], "cls", "lab CLS"),
    fcpMs: auditMetricValue(audits["first-contentful-paint"], "time", "lab FCP"),
    ttfbMs: auditMetricValue(audits["server-response-time"], "time", "lab TTFB")
  };
  const primaryValues = fieldSource === "missing" ? labValues : fieldValues;
  return normalizePageSpeedRow({
    url: requestedUrl,
    strategy,
    capturedAt: item.analysisUTCTimestamp || lighthouse.fetchTime || options.importedAt || "",
    performanceScore: categories.performance && categories.performance.score != null
      ? `${normalizePsiPerformanceScore(categories.performance.score)}%`
      : "",
    fieldSource,
    fieldLcpMs: fieldValues.lcpMs,
    fieldInpMs: fieldValues.inpMs,
    fieldCls: fieldValues.cls,
    fieldFcpMs: fieldValues.fcpMs,
    fieldTtfbMs: fieldValues.ttfbMs,
    labLcpMs: labValues.lcpMs,
    labInpMs: labValues.inpMs,
    labCls: labValues.cls,
    labFcpMs: labValues.fcpMs,
    labTtfbMs: labValues.ttfbMs,
    lcpMs: primaryValues.lcpMs,
    inpMs: primaryValues.inpMs,
    cls: primaryValues.cls,
    fcpMs: primaryValues.fcpMs,
    ttfbMs: primaryValues.ttfbMs,
    source: "psi_json",
    primaryMetricSource: fieldSource === "missing" ? "lab" : "field"
  }, options);
}

function normalizePageSpeedRow(row, options = {}) {
  const url = read(row, "url", "page", "landingPage", "finalUrl", "requestedUrl") || options.url || "";
  if (!url) return null;
  const strategy = read(row, "strategy", "device", "formFactor") || options.strategy || "";
  const importedMetrics = {
    lcpMs: parseTimeMetric(read(row, "lcpMs", "lcp", "largestContentfulPaint", "largest contentful paint"), "LCP"),
    inpMs: parseTimeMetric(read(row, "inpMs", "inp", "interactionToNextPaint", "interaction to next paint"), "INP"),
    cls: parseClsMetric(read(row, "cls", "cumulativeLayoutShift", "cumulative layout shift"), "CLS"),
    fcpMs: parseTimeMetric(read(row, "fcpMs", "fcp", "firstContentfulPaint", "first contentful paint"), "FCP"),
    ttfbMs: parseTimeMetric(read(row, "ttfbMs", "ttfb", "timeToFirstByte", "serverResponseTime"), "TTFB")
  };
  const performanceScore = normalizePerformanceScore(read(row, "performanceScore", "performance score", "score"));
  const source = read(row, "source") || "pagespeed_import";
  const capturedAt = read(row, "capturedAt", "captured_at", "date", "timestamp") || "";
  const explicitFieldSource = read(row, "fieldSource", "field source");
  const explicitPrimaryMetricSource = read(row, "primaryMetricSource", "primary metric source");
  const inferredSource = explicitPrimaryMetricSource
    ? normalizeExplicitMetricSource(explicitPrimaryMetricSource, explicitFieldSource)
    : inferMetricSource(source, explicitFieldSource);
  const explicitFieldMetrics = {
    lcpMs: parseTimeMetric(read(row, "fieldLcpMs", "field lcp"), "field LCP"),
    inpMs: parseTimeMetric(read(row, "fieldInpMs", "field inp"), "field INP"),
    cls: parseClsMetric(read(row, "fieldCls", "field cls"), "field CLS"),
    fcpMs: parseTimeMetric(read(row, "fieldFcpMs", "field fcp"), "field FCP"),
    ttfbMs: parseTimeMetric(read(row, "fieldTtfbMs", "field ttfb"), "field TTFB")
  };
  const explicitLabMetrics = {
    lcpMs: parseTimeMetric(read(row, "labLcpMs", "lab lcp"), "lab LCP"),
    inpMs: parseTimeMetric(read(row, "labInpMs", "lab inp"), "lab INP"),
    cls: parseClsMetric(read(row, "labCls", "lab cls"), "lab CLS"),
    fcpMs: parseTimeMetric(read(row, "labFcpMs", "lab fcp"), "lab FCP"),
    ttfbMs: parseTimeMetric(read(row, "labTtfbMs", "lab ttfb"), "lab TTFB")
  };
  const primaryFallbackMetrics = inferredSource.primaryMetricSource === "field" || inferredSource.primaryMetricSource === "lab" ? importedMetrics : {};
  const metricConflicts = inferredSource.primaryMetricSource === "field"
    ? findMetricConflicts(explicitFieldMetrics, primaryFallbackMetrics)
    : inferredSource.primaryMetricSource === "lab"
      ? findMetricConflicts(explicitLabMetrics, primaryFallbackMetrics)
      : [];
  const fieldMetrics = mergeMetricLayer(explicitFieldMetrics, inferredSource.primaryMetricSource === "field" ? importedMetrics : {});
  const labMetrics = mergeMetricLayer(explicitLabMetrics, inferredSource.primaryMetricSource === "lab" ? importedMetrics : {});
  const primaryMetricSource = metricConflicts.length ? "unknown" : inferredSource.primaryMetricSource;
  const fieldSource = metricConflicts.length ? "unknown" : inferredSource.fieldSource;
  const canonicalMetrics = buildCanonicalMetrics(primaryMetricSource, fieldMetrics, labMetrics);
  const metricCoverage = buildMetricCoverage(primaryMetricSource, canonicalMetrics, fieldMetrics, labMetrics);
  const fieldVerdict = cwvVerdict(fieldMetrics);
  const labVerdict = cwvVerdict(labMetrics);
  return {
    sourceType: "pagespeed",
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || url),
    url: absolutizeUrl(url, options),
    strategy,
    source,
    capturedAt,
    fieldSource,
    primaryMetricSource,
    fieldLcpMs: fieldMetrics.lcpMs,
    fieldInpMs: fieldMetrics.inpMs,
    fieldCls: fieldMetrics.cls,
    fieldFcpMs: fieldMetrics.fcpMs,
    fieldTtfbMs: fieldMetrics.ttfbMs,
    labLcpMs: labMetrics.lcpMs,
    labInpMs: labMetrics.inpMs,
    labCls: labMetrics.cls,
    labFcpMs: labMetrics.fcpMs,
    labTtfbMs: labMetrics.ttfbMs,
    performanceScore,
    lcpMs: importedMetrics.lcpMs,
    inpMs: importedMetrics.inpMs,
    cls: importedMetrics.cls,
    fcpMs: importedMetrics.fcpMs,
    ttfbMs: importedMetrics.ttfbMs,
    importedMetrics,
    metricConflicts,
    canonicalMetrics,
    metricCoverage,
    cwvVerdict: primaryMetricSource === "field" ? fieldVerdict : "needs_data",
    labVerdict,
    canonicalVerdict: cwvVerdict(canonicalMetrics),
    evidenceStatus: metricConflicts.length ? "metric_conflict" : evidenceStatusFor(primaryMetricSource, metricCoverage),
    divergence: buildFieldLabDivergence({ fieldLcpMs: fieldMetrics.lcpMs, fieldInpMs: fieldMetrics.inpMs, fieldCls: fieldMetrics.cls, labLcpMs: labMetrics.lcpMs, labInpMs: labMetrics.inpMs, labCls: labMetrics.cls }),
    opportunities: pageSpeedOpportunities({ performanceScore, ...canonicalMetrics })
  };
}

function isPlaceholderPageSpeedRow(row) {
  const rawUrl = String(row.url || "").trim().toLowerCase();
  const capturedAt = String(row.capturedAt || "").trim().toLowerCase();
  return placeholderUrl(rawUrl)
    && (!capturedAt || capturedAt === "yyyy-mm-dd")
    && !hasAny({ ...row, ...(row.canonicalMetrics || {}) }, ["performanceScore", ...PERFORMANCE_METRICS]);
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

function buildPageSpeedTasks(rows, options = {}) {
  const now = new Date().toISOString();
  return rows.flatMap((row, index) => {
    const tasks = [];
    const metrics = canonicalMetricLayer(row);
    if (!metrics) return tasks;
    const metricLabel = row.primaryMetricSource === "field" ? "field data" : row.primaryMetricSource === "lab" ? "lab data" : "imported data";
    if (hasMetric(metrics.lcpMs) && metrics.lcpMs > 2500) {
      tasks.push(task(row, index, now, options, "lcp", "P2", performanceCategory(row), `Improve LCP for ${row.url}`, `Imported ${metricLabel} shows LCP ${Math.round(metrics.lcpMs)}ms.`, "Profile the LCP element and its request path, then test the smallest relevant media, rendering, font, cache, or server fix."));
    }
    if (hasMetric(metrics.inpMs) && metrics.inpMs > 200) {
      tasks.push(task(row, index, now, options, "inp", "P2", performanceCategory(row), `Improve INP for ${row.url}`, `Imported ${metricLabel} shows INP ${Math.round(metrics.inpMs)}ms.`, "Profile interactions and long tasks before choosing script splitting, scheduling, or event-handler changes."));
    }
    if (hasMetric(metrics.cls) && metrics.cls > 0.1) {
      tasks.push(task(row, index, now, options, "cls", "P2", performanceCategory(row), `Reduce CLS for ${row.url}`, `Imported ${metricLabel} shows CLS ${metrics.cls.toFixed(3)}.`, "Identify layout-shift sources before reserving dimensions, changing banners, or adjusting font loading."));
    }
    if (hasMetric(metrics.ttfbMs) && metrics.ttfbMs > 800) {
      tasks.push(task(row, index, now, options, "ttfb", "P2", "performance", `Improve server response time for ${row.url}`, `Imported performance data shows TTFB ${Math.round(metrics.ttfbMs)}ms.`, "Review CDN caching, database/API latency, edge rendering, and origin server response time."));
    }
    return tasks;
  });
}

function task(row, index, now, options, suffix, priority, category, title, why, how) {
  return {
    id: `pagespeed_task_${Date.now()}_${index}_${suffix}`,
    createdAt: now,
    updatedAt: now,
    source: "pagespeed_insights",
    automationPermission: "propose",
    metricScope: row.primaryMetricSource === "lab" ? "lab" : (["origin","page"].includes(row.fieldSource) ? row.fieldSource : "unconfirmed"),
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: row.url,
    evidenceId: `pagespeed_${hashText(`${row.url}:${suffix}:${row.capturedAt}`)}`,
    status: "todo",
    priority,
    priorityScore: { P1: 75, P2: 50, P3: 25 }[priority] || 50,
    category,
    title: row.fieldSource === "origin" ? "Review origin-level " + suffix.toUpperCase() + " (URL evidence missing)" : title,
    why: why + (row.fieldSource === "origin" ? " Origin-wide observations cannot diagnose this individual page." : ""),
    how,
    evidence: [{ source: row.source || "pagespeed_import", fieldSource: row.fieldSource, primaryMetricSource: row.primaryMetricSource, url: row.url, strategy: row.strategy, performanceScore: row.performanceScore, canonicalMetrics: row.canonicalMetrics, metricCoverage: row.metricCoverage, fieldLcpMs: row.fieldLcpMs, fieldInpMs: row.fieldInpMs, fieldCls: row.fieldCls, labLcpMs: row.labLcpMs, labInpMs: row.labInpMs, labCls: row.labCls, divergence: row.divergence, capturedAt: row.capturedAt }],
    verificationSteps: [
      "Attach the original PSI/CrUX/Lighthouse export row.",
      "Check URL vs origin, field p75, device and time window. A lab run is diagnostic only.",
      "Reproduce, propose a reversible test, and obtain scoped approval separately before any release.",
      "Re-run PageSpeed/CrUX import for the same URL and strategy.",
      row.primaryMetricSource === "field" ? "Verify the affected field metric in a later, comparable window." : "Re-run comparable lab tests; do not report a lab change as a CrUX field improvement."
    ],
    proof: { required: true, status: "missing", note: "Verified requires a later comparable snapshot. Lab improvement does not prove field CWV, ranking, or conversion improvement." }
  };
}

function performanceCategory(row) {
  if (row.primaryMetricSource === "lab") return "performance_lab";
  if (row.primaryMetricSource === "field") return "core_web_vitals";
  return "performance_source_review";
}

function summarizePageSpeedRows(rows, tasks = []) {
  const canonicalRows = rows.map((row) => {
    const metrics = canonicalMetricLayer(row);
    return { row, metrics, verdict: metrics ? cwvVerdict(metrics) : "needs_data" };
  });
  return {
    rows: rows.length,
    urls: unique(rows.map((row) => row.url)).length,
    fieldRows: rows.filter((row) => row.primaryMetricSource === "field").length,
    labOnlyRows: rows.filter((row) => row.primaryMetricSource === "lab").length,
    missingSourceRows: rows.filter((row) => row.primaryMetricSource === "unknown").length,
    goodCwv: canonicalRows.filter(({ row, verdict }) => row.primaryMetricSource === "field" && verdict === "good").length,
    needsImprovement: canonicalRows.filter(({ row, verdict }) => row.primaryMetricSource === "field" && verdict === "needs_improvement").length,
    poorCwv: canonicalRows.filter(({ row, verdict }) => row.primaryMetricSource === "field" && verdict === "poor").length,
    needsDataCwv: canonicalRows.filter(({ row, verdict }) => row.primaryMetricSource !== "field" || verdict === "needs_data").length,
    canonicalGood: canonicalRows.filter(({ verdict }) => verdict === "good").length,
    canonicalNeedsImprovement: canonicalRows.filter(({ verdict }) => verdict === "needs_improvement").length,
    canonicalPoor: canonicalRows.filter(({ verdict }) => verdict === "poor").length,
    canonicalNeedsData: canonicalRows.filter(({ verdict }) => verdict === "needs_data").length,
    lcpPoor: canonicalRows.filter(({ metrics }) => metrics && hasMetric(metrics.lcpMs) && metrics.lcpMs > 4000).length,
    inpPoor: canonicalRows.filter(({ metrics }) => metrics && hasMetric(metrics.inpMs) && metrics.inpMs > 500).length,
    clsPoor: canonicalRows.filter(({ metrics }) => metrics && hasMetric(metrics.cls) && metrics.cls > 0.25).length,
    tasks: tasks.length
  };
}

function cwvVerdict(row) {
  const verdicts = [
    metricVerdict(row.lcpMs, 2500, 4000),
    metricVerdict(row.inpMs, 200, 500),
    metricVerdict(row.cls, 0.1, 0.25)
  ].filter(Boolean);
  if (verdicts.includes("poor")) return "poor";
  if (verdicts.includes("needs_improvement")) return "needs_improvement";
  return verdicts.length === CWV_METRICS.length ? "good" : "needs_data";
}

function metricVerdict(value, goodMax, poorMin) {
  if (!hasMetric(value)) return "";
  if (value <= goodMax) return "good";
  if (value <= poorMin) return "needs_improvement";
  return "poor";
}

function pageSpeedOpportunities(row) {
  const out = [];
  if (row.performanceScore !== "" && Number(row.performanceScore) < 50) out.push("low_performance_score");
  if (hasMetric(row.lcpMs) && row.lcpMs > 2500) out.push("lcp");
  if (hasMetric(row.inpMs) && row.inpMs > 200) out.push("inp");
  if (hasMetric(row.cls) && row.cls > 0.1) out.push("cls");
  if (hasMetric(row.ttfbMs) && row.ttfbMs > 800) out.push("ttfb");
  return out;
}

function fieldMetricValue(fieldMetric, kind, label) {
  if (!fieldMetric || fieldMetric.percentile == null) return "";
  if (kind === "cls") return normalizePsiClsPercentile(fieldMetric.percentile, label);
  return parseTimeMetric(fieldMetric.percentile, label);
}

function auditMetricValue(audit, kind, label) {
  if (!audit || audit.numericValue == null) return "";
  if (kind === "cls") return parseClsMetric(audit.numericValue, label);
  return parseTimeMetric(audit.numericValue, label);
}

function normalizePsiClsPercentile(value, label = "field CLS") {
  const parsed = parseClsMetric(value, label);
  if (parsed === "") return "";
  return Number.isInteger(parsed) && parsed >= 1 ? parsed / 100 : parsed;
}

function mergeMetricLayer(explicitMetrics = {}, fallbackMetrics = {}) {
  return Object.fromEntries(PERFORMANCE_METRICS.map((metric) => [
    metric,
    hasMetric(explicitMetrics[metric]) ? explicitMetrics[metric] : hasMetric(fallbackMetrics[metric]) ? fallbackMetrics[metric] : ""
  ]));
}

function findMetricConflicts(explicitMetrics = {}, fallbackMetrics = {}) {
  return PERFORMANCE_METRICS.filter((metric) => hasMetric(explicitMetrics[metric])
    && hasMetric(fallbackMetrics[metric])
    && Math.abs(explicitMetrics[metric] - fallbackMetrics[metric]) > 1e-9);
}

function buildCanonicalMetrics(source, fieldMetrics, labMetrics) {
  if (source === "field") return mergeMetricLayer(fieldMetrics);
  if (source === "lab") return mergeMetricLayer(labMetrics);
  return mergeMetricLayer();
}

function buildMetricCoverage(source, canonicalMetrics, fieldMetrics, labMetrics) {
  const canonical = metricLayerCoverage(canonicalMetrics);
  return {
    canonicalSource: source,
    status: canonical.status,
    cwvComplete: canonical.cwvComplete,
    cwvPresentCount: canonical.cwvPresentCount,
    cwvRequiredCount: CWV_METRICS.length,
    availableMetrics: canonical.availableMetrics,
    missingMetrics: canonical.missingMetrics,
    canonical,
    field: metricLayerCoverage(fieldMetrics),
    lab: metricLayerCoverage(labMetrics)
  };
}

function metricLayerCoverage(metrics = {}) {
  const availableMetrics = PERFORMANCE_METRICS.filter((metric) => hasMetric(metrics[metric]));
  const missingMetrics = PERFORMANCE_METRICS.filter((metric) => !hasMetric(metrics[metric]));
  const cwvAvailableMetrics = CWV_METRICS.filter((metric) => hasMetric(metrics[metric]));
  const cwvMissingMetrics = CWV_METRICS.filter((metric) => !hasMetric(metrics[metric]));
  const cwvComplete = cwvMissingMetrics.length === 0;
  return {
    status: cwvComplete ? "complete" : cwvAvailableMetrics.length ? "partial" : "needs_data",
    availableMetrics,
    missingMetrics,
    cwvAvailableMetrics,
    cwvMissingMetrics,
    cwvPresentCount: cwvAvailableMetrics.length,
    cwvRequiredCount: CWV_METRICS.length,
    cwvComplete,
    cwv: {
      lcp: hasMetric(metrics.lcpMs),
      inp: hasMetric(metrics.inpMs),
      cls: hasMetric(metrics.cls)
    }
  };
}

function evidenceStatusFor(source, coverage) {
  if (source === "unknown") return "source_ambiguous";
  if (coverage.canonical.status === "complete") return "available";
  if (coverage.canonical.status === "partial") return "partial";
  return "needs_data";
}

function canonicalMetricLayer(row) {
  if (!row || !["field", "lab"].includes(row.primaryMetricSource)) return null;
  const metrics = row.canonicalMetrics;
  if (!metrics || typeof metrics !== "object") return null;
  return metrics;
}

function normalizePrimaryMetricSource(value) {
  const source = String(value || "").trim().toLowerCase();
  return source === "field" || source === "lab" ? source : "unknown";
}

function normalizeExplicitMetricSource(primaryValue, fieldValue) {
  const primaryMetricSource = normalizePrimaryMetricSource(primaryValue);
  const fieldSource = String(fieldValue || "").trim().toLowerCase();
  if (primaryMetricSource === "field" && ["page", "origin", "unspecified_field"].includes(fieldSource || "unspecified_field")) {
    return { primaryMetricSource: "field", fieldSource: fieldSource || "unspecified_field" };
  }
  if (primaryMetricSource === "lab" && (!fieldSource || fieldSource === "missing")) {
    return { primaryMetricSource: "lab", fieldSource: "missing" };
  }
  return { primaryMetricSource: "unknown", fieldSource: "unknown" };
}

function hasMetric(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseTimeMetric(value, label = "time metric") {
  return parseTypedMetric(value, { kind: "time", label });
}

function parseClsMetric(value, label = "CLS") {
  return parseTypedMetric(value, { kind: "cls", label });
}

function parseTypedMetric(value, { kind, label }) {
  if (value == null || String(value).trim() === "") return "";
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) throw invalidMetricError(label, value, kind);
    return value;
  }
  if (typeof value !== "string") throw invalidMetricError(label, value, kind);
  const text = value.trim();
  if (text.startsWith("-")) throw invalidMetricError(label, value, kind);
  const numericPattern = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+";
  const match = kind === "time"
    ? text.match(new RegExp(`^(${numericPattern})\\s*(ms|s)?$`, "i"))
    : text.match(new RegExp(`^(${numericPattern})$`));
  if (!match) throw invalidMetricError(label, value, kind);
  const numeric = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(numeric) || numeric < 0) throw invalidMetricError(label, value, kind);
  return kind === "time" && String(match[2] || "").toLowerCase() === "s" ? numeric * 1000 : numeric;
}

function invalidMetricError(label, value, kind) {
  const expected = kind === "time" ? "a non-negative number in ms, with optional ms/s unit" : "a non-negative unitless number";
  return new Error(`Invalid ${label} value ${JSON.stringify(value)}; expected ${expected}.`);
}

function inferMetricSource(source, explicitFieldSource) {
  const explicit = String(explicitFieldSource || "").trim().toLowerCase();
  if (["page", "origin"].includes(explicit)) return { fieldSource: explicit, primaryMetricSource: "field" };
  const sourceTokens = String(source || "").trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hasFieldToken = sourceTokens.some((token) => ["crux", "field"].includes(token));
  const hasLabToken = sourceTokens.some((token) => ["lighthouse", "lab"].includes(token));
  if (hasFieldToken && hasLabToken) return { fieldSource: "unknown", primaryMetricSource: "unknown" };
  if (explicit === "missing") return { fieldSource: "missing", primaryMetricSource: hasLabToken ? "lab" : "unknown" };
  if (explicit && !["missing", "unknown"].includes(explicit)) return { fieldSource: "unknown", primaryMetricSource: "unknown" };
  if (hasFieldToken) return { fieldSource: "unspecified_field", primaryMetricSource: "field" };
  if (hasLabToken) return { fieldSource: "missing", primaryMetricSource: "lab" };
  return { fieldSource: "unknown", primaryMetricSource: "unknown" };
}

function buildFieldLabDivergence(row) {
  const metrics = [
    ["lcp", row.fieldLcpMs, row.labLcpMs],
    ["inp", row.fieldInpMs, row.labInpMs],
    ["cls", row.fieldCls, row.labCls]
  ].filter(([, field, lab]) => field !== "" && lab !== "");
  if (!metrics.length) return { status: "needs_data", observations: [], interpretation: "Field/lab divergence cannot be calculated without both measurements." };
  const observations = metrics.map(([metric, field, lab]) => ({ metric, field, lab, absoluteDifference: roundDifference(Number(field) - Number(lab)) }));
  return {
    status: "observed_difference",
    observations,
    interpretation: "This is an observed field/lab difference. Environment, sample, time window and device are candidate explanations, not diagnosed causes."
  };
}

function roundDifference(value) {
  return Math.round(value * 1000) / 1000;
}

function normalizePsiPerformanceScore(value) {
  if (value == null || value === "") return "";
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`Invalid Lighthouse performance score ${JSON.stringify(value)}; expected a number from 0 to 1.`);
  }
  return Math.round(value * 100);
}

function normalizePerformanceScore(value) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" && typeof value !== "number") return "";
  const text = String(value).trim();
  const num = Number(text.replace("%", ""));
  if (!Number.isFinite(num) || num < 0 || num > 100) return "";
  if (text.includes("%")) return num;
  return num <= 1 ? Math.round(num * 100) : num;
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
    if (row[name] != null && row[name] !== "") return row[name];
    const value = row[normalizeKey(name)];
    if (value != null && value !== "") return value;
    const normalized = normalizeKey(name);
    const found = Object.keys(row).find((candidate) => normalizeKey(candidate) === normalized);
    if (found && row[found] !== "") return row[found];
  }
  return "";
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function absolutizeUrl(value, options = {}) {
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

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildPageSpeedTasks,
  parsePageSpeedCsv,
  parsePageSpeedInput,
  parsePageSpeedJson,
  summarizePageSpeedRows
};

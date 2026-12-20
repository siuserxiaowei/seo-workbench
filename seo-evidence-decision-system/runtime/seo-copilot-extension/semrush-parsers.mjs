import { normalizeAiObservationEvidence } from "./ai-observation-contract.mjs";

const HEADER_ALIASES = {
  keyword: ["keyword", "query", "关键词"],
  volume: ["volume", "search volume", "vol.", "搜索量"],
  kd: ["kd", "keyword difficulty", "kd %", "difficulty"],
  intent: ["intent", "intents", "search intent"],
  cpc: ["cpc", "cpc usd", "cost per click"],
  trend: ["trend", "trends"],
  serpFeatures: ["serp features", "serp feature", "features"],
  group: ["group", "topic", "cluster"],
  competition: ["com.", "competition", "competitive density"],
  results: ["results", "number of results"],
  position: ["position", "pos.", "current position", "rank"],
  previous: ["previous", "previous position", "prev."],
  difference: ["difference", "diff", "change", "delta"],
  url: ["url", "landing page", "page"],
  myPosition: ["my position", "your position", "domain position"],
  myUrl: ["my url", "your url", "domain url"],
  competitorPosition: ["competitor position", "competitor positions", "best competitor position"],
  competitorUrl: ["competitor url", "competitor urls", "competitor landing page"],
  competitor: ["competitor", "domain", "competitor domain"],
  page: ["page", "url", "landing page"],
  ideaType: ["idea type", "type", "category"],
  idea: ["idea", "recommendation", "optimization idea"],
  priority: ["priority"],
  difficulty: ["difficulty", "implementation difficulty"],
  sourceUrl: ["source url", "source page", "referring page", "referring url", "backlink url"],
  targetUrl: ["target url", "target page", "landing page", "linked page"],
  anchor: ["anchor", "anchor text", "link text"],
  authority: ["authority", "authority score", "as", "domain authority", "domain rating", "dr"],
  firstSeen: ["first seen", "first_seen", "first seen date"],
  lastSeen: ["last seen", "last_seen", "last seen date"],
  toxicScore: ["toxic score", "toxicity score", "toxicity", "toxic"],
  category: ["category", "toxic marker", "marker"],
  action: ["action", "recommended action", "status"],
  prompt: ["prompt", "query", "question"],
  platform: ["platform", "engine"],
  model: ["model", "model name", "model_name"],
  modelVersion: ["model version", "model_version", "version"],
  sampleId: ["sample id", "sample_id", "observation id", "observation_id"],
  answerComplete: ["answer complete", "answer_complete", "full answer", "full_answer"],
  locale: ["locale", "language", "lang"],
  region: ["region", "country", "market"],
  capturedAt: ["captured at", "captured_at", "date"],
  answerText: ["answer text", "answer_text", "answer", "response"],
  mentionedBrand: ["mentioned brand", "mentioned_brand", "brand mentioned", "brand_mentioned"],
  brandPosition: ["brand position", "brand_position", "position"],
  competitorsMentioned: ["competitors mentioned", "competitors_mentioned", "competitors"],
  citationUrls: ["citation urls", "citation url", "citations", "citation"],
  answerAccuracy: ["answer accuracy", "answer_accuracy", "accuracy"],
  notes: ["notes", "note"]
};

const REQUIRED = {
  keyword_overview: ["keyword"],
  keyword_magic: ["keyword"],
  keyword_gap: ["keyword"],
  position_tracking: ["keyword"],
  on_page_ideas: ["page", "idea"],
  backlink_analytics: ["sourceUrl", "targetUrl"],
  backlink_audit: ["sourceUrl", "toxicScore"],
  ai_visibility: ["prompt"]
};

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
  const headers = rows[0].map(normalizeHeader);
  return rows.slice(1).map((cells) => {
    const row = {};
    headers.forEach((header, index) => {
      row[header] = String(cells[index] ?? "").trim();
    });
    return row;
  });
}

function parseSemrushCsv(kind, text, options = {}) {
  const rows = parseCsv(text);
  const validation = validateRows(kind, rows);
  if (!validation.ok) return { ok: false, kind, rows: [], errors: validation.errors, warnings: validation.warnings, summary: emptySummary(kind) };
  const normalized = rows.map((row) => normalizeSemrushRow(kind, row, options)).filter(Boolean);
  const placeholder = detectPlaceholderRows(kind, normalized);
  if (placeholder.errors.length) {
    return { ok: false, kind, rows: [], errors: placeholder.errors, warnings: [...validation.warnings, ...placeholder.warnings], summary: emptySummary(kind) };
  }
  const importRows = placeholder.rows || normalized;
  return {
    ok: true,
    kind,
    rows: importRows,
    errors: [],
    warnings: [...validation.warnings, ...placeholder.warnings],
    summary: summarizeSemrushRows(kind, importRows)
  };
}

function previewSemrushCsvImport(kind, text, options = {}) {
  const rows = parseCsv(text);
  const validation = validateRows(kind, rows);
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const required = REQUIRED[kind] || [];
  const fieldStatus = required.map((field) => ({
    field,
    present: rows.length ? hasFieldColumn(rows[0], field) : false,
    aliases: HEADER_ALIASES[field] || [field]
  }));
  const parsed = validation.ok ? parseSemrushCsv(kind, text, options) : { rows: [], summary: emptySummary(kind) };
  const ok = validation.ok && parsed.ok !== false;
  const errors = [...validation.errors, ...(parsed.errors || [])];
  const warnings = [...validation.warnings, ...(parsed.warnings || [])];
  const sampleRows = ok ? parsed.rows.slice(0, 5) : rows.slice(0, 5);
  return {
    ok,
    kind,
    parserId: `semrush_${kind}`,
    parserVersion: "2026-06-18",
    sourceProduct: kind === "ai_visibility" ? "AI visibility CSV" : kind.startsWith("backlink_") ? "Backlink CSV" : "SEMrush CSV",
    reportType: kind,
    requiredColumns: required,
    detectedHeaders: headers,
    fieldStatus,
    rowCount: rows.length,
    validRowCount: parsed.rows.length,
    badRowCount: ok ? Math.max(0, rows.length - parsed.rows.length) : rows.length,
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
    sampleRows,
    summary: parsed.summary,
    nextStep: ok ? "confirm_import" : "fix_file"
  };
}

function validateRows(kind, rows) {
  const errors = [];
  const warnings = [];
  if (!REQUIRED[kind]) errors.push(`Unsupported SEMrush CSV kind: ${kind}`);
  if (!rows.length) errors.push("CSV has no data rows.");
  const sample = rows[0] || {};
  const fields = REQUIRED[kind] || [];
  fields.forEach((field) => {
    if (!hasFieldColumn(sample, field)) errors.push(`Missing required column: ${field}`);
  });
  if (rows.length > 50_000) warnings.push("CSV has more than 50,000 rows; import may be slow.");
  return { ok: errors.length === 0, errors, warnings };
}

function detectPlaceholderRows(kind, rows = []) {
  const warnings = [];
  const placeholders = rows.filter((row) => isPlaceholderSemrushRow(kind, row));
  const realRows = rows.filter((row) => !isPlaceholderSemrushRow(kind, row));
  if (!placeholders.length) return { errors: [], warnings, rows };
  const countText = `${placeholders.length} placeholder row${placeholders.length === 1 ? "" : "s"}`;
  const guidance = "Replace copied template placeholders with real exported rows before importing.";
  if (!realRows.length) {
    return { errors: [`CSV appears to contain only template placeholder data (${countText}). ${guidance}`], warnings, rows: [] };
  }
  warnings.push(`Skipped ${countText}. ${guidance}`);
  return { errors: [], warnings, rows: realRows };
}

function isPlaceholderSemrushRow(kind, row = {}) {
  const text = (value) => String(value || "").trim().toLowerCase();
  if (["keyword_overview", "keyword_magic", "keyword_gap", "position_tracking"].includes(kind)) {
    return text(row.keyword) === "search keyword" && !hasAny(row, ["volume", "kd", "position", "previous", "competitorPosition", "myPosition", "url", "myUrl", "competitorUrl"]);
  }
  if (kind === "on_page_ideas") {
    return placeholderUrl(row.page) && !hasAny(row, ["idea", "ideaType", "priority", "difficulty"]);
  }
  if (kind === "backlink_analytics") {
    return placeholderUrl(row.sourceUrl) && placeholderUrl(row.targetUrl) && !hasAny(row, ["anchor", "authority", "firstSeen", "lastSeen", "linkState"]);
  }
  if (kind === "backlink_audit") {
    return placeholderUrl(row.sourceUrl) && !hasAny(row, ["anchor", "toxicScore", "category", "recommendedAction"]);
  }
  if (kind === "ai_visibility") {
    return text(row.prompt) === "your prompt" && !hasAny(row, ["answerText", "mentionedBrand", "brandPosition", "competitorsMentioned", "citationUrls", "notes"]);
  }
  return false;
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
  return text === "https://example.com/page" || text === "https://source.example/page" || text === "/page";
}

function normalizeSemrushRow(kind, row, options = {}) {
  if (kind === "keyword_overview") return normalizeKeywordRow(row, "keyword_overview", options);
  if (kind === "keyword_magic") return normalizeKeywordRow(row, "keyword_magic", options);
  if (kind === "position_tracking") return normalizePositionRow(row, options);
  if (kind === "keyword_gap") return normalizeGapRow(row, options);
  if (kind === "on_page_ideas") return normalizeIdeaRow(row, options);
  if (kind === "backlink_analytics") return normalizeBacklinkAnalyticsRow(row, options);
  if (kind === "backlink_audit") return normalizeBacklinkAuditRow(row, options);
  if (kind === "ai_visibility") return normalizeAiVisibilityRow(row, options);
  return null;
}

function normalizeKeywordRow(row, sourceType, options) {
  const keyword = readField(row, "keyword");
  if (!keyword) return null;
  const volume = numberOrBlank(readField(row, "volume"));
  const kd = percentOrNumber(readField(row, "kd"));
  const intent = normalizeIntent(readField(row, "intent") || inferIntent(keyword));
  return {
    sourceType,
    site: options.site || "",
    keyword,
    volume,
    kd,
    intent,
    cpc: numberOrBlank(readField(row, "cpc")),
    trend: readField(row, "trend"),
    serpFeatures: splitList(readField(row, "serpFeatures")),
    group: readField(row, "group"),
    competition: numberOrBlank(readField(row, "competition")),
    results: numberOrBlank(readField(row, "results")),
    modifiers: extractModifiers(keyword),
    landingPageSuggestion: "",
    pageOwnershipStatus: "manual_review",
    allowNewPages: options.allowNewPages === true
  };
}

function normalizePositionRow(row, options) {
  const keyword = readField(row, "keyword");
  if (!keyword) return null;
  const position = numberOrBlank(readField(row, "position"));
  const previous = numberOrBlank(readField(row, "previous"));
  const difference = readField(row, "difference") === "" && position !== "" && previous !== "" ? previous - position : numberOrBlank(readField(row, "difference"));
  return {
    sourceType: "position_tracking",
    site: options.site || "",
    keyword,
    position,
    previous,
    difference,
    url: readField(row, "url"),
    serpFeatures: splitList(readField(row, "serpFeatures")),
    status: rankStatus(position, previous, difference)
  };
}

function normalizeGapRow(row, options) {
  const keyword = readField(row, "keyword");
  if (!keyword) return null;
  const myPosition = numberOrBlank(readField(row, "myPosition"));
  const competitorPosition = numberOrBlank(readField(row, "competitorPosition"));
  return {
    sourceType: "keyword_gap",
    site: options.site || "",
    keyword,
    volume: numberOrBlank(readField(row, "volume")),
    kd: percentOrNumber(readField(row, "kd")),
    intent: normalizeIntent(readField(row, "intent") || inferIntent(keyword)),
    myPosition,
    myUrl: readField(row, "myUrl"),
    competitor: readField(row, "competitor"),
    competitorPosition,
    competitorUrl: readField(row, "competitorUrl"),
    gapType: classifyGap(myPosition, competitorPosition)
  };
}

function normalizeIdeaRow(row, options) {
  const page = readField(row, "page");
  const idea = readField(row, "idea");
  if (!page || !idea) return null;
  return {
    sourceType: "on_page_ideas",
    site: options.site || "",
    page,
    ideaType: readField(row, "ideaType") || "SEO Idea",
    idea,
    priority: normalizePriority(readField(row, "priority")),
    difficulty: readField(row, "difficulty"),
    taskTitle: `${readField(row, "ideaType") || "SEO Idea"}: ${idea}`.slice(0, 160)
  };
}

function normalizeBacklinkAnalyticsRow(row, options) {
  const sourceUrl = readField(row, "sourceUrl");
  const targetUrl = readField(row, "targetUrl");
  if (!sourceUrl || !targetUrl) return null;
  const authorityObservation = readAuthorityObservation(row);
  const targetClassification = classifyBacklinkTarget(targetUrl, options);
  return {
    sourceType: "backlink_analytics",
    site: options.site || "",
    sourceUrl,
    targetUrl,
    sourceHost: hostFromUrl(sourceUrl),
    targetHost: hostFromUrl(targetUrl),
    anchor: readField(row, "anchor"),
    // `authority` remains as a compatibility value. Metric identity is the
    // comparison boundary; Authority Score, DA and DR are not interchangeable.
    authority: authorityObservation.value,
    authorityMetric: authorityObservation,
    metricProvider: authorityObservation.provider,
    metricName: authorityObservation.metricName,
    metricScale: authorityObservation.scale,
    firstSeen: readField(row, "firstSeen"),
    lastSeen: readField(row, "lastSeen"),
    linkState: inferLinkState(readField(row, "action"), readField(row, "lastSeen")),
    ownershipStatus: targetClassification.ownershipStatus,
    competitorStatus: targetClassification.competitorStatus,
    opportunityType: targetClassification.opportunityType,
    opportunityDerivationSource: targetClassification.derivationSource,
    reviewStatus: targetClassification.reviewStatus
  };
}

function normalizeBacklinkAuditRow(row, options) {
  const sourceUrl = readField(row, "sourceUrl");
  if (!sourceUrl) return null;
  const rawToxicScore = optionalNumber(readField(row, "toxicScore"));
  const action = readField(row, "action");
  const vendorAction = normalizeVendorBacklinkAction(action);
  const heuristicReviewBand = backlinkHeuristicReviewBand(rawToxicScore);
  return {
    sourceType: "backlink_audit",
    site: options.site || "",
    sourceUrl,
    targetUrl: readField(row, "targetUrl"),
    sourceHost: hostFromUrl(sourceUrl),
    targetHost: hostFromUrl(readField(row, "targetUrl")),
    anchor: readField(row, "anchor"),
    rawToxicScore,
    toxicScore: rawToxicScore,
    category: readField(row, "category"),
    vendorActionRaw: action || null,
    vendorAction,
    recommendedAction: vendorAction,
    heuristicReviewBand,
    riskLevel: legacyRiskLevel(heuristicReviewBand, vendorAction),
    derivationSource: vendorAction ? "vendor_export" : rawToxicScore == null ? "not_observed" : "local_heuristic",
    evidenceClass: vendorAction ? "vendor_claim" : "local_heuristic",
    reviewStatus: rawToxicScore == null && !vendorAction ? "needs_data" : "manual_review",
    automationPermission: "propose",
    priorityCeiling: "P2"
  };
}

function normalizeAiVisibilityRow(row, options) {
  const prompt = readField(row, "prompt");
  if (!prompt) return null;
  const answerText = readField(row, "answerText");
  return normalizeAiObservationEvidence({
    sourceType: "ai_visibility",
    site: options.site || "",
    host: options.host || "",
    prompt,
    platform: readField(row, "platform") || "manual",
    model: readField(row, "model") || readField(row, "platform"),
    modelVersion: readField(row, "modelVersion"),
    sampleId: readField(row, "sampleId"),
    locale: readField(row, "locale"),
    region: readField(row, "region"),
    capturedAt: readField(row, "capturedAt"),
    answerText,
    answerComplete: readField(row, "answerComplete"),
    mentionedBrand: readField(row, "mentionedBrand"),
    brandPosition: numberOrBlank(readField(row, "brandPosition")),
    competitorsMentioned: splitList(readField(row, "competitorsMentioned")),
    citationUrls: splitList(readField(row, "citationUrls")),
    answerAccuracy: readField(row, "answerAccuracy") || "unknown",
    notes: readField(row, "notes")
  }, { host: options.host });
}

function summarizeSemrushRows(kind, rows) {
  const summary = emptySummary(kind);
  summary.rows = rows.length;
  if (kind === "keyword_magic" || kind === "keyword_overview" || kind === "keyword_gap") {
    summary.totalVolume = rows.reduce((sum, row) => sum + numberValue(row.volume), 0);
    summary.intentCounts = countBy(rows, "intent");
  }
  if (kind === "keyword_magic") {
    summary.modifiers = topModifiers(rows);
  }
  if (kind === "keyword_gap") {
    summary.gapCounts = countBy(rows, "gapType");
    summary.missingLandingPages = rows.filter((row) => row.gapType === "missing" && row.competitorUrl && !row.myUrl).length;
  }
  if (kind === "position_tracking") {
    summary.statusCounts = countBy(rows, "status");
    summary.losers = rows.filter((row) => row.status === "lost" || row.status === "down").length;
  }
  if (kind === "on_page_ideas") {
    summary.pages = new Set(rows.map((row) => row.page)).size;
    summary.priorityCounts = countBy(rows, "priority");
  }
  if (kind === "backlink_analytics") {
    summary.referringDomains = new Set(rows.map((row) => row.sourceHost).filter(Boolean)).size;
    summary.targetPages = new Set(rows.map((row) => row.targetUrl).filter(Boolean)).size;
    summary.authorityMetricGroups = summarizeAuthorityMetricGroups(rows);
    summary.averageAuthority = summary.authorityMetricGroups.length === 1 ? summary.authorityMetricGroups[0].average : null;
    summary.authorityComparisonStatus = summary.authorityMetricGroups.length > 1 ? "not_comparable_across_metric_families" : summary.authorityMetricGroups.length === 1 ? "single_metric_family" : "needs_data";
    summary.linkStates = countBy(rows, "linkState");
    summary.opportunityCounts = countBy(rows, "opportunityType");
  }
  if (kind === "backlink_audit") {
    summary.riskCounts = countBy(rows, "riskLevel");
    summary.vendorActionCounts = countBy(rows, "vendorAction");
    summary.heuristicReviewBandCounts = countBy(rows, "heuristicReviewBand");
    summary.actionCounts = summary.vendorActionCounts;
    summary.disavowCandidates = rows.filter((row) => row.vendorAction === "disavow").length;
    summary.unknownRiskRows = rows.filter((row) => row.reviewStatus === "needs_data").length;
  }
  if (kind === "ai_visibility") {
    summary.prompts = rows.length;
    summary.observedMentions = rows.filter((row) => row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false)).length;
    summary.unknownMentions = rows.length - summary.observedMentions;
    summary.mentions = rows.filter((row) => row.metadataComplete && row.mentionedBrand === true).length;
    summary.mentionRate = summary.observedMentions ? summary.mentions / summary.observedMentions : null;
    summary.citations = rows.reduce((sum, row) => sum + row.citationUrls.length, 0);
    summary.visibilityGaps = rows.filter((row) => row.actionReady && row.gapType === "mention_gap").length;
    summary.citationGaps = rows.filter((row) => row.actionReady && row.gapType === "citation_gap").length;
    summary.needsData = rows.filter((row) => row.observationStatus === "needs_data").length;
    summary.topCompetitors = topList(rows.flatMap((row) => row.competitorsMentioned));
  }
  return summary;
}

function emptySummary(kind) {
  return { kind, rows: 0 };
}

function readField(row, field) {
  const aliases = HEADER_ALIASES[field] || [field];
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
  }
  return "";
}

function hasFieldColumn(row, field) {
  const aliases = HEADER_ALIASES[field] || [field];
  return aliases.some((alias) => Object.prototype.hasOwnProperty.call(row, normalizeHeader(alias)));
}

function normalizeHeader(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function numberOrBlank(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text || text === "-") return "";
  const parsed = Number(text.replace("%", ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function percentOrNumber(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text || text === "-") return "";
  const parsed = numberOrBlank(text);
  if (parsed === "") return "";
  return text.includes("%") || parsed > 1 ? parsed : parsed;
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function splitList(value) {
  return String(value || "").split(/[;,|]/).map((item) => item.trim()).filter(Boolean);
}

function hostFromUrl(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch (_error) {
    return "";
  }
}

function normalizeIntent(value) {
  const text = String(value || "").toLowerCase();
  if (/transaction|buy|commercial/.test(text)) return text.includes("transaction") ? "transactional" : "commercial";
  if (/inform|question|learn/.test(text)) return "informational";
  if (/navig/.test(text)) return "navigational";
  return text || "unknown";
}

function inferIntent(keyword) {
  const text = String(keyword || "").toLowerCase();
  if (/\b(best|alternative|vs|review|tool|app|software)\b/.test(text)) return "commercial";
  if (/\b(how|what|why|guide|ideas|examples)\b/.test(text)) return "informational";
  if (/\b(login|download|pricing|buy)\b/.test(text)) return "transactional";
  return "informational";
}

function normalizePriority(value) {
  const text = String(value || "").trim().toUpperCase();
  if (["P0", "P1", "P2", "P3"].includes(text)) return text;
  if (/high|critical/.test(text.toLowerCase())) return "P1";
  if (/low/.test(text.toLowerCase())) return "P3";
  return "P2";
}

function extractModifiers(keyword) {
  const stop = new Set(["ai", "the", "a", "an", "for", "and", "or", "to", "of", "in", "with"]);
  return String(keyword || "").toLowerCase().split(/\s+/).filter((word) => word.length > 2 && !stop.has(word)).slice(0, 8);
}

function classifyGap(myPosition, competitorPosition) {
  const mine = numberValue(myPosition);
  const theirs = numberValue(competitorPosition);
  if (!mine && theirs) return "missing";
  if (mine && theirs && mine > theirs) return "weak";
  if (mine && theirs && mine < theirs) return "strong";
  if (mine && theirs) return "shared";
  return "unknown";
}

function rankStatus(position, previous, difference) {
  const current = numberValue(position);
  const prev = numberValue(previous);
  const diff = numberValue(difference);
  if (!current && prev) return "lost";
  if (current && !prev) return "new";
  if (diff > 0) return "up";
  if (diff < 0) return "down";
  return "stable";
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function topModifiers(rows) {
  const counts = {};
  rows.forEach((row) => {
    (row.modifiers || []).forEach((modifier) => {
      counts[modifier] = (counts[modifier] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([modifier, count]) => ({ modifier, count }));
}

function topList(items) {
  const counts = {};
  items.filter(Boolean).forEach((item) => {
    counts[item] = (counts[item] || 0) + 1;
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));
}

function inferLinkState(action, lastSeen) {
  const text = String(action || "").toLowerCase();
  if (/lost|removed|deleted/.test(text)) return "lost";
  if (/new/.test(text)) return "new";
  if (!lastSeen) return "unknown";
  return "active";
}

function classifyBacklinkTarget(targetUrl, options = {}) {
  const targetHost = hostFromUrl(targetUrl);
  const ownHost = hostFromUrl(String(options.host || "").includes("://") ? options.host : `https://${options.host || ""}`);
  if (!targetHost || !ownHost) {
    return {
      ownershipStatus: "unknown",
      competitorStatus: "unknown",
      opportunityType: "needs_ownership_data",
      derivationSource: "insufficient_site_scope",
      reviewStatus: "needs_data"
    };
  }
  if (targetHost === ownHost) {
    return {
      ownershipStatus: "owned",
      competitorStatus: "not_applicable",
      opportunityType: "own_backlink",
      derivationSource: "host_match",
      reviewStatus: "observed"
    };
  }
  const declaredCompetitors = new Set([
    ...(Array.isArray(options.competitorHosts) ? options.competitorHosts : []),
    ...(Array.isArray(options.competitors) ? options.competitors : [])
  ].map((value) => hostFromUrl(String(value).includes("://") ? value : `https://${value}`)).filter(Boolean));
  const declaredCompetitor = declaredCompetitors.has(targetHost);
  return {
    ownershipStatus: "non_owned",
    competitorStatus: declaredCompetitor ? "declared_competitor" : "unknown",
    opportunityType: declaredCompetitor ? "declared_competitor_link_candidate" : "non_owned_target_candidate",
    derivationSource: declaredCompetitor ? "site_competitor_configuration" : "host_mismatch_only",
    reviewStatus: "manual_review"
  };
}

function normalizeVendorBacklinkAction(action) {
  const text = String(action ?? "").trim().toLowerCase();
  return new Set(["disavow", "remove", "keep", "review", "other"]).has(text) ? text : null;
}

function backlinkHeuristicReviewBand(rawToxicScore) {
  if (rawToxicScore == null) return "needs_data";
  if (rawToxicScore >= 70) return "elevated_review";
  if (rawToxicScore >= 45) return "moderate_review";
  return "lower_review";
}

function legacyRiskLevel(heuristicReviewBand, vendorAction) {
  if (vendorAction === "disavow") return "vendor_disavow_review";
  if (vendorAction === "remove") return "vendor_remove_review";
  if (heuristicReviewBand === "elevated_review") return "heuristic_elevated_review";
  if (heuristicReviewBand === "moderate_review") return "heuristic_moderate_review";
  if (heuristicReviewBand === "lower_review") return "heuristic_lower_review";
  return "needs_data";
}

function readAuthorityObservation(row = {}) {
  const candidates = [
    { header: "authority score", provider: "semrush", metricName: "authority_score", scale: "0-100" },
    { header: "as", provider: "semrush", metricName: "authority_score", scale: "0-100" },
    { header: "domain authority", provider: "moz", metricName: "domain_authority", scale: "0-100" },
    { header: "domain rating", provider: "ahrefs", metricName: "domain_rating", scale: "0-100" },
    { header: "dr", provider: "ahrefs", metricName: "domain_rating", scale: "0-100" },
    { header: "authority", provider: "unknown", metricName: "authority_unspecified", scale: "unknown" }
  ];
  const match = candidates.find((candidate) => Object.prototype.hasOwnProperty.call(row, candidate.header) && String(row[candidate.header] ?? "").trim() !== "")
    || candidates.find((candidate) => Object.prototype.hasOwnProperty.call(row, candidate.header));
  if (!match) return { provider: null, metricName: null, scale: null, value: null, evidenceStatus: "needs_data" };
  const value = optionalNumber(row[match.header]);
  return {
    provider: match.provider,
    metricName: match.metricName,
    scale: match.scale,
    value,
    evidenceStatus: value == null ? "needs_data" : match.provider === "unknown" ? "source_ambiguous" : "observed"
  };
}

function summarizeAuthorityMetricGroups(rows = []) {
  const groups = new Map();
  rows.forEach((row) => {
    const metric = row.authorityMetric || {};
    if (metric.value == null || !metric.metricName) return;
    const key = `${metric.provider || "unknown"}|${metric.metricName}|${metric.scale || "unknown"}`;
    const current = groups.get(key) || { provider: metric.provider || null, metricName: metric.metricName, scale: metric.scale || null, values: [] };
    current.values.push(metric.value);
    groups.set(key, current);
  });
  return Array.from(groups.values()).map((group) => ({
    provider: group.provider,
    metricName: group.metricName,
    scale: group.scale,
    observedRows: group.values.length,
    average: meanOptional(group.values)
  }));
}

function meanOptional(values = []) {
  const numeric = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (!numeric.length) return null;
  return Math.round((numeric.reduce((sum, value) => sum + value, 0) / numeric.length) * 10) / 10;
}

function optionalNumber(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text || text === "-") return null;
  const parsed = Number(text.replace("%", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export {
  parseCsv,
  parseSemrushCsv,
  previewSemrushCsvImport,
  normalizeSemrushRow,
  summarizeSemrushRows
};

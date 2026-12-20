function buildCompetitorStrategy(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const rows = collectRows(imports);
  const gapRows = rows.filter((row) => row.sourceType === "keyword_gap");
  const keywordRows = rows.filter((row) => row.sourceType === "keyword_magic" || row.sourceType === "keyword_overview");
  const positionRows = rows.filter((row) => row.sourceType === "position_tracking");
  const missing = gapRows.filter((row) => row.gapType === "missing");
  const weak = gapRows.filter((row) => row.gapType === "weak");
  const strong = gapRows.filter((row) => row.gapType === "strong");
  const shared = gapRows.filter((row) => row.gapType === "shared");
  const untapped = findUntappedKeywords(gapRows);
  const competitorPages = groupCompetitorPages(gapRows);
  const longTailPatterns = extractLongTailPatterns([...missing, ...weak, ...keywordRows]);
  const missingLandingPages = missing
    .filter((row) => row.competitorUrl && !row.myUrl)
    .sort(sortOpportunity)
    .slice(0, 50)
    .map(strategyRow);
  const weakLandingPages = weak
    .sort(sortOpportunity)
    .slice(0, 50)
    .map(strategyRow);
  const positionDrops = positionRows
    .filter((row) => row.status === "lost" || row.status === "down")
    .sort((a, b) => numberValue(b.previous) - numberValue(a.previous))
    .slice(0, 30)
    .map((row) => ({
      keyword: row.keyword,
      url: row.url,
      currentRank: row.position,
      previousRank: row.previous,
      status: row.status,
      recommendedAction: "Audit the ranking page, compare competitor coverage, and refresh internal links/content."
    }));
  return {
    ok: true,
    host,
    generatedAt: options.generatedAt || new Date().toISOString(),
    importedRows: rows.length,
    gapRows: gapRows.length,
    summary: {
      competitors: countUnique(gapRows.map((row) => row.competitor)),
      missing: missing.length,
      weak: weak.length,
      strong: strong.length,
      shared: shared.length,
      untapped: untapped.length,
      competitorPages: competitorPages.length,
      positionDrops: positionDrops.length,
      totalMissingVolume: sum(missing.map((row) => row.volume)),
      totalWeakVolume: sum(weak.map((row) => row.volume))
    },
    competitorCounts: topList(gapRows.map((row) => row.competitor)),
    gapCounts: countBy(gapRows, "gapType"),
    longTailPatterns,
    competitorPages,
    missingLandingPages,
    weakLandingPages,
    untappedKeywords: untapped.slice(0, 50).map(strategyRow),
    positionDrops,
    hubSpokeSuggestions: buildHubSpokeSuggestions(longTailPatterns, missingLandingPages, weakLandingPages),
    integrity: [
      "Competitor ranks and URLs are only shown when imported Keyword Gap/Position rows include them.",
      "Long-tail patterns are mined from imported keywords; they are not live SERP evidence.",
      "Missing/weak recommendations require page audit and SERP review before publishing changes."
    ]
  };
}

function collectRows(imports) {
  return (Array.isArray(imports) ? imports : []).flatMap((item) => {
    const rows = Array.isArray(item.rows) ? item.rows : [];
    return rows.map((row) => ({ ...row, importId: row.importId || item.id || "", importKind: item.kind || row.importKind || "" }));
  });
}

function findUntappedKeywords(gapRows) {
  const byKeyword = new Map();
  gapRows.forEach((row) => {
    if (row.gapType !== "missing") return;
    const key = normalizeKeyword(row.keyword);
    if (!key) return;
    const item = byKeyword.get(key) || { ...row, competitors: new Set(), competitorUrls: new Set() };
    if (row.competitor) item.competitors.add(row.competitor);
    if (row.competitorUrl) item.competitorUrls.add(row.competitorUrl);
    item.volume = maxNumeric(item.volume, row.volume);
    item.kd = item.kd === "" || item.kd == null ? row.kd : item.kd;
    byKeyword.set(key, item);
  });
  return Array.from(byKeyword.values())
    .filter((row) => row.competitors.size >= 2)
    .map((row) => ({
      ...row,
      competitor: Array.from(row.competitors).join("; "),
      competitorUrl: Array.from(row.competitorUrls).slice(0, 3).join("; "),
      gapType: "untapped"
    }))
    .sort(sortOpportunity);
}

function groupCompetitorPages(gapRows) {
  const map = new Map();
  gapRows.forEach((row) => {
    if (!row.competitorUrl) return;
    const key = `${row.competitor || "competitor"}|${row.competitorUrl}`;
    const item = map.get(key) || {
      competitor: row.competitor || "competitor",
      url: row.competitorUrl,
      keywords: [],
      bestRank: "",
      totalVolume: 0,
      intents: new Set(),
      gapTypes: new Set()
    };
    item.keywords.push(row.keyword);
    item.bestRank = bestRank(item.bestRank, row.competitorPosition);
    item.totalVolume += numberValue(row.volume);
    if (row.intent) item.intents.add(row.intent);
    if (row.gapType) item.gapTypes.add(row.gapType);
    map.set(key, item);
  });
  return Array.from(map.values())
    .map((item) => ({
      competitor: item.competitor,
      url: item.url,
      keywordCount: item.keywords.length,
      sampleKeywords: item.keywords.slice(0, 6),
      bestRank: item.bestRank,
      totalVolume: item.totalVolume,
      intents: Array.from(item.intents),
      gapTypes: Array.from(item.gapTypes),
      recommendedAction: item.gapTypes.has("missing") ? "Create or map an owned landing page for this competitor topic." : "Rewrite the owned page to close the competitor coverage gap."
    }))
    .sort((a, b) => b.totalVolume - a.totalVolume || numberValue(a.bestRank) - numberValue(b.bestRank))
    .slice(0, 50);
}

function extractLongTailPatterns(rows) {
  const phrases = new Map();
  rows.forEach((row) => {
    const words = tokenize(row.keyword);
    for (let size = 2; size <= 4; size += 1) {
      for (let index = 0; index <= words.length - size; index += 1) {
        const phrase = words.slice(index, index + size).join(" ");
        if (!phrase || isWeakPhrase(phrase)) continue;
        const item = phrases.get(phrase) || { pattern: phrase, count: 0, totalVolume: 0, keywords: new Set(), intents: new Set(), gapTypes: new Set() };
        item.count += 1;
        item.totalVolume += numberValue(row.volume);
        item.keywords.add(row.keyword);
        if (row.intent) item.intents.add(row.intent);
        if (row.gapType) item.gapTypes.add(row.gapType);
        phrases.set(phrase, item);
      }
    }
  });
  return Array.from(phrases.values())
    .filter((item) => item.count >= 2)
    .map((item) => {
      const gapTypes = Array.from(item.gapTypes);
      return {
        pattern: item.pattern,
        count: item.count,
        totalVolume: item.totalVolume,
        sampleKeywords: Array.from(item.keywords).slice(0, 5),
        intents: Array.from(item.intents),
        gapTypes,
        suggestedPageType: gapTypes.includes("missing") || item.totalVolume >= 1000 ? "landing_or_hub" : "section_or_faq"
      };
    })
    .sort((a, b) => b.count - a.count || b.totalVolume - a.totalVolume)
    .slice(0, 30);
}

function buildHubSpokeSuggestions(patterns, missingRows, weakRows) {
  return patterns.slice(0, 8).map((pattern) => {
    const relatedMissing = missingRows.filter((row) => normalizeKeyword(row.keyword).includes(pattern.pattern)).slice(0, 5);
    const relatedWeak = weakRows.filter((row) => normalizeKeyword(row.keyword).includes(pattern.pattern)).slice(0, 5);
    return {
      hubTopic: pattern.pattern,
      pageType: pattern.suggestedPageType,
      totalVolume: pattern.totalVolume,
      missingKeywords: relatedMissing.map((row) => row.keyword),
      weakKeywords: relatedWeak.map((row) => row.keyword),
      recommendedAction: relatedMissing.length
        ? "Map this intent to an existing page first; a new-page proposal needs explicit authorization and duplicate/ownership review."
        : "Review the existing page and user intent; FAQ, schema, copy and links each require separate applicability and UX review."
    };
  });
}

function strategyRow(row) {
  return {
    keyword: row.keyword,
    intent: row.intent || "unknown",
    volume: row.volume,
    kd: row.kd,
    gapType: row.gapType,
    myPosition: row.myPosition,
    myUrl: row.myUrl,
    competitor: row.competitor,
    competitorPosition: row.competitorPosition,
    competitorUrl: row.competitorUrl,
    recommendedAction: row.gapType === "missing" || row.gapType === "untapped"
      ? "Map an approved existing page first; only propose a new page after explicit authorization and intent/duplicate review."
      : row.gapType === "weak"
        ? "Review the existing page against the intended user job; do not default to rewrite, FAQ, schema or more links."
        : "Monitor and keep evidence fresh."
  };
}

function sortOpportunity(a, b) {
  return numberValue(b.volume) - numberValue(a.volume) || numberValue(a.competitorPosition) - numberValue(b.competitorPosition);
}

function tokenize(keyword) {
  const stop = new Set(["the", "and", "for", "with", "that", "this", "from", "your", "you", "app", "tool", "best"]);
  return normalizeKeyword(keyword).split(/\s+/).filter((word) => word.length > 2 && !stop.has(word));
}

function isWeakPhrase(phrase) {
  return phrase.split(" ").length < 2 || /^(roleplay ai|chat ai)$/.test(phrase);
}

function bestRank(left, right) {
  const l = numberValue(left);
  const r = numberValue(right);
  if (!l) return right;
  if (!r) return left;
  return Math.min(l, r);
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
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([value, count]) => ({ value, count }));
}

function countUnique(values) {
  return new Set(values.filter(Boolean)).size;
}

function sum(values) {
  return values.reduce((total, value) => total + numberValue(value), 0);
}

function maxNumeric(left, right) {
  if (left === "" || left == null) return right;
  return Math.max(numberValue(left), numberValue(right));
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ");
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  buildCompetitorStrategy
};

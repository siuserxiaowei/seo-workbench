function buildKeywordIntelligenceSnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const site = String(options.site || host || "");
  const createdAt = options.generatedAt || new Date().toISOString();
  const policy = keywordIntelligencePolicy(options);
  const pageMappings = normalizePageMappings(options.existingPageMappings || options.pageMappings, host);
  const rows = collectKeywordRows(imports, host).map((row) => normalizeKeywordRow(row, { host, pageMappings })).filter((row) => row.keyword);
  const byKeyword = mergeKeywordRows(rows);
  const keywords = Array.from(byKeyword.values()).sort((a, b) => numberValue(b.opportunityScore) - numberValue(a.opportunityScore) || numberValue(b.volume) - numberValue(a.volume) || a.keyword.localeCompare(b.keyword));
  const questions = keywords.filter((row) => row.keywordClass === "question");
  const variations = keywords.filter((row) => row.keywordClass === "variation");
  const related = keywords.filter((row) => row.keywordClass === "related");
  const modifiers = buildModifierRows(keywords);
  const serpFeatures = buildSerpFeatureRows(keywords);
  const groups = buildGroupRows(keywords);
  const trendRows = buildTrendRows(keywords);
  const opportunities = keywords.filter((row) => row.opportunityType !== "monitor").slice(0, 100);
  const tasks = buildKeywordIntelligenceTasks({ opportunities, questions, modifiers, host, site, ...policy });
  return {
    ok: true,
    id: options.id || `keyword_intelligence_${Date.now()}`,
    createdAt,
    site,
    host,
    policy,
    importCount: countKeywordImports(imports, host),
    rowCount: keywords.length,
    taskCount: tasks.length,
    keywords,
    questions,
    variations,
    related,
    modifiers,
    serpFeatures,
    groups,
    trends: trendRows,
    opportunities,
    tasks,
    summary: summarizeKeywordIntelligence({ keywords, questions, variations, related, modifiers, serpFeatures, groups, trendRows, opportunities, tasks }),
    integrity: [
      "Keyword Intelligence uses imported Keyword Overview and Keyword Magic CSV rows only.",
      "Volume, KD, CPC, SERP features, trend and intent are imported fields or deterministic classifications from imported keywords.",
      "The module does not query Google or Semrush live and does not fabricate search volume, KD, SERP features, trends or question counts.",
      "Third-party volume, KD and intent can order review candidates but cannot create P0/P1 tasks, personalized difficulty, or ranking probability.",
      "Existing-page mapping is the only action in Keyword Intelligence. New-page proposals require the per-keyword, host-scoped, locale-scoped evidence and approval gate in Keyword Matrix.",
      "FAQ, schema and internal-link changes require separate applicability evidence and UX review before implementation.",
      "Generated tasks require later page, GSC, rank or crawl proof before verified, and no observed ranking change is attributed to these proposals."
    ]
  };
}

function buildKeywordIntelligenceTasks({ opportunities = [], questions = [], modifiers = [], host = "", site = "", allowNewPages = false, faqApplicable = false, schemaApplicable = false, internalLinksApplicable = false, uxReviewed = false } = {}) {
  const now = new Date().toISOString();
  const tasks = [];
  const gates = keywordChangeGates({ faqApplicable, schemaApplicable, internalLinksApplicable, uxReviewed });
  opportunities.slice(0, 50).forEach((row, index) => {
    const ownedPageUrl = normalizeOwnedUrl(row.existingPageUrl, host || site);
    tasks.push({
      id: `keyword_intelligence_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "keyword_intelligence",
      site,
      host,
      url: ownedPageUrl,
      evidenceId: row.importIds.join(","),
      status: "todo",
      priority: boundedVendorPriority(row.priority, row.opportunityScore),
      priorityCeiling: "P2",
      priorityScore: row.opportunityScore,
      category: ownedPageUrl ? "existing_page_keyword_review" : "existing_page_mapping",
      title: keywordTaskTitle(row),
      why: `Third-party keyword evidence for review only: volume=${display(row.volume)}, KD=${display(row.kd)}, intent=${row.intent || "unknown"}, class=${row.keywordClass}, SERP=${row.serpFeatures.join(", ") || "—"}. These fields do not establish urgency, personalized difficulty, or ranking impact.`,
      how: keywordTaskHow(row, { allowNewPages: false, gates }),
      keyword: row.keyword,
      intent: row.intent,
      volume: row.volume,
      kd: row.kd,
      evidenceClass: "vendor_claim",
      evidenceSourceType: "imported_dataset",
      evidenceStatus: "review_candidate",
      automationPermission: "propose",
      causalClaimAllowed: false,
      allowNewPages: false,
      newPageGateStatus: "not_applicable_keyword_intelligence",
      pageMappingStatus: ownedPageUrl ? "mapped_existing_page" : "needs_existing_page_mapping",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      applicabilityGates: gates,
      evidence: row.evidence,
      verificationSteps: [
        "Map the keyword to an approved existing page and document page ownership, user intent, locale, and duplication review.",
        "Keep new-page creation disabled here. A no-fit result may be reviewed only through Keyword Matrix's per-keyword evidence and approval gate.",
        "Record separate applicability evidence for any FAQ, schema, or internal-link candidate and complete UX review before implementation.",
        "Run page audit for indexability, title/H1/canonical and relevant internal-link evidence.",
        "Rebuild Keyword Intelligence/Keyword Matrix after changes.",
        "Use later GSC, Position Tracking, or crawl evidence before marking verified; report association only, not ranking causality."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later page, GSC, rank or crawl proof. No ranking causality may be inferred." }
    });
  });
  modifiers.filter((row) => row.keywordCount >= 3 && row.totalVolume > 0).slice(0, 12).forEach((row, index) => {
    tasks.push({
      id: `keyword_modifier_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "keyword_intelligence",
      site,
      host,
      url: "",
      evidenceId: "",
      status: "todo",
      priority: row.totalVolume >= 1000 ? "P2" : "P3",
      priorityCeiling: "P2",
      priorityScore: Math.min(68, 35 + Math.log10(Math.max(1, row.totalVolume)) * 10 + row.keywordCount),
      category: "keyword_modifier_cluster",
      title: `Review repeated modifier cluster: ${row.modifier}`,
      why: `Imported Keyword Magic/Overview rows show ${row.keywordCount} keywords with vendor-reported total volume ${row.totalVolume}; this is a review signal, not urgency or ranking evidence.`,
      how: keywordModifierTaskHow({ allowNewPages: false, gates }),
      keyword: row.modifier,
      evidenceClass: "vendor_claim",
      evidenceSourceType: "imported_dataset",
      evidenceStatus: "review_candidate",
      automationPermission: "propose",
      causalClaimAllowed: false,
      allowNewPages: false,
      newPageGateStatus: "not_applicable_keyword_intelligence",
      pageMappingStatus: "needs_existing_page_mapping",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      applicabilityGates: gates,
      evidence: row.examples.map((keyword) => ({ source: "keyword_intelligence", keyword, modifier: row.modifier })),
      verificationSteps: [
        "Map the modifier to an approved existing page first.",
        "Attach the existing page URL or a no-fit reason. New-page review belongs in Keyword Matrix and requires a scoped authorization record.",
        "Complete applicability and UX review for any visible FAQ or internal-link change.",
        "Rebuild Keyword Intelligence and Keyword Matrix.",
        "Verify with page audit/GSC/rank evidence if content is published without claiming ranking causality."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later content/page evidence or documented no-go review. No ranking causality may be inferred." }
    });
  });
  if (!tasks.length && questions.length) {
    const row = questions[0];
    const ownedPageUrl = normalizeOwnedUrl(row.existingPageUrl, host || site);
    tasks.push({
      id: `keyword_question_monitor_${Date.now()}_0`,
      createdAt: now,
      updatedAt: now,
      source: "keyword_intelligence",
      site,
      host,
      url: ownedPageUrl,
      evidenceId: row.importIds.join(","),
      status: "todo",
      priority: "P3",
      priorityCeiling: "P2",
      priorityScore: 30,
      category: ownedPageUrl ? "existing_page_question_review" : "existing_page_mapping",
      title: "Review imported question intent against an existing page",
      why: "Imported keywords contain question-style searches, but a query string alone does not establish that a visible FAQ or FAQPage markup is useful or applicable.",
      how: keywordTaskHow(row, { allowNewPages: false, gates }),
      keyword: row.keyword,
      evidenceClass: "vendor_claim",
      evidenceSourceType: "imported_dataset",
      evidenceStatus: "review_candidate",
      automationPermission: "propose",
      causalClaimAllowed: false,
      allowNewPages: false,
      newPageGateStatus: "not_applicable_keyword_intelligence",
      pageMappingStatus: ownedPageUrl ? "mapped_existing_page" : "needs_existing_page_mapping",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      applicabilityGates: gates,
      evidence: row.evidence,
      verificationSteps: [
        "Attach an approved existing-page mapping or no-fit reason.",
        "Require visible-answer intent, schema applicability, and UX review before proposing FAQ content or markup.",
        "If published, run page audit and later GSC/rank checks without attributing ranking changes."
      ],
      proof: { required: true, status: "missing", note: "Verified requires page/content evidence or documented review proof. No ranking causality may be inferred." }
    });
  }
  return tasks;
}

function collectKeywordRows(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "keyword_overview" || item.kind === "keyword_magic")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host)
    .flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importId: row.importId || item.id || "", importKind: item.kind, site: item.site || "", host: item.host || "" })) : []);
}

function countKeywordImports(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "keyword_overview" || item.kind === "keyword_magic")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host)
    .length;
}

function normalizeKeywordRow(row = {}, context = {}) {
  const keyword = normalizeKeyword(row.keyword);
  const modifiers = Array.isArray(row.modifiers) ? row.modifiers : extractModifiers(keyword);
  const mappedPage = context.pageMappings instanceof Map ? context.pageMappings.get(keyword) || "" : "";
  return {
    sourceType: row.sourceType || row.importKind || "keyword_import",
    importId: row.importId || "",
    keyword,
    volume: numberOrBlank(row.volume),
    kd: numberOrBlank(row.kd),
    intent: normalizeIntent(row.intent || inferIntent(keyword)),
    cpc: numberOrBlank(row.cpc),
    trend: row.trend || "",
    trendPoints: parseTrend(row.trend),
    serpFeatures: Array.isArray(row.serpFeatures) ? row.serpFeatures : splitList(row.serpFeatures),
    group: row.group || "",
    competition: numberOrBlank(row.competition),
    results: numberOrBlank(row.results),
    modifiers,
    keywordClass: classifyKeyword(keyword, row),
    existingPageUrl: mappedPage,
    pageOwnershipStatus: mappedPage ? "owned_existing" : "needs_review"
  };
}

function mergeKeywordRows(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (!row.keyword) return;
    const existing = map.get(row.keyword) || {
      keyword: row.keyword,
      volume: "",
      kd: "",
      intent: "unknown",
      cpc: "",
      trend: "",
      trendPoints: [],
      serpFeatures: [],
      groups: [],
      competition: "",
      results: "",
      modifiers: [],
      keywordClass: row.keywordClass,
      existingPageUrl: row.existingPageUrl,
      pageOwnershipStatus: row.pageOwnershipStatus,
      importIds: [],
      sources: [],
      evidence: []
    };
    existing.volume = maxNumeric(existing.volume, row.volume);
    if (existing.kd === "" && row.kd !== "") existing.kd = row.kd;
    if (existing.intent === "unknown" && row.intent !== "unknown") existing.intent = row.intent;
    if (existing.cpc === "" && row.cpc !== "") existing.cpc = row.cpc;
    if (row.trend && !existing.trend) existing.trend = row.trend;
    existing.trendPoints = mergeTrendPoints(existing.trendPoints, row.trendPoints);
    existing.serpFeatures = unique([...existing.serpFeatures, ...row.serpFeatures]);
    if (row.group) existing.groups = unique([...existing.groups, row.group]);
    if (existing.competition === "" && row.competition !== "") existing.competition = row.competition;
    if (existing.results === "" && row.results !== "") existing.results = row.results;
    existing.modifiers = unique([...existing.modifiers, ...row.modifiers]);
    if (existing.keywordClass === "related" && row.keywordClass !== "related") existing.keywordClass = row.keywordClass;
    if (!existing.existingPageUrl && row.existingPageUrl) existing.existingPageUrl = row.existingPageUrl;
    if (row.pageOwnershipStatus === "owned_existing") existing.pageOwnershipStatus = "owned_existing";
    existing.importIds = unique([...existing.importIds, row.importId].filter(Boolean));
    existing.sources = unique([...existing.sources, row.sourceType].filter(Boolean));
    existing.evidence.push({
      source: row.sourceType,
      importId: row.importId,
      keyword: row.keyword,
      volume: row.volume,
      kd: row.kd,
      intent: row.intent,
      serpFeatures: row.serpFeatures,
      group: row.group
    });
    map.set(row.keyword, finalizeKeywordRow(existing));
  });
  return map;
}

function finalizeKeywordRow(row) {
  const score = opportunityScore(row);
  return {
    ...row,
    opportunityScore: score,
    priority: score >= 52 ? "P2" : "P3",
    priorityCeiling: "P2",
    opportunityType: classifyOpportunity(row),
    trendDirection: trendDirection(row.trendPoints)
  };
}

function classifyOpportunity(row) {
  if (row.keywordClass === "question" && numberValue(row.volume) >= 20) return "question_intent_review";
  if ((row.intent === "commercial" || row.intent === "transactional") && numberValue(row.volume) >= 100 && numberValue(row.kd) <= 70) return row.existingPageUrl ? "existing_page_review" : "existing_page_mapping";
  if (numberValue(row.volume) >= 500 && numberValue(row.kd) <= 50) return row.existingPageUrl ? "existing_page_review" : "existing_page_mapping";
  return "monitor";
}

function opportunityScore(row) {
  const volumeScore = Math.min(45, Math.log10(Math.max(1, numberValue(row.volume))) * 11);
  const kdPenalty = Math.min(25, numberValue(row.kd) / 4);
  const intentBoost = row.intent === "transactional" ? 18 : row.intent === "commercial" ? 14 : row.intent === "informational" ? 8 : 4;
  const questionBoost = row.keywordClass === "question" ? 8 : 0;
  const serpBoost = row.serpFeatures.length ? Math.min(8, row.serpFeatures.length * 2) : 0;
  return Math.round(Math.max(0, volumeScore - kdPenalty + intentBoost + questionBoost + serpBoost) * 10) / 10;
}

function boundedVendorPriority(priority, score) {
  if (String(priority || "").toUpperCase() === "P3") return "P3";
  return numberValue(score) >= 52 ? "P2" : "P3";
}

function buildModifierRows(keywords) {
  const map = new Map();
  keywords.forEach((row) => {
    row.modifiers.forEach((modifier) => {
      const key = modifier.toLowerCase();
      const current = map.get(key) || { modifier, keywordCount: 0, totalVolume: 0, intents: new Map(), examples: [] };
      current.keywordCount += 1;
      current.totalVolume += numberValue(row.volume);
      current.intents.set(row.intent || "unknown", (current.intents.get(row.intent || "unknown") || 0) + 1);
      if (current.examples.length < 10) current.examples.push(row.keyword);
      map.set(key, current);
    });
  });
  return Array.from(map.values()).map((row) => ({
    modifier: row.modifier,
    keywordCount: row.keywordCount,
    totalVolume: row.totalVolume,
    intents: Array.from(row.intents.entries()).sort((a, b) => b[1] - a[1]).map(([intent]) => intent),
    examples: row.examples
  })).sort((a, b) => b.totalVolume - a.totalVolume || b.keywordCount - a.keywordCount || a.modifier.localeCompare(b.modifier)).slice(0, 100);
}

function buildSerpFeatureRows(keywords) {
  const map = new Map();
  keywords.forEach((row) => {
    row.serpFeatures.forEach((feature) => {
      const key = feature.toLowerCase();
      const current = map.get(key) || { feature, keywordCount: 0, totalVolume: 0, examples: [] };
      current.keywordCount += 1;
      current.totalVolume += numberValue(row.volume);
      if (current.examples.length < 10) current.examples.push(row.keyword);
      map.set(key, current);
    });
  });
  return Array.from(map.values()).sort((a, b) => b.totalVolume - a.totalVolume || b.keywordCount - a.keywordCount).slice(0, 50);
}

function buildGroupRows(keywords) {
  const map = new Map();
  keywords.forEach((row) => {
    const groups = row.groups.length ? row.groups : ["ungrouped"];
    groups.forEach((group) => {
      const current = map.get(group) || { group, keywordCount: 0, totalVolume: 0, avgKdValues: [], examples: [] };
      current.keywordCount += 1;
      current.totalVolume += numberValue(row.volume);
      if (row.kd !== "") current.avgKdValues.push(numberValue(row.kd));
      if (current.examples.length < 10) current.examples.push(row.keyword);
      map.set(group, current);
    });
  });
  return Array.from(map.values()).map((row) => ({
    group: row.group,
    keywordCount: row.keywordCount,
    totalVolume: row.totalVolume,
    avgKd: average(row.avgKdValues),
    examples: row.examples
  })).sort((a, b) => b.totalVolume - a.totalVolume || b.keywordCount - a.keywordCount).slice(0, 50);
}

function buildTrendRows(keywords) {
  return keywords
    .filter((row) => row.trendPoints.length >= 2)
    .map((row) => ({
      keyword: row.keyword,
      first: row.trendPoints[0].value,
      last: row.trendPoints[row.trendPoints.length - 1].value,
      change: row.trendPoints[row.trendPoints.length - 1].value - row.trendPoints[0].value,
      direction: trendDirection(row.trendPoints),
      points: row.trendPoints
    }))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 50);
}

function summarizeKeywordIntelligence({ keywords, questions, variations, related, modifiers, serpFeatures, groups, trendRows, opportunities, tasks }) {
  return {
    keywords: keywords.length,
    totalVolume: keywords.reduce((sum, row) => sum + numberValue(row.volume), 0),
    averageKd: average(keywords.map((row) => row.kd)),
    questions: questions.length,
    variations: variations.length,
    related: related.length,
    modifiers: modifiers.length,
    serpFeatures: serpFeatures.length,
    groups: groups.length,
    trends: trendRows.length,
    opportunities: opportunities.length,
    existingPageMappingOpportunities: opportunities.filter((row) => row.opportunityType === "existing_page_mapping").length,
    questionIntentReviews: opportunities.filter((row) => row.opportunityType === "question_intent_review").length,
    tasks: tasks.length,
    intentCounts: countBy(keywords, "intent"),
    classCounts: countBy(keywords, "keywordClass")
  };
}

function classifyKeyword(keyword, row = {}) {
  if (/^(who|what|when|where|why|how|can|does|do|is|are|should|which)\b|\?$/i.test(keyword)) return "question";
  if (row.sourceType === "keyword_overview") return "overview";
  if (row.group || (row.modifiers && row.modifiers.length)) return "variation";
  return "related";
}

function keywordTaskTitle(row) {
  if (row.existingPageUrl) return `Review existing page mapping for "${row.keyword}"`;
  return `Map an existing page for "${row.keyword}"`;
}

function keywordTaskHow(row, { allowNewPages, gates }) {
  const target = row.existingPageUrl ? `Review the approved existing page ${row.existingPageUrl}` : "Map an approved existing page";
  const newPage = allowNewPages
    ? "If no existing page fits, a separate new-page proposal may be reviewed because explicit authorization is present."
    : "New pages remain disabled because allowNewPages is false; record a no-fit reason instead.";
  return `${target} against the user job, locale, page ownership, duplication risk, and available first-party/SERP evidence. ${newPage} ${describeChangeGates(gates)}`;
}

function keywordModifierTaskHow({ allowNewPages, gates }) {
  const newPage = allowNewPages
    ? "A separate new-page proposal still needs documented no-fit, ownership, and duplicate review."
    : "New-page creation remains disabled.";
  return `Map examples to approved existing pages and decide whether the cluster reflects a real user job or only vendor grouping. ${newPage} ${describeChangeGates(gates)}`;
}

function keywordIntelligencePolicy(options = {}) {
  return {
    allowNewPages: false,
    requestedAllowNewPages: options.allowNewPages === true,
    newPageReviewRoute: "keyword_matrix_per_keyword_gate",
    faqApplicable: options.faqApplicable === true,
    schemaApplicable: options.schemaApplicable === true,
    internalLinksApplicable: options.internalLinksApplicable === true,
    uxReviewed: options.uxReviewed === true
  };
}

function keywordChangeGates({ faqApplicable, schemaApplicable, internalLinksApplicable, uxReviewed }) {
  return {
    faq: faqApplicable === true ? "applicable_candidate" : "needs_applicability_evidence",
    schema: schemaApplicable === true ? "applicable_candidate" : "needs_applicability_evidence",
    internalLinks: internalLinksApplicable === true ? "applicable_candidate" : "needs_applicability_evidence",
    ux: uxReviewed === true ? "reviewed" : "review_required"
  };
}

function describeChangeGates(gates) {
  const pending = [];
  if (gates.faq !== "applicable_candidate") pending.push("FAQ");
  if (gates.schema !== "applicable_candidate") pending.push("schema");
  if (gates.internalLinks !== "applicable_candidate") pending.push("internal links");
  const applicability = pending.length ? `${pending.join(", ")} remain out of scope until applicability evidence is attached.` : "FAQ, schema, and internal links are applicability candidates only.";
  const ux = gates.ux === "reviewed" ? "Preserve the recorded UX review and require apply/publish approval." : "Complete UX review before proposing any visible block or navigation change.";
  return `${applicability} ${ux}`;
}

function normalizePageMappings(value, ownedHost) {
  const map = new Map();
  if (Array.isArray(value)) {
    value.forEach((row) => {
      const keyword = normalizeKeyword(row && (row.keyword || row.query));
      const url = normalizeOwnedUrl(row && (row.url || row.page), ownedHost);
      if (keyword && url) map.set(keyword, url);
    });
    return map;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([keyword, url]) => {
      const normalized = normalizeKeyword(keyword);
      const page = normalizeOwnedUrl(url, ownedHost);
      if (normalized && page) map.set(normalized, page);
    });
  }
  return map;
}

function parseTrend(value) {
  return String(value || "").split(/[;|]/).map((item) => {
    const [date, raw] = item.split(":");
    const parsed = Number(String(raw || "").replace(/,/g, ""));
    return date && Number.isFinite(parsed) ? { date: date.trim(), value: parsed } : null;
  }).filter(Boolean);
}

function mergeTrendPoints(a = [], b = []) {
  const map = new Map();
  [...a, ...b].forEach((point) => {
    if (point && point.date) map.set(point.date, point);
  });
  return Array.from(map.values()).sort((x, y) => x.date.localeCompare(y.date));
}

function trendDirection(points) {
  if (!Array.isArray(points) || points.length < 2) return "";
  const first = points[0].value;
  const last = points[points.length - 1].value;
  if (last > first) return "up";
  if (last < first) return "down";
  return "flat";
}

function inferIntent(keyword) {
  const text = String(keyword || "").toLowerCase();
  if (/\b(price|pricing|buy|coupon|discount|subscription)\b/.test(text)) return "transactional";
  if (/\b(best|top|alternative|alternatives|vs|review|compare|comparison|app|tool|software)\b/.test(text)) return "commercial";
  if (/^(what|how|why|when|where|who|can|does|is|are)\b/.test(text)) return "informational";
  return "unknown";
}

function normalizeIntent(value) {
  const text = String(value || "").toLowerCase();
  if (text.includes("transaction")) return "transactional";
  if (text.includes("commercial")) return "commercial";
  if (text.includes("navigation")) return "navigational";
  if (text.includes("info")) return "informational";
  return text || "unknown";
}

function extractModifiers(keyword) {
  const stop = new Set(["ai", "the", "a", "an", "for", "with", "and", "or", "to", "of", "in"]);
  return normalizeKeyword(keyword).split(/\s+/).filter((word) => word.length > 2 && !stop.has(word)).slice(0, 8);
}

function splitList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value || "").split(/[;|,]/).map((item) => item.trim()).filter(Boolean);
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function unique(values) {
  return Array.from(new Set(values.filter((value) => value !== "" && value != null)));
}

function maxNumeric(a, b) {
  if (a === "" || a == null) return b === "" || b == null ? "" : numberValue(b);
  if (b === "" || b == null) return numberValue(a);
  return Math.max(numberValue(a), numberValue(b));
}

function average(values) {
  const numeric = values.map(numberValue).filter((value) => Number.isFinite(value) && value > 0);
  if (!numeric.length) return "";
  return Math.round((numeric.reduce((sum, value) => sum + value, 0) / numeric.length) * 10) / 10;
}

function numberOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function numberValue(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeOwnedUrl(value, ownedHost) {
  const raw = String(value || "").trim();
  const host = normalizeHost(ownedHost);
  if (!raw || !host) return "";
  try {
    const parsed = new URL(raw, `https://${host}`);
    return normalizeHost(parsed.hostname) === host ? parsed.href : "";
  } catch (_error) {
    return "";
  }
}

export {
  buildKeywordIntelligenceSnapshot,
  buildKeywordIntelligenceTasks
};

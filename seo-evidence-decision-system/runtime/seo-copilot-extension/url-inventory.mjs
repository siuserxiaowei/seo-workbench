import { reviewTaskFields, visibilitySignals } from "./site-audit.mjs";

function buildUrlInventorySnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || input.host || "").trim();
  const generatedAt = input.generatedAt || new Date().toISOString();
  const latestSiteAudit = latestForHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const latestUrlInspection = latestForHost(db.urlInspections || [], host, (item) => item.host || item.site);
  const profile = latestForHost(db.sites || [], host, (item) => item.host || item.canonicalHost || item.origin || item.startUrl);
  const acceptedPatterns = [
    ...(Array.isArray(profile && profile.acceptedNoindexPatterns) ? profile.acceptedNoindexPatterns : []),
    ...(Array.isArray(input.acceptedPatterns) ? input.acceptedPatterns : [])
  ];
  const rowsByUrl = new Map();
  const addRow = (url, patch = {}) => {
    const normalized = normalizeUrl(url);
    if (!normalized) return null;
    const existing = rowsByUrl.get(normalized) || createInventoryRow(normalized, host || normalizeHost(normalized));
    const merged = mergeInventoryRow(existing, patch);
    rowsByUrl.set(normalized, merged);
    return merged;
  };

  (Array.isArray(latestSiteAudit && latestSiteAudit.pages) ? latestSiteAudit.pages : []).forEach((page) => {
    const signals = visibilitySignals(page);
    addRow(page.url, {
      siteAuditId: latestSiteAudit.id || "",
      inCrawl: true,
      inSitemap: booleanOrBlank(page.inSitemap),
      statusCode: blankableNumber(signals.status),
      indexable: booleanOrBlank(signals.indexable),
      crawlRestricted: signals.crawlRestricted,
      canonicalReview: signals.ambiguousCanonical,
      hasNoindex: signals.noindex,
      scopedNoindex: signals.scopedNoindex,
      graphEvidenceStatus: page.graphEvidenceStatus || latestSiteAudit.crawlCoverage?.graphEvidenceStatus || "needs_data",
      xRobotsTag: stringValue(page.xRobotsTag),
      robots: stringValue(page.robots),
      canonical: stringValue(page.canonical),
      title: stringValue(page.title),
      h1: stringValue(page.h1),
      inlinks: blankableNumber(page.inlinks),
      crawlDepth: blankableNumber(page.depth),
      sitemapSource: page.inSitemap === true ? appendSource("", "site_audit") : "",
      evidence: [`site_audit:${latestSiteAudit.id || "latest"}`]
    });
  });

  (Array.isArray(latestUrlInspection && latestUrlInspection.rows) ? latestUrlInspection.rows : []).forEach((row) => {
    addRow(row.url, {
      urlInspectionId: latestUrlInspection.id || "",
      inUrlInspection: true,
      coverageState: stringValue(row.coverageState),
      inspectionVerdict: stringValue(row.verdict),
      inspectionSeverity: stringValue(row.severity),
      inspectionCategory: stringValue(row.category),
      indexingAllowed: stringValue(row.indexingAllowed),
      crawlAllowed: stringValue(row.crawlAllowed),
      pageFetch: stringValue(row.pageFetch),
      userCanonical: stringValue(row.userCanonical),
      googleCanonical: stringValue(row.googleCanonical),
      lastCrawl: stringValue(row.lastCrawl),
      referringPage: stringValue(row.referringPage),
      inspectionSitemap: stringValue(row.sitemap),
      inSitemap: row.sitemap ? true : "",
      sitemapSource: row.sitemap ? appendSource("", "url_inspection") : "",
      acceptedExclusion: row.category === "accepted_exclusion" || isAcceptedUrl(row.url, acceptedPatterns),
      evidence: [`url_inspection:${latestUrlInspection.id || "latest"}`]
    });
  });

  const rows = Array.from(rowsByUrl.values()).map((row) => classifyInventoryRow(row, acceptedPatterns)).sort(sortInventoryRows);
  const tasks = buildUrlInventoryTasks(rows, { host, site });
  return {
    id: input.id || `url_inventory_${Date.now()}`,
    createdAt: generatedAt,
    site,
    host,
    sourceIds: {
      siteAudit: latestSiteAudit && latestSiteAudit.id || "",
      urlInspection: latestUrlInspection && latestUrlInspection.id || "",
      siteProfile: profile && profile.id || ""
    },
    sourceStatus: {
      siteAudit: latestSiteAudit ? "available" : "unavailable",
      urlInspection: latestUrlInspection ? "available" : "unavailable",
      siteProfile: profile ? "available" : "unavailable"
    },
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeUrlInventory(rows, tasks),
    integrity: [
      "URL Inventory merges local crawl/Site Audit rows, imported GSC URL Inspection rows, and site profile metadata only.",
      "It does not call the live Google URL Inspection API and does not automate Request Indexing.",
      "Missing sitemap, crawl, indexation, traffic, or ranking evidence remains unavailable instead of being filled with fake zeroes.",
      "Accepted utility/removed URLs are recorded as accepted exclusions and do not create P0/P1 indexation tasks."
    ]
  };
}

function createInventoryRow(url, host) {
  return {
    url,
    host,
    inCrawl: false,
    inSitemap: "",
    inUrlInspection: false,
    statusCode: "",
    indexable: "",
    robots: "",
    canonical: "",
    title: "",
    h1: "",
    inlinks: "",
    crawlDepth: "",
    coverageState: "",
    inspectionVerdict: "",
    inspectionSeverity: "",
    inspectionCategory: "",
    indexingAllowed: "",
    crawlAllowed: "",
    pageFetch: "",
    userCanonical: "",
    googleCanonical: "",
    lastCrawl: "",
    referringPage: "",
    inspectionSitemap: "",
    sitemapSource: "",
    acceptedExclusion: false,
    inventoryState: "review",
    priority: "P3",
    reason: "",
    evidence: []
  };
}

function mergeInventoryRow(existing, patch) {
  const merged = { ...existing };
  Object.entries(patch || {}).forEach(([key, value]) => {
    if (key === "evidence") {
      merged.evidence = Array.from(new Set([...(merged.evidence || []), ...(Array.isArray(value) ? value : [value]).filter(Boolean)]));
      return;
    }
    if (key === "sitemapSource") {
      merged.sitemapSource = appendSource(merged.sitemapSource, value);
      return;
    }
    if (key === "acceptedExclusion") {
      merged.acceptedExclusion = Boolean(merged.acceptedExclusion || value);
      return;
    }
    if (value === "" || value == null) return;
    merged[key] = value;
  });
  return merged;
}

function classifyInventoryRow(row, acceptedPatterns = []) {
  const acceptedExclusion = Boolean(row.acceptedExclusion || isAcceptedUrl(row.url, acceptedPatterns));
  const signals = visibilitySignals(row);
  const noindex = row.hasNoindex || signals.noindex || /^(?:no|false|0)$/i.test(String(row.indexingAllowed ?? "").trim());
  const restricted = row.crawlRestricted || signals.crawlRestricted;
  const canonicalReview = row.canonicalReview || signals.ambiguousCanonical;
  const notIndexed = /not on google|not indexed|excluded|discovered|crawled - currently/i.test(`${row.coverageState} ${row.inspectionVerdict} ${row.inspectionCategory}`);
  const classify = (inventoryState, priority, reason) => ({
    ...row, indexable: restricted || canonicalReview || (noindex && signals.indexable !== false) ? "" : booleanOrBlank(signals.indexable),
    acceptedExclusion, inventoryState, priority, reason
  });
  if (acceptedExclusion) return classify("accepted_exclusion", "accepted", "An explicit inspection exclusion or site-specific owner pattern covers this URL.");
  if (restricted) return classify("crawl_restriction_review", "P2", "Check crawl permission and page role. A crawl restriction alone cannot prove exclusion from search.");
  if (signals.status >= 500 || signals.status === 429) return classify("response_review", "P2", "Recheck temporary availability or throttling. This single response cannot establish exclusion.");
  if (signals.status >= 400 || signals.redirect || noindex) {
    const state = row.inSitemap === true ? "sitemap_non_indexable" : "response_review";
    return classify(state, "P2", "Check the recorded response or directive against its date, scope, owner intent and the current production URL before any change. Preserve deliberate exclusions.");
  }
  if (canonicalReview) return classify("canonical_conflict", "P2", "Inspect the canonical cluster, locale and selected URL. A different or ambiguous canonical alone cannot prove exclusion.");
  if (signals.scopedNoindex || row.scopedNoindex) return classify("directive_review", "P2", "Confirm which crawler the exclusion directive applies to.");
  if (notIndexed) return classify("inspection_not_indexed", "P2", "Review the imported URL Inspection observation and its date. Confirm intended inclusion and current status separately.");
  if (!row.inCrawl && row.inUrlInspection) return classify("inspection_only", "P3", "Inspection evidence was imported without a matched crawl.");
  if (signals.indexable == null) return classify("indexability_unknown", "P3", "Collect complete HTTP, crawl and indexing evidence before drawing conclusions.");
  if (signals.indexable === false) return classify("response_review", "P2", "Check the source of the indexability flag. It does not identify a specific directive.");
  if (row.inSitemap === false) return classify("indexable_missing_sitemap", "P2", "Confirm sitemap completeness, preferred URL, intended audience and discovery before proposing inclusion.");
  if (row.inlinks === 0 && row.graphEvidenceStatus === "available") return classify("orphan_indexable", "P2", "No inlinks were seen in the covered graph. Verify the crawl scope, source page and user benefit.");
  if (row.inSitemap !== true) return classify("sitemap_unknown", "P3", "Sitemap membership is unknown.");
  return classify("observed", "ok", "No conflict observed within these sources. Actual indexing and performance require separate evidence.");
}

function buildUrlInventoryTasks(rows, options = {}) {
  const now = new Date().toISOString();
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => ["P0", "P1", "P2"].includes(row.priority) && !row.acceptedExclusion)
    .filter((row) => row.inventoryState !== "accepted_exclusion")
    .map((row, index) => ({
      id: `url_inventory_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "url_inventory",
      site: String(options.site || options.host || row.host || ""),
      host: normalizeHost(options.host || row.host || ""),
      url: row.url,
      evidenceId: `url_inventory:${hashText(`${row.url}:${row.inventoryState}`)}`,
      status: "todo",
      ...reviewTaskFields(),
      category: row.inventoryState,
      title: taskTitle(row),
      why: row.reason,
      how: taskHow(row),
      owner: "",
      dueDate: "",
      evidence: row.evidence || [],
      verificationSteps: [
        "Re-run Site Audit/crawl or import a newer URL Inspection CSV for the same URL.",
        "Confirm owner intent, repeated evidence and affected scope. Record intentional exclusions.",
        "Attach the newer snapshot id, live response evidence, or sitemap evidence before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires newer crawl, sitemap, URL Inspection, or live response proof." }
    }));
}

function taskTitle(row) {
  return `Review URL inventory: ${row.inventoryState.replace(/_/g, " ")}`;
}

function taskHow(row) {
  return `${row.reason} Record current evidence and owner intent. Do not change access, redirects or link placement during review.`;
}

function summarizeUrlInventory(rows, tasks) {
  const safeRows = Array.isArray(rows) ? rows : [];
  return {
    urls: safeRows.length,
    crawled: safeRows.filter((row) => row.inCrawl).length,
    inSitemap: safeRows.length && safeRows.every(row => typeof row.inSitemap === "boolean") ? safeRows.filter(row => row.inSitemap === true).length : null,
    observedInSitemap: safeRows.filter(row => row.inSitemap === true).length,
    inUrlInspection: safeRows.filter((row) => row.inUrlInspection).length,
    indexable: safeRows.length && safeRows.every(row => typeof row.indexable === "boolean") ? safeRows.filter(row => row.indexable === true).length : null,
    observedIndexable: safeRows.filter(row => row.indexable === true).length,
    unknownIndexability: safeRows.filter(row => typeof row.indexable !== "boolean").length,
    acceptedExclusions: safeRows.filter((row) => row.acceptedExclusion).length,
    indexableMissingSitemap: safeRows.filter((row) => row.inventoryState === "indexable_missing_sitemap").length,
    sitemapNonIndexable: safeRows.filter((row) => row.inventoryState === "sitemap_non_indexable").length,
    orphanIndexable: safeRows.length && safeRows.every(row => typeof row.indexable === "boolean" && (!row.indexable || (row.graphEvidenceStatus === "available" && Number.isFinite(row.inlinks))))
      ? safeRows.filter(row => row.indexable && row.inlinks === 0 && !row.acceptedExclusion).length : null,
    inspectionNotIndexed: safeRows.filter((row) => row.inventoryState === "inspection_not_indexed").length,
    canonicalConflicts: safeRows.filter((row) => row.inventoryState === "canonical_conflict").length,
    tasks: Array.isArray(tasks) ? tasks.length : 0,
    priorityCounts: countBy(safeRows, "priority"),
    stateCounts: countBy(safeRows, "inventoryState")
  };
}

function sortInventoryRows(a, b) {
  const priorityDelta = priorityScore(b.priority) - priorityScore(a.priority);
  if (priorityDelta) return priorityDelta;
  return String(a.url || "").localeCompare(String(b.url || ""));
}

function latestForHost(rows, host, getter) {
  const filtered = (Array.isArray(rows) ? rows : []).filter((item) => {
    if (!host) return true;
    return normalizeHost(getter(item) || "") === host;
  });
  return filtered[filtered.length - 1] || null;
}

function isAcceptedUrl(url, patterns = []) {
  const path = pathFromUrl(url);
  // Route names are not authorization. Only match explicit owner patterns
  // against the path, never an unrelated query parameter or host name.
  return (Array.isArray(patterns) ? patterns : []).some((pattern) => {
    const prefix = stringValue(pattern).replace(/\/\*?$/, "");
    return prefix.startsWith("/") && (path === prefix || path.startsWith(`${prefix}/`));
  });
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname;
  } catch (_error) {
    return String(value || "");
  }
}

function appendSource(existing, value) {
  const items = String(existing || "").split(";").map((item) => item.trim()).filter(Boolean);
  String(value || "").split(";").map((item) => item.trim()).filter(Boolean).forEach((item) => {
    if (!items.includes(item)) items.push(item);
  });
  return items.join("; ");
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
}

function stringValue(value) {
  return String(value == null ? "" : value).trim();
}

function booleanOrBlank(value) {
  return typeof value === "boolean" ? value : "";
}

function blankableNumber(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : "";
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25, ok: 0, accepted: -1 }[priority] || 0;
}

function countBy(rows, field) {
  return (Array.isArray(rows) ? rows : []).reduce((acc, row) => {
    const key = String(row[field] || "unknown");
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildUrlInventorySnapshot,
  buildUrlInventoryTasks,
  classifyInventoryRow,
  summarizeUrlInventory
};

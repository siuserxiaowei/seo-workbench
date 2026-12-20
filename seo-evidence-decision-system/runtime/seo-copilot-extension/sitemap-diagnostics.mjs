import { reviewTaskFields, visibilitySignals } from "./site-audit.mjs";

function parseSitemapXml(xml = "", options = {}) {
  const text = String(xml || "");
  const sourceUrl = String(options.sourceUrl || "");
  const fetchedAt = options.fetchedAt || new Date().toISOString();
  const isIndex = /<sitemapindex[\s>]/i.test(text);
  const entries = Array.from(text.matchAll(isIndex ? /<sitemap\b[\s\S]*?<\/sitemap>/gi : /<url\b[\s\S]*?<\/url>/gi))
    .map((match) => parseSitemapEntry(match[0], isIndex))
    .filter((entry) => entry.loc);
  return {
    ok: isIndex ? /<\/sitemapindex>/i.test(text) : /<urlset[\s>]/i.test(text) && /<\/urlset>/i.test(text),
    sourceUrl,
    fetchedAt,
    type: isIndex ? "sitemap_index" : "urlset",
    entryCount: entries.length,
    entries,
    urls: isIndex ? [] : entries.map((entry) => entry.loc),
    childSitemaps: isIndex ? entries.map((entry) => entry.loc) : [],
    warnings: buildXmlWarnings(text, entries, isIndex)
  };
}

function parseSitemapEntry(block, isIndex = false) {
  const entry = {
    loc: decodeXmlTag(block, "loc"),
    lastmod: decodeXmlTag(block, "lastmod"),
    sourceType: isIndex ? "sitemap" : "url"
  };
  if (!isIndex) {
    entry.changefreq = decodeXmlTag(block, "changefreq");
    entry.priority = decodeXmlTag(block, "priority");
    entry.images = Array.from(String(block || "").matchAll(/<image:loc>\s*([\s\S]*?)\s*<\/image:loc>/gi)).map((match) => decodeXml(match[1]).trim()).filter(Boolean);
  }
  return entry;
}

async function fetchSitemapDiagnosticSources(input = {}, deps = {}) {
  const fetchImpl = deps.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("fetch is not available");
  const host = normalizeHost(input.host || input.site || input.url || "");
  const roots = normalizeStringList(input.sitemapUrls || input.sitemapUrl || []).length
    ? normalizeStringList(input.sitemapUrls || input.sitemapUrl || [])
    : [originFromInput(input) ? `${originFromInput(input)}/sitemap.xml` : ""].filter(Boolean);
  const maxChildren = Math.max(0, Math.min(Math.trunc(Number(input.maxChildren ?? 8)), 20));
  const maxUrls = Math.max(1, Math.min(Math.trunc(Number(input.maxUrls ?? 5000)) || 5000, 50000));
  const sources = [];
  const errors = [];
  let truncated = roots.length > 10;
  let remaining = maxUrls;
  const retain = source => {
    if (source.type === "urlset") {
      if (source.entries.length > remaining) {
        truncated = true;
        source.truncated = true;
        source.entries = source.entries.slice(0, remaining);
        source.urls = source.urls.slice(0, remaining);
      }
      remaining -= source.entries.length;
    }
    sources.push(source);
  };
  for (const rootUrl of roots.slice(0, 10)) {
    if (!remaining) { truncated = true; break; }
    const fetched = await fetchSitemapXml(rootUrl, fetchImpl);
    if (!fetched.ok) {
      errors.push({ url: rootUrl, status: fetched.status, error: fetched.error || "" });
      continue;
    }
    const parsed = parseSitemapXml(fetched.xml, { sourceUrl: rootUrl });
    retain(parsed);
    if (parsed.type === "sitemap_index") {
      if (parsed.childSitemaps.length > maxChildren) truncated = true;
      for (const childUrl of parsed.childSitemaps.slice(0, maxChildren)) {
        if (!remaining) { truncated = true; break; }
        const child = await fetchSitemapXml(childUrl, fetchImpl);
        if (!child.ok) {
          errors.push({ url: childUrl, status: child.status, error: child.error || "" });
          continue;
        }
        const childParsed = parseSitemapXml(child.xml, { sourceUrl: childUrl });
        retain(childParsed);
      }
    }
  }
  return {
    host,
    roots,
    sources,
    truncated,
    errors
  };
}

async function fetchSitemapXml(url, fetchImpl) {
  try {
    const response = await fetchImpl(url, { method: "GET", redirect: "follow", headers: { "user-agent": "SEO-Copilot-Sitemap/0.1" } });
    const xml = await response.text();
    const ok = response.ok && /<(urlset|sitemapindex)[\s>]/i.test(xml);
    return {
      ok,
      url: response.url || url,
      status: response.status || null,
      xml: String(xml || ""),
      error: ok ? "" : response.ok ? "Expected sitemap XML" : response.status ? `HTTP ${response.status}` : "No HTTP status"
    };
  } catch (error) {
    return { ok: false, url, status: null, xml: "", error: error.message || String(error) };
  }
}

function buildSitemapDiagnosticsSnapshot(input = {}, db = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || input.host || "").trim();
  const fetched = input.fetched && typeof input.fetched === "object" ? input.fetched : null;
  const sourcePayloads = Array.isArray(input.sources) ? input.sources : fetched && Array.isArray(fetched.sources) ? fetched.sources : [];
  const sources = sourcePayloads.map((source) => normalizeSitemapSource(source)).filter(Boolean);
  const profile = latestForHost(db.sites || [], host, (item) => item.host || item.canonicalHost || item.origin || item.startUrl);
  const latestSiteAudit = latestForHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const latestUrlInventory = latestForHost(db.urlInventories || [], host, (item) => item.host || item.site);
  const rows = buildSitemapRows(sources, { latestSiteAudit, latestUrlInventory, host });
  const tasks = buildSitemapDiagnosticsTasks(rows, { host, site });
  const summary = summarizeSitemapDiagnostics(rows, sources, tasks, { truncated: fetched?.truncated, errors: fetched?.errors });
  return {
    id: input.id || `sitemap_diag_${Date.now()}`,
    createdAt: input.createdAt || new Date().toISOString(),
    site,
    host,
    sourceStatus: {
      fetch: fetched ? summary.coverage : "not_run",
      siteProfile: profile ? "available" : "unavailable",
      siteAudit: latestSiteAudit ? "available" : "unavailable",
      urlInventory: latestUrlInventory ? "available" : "unavailable"
    },
    roots: normalizeStringList(input.sitemapUrls || input.sitemapUrl || fetched && fetched.roots || profile && profile.sitemapUrls || []),
    sourceCount: sources.length,
    rowCount: rows.length,
    taskCount: tasks.length,
    sources,
    rows,
    tasks,
    fetchErrors: fetched && Array.isArray(fetched.errors) ? fetched.errors : [],
    summary,
    integrity: [
      "Sitemap Diagnostics uses public sitemap XML, site profile sitemap URLs, Site Audit rows, and URL Inventory rows only.",
      "It does not call the Google Search Console Sitemaps API unless a future authenticated connector is explicitly added.",
      "It does not claim Google submitted/discovered counts; public XML availability is not the same as GSC sitemap status.",
      "Missing crawl/indexability evidence remains unknown instead of being converted into fake errors."
    ]
  };
}

function normalizeSitemapSource(source) {
  if (!source || typeof source !== "object") return null;
  if (source.xml || source.text) return parseSitemapXml(source.xml || source.text, { sourceUrl: source.sourceUrl || source.url || "" });
  const type = source.type === "sitemap_index" ? "sitemap_index" : "urlset";
  const locations = type === "sitemap_index" ? source.childSitemaps : source.urls;
  const entries = Array.isArray(source.entries) ? source.entries : Array.isArray(locations) ? locations.map(loc => ({ loc })) : [];
  return {
    ok: source.ok !== false && [source.entries, source.urls, source.childSitemaps].some(Array.isArray),
    truncated: source.truncated === true,
    sourceUrl: String(source.sourceUrl || source.url || ""),
    fetchedAt: String(source.fetchedAt || new Date().toISOString()),
    type,
    entryCount: Number(source.entryCount || entries.length || 0),
    entries,
    urls: Array.isArray(source.urls) ? source.urls : type === "urlset" ? entries.map((entry) => entry.loc).filter(Boolean) : [],
    childSitemaps: Array.isArray(source.childSitemaps) ? source.childSitemaps : type === "sitemap_index" ? entries.map((entry) => entry.loc).filter(Boolean) : [],
    warnings: Array.isArray(source.warnings) ? source.warnings : []
  };
}

function buildSitemapRows(sources, context = {}) {
  const auditPages = new Map((context.latestSiteAudit && Array.isArray(context.latestSiteAudit.pages) ? context.latestSiteAudit.pages : []).map((page) => [normalizeUrl(page.url), page]));
  const inventoryRows = new Map((context.latestUrlInventory && Array.isArray(context.latestUrlInventory.rows) ? context.latestUrlInventory.rows : []).map((row) => [normalizeUrl(row.url), row]));
  const rowsByUrl = new Map();
  sources.forEach((source) => {
    (Array.isArray(source.entries) ? source.entries : []).forEach((entry) => {
      if (source.type === "sitemap_index") return;
      const url = normalizeUrl(entry.loc);
      if (!url) return;
      const page = auditPages.get(url) || {};
      const inventory = inventoryRows.get(url) || {};
      const existing = rowsByUrl.get(url) || {
        url,
        host: normalizeHost(url),
        sourceSitemaps: [],
        lastmod: "",
        changefreq: "",
        priorityValue: "",
        inCrawl: "",
        inUrlInventory: false,
        statusCode: "",
        indexable: "",
        robots: "",
        canonical: "",
        inventoryState: "",
        acceptedExclusion: false,
        issueType: "ok",
        priority: "ok",
        reason: "",
        evidence: []
      };
      existing.sourceSitemaps = Array.from(new Set([...existing.sourceSitemaps, source.sourceUrl].filter(Boolean)));
      existing.lastmod = existing.lastmod || entry.lastmod || "";
      existing.changefreq = existing.changefreq || entry.changefreq || "";
      existing.priorityValue = existing.priorityValue || entry.priority || "";
      existing.inCrawl = Object.keys(page).length ? true : existing.inCrawl;
      existing.inUrlInventory = Object.keys(inventory).length ? true : existing.inUrlInventory;
      // Do not backfill an explicitly unknown current response using a stale inventory.
      const observed = page.url ? page : inventory;
      const signals = visibilitySignals(observed);
      existing.statusCode = signals.status;
      existing.indexable = signals.indexable;
      existing.robots = observed.robots || "";
      existing.canonical = observed.canonical || "";
      existing.xRobotsTag = observed.xRobotsTag || "";
      existing.hasNoindex = signals.noindex || observed.hasNoindex === true;
      existing.crawlRestricted = signals.crawlRestricted || observed.crawlRestricted === true;
      existing.scopedNoindex = signals.scopedNoindex || observed.scopedNoindex === true;
      existing.canonicalReview = signals.ambiguousCanonical || observed.canonicalReview === true;
      existing.inventoryState = inventory.inventoryState || existing.inventoryState;
      existing.acceptedExclusion = Boolean(inventory.acceptedExclusion || existing.acceptedExclusion);
      existing.evidence = Array.from(new Set([...existing.evidence, `sitemap:${source.sourceUrl || "inline"}`, page.url ? `site_audit:${context.latestSiteAudit.id || "latest"}` : "", inventory.url ? `url_inventory:${context.latestUrlInventory.id || "latest"}` : ""].filter(Boolean)));
      rowsByUrl.set(url, classifySitemapRow(existing));
    });
  });
  return Array.from(rowsByUrl.values()).sort((a, b) => priorityScore(b.priority) - priorityScore(a.priority) || a.url.localeCompare(b.url));
}

function classifySitemapRow(row) {
  const signals = visibilitySignals(row);
  const review = (issueType, reason) => ({ ...row, issueType, priority: "P2", reason });
  if (row.acceptedExclusion) return { ...row, issueType: "accepted_exclusion", priority: "accepted", reason: "URL is an accepted exclusion in URL Inventory evidence." };
  if (signals.status >= 500) return review("sitemap_5xx", `Observed HTTP ${signals.status}. Verify availability independently and recheck before changing sitemap membership.`);
  if (signals.status >= 400) return review("sitemap_4xx", `Observed HTTP ${signals.status}. Check access, throttling or intentional retirement and repeat the request.`);
  if (signals.redirect) return review("sitemap_redirect", `Observed HTTP ${signals.status}. Confirm the intended route, destination and preferred URL.`);
  if (row.crawlRestricted) return review("sitemap_crawl_restriction", "Confirm the crawler and intended access. A crawl restriction alone cannot establish index status.");
  if (row.hasNoindex) return review("sitemap_noindex", "An exclusion directive was observed. Verify current intent, scope and crawl access.");
  if (row.canonicalReview) return review("sitemap_canonical_conflict", "Review duplicate consolidation, locale and preferred URL. Canonical declarations are hints.");
  if (row.scopedNoindex || row.indexable === false) return review("sitemap_indexability_review", "Check the agent and the source of the indexability flag. No general noindex directive is established.");
  if (row.inCrawl === "" && !row.inUrlInventory) return { ...row, issueType: "sitemap_uncrawled", priority: "P3", reason: "URL appears in sitemap, but no crawl or URL Inventory evidence is available yet." };
  if (signals.indexable == null) return { ...row, issueType: "sitemap_unknown", priority: "P3", reason: "Document evidence is incomplete. No indexing conclusion is available." };
  return { ...row, issueType: "ok", priority: "ok", reason: "No sitemap-specific conflict observed. This does not establish indexing." };
}

function buildSitemapDiagnosticsTasks(rows, options = {}) {
  const now = new Date().toISOString();
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => ["P0", "P1", "P2"].includes(row.priority) && !row.acceptedExclusion)
    .map((row, index) => ({
      id: `sitemap_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "sitemap_diagnostics",
      site: String(options.site || options.host || row.host || ""),
      host: normalizeHost(options.host || row.host || ""),
      url: row.url,
      evidenceId: `sitemap:${hashText(`${row.url}:${row.issueType}`)}`,
      status: "todo",
      ...reviewTaskFields(),
      category: row.issueType,
      title: sitemapTaskTitle(row),
      why: row.reason,
      how: sitemapTaskHow(row),
      owner: "",
      dueDate: "",
      evidence: row.evidence || [],
      verificationSteps: [
        "Fetch the public sitemap again or rerun Site Audit/URL Inventory.",
        "Confirm the intended canonical and sitemap membership, with a new check of the original URL.",
        "Attach the newer sitemap diagnostic, crawl snapshot, or live response proof before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires newer sitemap/crawl/live response evidence." }
    }));
}

function sitemapTaskTitle(row) {
  return `Review sitemap evidence: ${row.issueType.replace(/_/g, " ")}`;
}

function sitemapTaskHow(row) {
  return `${row.reason} Confirm the owner's intent and record the affected scope. Do not change access or sitemap membership during review.`;
}

function summarizeSitemapDiagnostics(rows, sources, tasks, capture = {}) {
  const observedSources = new Set(sources.map(source => normalizeUrl(source.sourceUrl)));
  const incomplete = capture.truncated || capture.errors?.length || sources.some(source =>
    source.ok === false || source.truncated || source.entryCount > source.entries?.length ||
    (source.childSitemaps || []).some(url => !observedSources.has(normalizeUrl(url)))
  );
  const coverage = !sources.length ? "unavailable" : incomplete ? "partial" : "available";
  return {
    coverage,
    urls: coverage === "available" ? rows.length : null,
    observedUrls: rows.length,
    sources: sources.length,
    sitemapIndexes: sources.filter((source) => source.type === "sitemap_index").length,
    urlsets: sources.filter((source) => source.type === "urlset").length,
    childSitemaps: sources.reduce((sum, source) => sum + (source.childSitemaps || []).length, 0),
    withLastmod: rows.filter((row) => row.lastmod).length,
    acceptedExclusions: rows.filter((row) => row.issueType === "accepted_exclusion").length,
    sitemap5xx: rows.filter(row => row.issueType === "sitemap_5xx").length,
    unknownIndexability: rows.filter(row => typeof row.indexable !== "boolean").length,
    sitemap4xx: rows.filter((row) => row.issueType === "sitemap_4xx").length,
    sitemapNoindex: rows.filter((row) => row.issueType === "sitemap_noindex").length,
    sitemapRedirect: rows.filter((row) => row.issueType === "sitemap_redirect").length,
    canonicalConflicts: rows.filter((row) => row.issueType === "sitemap_canonical_conflict").length,
    uncrawled: rows.filter((row) => row.issueType === "sitemap_uncrawled").length,
    tasks: Array.isArray(tasks) ? tasks.length : 0,
    priorityCounts: countBy(rows, "priority"),
    issueCounts: countBy(rows, "issueType")
  };
}

function buildXmlWarnings(text, entries, isIndex) {
  const warnings = [];
  if (!/<loc>[\s\S]*?<\/loc>/i.test(text)) warnings.push("no_loc_entries");
  if (!isIndex && entries.length >= 50000) warnings.push("url_limit_maybe_exceeded");
  if (String(text || "").length > 45 * 1024 * 1024) warnings.push("sitemap_size_near_limit");
  return warnings;
}

function decodeXmlTag(block, tag) {
  const match = String(block || "").match(new RegExp(`<${escapeRegExp(tag)}[^>]*>\\s*([\\s\\S]*?)\\s*<\\/${escapeRegExp(tag)}>`, "i"));
  return match ? decodeXml(match[1]).trim() : "";
}

function decodeXml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  return String(value || "").split(/[,\n;]/).map((item) => item.trim()).filter(Boolean);
}

function originFromInput(input = {}) {
  const raw = input.origin || input.startUrl || input.url || input.site || input.host || "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return `${parsed.protocol}//${parsed.hostname}`;
  } catch (_error) {
    return "";
  }
}

function latestForHost(rows, host, getter) {
  const filtered = (Array.isArray(rows) ? rows : []).filter((item) => {
    if (!host) return true;
    return normalizeHost(getter(item) || "") === host;
  });
  return filtered[filtered.length - 1] || null;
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

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildSitemapDiagnosticsSnapshot,
  buildSitemapDiagnosticsTasks,
  fetchSitemapDiagnosticSources,
  parseSitemapXml,
  summarizeSitemapDiagnostics
};

function parseUrlInspectionCsv(csv, options = {}) {
  const rows = parseCsv(csv).map((row) => normalizeUrlInspectionRow(row, options)).filter((row) => row.url && !isPlaceholderUrlInspectionRow(row));
  const tasks = buildUrlInspectionTasks(rows, options);
  return {
    ok: true,
    id: options.id || `url_inspection_${Date.now()}`,
    importedAt: options.importedAt || new Date().toISOString(),
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || ""),
    sourceLabel: options.sourceLabel || "GSC URL Inspection CSV",
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeUrlInspection(rows, tasks)
  };
}

function normalizeUrlInspectionRow(row = {}, options = {}) {
  const get = (...keys) => readAny(row, keys);
  const url = stringValue(get("url", "URL", "page", "Page", "address", "Address"));
  const coverageState = stringValue(get("coverageState", "Coverage State", "indexingStatus", "Indexing Status", "status", "Status", "reason", "Reason"));
  const verdict = stringValue(get("verdict", "Verdict", "urlIsOnGoogle", "URL is on Google"));
  const indexingAllowed = booleanOrBlank(get("indexingAllowed", "Indexing Allowed", "Indexing allowed?", "Indexing allowed"));
  const crawlAllowed = booleanOrBlank(get("crawlAllowed", "Crawl Allowed", "Crawl allowed?", "Crawl allowed"));
  const pageFetch = stringValue(get("pageFetch", "Page Fetch", "Page fetch"));
  const userCanonical = stringValue(get("userCanonical", "User Canonical", "User-declared canonical"));
  const googleCanonical = stringValue(get("googleCanonical", "Google Canonical", "Google-selected canonical"));
  const lastCrawl = stringValue(get("lastCrawl", "Last Crawl", "Last crawl"));
  const referringPage = stringValue(get("referringPage", "Referring Page", "Referring page"));
  const sitemap = stringValue(get("sitemap", "Sitemap", "sitemaps"));
  const notes = stringValue(get("notes", "Notes", "note"));
  const normalized = {
    id: `inspection_${hashText(`${url}:${coverageState}:${verdict}`)}`,
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || hostFromUrl(url)),
    url,
    coverageState,
    verdict,
    indexingAllowed,
    crawlAllowed,
    pageFetch,
    userCanonical,
    googleCanonical,
    lastCrawl,
    referringPage,
    sitemap,
    notes
  };
  const classification = classifyUrlInspection(normalized, options);
  return { ...normalized, ...classification };
}

function isPlaceholderUrlInspectionRow(row) {
  return placeholderUrl(row.url)
    && !hasAny(row, ["coverageState", "verdict", "indexingAllowed", "crawlAllowed", "pageFetch", "userCanonical", "googleCanonical", "lastCrawl", "referringPage", "sitemap", "notes"]);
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
  return text === "/page" || text === "https://example.com/page" || text === "http://example.com/page";
}

function classifyUrlInspection(row, options = {}) {
  const text = `${row.coverageState} ${row.verdict} ${row.pageFetch} ${row.notes}`.toLowerCase();
  const urlPath = pathFromUrl(row.url).toLowerCase();
  const acceptable = isAcceptableExcludedUrl(row.url, options) || /not found \(404\)|soft 404|blocked due to access forbidden|page with redirect|alternate page with proper canonical tag/.test(text) && isUtilityOrRemovedPath(urlPath);
  if (acceptable) {
    return {
      severity: "accepted",
      category: "acceptable_exclusion",
      action: "keep_excluded",
      reason: "This URL appears to be intentionally excluded, deleted, redirected, or not useful for organic indexing."
    };
  }
  if (/noindex|excluded by.*noindex/.test(text) || row.indexingAllowed === false) {
    return {
      severity: "P0",
      category: "noindex",
      action: "remove_noindex_or_confirm_exclusion",
      reason: "The URL is excluded by noindex or indexing is not allowed."
    };
  }
  if (/not found|404|soft 404/.test(text)) {
    return {
      severity: "P1",
      category: "not_found",
      action: "restore_redirect_or_remove_references",
      reason: "Google reports the URL as missing or soft 404."
    };
  }
  if (/redirect/.test(text)) {
    return {
      severity: "P2",
      category: "redirect",
      action: "update_internal_links_and_sitemap",
      reason: "Google sees this as a redirecting URL; canonical signals should point to the final URL."
    };
  }
  if (/duplicate|google chose different canonical|alternate page/.test(text) || canonicalConflict(row)) {
    return {
      severity: "P1",
      category: "canonical",
      action: "fix_canonical_or_differentiate_page",
      reason: "Google selected a different canonical or sees the URL as duplicate."
    };
  }
  if (/crawled.*not indexed|discovered.*not indexed/.test(text)) {
    return {
      severity: "P1",
      category: "indexing_quality",
      action: "strengthen_content_internal_links_and_sitemap",
      reason: "Google knows the URL but has not indexed it; quality, uniqueness, and discovery signals need review."
    };
  }
  if (/url is on google|indexed|submitted and indexed/.test(text)) {
    return {
      severity: "ok",
      category: "indexed",
      action: "monitor",
      reason: "The URL appears indexed or eligible."
    };
  }
  return {
    severity: "review",
    category: "unknown",
    action: "manual_review",
    reason: "The imported URL Inspection status needs manual interpretation."
  };
}

function buildUrlInspectionTasks(rows = [], options = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((row) => ["P0", "P1"].includes(row.severity))
    .map((row, index) => ({
      id: `url_inspection_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "url_inspection",
      site: options.site || row.site || "",
      host: normalizeHost(options.host || row.host || ""),
      url: row.url,
      evidenceId: row.id,
      status: "todo",
      priority: row.severity,
      priorityScore: row.severity === "P0" ? 100 : 75,
      category: row.category,
      title: taskTitle(row),
      why: row.reason,
      how: taskHow(row),
      owner: "",
      dueDate: "",
      evidence: [row],
      verificationSteps: [
        "Fix the URL state or document why exclusion is intentional.",
        "Re-run URL Inspection manually in Google Search Console.",
        "Re-import the URL Inspection CSV or add a new evidence note.",
        "Attach the new URL Inspection result before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires a newer GSC URL Inspection result or equivalent live evidence." }
    }));
}

function taskTitle(row) {
  if (row.category === "noindex") return `Fix noindex exclusion: ${shortUrl(row.url)}`;
  if (row.category === "canonical") return `Fix canonical/indexing conflict: ${shortUrl(row.url)}`;
  if (row.category === "not_found") return `Resolve indexed 404/soft 404: ${shortUrl(row.url)}`;
  if (row.category === "indexing_quality") return `Improve indexing quality: ${shortUrl(row.url)}`;
  return `Review URL Inspection issue: ${shortUrl(row.url)}`;
}

function taskHow(row) {
  if (row.category === "noindex") return "Remove noindex if this page should rank; otherwise mark it as intentional and keep it out of sitemap/internal SEO targets.";
  if (row.category === "canonical") return "Make canonical self-referencing or differentiate the page content/intent; update internal links and sitemap to the preferred URL.";
  if (row.category === "not_found") return "Restore the page, 301 redirect to the best replacement, or remove stale internal/sitemap references if deletion is intentional.";
  if (row.category === "indexing_quality") return "Strengthen content uniqueness, add hub/internal links, ensure sitemap inclusion, and request indexing manually when appropriate.";
  return "Inspect URL in GSC and decide whether to fix, redirect, noindex intentionally, or keep excluded.";
}

function summarizeUrlInspection(rows, tasks) {
  return {
    rows: rows.length,
    tasks: tasks.length,
    severityCounts: countBy(rows, "severity"),
    categoryCounts: countBy(rows, "category"),
    acceptedExclusions: rows.filter((row) => row.severity === "accepted").length
  };
}

function isAcceptableExcludedUrl(url, options = {}) {
  const path = pathFromUrl(url).toLowerCase();
  const explicit = Array.isArray(options.acceptedPatterns) ? options.acceptedPatterns : [];
  if (explicit.some((pattern) => path.includes(String(pattern).toLowerCase()))) return true;
  return isUtilityOrRemovedPath(path);
}

function isUtilityOrRemovedPath(path) {
  return /\/chats?(\/|$)|\/journey(\/|$)|\/season(\/|$)|\/story\/story-24(\/|$)|\/_next\/static\/|\/static\/media\/|\/api\/|\/auth\/|\/login(\/|$)|\/signup(\/|$)|\/user(\/|$)|\/profile(\/|$)|\/characters?\/deleted|\/deleted/.test(path);
}

function canonicalConflict(row) {
  if (!row.userCanonical || !row.googleCanonical) return false;
  return normalizeUrl(row.userCanonical) !== normalizeUrl(row.googleCanonical);
}

function parseCsv(text) {
  const rows = [];
  let current = [];
  let cell = "";
  let inQuotes = false;
  const pushCell = () => {
    current.push(cell);
    cell = "";
  };
  const pushRow = () => {
    if (current.length || cell) {
      pushCell();
      rows.push(current);
    }
    current = [];
  };
  for (let i = 0; i < String(text || "").length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      pushCell();
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      pushRow();
    } else {
      cell += char;
    }
  }
  pushRow();
  const [headers = [], ...body] = rows;
  return body.map((row) => {
    const item = {};
    headers.forEach((header, index) => {
      item[String(header || "").trim()] = row[index] == null ? "" : String(row[index]).trim();
    });
    return item;
  });
}

function readAny(row, keys) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== "") return row[key];
    const normalized = normalizeKey(key);
    const found = Object.keys(row).find((candidate) => normalizeKey(candidate) === normalized);
    if (found && row[found] !== "") return row[found];
  }
  return "";
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function stringValue(value) {
  return String(value == null ? "" : value).trim();
}

function booleanOrBlank(value) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (!text) return "";
  if (["true", "yes", "y", "1", "allowed", "indexing allowed", "url is on google"].includes(text)) return true;
  if (["false", "no", "n", "0", "blocked", "not allowed", "indexing not allowed"].includes(text)) return false;
  return "";
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname;
  } catch (_error) {
    return String(value || "");
  }
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
}

function shortUrl(value) {
  try {
    const parsed = new URL(value);
    return `${parsed.hostname}${parsed.pathname}`.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "");
  }
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildUrlInspectionTasks,
  classifyUrlInspection,
  isAcceptableExcludedUrl,
  normalizeUrlInspectionRow,
  parseUrlInspectionCsv,
  summarizeUrlInspection
};

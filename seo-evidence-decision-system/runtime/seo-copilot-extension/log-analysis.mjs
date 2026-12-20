function parseLogAnalysisCsv(text, options = {}) {
  const rows = parseCsv(text).map((row) => normalizeLogRow(row, options)).filter((row) => row && !isPlaceholderLogRow(row));
  const now = options.importedAt || new Date().toISOString();
  const summary = summarizeLogRows(rows, options);
  const tasks = buildLogTasks(rows, { ...options, summary });
  return {
    ok: true,
    id: options.id || `log_${Date.now()}`,
    importedAt: now,
    site: String(options.site || options.host || ""),
    host: normalizeHost(options.host || options.site || ""),
    sourceLabel: String(options.sourceLabel || "Server / CDN Log CSV"),
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    summary: { ...summary, tasks: tasks.length },
    tasks,
    integrity: [
      "Log analysis uses imported server/CDN log rows supplied by the user.",
      "This module does not claim Googlebot crawled a URL unless the imported user-agent or bot field says so.",
      "Private, noindex, deleted, or static-resource patterns can be counted as accepted crawl noise instead of SEO defects."
    ]
  };
}

function normalizeLogRow(row, options = {}) {
  const url = read(row, "url", "requestUrl", "request url", "path", "uri", "csUriStem");
  if (!url) return null;
  const userAgent = read(row, "userAgent", "user-agent", "ua", "csUserAgent");
  const status = numberOrBlank(read(row, "status", "statusCode", "scStatus", "httpStatus"));
  const method = read(row, "method", "requestMethod", "csMethod") || inferMethod(read(row, "request", "request line"));
  const timestamp = read(row, "timestamp", "time", "datetime", "date") || "";
  const bytes = numberOrBlank(read(row, "bytes", "responseBytes", "scBytes"));
  const responseTimeMs = numberOrBlank(read(row, "responseTimeMs", "response time", "timeTakenMs", "timeTaken", "durationMs"));
  const referrer = read(row, "referrer", "referer", "csReferer");
  const ip = read(row, "ip", "clientIp", "cIp");
  const botField = read(row, "bot", "crawler", "spider");
  const fullUrl = normalizeLogUrl(url, options);
  const uaBot = detectBot(userAgent, botField);
  const accepted = acceptedCrawlNoise(fullUrl, options);
  return {
    sourceType: "log",
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || fullUrl),
    timestamp,
    ip,
    method,
    url: fullUrl,
    path: pathFromUrl(fullUrl),
    status,
    bytes,
    responseTimeMs,
    referrer,
    userAgent,
    bot: uaBot.bot,
    botFamily: uaBot.family,
    isGooglebot: uaBot.family === "googlebot",
    isBingbot: uaBot.family === "bingbot",
    isAiBot: uaBot.family === "ai_bot",
    acceptedCrawlNoise: accepted.accepted,
    acceptedReason: accepted.reason,
    issueType: inferLogIssue({ status, fullUrl, accepted, uaBot }),
    recommendedAction: recommendLogAction({ status, fullUrl, accepted, uaBot })
  };
}

function isPlaceholderLogRow(row) {
  const rawUrl = String(row.url || "").trim().toLowerCase();
  const path = String(row.path || "").trim().toLowerCase();
  const timestamp = String(row.timestamp || "").trim().toLowerCase();
  return (rawUrl === "/path" || path === "/path")
    && (!timestamp || timestamp === "yyyy-mm-ddthh:mm:ssz")
    && !hasAny(row, ["status", "bytes", "responseTimeMs", "referrer", "ip", "userAgent", "bot"]);
}

function hasAny(row = {}, fields = []) {
  return fields.some((field) => {
    const value = row[field];
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "boolean") return value === true;
    return value !== "" && value != null && value !== "unknown" && value !== "manual";
  });
}

function summarizeLogRows(rows, options = {}) {
  const googlebotRows = rows.filter((row) => row.isGooglebot);
  const searchBotRows = rows.filter((row) => row.isGooglebot || row.isBingbot);
  const aiBotRows = rows.filter((row) => row.isAiBot);
  const googlebotErrors = googlebotRows.filter((row) => number(row.status) >= 400);
  const googlebotRedirects = googlebotRows.filter((row) => number(row.status) >= 300 && number(row.status) < 400);
  const googlebotAcceptedNoise = googlebotRows.filter((row) => row.acceptedCrawlNoise);
  return {
    rows: rows.length,
    urls: unique(rows.map((row) => row.url)).length,
    googlebotHits: googlebotRows.length,
    searchBotHits: searchBotRows.length,
    aiBotHits: aiBotRows.length,
    googlebotErrors: googlebotErrors.length,
    googlebotRedirects: googlebotRedirects.length,
    acceptedCrawlNoise: googlebotAcceptedNoise.length,
    statusCounts: countBy(rows, (row) => String(row.status || "unknown")),
    botCounts: countBy(rows, (row) => row.botFamily || "human_or_unknown"),
    topGooglebotErrorUrls: topCounts(googlebotErrors.map((row) => row.url), 10),
    topCrawledUrls: topCounts(googlebotRows.map((row) => row.url), 10),
    crawlWasteRatio: googlebotRows.length ? googlebotAcceptedNoise.length / googlebotRows.length : 0
  };
}

function buildLogTasks(rows, options = {}) {
  const now = new Date().toISOString();
  const grouped = groupByUrl(rows.filter((row) => row.isGooglebot && !row.acceptedCrawlNoise && row.issueType !== "monitor"));
  return Object.values(grouped).flatMap((urlRows, index) => {
    const sample = urlRows[0];
    const statuses = unique(urlRows.map((row) => row.status).filter((value) => value !== ""));
    const hitCount = urlRows.length;
    if (sample.issueType === "googlebot_404") {
      return [task(sample, index, now, options, {
        suffix: "404",
        priority: "P1",
        category: "crawl_error",
        title: `Fix Googlebot 4xx crawl error: ${sample.url}`,
        why: `Imported logs show Googlebot hit this URL ${hitCount} times with status ${statuses.join(", ")}.`,
        how: "Restore the page, redirect to the closest useful page, remove stale internal links/sitemap entries, or mark as accepted deletion if intentional."
      })];
    }
    if (sample.issueType === "googlebot_5xx") {
      return [task(sample, index, now, options, {
        suffix: "5xx",
        priority: "P0",
        category: "crawl_error",
        title: `Investigate Googlebot 5xx server error: ${sample.url}`,
        why: `Imported logs show Googlebot received server errors for this URL.`,
        how: "Check origin/CDN errors, deployment logs, timeout settings, and retry with live curl before requesting re-crawl manually in GSC if needed."
      })];
    }
    if (sample.issueType === "googlebot_redirect") {
      return [task(sample, index, now, options, {
        suffix: "redirect",
        priority: "P2",
        category: "crawl_efficiency",
        title: `Reduce Googlebot redirect crawl waste: ${sample.url}`,
        why: `Imported logs show Googlebot hit this redirecting URL ${hitCount} times.`,
        how: "Update internal links and sitemap entries to the final canonical URL. Avoid chains for important SEO pages."
      })];
    }
    return [];
  });
}

function task(row, index, now, options, input) {
  return {
    id: `log_task_${Date.now()}_${index}_${input.suffix}`,
    createdAt: now,
    updatedAt: now,
    source: "log_analysis",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: row.url,
    evidenceId: `log_${hashText(`${row.url}:${row.status}:${input.suffix}`)}`,
    status: "todo",
    priority: input.priority,
    priorityScore: { P0: 100, P1: 75, P2: 50, P3: 25 }[input.priority] || 50,
    category: input.category,
    title: input.title,
    why: input.why,
    how: input.how,
    evidence: [{ source: "log_csv", url: row.url, status: row.status, userAgent: row.userAgent, timestamp: row.timestamp, botFamily: row.botFamily }],
    verificationSteps: [
      "Attach the original server/CDN log row or log snapshot.",
      "Fix sitemap/internal-link/origin/CDN cause.",
      "Re-run live URL checks and a later log import.",
      "Verify that Googlebot no longer receives the same error or redirect waste."
    ],
    proof: { required: true, status: "missing", note: "Verified requires later crawl/log evidence." }
  };
}

function inferLogIssue({ status, accepted, uaBot }) {
  const code = number(status);
  if (!uaBot || uaBot.family !== "googlebot") return "monitor";
  if (accepted.accepted) return "accepted_noise";
  if (code >= 500) return "googlebot_5xx";
  if (code >= 400) return "googlebot_404";
  if (code >= 300 && code < 400) return "googlebot_redirect";
  return "monitor";
}

function recommendLogAction({ status, fullUrl, accepted, uaBot }) {
  const issue = inferLogIssue({ status, fullUrl, accepted, uaBot });
  if (issue === "accepted_noise") return `Accepted crawl noise: ${accepted.reason}`;
  if (issue === "googlebot_5xx") return "Investigate server/CDN reliability for Googlebot.";
  if (issue === "googlebot_404") return "Restore, redirect, remove stale links/sitemap entries, or mark deletion as accepted.";
  if (issue === "googlebot_redirect") return "Point internal links and sitemap directly to the final URL.";
  return "Monitor in later log imports.";
}

function acceptedCrawlNoise(url, options = {}) {
  const path = pathFromUrl(url);
  const patterns = [
    /\/_next\//,
    /\.(?:js|css|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)(?:$|\?)/i,
    /\/chats?(?:\/|$)/i,
    /\/journey(?:\/|$)/i,
    /\/api(?:\/|$)/i,
    ...(Array.isArray(options.acceptedPatterns) ? options.acceptedPatterns.map((item) => new RegExp(item, "i")) : [])
  ];
  const match = patterns.find((pattern) => pattern.test(path));
  return match ? { accepted: true, reason: String(match) } : { accepted: false, reason: "" };
}

function detectBot(userAgent, botField) {
  const text = `${botField || ""} ${userAgent || ""}`.toLowerCase();
  if (/googlebot|google-inspectiontool|adsbot-google/.test(text)) return { bot: true, family: "googlebot" };
  if (/bingbot/.test(text)) return { bot: true, family: "bingbot" };
  if (/gptbot|chatgpt-user|claudebot|perplexitybot|anthropic-ai|ccbot/.test(text)) return { bot: true, family: "ai_bot" };
  if (/bot|crawler|spider/.test(text)) return { bot: true, family: "other_bot" };
  return { bot: false, family: "" };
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

function normalizeLogUrl(value, options = {}) {
  const text = String(value || "").trim();
  if (/^https?:/i.test(text)) return text;
  const origin = options.origin || (options.host ? `https://${normalizeHost(options.host)}` : "");
  if (origin && text.startsWith("/")) return `${origin.replace(/\/$/, "")}${text}`;
  return text;
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname;
  } catch (_error) {
    return String(value || "").split("?")[0];
  }
}

function inferMethod(value) {
  const match = String(value || "").match(/^(GET|POST|HEAD|PUT|DELETE|OPTIONS|PATCH)\s+/i);
  return match ? match[1].toUpperCase() : "";
}

function numberOrBlank(value) {
  if (value == null || String(value).trim() === "") return "";
  const parsed = Number(String(value).replace(/[,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function countBy(rows, keyFn) {
  return rows.reduce((acc, row) => {
    const key = keyFn(row);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function topCounts(values, limit) {
  return Object.entries(countBy(values.map((value) => ({ value })), (row) => row.value))
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, limit);
}

function groupByUrl(rows) {
  return rows.reduce((acc, row) => {
    acc[row.url] = acc[row.url] || [];
    acc[row.url].push(row);
    return acc;
  }, {});
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildLogTasks,
  parseLogAnalysisCsv,
  summarizeLogRows
};

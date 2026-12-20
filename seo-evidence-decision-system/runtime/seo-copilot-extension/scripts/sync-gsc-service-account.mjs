#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";

const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const DEFAULT_ROW_LIMIT = 25000;
const DEFAULT_TIMEOUT_MS = 20000;
const runContext = {
  mode: "unknown",
  property: "",
  keyParsed: false,
  serviceAccount: "",
  projectId: ""
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function usage() {
  return [
    "Usage:",
    "  node scripts/sync-gsc-service-account.mjs --key /secure/key.json --property sc-domain:example.com --db /path/gsc.sqlite --start 2026-05-01 --end 2026-05-31",
    "",
    "Options:",
    "  --key       Google service account JSON key path. Required unless GOOGLE_APPLICATION_CREDENTIALS is set.",
    "  --property  Search Console siteUrl, for example sc-domain:alphane.ai or https://example.com/. Required.",
    "  --db        Output local SQLite path. Required.",
    "  --start     Search Analytics startDate YYYY-MM-DD. Defaults to 28 days ago.",
    "  --end       Search Analytics endDate YYYY-MM-DD. Defaults to 3 days ago.",
    "  --host      Optional site host stored in metadata.",
    "  --row-limit Max rows per API call. Default 25000.",
    "  --timeout-ms Google API request timeout in milliseconds. Default 20000.",
    "  --list-sites Only list Search Console properties visible to the service account.",
    "  --list-sitemaps Only list Search Console sitemap submitted/discovered status for --property.",
    "  --dry-run   Authenticate and query/list without writing SQLite.",
    "",
    "Security:",
    "  This script never prints the private key or access token and stores no OAuth refresh token."
  ].join("\n");
}

function isoDateDaysAgo(days) {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function readServiceAccount(path) {
  if (!path) throw new Error("--key is required or set GOOGLE_APPLICATION_CREDENTIALS");
  if (!existsSync(path)) throw new Error(`Service account key file does not exist: ${path}`);
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  if (parsed.type !== "service_account") throw new Error("Key file is not a Google service_account JSON.");
  if (!parsed.client_email || !parsed.private_key) throw new Error("Key file is missing client_email or private_key.");
  return parsed;
}

function b64url(value) {
  return Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");
}

function timeoutFromArgs(value) {
  const parsed = Number(value || DEFAULT_TIMEOUT_MS);
  if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
  return Math.max(3000, Math.min(120000, parsed));
}

function safeEndpoint(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch (_error) {
    return String(url || "");
  }
}

function classifyFetchError(error) {
  if (error && error.name === "AbortError") return "network_timeout";
  const code = String(error?.cause?.code || error?.code || "");
  if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) return "dns_unreachable";
  if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT"].includes(code)) return "network_unreachable";
  if (code) return `network_${code.toLowerCase()}`;
  return "network_fetch_failed";
}

function errorHints(error) {
  const category = error.category || "";
  if (category === "network_timeout") {
    return [
      "This machine could not get a timely response from the Google API endpoint.",
      "Check VPN/proxy/firewall/DNS access to oauth2.googleapis.com and searchconsole.googleapis.com.",
      "Retry with --timeout-ms 60000 after network access is restored."
    ];
  }
  if (category.startsWith("network_") || category === "dns_unreachable") {
    return [
      "Confirm this machine can reach oauth2.googleapis.com and searchconsole.googleapis.com.",
      "Check local proxy/VPN/DNS settings before changing the key or GSC permissions.",
      "Run --list-sites again after network access is restored."
    ];
  }
  if (category === "token_exchange_failed") {
    return [
      "Confirm the service account key is active and belongs to the expected Google Cloud project.",
      "Confirm the Search Console API is enabled in that Google Cloud project.",
      "If Google reports invalid_grant, create a fresh key or check local clock skew."
    ];
  }
  if (category === "gsc_permission_denied") {
    return [
      "Add the service account email to the target Search Console property.",
      "Confirm the --property value exactly matches a visible siteUrl from --list-sites.",
      "Use --list-sites to inspect visible properties before syncing Search Analytics."
    ];
  }
  if (category === "gsc_property_not_found") {
    return [
      "Confirm the property exists in Search Console and is visible to the service account.",
      "Try the exact siteUrl returned by --list-sites, for example sc-domain:example.com.",
      "Do not use URL-prefix syntax when only a domain property was granted."
    ];
  }
  return [
    "Confirm the service account email has Search Console access to the property.",
    "Confirm the Search Console API is enabled in the Google Cloud project.",
    "Confirm this machine can reach oauth2.googleapis.com and searchconsole.googleapis.com.",
    "Use --list-sites to inspect visible properties."
  ];
}

function buildDiagnosticError(message, fields = {}) {
  const error = new Error(message);
  Object.assign(error, fields);
  return error;
}

async function googleFetchJson(url, options = {}) {
  const timeoutMs = timeoutFromArgs(options.timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: options.method || "GET",
      headers: options.headers || {},
      body: options.body,
      signal: controller.signal
    });
    const raw = await res.text();
    const json = raw ? JSON.parse(raw) : {};
    if (!res.ok) {
      const apiError = json.error || {};
      const apiStatus = String(apiError.status || "");
      const apiMessage = String(apiError.message || apiError.error_description || json.error_description || json.error || "");
      let category = options.stage === "token_exchange" ? "token_exchange_failed" : "google_api_failed";
      if (res.status === 401 || res.status === 403) category = "gsc_permission_denied";
      if (res.status === 404) category = "gsc_property_not_found";
      throw buildDiagnosticError(`Google API failed HTTP ${res.status}${apiStatus ? ` ${apiStatus}` : ""}${apiMessage ? `: ${apiMessage}` : ""}`, {
        stage: options.stage || "google_api_request",
        category,
        status: res.status,
        endpoint: safeEndpoint(url),
        timeoutMs
      });
    }
    return json;
  } catch (error) {
    if (error.category) throw error;
    if (error instanceof SyntaxError) {
      throw buildDiagnosticError("Google API returned non-JSON response.", {
        stage: options.stage || "google_api_request",
        category: "invalid_google_json",
        endpoint: safeEndpoint(url),
        timeoutMs
      });
    }
    const category = classifyFetchError(error);
    throw buildDiagnosticError(`${options.stage || "google_api_request"} failed: ${error.message || String(error)}`, {
      stage: options.stage || "google_api_request",
      category,
      endpoint: safeEndpoint(url),
      timeoutMs
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getAccessToken(serviceAccount, timeoutMs) {
  const tokenUri = serviceAccount.token_uri || DEFAULT_TOKEN_URI;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: "RS256", typ: "JWT" })}.${b64url({
    iss: serviceAccount.client_email,
    scope: SEARCH_CONSOLE_SCOPE,
    aud: tokenUri,
    iat: now,
    exp: now + 3600
  })}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), serviceAccount.private_key).toString("base64url");
  const json = await googleFetchJson(tokenUri, {
    stage: "token_exchange",
    timeoutMs,
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });
  if (!json.access_token) {
    throw buildDiagnosticError("Google token exchange succeeded but no access_token was returned.", {
      stage: "token_exchange",
      category: "token_exchange_failed",
      endpoint: safeEndpoint(tokenUri),
      timeoutMs
    });
  }
  return json.access_token;
}

async function googleJson(url, accessToken, options = {}) {
  return googleFetchJson(url, {
    stage: options.stage || "search_console_request",
    timeoutMs: options.timeoutMs,
    method: options.method || "GET",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
}

async function listSites(accessToken, timeoutMs) {
  const json = await googleJson("https://searchconsole.googleapis.com/webmasters/v3/sites", accessToken, { stage: "list_sites", timeoutMs });
  return Array.isArray(json.siteEntry) ? json.siteEntry : [];
}

async function listSitemaps(accessToken, property, timeoutMs) {
  const encodedProperty = encodeURIComponent(property);
  const json = await googleJson(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedProperty}/sitemaps`, accessToken, { stage: "list_sitemaps", timeoutMs });
  return Array.isArray(json.sitemap) ? json.sitemap.map(normalizeGscSitemapRow) : [];
}

function normalizeGscSitemapRow(row = {}) {
  const contents = Array.isArray(row.contents) ? row.contents.map((item) => ({
    type: String(item.type || ""),
    submitted: Number(item.submitted || 0) || 0,
    indexed: item.indexed == null ? null : Number(item.indexed || 0) || 0
  })) : [];
  return {
    path: String(row.path || ""),
    lastSubmitted: String(row.lastSubmitted || ""),
    isPending: Boolean(row.isPending),
    isSitemapsIndex: Boolean(row.isSitemapsIndex),
    type: String(row.type || ""),
    lastDownloaded: String(row.lastDownloaded || ""),
    warnings: Number(row.warnings || 0) || 0,
    errors: Number(row.errors || 0) || 0,
    contents
  };
}

async function fetchSearchAnalytics(accessToken, property, startDate, endDate, rowLimit, timeoutMs) {
  const allRows = [];
  let startRow = 0;
  while (true) {
    const body = {
      startDate,
      endDate,
      dimensions: ["query", "page", "country", "device", "date"],
      rowLimit,
      startRow
    };
    const encodedProperty = encodeURIComponent(property);
    const json = await googleJson(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedProperty}/searchAnalytics/query`, accessToken, {
      stage: "search_analytics_query",
      timeoutMs,
      method: "POST",
      body
    });
    const rows = Array.isArray(json.rows) ? json.rows : [];
    allRows.push(...rows.map(normalizeSearchAnalyticsRow));
    if (rows.length < rowLimit) break;
    startRow += rowLimit;
  }
  return allRows;
}

function normalizeSearchAnalyticsRow(row) {
  const keys = Array.isArray(row.keys) ? row.keys : [];
  return {
    query: String(keys[0] || ""),
    page: String(keys[1] || ""),
    country: String(keys[2] || ""),
    device: String(keys[3] || ""),
    date: String(keys[4] || ""),
    clicks: Number(row.clicks || 0),
    impressions: Number(row.impressions || 0),
    ctr: Number(row.ctr || 0),
    position: Number(row.position || 0)
  };
}

function writeSqlite({ dbPath, rows, capturedAt, property, host, startDate, endDate, serviceAccountEmail }) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const payload = JSON.stringify({ rows, capturedAt, property, host, startDate, endDate, serviceAccountEmail });
  const script = String.raw`
import json, sqlite3, sys
db_path = sys.argv[1]
payload = json.loads(sys.stdin.read())
conn = sqlite3.connect(db_path)
cur = conn.cursor()
cur.execute("""create table if not exists keyword_observations (
  id integer primary key autoincrement,
  captured_at text not null,
  source_type text not null,
  keyword text,
  page text,
  clicks real,
  impressions real,
  ctr real,
  position real,
  country text,
  device text,
  observed_date text
)""")
cur.execute("""create table if not exists data_source_runs (
  id integer primary key autoincrement,
  captured_at text not null,
  source_type text not null,
  site text,
  data_tier text,
  notes text
)""")
captured_at = payload["capturedAt"]
cur.execute("delete from keyword_observations where captured_at = ? and source_type = 'gsc_service_account'", (captured_at,))
for row in payload["rows"]:
    cur.execute("""insert into keyword_observations
      (captured_at, source_type, keyword, page, clicks, impressions, ctr, position, country, device, observed_date)
      values (?, 'gsc_service_account', ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
      (captured_at, row.get("query", ""), row.get("page", ""), row.get("clicks", 0), row.get("impressions", 0), row.get("ctr", 0), row.get("position", 0), row.get("country", ""), row.get("device", ""), row.get("date", "")))
notes = "dimensions=query,page,country,device,date; searchDateRange=%s..%s; auth=service_account; rows=%s; serviceAccount=%s" % (payload["startDate"], payload["endDate"], len(payload["rows"]), payload.get("serviceAccountEmail", ""))
cur.execute("insert into data_source_runs(captured_at, source_type, site, data_tier, notes) values (?, 'gsc_service_account', ?, 'verified_gsc_search_analytics', ?)", (captured_at, payload["property"], notes))
conn.commit()
conn.close()
`;
  execFileSync("python3", ["-c", script, dbPath], {
    input: payload,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024
  });
}

function summarizeRows(rows) {
  const clicks = rows.reduce((sum, row) => sum + Number(row.clicks || 0), 0);
  const impressions = rows.reduce((sum, row) => sum + Number(row.impressions || 0), 0);
  return {
    rowCount: rows.length,
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : 0,
    topQueries: Object.values(rows.reduce((acc, row) => {
      const key = row.query || "(blank)";
      const item = acc[key] || { query: key, clicks: 0, impressions: 0 };
      item.clicks += Number(row.clicks || 0);
      item.impressions += Number(row.impressions || 0);
      acc[key] = item;
      return acc;
    }, {})).sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 10)
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    console.log(usage());
    return;
  }
  const keyPath = args.key || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const serviceAccount = readServiceAccount(keyPath);
  runContext.keyParsed = true;
  runContext.serviceAccount = serviceAccount.client_email || "";
  runContext.projectId = serviceAccount.project_id || "";
  const property = String(args.property || "").trim();
  runContext.property = property;
  const dbPath = args.db ? resolve(String(args.db)) : "";
  const startDate = String(args.start || isoDateDaysAgo(31));
  const endDate = String(args.end || isoDateDaysAgo(3));
  const rowLimit = Math.max(1, Math.min(25000, Number(args["row-limit"] || DEFAULT_ROW_LIMIT) || DEFAULT_ROW_LIMIT));
  const timeoutMs = timeoutFromArgs(args["timeout-ms"]);
  const dryRun = args["dry-run"] === true;
  const listOnly = args["list-sites"] === true;
  const listSitemapsOnly = args["list-sitemaps"] === true;
  runContext.mode = listOnly ? "list_sites" : listSitemapsOnly ? "list_sitemaps" : dryRun ? "dry_run_search_analytics" : "sqlite_search_analytics_sync";
  if (!property && !listOnly) throw new Error("--property is required unless --list-sites is used");
  if (!dbPath && !dryRun && !listOnly && !listSitemapsOnly) throw new Error("--db is required unless --dry-run, --list-sites, or --list-sitemaps is used");

  const accessToken = await getAccessToken(serviceAccount, timeoutMs);
  if (listOnly) {
    const sites = await listSites(accessToken, timeoutMs);
    console.log(JSON.stringify({
      ok: true,
      mode: "list_sites",
      serviceAccount: serviceAccount.client_email,
      siteEntries: sites.map((site) => ({ siteUrl: site.siteUrl, permissionLevel: site.permissionLevel })),
      count: sites.length
    }, null, 2));
    return;
  }
  if (listSitemapsOnly) {
    const sitemaps = await listSitemaps(accessToken, property, timeoutMs);
    console.log(JSON.stringify({
      ok: true,
      mode: "list_sitemaps",
      serviceAccount: serviceAccount.client_email,
      projectId: serviceAccount.project_id || "",
      property,
      sitemaps,
      count: sitemaps.length,
      summary: {
        sitemapCount: sitemaps.length,
        totalSubmitted: sitemaps.reduce((sum, row) => sum + row.contents.reduce((inner, item) => inner + Number(item.submitted || 0), 0), 0),
        totalIndexed: sitemaps.reduce((sum, row) => sum + row.contents.reduce((inner, item) => inner + Number(item.indexed || 0), 0), 0),
        totalWarnings: sitemaps.reduce((sum, row) => sum + Number(row.warnings || 0), 0),
        totalErrors: sitemaps.reduce((sum, row) => sum + Number(row.errors || 0), 0),
        pending: sitemaps.filter((row) => row.isPending).length
      },
      boundary: {
        readonlyScope: SEARCH_CONSOLE_SCOPE,
        noRefreshTokenStored: true,
        noPrivateKeyStoredInDb: true,
        noSearchAnalyticsWritten: true,
        noRequestIndexing: true,
        noTrafficFabricated: true
      }
    }, null, 2));
    return;
  }

  const rows = await fetchSearchAnalytics(accessToken, property, startDate, endDate, rowLimit, timeoutMs);
  const capturedAt = new Date().toISOString();
  if (!dryRun) {
    writeSqlite({
      dbPath,
      rows,
      capturedAt,
      property,
      host: String(args.host || ""),
      startDate,
      endDate,
      serviceAccountEmail: serviceAccount.client_email
    });
  }
  console.log(JSON.stringify({
    ok: true,
    mode: dryRun ? "dry_run_search_analytics" : "sqlite_search_analytics_sync",
    serviceAccount: serviceAccount.client_email,
    property,
    db: dryRun ? "" : dbPath,
    capturedAt,
    searchDateRange: { start: startDate, end: endDate },
    dimensions: ["query", "page", "country", "device", "date"],
    summary: summarizeRows(rows),
    boundary: {
      readonlyScope: SEARCH_CONSOLE_SCOPE,
      noRefreshTokenStored: true,
      noPrivateKeyStoredInDb: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    }
  }, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    error: error.message || String(error),
    diagnostic: {
      stage: error.stage || "unknown",
      category: error.category || "unknown",
      endpoint: error.endpoint || "",
      status: error.status || null,
      timeoutMs: error.timeoutMs || null,
      context: {
        mode: runContext.mode,
        property: runContext.property,
        keyParsed: runContext.keyParsed,
        serviceAccount: runContext.serviceAccount,
        projectId: runContext.projectId
      }
    },
    hints: errorHints(error),
    boundary: {
      noPrivateKeyPrinted: true,
      noAccessTokenPrinted: true,
      noRefreshTokenStored: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    }
  }, null, 2));
  process.exitCode = 1;
});

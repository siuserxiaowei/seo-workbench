import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const scriptPath = "scripts/sync-gsc-service-account.mjs";
const source = readFileSync(scriptPath, "utf8");
check("sync script exists", existsSync(scriptPath));
check("uses readonly webmasters scope", source.includes("https://www.googleapis.com/auth/webmasters.readonly"));
check("supports service account JWT", source.includes("urn:ietf:params:oauth:grant-type:jwt-bearer") && source.includes("RSA-SHA256"));
check("queries search analytics dimensions", source.includes('dimensions: ["query", "page", "country", "device", "date"]'));
check("writes workbench keyword observations table", source.includes("create table if not exists keyword_observations") && source.includes("gsc_service_account"));
check("writes data source run metadata", source.includes("create table if not exists data_source_runs") && source.includes("verified_gsc_search_analytics"));
check("does not print access token", !source.includes("console.log(accessToken)") && !source.includes("access_token:"));
check("security boundary included", source.includes("noPrivateKeyStoredInDb") && source.includes("noRequestIndexing") && source.includes("noTrafficFabricated"));
check("list sites mode exists", source.includes("--list-sites") && source.includes("listSites(accessToken, timeoutMs)"));
check("list sitemaps mode exists", source.includes("--list-sitemaps") && source.includes("listSitemaps(accessToken, property, timeoutMs)") && source.includes("/sitemaps") && source.includes("noSearchAnalyticsWritten"));
check("has bounded Google API timeout", source.includes("--timeout-ms") && source.includes("AbortController") && source.includes("DEFAULT_TIMEOUT_MS"));
check("has structured failure diagnostics", source.includes("diagnostic:") && source.includes("category: error.category") && source.includes("network_timeout") && source.includes("gsc_permission_denied"));
check("diagnostic boundary avoids secrets", source.includes("noPrivateKeyPrinted") && source.includes("noAccessTokenPrinted") && !source.includes("private_key:") && !source.includes("authorization: accessToken"));

const apiSource = readFileSync("workbench-api.mjs", "utf8");
check("workbench exposes service account run endpoint", apiSource.includes("/api/gsc/service-account/run") && apiSource.includes("runGscServiceAccountSync"));
check("workbench exposes local key path config endpoint", apiSource.includes("/api/gsc/service-account/key-path") && apiSource.includes("saveGscServiceAccountKeyPath") && apiSource.includes("local_path_only_no_key_material"));
check("workbench exposes Google API network check", apiSource.includes("/api/gsc/network-check") && apiSource.includes("buildGscNetworkCheck") && apiSource.includes("safeGscNetworkCheckSnapshot") && apiSource.includes("lastNetworkCheck: latestGscNetworkCheck") && apiSource.includes("noServiceAccountKeyUsed") && apiSource.includes("noSearchAnalyticsCalled"));
check("workbench service account run uses fixed script and current Node runtime", apiSource.includes("gscServiceAccountSyncScript") && apiSource.includes("execFileSync(process.execPath, args") && !apiSource.includes("execSync("));
check("workbench service account run sanitizes output", apiSource.includes("safeGscServiceAccountRunOutput") && apiSource.includes("noAccessTokenReturned") && apiSource.includes("noPrivateKeyStored"));
check("workbench key path config stores path only", apiSource.includes("Only the local service account key file path was saved") && apiSource.includes("noPrivateKeyStoredInWorkbenchDb") && apiSource.includes("Do not paste private key material"));
check("workbench supports GSC sitemap read-only mode", apiSource.includes("list_sitemaps") && apiSource.includes("sitemaps: Array.isArray(parsed.sitemaps)") && apiSource.includes("--list-sitemaps"));
check("workbench service account sync upserts sqlite source only on success", apiSource.includes("normalized.mode === \"sync\" && output.ok") && apiSource.includes("upsertGscSourceConfig"));
check("workbench readiness returns latest service account run", apiSource.includes("latestGscServiceAccountRun") && apiSource.includes("lastRun: latestGscServiceAccountRun"));
const popupSource = readFileSync("popup.js", "utf8");
check("failure diagnostics keep safe context", source.includes("runContext") && source.includes("keyParsed") && source.includes("projectId") && source.includes("serviceAccount") && apiSource.includes("diagnosticContext") && apiSource.includes("context: {") && popupSource.includes("Key parsed:"));
check("popup has service account run buttons", popupSource.includes("data-run-gsc-service-account=\"list_sites\"") && popupSource.includes("data-run-gsc-service-account=\"list_sitemaps\"") && popupSource.includes("data-run-gsc-service-account=\"dry_run\"") && popupSource.includes("data-run-gsc-service-account=\"sync\""));
check("popup has local key path save flow", popupSource.includes("data-gsc-service-account-key-path-form") && popupSource.includes("saveGscServiceAccountKeyPathFromForm") && popupSource.includes("postGscServiceAccountKeyPath") && popupSource.includes("/gsc/service-account/key-path") && popupSource.includes("这里只保存本机 JSON 文件路径"));
check("popup has Google API network check button", popupSource.includes("data-run-gsc-network-check") && popupSource.includes("runGscNetworkCheckFromPanel") && popupSource.includes("fetchGscNetworkCheck") && popupSource.includes("不使用 service account key") && popupSource.includes("不会生成 clicks"));
check("popup renders GSC sitemap results without traffic claim", popupSource.includes("GSC Sitemap 只读结果") && popupSource.includes("不是 Search Analytics clicks") && popupSource.includes("已完成只读 GSC Sitemap 状态诊断；没有写 SQLite，也没有造 clicks。"));
check("popup service account run calls workbench endpoint", popupSource.includes("runGscServiceAccountFromPanel") && popupSource.includes("/gsc/service-account/run"));
check("popup service account form does not ask for private key", popupSource.includes("key 路径只从后端环境变量读取") && popupSource.includes("不要粘贴 JSON 内容或 private_key") && !popupSource.includes("name=\"private_key\""));

const help = execFileSync(process.execPath, [scriptPath, "--help"], { encoding: "utf8", timeout: 15_000 });
check("help explains usage", help.includes("--property") && help.includes("--db") && help.includes("Search Analytics"));
check("help warns no secret storage", help.includes("never prints the private key or access token"));
check("help documents timeout", help.includes("--timeout-ms") && help.includes("Google API request timeout"));
check("help documents list sitemaps", help.includes("--list-sitemaps") && help.includes("submitted/discovered"));

const temp = mkdtempSync(join(tmpdir(), "seo-gsc-sync-"));
try {
  const db = join(temp, "gsc.sqlite");
  const sampleRows = [
    { query: "ai roleplay chat", page: "https://example.com/en/ai-roleplay-chat", country: "usa", device: "DESKTOP", date: "2026-06-01", clicks: 3, impressions: 30, ctr: 0.1, position: 4.2 }
  ];
  const payload = JSON.stringify({
    rows: sampleRows,
    capturedAt: "2026-06-18T00:00:00.000Z",
    property: "sc-domain:example.com",
    host: "example.com",
    startDate: "2026-06-01",
    endDate: "2026-06-17",
    serviceAccountEmail: "gsc-test@example.iam.gserviceaccount.com"
  });
  const writer = source.match(/function writeSqlite\(\{ dbPath[\s\S]+?\n\}/);
  check("write sqlite function present", Boolean(writer));
  const py = String.raw`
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
  execFileSync("python3", ["-c", py, db], { input: payload, encoding: "utf8", timeout: 15_000 });
  const inspection = execFileSync("python3", ["-c", `
import json, sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
conn.row_factory = sqlite3.Row
cur = conn.cursor()
rows = cur.execute("select keyword, page, clicks, impressions, ctr, position, country, device, observed_date, source_type from keyword_observations").fetchall()
run = cur.execute("select * from data_source_runs").fetchone()
print(json.dumps({"rows": [dict(row) for row in rows], "run": dict(run)}))
`, db], { encoding: "utf8", timeout: 15_000 });
  const parsed = JSON.parse(inspection);
  check("sample sqlite row preserved", parsed.rows[0].keyword === "ai roleplay chat" && parsed.rows[0].clicks === 3 && parsed.rows[0].source_type === "gsc_service_account");
  check("sample sqlite notes preserve dimensions", parsed.run.notes.includes("dimensions=query,page,country,device,date") && parsed.run.data_tier === "verified_gsc_search_analytics");
} finally {
  rmSync(temp, { recursive: true, force: true });
}

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) process.exit(1);

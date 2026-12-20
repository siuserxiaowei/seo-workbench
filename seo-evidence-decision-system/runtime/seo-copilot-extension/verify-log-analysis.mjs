import { parseLogAnalysisCsv, summarizeLogRows } from "./log-analysis.mjs";
import { importLogAnalysisSnapshot } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const csv = `timestamp,method,url,status,userAgent,responseTimeMs,bytes,referrer
2026-06-18T08:00:00Z,GET,/en/slow-burn-ai-roleplay,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",120,35200,
2026-06-18T08:01:00Z,GET,/en/deleted-page,404,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",80,1024,
2026-06-18T08:02:00Z,GET,/en/server-error,503,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",900,100,
2026-06-18T08:03:00Z,GET,/old-url,301,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",45,500,
2026-06-18T08:04:00Z,GET,/_next/static/app.js,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",30,120000,
2026-06-18T08:05:00Z,GET,/chats,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",70,3000,
2026-06-18T08:06:00Z,GET,/en/ai-roleplay-app,200,"Mozilla/5.0",80,3000,`;

const snapshot = parseLogAnalysisCsv(csv, { site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai" });
const summary = summarizeLogRows(snapshot.rows);

check("snapshot ok", snapshot.ok === true);
check("parses rows", snapshot.rowCount === 7 && snapshot.rows.length === 7);
check("normalizes relative URLs", snapshot.rows[0].url === "https://alphane.ai/en/slow-burn-ai-roleplay");
check("detects googlebot only from user agent", snapshot.rows[0].isGooglebot === true && snapshot.rows[6].isGooglebot === false);
check("accepts static and private crawl noise", snapshot.rows[4].acceptedCrawlNoise === true && snapshot.rows[5].acceptedCrawlNoise === true);
check("summarizes googlebot hits", summary.googlebotHits === 6 && summary.acceptedCrawlNoise === 2);
check("summarizes googlebot errors and redirects", summary.googlebotErrors === 2 && summary.googlebotRedirects === 1);
check("creates 5xx P0 task", snapshot.tasks.some((task) => task.priority === "P0" && task.category === "crawl_error" && task.url.includes("server-error")));
check("creates 4xx task", snapshot.tasks.some((task) => task.category === "crawl_error" && task.url.includes("deleted-page")));
check("creates redirect waste task", snapshot.tasks.some((task) => task.category === "crawl_efficiency" && task.url.includes("old-url")));
check("does not create accepted noise tasks", !snapshot.tasks.some((task) => task.url.includes("_next") || task.url.includes("/chats")));
check("tasks require proof", snapshot.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("integrity says imported logs only", snapshot.integrity.join(" ").includes("imported server/CDN log rows"));

const db = { logAnalysisSnapshots: [], tasks: [], sites: [{ host: "alphane.ai", acceptedNoindexPatterns: ["/journey"] }] };
const imported = importLogAnalysisSnapshot(db, { csv, site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai", sourceLabel: "verify log csv" });
check("workbench import stores snapshot", imported.id && db.logAnalysisSnapshots.length === 1);
check("workbench import stores tasks", db.tasks.length === imported.taskCount && db.tasks.every((task) => task.source === "log_analysis"));

let rejectedEmpty = false;
try {
  importLogAnalysisSnapshot({ logAnalysisSnapshots: [], tasks: [], sites: [] }, { csv: "url,status,userAgent\n", site: "alphane.ai" });
} catch (error) {
  rejectedEmpty = error.message.includes("no URL rows");
}
check("empty log CSV rejected", rejectedEmpty);

const placeholderLog = parseLogAnalysisCsv("timestamp,method,url,status,userAgent,responseTimeMs,bytes,referrer\nYYYY-MM-DDTHH:mm:ssZ,GET,/path,,,,,", { host: "alphane.ai", origin: "https://alphane.ai" });
check("placeholder log template ignored", placeholderLog.rowCount === 0 && placeholderLog.tasks.length === 0);
let rejectedPlaceholder = false;
try {
  importLogAnalysisSnapshot({ logAnalysisSnapshots: [], tasks: [], sites: [] }, { csv: "timestamp,method,url,status,userAgent,responseTimeMs,bytes,referrer\nYYYY-MM-DDTHH:mm:ssZ,GET,/path,,,,,", site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai" });
} catch (error) {
  rejectedPlaceholder = error.message.includes("no URL rows");
}
check("placeholder log import rejected", rejectedPlaceholder);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

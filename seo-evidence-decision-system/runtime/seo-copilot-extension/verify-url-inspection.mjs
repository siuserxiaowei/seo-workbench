import { buildUrlInspectionTasks, classifyUrlInspection, isAcceptableExcludedUrl, normalizeUrlInspectionRow, parseUrlInspectionCsv } from "./url-inspection.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const csv = `URL,Coverage State,Verdict,Indexing Allowed,Crawl Allowed,Page Fetch,User Canonical,Google Canonical,Last Crawl,Sitemap,Notes
https://example.com/en/important,Discovered - currently not indexed,URL is not on Google,true,true,Successful,https://example.com/en/important,https://example.com/en/important,2026-06-01,https://example.com/sitemap.xml,Important landing page
https://example.com/en/noindex,Excluded by noindex tag,URL is not on Google,false,true,Successful,https://example.com/en/noindex,https://example.com/en/noindex,2026-06-01,https://example.com/sitemap.xml,Should rank
https://example.com/chats,Excluded by noindex tag,URL is not on Google,false,true,Successful,https://example.com/chats,https://example.com/chats,2026-06-01,,Intentional private chat list
https://example.com/en/story/story-24,Not found (404),URL is not on Google,false,true,Failed,https://example.com/en/story/story-24,,2026-06-01,,Deleted mock data
https://example.com/en/duplicate,Duplicate, Google chose different canonical,URL is not on Google,true,true,Successful,https://example.com/en/duplicate,https://example.com/en/main,2026-06-01,https://example.com/sitemap.xml,Needs canonical review`;

const snapshot = parseUrlInspectionCsv(csv, { site: "example.com", host: "example.com" });
const important = snapshot.rows.find((row) => row.url.endsWith("/en/important"));
const noindex = snapshot.rows.find((row) => row.url.endsWith("/en/noindex"));
const chats = snapshot.rows.find((row) => row.url.endsWith("/chats"));
const mock = snapshot.rows.find((row) => row.url.includes("/story/story-24"));
const duplicate = snapshot.rows.find((row) => row.url.endsWith("/en/duplicate"));

check("snapshot ok", snapshot.ok);
check("imports rows", snapshot.rowCount === 5);
check("discovered not indexed is P1", important.severity === "P1" && important.category === "indexing_quality");
check("noindex important is P0", noindex.severity === "P0" && noindex.category === "noindex");
check("chats accepted", chats.severity === "accepted" && chats.category === "acceptable_exclusion");
check("mock deleted accepted", mock.severity === "accepted");
check("duplicate canonical detected", duplicate.category === "canonical" && duplicate.severity === "P1");
check("accepted path helper", isAcceptableExcludedUrl("https://example.com/journey"));
check("classification direct", classifyUrlInspection({ url: "https://example.com/a", coverageState: "Crawled - currently not indexed" }).category === "indexing_quality");
const normalized = normalizeUrlInspectionRow({ URL: "https://example.com/a", "Coverage State": "URL is on Google", "Indexing Allowed": "true" }, { host: "example.com" });
check("normalizes row", normalized.url === "https://example.com/a" && normalized.indexingAllowed === true);
const tasks = buildUrlInspectionTasks(snapshot.rows, { host: "example.com" });
check("tasks generated only actionable", tasks.length === 3);
check("tasks require proof", tasks.every((task) => task.proof.required && task.proof.status === "missing"));
check("accepted exclusions not tasked", !tasks.some((task) => task.url.includes("/chats") || task.url.includes("/story/story-24")));
check("summary accepted", snapshot.summary.acceptedExclusions === 2);
const placeholderInspection = parseUrlInspectionCsv("URL,Coverage State,Verdict,Indexing Allowed,Crawl Allowed,Page Fetch,User Canonical,Google Canonical,Last Crawl,Referring Page,Sitemap,Notes\nhttps://example.com/page,,,,,,,,,,,", { host: "example.com" });
check("placeholder URL inspection template ignored", placeholderInspection.rowCount === 0 && placeholderInspection.taskCount === 0);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

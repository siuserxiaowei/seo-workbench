import { buildSitemapDiagnosticsSnapshot, fetchSitemapDiagnosticSources, parseSitemapXml, summarizeSitemapDiagnostics } from "./sitemap-diagnostics.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const sitemapIndex = `<?xml version="1.0"?>
<sitemapindex>
  <sitemap><loc>https://example.com/sitemap-pages.xml</loc><lastmod>2026-06-18</lastmod></sitemap>
  <sitemap><loc>https://example.com/sitemap-blog.xml</loc><lastmod>2026-06-17</lastmod></sitemap>
</sitemapindex>`;

const sitemapPages = `<?xml version="1.0"?>
<urlset>
  <url><loc>https://example.com/</loc><lastmod>2026-06-18</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>
  <url><loc>https://example.com/deleted</loc><lastmod>2026-06-01</lastmod></url>
  <url><loc>https://example.com/noindex-in-sitemap</loc><lastmod>2026-06-02</lastmod></url>
  <url><loc>https://example.com/canonical-other</loc><lastmod>2026-06-03</lastmod></url>
  <url><loc>https://example.com/uncrawled</loc><lastmod>2026-06-04</lastmod></url>
</urlset>`;

const parsedIndex = parseSitemapXml(sitemapIndex, { sourceUrl: "https://example.com/sitemap.xml", fetchedAt: "2026-06-18T00:00:00Z" });
check("parse sitemap index", parsedIndex.type === "sitemap_index" && parsedIndex.childSitemaps.length === 2);
const parsedPages = parseSitemapXml(sitemapPages, { sourceUrl: "https://example.com/sitemap-pages.xml" });
check("parse urlset entries", parsedPages.type === "urlset" && parsedPages.urls.length === 5 && parsedPages.entries[0].lastmod === "2026-06-18");

const fixtureXml = new Map([
  ["https://example.com/sitemap.xml", sitemapIndex],
  ["https://example.com/sitemap-pages.xml", sitemapPages],
  ["https://example.com/sitemap-blog.xml", `<?xml version="1.0"?><urlset><url><loc>https://example.com/blog/post</loc><lastmod>2026-06-10</lastmod></url></urlset>`]
]);

async function fakeFetch(url) {
  const xml = fixtureXml.get(String(url));
  return {
    ok: Boolean(xml),
    status: xml ? 200 : 404,
    url: String(url),
    async text() {
      return xml || "not found";
    }
  };
}

const fetched = await fetchSitemapDiagnosticSources({ host: "example.com", sitemapUrls: ["https://example.com/sitemap.xml"], maxChildren: 5 }, { fetch: fakeFetch });
check("fetch sitemap index and children", fetched.sources.length === 3 && fetched.errors.length === 0);

const db = {
  sites: [{ id: "site_example", host: "example.com", sitemapUrls: ["https://example.com/sitemap.xml"] }],
  siteAudits: [{
    id: "site_audit_sitemap",
    host: "example.com",
    pages: [
      { url: "https://example.com/", statusCode: 200, canonical: "https://example.com/", robots: "", indexable: true },
      { url: "https://example.com/deleted", statusCode: 404, canonical: "", robots: "", indexable: false },
      { url: "https://example.com/noindex-in-sitemap", statusCode: 200, canonical: "https://example.com/noindex-in-sitemap", robots: "noindex", indexable: false },
      { url: "https://example.com/canonical-other", statusCode: 200, canonical: "https://example.com/other", robots: "", indexable: false }
    ]
  }],
  urlInventories: [{
    id: "url_inventory_sitemap",
    host: "example.com",
    rows: [
      { url: "https://example.com/noindex-in-sitemap", inventoryState: "sitemap_non_indexable", acceptedExclusion: false, statusCode: 200, indexable: false, robots: "noindex", canonical: "https://example.com/noindex-in-sitemap" }
    ]
  }]
};

const snapshot = buildSitemapDiagnosticsSnapshot({ host: "example.com", site: "example.com", fetched, createdAt: "2026-06-18T01:00:00Z" }, db);
check("sitemap diagnostics builds snapshot", snapshot.rowCount === 6 && snapshot.sourceCount === 3);
check("sitemap diagnostics identifies 4xx", snapshot.summary.sitemap4xx === 1 && snapshot.rows.some(row => row.issueType === "sitemap_4xx" && row.priority === "P2"));
check("sitemap diagnostics identifies noindex", snapshot.summary.sitemapNoindex === 1 && snapshot.rows.some(row => row.issueType === "sitemap_noindex" && row.priority === "P2"));
check("sitemap diagnostics identifies canonical conflicts", snapshot.summary.canonicalConflicts === 1 && snapshot.rows.some(row => row.issueType === "sitemap_canonical_conflict" && row.priority === "P2" && row.indexable === null));
check("sitemap diagnostics identifies uncrawled", snapshot.summary.uncrawled === 2 && snapshot.rows.some((row) => row.issueType === "sitemap_uncrawled"));
check("sitemap diagnostics tasks require proof", snapshot.taskCount === 3 && snapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing"));
check("sitemap diagnostics integrity avoids GSC claim", snapshot.integrity.join(" ").includes("does not call the Google Search Console Sitemaps API") && snapshot.integrity.join(" ").includes("public XML availability is not the same as GSC sitemap status"));

const summary = summarizeSitemapDiagnostics(snapshot.rows, snapshot.sources, snapshot.tasks);
check("summary counts match", summary.urls === snapshot.rowCount && summary.tasks === snapshot.taskCount && summary.urlsets === 2);


check("sitemap recommendations require review before any changes", snapshot.tasks.every(t => t.automationPermission === "propose" && t.applyApprovalRequired && t.publishApprovalRequired));
for (const [patch, expected] of [
  [{ statusCode: 503 }, "sitemap_5xx"], [{ statusCode: 301 }, "sitemap_redirect"], [{ statusCode: 304 }, "sitemap_unknown"],
  [{ indexable: false }, "sitemap_indexability_review"], [{ crawlAllowed: false }, "sitemap_crawl_restriction"],
  [{ xRobotsTag: "noindex" }, "sitemap_noindex"], [{ xRobotsTag: "otherbot: noindex" }, "sitemap_indexability_review"],
  [{ statusCode: null, indexable: null }, "sitemap_unknown"]
]) {
  const copy = structuredClone(db);
  const page = copy.siteAudits[0].pages[2];
  Object.assign(page, { robots: "", indexable: true }, patch);
  const current = buildSitemapDiagnosticsSnapshot({ host: "example.com", fetched }, copy);
  const row = current.rows.find(r => r.url === page.url);
  check("current response takes precedence over stale inventory " + JSON.stringify(patch), row.issueType === expected && !["P0", "P1"].includes(row.priority));
}

for (const [limits, count] of [[{ maxChildren: 0 }, 0], [{ maxChildren: 1 }, 5], [{ maxUrls: 2 }, 2]]) {
  const limited = await fetchSitemapDiagnosticSources({ host: "example.com", sitemapUrls: ["https://example.com/sitemap.xml"], ...limits }, { fetch: fakeFetch });
  const report = buildSitemapDiagnosticsSnapshot({ host: "example.com", fetched: limited }, db);
  check("truncation preserves observed URLs only " + JSON.stringify(limits), limited.truncated && report.sourceStatus.fetch === "partial" && report.summary.urls === null && report.summary.observedUrls === count);
}
const failed = await fetchSitemapDiagnosticSources({ host: "example.com", sitemapUrls: ["https://example.com/invalid.xml"] }, { fetch: fakeFetch });
const failedReport = buildSitemapDiagnosticsSnapshot({ fetched: failed });
check("failed sitemap fetch cannot report a measured zero", failedReport.sourceStatus.fetch === "unavailable" && failedReport.summary.urls === null && failedReport.fetchErrors[0].status === 404);
const partialReport = buildSitemapDiagnosticsSnapshot({ fetched: { ...fetched, errors: failed.errors } });
check("failed child cannot support a complete total", partialReport.sourceStatus.fetch === "partial" && partialReport.summary.urls === null && partialReport.summary.observedUrls === 6);
check("malformed sitemap does not imply an empty set", buildSitemapDiagnosticsSnapshot({ sources: [{ xml: "<html></html>" }] }).summary.urls === null);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

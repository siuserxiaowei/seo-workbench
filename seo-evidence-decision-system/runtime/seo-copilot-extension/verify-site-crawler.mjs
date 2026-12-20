import { crawlPage, crawlSite, extractHreflangs, extractLinkDetails, extractLinks, extractMeta, extractTitle, fetchSitemapEvidence, fetchSitemapUrls, visibleWordCount } from "./site-crawler.mjs";
import { gzipSync } from "node:zlib";
import { hashRenderSnapshot } from "./render-truth.mjs";
import { createHash } from "node:crypto";

const pages = new Map([
  ["https://example.com/sitemap.xml", {
    status: 200,
    body: "<?xml version=\"1.0\"?><urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/no-title</loc></url><url><loc>https://example.com/en/page</loc></url><url><loc>https://example.com/es/page</loc></url><url><loc>https://example.com/old-a</loc></url><url><loc>https://example.com/missing</loc></url></urlset>"
  }],
  ["https://example.com", {
    status: 200,
    body: "<html><head><title>Example Home Page</title><meta name=\"description\" content=\"Home description\"><link rel=\"canonical\" href=\"https://example.com/\"><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"WebPage\"}</script></head><body><h1>Home</h1><img src=\"http://example.com/insecure.jpg\"><a href=\"/no-title\">No title</a><a href=\"/old-a\">Redirect chain</a><a href=\"/missing\">Missing</a><a href=\"/en/page\">English</a><a href=\"https://external.example/page\">External</a><p>One two three four five six seven eight nine ten.</p></body></html>",
    finalUrl: "https://example.com/"
  }],
  ["https://example.com/no-title", {
    status: 200,
    body: "<html><head><meta name=\"robots\" content=\"index, follow\"><link rel=\"canonical\" href=\"https://example.com/no-title\"><link rel=\"canonical\" href=\"https://example.com/no-title\"><script type=\"application/ld+json\">{bad json</script></head><body><h1>A</h1><h1>B</h1><img src=\"/a.png\"><p>Thin page.</p></body></html>"
  }],
  ["https://example.com/en/page", {
    status: 200,
    body: "<html><head><title>English Page Title</title><meta name=\"description\" content=\"English page description\"><link rel=\"canonical\" href=\"https://example.com/en/page\"><link rel=\"alternate\" hreflang=\"es\" href=\"https://example.com/es/page\"></head><body><h1>English</h1><p>English page content with enough words for a simple fixture.</p></body></html>"
  }],
  ["https://example.com/es/page", {
    status: 200,
    body: "<html><head><title>Spanish Page Title</title><meta name=\"description\" content=\"Spanish page description\"><link rel=\"canonical\" href=\"https://example.com/es/page\"></head><body><h1>Spanish</h1><p>Spanish page content with no reciprocal hreflang return tag.</p></body></html>"
  }],
  ["https://example.com/old-a", {
    status: 301,
    headers: { location: "https://example.com/old-b" },
    body: ""
  }],
  ["https://example.com/old-b", {
    status: 302,
    headers: { location: "https://example.com/final" },
    body: ""
  }],
  ["https://example.com/final", {
    status: 200,
    body: "<html><head><title>Final Redirect Target</title><meta name=\"description\" content=\"Final page description\"><link rel=\"canonical\" href=\"https://example.com/final\"></head><body><h1>Final</h1><p>Final redirect target content.</p></body></html>"
  }],
  ["https://example.com/missing", {
    status: 404,
    body: "<html><head><title>Missing</title></head><body><h1>Missing</h1></body></html>"
  }]
]);

async function fakeFetch(url, options = {}) {
  const normalized = String(url).replace(/\/$/, "");
  const hit = pages.get(normalized) || pages.get(String(url));
  if (!hit) throw new Error(`missing fixture for ${url}`);
  if (options.redirect === "follow" && hit.status >= 300 && hit.status < 400 && hit.headers && hit.headers.location) {
    return fakeFetch(hit.headers.location, options);
  }
  return {
    ok: hit.status >= 200 && hit.status < 300,
    status: hit.status,
    url: hit.finalUrl || String(url),
    headers: {
      get(name) {
        const headerName = String(name).toLowerCase();
        if (hit.headers && hit.headers[headerName]) return hit.headers[headerName];
        if (headerName === "content-type") return String(url).includes("sitemap") ? "application/xml" : "text/html; charset=utf-8";
        return "";
      }
    },
    async text() {
      return hit.body;
    }
  };
}

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function fixtureHash(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

const html = pages.get("https://example.com").body;
check("extract title", extractTitle(html) === "Example Home Page");
check("extract meta description", extractMeta(html, "description") === "Home description");
check("visible word count", visibleWordCount(html) >= 10);
check("extract links absolute", extractLinks(html, "https://example.com/").includes("https://example.com/no-title"));
check("extract anchor text from paired tag", extractLinkDetails(html, "https://example.com/").some((link) => link.targetUrl === "https://example.com/no-title" && link.anchor === "No title"));
check("extract hreflangs", extractHreflangs(pages.get("https://example.com/en/page").body, "https://example.com/en/page")[0].href === "https://example.com/es/page");

const sitemapUrls = await fetchSitemapUrls("https://example.com/sitemap.xml", fakeFetch, 10);
check("fetch sitemap urls", sitemapUrls.length === 6 && sitemapUrls.includes("https://example.com/no-title") && sitemapUrls.includes("https://example.com/missing"));
const sitemapEvidence = await fetchSitemapEvidence("https://example.com/sitemap.xml", fakeFetch, 10);
check("sitemap evidence records successful complete URL set", sitemapEvidence.status === "available" && sitemapEvidence.httpStatus === 200 && sitemapEvidence.rootRequested === 1 && sitemapEvidence.rootParsed === 1 && sitemapEvidence.rawDiscoveredUrls === 6 && sitemapEvidence.returnedUrls === 6 && sitemapEvidence.truncated === false && sitemapEvidence.errors.length === 0);

async function missingOkSitemapFetch(url) {
  return { status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset></urlset>"; } };
}
const missingOkEvidence = await fetchSitemapEvidence("https://example.com/no-ok.xml", missingOkSitemapFetch, 10);
check("numeric 2xx can establish sitemap HTTP success when ok flag is absent", missingOkEvidence.status === "available" && missingOkEvidence.httpStatus === 200 && missingOkEvidence.parsedUrlCount === 0);

async function missingStatusSitemapFetch(url) {
  return { ok: true, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset></urlset>"; } };
}
const missingStatusSitemapEvidence = await fetchSitemapEvidence("https://example.com/no-status.xml", missingStatusSitemapFetch, 10);
check("missing sitemap HTTP status fails closed", missingStatusSitemapEvidence.status === "unavailable" && missingStatusSitemapEvidence.httpStatus === null && missingStatusSitemapEvidence.parsedUrlCount === null && missingStatusSitemapEvidence.errors.some((item) => item.includes("unknown")));

async function contradictoryStatusSitemapFetch(url) {
  return { ok: true, status: 500, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset></urlset>"; } };
}
const contradictoryStatusEvidence = await fetchSitemapEvidence("https://example.com/contradictory.xml", contradictoryStatusSitemapFetch, 10);
check("numeric failure status overrides contradictory ok flag", contradictoryStatusEvidence.status === "unavailable" && contradictoryStatusEvidence.httpStatus === 500 && contradictoryStatusEvidence.parsedUrlCount === null);

async function relativeLocSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>/relative-page</loc></url></urlset>"; } };
}
const relativeLocEvidence = await fetchSitemapEvidence("https://example.com/sitemap-relative.xml", relativeLocSitemapFetch, 10);
check("relative sitemap URL is resolved against sitemap origin", relativeLocEvidence.status === "available" && relativeLocEvidence.urls[0] === "https://example.com/relative-page");

async function unsafeLocSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>file:///etc/passwd</loc></url></urlset>"; } };
}
const unsafeLocEvidence = await fetchSitemapEvidence("https://example.com/unsafe.xml", unsafeLocSitemapFetch, 10);
check("non-HTTP sitemap loc is rejected as partial evidence", unsafeLocEvidence.status === "partial" && unsafeLocEvidence.urls.length === 0 && unsafeLocEvidence.errors.some((item) => item.includes("invalid")));

async function emptySitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return ""; } }, async text() { return '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>'; } };
}
const emptySitemapEvidence = await fetchSitemapEvidence("https://example.com/empty-sitemap.xml", emptySitemapFetch, 10);
check("valid empty sitemap is available rather than unavailable", emptySitemapEvidence.status === "available" && emptySitemapEvidence.rootParsed === 1 && emptySitemapEvidence.rawDiscoveredUrls === 0 && emptySitemapEvidence.returnedUrls === 0 && emptySitemapEvidence.errors.length === 0);

async function selfClosingSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" />'; } };
}
const selfClosingSitemapEvidence = await fetchSitemapEvidence("https://example.com/self-closing.xml", selfClosingSitemapFetch, 10);
check("self-closing empty sitemap is valid", selfClosingSitemapEvidence.status === "available" && selfClosingSitemapEvidence.kind === "urlset" && selfClosingSitemapEvidence.parsedUrlCount === 0);

async function mislabeledXmlSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "text/html"; } }, async text() { return '<?xml version="1.0"?><urlset></urlset>'; } };
}
const mislabeledXmlEvidence = await fetchSitemapEvidence("https://example.com/mislabeled.xml", mislabeledXmlSitemapFetch, 10);
check("valid sitemap body survives misleading content type", mislabeledXmlEvidence.status === "available" && mislabeledXmlEvidence.kind === "urlset" && mislabeledXmlEvidence.parsedUrlCount === 0);

async function htmlSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html; charset=utf-8" : ""; } }, async text() { return "<!doctype html><html><body>Not a sitemap</body></html>"; } };
}
const htmlSitemapEvidence = await fetchSitemapEvidence("https://example.com/html-sitemap.xml", htmlSitemapFetch, 10);
check("HTTP 200 HTML is malformed sitemap evidence", htmlSitemapEvidence.status === "unavailable" && htmlSitemapEvidence.kind === "malformed" && htmlSitemapEvidence.malformed === true && htmlSitemapEvidence.httpStatus === 200 && htmlSitemapEvidence.rootParsed === 0 && htmlSitemapEvidence.rawDiscoveredUrls === null && htmlSitemapEvidence.parsedUrlCount === null && htmlSitemapEvidence.truncated === null);

async function locContainingHtmlTextFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>https://example.com/html/page</loc></url></urlset>"; } };
}
const locContainingHtmlEvidence = await fetchSitemapEvidence("https://example.com/html-word.xml", locContainingHtmlTextFetch, 10);
check("HTML-looking text inside loc does not misclassify valid sitemap", locContainingHtmlEvidence.status === "available" && locContainingHtmlEvidence.urls[0] === "https://example.com/html/page");

async function wrongRootSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return '<?xml version="1.0"?><feed><loc>https://example.com/false-positive</loc></feed>'; } };
}
const wrongRootSitemapEvidence = await fetchSitemapEvidence("https://example.com/feed.xml", wrongRootSitemapFetch, 10);
check("XML without sitemap root is unavailable rather than valid empty", wrongRootSitemapEvidence.status === "unavailable" && wrongRootSitemapEvidence.kind === "malformed" && wrongRootSitemapEvidence.urls.length === 0 && wrongRootSitemapEvidence.rootParsed === 0 && wrongRootSitemapEvidence.errors.some((item) => item.includes("not a sitemapindex or urlset")));

async function unclosedSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return '<urlset><url><loc>https://example.com/incomplete</loc></url>'; } };
}
const unclosedSitemapEvidence = await fetchSitemapEvidence("https://example.com/unclosed.xml", unclosedSitemapFetch, 10);
check("unclosed sitemap root is malformed", unclosedSitemapEvidence.status === "unavailable" && unclosedSitemapEvidence.kind === "malformed" && unclosedSitemapEvidence.rawDiscoveredUrls === null);

async function failedSitemapFetch(url) {
  return { ok: false, status: 500, url: String(url), headers: { get() { return ""; } }, async text() { return ""; } };
}
const failedSitemapEvidence = await fetchSitemapEvidence("https://example.com/broken-sitemap.xml", failedSitemapFetch, 10);
check("sitemap HTTP failure remains unavailable with provenance", failedSitemapEvidence.status === "unavailable" && failedSitemapEvidence.httpStatus === 500 && failedSitemapEvidence.rootRequested === 1 && failedSitemapEvidence.rootParsed === 0 && failedSitemapEvidence.rawDiscoveredUrls === null && failedSitemapEvidence.returnedUrls === 0 && failedSitemapEvidence.urls.length === 0 && failedSitemapEvidence.errors.some((item) => item.includes("500")));
check("compatibility parsed count remains unknown for unavailable sitemap", failedSitemapEvidence.parsedUrlCount === null && failedSitemapEvidence.truncated === null);

const sitemapIndexFixtures = new Map([
  ["https://sitemap.example/index.xml", { status: 200, body: "<sitemapindex><sitemap><loc>https://sitemap.example/ok.xml</loc></sitemap><sitemap><loc>https://sitemap.example/fail.xml</loc></sitemap></sitemapindex>" }],
  ["https://sitemap.example/ok.xml", { status: 200, body: "<urlset><url><loc>https://sitemap.example/page</loc></url></urlset>" }],
  ["https://sitemap.example/fail.xml", { status: 500, body: "" }],
  ["https://sitemap.example/empty-index.xml", { status: 200, body: "<sitemapindex></sitemapindex>" }],
  ["https://sitemap.example/empty-child-index.xml", { status: 200, body: "<sitemapindex><sitemap><loc>https://sitemap.example/empty-child.xml</loc></sitemap></sitemapindex>" }],
  ["https://sitemap.example/empty-child.xml", { status: 200, body: "<urlset></urlset>" }],
  ["https://sitemap.example/cycle-a.xml", { status: 200, body: "<sitemapindex><sitemap><loc>https://sitemap.example/cycle-b.xml</loc></sitemap></sitemapindex>" }],
  ["https://sitemap.example/cycle-b.xml", { status: 200, body: "<sitemapindex><sitemap><loc>https://sitemap.example/cycle-a.xml</loc></sitemap></sitemapindex>" }]
]);
async function sitemapIndexFetch(url) {
  const hit = sitemapIndexFixtures.get(String(url));
  if (!hit) throw new Error(`missing sitemap-index fixture for ${url}`);
  return { ok: hit.status >= 200 && hit.status < 300, status: hit.status, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return hit.body; } };
}
const partialIndexEvidence = await fetchSitemapEvidence("https://sitemap.example/index.xml", sitemapIndexFetch, 10);
check("failed child makes a parsed root index partial", partialIndexEvidence.status === "partial" && partialIndexEvidence.rootParsed === 1 && partialIndexEvidence.childRequested === 2 && partialIndexEvidence.childParsed === 1 && partialIndexEvidence.failedChildCount === 1 && partialIndexEvidence.rawDiscoveredUrls === null && partialIndexEvidence.returnedUrls === null && partialIndexEvidence.parsedUrlCount === null && partialIndexEvidence.urls.includes("https://sitemap.example/page"));
const emptyIndexEvidence = await fetchSitemapEvidence("https://sitemap.example/empty-index.xml", sitemapIndexFetch, 10);
check("valid root sitemap index with zero children is available", emptyIndexEvidence.status === "available" && emptyIndexEvidence.expectedChildCount === 0 && emptyIndexEvidence.childRequested === 0 && emptyIndexEvidence.childParsed === 0 && emptyIndexEvidence.rawDiscoveredUrls === 0);
const emptyChildIndexEvidence = await fetchSitemapEvidence("https://sitemap.example/empty-child-index.xml", sitemapIndexFetch, 10);
check("valid empty child urlset is parsed rather than failed", emptyChildIndexEvidence.status === "available" && emptyChildIndexEvidence.childRequested === 1 && emptyChildIndexEvidence.childParsed === 1 && emptyChildIndexEvidence.failedChildCount === 0 && emptyChildIndexEvidence.rawDiscoveredUrls === 0);
const cycleEvidence = await fetchSitemapEvidence("https://sitemap.example/cycle-a.xml", sitemapIndexFetch, 10);
check("sitemap cycle is partial with failed-child provenance", cycleEvidence.status === "partial" && cycleEvidence.failedChildCount === 1 && cycleEvidence.errors.some((item) => item.includes("cycle detected")) && cycleEvidence.rawDiscoveredUrls === null);

const budgetLocs = Array.from({ length: 51 }, (_, index) => `<sitemap><loc>https://budget.example/child-${index}.xml</loc></sitemap>`).join("");
async function budgetSitemapFetch(url) {
  const target = String(url);
  if (target.endsWith("index.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return `<sitemapindex>${budgetLocs}</sitemapindex>`; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return "<urlset></urlset>"; } };
}
const budgetEvidence = await fetchSitemapEvidence("https://budget.example/index.xml", budgetSitemapFetch, 100);
check("child sitemap budget is disclosed as truncation", budgetEvidence.status === "partial" && budgetEvidence.expectedChildCount === 51 && budgetEvidence.childRequested === 50 && budgetEvidence.childParsed === 50 && budgetEvidence.truncated === true);

async function limitedSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>https://limit.example/a</loc></url><url><loc>https://limit.example/b</loc></url></urlset>"; } };
}
const limitedEvidence = await fetchSitemapEvidence("https://limit.example/sitemap.xml", limitedSitemapFetch, 1);
check("URL limit preserves raw and returned counts", limitedEvidence.status === "partial" && limitedEvidence.rawDiscoveredUrls === 2 && limitedEvidence.returnedUrls === 1 && limitedEvidence.truncated === true);

const gzBody = gzipSync(Buffer.from("<urlset><url><loc>https://gzip.example/page</loc></url></urlset>", "utf8"));
async function gzipSitemapFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "application/gzip" : ""; } }, async arrayBuffer() { return gzBody; }, async text() { throw new Error("gzip fixture must use binary body"); } };
}
const gzipEvidence = await fetchSitemapEvidence("https://gzip.example/sitemap.xml.gz", gzipSitemapFetch, 10);
check("gzip sitemap is decompressed and parsed", gzipEvidence.status === "available" && gzipEvidence.urls[0] === "https://gzip.example/page" && gzipEvidence.rawDiscoveredUrls === 1);

const page = await crawlPage("https://example.com/no-title", fakeFetch);
check("crawl page status", page.statusCode === 200);
check("crawl page detects missing title", page.title === "");
check("crawl page canonical", page.canonical === "https://example.com/no-title");
check("crawl page counts multiple h1", page.h1Count === 2);
check("crawl page counts multiple canonical", page.canonicalCount === 2);
check("crawl page counts image missing alt", page.missingAlt === 1);
check("crawl page counts invalid schema", page.invalidSchemaCount === 1);
const redirectPage = await crawlPage("https://example.com/old-a", fakeFetch);
check("crawl page traces redirect chain", redirectPage.redirectCount === 2 && redirectPage.url === "https://example.com/final");

const result = await crawlSite({
  startUrl: "https://example.com/",
  sitemapUrl: "https://example.com/sitemap.xml",
  host: "example.com",
  maxPages: 10
}, { fetch: fakeFetch });

check("crawl site ok", result.ok === true);
check("crawl site pages", result.snapshot.pageCount >= 6);
check("crawl site creates issues", result.snapshot.issueCount >= 2);
check("crawl site detects mixed content", result.snapshot.issues.some((issue) => issue.category === "https"));
check("crawl site detects broken internal links", result.snapshot.issues.some((issue) => issue.title.includes("Broken internal link")));
check("crawl site detects redirect chain", result.snapshot.issues.some((issue) => issue.title.includes("redirect chain")));
check("crawl site detects hreflang return tag", result.snapshot.issues.some((issue) => issue.title === "Hreflang missing return tag"));
check("crawl site creates tasks", result.snapshot.taskCount >= 1);
check("crawl same host only", result.snapshot.pages.every((row) => row.url.includes("example.com")));
check("crawl tasks require proof", result.snapshot.tasks.every((task) => task.proof.status === "missing"));
check("full crawl coverage is persisted in audit snapshot", result.crawl.evidenceStatus === "available" && result.snapshot.crawlCoverage.evidenceStatus === "available" && result.snapshot.crawlCoverage.discoveredUrls === result.snapshot.crawlCoverage.crawledPages);
check("crawl exposes sitemap evidence separately from page evidence", result.crawl.sitemapEvidence.status === "available" && result.crawl.sitemapEvidence.parsedUrlCount === 6);
check("audit snapshot persists structured sitemap evidence", result.snapshot.sitemapEvidence.status === "available" && result.snapshot.sitemapEvidence.httpStatus === 200 && result.snapshot.sitemapEvidence.parsedUrlCount === 6 && result.snapshot.sitemapEvidence.urls.length === 6);
check("complete crawl marks graph evidence available", result.snapshot.crawlCoverage.graphEvidenceStatus === "available" && result.snapshot.pages.every((row) => row.graphEvidenceStatus === "available"));

const cyclicPages = new Map([
  ["https://cycle.example/a", { status: 200, body: '<html><head><title>Page A Title</title></head><body><h1>A</h1><a href="/b">Go B</a></body></html>' }],
  ["https://cycle.example/b", { status: 200, body: '<html><head><title>Page B Title</title></head><body><h1>B</h1><a href="/a">Return A</a></body></html>' }]
]);
async function cyclicFetch(url) {
  const hit = cyclicPages.get(String(url).replace(/\/$/, ""));
  if (!hit) throw new Error(`missing cycle fixture for ${url}`);
  return { ok: true, status: hit.status, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return hit.body; } };
}
const cyclic = await crawlSite({ startUrl: "https://cycle.example/a", host: "cycle.example", maxPages: 2 }, { fetch: cyclicFetch });
const cycleA = cyclic.snapshot.pages.find((row) => row.url === "https://cycle.example/a");
const cycleB = cyclic.snapshot.pages.find((row) => row.url === "https://cycle.example/b");
check("cycle inlinks count edges to already seen pages", cycleA.inlinks === 1 && cycleB.inlinks === 1 && cycleA.inlinkSources.includes("https://cycle.example/b") && cycleB.inlinkSources.includes("https://cycle.example/a"));
check("complete two-page corpus stays available", cyclic.crawl.evidenceStatus === "available" && cyclic.snapshot.crawlCoverage.availablePages === 2 && cyclic.snapshot.crawlCoverage.unavailablePages === 0);

const capped = await crawlSite({ startUrl: "https://cycle.example/a", host: "cycle.example", maxPages: 1 }, { fetch: cyclicFetch });
check("maxPages truncation is partial rather than complete", capped.crawl.evidenceStatus === "partial" && capped.crawl.crawledPages === 1 && capped.crawl.discoveredUrls === 2);
check("partial coverage is persisted in audit snapshot", capped.snapshot.crawlCoverage.evidenceStatus === "partial" && capped.snapshot.crawlCoverage.requestedMaxPages === 1 && capped.snapshot.crawlCoverage.discoveredUrls === 2);
check("partial graph cannot invent orphan issue or penalty", capped.snapshot.crawlCoverage.graphEvidenceStatus === "partial" && capped.snapshot.pages[0].graphEvidenceStatus === "partial" && !capped.snapshot.issues.some((issue) => issue.title === "Orphan page candidate") && capped.snapshot.pageAssessments[0].dimensions.find((row) => row.id === "architecture").status === "needs_data");

async function emptySitemapSiteFetch(url) {
  const target = String(url).replace(/\/$/, "");
  if (target.endsWith("empty.xml")) return { ok: true, status: 200, url: String(url), headers: { get() { return "application/xml"; } }, async text() { return "<urlset></urlset>"; } };
  return { ok: true, status: 200, url: String(url), headers: { get() { return "text/html"; } }, async text() { return "<html><head><title>Outside Empty Sitemap</title></head><body><h1>Outside Empty Sitemap</h1></body></html>"; } };
}
const completeEmptyMembership = await crawlSite({ startUrl: "https://membership.example/page", sitemapUrl: "https://membership.example/empty.xml", host: "membership.example", maxPages: 2 }, { fetch: emptySitemapSiteFetch });
check("complete valid empty sitemap supports false membership", completeEmptyMembership.snapshot.pages[0].inSitemap === false && completeEmptyMembership.snapshot.sitemapEvidence.status === "available" && completeEmptyMembership.snapshot.sitemapEvidence.parsedUrlCount === 0);

async function emptyIndexSiteFetch(url) {
  const target = String(url);
  if (target.endsWith("index.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return "<sitemapindex></sitemapindex>"; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return "<html><head><title>Outside Empty Index</title></head><body><h1>Outside Empty Index</h1></body></html>"; } };
}
const completeEmptyIndexMembership = await crawlSite({ startUrl: "https://membership.example/page", sitemapUrl: "https://membership.example/index.xml", host: "membership.example", maxPages: 2 }, { fetch: emptyIndexSiteFetch });
check("complete valid empty sitemap index supports false membership", completeEmptyIndexMembership.snapshot.sitemapEvidence.status === "available" && completeEmptyIndexMembership.snapshot.sitemapEvidence.kind === "sitemap_index" && completeEmptyIndexMembership.snapshot.sitemapEvidence.parsedUrlCount === 0 && completeEmptyIndexMembership.snapshot.pages[0].inSitemap === false);

async function failedSitemapSiteFetch(url) {
  const target = String(url);
  if (target.includes("broken.xml")) return { ok: false, status: 500, url: target, headers: { get() { return "application/xml"; } }, async text() { return ""; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return "<html><head><title>Unknown Sitemap Membership</title></head><body><h1>Unknown Membership</h1></body></html>"; } };
}
const failedMembership = await crawlSite({ startUrl: "https://membership.example/page", sitemapUrl: "https://membership.example/broken.xml", host: "membership.example", maxPages: 2 }, { fetch: failedSitemapSiteFetch });
check("failed sitemap keeps undiscovered membership unknown", failedMembership.snapshot.pages[0].inSitemap === null && failedMembership.snapshot.sitemapEvidence.status === "unavailable");

async function partialSitemapSiteFetch(url) {
  const target = String(url);
  if (target.includes("partial.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>https://membership.example/in-sitemap</loc></url><url><loc>https://membership.example/other</loc></url></urlset>"; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return "<html><head><title>Membership Page</title></head><body><h1>Membership Page</h1></body></html>"; } };
}
const partialMembership = await crawlSite({ startUrl: "https://membership.example/not-returned", sitemapUrl: "https://membership.example/partial.xml", host: "membership.example", maxPages: 1 }, { fetch: partialSitemapSiteFetch });
check("truncated sitemap keeps unseen membership unknown", partialMembership.snapshot.sitemapEvidence.status === "partial" && partialMembership.snapshot.pages[0].inSitemap === null);

async function failedChildSitemapSiteFetch(url) {
  const target = String(url);
  if (target.endsWith("index.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return "<sitemapindex><sitemap><loc>https://membership.example/good.xml</loc></sitemap><sitemap><loc>https://membership.example/bad.xml</loc></sitemap></sitemapindex>"; } };
  if (target.endsWith("good.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return "<urlset><url><loc>https://membership.example/observed</loc></url></urlset>"; } };
  if (target.endsWith("bad.xml")) return { ok: false, status: 500, url: target, headers: { get() { return "application/xml"; } }, async text() { return ""; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return "<html><head><title>Child Sitemap Fixture</title></head><body><h1>Child Sitemap Fixture</h1></body></html>"; } };
}
const failedChildMembership = await crawlSite({ startUrl: "https://membership.example/unseen", sitemapUrl: "https://membership.example/index.xml", host: "membership.example", maxPages: 10 }, { fetch: failedChildSitemapSiteFetch });
const observedChildPage = failedChildMembership.snapshot.pages.find((row) => row.requestedUrl === "https://membership.example/observed");
const unseenChildPage = failedChildMembership.snapshot.pages.find((row) => row.requestedUrl === "https://membership.example/unseen");
check("failed child sitemap preserves observed true and unseen unknown", failedChildMembership.snapshot.sitemapEvidence.status === "partial" && failedChildMembership.snapshot.sitemapEvidence.rawDiscoveredUrls === null && failedChildMembership.snapshot.sitemapEvidence.parsedUrlCount === null && observedChildPage.inSitemap === true && unseenChildPage.inSitemap === null);

async function failedFetch() { throw new Error("transport unavailable"); }
const failed = await crawlSite({ startUrl: "https://down.example/", host: "down.example", maxPages: 1 }, { fetch: failedFetch });
const failedPage = failed.snapshot.pages[0];
check("all fetch failures stay unavailable unknown", failed.ok === false && failed.crawl.evidenceStatus === "unavailable" && failedPage.fetchState === "unavailable" && failedPage.statusCode === null && failedPage.h1Count === null && failedPage.wordCount === null);
check("direct crawl failure preserves unobserved raw collections and fields as null", failedPage.title === null && failedPage.links === null && failedPage.linkDetails === null && failedPage.schemaTypes === null && failedPage.hreflangs === null);
check("transport failure coverage persists as unavailable", failed.snapshot.crawlCoverage.evidenceStatus === "unavailable" && failed.snapshot.crawlCoverage.availablePages === 0 && failed.snapshot.crawlCoverage.unavailablePages === 1);
check("fetch failure creates no metadata zero tasks", failed.snapshot.issues.every((issue) => issue.category === "crawl_evidence" && issue.priority === "P2") && failed.snapshot.tasks.length === 0);

async function missingStatusFetch(url) {
  return { ok: true, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Unknown HTTP</title></head><body><h1>Unknown</h1></body></html>"; } };
}
const missingStatusPage = await crawlPage("https://unknown.example/", missingStatusFetch);
check("HTML-looking body with missing HTTP status stays unparsed partial evidence", missingStatusPage.fetchState === "partial" && missingStatusPage.statusCode === null && missingStatusPage.httpStatusObserved === false && missingStatusPage.rawHtmlObserved === false && missingStatusPage.title === null && missingStatusPage.links === null);

async function statusOnlyPageFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { throw new Error("body unavailable"); } };
}
const statusOnlyCrawl = await crawlSite({ startUrl: "https://partial-body.example/", host: "partial-body.example", maxPages: 1 }, { fetch: statusOnlyPageFetch });
check("page body failure preserves observed HTTP as partial evidence", statusOnlyCrawl.snapshot.pages[0].fetchState === "partial" && statusOnlyCrawl.snapshot.pages[0].httpObserved === true && statusOnlyCrawl.snapshot.pages[0].bodyObserved === false && statusOnlyCrawl.snapshot.pages[0].statusCode === 200);
check("body-unavailable direct crawl never reports empty page fields as observed zero", statusOnlyCrawl.snapshot.pages[0].title === null && statusOnlyCrawl.snapshot.pages[0].links === null && statusOnlyCrawl.snapshot.pages[0].schemaTypes === null && statusOnlyCrawl.snapshot.pages[0].outlinks === null);
check("body-unavailable direct crawl cannot receive a zero or passing assessment", statusOnlyCrawl.snapshot.pageAssessments[0].score === null && statusOnlyCrawl.snapshot.pageAssessments[0].grade === "needs_data");
check("page body failure does not yield available graph coverage", statusOnlyCrawl.crawl.evidenceStatus === "partial" && statusOnlyCrawl.snapshot.crawlCoverage.graphEvidenceStatus === "partial");

const failedLocalePages = new Map([
  ["https://locale.example/en", { status: 200, body: '<html><head><title>English</title><link rel="alternate" hreflang="zh" href="https://locale.example/zh"></head><body><h1>English</h1></body></html>' }]
]);
async function failedLocaleFetch(url) {
  const hit = failedLocalePages.get(String(url).replace(/\/$/, ""));
  if (!hit) throw new Error("locale target unavailable");
  return { ok: true, status: hit.status, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return hit.body; } };
}
const failedLocale = await crawlSite({ startUrl: "https://locale.example/en", urls: ["https://locale.example/zh"], host: "locale.example", maxPages: 2 }, { fetch: failedLocaleFetch });
check("unavailable hreflang target cannot invent missing return tag", !failedLocale.snapshot.issues.some((issue) => issue.title === "Hreflang missing return tag"));

let blockedRedirectTargetHits = 0;
async function redirectEscapeFetch(url) {
  if (url === "https://public.example/start") {
    return { status: 302, url, headers: { get(name) { return String(name).toLowerCase() === "location" ? "http://127.0.0.1/private" : ""; } }, async text() { return ""; } };
  }
  blockedRedirectTargetHits += 1;
  throw new Error("blocked redirect target must not be fetched");
}
const redirectEscape = await crawlSite({ startUrl: "https://public.example/start", host: "public.example", maxPages: 1 }, {
  fetch: redirectEscapeFetch,
  testMode: true,
  networkPolicy: { enabled: true },
  networkResolver: async () => [{ address: "93.184.216.34", family: 4 }]
});
check("redirect target is revalidated before the next HTTP request", blockedRedirectTargetHits === 0
  && redirectEscape.snapshot.pages[0].fetchState === "unavailable"
  && redirectEscape.snapshot.pages[0].redirectChain.some((hop) => hop.networkPolicy?.state === "blocked"
    && hop.networkPolicy?.reasonCode === "loopback_address"
    && hop.url === "http://127.0.0.1/private"));

let blockedChildSitemapHits = 0;
async function childSitemapEscapeFetch(url) {
  if (url === "https://public.example/index.xml") {
    return { ok: true, status: 200, url, headers: { get() { return "application/xml"; } }, async text() { return "<sitemapindex><sitemap><loc>http://127.0.0.1/private.xml</loc></sitemap></sitemapindex>"; } };
  }
  blockedChildSitemapHits += 1;
  throw new Error("blocked child sitemap must not be fetched");
}
const childSitemapEscape = await fetchSitemapEvidence("https://public.example/index.xml", childSitemapEscapeFetch, 10, {
  networkPolicy: { enabled: true, resolver: async () => [{ address: "93.184.216.34", family: 4 }] }
});
check("child sitemap applies the same target policy before fetch", blockedChildSitemapHits === 0
  && childSitemapEscape.status === "partial"
  && childSitemapEscape.failedChildCount === 1
  && childSitemapEscape.errors.some((item) => item.includes("loopback_address")));

const identityBodies = new Map([
  ["https://identity.example/root", '<html><head><title>Identity root</title></head><body><h1>Root</h1><a href="/item">Item</a><a href="/item/">Item slash</a><a href="/search?q=one">One</a><a href="/search?q=two#first">Two first</a><a href="/search?q=two#second">Two second</a></body></html>'],
  ["https://identity.example/item", '<html><head><title>Item</title></head><body><h1>Item</h1></body></html>'],
  ["https://identity.example/item/", '<html><head><title>Item slash</title></head><body><h1>Item slash</h1></body></html>'],
  ["https://identity.example/search?q=one", '<html><head><title>Query one</title></head><body><h1>One</h1></body></html>'],
  ["https://identity.example/search?q=two", '<html><head><title>Query two</title></head><body><h1>Two</h1></body></html>']
]);
async function identityFetch(url) {
  const target = String(url);
  if (!identityBodies.has(target)) throw new Error(`missing identity fixture for ${target}`);
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return identityBodies.get(target); } };
}
const identity = await crawlSite({ startUrl: "https://identity.example/root", host: "identity.example", maxPages: 5 }, { fetch: identityFetch });
const identityRoot = identity.snapshot.pages.find((row) => row.url === "https://identity.example/root");
const queryTwo = identity.snapshot.pages.find((row) => row.url === "https://identity.example/search?q=two");
check("graph identity preserves query and trailing-slash documents while fragments share one identity",
  identity.snapshot.pages.length === 5
    && identity.snapshot.pages.some((row) => row.url === "https://identity.example/item")
    && identity.snapshot.pages.some((row) => row.url === "https://identity.example/item/")
    && identity.snapshot.pages.some((row) => row.url === "https://identity.example/search?q=one")
    && Boolean(queryTwo));
check("duplicate anchors from one source count one inlink while raw link details remain available",
  queryTwo.inlinks === 1
    && queryTwo.observedInlinks === 1
    && identityRoot.rawLinkDetails.filter((row) => row.targetUrl === "https://identity.example/search?q=two").length === 2);
check("raw and rendered link channels are explicit even when rendering was not requested",
  Array.isArray(identityRoot.rawLinks)
    && identityRoot.rawLinksEvidenceState === "observed"
    && identityRoot.renderedLinks === null
    && identityRoot.renderedLinksEvidenceState === "unknown");

const chainBodies = new Map([
  ["https://depth.example/root", '<html><head><title>Root</title></head><body><h1>Root</h1><a href="/a">A</a></body></html>'],
  ["https://depth.example/a", '<html><head><title>A</title></head><body><h1>A</h1><a href="/b">B</a></body></html>'],
  ["https://depth.example/b", '<html><head><title>B</title></head><body><h1>B</h1><a href="/c">C</a></body></html>'],
  ["https://depth.example/c", '<html><head><title>C</title></head><body><h1>C</h1></body></html>']
]);
async function chainFetch(url) {
  const target = String(url);
  if (!chainBodies.has(target)) throw new Error(`missing depth fixture for ${target}`);
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return chainBodies.get(target); } };
}
const depthCrawl = await crawlSite({ startUrl: "https://depth.example/root", host: "depth.example", maxPages: 4 }, { fetch: chainFetch });
check("crawl depth is the shortest observed path rather than crawl order",
  [0, 1, 2, 3].every((depth, index) => depthCrawl.snapshot.pages.find((row) => row.url === ["https://depth.example/root", "https://depth.example/a", "https://depth.example/b", "https://depth.example/c"][index])?.depth === depth));
check("partial graph exposes observed subset but keeps total inlinks and depth unknown",
  capped.snapshot.pages[0].observedInlinks === 0
    && capped.snapshot.pages[0].inlinks === null
    && capped.snapshot.pages[0].observedDepth === 0
    && capped.snapshot.pages[0].depth === null);
check("body-unavailable page keeps raw links unknown rather than an observed empty list",
  statusOnlyCrawl.snapshot.pages[0].rawLinks === null
    && statusOnlyCrawl.snapshot.pages[0].rawLinksEvidenceState === "unknown");

async function sitemapOnlyFetch(url) {
  const target = String(url);
  if (target.endsWith("sitemap.xml")) return { ok: true, status: 200, url: target, headers: { get() { return "application/xml"; } }, async text() { return '<urlset><url><loc>https://sitemap-depth.example/page</loc></url></urlset>'; } };
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return '<html><head><title>Sitemap only</title></head><body><h1>Sitemap only</h1></body></html>'; } };
}
const sitemapOnly = await crawlSite({ sitemapUrl: "https://sitemap-depth.example/sitemap.xml", host: "sitemap-depth.example", maxPages: 2 }, { fetch: sitemapOnlyFetch });
check("sitemap discovery alone does not invent a clickable crawl-depth root",
  sitemapOnly.crawl.graphEvidenceStatus === "available"
    && sitemapOnly.snapshot.pages[0].observedDepth === null
    && sitemapOnly.snapshot.pages[0].depth === null);

function renderedLinkReceipt(url, links, captureState = "available") {
  const snapshot = {
      title: "Rendered fixture",
      description: "",
      canonical: "",
      robots: "",
      h1: "Rendered",
      h1Count: 1,
      headingCount: 1,
      wordCount: 1,
      contentCharacterCount: 8,
      contentFingerprint: "b".repeat(64),
      linkCount: links.length,
      links,
      linkDetails: links.map((targetUrl) => ({ sourceUrl: url, targetUrl, anchor: "Rendered link", rel: "" })),
      schemaCount: 0,
      invalidSchemaCount: 0,
      schemaTypes: []
    };
  return {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl: url,
    finalUrl: url,
    captureState,
    browser: { name: "Fixture Chrome", version: "1.0", executable: "/fixture/chrome" },
    startedAt: "2026-07-31T00:00:00.000Z",
    completedAt: "2026-07-31T00:00:01.000Z",
    renderedDomHash: "a".repeat(64),
    renderedDomBytes: 100,
    consoleErrors: [],
    snapshot,
    snapshotHash: hashRenderSnapshot(snapshot),
    captureProvenance: { origin: "verified_fixture", captureId: `fixture_links_${url}`, collectorRunId: "verify-site-crawler", trustedForLocalCapture: true },
    mainDocumentResponse: {
      url,
      urlHash: fixtureHash(url),
      loaderIdHash: fixtureHash(`loader:${url}`),
      frameIdHash: fixtureHash(`frame:${url}`),
      status: 200,
      mimeType: "text/html"
    },
    subframeDocumentFailureCount: 0,
    blockedRequestCount: 0,
    policyBlockedRequestCount: 0,
    needsDataRequestCount: 0,
    navigationUrlObserved: true,
    processExit: { clean: true, closeObserved: true },
    profileCleanup: { state: "removed", path: "/tmp/fixture", reason: null },
    networkEnforcementState: "observed_subset",
    networkEnforcementBoundary: "Offline fixture receipt covering the declared browser request surface.",
    requestEnforcementFailures: [],
    attachedTargetTypes: ["page"],
    targetSetupFailures: [],
    pageErrors: captureState === "partial" ? [{ message: "directly observed fixture error" }] : [],
    criticalResourceFailures: [],
    blockedRequests: []
  };
}
async function renderedDiscoveryFetch(url) {
  const target = String(url);
  if (!["https://render-links.example/root", "https://render-links.example/js-only"].includes(target)) throw new Error(`unexpected rendered discovery fetch ${target}`);
  return { ok: true, status: 200, url: target, headers: { get() { return "text/html"; } }, async text() { return `<html><head><title>${target}</title></head><body><h1>Raw</h1></body></html>`; } };
}
const renderedDiscovery = await crawlSite({ startUrl: "https://render-links.example/root", host: "render-links.example", maxPages: 2, renderJavaScript: true, renderMaxPages: 2 }, {
  fetch: renderedDiscoveryFetch,
  renderer: async ({ url }) => renderedLinkReceipt(url, url.endsWith("/root") ? ["https://render-links.example/js-only"] : [])
});
const renderedRoot = renderedDiscovery.snapshot.pages.find((row) => row.url === "https://render-links.example/root");
const renderedTarget = renderedDiscovery.snapshot.pages.find((row) => row.url === "https://render-links.example/js-only");
check("validated rendered-only link participates in discovery with separate provenance",
  Boolean(renderedTarget)
    && renderedRoot.rawLinks.length === 0
    && renderedRoot.renderedLinks.includes("https://render-links.example/js-only")
    && renderedRoot.linkObservations.some((row) => row.targetUrl === "https://render-links.example/js-only" && !row.observedInRaw && row.observedInRendered && row.provenance.includes("rendered_dom")));
check("complete raw and rendered graph receipts allow exact observed totals",
  renderedDiscovery.crawl.graphEvidenceStatus === "available"
    && renderedTarget.inlinks === 1
    && renderedTarget.observedInlinks === 1
    && renderedTarget.depth === 1);

const partialRenderedDiscovery = await crawlSite({ startUrl: "https://render-links.example/root", host: "render-links.example", maxPages: 2, renderJavaScript: true, renderMaxPages: 2 }, {
  fetch: renderedDiscoveryFetch,
  renderer: async ({ url }) => renderedLinkReceipt(url, url.endsWith("/root") ? ["https://render-links.example/js-only"] : [], url.endsWith("/root") ? "partial" : "available")
});
const partialRenderedTarget = partialRenderedDiscovery.snapshot.pages.find((row) => row.url === "https://render-links.example/js-only");
check("partial rendered capture contributes only its directly observed positive edge",
  partialRenderedDiscovery.crawl.graphEvidenceStatus === "partial"
    && partialRenderedTarget.observedInlinks === 1
    && partialRenderedTarget.inlinks === null
    && partialRenderedTarget.depth === null);

const invalidRenderedDiscovery = await crawlSite({ startUrl: "https://render-links.example/root", host: "render-links.example", maxPages: 2, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: renderedDiscoveryFetch,
  renderer: async ({ url }) => ({ ...renderedLinkReceipt(url, ["https://render-links.example/js-only"]), mainDocumentResponse: null })
});
check("rendered snapshot without a complete truth receipt cannot enqueue or count links",
  invalidRenderedDiscovery.snapshot.pages.length === 1
    && invalidRenderedDiscovery.snapshot.pages[0].renderedLinks === null
    && invalidRenderedDiscovery.snapshot.pages[0].renderedLinksEvidenceState === "unknown"
    && invalidRenderedDiscovery.crawl.graphEvidenceStatus === "partial");

async function headerEvidenceFetch(url) {
  return {
    ok: true,
    status: 200,
    url: String(url),
    headers: {
      get(name) {
        const key = String(name).toLowerCase();
        if (key === "content-type") return "application/pdf";
        if (key === "x-robots-tag") return "noindex, nofollow";
        if (key === "link") return '<https://headers.example/preferred>; rel="canonical", <https://headers.example/next>; rel="next"';
        return "";
      }
    },
    async text() {
      throw new Error("non-HTML body must not be parsed");
    }
  };
}
const headerEvidencePage = await crawlPage("https://headers.example/document.pdf", headerEvidenceFetch);
check("non-HTML raw response is not parsed while HTTP robots and canonical evidence remain observed",
  headerEvidencePage.fetchState === "partial"
    && headerEvidencePage.rawDocumentState === "not_html"
    && headerEvidencePage.rawHtmlObserved === false
    && headerEvidencePage.title === null
    && headerEvidencePage.links === null
    && headerEvidencePage.xRobotsTag === "noindex, nofollow"
    && headerEvidencePage.httpCanonical === "https://headers.example/preferred"
    && headerEvidencePage.canonical === "https://headers.example/preferred");

const httpErrorPage = await crawlPage("https://headers.example/not-found", async (url) => ({
  ok: false,
  status: 404,
  url: String(url),
  headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } },
  async text() { throw new Error("HTTP error body must not be parsed as a comparable page"); }
}));
check("HTTP error HTML is status evidence but never an available empty SEO page",
  httpErrorPage.fetchState === "partial"
    && httpErrorPage.rawDocumentState === "http_error"
    && httpErrorPage.statusCode === 404
    && httpErrorPage.rawHtmlComparable === false
    && httpErrorPage.title === null
    && httpErrorPage.h1Count === null
    && httpErrorPage.links === null);

async function unknownMimeFetch(url) {
  return { ok: true, status: 200, url: String(url), headers: { get() { return ""; } }, async text() { throw new Error("unknown MIME body must not be parsed"); } };
}
const unknownMimePage = await crawlPage("https://headers.example/unknown", unknownMimeFetch);
check("missing raw MIME keeps HTML fields unknown instead of parsing HTML by appearance",
  unknownMimePage.fetchState === "partial"
    && unknownMimePage.rawDocumentState === "needs_data"
    && unknownMimePage.contentType === null
    && unknownMimePage.canonical === null
    && unknownMimePage.robots === null
    && unknownMimePage.links === null);

let forgedRenderCalls = 0;
const forgedCoverage = await crawlSite({ startUrl: "https://forged-render.example/", host: "forged-render.example", maxPages: 1, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: async (url) => ({ ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Raw is real</title></head><body><h1>Raw</h1></body></html>"; } }),
  renderer: async ({ url }) => {
    forgedRenderCalls += 1;
    return {
      requested: true,
      captureState: "available",
      requestedUrl: url,
      finalUrl: url,
      snapshot: { title: "Forged producer success", links: [] },
      renderedDomHash: "producer-says-success"
    };
  }
});
check("site rendering coverage is re-derived from truth audit rather than producer captureState",
  forgedRenderCalls === 1
    && forgedCoverage.legacyOk === true
    && forgedCoverage.rawOk === true
    && forgedCoverage.ok === false
    && forgedCoverage.renderOk === false
    && forgedCoverage.renderState === "unavailable"
    && forgedCoverage.truthState === "needs_data"
    && forgedCoverage.crawl.renderingCoverage.availablePages === 0
    && forgedCoverage.crawl.renderingCoverage.needsDataPages === 1
    && forgedCoverage.snapshot.renderingCoverage.needsDataPages === 1
    && forgedCoverage.snapshot.renderingCoverage.truthState === "needs_data"
    && forgedCoverage.overallState === "partial");

const rendererFailureCoverage = await crawlSite({ startUrl: "https://render-failure.example/", host: "render-failure.example", maxPages: 1, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: async (url) => ({ ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Raw survives</title></head><body><h1>Raw</h1></body></html>"; } }),
  renderer: async () => { throw new Error("adversarial renderer failure"); }
});
check("all requested JavaScript attempts failing cannot make the crawl successful or healthy",
  rendererFailureCoverage.ok === false
    && rendererFailureCoverage.legacyOk === true
    && rendererFailureCoverage.rawOk === true
    && rendererFailureCoverage.jobState === "completed"
    && rendererFailureCoverage.states.raw === "available"
    && rendererFailureCoverage.states.render === "unavailable"
    && rendererFailureCoverage.states.truth === "unavailable"
    && rendererFailureCoverage.states.overall === "partial"
    && rendererFailureCoverage.renderOk === false
    && rendererFailureCoverage.crawl.renderingCoverage.failedPages === 1);

const emptyBodyCoverage = await crawlSite({ startUrl: "https://empty-body.example/", host: "empty-body.example", maxPages: 1, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: async (url) => ({ ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return ""; } }),
  renderer: async () => { throw new Error("empty raw body must not consume render quota"); }
});
check("empty direct raw body is needs-data evidence rather than zero, pass, or JavaScript success",
  emptyBodyCoverage.ok === false
    && emptyBodyCoverage.rawOk === false
    && emptyBodyCoverage.snapshot.pages[0].rawDocumentState === "empty_body"
    && emptyBodyCoverage.snapshot.pages[0].title === null
    && emptyBodyCoverage.snapshot.pages[0].outlinks === null
    && emptyBodyCoverage.snapshot.pageAssessments[0].score === null
    && emptyBodyCoverage.snapshot.pageAssessments[0].grade === "needs_data"
    && emptyBodyCoverage.crawl.renderingCoverage.attemptedPages === 0
    && emptyBodyCoverage.crawl.renderingCoverage.ineligiblePages === 1);

let quotaRenderCalls = 0;
async function quotaFetch(url) {
  const target = String(url);
  if (target.endsWith("/binary")) return { ok: true, status: 200, url: target, headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "application/octet-stream" : ""; } }, async text() { throw new Error("binary response should not be read"); } };
  return { ok: true, status: 200, url: target, headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Comparable HTML</title></head><body><h1>Comparable</h1></body></html>"; } };
}
const quotaCoverage = await crawlSite({ urls: ["https://quota.example/binary", "https://quota.example/html"], host: "quota.example", maxPages: 2, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: quotaFetch,
  renderer: async ({ url }) => {
    quotaRenderCalls += 1;
    return renderedLinkReceipt(url, []);
  }
});
const quotaBinary = quotaCoverage.snapshot.pages.find((row) => row.url.endsWith("/binary"));
const quotaHtml = quotaCoverage.snapshot.pages.find((row) => row.url.endsWith("/html"));
check("render quota is consumed only by pages with comparable raw HTML",
  quotaRenderCalls === 1
    && quotaBinary.renderAttempted === false
    && quotaBinary.renderEligible === false
    && quotaBinary.renderedEvidence.failureCode === "raw_document_not_comparable"
    && quotaHtml.renderAttempted === true
    && quotaHtml.renderEligible === true
    && quotaCoverage.crawl.renderingCoverage.attemptedPages === 1
    && quotaCoverage.crawl.renderingCoverage.eligiblePages === 1
    && quotaCoverage.crawl.renderingCoverage.ineligiblePages === 1);

async function renderedIssueFetch(url) {
  const target = String(url);
  if (target.endsWith("/missing")) return { ok: false, status: 404, url: target, headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Missing</title></head><body><h1>Missing</h1></body></html>"; } };
  return { ok: true, status: 200, url: target, headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Rendered issue source</title></head><body><h1>Source</h1></body></html>"; } };
}
const renderedOnlyBroken = await crawlSite({ startUrl: "https://render-issue.example/root", host: "render-issue.example", maxPages: 2, renderJavaScript: true, renderMaxPages: 2 }, {
  fetch: renderedIssueFetch,
  renderer: async ({ url }) => renderedLinkReceipt(url, url.endsWith("/root") ? ["https://render-issue.example/missing"] : [], url.endsWith("/root") ? "partial" : "available")
});
const renderedIssueSource = renderedOnlyBroken.snapshot.pages.find((row) => row.url.endsWith("/root"));
check("directly observed rendered-only linkDetails produce source broken-link issues even when render evidence is partial",
  renderedIssueSource.outlinkIssuesEvidenceState === "partial"
    && renderedIssueSource.outlinkIssuesComplete === false
    && renderedIssueSource.observedOutlinkIssues.some((issue) => issue.type === "broken_link" && issue.provenance.includes("rendered_dom"))
    && renderedOnlyBroken.snapshot.issues.some((issue) => issue.url.endsWith("/root") && issue.title.includes("Broken internal link")));

const partialEmptyRendered = await crawlSite({ startUrl: "https://partial-empty.example/root", host: "partial-empty.example", maxPages: 1, renderJavaScript: true, renderMaxPages: 1 }, {
  fetch: async (url) => ({ ok: true, status: 200, url: String(url), headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } }, async text() { return "<html><head><title>Partial empty links</title></head><body><h1>Source</h1></body></html>"; } }),
  renderer: async ({ url }) => renderedLinkReceipt(url, [], "partial")
});
const partialEmptySource = partialEmptyRendered.snapshot.pages[0];
check("partial rendered link evidence never turns an empty observed subset into a complete no-issue conclusion",
  partialEmptySource.renderedLinks === null
    && partialEmptySource.outlinkIssues === null
    && partialEmptySource.observedOutlinkIssues.length === 0
    && partialEmptySource.outlinkIssuesEvidenceState === "needs_data"
    && partialEmptySource.outlinkIssuesComplete === false);

const redirectedFromSitemap = result.snapshot.pages.find((row) => row.requestedUrl === "https://example.com/old-a");
check("sitemap membership distinguishes requested redirect URL from final document identity",
  redirectedFromSitemap.requestedUrlInSitemap === true && redirectedFromSitemap.inSitemap === false);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

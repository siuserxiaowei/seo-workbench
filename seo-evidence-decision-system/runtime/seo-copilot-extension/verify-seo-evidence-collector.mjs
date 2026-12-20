import { collectSeoEvidence, buildSeoComponentAudit, normalizeCrawlEvidenceRow, toCsv, CRAWL_COLUMNS, GSC_COLUMNS, PERFORMANCE_COLUMNS, LOG_COLUMNS, COMPONENT_AUDIT_COLUMNS } from "./seo-evidence-collector.mjs";

const pages = new Map([
  ["https://example.com/sitemap.xml", {
    status: 200,
    body: "<?xml version=\"1.0\"?><urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/pricing</loc></url><url><loc>https://example.com/blog/post</loc></url></urlset>"
  }],
  ["https://example.com", {
    status: 302,
    headers: { location: "https://example.com/en" },
    body: "",
    finalUrl: "https://example.com/en"
  }],
  ["https://example.com/en", {
    status: 200,
    body: "<html><head><title>Home Title</title><meta name=\"description\" content=\"Home description\"><link rel=\"canonical\" href=\"https://example.com/\"><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"WebPage\"}</script></head><body><h1>Home</h1><a href=\"/pricing\">Pricing</a><a href=\"/blog/post\">Blog</a><p>One two three four five six seven eight nine ten eleven twelve.</p></body></html>",
    finalUrl: "https://example.com/en"
  }],
  ["https://example.com/pricing", {
    status: 200,
    body: "<html><head><title>Pricing Title</title><meta name=\"description\" content=\"Pricing description\"><link rel=\"canonical\" href=\"https://example.com/pricing\"><link rel=\"alternate\" hreflang=\"es\" href=\"https://example.com/es/pricing\"></head><body><h1>Pricing</h1><p>Pricing content for evidence export.</p></body></html>"
  }],
  ["https://example.com/blog/post", {
    status: 200,
    body: "<html><head><title>Blog Title</title><meta name=\"description\" content=\"Blog description\"><link rel=\"canonical\" href=\"https://example.com/blog/post\"></head><body><h1>Blog</h1><p>Blog content for evidence export and crawler fields.</p></body></html>"
  }]
]);

async function fakeFetch(url, options = {}) {
  const normalized = String(url).replace(/\/$/, "");
  const hit = pages.get(normalized) || pages.get(String(url));
  if (!hit) throw new Error(`missing fixture for ${url}`);
  if (options.redirect === "follow" && hit.status >= 300 && hit.status < 400 && hit.headers && hit.headers.location) {
    const followed = await fakeFetch(hit.headers.location, options);
    return { ...followed, status: hit.status, url: hit.finalUrl || followed.url };
  }
  return {
    ok: hit.status >= 200 && hit.status < 300,
    status: hit.status,
    url: hit.finalUrl || String(url),
    headers: { get(name) {
      const key = String(name).toLowerCase();
      if (key === "content-type") return String(url).includes("sitemap.xml") ? "application/xml" : "text/html; charset=utf-8";
      return hit.headers && hit.headers[key] || "";
    } },
    async text() { return hit.body; }
  };
}

const gscCsv = `url,coverageState,verdict,pageFetch,userCanonical,googleCanonical,lastCrawl,notes
https://example.com/,URL is on Google,Indexed,Successful,https://example.com/,https://example.com/,2026-06-20,
https://example.com/dup,Duplicate,not indexed,Successful,https://example.com/dup,https://example.com/canonical,2026-06-20,Google chose different canonical
https://example.com/thin,Crawled - currently not indexed,not indexed,Successful,https://example.com/thin,https://example.com/thin,2026-06-20,
https://example.com/missing,Not found (404),not indexed,Failed,,,,404
https://example.com/soft,Soft 404,not indexed,Successful,,,,Soft 404
https://example.com/es/page,hreflang return tag issue,not indexed,Successful,,,,hreflang`;

const performanceCsv = `url,strategy,performanceScore,lcpMs,inpMs,cls,fcpMs,ttfbMs,source,capturedAt
https://example.com/,mobile,88,2100,120,0.02,1000,300,psi,2026-06-20
https://example.com/pricing,mobile,43,5200,610,0.28,2600,950,lighthouse,2026-06-20`;

const logCsv = `timestamp,method,url,status,userAgent,responseTimeMs,bytes,referrer
2026-06-20T00:00:00Z,GET,/,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",100,900000,
2026-06-20T00:01:00Z,GET,/api/foo,308,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",20,200,
2026-06-20T00:02:00Z,GET,/main,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",30,1000,
2026-06-20T00:03:00Z,GET,/de/tr,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",30,1000,
2026-06-20T00:04:00Z,GET,/pricing/?utm_source=x,200,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",30,1000,
2026-06-20T00:05:00Z,GET,/server-error,503,"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",900,1000,`;

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function firstCsvRecord(csv) {
  const [headerLine, rowLine] = String(csv).split("\n");
  const decode = (line) => line.slice(1, -1).split('\",\"').map((value) => value.replace(/\"\"/g, '"'));
  const headers = decode(headerLine);
  const values = decode(rowLine);
  return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
}

const evidence = await collectSeoEvidence({
  site: "example.com",
  host: "example.com",
  startUrl: "https://example.com/",
  sitemapUrl: "https://example.com/sitemap.xml",
  maxPages: 5,
  gscCsv,
  performanceData: performanceCsv,
  logCsv
}, { fetch: fakeFetch, skipNetworkTargetPolicy: true });

check("collector ok", evidence.ok === true);
check("crawl rows exported", evidence.evidence.crawl.rowCount >= 3);
check("crawl columns complete", CRAWL_COLUMNS.every((column) => evidence.csv.crawl.split("\n")[0].includes(`"${column}"`)));
check("crawl required fields present", evidence.evidence.crawl.rows.some((row) => row.title === "Home Title" && row.title_length === 10 && row.meta_description === "Home description" && row.canonical === "https://example.com/"));
check("crawl includes h1 hreflang schema word links", evidence.evidence.crawl.rows.some((row) => Number(row.h1_count) === 1 && Number(row.word_count) > 0 && Number(row.outlinks) >= 2));
check("crawl keeps homepage redirect provenance", evidence.evidence.crawl.rows.some((row) => ["https://example.com", "https://example.com/"].includes(row.requested_url) && row.final_url === "https://example.com/en" && Number(row.redirect_count) === 1));
check("collector preserves explicitly unrequested rendering", evidence.evidence.crawl.rows.every((row) => row.render_requested === false));
const legacyCrawlRow = normalizeCrawlEvidenceRow({ url: "https://legacy.example/", fetchState: "available", statusCode: 200, title: "Legacy" });
check("collector keeps missing legacy render declaration unknown", legacyCrawlRow.render_capture_state === "needs_data" && legacyCrawlRow.render_requested === "");

const partialRenderedRow = normalizeCrawlEvidenceRow({
  url: "https://example.com/partial-render",
  fetchState: "available",
  statusCode: 200,
  renderedEvidence: {
    requested: true,
    captureState: "partial",
    snapshot: {
      title: "Observed rendered title",
      description: "",
      canonical: "",
      robots: "",
      h1Count: 0,
      wordCount: 321,
      linkCount: 0,
      schemaTypes: [],
      invalidSchemaCount: 0,
      contentFingerprint: "observed-content-fingerprint"
    },
    fieldEvidence: {
      title: { state: "observed", value: "Observed rendered title" },
      description: { state: "unknown", value: null },
      canonical: { state: "unknown", value: null },
      robots: { state: "unknown", value: null },
      h1Count: { state: "unknown", value: null },
      wordCount: { state: "observed", value: 321 },
      linkCount: { state: "unknown", value: null },
      schemaTypes: { state: "unknown", value: null },
      invalidSchemaCount: { state: "unknown", value: null },
      contentFingerprint: { state: "observed", value: "observed-content-fingerprint" }
    }
  }
});
check("partial rendered zero and empty fields export as unknown", partialRenderedRow.rendered_meta_description === ""
  && partialRenderedRow.rendered_canonical === ""
  && partialRenderedRow.rendered_robots === ""
  && partialRenderedRow.rendered_h1_count === ""
  && partialRenderedRow.rendered_link_count === ""
  && partialRenderedRow.rendered_schema_types === ""
  && partialRenderedRow.rendered_invalid_schema_count === "");
check("partial rendered unknown fields carry explicit evidence states", partialRenderedRow.rendered_meta_description_evidence_state === "unknown"
  && partialRenderedRow.rendered_h1_count_evidence_state === "unknown"
  && partialRenderedRow.rendered_invalid_schema_count_evidence_state === "unknown");
check("partial rendered positive fields remain directly observed", partialRenderedRow.rendered_title === "Observed rendered title"
  && partialRenderedRow.rendered_word_count === 321
  && partialRenderedRow.rendered_content_fingerprint === "observed-content-fingerprint"
  && partialRenderedRow.rendered_title_evidence_state === "observed"
  && partialRenderedRow.rendered_word_count_evidence_state === "observed"
  && partialRenderedRow.rendered_content_fingerprint_evidence_state === "observed");
const partialRenderedCsvRow = firstCsvRecord(toCsv([partialRenderedRow], CRAWL_COLUMNS));
check("partial rendered CSV does not serialize unknown zero as observed zero", partialRenderedCsvRow.rendered_h1_count === ""
  && partialRenderedCsvRow.rendered_link_count === ""
  && partialRenderedCsvRow.rendered_invalid_schema_count === ""
  && partialRenderedCsvRow.rendered_h1_count_evidence_state === "unknown");

const completeRenderedRow = normalizeCrawlEvidenceRow({
  url: "https://example.com/complete-render",
  fetchState: "available",
  statusCode: 200,
  renderedEvidence: {
    requested: true,
    captureState: "available",
    snapshot: {
      title: "",
      description: "",
      canonical: "https://example.com/complete-render",
      robots: "",
      h1Count: 0,
      wordCount: 0,
      linkCount: 0,
      schemaTypes: [],
      invalidSchemaCount: 0,
      contentFingerprint: "complete-content-fingerprint"
    },
    fieldEvidence: Object.fromEntries([
      ["title", ""],
      ["description", ""],
      ["canonical", "https://example.com/complete-render"],
      ["robots", ""],
      ["h1Count", 0],
      ["wordCount", 0],
      ["linkCount", 0],
      ["schemaTypes", []],
      ["invalidSchemaCount", 0],
      ["contentFingerprint", "complete-content-fingerprint"]
    ].map(([field, value]) => [field, { state: "observed", value }]))
  }
});
check("complete rendered capture preserves observed zero and empty values", completeRenderedRow.rendered_title === ""
  && completeRenderedRow.rendered_h1_count === 0
  && completeRenderedRow.rendered_word_count === 0
  && completeRenderedRow.rendered_link_count === 0
  && completeRenderedRow.rendered_schema_types === ""
  && completeRenderedRow.rendered_invalid_schema_count === 0);
check("complete rendered capture distinguishes observed absence from unknown", [
  "rendered_title_evidence_state",
  "rendered_meta_description_evidence_state",
  "rendered_canonical_evidence_state",
  "rendered_robots_evidence_state",
  "rendered_h1_count_evidence_state",
  "rendered_word_count_evidence_state",
  "rendered_link_count_evidence_state",
  "rendered_schema_types_evidence_state",
  "rendered_invalid_schema_count_evidence_state",
  "rendered_content_fingerprint_evidence_state"
].every((field) => completeRenderedRow[field] === "observed"));
const completeRenderedCsvRow = firstCsvRecord(toCsv([completeRenderedRow], CRAWL_COLUMNS));
check("complete rendered CSV preserves directly observed zero", completeRenderedCsvRow.rendered_h1_count === "0"
  && completeRenderedCsvRow.rendered_link_count === "0"
  && completeRenderedCsvRow.rendered_invalid_schema_count === "0"
  && completeRenderedCsvRow.rendered_h1_count_evidence_state === "observed");

check("gsc rows exported", evidence.evidence.gsc.rowCount === 6);
check("gsc columns complete", GSC_COLUMNS.every((column) => evidence.csv.gsc.split("\n")[0].includes(`"${column}"`)));
check("gsc duplicate canonical detected", evidence.evidence.gsc.summary.duplicateNotSelected === 1);
check("gsc crawled not indexed detected", evidence.evidence.gsc.summary.crawledNotIndexed === 1);
check("gsc 404 and soft 404 detected", evidence.evidence.gsc.summary.notFound404 === 1 && evidence.evidence.gsc.summary.soft404 === 1);
check("gsc hreflang issue detected", evidence.evidence.gsc.summary.hreflangIssues === 1);

check("performance rows exported", evidence.evidence.performance.rowCount === 2);
check("performance columns complete", PERFORMANCE_COLUMNS.every((column) => evidence.csv.performance.split("\n")[0].includes(`"${column}"`)));
check("performance csv preserves source boundaries", evidence.csv.performance.split("\n")[0].includes('"lab_verdict","primary_metric_source","field_source"'));
check("lab-only performance does not impersonate poor field cwv", evidence.evidence.performance.summary.poorCwv === 0 && evidence.evidence.performance.summary.labOnlyRows === 1 && evidence.evidence.performance.summary.lcpPoor === 1);

check("log rows exported", evidence.evidence.logs.rowCount === 6);
check("log columns complete", LOG_COLUMNS.every((column) => evidence.csv.logs.split("\n")[0].includes(`"${column}"`)));
check("log large html detected", evidence.evidence.logs.summary.largeHtmlGooglebotHits === 1);
check("log api and main detected", evidence.evidence.logs.summary.apiGooglebotHits === 1 && evidence.evidence.logs.summary.mainGooglebotHits === 1);
check("log abnormal locale detected", evidence.evidence.logs.summary.abnormalLocaleGooglebotHits === 1);
check("log duplicate url detected", evidence.evidence.logs.summary.duplicateUrlGooglebotHits === 1);
check("log googlebot 5xx detected", evidence.evidence.logs.summary.googlebotErrors === 1);
check("integrity no fake data", evidence.integrity.join(" ").includes("Missing evidence stays unavailable"));
check("component audit rows exported", evidence.evidence.componentAudit.rowCount >= 9);
check("component audit columns complete", COMPONENT_AUDIT_COLUMNS.every((column) => evidence.csv.componentAudit.split("\n")[0].includes(`"${column}"`)));
check("component audit summary included", evidence.summary.componentAuditRows === evidence.evidence.componentAudit.rowCount);
check("typed signal states keep observed values distinct", evidence.summary.signalStates.gscNotIndexed.status === "observed" && evidence.summary.signalStates.gscNotIndexed.value === evidence.evidence.gsc.summary.notIndexed);
const components = new Set(evidence.evidence.componentAudit.rows.map((row) => row.component));
check("component audit covers docx benchmark areas", [
  "tracking",
  "homepage",
  "indexation",
  "content_uniqueness",
  "internal_links",
  "sitemap",
  "robots_crawl_budget",
  "broken_links",
  "content_schema",
  "international_seo",
  "performance"
].every((component) => components.has(component)));
check("component audit keeps acceptance criteria", evidence.evidence.componentAudit.rows.every((row) => row.acceptance_criteria && row.validation_method && row.impact && row.recommended_action));
check("component audit reviews homepage redirect without false P0", evidence.evidence.componentAudit.rows.some((row) => row.component === "homepage" && row.priority === "P2" && row.status === "warning" && row.decision_state === "manual_review"));
check("component audit keeps missing tag evidence as needs data", evidence.evidence.componentAudit.rows.some((row) => row.component === "tracking" && row.priority === "P2" && row.status === "needs_evidence" && row.decision_state === "needs_data"));

const tagIdOnlyAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "unavailable", rows: [], summary: {} },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { googleTagIds: ["G-EXAMPLE"] }
});
check("tag id alone cannot prove template coverage", tagIdOnlyAudit.rows.some((row) => row.component === "tracking" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.confidence === "partial"));
const blankTagAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "unavailable", rows: [], summary: {} },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { tagCoverageRows: [{ url: "https://example.com/", hasTag: "" }] }
});
check("blank tag coverage remains needs data rather than verified absence", blankTagAudit.rows.some((row) => row.component === "tracking" && row.priority === "P2" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.observed.includes("absence is not observed")));
check("component audit detects crawl budget waste", evidence.evidence.componentAudit.rows.some((row) => row.component === "robots_crawl_budget" && row.status === "warning"));

const approvedRedirectAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/", status_code: 301, final_url: "https://example.com/en/", canonical: "https://example.com/en/" }]
  },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { homepageRedirectApproved: true }
});
check("approved permanent homepage redirect can pass", approvedRedirectAudit.rows.some((row) => row.component === "homepage" && row.priority === "P3" && row.status === "pass" && row.decision_state === "pass"));

const heuristicAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{
      url: "https://example.com/compact-tool",
      status_code: 200,
      title: "Compact tool",
      meta_description: "Use the compact tool.",
      canonical: "https://example.com/compact-tool",
      h1_count: 2,
      word_count: 50,
      schema_types: "WebApplication",
      inlinks: 2,
      outlinks: 1
    }]
  },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: {}
});
const uniquenessHeuristic = heuristicAudit.rows.find((row) => row.component === "content_uniqueness");
const schemaHeuristic = heuristicAudit.rows.find((row) => row.component === "content_schema");
check("h1 and word-count screens stay P2 local heuristics", uniquenessHeuristic.priority === "P2" && schemaHeuristic.priority === "P2" && uniquenessHeuristic.evidence_class === "local_heuristic" && schemaHeuristic.evidence_class === "local_heuristic");
check("unknown page type and demand require review", uniquenessHeuristic.status === "warning" && uniquenessHeuristic.decision_state === "manual_review" && uniquenessHeuristic.page_type_status === "unknown" && uniquenessHeuristic.demand_evidence_status === "unknown");
check("word and h1 observations are not search rules", uniquenessHeuristic.observed.includes("not search-engine quality rules") && schemaHeuristic.observed.includes("not a Google rule") && !uniquenessHeuristic.acceptance_criteria.includes("one H1"));
check("heuristics only propose contextual review", uniquenessHeuristic.automation_permission === "propose" && uniquenessHeuristic.recommended_action.includes("establish the page type") && !uniquenessHeuristic.recommended_action.includes("Add template-specific"));

const contextualAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{
      url: "https://example.com/compact-tool",
      status_code: 200,
      title: "Compact tool",
      meta_description: "Use the compact tool.",
      canonical: "https://example.com/compact-tool",
      h1_count: 2,
      word_count: 50,
      schema_types: "WebApplication",
      inlinks: 2,
      outlinks: 1
    }]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { pageType: "saas_product", demandEvidence: { source: "gsc_query_export", query: "compact tool" } }
});
const contextualUniqueness = contextualAudit.rows.find((row) => row.component === "content_uniqueness");
check("known context does not promote h1 or word-count candidates", contextualUniqueness.status === "warning" && contextualUniqueness.decision_state === "manual_review" && contextualUniqueness.priority === "P2" && contextualUniqueness.page_type_status === "available" && contextualUniqueness.demand_evidence_status === "available");

const missingDemandAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/compact-tool", status_code: 200, title: "Compact tool", h1_count: 2, word_count: 50, schema_types: "WebApplication" }]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { pageType: "saas_product" }
});
const missingDemandUniqueness = missingDemandAudit.rows.find((row) => row.component === "content_uniqueness");
check("known page type does not hide missing demand", missingDemandUniqueness.status === "warning" && missingDemandUniqueness.decision_state === "manual_review" && missingDemandUniqueness.page_type_status === "available" && missingDemandUniqueness.demand_evidence_status === "unknown");

const missingPageTypeAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/compact-tool", status_code: 200, title: "Compact tool", h1_count: 2, word_count: 50, schema_types: "WebApplication" }]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { demandEvidence: { source: "gsc_query_export", query: "compact tool" } }
});
const missingPageTypeUniqueness = missingPageTypeAudit.rows.find((row) => row.component === "content_uniqueness");
check("known demand does not hide missing page type", missingPageTypeUniqueness.status === "warning" && missingPageTypeUniqueness.decision_state === "manual_review" && missingPageTypeUniqueness.page_type_status === "unknown" && missingPageTypeUniqueness.demand_evidence_status === "available");

const adversarialAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [
      { url: "https://example.com/partial-a", status_code: 200, title: "A", meta_description: "A", h1_count: "", word_count: "", schema_types: "" },
      { url: "https://example.com/partial-b", status_code: 200, title: "B", meta_description: "B", h1_count: 1, word_count: 1200, schema_types: "" },
      { url: "https://example.com/404", status_code: 404, title: "", meta_description: "", h1_count: 0, word_count: 0, schema_types: "" },
      { url: "https://example.com/zh/guide", status_code: 200, title: "指南", meta_description: "完整指南", h1_count: 1, word_count: 1, word_count_method: "unknown", content_language: "zh", schema_types: "" }
    ]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: {
    pageTypeRows: [{ url: "https://example.com/partial-a", pageType: "saas_product" }],
    keywordRows: [{}]
  }
});
const adversarialUniqueness = adversarialAudit.rows.find((row) => row.component === "content_uniqueness");
const adversarialSchema = adversarialAudit.rows.find((row) => row.component === "content_schema");
check("partial page type mapping remains unknown", adversarialUniqueness.page_type_status === "unknown");
check("empty demand row remains unknown", adversarialUniqueness.demand_evidence_status === "unknown");
check("missing h1 evidence is not counted as zero", adversarialUniqueness.observed.includes("0 heading-count candidate(s)"));
check("cjk word count stays non-comparable", adversarialUniqueness.observed.includes("row(s) with a non-comparable or unknown word-count method") && !adversarialUniqueness.observed.includes("2 comparable local short-copy"));
check("non-200 page is excluded from content review", !adversarialUniqueness.url.includes("/404") && adversarialSchema.observed.includes("0 without meta descriptions"));
check("schema absence can be not applicable", adversarialSchema.schema_applicability_status === "not_applicable" && adversarialSchema.rule_id === "rule_topic_coverage_no_word_count_truth");

const missingStatusAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/import-without-status", title: "Imported", h1_count: 0, word_count: 5, word_count_method: "whitespace_tokens" }]
  },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { pageType: "saas_product", demandEvidence: { source: "gsc_query_export", query: "imported" } }
});
const missingStatusUniqueness = missingStatusAudit.rows.find((row) => row.component === "content_uniqueness");
check("missing crawl status cannot create content heuristic", missingStatusUniqueness.observed.includes("0 heading-count candidate(s)") && missingStatusUniqueness.observed.includes("0 comparable local short-copy candidate(s)"));
check("missing crawl status makes content decisions need data", missingStatusAudit.rows.filter((row) => ["content_uniqueness", "content_schema"].includes(row.component)).every((row) => row.status === "needs_evidence" && row.decision_state === "needs_data"));

const unknownGscCsv = `url,coverageState,verdict,pageFetch,notes\nhttps://example.com/unknown,,,,`;
const unknownGscEvidence = await collectSeoEvidence({ site: "example.com", host: "example.com", skipCrawl: true, gscCsv: unknownGscCsv });
check("unknown gsc row is not counted as not indexed", unknownGscEvidence.evidence.gsc.rows[0].index_state === "unknown" && unknownGscEvidence.evidence.gsc.summary.notIndexed === 0);
check("unknown gsc state keeps index signal unknown", unknownGscEvidence.summary.signalStates.gscNotIndexed.status === "needs_data" && unknownGscEvidence.summary.signalStates.gscNotIndexed.value === null && unknownGscEvidence.summary.p0Signals.gscNotIndexed === null);
check("unknown gsc row cannot make indexation pass", unknownGscEvidence.evidence.componentAudit.rows.some((row) => row.component === "indexation" && row.status === "needs_evidence" && row.decision_state === "needs_data"));
check("unknown gsc row cannot prove broken links clean", unknownGscEvidence.evidence.componentAudit.rows.some((row) => row.component === "broken_links" && row.status === "needs_evidence"));

const emptyScorePerformanceCsv = `url,strategy,performanceScore,lcpMs,inpMs,cls,source\nhttps://example.com/,mobile,,,,,lighthouse`;
const emptyScoreEvidence = await collectSeoEvidence({ site: "example.com", host: "example.com", skipCrawl: true, performanceData: emptyScorePerformanceCsv });
const emptyScorePerformanceAudit = emptyScoreEvidence.evidence.componentAudit.rows.find((row) => row.component === "performance");
check("empty performance score is not zero or poor", !emptyScorePerformanceAudit.issue.includes("risk") && emptyScorePerformanceAudit.observed.includes("poor_lab=0"));
check("lab-only evidence cannot fill field cwv signal", emptyScoreEvidence.summary.signalStates.poorCwv.status === "needs_data" && emptyScoreEvidence.summary.signalStates.poorCwv.value === null);

const ambiguousPerformanceCsv = `url,strategy,performanceScore,lcpMs,inpMs,cls,source\nhttps://example.com/,mobile,90,2000,100,0.01,custom_export`;
const ambiguousPerformanceEvidence = await collectSeoEvidence({ site: "example.com", host: "example.com", skipCrawl: true, performanceData: ambiguousPerformanceCsv, performanceRequiredPageTypes: ["homepage"] });
check("ambiguous performance source cannot make coverage pass", ambiguousPerformanceEvidence.evidence.componentAudit.rows.some((row) => row.component === "performance" && row.status === "needs_evidence" && row.decision_state === "needs_data"));

const blankHomepageAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "available", rows: [{ url: "https://example.com/", status_code: "" }] },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { site: "https://example.com/" }
});
check("blank homepage status is needs data not 200", blankHomepageAudit.rows.some((row) => row.component === "homepage" && row.status === "needs_evidence" && row.decision_state === "needs_data"));

const approvedBlankHomepageAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "available", rows: [{ url: "https://example.com/", status_code: "" }] },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { site: "https://example.com/", homepageRedirectApproved: true }
});
check("redirect approval cannot replace status evidence", approvedBlankHomepageAudit.rows.some((row) => row.component === "homepage" && row.status === "needs_evidence" && row.decision_state === "needs_data"));

const emptyAvailableAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "available", rowCount: 0, rows: [], summary: { non200: 0 } },
  gscEvidence: { status: "available", rowCount: 0, rows: [], summary: { notIndexed: 0 } },
  performanceEvidence: { status: "available", rowCount: 0, rows: [], summary: { poorCwv: 0 } },
  logEvidence: { status: "available", rowCount: 0, rows: [], summary: { googlebotErrors: 0 } },
  input: {}
});
check("empty available evidence cannot create green passes", emptyAvailableAudit.rows.filter((row) => ["indexation", "internal_links", "sitemap", "robots_crawl_budget", "broken_links"].includes(row.component)).every((row) => row.status === "needs_evidence"));

const partialCleanAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "partial", source: { evidenceStatus: "partial", graphEvidenceStatus: "partial", crawledPages: 1, discoveredUrls: 2 }, rows: [{ url: "https://example.com/", fetch_state: "available", status_code: 200, inlinks: 0 }], sitemapEvidence: { status: "unavailable", statusCode: 500, parsedUrlCount: null, truncated: null, error: "HTTP 500" } },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { sitemapUrl: "https://example.com/sitemap.xml" }
});
check("partial crawl cannot prove internal-link graph clean", partialCleanAudit.rows.some((row) => row.component === "internal_links" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.observed.includes("crawl coverage=partial") && row.observed.includes("graph coverage=partial")));
check("sitemap URL alone cannot turn fetch failure green", partialCleanAudit.rows.some((row) => row.component === "sitemap" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.observed.includes("HTTP 500")));
check("one clean partial source cannot prove broken-link scope clean", partialCleanAudit.rows.some((row) => row.component === "broken_links" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.observed.includes("No source has complete negative coverage")));
check("partial crawl cannot prove sitemap comparison clean", partialCleanAudit.rows.some((row) => row.component === "sitemap" && row.priority === "P2" && row.status === "needs_evidence" && row.decision_state === "needs_data" && row.observed.includes("Crawl coverage=partial")));

const partialFindingAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "partial",
    source: { evidenceStatus: "partial", graphEvidenceStatus: "partial", crawledPages: 1, discoveredUrls: 2 },
    rows: [{ url: "https://example.com/missing", fetch_state: "available", status_code: 404, inlinks: 1 }]
  },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: {}
});
check("partial broken-link finding stays scoped manual review", partialFindingAudit.rows.some((row) => row.component === "broken_links" && row.priority === "P2" && row.status === "warning" && row.decision_state === "manual_review" && row.observed.includes("Observed subset")));

const blankCountAudit = buildSeoComponentAudit({
  crawlEvidence: { status: "available", rows: [{ url: "https://example.com/zh/page", status_code: 200, inlinks: "", hreflang_count: "" }] },
  gscEvidence: { status: "unavailable", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: {}
});
check("blank inlink count is unknown not orphan", blankCountAudit.rows.some((row) => row.component === "internal_links" && row.status === "needs_evidence"));
check("blank hreflang count is unknown not missing", blankCountAudit.rows.some((row) => row.component === "international_seo" && row.status === "needs_evidence" && row.observed.includes("missing_hreflang=0") && row.observed.includes("unknown_hreflang_count=1")));

const missingHttpStatusEvidence = await collectSeoEvidence({
  site: "unknown.example",
  startUrl: "https://unknown.example/",
  maxPages: 1
}, {
  skipNetworkTargetPolicy: true,
  fetch: async (url) => ({
    ok: true,
    url: String(url),
    headers: { get(name) { return String(name).toLowerCase() === "content-type" ? "text/html" : ""; } },
    async text() { return "<html><head><title>Unknown status</title></head><body><h1>Observed body</h1></body></html>"; }
  })
});
check("unknown HTTP status is not counted as non-200", missingHttpStatusEvidence.evidence.crawl.summary.non200 === null && missingHttpStatusEvidence.evidence.crawl.summary.knownStatusPages === 0 && missingHttpStatusEvidence.evidence.crawl.summary.unknownStatusPages === 1);

check("component evidence classes stay in registry vocabulary", evidence.evidence.componentAudit.rows.every((row) => !row.evidence_class || ["protocol_constraint", "official_guidance", "research_supported_mechanism", "calibrated_model", "local_heuristic", "vendor_claim", "experiment_hypothesis"].includes(row.evidence_class)));

const invalidSchemaAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/broken-schema", status_code: 200, title: "Broken schema", meta_description: "Broken schema", h1_count: 1, word_count: 600, word_count_method: "whitespace_tokens", schema_types: "Product", invalid_schema_count: 1 }]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { pageType: "ecommerce", demandEvidence: { source: "gsc_query_export", query: "product" }, schemaApplicable: true }
});
const invalidSchemaRow = invalidSchemaAudit.rows.find((row) => row.component === "content_schema");
check("invalid applicable schema uses guidance not length heuristic", invalidSchemaRow.priority === "P1" && invalidSchemaRow.status === "fail" && invalidSchemaRow.decision_state === "action_required" && invalidSchemaRow.evidence_class === "official_guidance" && invalidSchemaRow.rule_id === "rule_interpretation_visible_parity");

const cleanAudit = buildSeoComponentAudit({
  crawlEvidence: {
    status: "available",
    rows: [{ url: "https://example.com/complete", status_code: 200, title: "Complete", meta_description: "Complete page", h1_count: 1, word_count: 600, word_count_method: "whitespace_tokens", schema_types: "WebPage" }]
  },
  gscEvidence: { status: "available", rows: [], summary: {} },
  performanceEvidence: { status: "unavailable", rows: [], summary: {} },
  logEvidence: { status: "unavailable", rows: [], summary: {} },
  input: { pageType: "saas_product", demandEvidence: { source: "gsc_query_export", query: "complete page" } }
});
check("clean contextual content row is P3 pass", cleanAudit.rows.filter((row) => ["content_uniqueness", "content_schema"].includes(row.component)).every((row) => row.priority === "P3" && row.status === "pass" && row.decision_state === "pass"));

const legacyComponentColumns = ["priority", "component", "issue", "status", "url", "evidence_source", "observed", "impact", "recommended_action", "check_scope", "acceptance_criteria", "validation_method", "confidence"];
check("component csv preserves legacy column prefix", COMPONENT_AUDIT_COLUMNS.slice(0, legacyComponentColumns.length).join("|") === legacyComponentColumns.join("|"));
const legacyCrawlColumns = ["url", "status_code", "title", "title_length", "meta_description", "canonical", "h1_count", "hreflang_count", "schema_types", "html_size", "word_count", "inlinks", "outlinks"];
check("crawl csv preserves legacy column prefix", CRAWL_COLUMNS.slice(0, legacyCrawlColumns.length).join("|") === legacyCrawlColumns.join("|"));

const missing = await collectSeoEvidence({ site: "example.com", host: "example.com", skipCrawl: true });
check("missing evidence stays unavailable", missing.summary.missingEvidence.includes("gsc") && missing.summary.missingEvidence.includes("performance") && missing.summary.missingEvidence.includes("logs"));
check("missing summary signals stay null", missing.summary.signalStates.gscNotIndexed.status === "needs_data" && missing.summary.signalStates.gscNotIndexed.value === null && missing.summary.signalStates.poorCwv.value === null);
check("legacy summary keeps unknown as null", missing.summary.p0Signals.gscNotIndexed === null && missing.summary.p0Signals.poorCwv === null && missing.summary.p0Signals.googlebot5xx === null && missing.summary.p0Signals.boundary.includes("not automatically SEO P0"));
check("typed decision signals preserve needs data", missing.summary.decisionSignals.indexCoverageObservations.status === "needs_data" && missing.summary.decisionSignals.indexCoverageObservations.value === null);
check("missing evidence still creates component audit", missing.evidence.componentAudit.rowCount >= 9 && missing.csv.componentAudit.includes("needs_evidence"));
check("missing crawl content decisions need data", missing.evidence.componentAudit.rows.filter((row) => ["content_uniqueness", "content_schema"].includes(row.component)).every((row) => row.status === "needs_evidence" && row.decision_state === "needs_data"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

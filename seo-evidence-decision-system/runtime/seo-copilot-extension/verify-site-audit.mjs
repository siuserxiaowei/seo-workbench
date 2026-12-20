import { assessPage, buildSiteAuditSnapshot, normalizePage } from "./site-audit.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const normalized = normalizePage({
  URL: "https://example.com/no-title",
  "Status Code": "200",
  Title: "",
  "Meta Description": "",
  Canonical: "https://example.com/no-title",
  H1: "",
  "Word Count": "120",
  Inlinks: "0",
  "In Sitemap": "false"
});

check("normalize page keeps url", normalized.url === "https://example.com/no-title");
check("normalize page parses status", normalized.statusCode === 200);
check("normalize page indexable", normalized.indexable === true);
const unknownFields = normalizePage({ url: "https://example.com/unknown-fields", statusCode: 200, fetchState: "available" });
check("normalize page keeps absent counts unknown", unknownFields.imageCount === null && unknownFields.schemaCount === null && unknownFields.invalidSchemaCount === null && unknownFields.redirectCount === null);
const statusOnly = buildSiteAuditSnapshot({ pages: [{ url: "https://example.com/status-only", statusCode: 200 }] });
check("status-only sparse import cannot receive a page score", statusOnly.pages[0].fetchState === "partial" && statusOnly.pages[0].httpObserved === true && statusOnly.pages[0].bodyObserved === false && statusOnly.summary.averagePageScore === null && statusOnly.summary.needsDataPages === 1);
const unscopedMultipleRows = buildSiteAuditSnapshot({ pages: [
  { url: "https://example.com/unscoped-a", statusCode: 200, htmlBytes: 100, title: "A", h1: "A" },
  { url: "https://example.com/unscoped-b", statusCode: 200, htmlBytes: 100, title: "B", h1: "B" }
] });
check("multiple rows without crawl coverage cannot publish site average", unscopedMultipleRows.pageAssessments.every((row) => row.score != null) && unscopedMultipleRows.summary.averagePageScore === null);
const blankBodyColumns = buildSiteAuditSnapshot({ pages: [{
  url: "https://example.com/blank-columns",
  statusCode: 200,
  fetchState: "available",
  title: "   ",
  description: "",
  canonical: null,
  h1: "\t",
  h1Count: "",
  wordCount: "",
  htmlBytes: ""
}] });
check("blank body columns do not invent observed body evidence", blankBodyColumns.pages[0].fetchState === "partial" && blankBodyColumns.pages[0].bodyObserved === false && blankBodyColumns.pages[0].indexable === null && blankBodyColumns.summary.averagePageScore === null);
const explicitZeroBody = normalizePage({ url: "https://example.com/empty-document", statusCode: 200, htmlBytes: 0, wordCount: 0, h1Count: 0 });
check("explicit numeric zero is observed body evidence", explicitZeroBody.bodyObserved === true && explicitZeroBody.fetchState === "available" && explicitZeroBody.htmlBytes === 0 && explicitZeroBody.wordCount === 0);
const explicitStringZeroBody = normalizePage({ url: "https://example.com/string-zero", statusCode: 200, htmlBytes: "0", wordCount: "0", h1Count: "0" });
check("explicit string zero is observed body evidence", explicitStringZeroBody.bodyObserved === true && explicitStringZeroBody.fetchState === "available" && explicitStringZeroBody.htmlBytes === 0 && explicitStringZeroBody.wordCount === 0);
const negativeSentinelBody = normalizePage({ url: "https://example.com/sentinel", statusCode: 200, htmlBytes: -1, wordCount: "-1", h1Count: -1 });
check("negative numeric sentinels do not invent body evidence", negativeSentinelBody.bodyObserved === false && negativeSentinelBody.fetchState === "partial");

const snapshot = buildSiteAuditSnapshot({
  site: "example.com",
  host: "example.com",
  crawlCoverage: { evidenceStatus: "available", graphEvidenceStatus: "available", requestedMaxPages: 25, crawledPages: 7, discoveredUrls: 7, availablePages: 7, unavailablePages: 0 },
  sitemapEvidence: { status: "available", httpStatus: 200, returnedUrls: 7, truncated: false, urls: ["https://example.com/no-title"] },
  pages: [
    normalized,
    {
      url: "https://example.com/old",
      statusCode: 404,
      title: "Old page",
      canonical: "https://example.com/old",
      h1: "Old page",
      inSitemap: true
    },
    {
      url: "https://example.com/noindex",
      statusCode: 200,
      title: "Noindex page",
      canonical: "https://example.com/noindex",
      robots: "noindex, follow",
      h1: "Noindex page",
      inSitemap: true
    },
    {
      url: "https://example.com/canonical-wrong",
      statusCode: 200,
      title: "Canonical wrong page",
      canonical: "https://example.com/other",
      h1: "Canonical wrong page",
      inSitemap: true
    },
    {
      url: "https://example.com/duplicate-a",
      statusCode: 200,
      title: "Duplicate SEO Page",
      description: "Duplicate description for two pages.",
      canonical: "https://example.com/duplicate-a",
      h1: "Duplicate A",
      h1Count: 2,
      imageCount: 3,
      missingAlt: 2,
      missingImageSize: 1,
      schemaCount: 2,
      invalidSchemaCount: 1,
      mixedContentCount: 1,
      inSitemap: true
    },
    {
      url: "https://example.com/duplicate-b",
      statusCode: 200,
      title: "Duplicate SEO Page",
      description: "Duplicate description for two pages.",
      canonical: "https://example.com/duplicate-b",
      h1: "Duplicate B",
      h1Count: 1,
      inSitemap: true
    },
    {
      url: "https://example.com/link-source",
      statusCode: 200,
      title: "Internal Link Source",
      description: "Page with broken and redirecting internal links.",
      canonical: "https://example.com/link-source",
      h1: "Internal Link Source",
      inSitemap: true,
      outlinkIssues: [
        { type: "broken_link", targetUrl: "https://example.com/missing", statusCode: 404 },
        { type: "redirect_chain", targetUrl: "https://example.com/old", finalUrl: "https://example.com/final", redirectCount: 2 }
      ],
      hreflangReturnIssues: [
        { sourceUrl: "https://example.com/en/page", targetUrl: "https://example.com/es/page", lang: "es" }
      ]
    }
  ]
});

check("site audit counts pages", snapshot.pageCount === 7);
check("site audit persists normalized crawl coverage", snapshot.crawlCoverage.evidenceStatus === "available" && snapshot.crawlCoverage.crawledPages === 7 && snapshot.crawlCoverage.discoveredUrls === 7);
check("site audit persists sitemap evidence", snapshot.sitemapEvidence.status === "available" && snapshot.sitemapEvidence.httpStatus === 200 && snapshot.sitemapEvidence.parsedUrlCount === 7 && snapshot.sitemapEvidence.truncated === false);
check("site audit summary carries sitemap evidence", snapshot.summary.sitemapEvidence.status === "available" && snapshot.summary.sitemapEvidence.parsedUrlCount === 7);
check("site audit separates observed and unknown indexability", snapshot.summary.knownIndexabilityPages === 6 && snapshot.summary.unknownIndexabilityPages === 1 && snapshot.summary.indexablePages === null && snapshot.summary.observedIndexablePages === 4);
const unavailableSitemapSnapshot = buildSiteAuditSnapshot({
  sitemapEvidence: { status: "unavailable", httpStatus: 500, returnedUrls: 0, truncated: false, urls: [] },
  pages: []
});
check("unavailable sitemap snapshot does not turn unknown counts into zero", unavailableSitemapSnapshot.sitemapEvidence.status === "unavailable" && unavailableSitemapSnapshot.sitemapEvidence.httpStatus === 500 && unavailableSitemapSnapshot.sitemapEvidence.parsedUrlCount === null && unavailableSitemapSnapshot.sitemapEvidence.truncated === null);
const malformedSitemapSnapshot = buildSiteAuditSnapshot({ sitemapEvidence: { status: "healthy", returnedUrls: 0, truncated: false }, pages: [] });
check("unrecognized sitemap status fails closed", malformedSitemapSnapshot.sitemapEvidence.status === "needs_data" && malformedSitemapSnapshot.sitemapEvidence.parsedUrlCount === null && malformedSitemapSnapshot.sitemapEvidence.truncated === null);
const mutableSitemapInput = { status: "partial", returnedUrls: 1, truncated: true, urls: ["https://example.com/a"], children: [{ sitemapUrl: "https://example.com/child.xml", errors: ["child unavailable"] }] };
const immutableSitemapSnapshot = buildSiteAuditSnapshot({ sitemapEvidence: mutableSitemapInput, pages: [] });
mutableSitemapInput.urls[0] = "https://example.com/mutated";
mutableSitemapInput.children[0].errors[0] = "mutated";
check("site audit snapshot owns sitemap evidence copy", immutableSitemapSnapshot.sitemapEvidence.urls[0] === "https://example.com/a" && immutableSitemapSnapshot.sitemapEvidence.children[0].errors[0] === "child unavailable");
check("site audit creates issues", snapshot.issueCount >= 19);
check("site audit creates page assessments", snapshot.pageAssessments.length === snapshot.pageCount);
check("site audit withholds aggregate scores when a response needs review", snapshot.summary.averagePageScore === null && snapshot.pageAssessments.some(row => row.score > 0));
check("site audit counts reviews separately from confirmed blockers", snapshot.summary.needsDataPages === 3 && snapshot.summary.weakOrBlockedPages === 0);
check("site audit summarizes top page risks", snapshot.summary.topPageRisks.some((row) => row.risk === "HTTP 404 page"));
check("single observations only create guarded manual reviews", snapshot.tasks.length > 0 && snapshot.tasks.every(t => t.priority === "P2" && t.automationPermission === "propose" && t.applyApprovalRequired && t.publishApprovalRequired && !t.outcomeEligible));
check("site audit creates internal link task", snapshot.tasks.some((task) => task.category === "internal_link"));
check("site audit detects duplicate title", snapshot.issues.some((issue) => issue.title === "Duplicate title" && issue.category === "duplicate_content"));
check("site audit detects duplicate description", snapshot.issues.some((issue) => issue.title === "Duplicate meta description"));
check("site audit keeps multiple h1 as P2 review", snapshot.issues.some((issue) => issue.title === "Multiple H1 review" && issue.priority === "P2"));
check("site audit detects image alt", snapshot.issues.some((issue) => issue.title === "Images missing alt text"));
check("site audit detects invalid schema", snapshot.issues.some((issue) => issue.category === "structured_data"));
check("site audit detects mixed content", snapshot.issues.some((issue) => issue.category === "https"));
check("site audit detects broken link", snapshot.issues.some((issue) => issue.title.includes("Broken internal link")));
check("site audit detects redirect chain", snapshot.issues.some((issue) => issue.title.includes("redirect chain")));
check("site audit detects hreflang return issue", snapshot.issues.some((issue) => issue.category === "international_seo"));
check("site audit records HTTP evidence without escalations", snapshot.issues.some(i => i.title === "HTTP 404 page") && snapshot.issues.every(i => i.priority === "P2"));
check("site audit tasks require proof", snapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing"));
check("contextual indexability and schema observations stay P2", snapshot.issues.filter((issue) => ["indexability", "canonical", "structured_data", "sitemap"].includes(issue.category)).every((issue) => issue.priority === "P2"));

const weakAssessment = snapshot.pageAssessments.find((row) => row.url === "https://example.com/no-title");
check("page assessment does not make metadata a blocker", weakAssessment.grade !== "blocked" && weakAssessment.blockers.length === 0 && snapshot.issues.filter((issue) => issue.url === weakAssessment.url && ["snippet", "canonical", "content"].includes(issue.category)).every((issue) => issue.priority === "P2"));
check("page assessment includes intent and architecture dimensions", weakAssessment.dimensions.some((row) => row.id === "intent_focus") && weakAssessment.dimensions.some((row) => row.id === "architecture"));
check("page assessment returns guarded next actions", weakAssessment.nextActions.some((action) => action.includes("snippet") || action.includes("UX Guard")));

const blockedAssessment = snapshot.pageAssessments.find((row) => row.url === "https://example.com/old");
check("single HTTP 404 stays visible for review without a health grade", blockedAssessment.grade === "manual_review" && blockedAssessment.score === null && blockedAssessment.primaryRisk === "HTTP 404 page" && !blockedAssessment.blockers.length);

const schemaAssessment = snapshot.pageAssessments.find((row) => row.url === "https://example.com/duplicate-a");
check("page assessment scores invalid schema", schemaAssessment.dimensions.some((row) => row.id === "structured_data" && row.status === "needs-work"));

const weakButIndexableAssessment = assessPage({
  url: "https://example.com/thin-orphan",
  statusCode: 200,
  title: "SEO Audit Guide",
  description: "",
  canonical: "https://example.com/thin-orphan",
  h1: "Marketing Notes",
  h1Count: 1,
  wordCount: 80,
  depth: 5,
  inlinks: 0,
  inSitemap: false,
  schemaCount: 0,
  invalidSchemaCount: 1,
  missingAlt: 5,
  missingImageSize: 3,
  indexable: true
}, []);
check("page assessment keeps heuristic-heavy indexable page non-blocking", weakButIndexableAssessment.score > 0 && !weakButIndexableAssessment.blockers.length);
check("page assessment keeps orphan risk unknown without complete graph evidence", weakButIndexableAssessment.dimensions.some((row) => row.id === "architecture" && row.status === "needs_data" && row.evidenceStatus === "needs_data"));

const completeGraphAssessment = assessPage({
  ...weakButIndexableAssessment,
  url: "https://example.com/complete-graph-orphan",
  statusCode: 200,
  fetchState: "available",
  graphEvidenceStatus: "available",
  inlinks: 0,
  depth: 5,
  indexable: true
}, []);
check("complete graph can score observed zero inlinks", completeGraphAssessment.dimensions.some((row) => row.id === "architecture" && row.status === "blocked" && row.evidenceStatus === "available"));

const partialGraphSnapshot = buildSiteAuditSnapshot({
  crawlCoverage: { evidenceStatus: "partial", graphEvidenceStatus: "partial", crawledPages: 1, discoveredUrls: 2, availablePages: 1, unavailablePages: 0 },
  pages: [{
    url: "https://example.com/partial-orphan",
    fetchState: "available",
    statusCode: 200,
    htmlBytes: 400,
    title: "Observed Partial Graph Page",
    canonical: "https://example.com/partial-orphan",
    h1: "Observed Partial Graph Page",
    h1Count: 1,
    wordCount: 40,
    depth: 9,
    inlinks: 0,
    inSitemap: true
  }]
});
const partialArchitecture = partialGraphSnapshot.pageAssessments[0].dimensions.find((row) => row.id === "architecture");
check("partial graph cannot create orphan candidate", !partialGraphSnapshot.issues.some((issue) => issue.title === "Orphan page candidate"));
check("partial graph does not penalize zero inlinks or depth", partialArchitecture.score === null && partialArchitecture.status === "needs_data" && partialArchitecture.evidenceStatus === "partial");
check("partial crawl cannot publish whole-site average score", partialGraphSnapshot.pageAssessments[0].score != null && partialGraphSnapshot.summary.averagePageScore === null);

const legacyCoverageWithoutGraph = buildSiteAuditSnapshot({
  crawlCoverage: { evidenceStatus: "available", crawledPages: 1, discoveredUrls: 1, availablePages: 1, unavailablePages: 0 },
  pages: [{
    url: "https://example.com/legacy-zero-inlinks",
    statusCode: 200,
    htmlBytes: 300,
    title: "Legacy Coverage",
    canonical: "https://example.com/legacy-zero-inlinks",
    h1: "Legacy Coverage",
    inlinks: 0
  }]
});
check("legacy page coverage cannot imply complete graph coverage", legacyCoverageWithoutGraph.crawlCoverage.graphEvidenceStatus === "needs_data" && !legacyCoverageWithoutGraph.issues.some((issue) => issue.title === "Orphan page candidate") && legacyCoverageWithoutGraph.pageAssessments[0].dimensions.find((row) => row.id === "architecture").status === "needs_data");

const strongAssessment = assessPage({
  url: "https://example.com/good",
  statusCode: 200,
  title: "Technical SEO Audit Services",
  description: "Find crawl, indexation, and on-page issues with a focused technical SEO audit.",
  canonical: "https://example.com/good",
  h1: "Technical SEO Audit Services",
  h1Count: 1,
  wordCount: 1200,
  depth: 2,
  inlinks: 12,
  inSitemap: true,
  schemaCount: 1,
  indexable: true
}, []);
check("page assessment marks strong clean pages", strongAssessment.grade === "strong" && strongAssessment.score >= 85);

const unavailableSnapshot = buildSiteAuditSnapshot({ pages: [{ url: "https://example.com/unavailable", fetchState: "unavailable", error: "timeout" }] });
check("unavailable-only summary keeps average score unknown", unavailableSnapshot.summary.averagePageScore === null && unavailableSnapshot.summary.needsDataPages === 1 && unavailableSnapshot.tasks.length === 0 && unavailableSnapshot.issues[0].priority === "P2");
check("unavailable summary separates unknown indexability", unavailableSnapshot.summary.indexablePages === null && unavailableSnapshot.summary.observedIndexablePages === null && unavailableSnapshot.summary.knownIndexabilityPages === 0 && unavailableSnapshot.summary.unknownIndexabilityPages === 1);
check("import without crawl coverage stays needs data", unavailableSnapshot.crawlCoverage.evidenceStatus === "needs_data" && unavailableSnapshot.crawlCoverage.crawledPages === null);

const urlOnlyImport = buildSiteAuditSnapshot({ pages: [{ url: "https://example.com/url-only" }] });
check("url-only import cannot become a scored healthy page", urlOnlyImport.pages[0].fetchState === "unavailable" && urlOnlyImport.pages[0].indexable === null && urlOnlyImport.summary.averagePageScore === null && urlOnlyImport.summary.needsDataPages === 1);

const unknownBooleanImport = normalizePage({ url: "https://example.com/unknown-sitemap", fetchState: "available", statusCode: 200, inSitemap: "unknown" });
check("unrecognized sitemap boolean remains unknown", unknownBooleanImport.inSitemap === null);

const contextualOnlyAssessment = assessPage({
  url: "https://example.com/contextual-only",
  statusCode: 200,
  title: "",
  description: "",
  canonical: "",
  h1: "",
  h1Count: 0,
  wordCount: 40,
  inlinks: 3,
  inSitemap: true,
  schemaCount: 0,
  invalidSchemaCount: 0,
  missingAlt: 0,
  missingImageSize: 0,
  indexable: true
}, []);
check("metadata heading word count and schema absence do not make a page blocked", contextualOnlyAssessment.grade !== "blocked" && contextualOnlyAssessment.blockers.length === 0 && contextualOnlyAssessment.score >= 70);

const legacyUnknownRendering = buildSiteAuditSnapshot({
  site: "legacy.example",
  host: "legacy.example",
  pages: [{ url: "https://legacy.example/", statusCode: 200, fetchState: "available", httpObserved: true, bodyObserved: true, title: "Legacy page" }]
});
check("legacy audit without rendering declaration stays needs data", legacyUnknownRendering.renderingCoverage.requested === null
  && legacyUnknownRendering.renderingCoverage.evidenceStatus === "needs_data"
  && legacyUnknownRendering.renderingCoverage.attemptedPages === null);

const explicitUnrequestedRendering = buildSiteAuditSnapshot({
  site: "raw.example",
  host: "raw.example",
  renderingCoverage: { requested: false, evidenceStatus: "not_requested" },
  pages: [{ url: "https://raw.example/", statusCode: 200, fetchState: "available", httpObserved: true, bodyObserved: true, title: "Raw page" }]
});
check("explicitly unrequested rendering is distinct from unknown", explicitUnrequestedRendering.renderingCoverage.requested === false
  && explicitUnrequestedRendering.renderingCoverage.evidenceStatus === "not_requested"
  && explicitUnrequestedRendering.renderingCoverage.availablePages === null);


const basePage = { url: "https://example.com/tool", statusCode: 200, title: "Example tool for everyday use", description: "Use our tool.", canonical: "/tool", h1: "Tool", h1Count: 1, wordCount: 500 };
const observe = patch => buildSiteAuditSnapshot({ pages: [{ ...basePage, ...patch }] });
const complete = observe({});
check("relative self-canonical resolves against document", complete.pages[0].indexable === true && complete.summary.averagePageScore > 0);
for (const patch of [{ title: "工具" }, { title: "Long title ".repeat(15) }, { h1Count: 4 }, { wordCount: 5 }]) {
  const sample = observe(patch);
  check("title length, H1 count and word count cannot lower scores " + Object.keys(patch)[0], sample.summary.averagePageScore === complete.summary.averagePageScore && !sample.tasks.length);
}
for (const statusCode of [301, 302, 303, 307, 308, 400, 403, 404, 410, 429, 500, 503]) {
  const sample = observe({ statusCode });
  check("preserve one response without emergency repair " + statusCode, sample.summary.averagePageScore === null && sample.issues.some(i => i.title.includes(String(statusCode))) && sample.issues.every(i => i.priority === "P2") && sample.tasks.every(t => t.automationPermission === "propose" && t.priority === "P2"));
}
for (const patch of [{ statusCode: 0 }, { statusCode: 304 }, { statusCode: 429 }, { statusCode: 503 }, { indexable: null }, { crawlAllowed: false }, { robotsBlocked: true }, { canonical: "/tool/" }, { httpCanonical: "/other" }, { canonicalCount: 2 }, { xRobotsTag: "otherbot: noindex" }]) {
  const sample = observe(patch);
  check("withhold judgment " + JSON.stringify(patch), sample.pages[0].indexable === null && sample.summary.averagePageScore === null && !sample.issues.some(i => i.category === "redirect"));
}
for (const patch of [{ robots: "none" }, { xRobotsTag: "NOINDEX" }, { headers: { "x-robots-tag": "noindex, follow" } }]) {
  const sample = observe(patch);
  check("retain general exclusion as evidence only " + JSON.stringify(patch), sample.pages[0].indexable === false && sample.summary.averagePageScore === null && sample.issues.some(i => i.category === "indexability") && !sample.tasks.length);
}
check("standalone assessment requires an observed response", assessPage({ url: basePage.url, indexable: true }).score === null);
check("unobserved status cannot become an HTTP count", observe({ httpObserved: false }).summary.statusCounts.unknown === 1);
check("header casing is preserved", observe({ headers: { "X-Robots-Tag": "noindex" } }).pages[0].indexable === false);
const sparseError = buildSiteAuditSnapshot({ pages: [{ url: basePage.url, statusCode: 503 }] });
check("HTTP-only evidence remains visible when the body is missing", sparseError.issues.some(i => i.title.includes("503")) && sparseError.pages[0].indexable === null);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

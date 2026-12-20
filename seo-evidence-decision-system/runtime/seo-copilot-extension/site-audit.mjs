import {
  buildRenderTruth,
  normalizeRenderComparison as normalizeTruthComparison,
  normalizeRenderEvidence
} from "./render-truth.mjs";

function buildSiteAuditSnapshot(input = {}) {
  const evidenceOrigin = input.evidenceOrigin === "local_runtime" || input.evidenceOrigin === "verified_fixture"
    ? input.evidenceOrigin
    : "imported_unverified";
  const normalizedPages = normalizePages(input.pages || input.rows || [], { evidenceOrigin });
  const crawlCoverage = normalizeCrawlCoverage(input.crawlCoverage || input.crawl || {}, normalizedPages);
  const graphEvidenceStatus = crawlCoverage.graphEvidenceStatus;
  const pages = normalizedPages.map((page) => ({
    ...page,
    graphEvidenceStatus: normalizeEvidenceStatus(page.graphEvidenceStatus) || graphEvidenceStatus
  }));
  const sitemapEvidence = normalizeSitemapEvidence(input.sitemapEvidence || input.crawl && input.crawl.sitemapEvidence);
  const renderingCoverage = normalizeRenderingCoverage(input.renderingCoverage || input.crawl && input.crawl.renderingCoverage, pages);
  const issues = [
    ...pages.flatMap((page) => auditPage(page)),
    ...auditPageSet(pages)
  ];
  const pageAssessments = buildPageAssessments(pages, issues);
  const tasks = buildTasksFromSiteIssues(issues, input);
  const summary = summarizeSiteAudit(pages, issues, tasks, pageAssessments, crawlCoverage, renderingCoverage);
  return {
    id: input.id || `site_audit_${Date.now()}`,
    createdAt: input.createdAt || new Date().toISOString(),
    site: String(input.site || input.host || ""),
    host: normalizeHost(input.host || input.site || ""),
    evidenceOrigin,
    pageCount: pages.length,
    issueCount: issues.length,
    taskCount: tasks.length,
    crawlCoverage,
    renderingCoverage,
    sitemapEvidence,
    pages,
    issues,
    pageAssessments,
    tasks,
    summary: { ...summary, sitemapEvidence, renderingCoverage }
  };
}

function normalizeCrawlCoverage(value = {}, pages = []) {
  const declared = stringValue(value.evidenceStatus).toLowerCase();
  const graphDeclared = normalizeEvidenceStatus(value.graphEvidenceStatus || value.graphStatus || value.linkGraphEvidenceStatus);
  return {
    evidenceStatus: ["available", "partial", "unavailable"].includes(declared) ? declared : "needs_data",
    graphEvidenceStatus: graphDeclared || "needs_data",
    rawGraphEvidenceStatus: normalizeEvidenceStatus(value.rawGraphEvidenceStatus) || "needs_data",
    renderedGraphEvidenceStatus: normalizeRenderingStatus(value.renderedGraphEvidenceStatus),
    requestedMaxPages: nonNegativeNumberOrNull(value.requestedMaxPages),
    crawledPages: nonNegativeNumberOrNull(value.crawledPages),
    discoveredUrls: nonNegativeNumberOrNull(value.discoveredUrls),
    availablePages: nonNegativeNumberOrNull(value.availablePages),
    partialPages: nonNegativeNumberOrNull(value.partialPages),
    unavailablePages: nonNegativeNumberOrNull(value.unavailablePages),
    pageRows: pages.length
  };
}

function normalizeRenderingCoverage(value = {}, pages = []) {
  const status = stringValue(value.evidenceStatus).toLowerCase();
  const renderedRows = pages.filter((page) => page.renderedEvidence && ["available", "partial"].includes(page.renderedEvidence.captureState));
  const requestKnown = typeof value.requested === "boolean";
  const requested = requestKnown ? value.requested : null;
  return {
    requested,
    evidenceStatus: ["available", "partial", "unavailable", "not_requested", "needs_data"].includes(status)
      ? status
      : requested === true ? "unavailable" : requested === false ? "not_requested" : "needs_data",
    requestedMaxPages: nonNegativeNumberOrNull(value.requestedMaxPages),
    attemptedPages: nonNegativeNumberOrNull(value.attemptedPages),
    availablePages: nonNegativeNumberOrNull(value.availablePages),
    partialPages: nonNegativeNumberOrNull(value.partialPages),
    unavailablePages: nonNegativeNumberOrNull(value.unavailablePages),
    notAttemptedPages: nonNegativeNumberOrNull(value.notAttemptedPages),
    observedDeltaPages: nonNegativeNumberOrNull(value.observedDeltaPages),
    noObservedDeltaPages: nonNegativeNumberOrNull(value.noObservedDeltaPages),
    renderedPageRows: renderedRows.length,
    strongestPermittedConclusion: stringValue(value.strongestPermittedConclusion) || "No target-page JavaScript-rendered DOM evidence is available.",
    boundary: stringValue(value.boundary) || "Missing rendered evidence cannot support a JavaScript rendering or Google indexing conclusion."
  };
}

function normalizePages(rows, options = {}) {
  return rows.map((row) => normalizePage(row, options)).filter((page) => page.url);
}

// These are response-level observations, not Google's selected canonical or
// proof of indexing. Callers replaying audits must preserve unknown values.
function visibilitySignals(page, fromDocument = false) {
  const rawStatus = String(page.statusCode ?? "").trim();
  const status = /^[2-5]\d{2}$/.test(rawStatus) && triStateBoolean(page.httpObserved) !== false ? Number(rawStatus) : null;
  const redirect = [301, 302, 303, 307, 308].includes(status);
  const rendered = page.renderTruth?.canOverrideRaw === true ? page.renderedEvidence?.snapshot : null;
  const directives = [page.robots, page.metaRobots, page.xRobotsTag, page.headers?.["x-robots-tag"], page.headers?.["X-Robots-Tag"], rendered?.robots]
    .map(stringValue).filter(Boolean);
  const excludes = token => /(?:^|[,\s])(?:noindex|none)(?=$|[,\s])/i.test(token);
  // A scoped HTTP rule may apply to a different bot. Keep it for review.
  const scoped = token => /(?:^|,)\s*[\w*-]+\s*:\s*(?![\d-])/i.test(token)
    && !/^(?:max-snippet|max-video-preview|max-image-preview|unavailable_after)\s*:/i.test(token);
  const noindex = page.noindex === true || page.hasNoindex === true || directives.some(t => !scoped(t) && excludes(t));
  const scopedNoindex = page.scopedNoindex === true || directives.some(t => scoped(t) && excludes(t.replace(/:/g, " ")));
  const crawlRestricted = page.crawlRestricted === true || triStateBoolean(page.crawlAllowed) === false
    || triStateBoolean(page.robotsBlocked) === true || triStateBoolean(page.blockedByRobots) === true;
  const differentCanonical = [page.canonical, page.httpCanonical, page.userCanonical, page.googleCanonical, rendered?.canonical]
    .some(candidate => candidate && normalizeUrl(candidate, page.url) !== normalizeUrl(page.url));
  const ambiguousCanonical = page.canonicalReview === true || differentCanonical || page.canonicalCount > 1 || rendered?.canonicalCount > 1;
  const incomplete = (page.fetchState && page.fetchState !== "available") || page.bodyObserved === false || !!page.error;
  let indexable = null;
  if (!incomplete && status != null && !crawlRestricted) {
    if (redirect || status === 204 || (status >= 400 && status < 500 && status !== 429)) indexable = false;
    else if (status === 200) {
      if (noindex) indexable = false;
      else if (!scopedNoindex && !ambiguousCanonical) {
        if (typeof page.indexable === "boolean") indexable = page.indexable;
        else if (fromDocument && !Object.hasOwn(page, "indexable")) indexable = true;
      }
    }
  }
  return { status, redirect, noindex, scopedNoindex, crawlRestricted, differentCanonical, ambiguousCanonical, indexable };
}

// A crawler cannot verify business intent, affected scope or production
// reproducibility. Preserve an investigation but never issue a repair order.
function reviewTaskFields() {
  return {
    priority: "P2", priorityScore: 50, priorityCeiling: "P2",
    automationPermission: "propose", reviewStatus: "manual_review",
    allowNewPages: false, implementationTemplateEligible: false, outcomeEligible: false,
    uxGuardRequired: true, applyApprovalRequired: true, publishApprovalRequired: true,
    causalClaimAllowed: false
  };
}

function normalizePage(row, options = {}) {
  const declaredFetchState = stringValue(readAny(row, ["fetchState", "evidenceStatus", "crawlState"])).toLowerCase();
  const rawStatus = stringValue(readAny(row, ["statusCode", "status", "httpStatus", "Status Code"]));
  const statusCode = /^[2-5]\d{2}$/.test(rawStatus) ? Number(rawStatus) : null;
  const httpObserved = statusCode != null && triStateBoolean(readAny(row, ["httpObserved", "http_observed"])) !== false;
  const bodyObserved = triStateBoolean(readAny(row, ["bodyObserved", "body_observed"])) ?? hasObservedFieldValue(row, [
    "title", "Title", "description", "metaDescription", "Meta Description", "canonical", "Canonical",
    "robots", "metaRobots", "Meta Robots", "h1", "H1", "h1Text", "h1Count", "H1 Count", "h1_count",
    "wordCount", "words", "Word Count", "htmlBytes", "html_size", "HTML Bytes", "HTML Size"
  ]);
  const inferredFetchState = row.error || row.crawl_error || !httpObserved && !bodyObserved
    ? "unavailable"
    : httpObserved && statusCode != null && bodyObserved
      ? "available"
      : "partial";
  const fetchState = declaredFetchState === "unavailable"
    ? "unavailable"
    : declaredFetchState === "partial"
      ? "partial"
      : inferredFetchState;
  const title = stringValue(readAny(row, ["title", "Title"]));
  const description = stringValue(readAny(row, ["description", "metaDescription", "Meta Description"]));
  const canonical = stringValue(readAny(row, ["canonical", "Canonical"]));
  const robots = stringValue(readAny(row, ["robots", "metaRobots", "Meta Robots"]));
  const h1 = stringValue(readAny(row, ["h1", "H1", "h1Text"]));
  const h1Count = nullableNumberValue(readAny(row, ["h1Count", "H1 Count", "h1_count"]));
  const headingCount = nullableNumberValue(readAny(row, ["headingCount", "Heading Count", "heading_count"]));
  const wordCount = nullableNumberValue(readAny(row, ["wordCount", "words", "Word Count"]));
  const contentCharacterCount = nullableNumberValue(readAny(row, ["contentCharacterCount", "content_character_count"]));
  const contentFingerprint = stringValue(readAny(row, ["contentFingerprint", "content_fingerprint"])) || null;
  const htmlBytes = nullableNumberValue(readAny(row, ["htmlBytes", "html_size", "HTML Bytes", "HTML Size"]));
  const depth = nullableNumberValue(readAny(row, ["depth", "crawlDepth", "Crawl Depth"]));
  const inlinks = nullableNumberValue(readAny(row, ["inlinks", "internalInlinks", "Inlinks"]));
  const outlinks = nullableNumberValue(readAny(row, ["outlinks", "outlinkCount", "Outlinks"]));
  const sitemap = booleanValue(readAny(row, ["inSitemap", "sitemap", "In Sitemap"]));
  const url = stringValue(readAny(row, ["url", "URL", "address", "Address"]));
  const canonicalCount = nullableNumberValue(readAny(row, ["canonicalCount", "Canonical Count", "canonicals"]));
  const imageCount = nullableNumberValue(readAny(row, ["imageCount", "Images", "Total Images"]));
  const missingAlt = nullableNumberValue(readAny(row, ["missingAlt", "Missing Alt", "Images Missing Alt"]));
  const missingImageSize = nullableNumberValue(readAny(row, ["missingImageSize", "Missing Image Size", "Images Missing Size"]));
  const schemaCount = nullableNumberValue(readAny(row, ["schemaCount", "Schema Count", "Structured Data Count"]));
  const schemaTypes = Array.isArray(row.schemaTypes) ? row.schemaTypes : stringValue(readAny(row, ["schemaTypes", "Schema Types"])).split(/[|,]/).map((item) => item.trim()).filter(Boolean);
  const invalidSchemaCount = nullableNumberValue(readAny(row, ["invalidSchemaCount", "Invalid Schema Count", "Structured Data Errors"]));
  const mixedContentCount = nullableNumberValue(readAny(row, ["mixedContentCount", "Mixed Content Count", "HTTP Resources"]));
  const redirectCount = nullableNumberValue(readAny(row, ["redirectCount", "Redirect Count", "Redirects"]));
  const redirectChain = Array.isArray(row.redirectChain) ? row.redirectChain : [];
  const outlinkIssues = Array.isArray(row.outlinkIssues) ? row.outlinkIssues : [];
  const hreflangs = Array.isArray(row.hreflangs) ? row.hreflangs : [];
  const hreflangReturnIssues = Array.isArray(row.hreflangReturnIssues) ? row.hreflangReturnIssues : [];
  const renderedEvidence = normalizeRenderedEvidence(row.renderedEvidence || row.rendered_evidence, options);
  const renderComparison = normalizeRenderComparison(row.renderComparison || row.render_comparison);
  const page = {
    url,
    requestedUrl: stringValue(readAny(row, ["requestedUrl", "requested_url"])) || url,
    fetchState,
    httpObserved,
    bodyObserved,
    error: stringValue(readAny(row, ["error", "crawl_error"])),
    links: Array.isArray(row.links) ? row.links : [],
    linkDetails: Array.isArray(row.linkDetails) ? row.linkDetails : [],
    linkDiscovery: Array.isArray(row.linkDiscovery) ? structuredCloneValue(row.linkDiscovery) : [],
    inlinkSources: Array.isArray(row.inlinkSources) ? row.inlinkSources : [],
    statusCode: httpObserved ? statusCode : null,
    title,
    description,
    canonical,
    canonicalCount,
    robots,
    metaRobots: stringValue(row.metaRobots),
    xRobotsTag: stringValue(readAny(row, ["xRobotsTag", "X-Robots-Tag"]) || row.headers?.["x-robots-tag"] || row.headers?.["X-Robots-Tag"]),
    httpCanonical: stringValue(row.httpCanonical),
    crawlAllowed: triStateBoolean(readAny(row, ["crawlAllowed", "Crawl Allowed"])),
    robotsBlocked: triStateBoolean(readAny(row, ["robotsBlocked", "blockedByRobots"])),
    noindex: triStateBoolean(row.noindex),
    ...(Object.hasOwn(row, "indexable") ? { indexable: triStateBoolean(row.indexable) } : {}),
    h1,
    h1Count: h1Count == null ? (fetchState === "available" && h1 ? 1 : null) : h1Count,
    headingCount,
    wordCount,
    contentCharacterCount,
    contentFingerprint,
    htmlBytes,
    depth,
    inlinks,
    outlinks,
    inSitemap: sitemap,
    graphEvidenceStatus: normalizeEvidenceStatus(readAny(row, ["graphEvidenceStatus", "graph_evidence_status", "linkGraphEvidenceStatus"])),
    imageCount,
    missingAlt,
    missingImageSize,
    schemaCount,
    schemaTypes,
    invalidSchemaCount,
    mixedContentCount,
    redirectCount,
    redirectChain,
    outlinkIssues,
    hreflangs,
    hreflangReturnIssues,
    rawHtmlHash: stringValue(readAny(row, ["rawHtmlHash", "raw_html_hash"])) || null,
    renderedEvidence,
    renderComparison
  };
  page.renderTruth = buildRenderTruth({ rawPage: page, renderedEvidence, renderComparison });
  page.renderedEvidence = page.renderTruth.renderedEvidence;
  page.renderComparison = page.renderTruth.comparison;
  page.indexable = visibilitySignals(page, true).indexable;
  return page;
}

function normalizeRenderedEvidence(value, options = {}) {
  return normalizeRenderEvidence(value, options);
}

function normalizeRenderComparison(value) {
  return normalizeTruthComparison(value);
}

function auditPage(page) {
  const issues = [];
  // A partial browser capture can prove fields that were directly observed,
  // but absence in an incomplete DOM is not evidence that the page lacks a
  // title, heading, canonical, schema block, link, or body content. Only a
  // complete capture may replace the raw document for the normal page audit.
  const rendered = page.renderTruth?.canOverrideRaw === true
    ? page.renderedEvidence.snapshot
    : null;
  const observed = rendered ? { ...page, ...rendered } : page;
  const add = (priority, category, title, why, how) => {
    issues.push({
      id: `issue_${hashText(`${page.url}:${title}`)}`,
      url: page.url,
      priority,
      priorityScore: priorityScore(priority),
      category,
      title,
      why,
      how,
      evidence: page
    });
  };
  const visibility = visibilitySignals(page);
  if (visibility.crawlRestricted) add("P2", "indexability", "Crawl restriction review", "The recorded crawl rule limits access for the observed agent. It cannot establish whether a URL is indexed or whether a noindex directive was seen.", "Verify the matched agent, page purpose and intended access with the owner. Keep restricted routes protected.");
  if (page.fetchState === "unavailable") {
    add("P2", "crawl_evidence", "Page fetch unavailable", "The crawler did not observe an HTTP response and page body, so metadata, content, schema, and link fields are unknown rather than zero. A transport failure is not automatically a production outage.", "Check the network, DNS, TLS, authorization, or crawler environment and recrawl. Escalate only when an independent user-facing availability check confirms a production failure and scope.");
    return issues;
  }
  if (visibility.status >= 400) add("P2", "http_status", `HTTP ${visibility.status} page`, "This response is specific to one request. It could reflect a retirement, restricted access or a temporary failure.", "Verify the intended page state, production scope and repeated responses independently. Respect deliberate exclusions and do not assume a replacement URL.");
  if (visibility.redirect) add("P2", "redirect", `Redirecting page ${visibility.status}`, "A redirect can implement an intentional migration or consolidation.", "Check the source, final destination, language, redirect chain and owner's intended route before proposing changes.");
  if (page.redirectCount > 1) add("P2", "redirect", `Redirect chain with ${page.redirectCount} hops`, "A multi-hop path was observed.", "Verify the chain, final response and intended routing before proposing a shorter path.");
  if (visibility.noindex || visibility.scopedNoindex) add("P2", "indexability", "Noindex intent review", "An exclusion directive was observed. Its scope, accessibility to the relevant crawler and page intent must be confirmed.", "Confirm the agent, owner, environment, page role and explicit indexing intent. Keep deliberate exclusions in place.");
  if (page.fetchState === "partial") {
    add("P2", "crawl_evidence", "Page evidence partial", "Only HTTP or body evidence was observed; missing fields remain unknown and the page cannot receive a complete audit score.", "Collect both the current HTTP response and page body/rendered evidence before evaluating metadata, content, schema, links, or page health.");
    return issues;
  }
  if (visibility.status !== 200) {
    if (!visibility.redirect && !(visibility.status >= 400)) add("P2", "crawl_evidence", "Document response needs review", "This observation does not confirm a complete HTTP 200 document.", "Check the request context and collect an unconditional page response before scoring.");
    return issues;
  }
  if (page.renderTruth?.state === "partial") {
    add("P2", "rendering_evidence", "JavaScript render evidence partial", page.renderedEvidence.failureReason || "A rendered DOM was captured with page/runtime errors, so only directly observed fields are usable.", "Review the captured browser diagnostics and repeat the same URL before drawing a rendering conclusion. This observation does not create an automatic remediation task.");
  }
  if (page.renderComparison && page.renderComparison.state === "observed" && page.renderComparison.classification === "observed_render_delta") {
    const additions = page.renderComparison.additions || [];
    const detail = page.renderComparison.changedFields && page.renderComparison.changedFields.length ? page.renderComparison.changedFields.join(", ") : "specific observed SEO fields";
    add("P2", "rendering_evidence", "Observed raw/rendered DOM delta", `The local browser capture differed from fetched HTML in ${detail}. ${additions.length ? `Fields observed only after rendering: ${additions.join(", ")}.` : ""} This is not proof of a Google indexing or ranking problem.`, "Manually review whether user-critical headings, content, canonical, schema, or crawlable links are absent from raw HTML. Any fix stays proposal-only until page role, production reproducibility, and UX impact are verified.");
  }
  if (!observed.title) add("P2", "snippet", "Missing title", "A missing title can reduce clarity, but it is not an access or indexing blocker.", "Confirm the page role and business value, then propose a concise, unique title without changing visible layout.");
  if (observed.title && (observed.title.length < 15 || observed.title.length > 65)) add("P2", "snippet", "Title length review", "Length is a local display heuristic, not a search-engine rule.", "Preview the likely snippet and rewrite only when meaning or user clarity is weak.");
  if (!observed.description) add("P2", "snippet", "Missing meta description", "Search engines may generate snippets from page content; absence alone is not an emergency.", "Add a description only when it improves the page promise for the intended query and page type.");
  if (!observed.canonical && !page.httpCanonical) add("P2", "canonical", "Missing canonical review", "A missing canonical matters mainly when duplicate or variant URLs exist; it is not a blocker by itself.", "Check the duplicate cluster, URL parameters, sitemap, redirects, and external canonical selection before proposing a canonical.");
  if (page.canonicalCount > 1 || observed.canonicalCount > 1) add("P2", "canonical", "Multiple canonical tags review", "Multiple canonical tags are conflicting implementation signals, but business impact and the intended preferred URL still require evidence.", "Verify the rendered/head response, duplicate set, preferred URL, and affected scope before previewing one canonical.");
  if (visibility.differentCanonical) add("P2", "canonical", "Non-self canonical intent review", "A non-self canonical can be intentional for variants, syndication, and duplicate consolidation.", "Verify the duplicate relationship, owner intent, index signals, and destination before proposing any canonical change.");
  if (!observed.h1) add("P2", "content", "Primary heading review", "No H1 was observed, but tag count alone does not establish page quality or search performance.", "Review the rendered heading hierarchy and accessibility; change visible headings only with UX Guard approval.");
  if (observed.h1Count > 1) add("P2", "content", "Multiple H1 review", "Multiple H1 elements are a structure and accessibility review cue, not a universal ranking error.", "Review the rendered outline and change visible headings only when user comprehension or accessibility is harmed.");
  if (observed.wordCount > 0 && observed.wordCount < 250) add("P2", "content", "Content depth review", "Observed word count is a local screening cue and cannot establish quality without page type, language, intent, demand, and corpus context.", "Review task completion, unique value and comparable page-type evidence before proposing any visible copy change.");
  if (page.missingAlt > 0) add("P2", "media", "Images missing alt text", `${page.missingAlt} image(s) are missing alt text.`, "Add descriptive alt text to meaningful images; leave decorative images intentionally empty.");
  if (page.missingImageSize > 0) add("P2", "media", "Images missing size attributes", `${page.missingImageSize} image(s) are missing width/height or size hints.`, "Add width/height or aspect-ratio to reduce layout shift.");
  if (observed.invalidSchemaCount > 0) add("P2", "structured_data", "Invalid structured data review", `${observed.invalidSchemaCount} structured data block(s) could not be parsed.`, "Confirm the page/use-case is eligible and the markup matches visible content before previewing a syntax fix; validate the rendered result without claiming rankings or rich-result display.");
  if (page.mixedContentCount > 0) add("P2", "https", "Mixed content risk", `${page.mixedContentCount} HTTP resource(s) were found on an HTTPS page.`, "Check whether active resources are blocked or upgraded in the browser. Verify user impact and affected scope before proposing changes.");
  (page.outlinkIssues || []).forEach((issue) => {
    if (issue.type === "broken_link") add("P2", "internal_link", `Broken internal link to ${issue.statusCode}`, `This page links to ${issue.targetUrl}, which returned HTTP ${issue.statusCode}.`, "Recheck the source and target, owner intent and user impact before proposing any link change.");
    if (issue.type === "internal_redirect") add("P2", "redirect", "Internal link points to redirect", `This page links to ${issue.targetUrl}, which redirects to ${issue.finalUrl}.`, "Review the intended destination, language and user journey before proposing a shorter link.");
    if (issue.type === "redirect_chain") add("P2", "redirect", "Internal link points to redirect chain", `This page links to ${issue.targetUrl}, which redirects through ${issue.redirectCount} hops.`, "Verify the redirect hops and intended final response before proposing a shorter link.");
  });
  (page.hreflangReturnIssues || []).forEach((issue) => {
    add("P2", "international_seo", "Hreflang missing return tag", `${issue.sourceUrl} links hreflang ${issue.lang || "alternate"} to ${issue.targetUrl}, but the target page does not link back.`, "Confirm both locale equivalents, canonicals and reciprocal annotations before proposing changes.");
  });
  if (page.inSitemap === false && page.indexable) add("P2", "sitemap", "Sitemap inclusion review", "An indexable URL outside the observed sitemap is not automatically important, orphaned, or worthy of indexing.", "Confirm page role, index worthiness, canonical state, internal discovery, owner intent, and sitemap coverage before proposing inclusion.");
  if (page.graphEvidenceStatus === "available" && page.inlinks === 0 && page.indexable) add("P2", "internal_link", "Orphan page candidate", "The complete observed link graph contains no internal edge to this indexable page; this is still a review candidate rather than proof the page is undiscoverable to every crawler or user.", "Review candidate source sentences and navigation cost; any visible link addition requires UX Guard and explicit approval.");
  return issues;
}

function auditPageSet(pages) {
  const issues = [];
  const addDuplicateIssues = (field, category, title, why, how) => {
    const groups = new Map();
    pages.forEach((page) => {
      if (page.fetchState !== "available" || !page.indexable) return;
      const value = stringValue(page[field]).toLowerCase();
      if (!value) return;
      const group = groups.get(value) || [];
      group.push(page);
      groups.set(value, group);
    });
    groups.forEach((group) => {
      if (group.length < 2) return;
      group.forEach((page) => {
        issues.push({
          id: `issue_${hashText(`${page.url}:${title}:${group.length}`)}`,
          url: page.url,
          priority: "P2",
          priorityScore: priorityScore("P2"),
          category,
          title,
          why,
          how,
          evidence: { ...page, duplicateCount: group.length, duplicates: group.map((item) => item.url) }
        });
      });
    });
  };
  addDuplicateIssues("title", "duplicate_content", "Duplicate title", "Indexable pages with the same title compete for the same SERP snippet and make intent unclear.", "Rewrite each title to match its unique page intent.");
  addDuplicateIssues("description", "duplicate_content", "Duplicate meta description", "Duplicate descriptions reduce snippet control and make pages look templated.", "Write unique descriptions based on each page's promise and target intent.");
  return issues;
}

function buildPageAssessments(pages, issues = []) {
  const issuesByUrl = groupBy(issues, "url");
  return pages.map((page) => assessPage(page, issuesByUrl.get(page.url) || []));
}

function assessPage(page, pageIssues = []) {
  const visibilityIssue = pageIssues.find(issue => ["http_status", "redirect", "indexability", "canonical"].includes(issue.category));
  const visibility = visibilitySignals(page);
  const fetchIncomplete = visibility.status === null || page.bodyObserved === false || (page.fetchState && page.fetchState !== "available") || !!page.error;
  if (fetchIncomplete || visibility.crawlRestricted || visibility.noindex || visibility.scopedNoindex
      || visibility.ambiguousCanonical || (page.statusCode != null && visibility.status !== 200)
      || (Object.hasOwn(page, "indexable") && page.indexable !== true)) {
    return {
      url: page.url,
      score: null,
      grade: fetchIncomplete ? "needs_data" : "manual_review",
      primaryRisk: visibilityIssue?.title || (fetchIncomplete ? "Page evidence incomplete" : "Page intent and indexability need review"),
      blockers: [],
      dimensions: [],
      issueCount: pageIssues.length,
      priorityCounts: countBy(pageIssues, "priority"),
      nextActions: [visibilityIssue?.how || "Confirm page purpose and collect reliable HTTP/body evidence before evaluating page quality."]
    };
  }
  const renderRequested = page.renderedEvidence?.requested === true;
  const renderNeedsReview = renderRequested && page.renderTruth?.candidatePass !== true;
  const dimensions = [
    assessRendering(page),
    assessIndexability(page, pageIssues),
    assessSnippet(page, pageIssues),
    assessIntentFocus(page, pageIssues),
    assessContentDepth(page, pageIssues),
    assessArchitecture(page, pageIssues),
    assessTrustAndSafety(page, pageIssues),
    assessExperienceAndMedia(page, pageIssues),
    assessStructuredData(page, pageIssues)
  ];
  const blockers = pageIssues
    .filter((issue) => issue.priority === "P0")
    .map((issue) => issue.title);
  const scoredDimensions = dimensions.filter((item) => item.evidenceStatus === "available");
  const weightedScore = scoredDimensions.reduce((total, item) => total + item.score * item.weight, 0);
  const totalWeight = scoredDimensions.reduce((total, item) => total + item.weight, 0) || 1;
  const score = Math.max(0, Math.min(100, Math.round(weightedScore / totalWeight)));
  const grade = blockers.length > 0
    ? "blocked"
    : renderNeedsReview
      ? page.renderTruth?.state === "partial" ? "manual_review" : "needs_data"
      : score >= 85 ? "strong" : score >= 70 ? "workable" : score >= 50 ? "weak" : "manual_review";
  const primaryRisk = blockers[0] || (renderNeedsReview ? "JavaScript rendering evidence incomplete" : lowestScoringDimension(dimensions).risk);
  const nextActions = buildPageAssessmentActions(page, dimensions, pageIssues);
  return {
    url: page.url,
    score,
    grade,
    primaryRisk,
    blockers,
    dimensions,
    issueCount: pageIssues.length,
    priorityCounts: countBy(pageIssues, "priority"),
    assessmentScope: page.renderTruth?.candidatePass === true ? "raw_plus_validated_rendered" : "raw_static_only",
    nextActions
  };
}

function assessRendering(page) {
  const requested = page.renderedEvidence?.requested;
  if (requested !== true) {
    return assessmentDimension("rendering", "Was a complete local JavaScript-rendered DOM receipt observed?", 100, 0, [], requested === false ? "not_requested" : "needs_data");
  }
  const status = page.renderTruth?.candidatePass === true ? "available" : page.renderTruth?.state === "partial" ? "partial" : "needs_data";
  return assessmentDimension("rendering", "Was a complete local JavaScript-rendered DOM receipt observed?", status === "available" ? 100 : 0, 0, status === "available" ? [] : ["JavaScript rendering evidence incomplete"], status);
}

function assessIndexability(page, issues) {
  const problemTitles = issueTitles(issues, ["http_status", "indexability", "canonical", "sitemap"]);
  // Local eligibility does not establish that a search engine indexed this page.
  return assessmentDimension("indexability", "Does the sampled response allow further review?", 100, 0, problemTitles);
}

function assessSnippet(page, issues) {
  const problemTitles = issueTitles(issues, ["snippet"]);
  let score = 100;
  if (!page.title) score -= 20;
  if (!page.description) score -= 10;
  return assessmentDimension("snippet", "Does the page create a clear search result promise?", score, 2, problemTitles);
}

function assessIntentFocus(page, issues) {
  const problemTitles = issueTitles(issues, ["content", "duplicate_content"]);
  let score = 100;
  if (!page.h1) score -= 10;
  if (issues.some((issue) => issue.category === "duplicate_content")) score -= 10;
  return assessmentDimension("intent_focus", "Do title, H1, and page purpose point at the same search intent?", score, 2, problemTitles);
}

function assessContentDepth(page, issues) {
  const problemTitles = issueTitles(issues, ["content"]);
  return assessmentDimension("content_depth", "Does the content satisfy the intended user task?", 100, 0, problemTitles, "needs_data");
}

function assessArchitecture(page, issues) {
  const problemTitles = issueTitles(issues, ["internal_link", "redirect", "international_seo"]);
  let score = 100;
  const graphEvidenceStatus = normalizeEvidenceStatus(page.graphEvidenceStatus) || "needs_data";
  if (graphEvidenceStatus === "available" && page.inlinks === 0 && page.indexable) score -= 45;
  if (graphEvidenceStatus === "available" && page.depth > 3) score -= 20;
  if (graphEvidenceStatus === "available" && issues.some((issue) => issue.category === "internal_link")) score -= 25;
  if (issues.some((issue) => issue.category === "international_seo")) score -= 20;
  return assessmentDimension(
    "architecture",
    "Can users and crawlers discover this page through clean internal paths?",
    score,
    2,
    problemTitles,
    graphEvidenceStatus
  );
}

function assessTrustAndSafety(page, issues) {
  const problemTitles = issueTitles(issues, ["https", "http_status"]);
  let score = 100;
  if (page.statusCode >= 400) score -= 60;
  if (page.mixedContentCount > 0) score -= 35;
  return assessmentDimension("trust_safety", "Does the page avoid trust, security, and availability problems?", score, 2, problemTitles);
}

function assessExperienceAndMedia(page, issues) {
  const problemTitles = issueTitles(issues, ["media"]);
  let score = 100;
  if (page.missingAlt > 0) score -= Math.min(30, page.missingAlt * 8);
  if (page.missingImageSize > 0) score -= Math.min(25, page.missingImageSize * 10);
  return assessmentDimension("experience_media", "Are media and layout signals accessible and stable?", score, 1, problemTitles);
}

function assessStructuredData(page, issues) {
  const problemTitles = issueTitles(issues, ["structured_data"]);
  let score = 100;
  if (page.invalidSchemaCount > 0) score -= 50;
  return assessmentDimension("structured_data", "When structured data is applicable, is the observed markup valid and consistent with visible content?", score, 1, problemTitles);
}

function assessmentDimension(id, question, score, weight, risks = [], evidenceStatus = "available") {
  const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));
  const normalizedEvidenceStatus = evidenceStatus === "not_requested" ? "not_requested" : normalizeEvidenceStatus(evidenceStatus) || "needs_data";
  return {
    id,
    question,
    score: normalizedEvidenceStatus === "available" ? normalizedScore : null,
    weight,
    evidenceStatus: normalizedEvidenceStatus,
    status: normalizedEvidenceStatus === "available"
      ? normalizedScore >= 85 ? "pass" : normalizedScore >= 70 ? "watch" : normalizedScore >= 50 ? "needs-work" : "blocked"
      : "needs_data",
    risk: risks[0] || (normalizedEvidenceStatus === "available" ? "" : id === "architecture" ? "Internal-link graph coverage is incomplete" : "Insufficient evidence for this dimension")
  };
}

function buildPageAssessmentActions(page, dimensions, issues) {
  const actions = [];
  const sortedDimensions = dimensions.filter(item => item.evidenceStatus === "available" && item.weight > 0).sort((a, b) => a.score - b.score);
  const add = (text) => {
    if (text && !actions.includes(text)) actions.push(text);
  };
  issues
    .filter((issue) => ["P0", "P1"].includes(issue.priority))
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 3)
    .forEach((issue) => add(issue.how));
  sortedDimensions.slice(0, 2).forEach((dimension) => {
    if (dimension.id === "intent_focus") add("Review title, rendered headings, URL, page role, and multi-intent evidence; visible changes require UX Guard and approval.");
    if (dimension.id === "content_depth") add("Review intent, page type, corpus-relative depth, demand, and task completion before proposing visible copy changes.");
    if (dimension.id === "architecture") add("Review candidate source sentences and navigation cost; visible link changes require UX Guard and approval.");
    if (dimension.id === "structured_data") add("Validate JSON-LD in a rendered browser or Rich Results Test before claiming schema is absent.");
    if (dimension.id === "snippet") add("Review current snippet evidence and page intent; preview metadata only when a clearer, non-misleading promise is supported.");
  });
  if (page.indexable && actions.length === 0) add("Keep monitoring impressions, clicks, and ranking changes after the next crawl.");
  return actions.slice(0, 5);
}

function issueTitles(issues, categories) {
  return issues
    .filter((issue) => categories.includes(issue.category))
    .map((issue) => issue.title);
}

function lowestScoringDimension(dimensions) {
  return dimensions.filter(item => item.evidenceStatus === "available" && item.weight > 0).sort((a, b) => a.score - b.score)[0] || { risk: "" };
}

function buildTasksFromSiteIssues(issues, input = {}) {
  const now = new Date().toISOString();
  return issues
    .filter(issue => ["http_status", "https", "internal_link", "international_seo"].includes(issue.category)
      && issue.evidence?.fetchState === "available" && issue.title !== "Orphan page candidate")
    .map((issue, index) => ({
      id: `site_audit_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "site_audit",
      site: String(input.site || input.host || ""),
      host: normalizeHost(input.host || input.site || ""),
      url: issue.url,
      evidenceId: issue.id,
      status: "todo",
      ...reviewTaskFields(),
      category: issue.category,
      title: `Review: ${issue.title}`,
      why: issue.why,
      how: issue.how,
      owner: "",
      dueDate: "",
      evidence: [issue.evidence],
      verificationSteps: [
        "Re-run site audit or page audit for the same URL.",
        "Record whether the observation is reproducible, expected and material to users. Document accepted exclusions.",
        "Attach new audit snapshot id, screenshot, or live response evidence as proof."
      ],
      proof: { required: true, status: "missing", note: "Verified requires a newer audit snapshot or live page evidence." }
    }));
}

function summarizeSiteAudit(pages, issues, tasks, pageAssessments = buildPageAssessments(pages, issues), crawlCoverage = normalizeCrawlCoverage({}, pages), renderingCoverage = normalizeRenderingCoverage({}, pages)) {
  const scoredAssessments = pageAssessments.filter((item) => Number.isFinite(item.score));
  const crawlCoverageComplete = crawlCoverage.evidenceStatus === "available";
  const standaloneAudit = crawlCoverage.evidenceStatus === "needs_data" && crawlCoverage.pageRows === 1;
  const averagePageScore = scoredAssessments.length && scoredAssessments.length === pages.length && (crawlCoverageComplete || standaloneAudit)
    ? Math.round(scoredAssessments.reduce((total, item) => total + item.score, 0) / scoredAssessments.length)
    : null;
  const weakOrBlocked = pageAssessments.filter((item) => ["weak", "blocked"].includes(item.grade)).length;
  const needsDataPages = pageAssessments.filter((item) => ["needs_data", "manual_review"].includes(item.grade)).length;
  const known = pages.filter(page => typeof page.indexable === "boolean").length;
  const observed = known ? pages.filter(page => page.indexable === true).length : null;
  return {
    pages: pages.length,
    indexablePages: known === pages.length ? observed : null,
    observedIndexablePages: observed,
    knownIndexabilityPages: known,
    unknownIndexabilityPages: pages.length - known,
    tasks: tasks.length,
    issueCounts: countBy(issues, "category"),
    priorityCounts: countBy(issues, "priority"),
    statusCounts: countBy(pages, "statusCode"),
    averagePageScore,
    pageGradeCounts: countBy(pageAssessments, "grade"),
    weakOrBlockedPages: weakOrBlocked,
    needsDataPages,
    crawlCoverage,
    renderingCoverage,
    topPageRisks: pageAssessments
      .filter((item) => item.primaryRisk)
      .sort((a, b) => a.score - b.score)
      .slice(0, 5)
      .map((item) => ({ url: item.url, grade: item.grade, score: item.score, risk: item.primaryRisk }))
  };
}

function readAny(row, keys) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
    const normalized = normalizeKey(key);
    const found = Object.keys(row).find((candidate) => normalizeKey(candidate) === normalized);
    if (found) return row[found];
  }
  return "";
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function stringValue(value) {
  return String(value == null ? "" : value).trim();
}

function numberValue(value) {
  const parsed = Number(String(value == null ? "" : value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function nullableNumberValue(value) {
  if (value == null || String(value).trim() === "") return null;
  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function nonNegativeNumberOrNull(value) {
  const number = nullableNumberValue(value);
  return number != null && number >= 0 ? number : null;
}

function booleanValue(value) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (["true", "yes", "y", "1", "in sitemap", "present"].includes(text)) return true;
  if (["false", "no", "n", "0", "missing", "not in sitemap"].includes(text)) return false;
  return null;
}

function triStateBoolean(value) {
  if (typeof value === "boolean") return value;
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (["true", "yes", "y", "1", "observed", "available"].includes(text)) return true;
  if (["false", "no", "n", "0", "unobserved", "unavailable"].includes(text)) return false;
  return null;
}

function hasObservedFieldValue(row, names) {
  return names.some((name) => {
    if (Object.prototype.hasOwnProperty.call(row, name)) return isObservedValue(row[name]);
    const normalized = normalizeKey(name);
    const candidate = Object.keys(row).find((key) => normalizeKey(key) === normalized);
    return candidate ? isObservedValue(row[candidate]) : false;
  });
}

function isObservedValue(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0;
  if (typeof value === "bigint" || typeof value === "boolean") return true;
  if (value == null || String(value).trim() === "") return false;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, "").trim());
    if (Number.isFinite(parsed) && parsed < 0) return false;
  }
  return true;
}

function normalizeEvidenceStatus(value) {
  const status = stringValue(value).toLowerCase();
  return ["available", "partial", "unavailable", "needs_data"].includes(status) ? status : "";
}

function normalizeRenderingStatus(value) {
  const status = stringValue(value).toLowerCase();
  return ["available", "partial", "unavailable", "not_requested", "needs_data"].includes(status) ? status : "needs_data";
}

function normalizeSitemapEvidence(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const declaredStatus = stringValue(value.status).toLowerCase();
  const status = ["available", "partial", "unavailable", "not_requested", "needs_data"].includes(declaredStatus)
    ? declaredStatus
    : "needs_data";
  const parsedUrlCount = ["available", "partial"].includes(status)
    ? nullableNumberValue(value.parsedUrlCount ?? value.returnedUrls)
    : null;
  const truncated = ["available", "partial"].includes(status)
    ? triStateBoolean(value.truncated)
    : null;
  const normalized = {
    ...value,
    status,
    httpStatus: nullableNumberValue(value.httpStatus ?? value.statusCode),
    parsedUrlCount,
    truncated,
    urls: Array.isArray(value.urls) ? [...value.urls] : [],
    errors: Array.isArray(value.errors) ? [...value.errors] : []
  };
  if ("children" in value) normalized.children = Array.isArray(value.children) ? structuredCloneValue(value.children) : [];
  return normalized;
}

function structuredCloneValue(value) {
  if (Array.isArray(value)) return value.map((item) => structuredCloneValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, structuredCloneValue(item)]));
  }
  return value;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrl(value, base) {
  try {
    const parsed = new URL(value, base);
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return String(value || "").replace(/#.*$/, "").replace(/\/$/, "");
  }
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = String(row[field] || "unknown");
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function groupBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = String(row[field] || "");
    const group = acc.get(key) || [];
    group.push(row);
    acc.set(key, group);
    return acc;
  }, new Map());
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  visibilitySignals,
  reviewTaskFields,
  auditPage,
  assessPage,
  buildPageAssessments,
  buildSiteAuditSnapshot,
  buildTasksFromSiteIssues,
  normalizePage,
  normalizePages,
  normalizeCrawlCoverage,
  normalizeRenderingCoverage,
  summarizeSiteAudit
};

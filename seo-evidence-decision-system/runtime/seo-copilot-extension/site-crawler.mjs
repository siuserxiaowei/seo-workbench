import { buildSiteAuditSnapshot } from "./site-audit.mjs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { buildRawRenderedComparison, extractDomSnapshot, renderPageWithJavaScript } from "./javascript-renderer.mjs";
import { evaluateNetworkTargetWithServerPolicy } from "./network-target-policy.mjs";
import { auditRenderEvidence, normalizeRenderEvidence } from "./render-truth.mjs";

async function crawlSite(input = {}, deps = {}) {
  const fetchImpl = deps.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("fetch is not available");
  const startUrl = normalizeAbsoluteUrl(input.startUrl || input.url || "");
  const sitemapUrl = normalizeAbsoluteUrl(input.sitemapUrl || "");
  const explicitUrls = Array.isArray(input.urls) ? input.urls.map((url) => normalizeAbsoluteUrl(url)).filter(Boolean) : [];
  if (!startUrl && !sitemapUrl && !explicitUrls.length) throw new Error("site crawl requires startUrl, sitemapUrl, or urls");
  const host = normalizeHost(input.host || hostFromUrl(startUrl || sitemapUrl || explicitUrls[0]));
  const maxPages = boundedInteger(input.maxPages, 1, 100, 25);
  const sameHostOnly = input.sameHostOnly !== false;
  const requestTimeoutMs = boundedInteger(input.requestTimeoutMs, 1_000, 60_000, 15_000);
  const networkPolicy = buildNetworkPolicy(deps, input);
  const renderJavaScript = input.renderJavaScript === true;
  const renderMaxPages = renderJavaScript ? boundedInteger(input.renderMaxPages, 1, Math.min(maxPages, 25), Math.min(maxPages, 10)) : null;
  const renderer = deps.renderer || renderPageWithJavaScript;
  const queue = [];
  const sitemapEvidence = sitemapUrl
    ? await fetchSitemapEvidence(sitemapUrl, fetchImpl, maxPages, { requestTimeoutMs, networkPolicy })
    : emptySitemapEvidence();
  const sitemapUrls = sitemapEvidence.urls;
  queue.push(...explicitUrls, ...sitemapUrls);
  if (startUrl) queue.unshift(startUrl);
  const seen = new Set();
  const discovered = new Set();
  const seedDiscovered = new Set();
  const rawDiscovered = new Set();
  const renderedDiscovered = new Set();
  const pages = [];
  let renderAttempts = 0;
  const outlinkSources = new Map();
  const observedEdges = new Map();
  const sitemapSet = new Set(sitemapUrls.map(normalizeUrlForSet));
  const sitemapMembershipObserved = sitemapEvidence.status === "available" && sitemapEvidence.truncated === false;
  queue.forEach((url) => {
    const normalized = normalizeAbsoluteUrl(url);
    if (!normalized) return;
    if (sameHostOnly && host && normalizeHost(hostFromUrl(normalized)) !== host) return;
    const key = normalizeUrlForSet(normalized);
    discovered.add(key);
    seedDiscovered.add(key);
  });

  for (let cursor = 0; cursor < queue.length && pages.length < maxPages; cursor += 1) {
    const target = normalizeAbsoluteUrl(queue[cursor]);
    const key = normalizeUrlForSet(target);
    if (!target || seen.has(key)) continue;
    if (sameHostOnly && host && normalizeHost(hostFromUrl(target)) !== host) continue;
    seen.add(key);
    const crawled = await crawlPage(target, fetchImpl, { requestTimeoutMs, networkPolicy });
    const renderEligible = comparableRawHtml(crawled);
    // A browser DOM cannot replace absent or non-comparable raw HTTP evidence.
    // Do not spend a bounded renderer attempt on it; preserve an explicit
    // ineligible/needs-data receipt instead of fabricating a comparison.
    const renderAttempted = renderJavaScript && renderEligible && renderAttempts < renderMaxPages;
    if (renderAttempted) {
      renderAttempts += 1;
      let rendered;
      try {
        rendered = await renderer({
          url: crawled.fetchState === "available" && crawled.bodyObserved === true ? crawled.url || target : target,
          timeoutMs: input.renderTimeoutMs,
          settleTimeMs: input.renderSettleTimeMs,
          allowPrivateNetwork: deps.testMode === true && input.allowPrivateNetwork === true
        }, {
          ...(deps.rendererDeps || {}),
          testMode: deps.testMode === true,
          networkPolicy: (deps.rendererDeps || {}).networkPolicy || {
            ...networkPolicy,
            enabled: networkPolicy.enabled === true && renderer === renderPageWithJavaScript,
            testMode: networkPolicy.testMode === true
          }
        });
      } catch (error) {
        rendered = failedRenderEvidence(crawled.url || target, input, error);
      }
      if (crawled.fetchState !== "available" || crawled.bodyObserved !== true) {
        rendered = suppressRenderedDomWithoutRawEvidence(rendered, crawled);
      }
      const renderEvidenceOrigin = rendered?.captureProvenance?.origin === "verified_fixture"
        ? "verified_fixture"
        : "local_runtime";
      crawled.renderedEvidence = normalizeRenderEvidence(rendered, { evidenceOrigin: renderEvidenceOrigin });
      crawled.renderComparison = buildRawRenderedComparison(crawled, crawled.renderedEvidence);
    } else {
      const failureCode = !renderJavaScript
        ? "not_requested"
        : !renderEligible
          ? "raw_document_not_comparable"
          : "render_limit_reached";
      crawled.renderedEvidence = normalizeRenderEvidence(unrequestedRenderEvidence(failureCode, crawled), { evidenceOrigin: "local_runtime" });
      crawled.renderComparison = buildRawRenderedComparison(crawled, crawled.renderedEvidence);
    }
    crawled.renderAttempted = renderAttempted;
    crawled.renderEligible = renderEligible;
    const page = {
      ...crawled,
      inlinks: null,
      inlinkSources: null,
      observedInlinks: 0,
      observedInlinkSources: [],
      inSitemap: sitemapSet.has(normalizeUrlForSet(crawled.url)) ? true : sitemapMembershipObserved ? false : null,
      requestedUrlInSitemap: sitemapSet.has(normalizeUrlForSet(crawled.requestedUrl || target)) ? true : sitemapMembershipObserved ? false : null,
      depth: null,
      observedDepth: null
    };
    pages.push(page);
    const rawLinksObserved = crawled.fetchState === "available"
      && crawled.bodyObserved === true
      && Array.isArray(crawled.links);
    const rawLinks = rawLinksObserved
      ? uniqueUrls(crawled.links.map((link) => normalizeAbsoluteUrl(link, crawled.url || target)).filter(Boolean))
      : null;
    const rawLinkDetails = rawLinksObserved && Array.isArray(crawled.linkDetails)
      ? crawled.linkDetails.map((detail) => ({ ...detail, provenance: ["raw_html"] }))
      : null;
    const renderedObservation = observeRenderedLinks(crawled.renderedEvidence, crawled.url || target);
    const renderedLinks = renderedObservation.links;
    page.rawLinks = rawLinks;
    page.rawLinkDetails = rawLinkDetails;
    page.rawLinksEvidenceState = rawLinksObserved ? "observed" : "unknown";
    page.renderedLinks = renderedLinks;
    page.renderedLinkDetails = renderedObservation.linkDetails;
    page.renderedLinksEvidenceState = renderedObservation.evidenceState;
    page.renderedLinksComplete = renderedObservation.complete;
    page.renderedLinksEvidenceReason = renderedObservation.reason;

    const observations = new Map();
    const addObservation = (link, channel) => {
      const normalized = normalizeAbsoluteUrl(link, page.url || target);
      const linkKey = normalizeUrlForSet(normalized);
      if (!normalized || !linkKey) return;
      const previous = observations.get(linkKey) || {
        url: normalized,
        targetUrl: normalized,
        observedInRaw: false,
        observedInRendered: false,
        provenance: []
      };
      if (channel === "raw_html") previous.observedInRaw = true;
      if (channel === "rendered_dom") previous.observedInRendered = true;
      if (!previous.provenance.includes(channel)) previous.provenance.push(channel);
      observations.set(linkKey, previous);
      if (sameHostOnly && host && normalizeHost(hostFromUrl(normalized)) !== host) return;
      discovered.add(linkKey);
      if (channel === "raw_html") rawDiscovered.add(linkKey);
      if (channel === "rendered_dom") renderedDiscovered.add(linkKey);
      addObservedEdge(observedEdges, normalizeUrlForSet(page.url), linkKey);
      const sources = outlinkSources.get(linkKey) || new Set();
      sources.add(page.url);
      outlinkSources.set(linkKey, sources);
      if (seen.has(linkKey)) return;
      if (queue.length < maxPages * 4) queue.push(normalized);
    };
    (rawLinks || []).forEach((link) => addObservation(link, "raw_html"));
    (renderedLinks || []).forEach((link) => addObservation(link, "rendered_dom"));
    page.linkDiscovery = Array.from(observations.values());
    page.linkObservations = page.linkDiscovery;
  }

  const crawledByKey = new Map();
  pages.forEach((page) => {
    crawledByKey.set(normalizeUrlForSet(page.url), page);
    (page.redirectChain || []).forEach((hop) => {
      if (hop && hop.url) crawledByKey.set(normalizeUrlForSet(hop.url), page);
    });
  });
  pages.forEach((page) => {
    // The combined observation is one edge per exact target with all directly
    // observed channels attached. This prevents a raw+rendered edge from being
    // duplicated or losing its provenance during broken/redirect analysis.
    const observedIssues = uniqueOutlinkIssues(observedOutlinkDetails(page)
      .map((link) => buildOutlinkIssue(link, page.url, crawledByKey, host))
      .filter(Boolean));
    page.outlinkIssuesEvidenceState = outlinkIssueEvidenceState(page, renderJavaScript);
    page.outlinkIssuesComplete = page.outlinkIssuesEvidenceState === "available";
    page.observedOutlinkIssues = observedIssues;
    page.outlinkIssues = observedIssues.length || page.outlinkIssuesComplete ? observedIssues : null;
    page.hreflangReturnIssues = buildHreflangReturnIssues(page, crawledByKey);
  });

  const availablePages = pages.filter((page) => page.fetchState === "available").length;
  const partialPages = pages.filter((page) => page.fetchState === "partial").length;
  const unavailablePages = pages.filter((page) => page.fetchState === "unavailable").length;
  const evidenceStatus = crawlEvidenceStatus(pages, discovered.size);
  const renderingCoverage = summarizeRenderingCoverage(pages, { renderJavaScript, renderMaxPages });
  const rawGraphEvidenceStatus = rawGraphStatus({
    pages,
    crawledByKey,
    seedDiscovered,
    rawDiscovered,
    sitemapRequested: Boolean(sitemapUrl),
    sitemapEvidence
  });
  const renderedGraphEvidenceStatus = !renderJavaScript
    ? "not_requested"
    : renderedGraphStatus({ pages, crawledByKey, renderedDiscovered });
  const graphEvidenceStatus = !renderJavaScript
    ? rawGraphEvidenceStatus
    : rawGraphEvidenceStatus === "available" && renderedGraphEvidenceStatus === "available"
      ? "available"
      : rawGraphEvidenceStatus === "unavailable" && renderedGraphEvidenceStatus === "unavailable"
        ? "unavailable"
      : "partial";
  const rootKeys = crawlDepthRootKeys({ startUrl, explicitUrls, crawledByKey });
  const observedDepths = shortestObservedDepths(rootKeys, observedEdges);
  pages.forEach((page) => {
    const key = normalizeUrlForSet(page.url);
    const sources = Array.from(outlinkSources.get(key) || []).sort();
    const observedDepth = observedDepths.has(key) ? observedDepths.get(key) : null;
    page.observedInlinks = sources.length;
    page.observedInlinkSources = sources;
    page.inlinks = graphEvidenceStatus === "available" ? sources.length : null;
    page.inlinkSources = graphEvidenceStatus === "available" ? sources : null;
    page.observedDepth = observedDepth;
    page.depth = graphEvidenceStatus === "available" ? observedDepth : null;
  });
  const crawlCoverage = {
    requestedMaxPages: maxPages,
    crawledPages: pages.length,
    discoveredUrls: discovered.size,
    availablePages,
    partialPages,
    unavailablePages,
    evidenceStatus,
    graphEvidenceStatus,
    rawGraphEvidenceStatus,
    renderedGraphEvidenceStatus
  };
  pages.forEach((page) => {
    page.graphEvidenceStatus = graphEvidenceStatus;
    page.rawGraphEvidenceStatus = rawGraphEvidenceStatus;
    page.renderedGraphEvidenceStatus = renderedGraphEvidenceStatus;
  });
  const snapshot = buildSiteAuditSnapshot({
    site: input.site || host,
    host,
    pages,
    crawlCoverage,
    sitemapEvidence,
    renderingCoverage,
    evidenceOrigin: "local_runtime"
  });
  // Keep the crawler's truth-audited coverage contract intact. The shared
  // Site Audit normalizer intentionally knows only its older stable subset.
  snapshot.renderingCoverage = { ...renderingCoverage };
  snapshot.summary = { ...snapshot.summary, renderingCoverage: { ...renderingCoverage } };
  // Site Audit intentionally normalizes its stable cross-import schema. Add
  // crawler-only observation receipts back without changing what was scored.
  snapshot.pages.forEach((snapshotPage, index) => {
    const source = pages[index];
    if (!source) return;
    Object.assign(snapshotPage, {
      rawLinks: source.rawLinks,
      rawLinkDetails: source.rawLinkDetails,
      rawLinksEvidenceState: source.rawLinksEvidenceState,
      renderedLinks: source.renderedLinks,
      renderedLinkDetails: source.renderedLinkDetails,
      renderedLinksEvidenceState: source.renderedLinksEvidenceState,
      renderedLinksComplete: source.renderedLinksComplete,
      renderedLinksEvidenceReason: source.renderedLinksEvidenceReason,
      linkDiscovery: source.linkDiscovery,
      linkObservations: source.linkObservations,
      observedInlinks: source.observedInlinks,
      observedInlinkSources: source.observedInlinkSources,
      inlinks: source.inlinks,
      inlinkSources: source.inlinkSources,
      observedDepth: source.observedDepth,
      depth: source.depth,
      requestedUrlInSitemap: source.requestedUrlInSitemap,
      rawGraphEvidenceStatus: source.rawGraphEvidenceStatus,
      renderedGraphEvidenceStatus: source.renderedGraphEvidenceStatus,
      responseHeadersObserved: source.responseHeadersObserved,
      responseHeaders: source.responseHeaders,
      httpStatusObserved: source.httpStatusObserved,
      rawDocumentState: source.rawDocumentState,
      rawHtmlObserved: source.rawHtmlObserved,
      rawHtmlComparable: source.rawHtmlComparable,
      contentType: source.contentType,
      mimeType: source.mimeType,
      metaRobots: source.metaRobots,
      xRobotsTag: source.xRobotsTag,
      httpLinkHeader: source.httpLinkHeader,
      htmlCanonical: source.htmlCanonical,
      httpCanonical: source.httpCanonical,
      httpCanonicalCandidates: source.httpCanonicalCandidates,
      httpCanonicalCount: source.httpCanonicalCount,
      renderAttempted: source.renderAttempted,
      renderEligible: source.renderEligible,
      outlinkIssuesEvidenceState: source.outlinkIssuesEvidenceState,
      outlinkIssuesComplete: source.outlinkIssuesComplete,
      observedOutlinkIssues: source.observedOutlinkIssues,
      outlinkIssues: source.outlinkIssues,
      title: source.title,
      description: source.description,
      canonical: source.canonical,
      canonicalCount: source.canonicalCount,
      robots: source.robots,
      h1: source.h1,
      h1Count: source.h1Count,
      headingCount: source.headingCount,
      htmlBytes: source.htmlBytes,
      wordCount: source.wordCount,
      contentCharacterCount: source.contentCharacterCount,
      contentFingerprint: source.contentFingerprint,
      imageCount: source.imageCount,
      missingAlt: source.missingAlt,
      missingImageSize: source.missingImageSize,
      schemaCount: source.schemaCount,
      schemaTypes: source.schemaTypes,
      invalidSchemaCount: source.invalidSchemaCount,
      mixedContentCount: source.mixedContentCount,
      hreflangs: source.hreflangs,
      links: source.links,
      linkDetails: source.linkDetails,
      outlinks: source.outlinks
    });
  });
  const comparableRawPages = pages.filter(comparableRawHtml).length;
  const rawOk = comparableRawPages > 0;
  const renderOk = renderJavaScript ? renderingCoverage.evidenceStatus === "available" : null;
  const jsAttemptsAllFailed = renderJavaScript
    && renderingCoverage.attemptedPages > 0
    && renderingCoverage.availablePages === 0
    && renderingCoverage.partialPages === 0;
  const ok = rawOk && !jsAttemptsAllFailed;
  const overallState = rawOk
    ? renderJavaScript && renderOk !== true ? "partial" : evidenceStatus
    : "unavailable";
  return {
    // Compatibility remains explicit as `legacyOk`/`rawOk`; `ok` can no longer
    // report success when every requested JavaScript attempt failed truth audit.
    ok,
    okScope: "crawl_job_with_requested_render_attempts",
    legacyOk: rawOk,
    jobState: "completed",
    requestExecution: {
      state: "completed",
      completed: true,
      requestedMaxPages: maxPages,
      processedPages: pages.length,
      persisted: false,
      boundary: "This records bounded crawler execution only. It is not evidence that raw HTML, JavaScript rendering, search visibility, or the site is healthy."
    },
    rawEvidence: {
      state: evidenceStatus,
      usable: rawOk,
      comparablePages: comparableRawPages,
      partialPages,
      unavailablePages,
      totalPages: pages.length,
      boundary: "Only directly observed 2xx HTML/XHTML bodies are comparable raw evidence. HTTP errors, unknown status/MIME, non-HTML, empty, and unreadable bodies remain incomplete or unavailable."
    },
    renderEvidence: {
      state: renderingCoverage.evidenceStatus,
      truthState: renderingCoverage.truthState,
      usable: Number(renderingCoverage.availablePages || 0) + Number(renderingCoverage.partialPages || 0) > 0,
      coverage: renderingCoverage,
      boundary: renderingCoverage.boundary
    },
    rawOk,
    rawState: evidenceStatus,
    renderRequested: renderJavaScript,
    renderOk,
    renderState: renderingCoverage.evidenceStatus,
    truthState: renderingCoverage.truthState,
    overallState,
    states: {
      job: "completed",
      raw: evidenceStatus,
      render: renderingCoverage.evidenceStatus,
      truth: renderingCoverage.truthState,
      overall: overallState
    },
    crawl: {
      startUrl,
      sitemapUrl,
      sitemapEvidence,
      host,
      renderingCoverage,
      ...crawlCoverage
    },
    snapshot
  };
}

async function crawlPage(url, fetchImpl, options = {}) {
  options = { ...options, networkPolicy: options.networkPolicy || { enabled: false } };
  try {
    const redirectProbe = await traceRedirectChain(url, fetchImpl, 6, options);
    if (redirectProbe.failure) {
      const error = networkFetchError(redirectProbe.failure);
      error.redirectChain = redirectProbe.chain;
      throw error;
    }
    const finalTarget = redirectProbe.finalUrl || url;
    const response = redirectProbe.response || await fetchWithTimeout(fetchImpl, finalTarget, requestOptions("manual"), options.requestTimeoutMs);
    const finalUrl = response.url || finalTarget;
    const statusCode = Number.isInteger(response.status) ? response.status : null;
    const responseHeadersObserved = Boolean(response.headers && typeof response.headers.get === "function");
    const contentType = responseHeadersObserved ? nullableHeader(response.headers.get("content-type")) : null;
    const mimeType = normalizeMimeType(contentType);
    const xRobotsTag = responseHeadersObserved ? nullableHeader(response.headers.get("x-robots-tag")) : null;
    const httpLinkHeader = responseHeadersObserved ? nullableHeader(response.headers.get("link")) : null;
    const responseHeaders = {
      observed: responseHeadersObserved,
      contentType,
      xRobotsTag,
      link: httpLinkHeader,
      contentLanguage: responseHeadersObserved ? nullableHeader(response.headers.get("content-language")) : null,
      contentEncoding: responseHeadersObserved ? nullableHeader(response.headers.get("content-encoding")) : null
    };
    const httpCanonicalCandidates = httpLinkHeader == null ? null : extractHttpCanonicalLinks(httpLinkHeader, finalUrl);
    const httpCanonical = Array.isArray(httpCanonicalCandidates) && httpCanonicalCandidates.length === 1
      ? httpCanonicalCandidates[0]
      : null;
    const successfulStatusObserved = statusCode != null && statusCode >= 200 && statusCode < 300;
    const htmlMimeObserved = isHtmlMimeType(mimeType);
    if (!successfulStatusObserved || !htmlMimeObserved) {
      return rawDocumentWithoutHtml({
        url: finalUrl,
        requestedUrl: url,
        statusCode,
        responseHeadersObserved,
        contentType,
        mimeType,
        xRobotsTag,
        httpLinkHeader,
        httpCanonical,
        httpCanonicalCandidates,
        responseHeaders,
        redirectProbe,
        reason: !successfulStatusObserved
          ? statusCode == null
            ? "Raw response HTTP status is unknown; HTML parsing requires an observed 2xx status."
            : `Raw response HTTP ${statusCode} is outside the successful 2xx range; body-level SEO parsing was skipped.`
          : mimeType
            ? `Raw response MIME ${mimeType} is not HTML/XHTML; body parsing was skipped.`
            : "Raw response MIME is unknown; HTML parsing requires an explicit text/html or application/xhtml+xml Content-Type."
      });
    }
    let text;
    try {
      text = await response.text();
    } catch (error) {
      return {
        url: finalUrl,
        requestedUrl: url,
        fetchState: "partial",
        httpObserved: true,
        httpStatusObserved: statusCode != null,
        responseHeadersObserved,
        responseHeaders,
        bodyObserved: false,
        rawDocumentState: "partial",
        rawHtmlObserved: false,
        rawHtmlComparable: false,
        contentType,
        mimeType,
        rawHtmlHash: null,
        statusCode,
        title: null,
        description: null,
        canonical: httpCanonical,
        htmlCanonical: null,
        httpCanonical,
        httpCanonicalCandidates,
        httpCanonicalCount: Array.isArray(httpCanonicalCandidates) ? httpCanonicalCandidates.length : null,
        canonicalCount: null,
        robots: xRobotsTag,
        metaRobots: null,
        xRobotsTag,
        httpLinkHeader,
        h1: null,
        h1Count: null,
        htmlBytes: null,
        wordCount: null,
        imageCount: null,
        missingAlt: null,
        missingImageSize: null,
        schemaCount: null,
        schemaTypes: null,
        invalidSchemaCount: null,
        mixedContentCount: null,
        redirectChain: redirectProbe.chain,
        redirectCount: redirectProbe.redirectCount,
        hreflangs: null,
        links: null,
        outlinks: null,
        linkDetails: null,
        error: `Page body unavailable: ${error.message || String(error)}`
      };
    }
    const html = String(text || "");
    if (byteLength(html) === 0) {
      return rawDocumentWithoutHtml({
        url: finalUrl,
        requestedUrl: url,
        statusCode,
        responseHeadersObserved,
        contentType,
        mimeType,
        xRobotsTag,
        httpLinkHeader,
        httpCanonical,
        httpCanonicalCandidates,
        responseHeaders,
        redirectProbe,
        bodyObserved: true,
        reason: "Raw response body was observed but empty; no HTML document fields can be compared or inferred."
      });
    }
    const structuralHtml = stripInertMarkup(html);
    // Raw and rendered observations use the same parser so browser
    // serialization alone cannot manufacture a JavaScript SEO delta.
    const rawSnapshot = extractDomSnapshot(html, finalUrl);
    // Keep exact HTTP-document identity for the crawl graph. The shared SEO
    // parser may apply display-oriented URL cleanup, while query variants and
    // a non-root trailing slash can identify different fetched documents.
    const links = extractLinks(structuralHtml, finalUrl);
    const linkDetails = extractLinkDetails(structuralHtml, finalUrl);
    const htmlCanonical = rawSnapshot.canonical || null;
    const canonical = htmlCanonical || httpCanonical;
    // A complete HTML parse observes absence as an empty string. Header
    // evidence stays separately nullable so "header unavailable" is not
    // confused with an observed page that has no meta robots directive.
    const metaRobots = rawSnapshot.robots;
    const robots = mergeRobotsEvidence(metaRobots, xRobotsTag);
    return {
      url: finalUrl,
      requestedUrl: url,
      fetchState: statusCode == null ? "partial" : "available",
      httpObserved: true,
      httpStatusObserved: statusCode != null,
      responseHeadersObserved,
      responseHeaders,
      bodyObserved: true,
      rawDocumentState: "available",
      rawHtmlObserved: true,
      rawHtmlComparable: true,
      contentType,
      mimeType,
      rawHtmlHash: sha256(html),
      statusCode,
      htmlBytes: byteLength(html),
      title: rawSnapshot.title,
      description: rawSnapshot.description,
      canonical,
      htmlCanonical,
      httpCanonical,
      httpCanonicalCandidates,
      httpCanonicalCount: Array.isArray(httpCanonicalCandidates) ? httpCanonicalCandidates.length : null,
      canonicalCount: countLinks(structuralHtml, "canonical") + (Array.isArray(httpCanonicalCandidates) ? httpCanonicalCandidates.length : 0),
      robots: robots == null ? "" : robots,
      metaRobots,
      xRobotsTag,
      httpLinkHeader,
      h1: rawSnapshot.h1,
      h1Count: rawSnapshot.h1Count,
      headingCount: rawSnapshot.headingCount,
      wordCount: rawSnapshot.wordCount,
      contentCharacterCount: rawSnapshot.contentCharacterCount,
      contentFingerprint: rawSnapshot.contentFingerprint,
      imageCount: rawSnapshot.imageCount,
      missingAlt: rawSnapshot.missingAlt,
      missingImageSize: countImagesMissingSize(structuralHtml),
      schemaCount: rawSnapshot.schemaCount,
      schemaTypes: rawSnapshot.schemaTypes,
      invalidSchemaCount: rawSnapshot.invalidSchemaCount,
      mixedContentCount: rawSnapshot.mixedContentCount,
      redirectChain: redirectProbe.chain,
      redirectCount: redirectProbe.redirectCount,
      hreflangs: rawSnapshot.hreflangs,
      links,
      outlinks: links.length,
      linkDetails
    };
  } catch (error) {
    const networkPolicy = error && error.networkPolicy || null;
    const redirectChain = Array.isArray(error && error.redirectChain) ? error.redirectChain : [];
    return {
      url,
      requestedUrl: url,
      fetchState: "unavailable",
      httpObserved: false,
      httpStatusObserved: false,
      responseHeadersObserved: false,
      responseHeaders: {
        observed: false,
        contentType: null,
        xRobotsTag: null,
        link: null,
        contentLanguage: null,
        contentEncoding: null
      },
      bodyObserved: false,
      rawDocumentState: "unavailable",
      rawHtmlObserved: false,
      rawHtmlComparable: false,
      contentType: null,
      mimeType: null,
      rawHtmlHash: null,
      statusCode: null,
      title: null,
      description: null,
      canonical: null,
      htmlCanonical: null,
      httpCanonical: null,
      httpCanonicalCandidates: null,
      httpCanonicalCount: null,
      canonicalCount: null,
      robots: null,
      metaRobots: null,
      xRobotsTag: null,
      httpLinkHeader: null,
      h1: null,
      h1Count: null,
      htmlBytes: null,
      wordCount: null,
      imageCount: null,
      missingAlt: null,
      missingImageSize: null,
      schemaCount: null,
      schemaTypes: null,
      invalidSchemaCount: null,
      mixedContentCount: null,
      redirectChain,
      redirectCount: redirectChain.filter((row) => Number(row.statusCode) >= 300 && Number(row.statusCode) < 400).length,
      hreflangs: null,
      links: null,
      outlinks: null,
      linkDetails: null,
      error: error.message || String(error),
      networkPolicy: networkPolicy ? {
        state: networkPolicy.state,
        reasonCode: networkPolicy.reasonCode,
        reason: networkPolicy.reason,
        normalizedUrl: networkPolicy.normalizedUrl || null
      } : null
    };
  }
}

function rawDocumentWithoutHtml(input = {}) {
  const canonicalCandidates = input.httpCanonicalCandidates;
  return {
    url: input.url,
    requestedUrl: input.requestedUrl,
    fetchState: "partial",
    httpObserved: true,
    httpStatusObserved: input.statusCode != null,
    responseHeadersObserved: input.responseHeadersObserved,
    responseHeaders: input.responseHeaders || null,
    bodyObserved: input.bodyObserved === true,
    rawDocumentState: input.statusCode != null && (input.statusCode < 200 || input.statusCode >= 300)
      ? "http_error"
      : input.bodyObserved === true
        ? "empty_body"
        : input.mimeType
          ? "not_html"
          : "needs_data",
    rawHtmlObserved: false,
    rawHtmlComparable: false,
    contentType: input.contentType,
    mimeType: input.mimeType,
    rawHtmlHash: null,
    statusCode: input.statusCode,
    htmlBytes: null,
    title: null,
    description: null,
    canonical: input.httpCanonical,
    htmlCanonical: null,
    httpCanonical: input.httpCanonical,
    httpCanonicalCandidates: canonicalCandidates,
    httpCanonicalCount: Array.isArray(canonicalCandidates) ? canonicalCandidates.length : null,
    canonicalCount: Array.isArray(canonicalCandidates) ? canonicalCandidates.length : null,
    robots: input.xRobotsTag,
    metaRobots: null,
    xRobotsTag: input.xRobotsTag,
    httpLinkHeader: input.httpLinkHeader,
    h1: null,
    h1Count: null,
    headingCount: null,
    wordCount: null,
    contentCharacterCount: null,
    contentFingerprint: null,
    imageCount: null,
    missingAlt: null,
    missingImageSize: null,
    schemaCount: null,
    schemaTypes: null,
    invalidSchemaCount: null,
    mixedContentCount: null,
    redirectChain: input.redirectProbe && input.redirectProbe.chain || [],
    redirectCount: input.redirectProbe && input.redirectProbe.redirectCount || 0,
    hreflangs: null,
    links: null,
    outlinks: null,
    linkDetails: null,
    error: input.reason
  };
}

function comparableRawHtml(page) {
  return Boolean(page
    && page.fetchState === "available"
    && page.httpStatusObserved === true
    && page.bodyObserved === true
    && page.rawHtmlObserved === true
    && page.rawHtmlComparable === true
    && isHtmlMimeType(page.mimeType)
    && typeof page.rawHtmlHash === "string");
}

function unrequestedRenderEvidence(failureCode, rawPage = null) {
  const rawReason = rawPage && rawPage.error ? ` ${String(rawPage.error).slice(0, 1_000)}` : "";
  return {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: false,
    requestedUrl: null,
    finalUrl: null,
    captureState: "not_requested",
    browser: { name: null, version: null, executable: null },
    startedAt: null,
    completedAt: null,
    timeoutMs: null,
    settleTimeMs: null,
    renderedDomHash: null,
    renderedDomBytes: null,
    snapshot: null,
    consoleErrors: [],
    pageErrors: [],
    diagnostics: [],
    failureCode,
    failureReason: failureCode === "not_requested"
      ? "JavaScript rendering was not requested."
      : failureCode === "raw_document_not_comparable"
        ? `JavaScript rendering was requested, but this URL has no comparable raw HTML/XHTML document. The render quota was not consumed.${rawReason}`
        : "JavaScript rendering was requested for the crawl, but this URL was outside the declared renderMaxPages attempt scope.",
    observedScope: null,
    inferenceBoundary: "No rendered SEO fields, health conclusion, JavaScript issue, or remediation task may be inferred from this URL."
  };
}

function failedRenderEvidence(requestedUrl, input, error) {
  return {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl,
    finalUrl: null,
    captureState: "unavailable",
    browser: { name: null, version: null, executable: null },
    startedAt: null,
    completedAt: new Date().toISOString(),
    timeoutMs: boundedInteger(input.renderTimeoutMs, 1_000, 60_000, 20_000),
    settleTimeMs: boundedInteger(input.renderSettleTimeMs, 0, 15_000, 3_000),
    renderedDomHash: null,
    renderedDomBytes: null,
    snapshot: null,
    consoleErrors: [],
    pageErrors: [],
    diagnostics: [],
    failureCode: "renderer_exception",
    failureReason: String(error && error.message || error || "Renderer failed.").replace(/\s+/g, " ").slice(0, 2_000),
    observedScope: null,
    inferenceBoundary: "The raw fetch remains available, but this URL has no rendered evidence. No JavaScript, Google indexing, ranking, or remediation conclusion may be inferred."
  };
}

function suppressRenderedDomWithoutRawEvidence(rendered, crawled) {
  const rawState = crawled && crawled.fetchState || "unavailable";
  const rawReason = crawled && crawled.error ? ` ${String(crawled.error).slice(0, 1_000)}` : "";
  return {
    ...rendered,
    captureState: "unavailable",
    renderedDomHash: null,
    renderedDomBytes: null,
    snapshot: null,
    failureCode: "raw_document_unavailable",
    failureReason: `Raw document evidence is ${rawState}; a browser DOM cannot replace the missing HTTP/body observation.${rawReason}`,
    inferenceBoundary: "The browser may have displayed a document, but raw HTTP/body evidence for a same-document comparison is unavailable. No JavaScript, indexing, ranking, health, or remediation conclusion may be inferred."
  };
}

function summarizeRenderingCoverage(pages = [], options = {}) {
  const requested = options.renderJavaScript === true;
  if (!requested) {
    return {
      requested: false,
      requestedMaxPages: null,
      attemptedPages: null,
      availablePages: null,
      partialPages: null,
      unavailablePages: null,
      needsDataPages: null,
      failedPages: null,
      eligiblePages: null,
      ineligiblePages: null,
      quotaDeferredPages: null,
      notAttemptedPages: null,
      observedDeltaPages: null,
      noObservedDeltaPages: null,
      evidenceStatus: "not_requested",
      truthState: "not_requested",
      strongestPermittedConclusion: "Target-page JavaScript rendering was not requested; no rendered-DOM conclusion is available.",
      boundary: "Static HTML and a browser extension's active-tab DOM cannot stand in for a controlled target-page render capture."
    };
  }
  const eligiblePages = pages.filter(comparableRawHtml).length;
  const ineligiblePages = pages.length - eligiblePages;
  const considered = pages.filter((page) => page.renderAttempted === true || page.renderedEvidence && page.renderedEvidence.requested === true);
  const audited = considered.map((page) => {
    const evidence = normalizeRenderEvidence(page.renderedEvidence);
    const truth = auditRenderEvidence(evidence);
    const comparisonObserved = page.renderComparison && page.renderComparison.state === "observed";
    const state = truth.state === "available" && comparisonObserved && comparableRawHtml(page)
      ? "available"
      : truth.state === "partial" && comparisonObserved && comparableRawHtml(page)
        ? "partial"
        : truth.state === "unavailable"
          ? "unavailable"
          : "needs_data";
    return { page, evidence, truth, state };
  });
  const availablePages = audited.filter((item) => item.state === "available").length;
  const partialPages = audited.filter((item) => item.state === "partial").length;
  const unavailablePages = audited.filter((item) => item.state === "unavailable").length;
  const needsDataPages = audited.filter((item) => item.state === "needs_data").length;
  const failedPages = unavailablePages + needsDataPages;
  const quotaDeferredPages = pages.filter((page) => comparableRawHtml(page) && page.renderAttempted !== true).length;
  // `notAttemptedPages` is the render-eligible denominator. Raw HTTP errors,
  // non-HTML responses and unknown bodies did not consume quota and are
  // reported separately as `ineligiblePages`.
  const notAttemptedPages = quotaDeferredPages;
  const observedDeltaPages = audited.filter((item) => item.state === "available" && item.page.renderComparison && item.page.renderComparison.classification === "observed_render_delta").length;
  const noObservedDeltaPages = audited.filter((item) => item.state === "available" && item.page.renderComparison && item.page.renderComparison.classification === "no_observed_render_delta").length;
  // A valid capture alongside a failed capture is still partial coverage. The
  // unavailable record is evidence of the attempt, not a reason to erase the
  // successful record from the denominator.
  const status = !considered.length || availablePages + partialPages === 0
    ? "unavailable"
    : partialPages > 0 || failedPages > 0 || quotaDeferredPages > 0 || ineligiblePages > 0
      ? "partial"
      : "available";
  const truthState = !considered.length
    ? "unavailable"
    : availablePages === considered.length && quotaDeferredPages === 0 && ineligiblePages === 0
      ? "available"
      : availablePages + partialPages > 0
        ? "partial"
        : unavailablePages === considered.length
          ? "unavailable"
          : "needs_data";
  return {
    requested,
    requestedMaxPages: requested ? options.renderMaxPages : null,
    attemptedPages: considered.length,
    availablePages,
    partialPages,
    unavailablePages,
    needsDataPages,
    failedPages,
    eligiblePages,
    ineligiblePages,
    quotaDeferredPages,
    notAttemptedPages,
    observedDeltaPages,
    noObservedDeltaPages,
    evidenceStatus: status,
    truthState,
    strongestPermittedConclusion: availablePages + partialPages
      ? `Audited local browser receipts support ${availablePages} complete and ${partialPages} partial capture(s) across ${considered.length} attempted comparable page(s); ${observedDeltaPages} complete capture(s) had an observed raw/rendered delta.`
      : "No target-page JavaScript-rendered DOM evidence is available.",
    boundary: "Rendered coverage is local browser evidence only. It does not prove Google rendering, indexing, ranking, or traffic impact."
  };
}

function boundedInteger(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function sha256(value) {
  return createHash("sha256").update(String(value || "")).digest("hex");
}

async function traceRedirectChain(url, fetchImpl, limit = 6, options = {}) {
  const chain = [];
  let current = url;
  for (let index = 0; index < limit; index += 1) {
    try {
      const policy = await validateNetworkTarget(current, options.networkPolicy);
      if (!policy.allowed) return {
        chain: [...chain, { url: current, statusCode: null, location: "", networkPolicy: sanitizeNetworkPolicy(policy) }],
        redirectCount: chain.filter((row) => row.statusCode >= 300 && row.statusCode < 400).length,
        finalUrl: current,
        response: null,
        failure: policy
      };
      const response = await fetchWithTimeout(fetchImpl, current, requestOptions("manual"), options.requestTimeoutMs);
      const status = Number.isInteger(response.status) ? response.status : null;
      const location = response.headers && typeof response.headers.get === "function" ? response.headers.get("location") : "";
      const nextUrl = location ? normalizeAbsoluteUrl(location, current) : "";
      chain.push({
        url: current,
        statusCode: status,
        location: nextUrl,
        networkPolicy: sanitizeNetworkPolicy(policy)
      });
      if (!(status >= 300 && status < 400) || !nextUrl) {
        return { chain, redirectCount: chain.filter((row) => row.statusCode >= 300 && row.statusCode < 400).length, finalUrl: current, response, failure: null };
      }
      current = nextUrl;
    } catch (error) {
      const policyFailure = error && error.networkPolicy;
      return {
        chain,
        redirectCount: chain.filter((row) => row.statusCode >= 300 && row.statusCode < 400).length,
        finalUrl: current,
        response: null,
        failure: policyFailure || {
          state: "needs_data",
          allowed: false,
          reasonCode: isAbortError(error) ? "request_timeout" : "network_request_failed",
          reason: isAbortError(error) ? "The raw HTTP request exceeded its declared timeout." : "The raw HTTP request failed before a complete response was observed."
        }
      };
    }
  }
  return {
    chain,
    redirectCount: chain.filter((row) => row.statusCode >= 300 && row.statusCode < 400).length,
    finalUrl: current,
    response: null,
    failure: { state: "needs_data", reasonCode: "redirect_limit_exceeded", reason: `Redirect chain exceeded ${limit} validated hop(s).` }
  };
}

function requestOptions(redirect) {
  return {
    method: "GET",
    redirect,
    headers: { "user-agent": "SEO-Copilot-Crawler/0.1" }
  };
}

function buildNetworkPolicy(deps = {}, input = {}) {
  const policy = deps.networkPolicy && typeof deps.networkPolicy === "object" ? deps.networkPolicy : {};
  return {
    // Production is always fail closed. Offline fixtures can disable the
    // policy only through an injected dependency, never through crawl input.
    enabled: policy.enabled === true || !deps.fetch && deps.skipNetworkTargetPolicy !== true,
    resolver: policy.resolver || deps.networkResolver || (deps.testMode === true ? async () => [{ address: "93.184.216.34", family: 4 }] : undefined),
    testMode: deps.testMode === true,
    allowPrivateNetwork: deps.testMode === true && input.allowPrivateNetwork === true,
    allowedPrivateHosts: policy.allowedPrivateHosts instanceof Set
      ? [...policy.allowedPrivateHosts]
      : Array.isArray(policy.allowedPrivateHosts)
        ? [...policy.allowedPrivateHosts]
        : serverPrivateHostAllowlist()
  };
}

function serverPrivateHostAllowlist() {
  return String(process.env.SEO_COPILOT_ALLOWED_PRIVATE_HOSTS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

async function validateNetworkTarget(url, policy = {}) {
  if (policy.enabled !== true) return { state: "allow", allowed: true, reasonCode: "injected_transport_policy", reason: "An injected transport owns target validation for this call." };
  return evaluateNetworkTargetWithServerPolicy({ url, allowPrivateNetwork: policy.allowPrivateNetwork === true }, {
    resolver: policy.resolver,
    testMode: policy.testMode === true,
    allowedPrivateHosts: policy.allowedPrivateHosts
  });
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timeout = boundedInteger(timeoutMs, 1_000, 60_000, 15_000);
  const timer = setTimeout(() => controller.abort(), timeout);
  const externalSignal = options.signal;
  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abortFromExternal, { once: true });
  }
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", abortFromExternal);
  }
}

function networkFetchError(failure = {}) {
  const error = new Error(`${failure.reasonCode || "network_target_rejected"}: ${failure.reason || "Network target was not allowed."}`);
  error.code = failure.reasonCode || "network_target_rejected";
  error.networkPolicy = failure;
  return error;
}

function sanitizeNetworkPolicy(value = {}) {
  return {
    state: value.state || "needs_data",
    allowed: value.allowed === true,
    reasonCode: value.reasonCode || "network_target_unknown",
    reason: value.reason || "Network target evidence is unavailable.",
    normalizedUrl: value.normalizedUrl || null
  };
}

function isAbortError(error) {
  return Boolean(error && (error.name === "AbortError" || error.code === "ABORT_ERR" || /aborted|timeout/i.test(String(error.message || ""))));
}

async function fetchSitemapUrls(sitemapUrl, fetchImpl, limit, options = {}) {
  const evidence = await fetchSitemapEvidence(sitemapUrl, fetchImpl, limit, { ...options, networkPolicy: options.networkPolicy || { enabled: false } });
  return evidence.urls;
}

async function fetchSitemapEvidence(sitemapUrl, fetchImpl, limit, options = {}) {
  options = { ...options, networkPolicy: options.networkPolicy || { enabled: false } };
  const state = {
    visited: new Set(),
    maxChildSitemaps: 50,
    childFetches: 0,
    options
  };
  return fetchSitemapEvidenceNode(sitemapUrl, fetchImpl, normalizeSitemapLimit(limit), state, true);
}

async function fetchSitemapEvidenceNode(sitemapUrl, fetchImpl, limit, state, isRoot) {
  const target = normalizeAbsoluteUrl(sitemapUrl);
  if (!target) return sitemapFailure(String(sitemapUrl || ""), null, "Invalid sitemap URL", { isRoot });
  if (state.visited.has(target)) {
    return sitemapFailure(target, null, "Sitemap cycle detected", { isRoot, cycle: true });
  }
  state.visited.add(target);
  try {
    const policy = await validateNetworkTarget(target, state.options.networkPolicy);
    if (!policy.allowed) return sitemapFailure(target, null, `${policy.reasonCode}: ${policy.reason}`, { isRoot });
    const redirectProbe = await traceRedirectChain(target, fetchImpl, 6, state.options);
    if (redirectProbe.failure) return sitemapFailure(target, null, `${redirectProbe.failure.reasonCode}: ${redirectProbe.failure.reason}`, { isRoot });
    const response = redirectProbe.response;
    const httpStatus = Number.isInteger(response.status) ? response.status : null;
    const httpOk = typeof response.ok === "boolean"
      ? response.ok && (httpStatus == null || httpStatus >= 200 && httpStatus < 300)
      : httpStatus != null && httpStatus >= 200 && httpStatus < 300;
    if (!httpOk || httpStatus == null) return sitemapFailure(target, httpStatus, `HTTP ${httpStatus == null ? "unknown" : httpStatus}`, { isRoot });
    const contentType = response.headers && typeof response.headers.get === "function"
      ? String(response.headers.get("content-type") || "")
      : "";
    const contentEncoding = response.headers && typeof response.headers.get === "function"
      ? String(response.headers.get("content-encoding") || "")
      : "";
    const body = await readSitemapBody(response, target, contentType, contentEncoding);
    const document = classifySitemapDocument(body, contentType);
    if (!document.valid) {
      return sitemapFailure(target, httpStatus, document.error, {
        isRoot,
        rootParsed: 0,
        kind: "malformed",
        malformed: true
      });
    }
    const isIndex = document.kind === "sitemap_index";
    const rawLocs = Array.from(body.matchAll(/<(?:[A-Za-z_][\w.-]*:)?loc\b[^>]*>\s*([^<]+?)\s*<\/(?:[A-Za-z_][\w.-]*:)?loc\s*>/gi)).map((match) => decodeXml(match[1]).trim()).filter(Boolean);
    const normalizedLocs = rawLocs
      .map((loc) => normalizeSitemapLoc(loc, target))
      .filter(Boolean);
    const invalidLocCount = rawLocs.length - normalizedLocs.length;
    const localErrors = invalidLocCount ? [`${invalidLocCount} invalid <loc> URL(s)`] : [];
    if (isIndex) {
      const nested = [];
      const childResults = [];
      const remainingChildBudget = Math.max(0, state.maxChildSitemaps - state.childFetches);
      const childLocs = uniqueUrls(normalizedLocs);
      const selectedChildren = childLocs.slice(0, remainingChildBudget);
      for (const loc of selectedChildren) {
        if (nested.length >= limit) break;
        state.childFetches += 1;
        const child = await fetchSitemapEvidenceNode(loc, fetchImpl, Math.max(0, limit - nested.length), state, false);
        childResults.push(child);
        nested.push(...child.urls);
      }
      const childRequested = childResults.reduce((sum, item) => sum + item.childRequested, 0);
      const childParsed = childResults.reduce((sum, item) => sum + item.childParsed, 0);
      const childErrors = childResults.flatMap((item) => item.errors || []);
      const failedChildren = childResults.reduce((sum, item) => sum + (Number.isInteger(item.failedChildCount) ? item.failedChildCount : item.status === "unavailable" ? 1 : 0), 0);
      const partialChildren = childResults.filter((item) => item.status === "partial").length;
      const observedRawDiscoveredUrls = childResults.reduce((sum, item) => sum + (Number.isFinite(item.rawDiscoveredUrls) ? item.rawDiscoveredUrls : 0), 0);
      const childCoverageComplete = selectedChildren.length === childLocs.length
        && childResults.length === selectedChildren.length
        && !failedChildren
        && !partialChildren
        && !invalidLocCount;
      const urls = uniqueUrls(nested).slice(0, limit);
      const returnedUrls = childCoverageComplete ? urls.length : null;
      const truncated = selectedChildren.length < childLocs.length
        || childResults.length < selectedChildren.length
        || observedRawDiscoveredUrls > limit
        || nested.length > limit;
      const errors = [...localErrors, ...childErrors];
      return withSitemapCompatibility({
        status: childCoverageComplete && !truncated ? "available" : "partial",
        sitemapUrl: target,
        httpStatus,
        kind: "sitemap_index",
        urls,
        rootRequested: isRoot ? 1 : 0,
        rootParsed: isRoot ? 1 : 0,
        childRequested: isRoot ? childRequested : childRequested + 1,
        childParsed: isRoot ? childParsed : childParsed + 1,
        rawDiscoveredUrls: childCoverageComplete ? observedRawDiscoveredUrls : null,
        returnedUrls,
        expectedChildCount: childLocs.length + childResults.reduce((sum, item) => sum + (Number.isInteger(item.expectedChildCount) ? item.expectedChildCount : 0), 0),
        failedChildCount: failedChildren,
        truncated,
        errors,
        children: childResults.map(({ urls: _urls, children: _children, ...item }) => item)
      });
    }
    const urls = uniqueUrls(normalizedLocs).slice(0, limit);
    const truncated = normalizedLocs.length > limit;
    return withSitemapCompatibility({
      status: truncated || invalidLocCount ? "partial" : "available",
      sitemapUrl: target,
      httpStatus,
      kind: "urlset",
      urls,
      rootRequested: isRoot ? 1 : 0,
      rootParsed: isRoot ? 1 : 0,
      childRequested: isRoot ? 0 : 1,
      childParsed: isRoot ? 0 : 1,
      rawDiscoveredUrls: normalizedLocs.length,
      returnedUrls: urls.length,
      expectedChildCount: 0,
      failedChildCount: 0,
      truncated,
      errors: localErrors,
      children: []
    });
  } catch (error) {
    return sitemapFailure(target, null, error.message || String(error), { isRoot });
  } finally {
    state.visited.delete(target);
  }
}

function sitemapFailure(sitemapUrl, httpStatus, error, options = {}) {
  return withSitemapCompatibility({
    status: "unavailable",
    sitemapUrl,
    httpStatus,
    kind: options.kind || "unknown",
    malformed: options.malformed === true,
    urls: [],
    rootRequested: options.isRoot ? 1 : 0,
    rootParsed: options.rootParsed ?? 0,
    childRequested: options.isRoot ? 0 : 1,
    childParsed: 0,
    rawDiscoveredUrls: null,
    returnedUrls: 0,
    expectedChildCount: null,
    failedChildCount: options.isRoot ? null : 1,
    truncated: null,
    errors: [String(error || "Unknown sitemap fetch error")],
    children: []
  });
}

function emptySitemapEvidence() {
  return withSitemapCompatibility({
    status: "not_requested",
    sitemapUrl: "",
    httpStatus: null,
    kind: "not_applicable",
    urls: [],
    rootRequested: 0,
    rootParsed: 0,
    childRequested: 0,
    childParsed: 0,
    rawDiscoveredUrls: null,
    returnedUrls: 0,
    expectedChildCount: null,
    failedChildCount: null,
    truncated: false,
    errors: [],
    children: []
  });
}

function classifySitemapDocument(body, contentType = "") {
  const source = String(body || "").replace(/^\uFEFF/, "");
  const htmlProbe = source
    .replace(/^\s*(?:<\?[\s\S]*?\?>\s*)*/, "")
    .replace(/^\s*(?:<!--[\s\S]*?-->\s*)*/, "");
  if (/^<!doctype\s+html\b|^<html(?:\s|>)/i.test(htmlProbe)) {
    return { valid: false, kind: "malformed", error: "Response is HTML, not a sitemap XML document" };
  }
  const withoutPreamble = source
    .replace(/^\s*(?:<\?[\s\S]*?\?>\s*)*/, "")
    .replace(/^\s*(?:<!--[\s\S]*?-->\s*)*/, "");
  const normalizedDocument = withoutPreamble.replace(/\s*(?:(?:<!--[\s\S]*?-->)|(?:<\?[\s\S]*?\?>))\s*$/, "");
  const root = normalizedDocument.match(/^<(urlset|sitemapindex)\b[^>]*>/i);
  if (!root) {
    const typeHint = /\btext\/html\b/i.test(contentType) ? " (response content type was text/html)" : "";
    return { valid: false, kind: "malformed", error: `Response is not a sitemapindex or urlset XML document${typeHint}` };
  }
  const tag = root[1].toLowerCase();
  const selfClosing = /\/\s*>$/.test(root[0]);
  if (!selfClosing && !new RegExp(`<\\/${tag}\\s*>\\s*$`, "i").test(normalizedDocument)) {
    return { valid: false, kind: "malformed", error: `Sitemap ${tag} root element is not closed` };
  }
  const otherRoot = tag === "urlset" ? "sitemapindex" : "urlset";
  if (new RegExp(`<${otherRoot}(?:\\s|>)`, "i").test(normalizedDocument)) {
    return { valid: false, kind: "malformed", error: "Response contains conflicting sitemap root elements" };
  }
  return { valid: true, kind: tag === "sitemapindex" ? "sitemap_index" : "urlset", error: "" };
}

async function readSitemapBody(response, target, contentType = "", contentEncoding = "") {
  const gzipCandidate = /\.gz(?:$|[?#])/i.test(String(target || "")) || /\bgzip\b/i.test(`${contentType} ${contentEncoding}`);
  if (!gzipCandidate || typeof response.arrayBuffer !== "function") {
    return String(await response.text() || "");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return gunzipSync(bytes).toString("utf8");
  }
  return bytes.toString("utf8");
}

function withSitemapCompatibility(evidence) {
  const errors = Array.isArray(evidence.errors) ? evidence.errors.filter(Boolean) : [];
  const parsedUrlCount = ["available", "partial"].includes(evidence.status)
    && Number.isFinite(evidence.returnedUrls)
    ? evidence.returnedUrls
    : null;
  return {
    ...evidence,
    statusCode: evidence.httpStatus,
    parsedUrlCount,
    observedChildCount: evidence.childRequested,
    error: errors.join("; ")
  };
}

function normalizeSitemapLimit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 100;
  return Math.max(0, Math.min(Math.floor(parsed), 50000));
}

function normalizeSitemapLoc(value, baseUrl) {
  const normalized = normalizeAbsoluteUrl(value, baseUrl);
  if (!normalized) return "";
  try {
    const parsed = new URL(normalized);
    return ["http:", "https:"].includes(parsed.protocol) ? normalized : "";
  } catch (_error) {
    return "";
  }
}

function extractTitle(html) {
  const match = String(html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return cleanText(match ? match[1] : "");
}

function extractMeta(html, name) {
  const pattern = new RegExp(`<meta[^>]+(?:name|property)=["']${escapeRegExp(name)}["'][^>]*>`, "i");
  const tag = String(html || "").match(pattern)?.[0] || "";
  return cleanText(attr(tag, "content"));
}

function extractLink(html, rel) {
  const tags = String(html || "").match(/<link[^>]+>/gi) || [];
  const tag = tags.find((item) => new RegExp(`\\brel=["'][^"']*${escapeRegExp(rel)}[^"']*["']`, "i").test(item));
  return tag ? attr(tag, "href") : "";
}

function nullableHeader(value) {
  const text = String(value == null ? "" : value).trim();
  return text || null;
}

function normalizeMimeType(value) {
  const normalized = String(value == null ? "" : value).trim().toLowerCase().split(";", 1)[0].trim();
  return normalized || null;
}

function isHtmlMimeType(value) {
  return value === "text/html" || value === "application/xhtml+xml";
}

function extractHttpCanonicalLinks(value, baseUrl) {
  if (value == null) return null;
  const candidates = [];
  for (const entry of splitHttpLinkHeader(String(value))) {
    const match = entry.match(/^\s*<([^>]+)>\s*((?:;[\s\S]*)?)$/);
    if (!match) continue;
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^;\s,]+))/i);
    const tokens = String(rel && (rel[1] || rel[2] || rel[3]) || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.includes("canonical")) continue;
    const canonical = normalizeAbsoluteUrl(match[1], baseUrl);
    if (canonical && /^https?:/i.test(canonical)) candidates.push(canonical);
  }
  return uniqueUrls(candidates);
}

function splitHttpLinkHeader(value) {
  const rows = [];
  let current = "";
  let quoted = false;
  let angleDepth = 0;
  for (const character of String(value || "")) {
    if (character === '"') quoted = !quoted;
    if (!quoted && character === "<") angleDepth += 1;
    if (!quoted && character === ">" && angleDepth > 0) angleDepth -= 1;
    if (character === "," && !quoted && angleDepth === 0) {
      if (current.trim()) rows.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  if (current.trim()) rows.push(current.trim());
  return rows;
}

function mergeRobotsEvidence(metaRobots, xRobotsTag) {
  const observed = [metaRobots, xRobotsTag].map(nullableHeader).filter(Boolean);
  return observed.length ? observed.join(", ") : null;
}

function extractHreflangs(html, baseUrl) {
  const tags = String(html || "").match(/<link[^>]+>/gi) || [];
  return tags
    .filter((tag) => /\brel=["'][^"']*alternate[^"']*["']/i.test(tag) && /\bhreflang=/i.test(tag))
    .map((tag) => ({
      lang: attr(tag, "hreflang"),
      href: normalizeAbsoluteUrl(attr(tag, "href"), baseUrl)
    }))
    .filter((row) => row.lang || row.href);
}

function extractH1(html) {
  const match = String(html || "").match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return cleanText(match ? stripTags(match[1]) : "");
}

function countTags(html, tagName) {
  return (String(html || "").match(new RegExp(`<${escapeRegExp(tagName)}\\b[^>]*>`, "gi")) || []).length;
}

function countLinks(html, rel) {
  const tags = String(html || "").match(/<link[^>]+>/gi) || [];
  return tags.filter((item) => new RegExp(`\\brel=["'][^"']*${escapeRegExp(rel)}[^"']*["']`, "i").test(item)).length;
}

function imageTags(html) {
  return String(html || "").match(/<img\b[^>]*>/gi) || [];
}

function countImages(html) {
  return imageTags(html).length;
}

function countImagesMissingAlt(html) {
  return imageTags(html).filter((tag) => !/\balt\s*=/i.test(tag)).length;
}

function countImagesMissingSize(html) {
  return imageTags(html).filter((tag) => !/\bwidth\s*=/i.test(tag) || !/\bheight\s*=/i.test(tag)).length;
}

function countJsonLd(html) {
  const blocks = Array.from(String(html || "").matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  let invalid = 0;
  blocks.forEach((match) => {
    try {
      JSON.parse(decodeXml(match[1]).trim());
    } catch (_error) {
      invalid += 1;
    }
  });
  return { total: blocks.length, invalid };
}

function extractJsonLdTypes(html) {
  const blocks = Array.from(String(html || "").matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  const types = [];
  blocks.forEach((match) => {
    try {
      collectJsonLdTypes(JSON.parse(decodeXml(match[1]).trim()), types);
    } catch (_error) {
      // Invalid JSON-LD is counted separately; do not infer schema types.
    }
  });
  return Array.from(new Set(types.filter(Boolean)));
}

function collectJsonLdTypes(value, types) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectJsonLdTypes(item, types));
    return;
  }
  if (!value || typeof value !== "object") return;
  const type = value["@type"];
  if (Array.isArray(type)) types.push(...type.map(String));
  else if (type) types.push(String(type));
  if (Array.isArray(value["@graph"])) value["@graph"].forEach((item) => collectJsonLdTypes(item, types));
}

function countMixedContent(html, pageUrl) {
  if (!/^https:/i.test(pageUrl || "")) return 0;
  const attrs = Array.from(String(html || "").matchAll(/\b(?:src|href)=["'](http:\/\/[^"']+)["']/gi));
  return attrs.length;
}

function extractLinks(html, baseUrl) {
  return uniqueUrls(extractLinkDetails(html, baseUrl).map((link) => link.targetUrl));
}

function extractLinkDetails(html, baseUrl) {
  const links = [];
  const matches = Array.from(String(html || "").matchAll(/<a\b([^>]*)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi));
  matches.forEach((match) => {
    const tag = `<a${match[1] || ""} href="${match[2] || ""}"${match[3] || ""}>`;
    const href = decodeXml(match[2] || "");
    const normalized = normalizeAbsoluteUrl(href, baseUrl);
    if (normalized && /^https?:/i.test(normalized)) {
      const rel = attr(tag, "rel");
      links.push({
        sourceUrl: normalizeAbsoluteUrl(baseUrl),
        targetUrl: normalized,
        href,
        anchor: cleanText(match[4] || ""),
        rel,
        nofollow: /\bnofollow\b/i.test(rel),
        sponsored: /\bsponsored\b/i.test(rel),
        ugc: /\bugc\b/i.test(rel),
        target: attr(tag, "target")
      });
    }
  });
  const seen = new Set();
  return links.filter((link) => {
    const key = `${normalizeUrlForSet(link.sourceUrl)}>${normalizeUrlForSet(link.targetUrl)}>${link.anchor}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function crawlEvidenceStatus(pages = [], discoveredUrls = pages.length) {
  if (!pages.length || pages.every((page) => page.fetchState === "unavailable")) return "unavailable";
  const incompletePage = pages.some((page) => page.fetchState !== "available"
    && !(page.httpStatusObserved === true && Number.isInteger(page.statusCode) && page.statusCode >= 300));
  if (incompletePage || discoveredUrls > pages.length) return "partial";
  return "available";
}

function observeRenderedLinks(evidence, baseUrl) {
  const normalizedEvidence = normalizeRenderEvidence(evidence);
  const truth = auditRenderEvidence(normalizedEvidence);
  const snapshot = normalizedEvidence && normalizedEvidence.snapshot;
  const state = truth.state;
  const sourceDeclaredState = normalizedEvidence && normalizedEvidence.declaredCaptureState;
  const finalKey = normalizeUrlForSet(normalizedEvidence && normalizedEvidence.finalUrl);
  const baseKey = normalizeUrlForSet(baseUrl);
  const snapshotLinks = Array.isArray(snapshot && snapshot.links) ? snapshot.links : null;
  const linksDirectlyObserved = truth.fieldEvidence
    && truth.fieldEvidence.links
    && truth.fieldEvidence.links.state === "observed";
  const directReceipt = normalizedEvidence
    && ["available", "partial"].includes(state)
    && (sourceDeclaredState === "partial" || truth.candidatePass === true)
    && finalKey
    && finalKey === baseKey
    && linksDirectlyObserved
    && snapshotLinks
    && (state === "available" || snapshotLinks.length > 0);
  if (!directReceipt) {
    return {
      links: null,
      linkDetails: null,
      evidenceState: "unknown",
      complete: null,
      reason: normalizedEvidence && normalizedEvidence.requested === false
        ? "not_requested"
        : "rendered_link_receipt_unvalidated"
    };
  }
  const links = uniqueUrls(snapshotLinks
    .map((link) => normalizeAbsoluteUrl(link, normalizedEvidence.finalUrl || baseUrl))
    .filter(Boolean));
  const details = Array.isArray(snapshot.linkDetails)
    ? snapshot.linkDetails.map((detail) => ({
        ...detail,
        sourceUrl: normalizeAbsoluteUrl(detail.sourceUrl || normalizedEvidence.finalUrl || baseUrl),
        targetUrl: normalizeAbsoluteUrl(detail.targetUrl, normalizedEvidence.finalUrl || baseUrl),
        provenance: ["rendered_dom"]
      })).filter((detail) => detail.targetUrl)
    : links.map((targetUrl) => ({
        sourceUrl: normalizeAbsoluteUrl(normalizedEvidence.finalUrl || baseUrl),
        targetUrl,
        anchor: "",
        rel: "",
        provenance: ["rendered_dom"]
      }));
  return {
    links,
    linkDetails: details,
    evidenceState: "observed",
    complete: state === "available",
    reason: state === "available" ? "validated_complete_capture" : "validated_partial_capture"
  };
}

function addObservedEdge(edges, sourceKey, targetKey) {
  if (!sourceKey || !targetKey) return;
  const targets = edges.get(sourceKey) || new Set();
  targets.add(targetKey);
  edges.set(sourceKey, targets);
}

function rawGraphStatus({ pages, crawledByKey, seedDiscovered, rawDiscovered, sitemapRequested, sitemapEvidence }) {
  if (!pages.length || pages.every((page) => page.fetchState === "unavailable")) return "unavailable";
  const comparablePages = pages.filter(comparableRawHtml);
  if (!comparablePages.length || comparablePages.every((page) => page.rawLinksEvidenceState !== "observed")) return "partial";
  // An observed HTTP error/non-HTML target can establish the status of an
  // already discovered edge, but it has no HTML outlink surface to make empty.
  const rawComplete = comparablePages.every((page) => page.rawLinksEvidenceState === "observed");
  const allObservedTargetsCrawled = [...rawDiscovered].every((key) => crawledByKey.has(key));
  const allSeedsCrawled = [...seedDiscovered].every((key) => crawledByKey.has(key));
  const sitemapComplete = !sitemapRequested || sitemapEvidence.status === "available" && sitemapEvidence.truncated === false;
  return rawComplete && allObservedTargetsCrawled && allSeedsCrawled && sitemapComplete ? "available" : "partial";
}

function renderedGraphStatus({ pages, crawledByKey, renderedDiscovered }) {
  const attempted = pages.filter((page) => page.renderedEvidence && page.renderedEvidence.requested === true);
  if (!attempted.length || attempted.every((page) => page.renderedLinksEvidenceState !== "observed")) return "unavailable";
  const everyPageAttempted = pages.length === attempted.length;
  const allComplete = everyPageAttempted && attempted.every((page) => page.renderedLinksEvidenceState === "observed" && page.renderedLinksComplete === true);
  const allObservedTargetsCrawled = [...renderedDiscovered].every((key) => crawledByKey.has(key));
  return allComplete && allObservedTargetsCrawled ? "available" : "partial";
}

function outlinkIssueEvidenceState(page, renderRequested) {
  if (page.rawLinksEvidenceState !== "observed") return "needs_data";
  if (!renderRequested) return "available";
  if (page.renderedLinksEvidenceState !== "observed") return "needs_data";
  return page.renderedLinksComplete === true ? "available" : "partial";
}

function observedOutlinkDetails(page) {
  const byTarget = new Map();
  for (const detail of [
    ...(Array.isArray(page.rawLinkDetails) ? page.rawLinkDetails : []),
    ...(Array.isArray(page.renderedLinkDetails) ? page.renderedLinkDetails : [])
  ]) {
    const targetUrl = normalizeAbsoluteUrl(detail && detail.targetUrl, page.url);
    if (!targetUrl) continue;
    const key = normalizeUrlForSet(targetUrl);
    const existing = byTarget.get(key) || { ...detail, targetUrl, provenance: [] };
    for (const provenance of Array.isArray(detail.provenance) ? detail.provenance : []) {
      if (!existing.provenance.includes(provenance)) existing.provenance.push(provenance);
    }
    byTarget.set(key, existing);
  }
  return Array.from(byTarget.values());
}

function uniqueOutlinkIssues(issues = []) {
  const seen = new Set();
  return issues.filter((issue) => {
    const key = `${issue.type || ""}>${normalizeUrlForSet(issue.sourceUrl)}>${normalizeUrlForSet(issue.targetUrl)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function crawlDepthRootKeys({ startUrl, explicitUrls, crawledByKey }) {
  const candidates = startUrl ? [startUrl] : explicitUrls;
  const roots = new Set();
  candidates.forEach((url) => {
    const page = crawledByKey.get(normalizeUrlForSet(url));
    const key = normalizeUrlForSet(page && page.url || url);
    if (key) roots.add(key);
  });
  return roots;
}

function shortestObservedDepths(rootKeys, edges) {
  const depths = new Map();
  const queue = [];
  rootKeys.forEach((key) => {
    depths.set(key, 0);
    queue.push(key);
  });
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const source = queue[cursor];
    const nextDepth = depths.get(source) + 1;
    (edges.get(source) || []).forEach((target) => {
      if (depths.has(target) && depths.get(target) <= nextDepth) return;
      depths.set(target, nextDepth);
      queue.push(target);
    });
  }
  return depths;
}

function buildOutlinkIssue(link, sourceUrl, crawledByKey, host) {
  const targetUrl = normalizeAbsoluteUrl(link && typeof link === "object"
    ? link.targetUrl || link.url || link.href
    : link, sourceUrl);
  if (!targetUrl) return null;
  const linkHost = normalizeHost(hostFromUrl(targetUrl));
  if (host && linkHost && linkHost !== host) return null;
  const page = crawledByKey.get(normalizeUrlForSet(targetUrl));
  if (!page || page.httpStatusObserved !== true || page.statusCode == null) return null;
  const provenance = Array.isArray(link && link.provenance) ? [...link.provenance] : [];
  if (page.statusCode >= 400) {
    return {
      type: "broken_link",
      sourceUrl,
      targetUrl,
      statusCode: page.statusCode,
      provenance,
      evidenceState: "observed"
    };
  }
  if ((page.redirectCount || 0) > 0) {
    return {
      type: (page.redirectCount || 0) > 1 ? "redirect_chain" : "internal_redirect",
      sourceUrl,
      targetUrl,
      finalUrl: page.url,
      redirectCount: page.redirectCount,
      chain: page.redirectChain || [],
      provenance,
      evidenceState: "observed"
    };
  }
  return null;
}

function buildHreflangReturnIssues(page, crawledByKey) {
  const alternates = Array.isArray(page.hreflangs) ? page.hreflangs : [];
  return alternates
    .filter((item) => item.href && !/^x-default$/i.test(item.lang || ""))
    .map((item) => {
      const target = crawledByKey.get(normalizeUrlForSet(item.href));
      if (!target || target.fetchState !== "available" || target.bodyObserved === false) return null;
      const targetLinksBack = (target.hreflangs || []).some((alternate) => normalizeUrlForSet(alternate.href) === normalizeUrlForSet(page.url));
      return targetLinksBack ? null : {
        type: "hreflang_missing_return",
        sourceUrl: page.url,
        targetUrl: item.href,
        lang: item.lang || "",
        targetHreflangs: target.hreflangs || []
      };
    })
    .filter(Boolean);
}

function visibleWordCount(html) {
  const source = String(html || "");
  const bodyMatch = source.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const text = cleanText(stripTags(String(bodyMatch ? bodyMatch[1] : source)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")));
  return text.match(/[A-Za-z0-9\u4e00-\u9fff]+/g)?.length || 0;
}

function stripInertMarkup(html) {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template>/gi, " ");
}

function attr(tag, name) {
  const match = String(tag || "").match(new RegExp(`\\b${escapeRegExp(name)}=["']([^"']*)["']`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function stripTags(value) {
  return String(value || "").replace(/<[^>]+>/g, " ");
}

function cleanText(value) {
  return decodeXml(stripTags(value)).replace(/\s+/g, " ").trim();
}

function decodeXml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'");
}

function absolutize(value, baseUrl) {
  return normalizeAbsoluteUrl(value, baseUrl);
}

function normalizeAbsoluteUrl(value, baseUrl = "") {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const parsed = baseUrl ? new URL(text, baseUrl) : new URL(text);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return "";
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function normalizeUrlForSet(value) {
  const normalized = normalizeAbsoluteUrl(value);
  if (!normalized) return "";
  return normalized;
}

function hostFromUrl(value) {
  try {
    return new URL(value).hostname;
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function byteLength(value) {
  if (typeof Buffer !== "undefined") return Buffer.byteLength(String(value || ""));
  return new TextEncoder().encode(String(value || "")).length;
}

function uniqueUrls(urls) {
  return Array.from(new Set(urls.filter(Boolean)));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export {
  crawlPage,
  crawlSite,
  extractLinkDetails,
  extractLinks,
  extractHreflangs,
  extractMeta,
  extractTitle,
  countImagesMissingAlt,
  countJsonLd,
  extractJsonLdTypes,
  countMixedContent,
  countTags,
  fetchSitemapUrls,
  fetchSitemapEvidence,
  summarizeRenderingCoverage,
  visibleWordCount
};

import { reviewTaskFields, visibilitySignals } from "./site-audit.mjs";

function buildInternalLinkGraph(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const latestAudit = siteAudits[siteAudits.length - 1] || null;
  const pages = normalizePages(latestAudit ? latestAudit.pages || [] : []);
  const pageMap = new Map(pages.map((page) => [normalizeUrl(page.url), page]));
  const edges = buildEdges(pages, pageMap, host);
  const graphEvidenceStatus = resolveGraphEvidenceStatus(latestAudit, pages);
  const metrics = buildMetrics(pages, edges, graphEvidenceStatus);
  const recommendations = graphEvidenceStatus === "available"
    ? buildRecommendations({ pages, edges, metrics, db, host })
    : [];
  const tasks = buildInternalLinkTasks(recommendations, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `internal_link_graph_${Date.now()}`,
    createdAt: input.createdAt || new Date().toISOString(),
    site: String(input.site || host || ""),
    host,
    sourceAuditId: latestAudit ? latestAudit.id : "",
    evidenceStatus: graphEvidenceStatus,
    crawlCoverage: latestAudit && latestAudit.crawlCoverage ? latestAudit.crawlCoverage : null,
    pageCount: pages.length,
    edgeCount: graphEvidenceStatus === "available" ? edges.length : null,
    observedEdgeCount: observedEdgeCount(edges, graphEvidenceStatus),
    recommendationCount: recommendations.length,
    taskCount: tasks.length,
    pages,
    edges,
    metrics,
    recommendations,
    tasks,
    summary: summarizeGraph({ pages, edges, metrics, recommendations, tasks, graphEvidenceStatus }),
    integrity: [
      "Internal link graph prioritizes provenance-aware raw-HTML and rendered-DOM link observations from crawled Site Audit pages; legacy positive edges can remain visible but cannot unlock graph conclusions.",
      "Orphan, weak-link and crawl-depth conclusions require an explicitly available combined graph plus independently complete per-page link receipts; incomplete or legacy coverage stays needs_data.",
      "Recommendations expose semantic similarity, graph community, source-sentence evidence, anchor diversity and UI placement cost; missing evidence stays needs_data.",
      "A candidate sentence is lexical evidence, not proof that a link belongs there or will improve rankings.",
      "Every link addition is a navigation_or_link_ui change that requires preview, UX Guard and human approval before apply or publish.",
      "Tasks require proof before they can be marked verified."
    ]
  };
}

function normalizePages(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const visibility = visibilitySignals(row);
    const observationSource = Array.isArray(row.linkObservations)
      ? "linkObservations"
      : Array.isArray(row.linkDiscovery)
        ? "linkDiscovery"
        : "";
    return {
      url: row.url || "",
      title: row.title || "",
      h1: row.h1 || "",
      canonical: row.canonical || "",
      statusCode: visibility.status,
      indexable: visibility.indexable,
      depth: nullableNumber(row.depth),
      inlinks: nullableNumber(row.inlinks),
      inSitemap: row.inSitemap,
      wordCount: nullableNumber(row.wordCount),
      pageType: row.pageType || "generic",
      pageRole: row.pageRole || "",
      text: [row.text, row.bodyText, row.visibleText, row.description, row.title, row.h1].filter(Boolean).join(" "),
      primaryCtaCount: nullableNumber(row.primaryCtaCount),
      graphEvidenceStatus: normalizeEvidenceStatus(row.graphEvidenceStatus),
      linkObservationSource: observationSource,
      linkObservations: observationSource ? structuredCloneRows(row[observationSource]) : null,
      linkDiscovery: Array.isArray(row.linkDiscovery) ? structuredCloneRows(row.linkDiscovery) : null,
      hasSeparateLinkObservations: Array.isArray(row.linkObservations),
      rawLinks: Array.isArray(row.rawLinks) ? [...row.rawLinks] : null,
      rawLinkDetails: Array.isArray(row.rawLinkDetails) ? structuredCloneRows(row.rawLinkDetails) : null,
      rawLinksEvidenceState: String(row.rawLinksEvidenceState || "").toLowerCase(),
      renderedLinks: Array.isArray(row.renderedLinks) ? [...row.renderedLinks] : null,
      renderedLinkDetails: Array.isArray(row.renderedLinkDetails) ? structuredCloneRows(row.renderedLinkDetails) : null,
      renderedLinksEvidenceState: String(row.renderedLinksEvidenceState || "").toLowerCase(),
      renderedLinksComplete: row.renderedLinksComplete === true ? true : row.renderedLinksComplete === false ? false : null,
      linkEvidenceDeclared: row.linkEvidenceDeclared === true,
      linkDetails: Array.isArray(row.linkDetails) ? structuredCloneRows(row.linkDetails) : null,
      links: Array.isArray(row.links) ? [...row.links] : null
    };
  }).filter((page) => page.url);
}

function buildEdges(pages, pageMap, host) {
  const edges = [];
  pages.forEach((page) => {
    const details = page.linkObservationSource
      ? observationEdges(page)
      : Array.isArray(page.linkDetails) && page.linkDetails.length
        ? page.linkDetails
        : (page.links || []).map((targetUrl) => ({ sourceUrl: page.url, targetUrl, anchor: "", rel: "", provenance: ["legacy_links"] }));
    details.forEach((link, index) => {
      const sourceUrl = link.sourceUrl || page.url;
      const targetUrl = absoluteUrl(link.targetUrl || link.url || link.href || "", sourceUrl);
      if (!targetUrl) return;
      const targetHost = normalizeHost(hostFromUrl(targetUrl));
      if (host && targetHost && targetHost !== host) return;
      const sourceKey = normalizeUrl(sourceUrl);
      const targetKey = normalizeUrl(targetUrl);
      if (!sourceKey || !targetKey || sourceKey === targetKey) return;
      edges.push({
        id: `edge_${hashText(`${sourceKey}>${targetKey}>${link.anchor || ""}>${index}`)}`,
        sourceUrl,
        targetUrl,
        sourceKey,
        targetKey,
        anchor: link.anchor || "",
        rel: link.rel || "",
        nofollow: Boolean(link.nofollow),
        observedInRaw: link.observedInRaw === true,
        observedInRendered: link.observedInRendered === true,
        provenance: unique(Array.isArray(link.provenance) ? link.provenance : []),
        targetKnown: pageMap.has(targetKey)
      });
    });
  });
  const seen = new Set();
  return edges.filter((edge) => {
    const key = `${edge.sourceKey}>${edge.targetKey}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildMetrics(pages, edges, graphEvidenceStatus = "needs_data") {
  const outgoing = groupBy(edges, "sourceKey");
  const incoming = groupBy(edges, "targetKey");
  const communities = buildCommunities(pages, edges);
  return pages.map((page) => {
    const key = normalizeUrl(page.url);
    const inEdges = incoming.get(key) || [];
    const outEdges = outgoing.get(key) || [];
    const observedInlinks = graphEvidenceStatus === "available" ? inEdges.length : null;
    const linkCoverageAvailable = graphEvidenceStatus === "available" && observedInlinks != null;
    return {
      url: page.url,
      key,
      title: page.title,
      h1: page.h1,
      indexable: page.indexable,
      depth: linkCoverageAvailable ? page.depth : null,
      inlinks: observedInlinks,
      outlinks: graphEvidenceStatus === "available" ? outEdges.length : null,
      uniqueSourcePages: linkCoverageAvailable ? new Set(inEdges.map((edge) => edge.sourceKey)).size : null,
      uniqueTargetPages: linkCoverageAvailable ? new Set(outEdges.map((edge) => edge.targetKey)).size : null,
      anchors: linkCoverageAvailable ? unique(inEdges.map((edge) => edge.anchor).filter(Boolean)).slice(0, 10) : [],
      anchorDiversity: linkCoverageAvailable ? anchorDiversity(inEdges) : unknownAnchorDiversity(),
      communityId: linkCoverageAvailable ? communities.get(key) || "" : "",
      pageType: page.pageType,
      pageRole: page.pageRole,
      linkEvidenceStatus: linkCoverageAvailable ? "available" : "needs_data",
      isOrphan: linkCoverageAvailable && typeof page.indexable === "boolean" ? page.indexable && observedInlinks === 0 : null,
      isDeep: linkCoverageAvailable && typeof page.indexable === "boolean" && page.depth != null ? page.indexable && page.depth >= 4 : null,
      isWeak: linkCoverageAvailable && typeof page.indexable === "boolean" ? page.indexable && observedInlinks > 0 && observedInlinks < 2 : null
    };
  });
}

function buildRecommendations({ pages, edges, metrics, db, host }) {
  const hubs = chooseHubPages(metrics);
  const pagesByKey = new Map(pages.map((page) => [normalizeUrl(page.url), page]));
  const metricsByKey = new Map(metrics.map((metric) => [metric.key, metric]));
  const briefTargets = buildBriefTargets(db, host);
  const matrixTargets = buildMatrixTargets(db, host);
  const targetKeywords = new Map([...matrixTargets, ...briefTargets].map((item) => [normalizeUrl(item.url), item]));
  const existing = new Set(edges.map((edge) => `${edge.sourceKey}>${edge.targetKey}`));
  const recommendations = [];
  metrics.forEach((metric) => {
    if (!metric.indexable) return;
    const targetInfo = targetKeywords.get(metric.key) || inferTargetInfo(metric);
    const graphIssue = metric.isOrphan || metric.isWeak || metric.isDeep;
    if (graphIssue) {
      const candidateSources = hubs
        .filter((hub) => hub.key !== metric.key)
        .filter((hub) => !existing.has(`${hub.key}>${metric.key}`))
        .map((hub) => scoreLinkCandidate({
          sourceMetric: hub,
          sourcePage: pagesByKey.get(hub.key) || {},
          targetMetric: metric,
          targetPage: pagesByKey.get(metric.key) || {},
          targetInfo
        }))
        .sort(compareLinkCandidates);
      const semanticallyMatched = candidateSources.filter((candidate) => candidate.semanticRelevance > 0 || candidate.sourceSentence);
      const sources = (semanticallyMatched.length ? semanticallyMatched : candidateSources).slice(0, metric.isOrphan ? 3 : 2);
      sources.forEach((source, index) => {
        const existingAnchors = metric.anchorDiversity && metric.anchorDiversity.anchors || [];
        const proposedAnchor = naturalAnchor(targetInfo.anchor || targetInfo.keyword || metric.h1 || metric.title || "relevant page", existingAnchors);
        const evidenceStatus = source.sourceSentence && source.placementCost.status !== "needs_data" ? "candidate_supported" : "needs_data";
        recommendations.push({
          id: `internal_link_rec_${hashText(`${source.url}>${metric.url}>${targetInfo.keyword || targetInfo.anchor}`)}`,
          priority: metric.isOrphan || metric.isDeep ? "P2" : "P3",
          category: metric.isOrphan ? "orphan_page" : metric.isDeep ? "crawl_depth" : "hub_spoke",
          sourceUrl: source.url,
          targetUrl: metric.url,
          anchor: proposedAnchor,
          reason: recommendationReason(metric, targetInfo),
          status: "manual_review",
          automationPermission: "propose",
          changeType: "navigation_or_link_ui",
          uxGuardRequired: true,
          sourceSentence: source.sourceSentence,
          sourceSentenceLocator: source.sourceSentenceLocator,
          semanticRelevance: source.semanticRelevance,
          sameCommunity: source.sameCommunity,
          sourceCommunityId: source.communityId,
          targetCommunityId: metric.communityId,
          anchorDiversity: metric.anchorDiversity,
          placementCost: source.placementCost,
          evidenceStatus,
          contraindications: [
            "Do not add the link when it competes with the primary CTA or changes the sentence meaning.",
            "Do not force an exact-match anchor or repeat an anchor merely to satisfy the graph.",
            "Do not apply without desktop/mobile UX Guard and human approval."
          ],
          evidence: {
            targetInlinks: metric.inlinks,
            targetDepth: metric.depth,
            targetKeyword: targetInfo.keyword || "",
            sourceOutlinks: source.outlinks,
            sourceInlinks: source.inlinks,
            sourceSentence: source.sourceSentence,
            sourceSentenceLocator: source.sourceSentenceLocator,
            semanticRelevance: source.semanticRelevance,
            sameCommunity: source.sameCommunity,
            sourceCommunityId: source.communityId,
            targetCommunityId: metric.communityId,
            anchorDiversity: metric.anchorDiversity,
            placementCost: source.placementCost,
            evidenceStatus,
            order: index + 1
          }
        });
      });
    }
  });
  return recommendations.slice(0, 100);
}

function buildInternalLinkTasks(recommendations, input = {}) {
  const now = new Date().toISOString();
  return recommendations
    .filter((item) => ["P1", "P2"].includes(item.priority))
    .map((item, index) => ({
      id: `internal_link_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "internal_link_graph",
      site: input.site || input.host || "",
      host: input.host || "",
      url: item.targetUrl,
      evidenceId: item.id,
      status: "todo",
      ...reviewTaskFields(),
      category: "internal_link",
      title: `Review internal link candidate: ${item.anchor}`,
      why: item.reason,
      how: item.sourceSentence
        ? `Preview a natural link from ${item.sourceUrl} to ${item.targetUrl} near the candidate sentence "${item.sourceSentence}". Use "${item.anchor}" only when it reads naturally and does not compete with the primary CTA.`
        : `Collect a real source-sentence and placement candidate on ${item.sourceUrl} before previewing a link to ${item.targetUrl}. Do not insert a link solely because the graph selected this page.`,
      keyword: item.anchor,
      changeType: "navigation_or_link_ui",
      approvalRequired: true,
      evidence: [item.evidence],
      verificationSteps: [
        "Confirm the source sentence, destination intent, semantic relevance and anchor diversity with a human reviewer.",
        "Preview the source page at desktop and mobile widths and run overlap, CTA and screen-reader checks.",
        "Obtain explicit apply approval; publishing requires a separate approval record.",
        "Re-run site crawl.",
        "Confirm the internal link graph contains the source-target edge.",
        "Attach the new graph snapshot id as proof."
      ],
      proof: { required: true, status: "missing", note: "Verified requires UX Guard, approval and a later crawl/graph snapshot. Link presence does not prove ranking, citation or conversion improvement." }
    }));
}

function chooseHubPages(metrics) {
  return metrics
    .filter((item) => item.indexable)
    .sort((a, b) => {
      const homeA = /\/(?:en|zh|ja)?\/?$/.test(pathFromUrl(a.url)) ? 1 : 0;
      const homeB = /\/(?:en|zh|ja)?\/?$/.test(pathFromUrl(b.url)) ? 1 : 0;
      return homeB - homeA || b.inlinks - a.inlinks || b.outlinks - a.outlinks;
    })
    .slice(0, 12);
}

function scoreLinkCandidate({ sourceMetric, sourcePage, targetMetric, targetPage, targetInfo }) {
  const targetTerms = tokenize([targetInfo.keyword, targetInfo.anchor, targetMetric.h1, targetMetric.title, targetPage.text].filter(Boolean).join(" "));
  const sourceTerms = tokenize([sourceMetric.h1, sourceMetric.title, sourcePage.text].filter(Boolean).join(" "));
  const sourceSentence = candidateSentence(sourcePage.text, targetTerms);
  const semanticRelevance = lexicalRelevance(sourceTerms, targetTerms);
  const sameCommunity = Boolean(sourceMetric.communityId && targetMetric.communityId && sourceMetric.communityId === targetMetric.communityId);
  const placementCost = estimatePlacementCost(sourcePage, sourceMetric);
  return {
    ...sourceMetric,
    semanticRelevance,
    sameCommunity,
    communityId: sourceMetric.communityId,
    sourceSentence: sourceSentence.text,
    sourceSentenceLocator: sourceSentence.locator,
    placementCost,
    candidateScore: semanticRelevance * 100 + (sameCommunity ? 12 : 0) + Math.min(sourceMetric.inlinks, 10) - placementCost.numericCost
  };
}

function compareLinkCandidates(left, right) {
  return right.candidateScore - left.candidateScore || right.semanticRelevance - left.semanticRelevance || right.inlinks - left.inlinks || left.url.localeCompare(right.url);
}

function candidateSentence(text, targetTerms) {
  const sentences = String(text || "").split(/(?<=[.!?。！？])\s+|[\r\n]+/).map((item) => item.trim()).filter((item) => item.length >= 20);
  if (!sentences.length || !targetTerms.length) return { text: "", locator: "" };
  const ranked = sentences.map((sentence, index) => ({ sentence, index, score: lexicalRelevance(tokenize(sentence), targetTerms) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  if (!ranked[0] || ranked[0].score <= 0) return { text: "", locator: "" };
  return { text: ranked[0].sentence.slice(0, 280), locator: `visible_text_sentence_${ranked[0].index + 1}` };
}

function lexicalRelevance(sourceTerms, targetTerms) {
  const source = new Set(sourceTerms.filter((term) => term.length > 2));
  const target = new Set(targetTerms.filter((term) => term.length > 2));
  if (!source.size || !target.size) return 0;
  const overlap = [...target].filter((term) => source.has(term)).length;
  return Math.round((overlap / Math.sqrt(source.size * target.size)) * 1000) / 1000;
}

function estimatePlacementCost(sourcePage, sourceMetric) {
  if (sourcePage.primaryCtaCount == null || !sourcePage.text) {
    return { status: "needs_data", level: "unknown", numericCost: 20, reason: "Visible text and primary CTA evidence are required to estimate placement cost." };
  }
  const linkLoad = Number(sourceMetric.outlinks || 0);
  const ctaLoad = Number(sourcePage.primaryCtaCount || 0);
  const level = ctaLoad > 1 || linkLoad > 40 ? "high" : ctaLoad === 1 || linkLoad > 20 ? "medium" : "low";
  return { status: "observed", level, numericCost: level === "high" ? 30 : level === "medium" ? 15 : 5, reason: `Observed primaryCtaCount=${ctaLoad}; outlinks=${linkLoad}. Visual hierarchy still requires UX Guard.` };
}

function anchorDiversity(edges) {
  const anchors = edges.map((edge) => normalizeAnchor(edge.anchor)).filter(Boolean);
  const counts = countValues(anchors);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    anchorCount: anchors.length,
    uniqueAnchorCount: counts.size,
    topAnchor: top[0]?.[0] || "",
    topAnchorShare: anchors.length ? Math.round((Number(top[0]?.[1] || 0) / anchors.length) * 1000) / 1000 : "",
    anchors: [...counts.keys()].slice(0, 20),
    status: anchors.length ? "observed" : "needs_data"
  };
}

function unknownAnchorDiversity() {
  return {
    anchorCount: null,
    uniqueAnchorCount: null,
    topAnchor: null,
    topAnchorShare: null,
    anchors: [],
    status: "needs_data"
  };
}

function naturalAnchor(candidate, existingAnchors) {
  const clean = String(candidate || "relevant page").trim();
  const normalizedExisting = new Set((existingAnchors || []).map(normalizeAnchor));
  if (!normalizedExisting.has(normalizeAnchor(clean))) return clean;
  return `${clean} guide`;
}

function buildCommunities(pages, edges) {
  const adjacency = new Map(pages.map((page) => [normalizeUrl(page.url), new Set()]));
  edges.forEach((edge) => {
    if (!adjacency.has(edge.sourceKey) || !adjacency.has(edge.targetKey)) return;
    adjacency.get(edge.sourceKey).add(edge.targetKey);
    adjacency.get(edge.targetKey).add(edge.sourceKey);
  });
  const result = new Map();
  let index = 0;
  [...adjacency.keys()].sort().forEach((key) => {
    if (result.has(key)) return;
    index += 1;
    const communityId = `community_${index}`;
    const queue = [key];
    result.set(key, communityId);
    while (queue.length) {
      const current = queue.shift();
      [...(adjacency.get(current) || [])].sort().forEach((neighbor) => {
        if (result.has(neighbor)) return;
        result.set(neighbor, communityId);
        queue.push(neighbor);
      });
    }
  });
  return result;
}

function tokenize(value) {
  return String(value || "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function normalizeAnchor(value) {
  return tokenize(value).join(" ");
}

function countValues(values) {
  return values.reduce((map, value) => {
    map.set(value, (map.get(value) || 0) + 1);
    return map;
  }, new Map());
}

function buildBriefTargets(db, host) {
  return (db.contentBriefs || [])
    .filter((brief) => !host || normalizeHost(brief.host || brief.site || brief.targetUrl) === host || hostFromUrl(brief.targetUrl) === host)
    .map((brief) => ({ url: brief.targetUrl || "", keyword: brief.keyword || "", anchor: brief.keyword || brief.h1 || brief.title || "" }))
    .filter((item) => item.url);
}

function buildMatrixTargets(db, host) {
  return (db.keywordMatrices || [])
    .filter((snapshot) => !host || snapshot.host === host || normalizeHost(snapshot.site) === host)
    .flatMap((snapshot) => snapshot.matrix || [])
    .map((row) => ({ url: row.myLandingPage || row.recommendedUrl || "", keyword: row.keyword || "", anchor: row.keyword || "" }))
    .filter((item) => item.url);
}

function inferTargetInfo(metric) {
  return {
    url: metric.url,
    keyword: "",
    anchor: metric.h1 || metric.title || pathFromUrl(metric.url).split("/").filter(Boolean).pop() || "relevant page"
  };
}

function recommendationReason(metric, targetInfo) {
  if (metric.isOrphan) return `Target page has no discovered internal inlinks. ${targetInfo.keyword ? `It is mapped to keyword "${targetInfo.keyword}".` : ""}`.trim();
  if (metric.isDeep) return `Target page is at crawl depth ${metric.depth}, so important links should be closer to hub pages.`;
  return `Target page has weak internal link support.${targetInfo.keyword ? ` Its keyword mapping ("${targetInfo.keyword}") is context for human review, not evidence of the graph issue.` : ""}`;
}

function summarizeGraph({ pages, edges, metrics, recommendations, tasks, graphEvidenceStatus }) {
  const indexableKnown = metrics.length > 0 && metrics.every((item) => typeof item.indexable === "boolean");
  const indexableMetrics = metrics.filter((item) => item.indexable === true);
  const completeBooleanCount = (field) => graphEvidenceStatus === "available"
    && indexableKnown
    && indexableMetrics.every((item) => typeof item[field] === "boolean")
      ? indexableMetrics.filter((item) => item[field] === true).length
      : null;
  return {
    pages: pages.length,
    edges: graphEvidenceStatus === "available" ? edges.length : null,
    observedEdges: observedEdgeCount(edges, graphEvidenceStatus),
    indexablePages: indexableKnown ? indexableMetrics.length : null,
    orphanPages: completeBooleanCount("isOrphan"),
    deepPages: completeBooleanCount("isDeep"),
    weakPages: completeBooleanCount("isWeak"),
    recommendations: recommendations.length,
    tasks: tasks.length,
    averageInlinks: indexableKnown ? average(indexableMetrics.map((item) => item.inlinks)) : null,
    averageOutlinks: indexableKnown ? average(indexableMetrics.map((item) => item.outlinks)) : null
  };
}

function filterByHost(rows, host, valueFn) {
  if (!host) return rows;
  return rows.filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host;
  });
}

function resolveGraphEvidenceStatus(audit, pages) {
  if (!audit || !pages.length) return "unavailable";
  if (!["local_runtime", "verified_fixture"].includes(String(audit.evidenceOrigin || ""))) return "needs_data";
  const coverage = audit.crawlCoverage || audit.crawl || {};
  const declared = normalizeEvidenceStatus(coverage.graphEvidenceStatus);
  if (["partial", "unavailable", "needs_data"].includes(declared)) return declared;
  if (declared !== "available") return "needs_data";
  const crawlDeclared = normalizeEvidenceStatus(coverage.evidenceStatus);
  const rawDeclared = normalizeEvidenceStatus(coverage.rawGraphEvidenceStatus);
  const renderedDeclared = normalizeRenderedGraphStatus(coverage.renderedGraphEvidenceStatus);
  const crawledPages = nullableNumber(coverage.crawledPages);
  const discoveredUrls = nullableNumber(coverage.discoveredUrls);
  const availablePages = nullableNumber(coverage.availablePages);
  const partialPages = nullableNumber(coverage.partialPages);
  const unavailablePages = nullableNumber(coverage.unavailablePages);
  const countsComplete = crawlDeclared === "available"
    && crawledPages === pages.length
    && discoveredUrls === crawledPages
    && availablePages === crawledPages
    && partialPages === 0
    && unavailablePages === 0;
  const channelsComplete = rawDeclared === "available"
    && ["available", "not_requested"].includes(renderedDeclared);
  const receiptsComplete = pages.every((page) => completePageLinkEvidence(page, renderedDeclared));
  const targetsComplete = allObservedInternalTargetsCrawled(pages, normalizeHost(audit.host || audit.site));
  if (countsComplete && channelsComplete && receiptsComplete && targetsComplete) return "available";
  return "needs_data";
}

function completePageLinkEvidence(page, renderedDeclared) {
  if (page.graphEvidenceStatus !== "available"
    || page.linkObservationSource === ""
    || !Array.isArray(page.linkObservations)
    || page.rawLinksEvidenceState !== "observed"
    || !Array.isArray(page.rawLinks)
    || !Array.isArray(page.rawLinkDetails)) return false;
  if (renderedDeclared === "available" && (page.renderedLinksEvidenceState !== "observed"
    || page.renderedLinksComplete !== true
    || !Array.isArray(page.renderedLinks)
    || !Array.isArray(page.renderedLinkDetails))) return false;
  if (renderedDeclared === "not_requested" && (page.renderedLinksEvidenceState !== "unknown" || page.renderedLinks != null || page.renderedLinkDetails != null || page.renderedLinksComplete != null)) return false;

  const observations = page.linkObservations;
  if (!observations.every(validLinkObservation)) return false;
  if (page.hasSeparateLinkObservations && Array.isArray(page.linkDiscovery)
    && !sameObservationReceipts(observations, page.linkDiscovery, page.url)) return false;
  if (![...(page.rawLinkDetails || []), ...(page.renderedLinkDetails || [])].every((detail) => detailBelongsToPage(detail, page.url))) return false;
  const observationRaw = observationTargets(observations.filter((item) => item.observedInRaw === true), page.url);
  const observationRendered = observationTargets(observations.filter((item) => item.observedInRendered === true), page.url);
  const rawTargets = linkTargets(page.rawLinks, page.url);
  const rawDetailTargets = detailTargets(page.rawLinkDetails, page.url);
  if (!sameStringSet(observationRaw, rawTargets) || !sameStringSet(rawTargets, rawDetailTargets)) return false;
  if (renderedDeclared === "available") {
    const renderedTargets = linkTargets(page.renderedLinks, page.url);
    const renderedDetailTargets = detailTargets(page.renderedLinkDetails, page.url);
    if (!sameStringSet(observationRendered, renderedTargets) || !sameStringSet(renderedTargets, renderedDetailTargets)) return false;
  } else if (observationRendered.size) {
    return false;
  }
  return true;
}

function validLinkObservation(item) {
  if (!item || typeof item !== "object") return false;
  const target = item.targetUrl || item.url || item.href;
  const raw = item.observedInRaw === true;
  const rendered = item.observedInRendered === true;
  const provenance = new Set(Array.isArray(item.provenance) ? item.provenance : []);
  if (!target || !absoluteUrl(target) || (!raw && !rendered)) return false;
  if (raw !== provenance.has("raw_html") || rendered !== provenance.has("rendered_dom")) return false;
  return true;
}

function detailBelongsToPage(detail, pageUrl) {
  if (!detail || typeof detail !== "object") return false;
  const source = absoluteUrl(detail.sourceUrl || pageUrl, pageUrl);
  const target = absoluteUrl(detail.targetUrl || detail.url || detail.href || "", pageUrl);
  return Boolean(target) && normalizeUrl(source) === normalizeUrl(pageUrl);
}

function observationEdges(page) {
  const rawDetails = detailsByTarget(page.rawLinkDetails, page.url);
  const renderedDetails = detailsByTarget(page.renderedLinkDetails, page.url);
  const merged = new Map();
  page.linkObservations.forEach((observation) => {
    const targetUrl = absoluteUrl(observation.targetUrl || observation.url || observation.href || "", page.url);
    const targetKey = normalizeUrl(targetUrl);
    if (!targetKey) return;
    const previous = merged.get(targetKey) || {
      targetUrl,
      observedInRaw: false,
      observedInRendered: false,
      provenance: []
    };
    previous.observedInRaw = previous.observedInRaw || observation.observedInRaw === true;
    previous.observedInRendered = previous.observedInRendered || observation.observedInRendered === true;
    previous.provenance = unique([...previous.provenance, ...(Array.isArray(observation.provenance) ? observation.provenance : [])]);
    merged.set(targetKey, previous);
  });
  return [...merged.entries()].map(([targetKey, observation]) => {
    const details = [...(rawDetails.get(targetKey) || []), ...(renderedDetails.get(targetKey) || [])];
    const detail = details[0] || {};
    return {
      ...detail,
      sourceUrl: detail.sourceUrl || page.url,
      targetUrl: observation.targetUrl,
      observedInRaw: observation.observedInRaw === true,
      observedInRendered: observation.observedInRendered === true,
      provenance: observation.provenance
    };
  });
}

function detailsByTarget(rows, baseUrl) {
  const map = new Map();
  (rows || []).forEach((row) => {
    const key = normalizeUrl(absoluteUrl(row.targetUrl || row.url || row.href || "", baseUrl));
    if (!key) return;
    const values = map.get(key) || [];
    values.push(row);
    map.set(key, values);
  });
  return map;
}

function observationTargets(rows, baseUrl) {
  return new Set(rows.map((row) => normalizeUrl(absoluteUrl(row.targetUrl || row.url || row.href || "", baseUrl))).filter(Boolean));
}

function linkTargets(rows, baseUrl) {
  return new Set((rows || []).map((value) => normalizeUrl(absoluteUrl(value, baseUrl))).filter(Boolean));
}

function detailTargets(rows, baseUrl) {
  return new Set((rows || []).map((row) => normalizeUrl(absoluteUrl(row.targetUrl || row.url || row.href || "", baseUrl))).filter(Boolean));
}

function sameStringSet(left, right) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function sameObservationReceipts(left, right, baseUrl) {
  const signatures = (rows) => new Set(rows.map((item) => {
    if (!validLinkObservation(item)) return "invalid";
    return [
      normalizeUrl(absoluteUrl(item.targetUrl || item.url || item.href || "", baseUrl)),
      item.observedInRaw === true ? "raw" : "",
      item.observedInRendered === true ? "rendered" : "",
      unique(Array.isArray(item.provenance) ? item.provenance : []).sort().join(",")
    ].join("|");
  }));
  return sameStringSet(signatures(left), signatures(right));
}

function allObservedInternalTargetsCrawled(pages, auditHost) {
  const pageKeys = new Set(pages.map((page) => normalizeUrl(page.url)).filter(Boolean));
  const host = auditHost || normalizeHost(hostFromUrl(pages[0]?.url));
  return pages.every((page) => Array.isArray(page.linkObservations) && page.linkObservations.every((item) => {
    const target = absoluteUrl(item.targetUrl || item.url || item.href || "", page.url);
    if (!target) return false;
    const targetHost = normalizeHost(hostFromUrl(target));
    return targetHost !== host || pageKeys.has(normalizeUrl(target));
  }));
}

function observedEdgeCount(edges, graphEvidenceStatus) {
  return edges.length > 0 || graphEvidenceStatus === "available" ? edges.length : null;
}

function normalizeEvidenceStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  return ["available", "partial", "unavailable", "needs_data"].includes(status) ? status : "";
}

function normalizeRenderedGraphStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  return ["available", "partial", "unavailable", "needs_data", "not_requested"].includes(status) ? status : "needs_data";
}

function nullableNumber(value) {
  if (value == null || typeof value === "boolean" || String(value).trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function groupBy(rows, field) {
  const map = new Map();
  rows.forEach((row) => {
    const key = row[field] || "";
    const list = map.get(key) || [];
    list.push(row);
    map.set(key, list);
  });
  return map;
}

function average(values) {
  const nums = values.filter((value) => value != null && value !== "").map(Number).filter((value) => Number.isFinite(value));
  return nums.length ? nums.reduce((sum, value) => sum + value, 0) / nums.length : null;
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function structuredCloneRows(rows) {
  return rows.map((row) => row && typeof row === "object" ? { ...row, provenance: Array.isArray(row.provenance) ? [...row.provenance] : row.provenance } : row);
}

function absoluteUrl(value, baseUrl) {
  try {
    const parsed = new URL(String(value || ""), baseUrl || undefined);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return "";
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return String(value || "").split(/[?#]/, 1)[0].replace(/\/$/, "");
  }
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname;
  } catch (_error) {
    return String(value || "");
  }
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildInternalLinkGraph,
  buildInternalLinkTasks
};

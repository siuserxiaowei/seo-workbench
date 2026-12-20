import { buildInternalLinkGraph } from "./internal-link-graph.mjs";
import { buildAndStoreInternalLinkGraph } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function declareCompleteRawGraph(audit) {
  audit.evidenceOrigin = "verified_fixture";
  audit.crawlCoverage = {
    ...audit.crawlCoverage,
    evidenceStatus: "available",
    graphEvidenceStatus: "available",
    rawGraphEvidenceStatus: "available",
    renderedGraphEvidenceStatus: "not_requested",
    crawledPages: audit.pages.length,
    discoveredUrls: audit.pages.length,
    availablePages: audit.pages.length,
    partialPages: 0,
    unavailablePages: 0
  };
  audit.pages.forEach((page) => {
    const details = Array.isArray(page.linkDetails) && page.linkDetails.length
      ? page.linkDetails.map((row) => ({ ...row, sourceUrl: row.sourceUrl || page.url, provenance: ["raw_html"] }))
      : (page.links || []).map((targetUrl) => ({ sourceUrl: page.url, targetUrl, anchor: "", rel: "", provenance: ["raw_html"] }));
    page.graphEvidenceStatus = "available";
    page.rawLinksEvidenceState = "observed";
    page.rawLinkDetails = details;
    page.rawLinks = details.map((row) => row.targetUrl || row.url || row.href);
    page.renderedLinks = null;
    page.renderedLinkDetails = null;
    page.renderedLinksEvidenceState = "unknown";
    page.renderedLinksComplete = null;
    page.linkObservations = details.map((row) => ({
      url: row.targetUrl || row.url || row.href,
      targetUrl: row.targetUrl || row.url || row.href,
      observedInRaw: true,
      observedInRendered: false,
      provenance: ["raw_html"]
    }));
  });
  return audit;
}

const db = {
  siteAudits: [
    {
      id: "site_audit_links_1",
      host: "example.com",
      crawlCoverage: { evidenceStatus: "available", requestedMaxPages: 25, crawledPages: 4, discoveredUrls: 4, availablePages: 4, unavailablePages: 0 },
      pages: [
        {
          url: "https://example.com/",
          statusCode: 200,
          title: "Home",
          h1: "Home",
          indexable: true,
          depth: 0,
          primaryCtaCount: 1,
          text: "Explore AI roleplay worlds and discover characters for slow burn roleplay stories.",
          linkDetails: [
            { sourceUrl: "https://example.com/", targetUrl: "https://example.com/en/roleplay", anchor: "AI roleplay" },
            { sourceUrl: "https://example.com/", targetUrl: "https://example.com/en/discover", anchor: "Discover" }
          ]
        },
        {
          url: "https://example.com/en/roleplay",
          statusCode: 200,
          title: "Roleplay",
          h1: "AI Roleplay",
          indexable: true,
          depth: 1,
          primaryCtaCount: 0,
          text: "AI roleplay guides include slow burn storytelling, original characters, and long-form scenes.",
          linkDetails: [
            { sourceUrl: "https://example.com/en/roleplay", targetUrl: "https://example.com/en/discover", anchor: "discover characters" }
          ]
        },
        {
          url: "https://example.com/en/discover",
          statusCode: 200,
          title: "Discover",
          h1: "Discover Characters",
          indexable: true,
          depth: 1,
          primaryCtaCount: 1,
          text: "Discover characters for many roleplay genres and story styles.",
          linkDetails: []
        },
        {
          url: "https://example.com/en/slow-burn-ai-roleplay",
          statusCode: 200,
          title: "Slow Burn AI Roleplay",
          h1: "Slow Burn AI Roleplay",
          indexable: true,
          depth: 5,
          primaryCtaCount: 1,
          text: "Slow burn AI roleplay builds gradual tension and longer character arcs.",
          linkDetails: []
        }
      ]
    }
  ],
  contentBriefs: [
    {
      host: "example.com",
      keyword: "slow burn ai roleplay",
      targetUrl: "https://example.com/en/slow-burn-ai-roleplay",
      title: "Slow Burn AI Roleplay"
    }
  ],
  keywordMatrices: [],
  tasks: [],
  internalLinkGraphs: []
};

declareCompleteRawGraph(db.siteAudits[0]);

const graph = buildInternalLinkGraph(db, { host: "example.com", site: "example.com", createdAt: "2026-06-18T00:00:00Z" });

check("graph ok", graph.ok === true);
check("graph accepts independently verified combined graph coverage", graph.evidenceStatus === "available" && graph.crawlCoverage.graphEvidenceStatus === "available" && graph.crawlCoverage.discoveredUrls === 4);
check("graph counts pages", graph.pageCount === 4);
check("graph counts edges", graph.edgeCount === 3);
check("graph detects orphan target", graph.metrics.some((row) => row.url.includes("slow-burn") && row.isOrphan));
check("graph detects deep target", graph.metrics.some((row) => row.url.includes("slow-burn") && row.isDeep));
check("graph creates recommendations", graph.recommendations.some((row) => row.targetUrl.includes("slow-burn") && row.anchor === "slow burn ai roleplay"));
const slowBurnRecommendation = graph.recommendations.find((row) => row.targetUrl.includes("slow-burn"));
check("orphan evidence only warrants a P2 review", slowBurnRecommendation && slowBurnRecommendation.priority === "P2" && slowBurnRecommendation.category === "orphan_page");
check("recommendation includes source sentence", Boolean(slowBurnRecommendation && slowBurnRecommendation.sourceSentence && slowBurnRecommendation.sourceSentenceLocator));
check("recommendation exposes semantic relevance", slowBurnRecommendation && slowBurnRecommendation.semanticRelevance > 0 && typeof slowBurnRecommendation.sameCommunity === "boolean");
check("recommendation exposes anchor diversity", slowBurnRecommendation && slowBurnRecommendation.anchorDiversity && slowBurnRecommendation.anchorDiversity.status);
check("recommendation exposes placement cost", slowBurnRecommendation && slowBurnRecommendation.placementCost.status === "observed" && ["low", "medium", "high"].includes(slowBurnRecommendation.placementCost.level));
check("recommendation is proposal only", slowBurnRecommendation && slowBurnRecommendation.status === "manual_review" && slowBurnRecommendation.automationPermission === "propose" && slowBurnRecommendation.changeType === "navigation_or_link_ui");
check("graph creates tasks", graph.taskCount >= 1 && graph.tasks.some((task) => task.source === "internal_link_graph"));
check("tasks require proof", graph.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("link tasks require UX Guard approval", graph.tasks.every((task) => task.uxGuardRequired === true && task.approvalRequired === true && task.automationPermission === "propose"));
check("link tasks reject outcome overclaim", graph.tasks.every((task) => task.proof.note.includes("does not prove ranking")));
check("integrity explains evidence", graph.integrity.join(" ").includes("crawled Site Audit pages"));
check("integrity explains candidate boundary", graph.integrity.join(" ").includes("not proof") && graph.integrity.join(" ").includes("UX Guard"));

const partialDb = JSON.parse(JSON.stringify(db));
partialDb.siteAudits[0].crawlCoverage = { evidenceStatus: "partial", graphEvidenceStatus: "partial", rawGraphEvidenceStatus: "partial", renderedGraphEvidenceStatus: "not_requested", requestedMaxPages: 4, crawledPages: 2, discoveredUrls: 4, availablePages: 2, partialPages: 0, unavailablePages: 0 };
const partialGraph = buildInternalLinkGraph(partialDb, { host: "example.com", site: "example.com" });
check("partial corpus preserves link conclusions as unknown", partialGraph.evidenceStatus === "partial" && partialGraph.metrics.every((row) => row.inlinks === null && row.isOrphan === null && row.isWeak === null && row.isDeep === null && row.linkEvidenceStatus === "needs_data"));
check("partial corpus creates no graph recommendations or tasks", partialGraph.edgeCount === null && partialGraph.summary.edges === null && partialGraph.summary.orphanPages === null && partialGraph.summary.weakPages === null && partialGraph.summary.deepPages === null && partialGraph.recommendations.length === 0 && partialGraph.tasks.length === 0);
check("partial corpus does not turn unknown anchor evidence into zero", partialGraph.metrics.every((row) => row.anchorDiversity.status === "needs_data" && row.anchorDiversity.anchorCount === null && row.anchorDiversity.uniqueAnchorCount === null));

const unavailableDb = JSON.parse(JSON.stringify(db));
unavailableDb.siteAudits[0].crawlCoverage = { evidenceStatus: "unavailable", graphEvidenceStatus: "unavailable", rawGraphEvidenceStatus: "unavailable", renderedGraphEvidenceStatus: "unavailable", requestedMaxPages: 4, crawledPages: 1, discoveredUrls: 1, availablePages: 0, partialPages: 0, unavailablePages: 1 };
const unavailableGraph = buildInternalLinkGraph(unavailableDb, { host: "example.com", site: "example.com" });
check("unavailable corpus remains needs data without zero conclusions", unavailableGraph.evidenceStatus === "unavailable" && unavailableGraph.metrics.every((row) => row.inlinks === null && row.isOrphan === null && row.isWeak === null) && unavailableGraph.summary.averageInlinks === null && unavailableGraph.taskCount === 0);

const incoherentDb = JSON.parse(JSON.stringify(db));
incoherentDb.siteAudits[0].crawlCoverage.discoveredUrls = 5;
const incoherentGraph = buildInternalLinkGraph(incoherentDb, { host: "example.com", site: "example.com" });
check("available label cannot override incoherent coverage counts", incoherentGraph.evidenceStatus === "needs_data" && incoherentGraph.taskCount === 0);

const renderedOnlyDb = {
  siteAudits: [{
    id: "site_audit_rendered_only_link",
    host: "rendered.example",
    evidenceOrigin: "verified_fixture",
    crawlCoverage: {
      evidenceStatus: "available",
      graphEvidenceStatus: "available",
      rawGraphEvidenceStatus: "available",
      renderedGraphEvidenceStatus: "available",
      crawledPages: 2,
      discoveredUrls: 2,
      availablePages: 2,
      partialPages: 0,
      unavailablePages: 0
    },
    pages: [
      {
        url: "https://rendered.example/",
        statusCode: 200,
        indexable: true,
        depth: 0,
        graphEvidenceStatus: "available",
        primaryCtaCount: 1,
        text: "The application adds its destination navigation after JavaScript executes.",
        rawLinksEvidenceState: "observed",
        rawLinks: [],
        rawLinkDetails: [],
        renderedLinksEvidenceState: "observed",
        renderedLinksComplete: true,
        renderedLinks: ["https://rendered.example/js-destination"],
        renderedLinkDetails: [{ sourceUrl: "https://rendered.example/", targetUrl: "https://rendered.example/js-destination", anchor: "JS destination", provenance: ["rendered_dom"] }],
        linkObservations: [{ targetUrl: "https://rendered.example/js-destination", observedInRaw: false, observedInRendered: true, provenance: ["rendered_dom"] }],
        linkDetails: [],
        links: []
      },
      {
        url: "https://rendered.example/js-destination",
        statusCode: 200,
        indexable: true,
        depth: 1,
        graphEvidenceStatus: "available",
        primaryCtaCount: 0,
        text: "A destination discovered from the rendered DOM.",
        rawLinksEvidenceState: "observed",
        rawLinks: [],
        rawLinkDetails: [],
        renderedLinksEvidenceState: "observed",
        renderedLinksComplete: true,
        renderedLinks: [],
        renderedLinkDetails: [],
        linkObservations: [],
        linkDetails: [],
        links: []
      }
    ]
  }],
  contentBriefs: [],
  keywordMatrices: [],
  tasks: [],
  internalLinkGraphs: []
};
const renderedOnlyGraph = buildInternalLinkGraph(renderedOnlyDb, { host: "rendered.example", site: "rendered.example" });
const renderedDestination = renderedOnlyGraph.metrics.find((row) => row.url.endsWith("/js-destination"));
const renderedOnlyEdge = renderedOnlyGraph.edges.find((row) => row.targetUrl.endsWith("/js-destination"));
check("rendered-only observation survives raw/rendered union and is not called orphan", renderedOnlyGraph.evidenceStatus === "available" && renderedDestination?.inlinks === 1 && renderedDestination?.isOrphan === false && renderedOnlyEdge?.observedInRendered === true && renderedOnlyEdge?.observedInRaw === false && renderedOnlyEdge?.provenance.includes("rendered_dom"));

const duplicateChannelDb = JSON.parse(JSON.stringify(renderedOnlyDb));
const duplicateSource = duplicateChannelDb.siteAudits[0].pages[0];
duplicateSource.rawLinks = ["https://rendered.example/js-destination"];
duplicateSource.rawLinkDetails = [{ sourceUrl: "https://rendered.example/", targetUrl: "https://rendered.example/js-destination", anchor: "Raw destination", provenance: ["raw_html"] }];
duplicateSource.linkObservations[0] = { targetUrl: "https://rendered.example/js-destination", observedInRaw: true, observedInRendered: true, provenance: ["raw_html", "rendered_dom"] };
const duplicateChannelGraph = buildInternalLinkGraph(duplicateChannelDb, { host: "rendered.example", site: "rendered.example" });
const duplicateChannelEdge = duplicateChannelGraph.edges.find((row) => row.targetUrl.endsWith("/js-destination"));
check("same edge observed in raw and rendered is deduplicated without losing provenance", duplicateChannelGraph.evidenceStatus === "available" && duplicateChannelGraph.edgeCount === 1 && duplicateChannelEdge?.observedInRaw === true && duplicateChannelEdge?.observedInRendered === true && duplicateChannelEdge?.provenance.includes("raw_html") && duplicateChannelEdge?.provenance.includes("rendered_dom"));

const queryIdentityDb = JSON.parse(JSON.stringify(renderedOnlyDb));
const querySource = queryIdentityDb.siteAudits[0].pages[0];
querySource.renderedLinks = ["https://rendered.example/js-destination?view=a", "https://rendered.example/js-destination?view=b"];
querySource.renderedLinkDetails = querySource.renderedLinks.map((targetUrl) => ({ sourceUrl: querySource.url, targetUrl, anchor: targetUrl.endsWith("a") ? "View A" : "View B", provenance: ["rendered_dom"] }));
querySource.linkObservations = querySource.renderedLinks.map((targetUrl) => ({ targetUrl, observedInRaw: false, observedInRendered: true, provenance: ["rendered_dom"] }));
queryIdentityDb.siteAudits[0].pages[1].url = "https://rendered.example/js-destination?view=a";
queryIdentityDb.siteAudits[0].pages.push({ ...JSON.parse(JSON.stringify(queryIdentityDb.siteAudits[0].pages[1])), url: "https://rendered.example/js-destination?view=b" });
queryIdentityDb.siteAudits[0].crawlCoverage.crawledPages = 3;
queryIdentityDb.siteAudits[0].crawlCoverage.discoveredUrls = 3;
queryIdentityDb.siteAudits[0].crawlCoverage.availablePages = 3;
const queryIdentityGraph = buildInternalLinkGraph(queryIdentityDb, { host: "rendered.example", site: "rendered.example" });
check("distinct query URLs are not silently merged", queryIdentityGraph.evidenceStatus === "available" && queryIdentityGraph.edgeCount === 2 && new Set(queryIdentityGraph.edges.map((row) => row.targetUrl)).size === 2);

const combinedPartialDb = JSON.parse(JSON.stringify(db));
combinedPartialDb.siteAudits[0].crawlCoverage.graphEvidenceStatus = "partial";
combinedPartialDb.siteAudits[0].crawlCoverage.rawGraphEvidenceStatus = "available";
combinedPartialDb.siteAudits[0].crawlCoverage.renderedGraphEvidenceStatus = "partial";
const combinedPartialGraph = buildInternalLinkGraph(combinedPartialDb, { host: "example.com", site: "example.com" });
check("declared combined partial blocks conclusions and tasks despite complete raw counts", combinedPartialGraph.evidenceStatus === "partial" && combinedPartialGraph.recommendations.length === 0 && combinedPartialGraph.tasks.length === 0 && combinedPartialGraph.metrics.every((row) => row.inlinks === null && row.outlinks === null && row.isOrphan === null && row.isDeep === null && row.isWeak === null));

const forgedAvailableDb = JSON.parse(JSON.stringify(db));
delete forgedAvailableDb.siteAudits[0].pages[1].linkObservations;
delete forgedAvailableDb.siteAudits[0].pages[1].linkDiscovery;
const forgedAvailableGraph = buildInternalLinkGraph(forgedAvailableDb, { host: "example.com", site: "example.com" });
check("forged available label cannot override incomplete per-page link evidence", forgedAvailableGraph.evidenceStatus === "needs_data" && forgedAvailableGraph.recommendations.length === 0 && forgedAvailableGraph.tasks.length === 0 && forgedAvailableGraph.metrics.every((row) => row.inlinks === null && row.outlinks === null && row.isOrphan === null && row.isDeep === null && row.isWeak === null));

const importedForgeryDb = JSON.parse(JSON.stringify(db));
importedForgeryDb.siteAudits[0].evidenceOrigin = "imported_unverified";
const importedForgeryGraph = buildInternalLinkGraph(importedForgeryDb, { host: "example.com", site: "example.com" });
check("imported audit cannot self-declare combined graph availability", importedForgeryGraph.evidenceStatus === "needs_data" && importedForgeryGraph.edgeCount === null && importedForgeryGraph.recommendations.length === 0 && importedForgeryGraph.tasks.length === 0);

const uncrawledTargetDb = JSON.parse(JSON.stringify(db));
const uncrawledSource = uncrawledTargetDb.siteAudits[0].pages[0];
uncrawledSource.rawLinks.push("https://example.com/not-crawled");
uncrawledSource.rawLinkDetails.push({ sourceUrl: uncrawledSource.url, targetUrl: "https://example.com/not-crawled", anchor: "Not crawled", provenance: ["raw_html"] });
uncrawledSource.linkObservations.push({ targetUrl: "https://example.com/not-crawled", observedInRaw: true, observedInRendered: false, provenance: ["raw_html"] });
const uncrawledTargetGraph = buildInternalLinkGraph(uncrawledTargetDb, { host: "example.com", site: "example.com" });
check("declared available graph with an uncrawled observed internal target stays needs data", uncrawledTargetGraph.evidenceStatus === "needs_data" && uncrawledTargetGraph.recommendations.length === 0 && uncrawledTargetGraph.tasks.length === 0);

const divergentReceiptDb = JSON.parse(JSON.stringify(db));
divergentReceiptDb.siteAudits[0].pages[0].linkDiscovery = JSON.parse(JSON.stringify(divergentReceiptDb.siteAudits[0].pages[0].linkObservations));
divergentReceiptDb.siteAudits[0].pages[0].linkDiscovery.pop();
const divergentReceiptGraph = buildInternalLinkGraph(divergentReceiptDb, { host: "example.com", site: "example.com" });
check("divergent linkObservations and linkDiscovery receipts cannot unlock conclusions", divergentReceiptGraph.evidenceStatus === "needs_data" && divergentReceiptGraph.recommendations.length === 0 && divergentReceiptGraph.tasks.length === 0);

function buildHealthyKeywordDb({ targetPath, keyword, sourceText, targetText, targetTitle }) {
  const targetUrl = `https://healthy.example${targetPath}`;
  const pages = [
    {
      url: "https://healthy.example/",
      statusCode: 200,
      title: "Home",
      h1: "Home",
      indexable: true,
      depth: 0,
      primaryCtaCount: 1,
      text: "Browse the site hubs and destination pages.",
      linkDetails: [
        { targetUrl: "https://healthy.example/hub", anchor: "Hub" },
        { targetUrl: "https://healthy.example/support", anchor: "Support" },
        { targetUrl, anchor: keyword }
      ]
    },
    {
      url: "https://healthy.example/hub",
      statusCode: 200,
      title: "Editorial Hub",
      h1: "Editorial Hub",
      indexable: true,
      depth: 1,
      primaryCtaCount: 0,
      text: sourceText,
      linkDetails: [
        { targetUrl: "https://healthy.example/", anchor: "Home" },
        { targetUrl: "https://healthy.example/support", anchor: "Support" }
      ]
    },
    {
      url: "https://healthy.example/support",
      statusCode: 200,
      title: "Support Hub",
      h1: "Support Hub",
      indexable: true,
      depth: 1,
      primaryCtaCount: 0,
      text: "Supporting navigation for all major destinations.",
      linkDetails: [
        { targetUrl: "https://healthy.example/", anchor: "Home" },
        { targetUrl: "https://healthy.example/hub", anchor: "Editorial Hub" },
        { targetUrl, anchor: targetTitle }
      ]
    },
    {
      url: targetUrl,
      statusCode: 200,
      title: targetTitle,
      h1: targetTitle,
      indexable: true,
      depth: 1,
      primaryCtaCount: 1,
      text: targetText,
      linkDetails: [
        { targetUrl: "https://healthy.example/", anchor: "Home" },
        { targetUrl: "https://healthy.example/hub", anchor: "Editorial Hub" },
        { targetUrl: "https://healthy.example/support", anchor: "Support" }
      ]
    }
  ];
  return {
    siteAudits: [{
      id: `healthy_${targetPath}`,
      host: "healthy.example",
      crawlCoverage: { evidenceStatus: "available", requestedMaxPages: 4, crawledPages: 4, discoveredUrls: 4, availablePages: 4, unavailablePages: 0 },
      pages
    }],
    contentBriefs: [{ host: "healthy.example", keyword, targetUrl, title: targetTitle }],
    keywordMatrices: [],
    tasks: [],
    internalLinkGraphs: []
  };
}

const keywordOnlyCases = [
  {
    name: "healthy graph with mapped keyword",
    targetPath: "/roleplay-guide",
    keyword: "ai roleplay guide",
    sourceText: "Browse a complete AI roleplay guide and related story resources.",
    targetText: "An editorial guide to choosing a roleplay format.",
    targetTitle: "AI Roleplay Guide"
  },
  {
    name: "generic lexical terms",
    targetPath: "/best-guide",
    keyword: "best guide online",
    sourceText: "Find the best guide online with useful information and popular resources.",
    targetText: "Useful information for readers.",
    targetTitle: "Best Guide Online"
  },
  {
    name: "same term with different intent",
    targetPath: "/java-island-travel",
    keyword: "java guide",
    sourceText: "Our Java programming guide explains virtual machines, classes, and build tools.",
    targetText: "A Java island travel guide covering routes, hotels, and local transport.",
    targetTitle: "Java Island Travel Guide"
  },
  {
    name: "multilingual lexical overlap",
    targetPath: "/zh/ai-roleplay",
    keyword: "AI \u89d2\u8272\u626e\u6f14 guide",
    sourceText: "AI \u89d2\u8272\u626e\u6f14 guide \u3068 AI roleplay \u30ac\u30a4\u30c9\u3092\u7d39\u4ecb\u3057\u307e\u3059\u3002",
    targetText: "AI \u89d2\u8272\u626e\u6f14\u7684\u4e2d\u6587\u6307\u5357\u3002",
    targetTitle: "AI \u89d2\u626e\u6307\u5357"
  },
  {
    name: "keyword stuffing",
    targetPath: "/stuffed-keywords",
    keyword: "ai companion",
    sourceText: "ai companion ai companion ai companion ai companion ai companion ai companion ai companion ai companion",
    targetText: "ai companion ai companion ai companion ai companion ai companion",
    targetTitle: "AI Companion"
  }
];

keywordOnlyCases.forEach((fixture) => {
  const healthyDb = buildHealthyKeywordDb(fixture);
  declareCompleteRawGraph(healthyDb.siteAudits[0]);
  const healthyGraph = buildInternalLinkGraph(healthyDb, { host: "healthy.example", site: "healthy.example" });
  const hasGraphIssue = healthyGraph.metrics.some((row) => row.isOrphan === true || row.isWeak === true || row.isDeep === true);
  check(`${fixture.name} does not create prioritized recommendation or task`, healthyGraph.evidenceStatus === "available" && !hasGraphIssue && healthyGraph.recommendationCount === 0 && healthyGraph.taskCount === 0);
});

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreInternalLinkGraph(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores graph", stored.id && storeDb.internalLinkGraphs.length === 1);
check("workbench stores tasks", storeDb.tasks.length === stored.taskCount);

let rejectedEmpty = false;
try {
  buildAndStoreInternalLinkGraph({ siteAudits: [], tasks: [], internalLinkGraphs: [] }, { host: "example.com" });
} catch (error) {
  rejectedEmpty = error.message.includes("requires a Site Audit");
}
check("empty graph rejected", rejectedEmpty);


check("internal-link tasks are proposals only", graph.tasks.length > 0 && graph.tasks.every(t => t.priority === "P2" && t.automationPermission === "propose" && t.applyApprovalRequired && t.publishApprovalRequired));
for (const patch of [{ indexable: null }, { canonical: "/other" }, { crawlAllowed: false }, { xRobotsTag: "noindex" }, { statusCode: 503 }]) {
  const copy = structuredClone(db);
  const target = copy.siteAudits[0].pages.find(p => p.url.includes("slow-burn"));
  Object.assign(target, patch);
  const current = buildInternalLinkGraph(copy, { host: "example.com" });
  const metric = current.metrics.find(m => m.url === target.url);
  check("uncertain or excluded target suppressed " + JSON.stringify(patch), !metric.indexable && metric.isOrphan !== true && !current.recommendations.some(r => r.targetUrl === target.url) && !current.tasks.some(t => t.url === target.url));
}

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

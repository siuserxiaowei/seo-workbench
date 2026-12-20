import { buildImpactEffortMatrix } from "./impact-effort.mjs";
import { buildAndStoreImpactEffort } from "./workbench-api.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "gsc_1",
      host: "example.com",
      source: "gsc_csv",
      sourceLabel: "GSC CSV",
      sourceType: "verified_gsc_search_analytics",
      status: "available",
      rows: [
        { query: "ai roleplay app", page: "https://example.com/ai-roleplay", clicks: 20, impressions: 5000, ctr: 0.004, position: 5.2 },
        { query: "slow burn ai roleplay", page: "https://example.com/slow-burn", clicks: 0, impressions: 900, ctr: 0, position: 14 }
      ]
    })
  ],
  keywordMatrices: [
    {
      id: "matrix_1",
      host: "example.com",
      matrix: [
        {
          keyword: "ai roleplay app",
          action: "review_existing_page",
          priority: "P2",
          volume: 1200,
          kd: 42,
          intent: "commercial",
          myLandingPage: "https://example.com/ai-roleplay",
          competitor: "competitor.example",
          competitorRank: 3,
          competitorLandingPage: "https://competitor.example/ai-roleplay"
        },
        {
          keyword: "story driven ai roleplay",
          action: "page_ownership_review",
          priority: "P2",
          volume: 900,
          kd: 35,
          intent: "informational",
          recommendedUrl: null,
          newPageGate: { status: "needs_data" }
        }
      ]
    }
  ],
  conversionSnapshots: [
    {
      id: "conversion_1",
      host: "example.com",
      sourceLabel: "GA4 CSV",
      rows: [
        {
          landingPage: "https://example.com/ai-roleplay",
          query: "ai roleplay app",
          sessions: 300,
          conversions: 0,
          conversionRate: 0,
          revenue: 0,
          sourceMedium: "google / organic"
        }
      ]
    }
  ],
  pageSpeedSnapshots: [
    {
      id: "pagespeed_1",
      host: "example.com",
      sourceLabel: "PSI CSV",
      rows: [
        {
          url: "https://example.com/ai-roleplay",
          strategy: "mobile",
          performanceScore: 44,
          cwvVerdict: "poor",
          lcpMs: 5200,
          inpMs: 620,
          cls: 0.31,
          canonicalMetrics: { lcpMs: 5200, inpMs: 620, cls: 0.31, fcpMs: "", ttfbMs: "" },
          metricCoverage: { canonicalSource: "field", status: "complete", cwvComplete: true },
          opportunities: ["lcp", "inp", "cls"]
        }
      ]
    }
  ],
  siteAudits: [
    {
      id: "site_audit_1",
      host: "example.com",
      issues: [
        { priority: "P0", category: "indexability", title: "Noindex on indexable page", url: "https://example.com/noindex" }
      ]
    }
  ],
  internalLinkGraphs: [
    {
      id: "link_graph_1",
      host: "example.com",
      recommendations: [
        {
          priority: "P1",
          category: "orphan_page",
          sourceUrl: "https://example.com/",
          targetUrl: "https://example.com/story-driven-ai-roleplay",
          anchor: "story driven ai roleplay",
          reason: "Target page has no discovered internal inlinks."
        }
      ]
    }
  ],
  serpEvidenceSnapshots: [
    {
      id: "serp_1",
      host: "example.com",
      sourceLabel: "SERP CSV",
      rows: [
        {
          query: "ai roleplay app",
          serpFeatures: ["People also ask"],
          paaQuestions: ["What is an AI roleplay app?"],
          aiOverviewPresence: true,
          competitorUrls: ["https://competitor.example/ai-roleplay"]
        }
      ]
    }
  ],
  tasks: [
    {
      id: "task_1",
      host: "example.com",
      source: "keyword_matrix",
      priority: "P1",
      status: "todo",
      category: "content_rewrite",
      title: "Rewrite page for ai roleplay app",
      url: "https://example.com/ai-roleplay",
      keyword: "ai roleplay app",
      proof: { required: true, status: "missing" }
    }
  ],
  impactEffortSnapshots: []
};

const snapshot = buildImpactEffortMatrix(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
const aiRoleplay = snapshot.cards.find((card) => card.url === "https://example.com/ai-roleplay");
const storyDriven = snapshot.cards.find((card) => card.keyword === "story driven ai roleplay" && card.signals.some((signal) => signal.type === "keyword_evidence_review"));
const noindex = snapshot.cards.find((card) => card.url === "https://example.com/noindex");

check("snapshot ok", snapshot.ok === true);
check("creates cards", snapshot.cardCount >= 3 && snapshot.cards.length >= 3);
check("merges multi-source card", aiRoleplay && aiRoleplay.sources.includes("verified_gsc") && aiRoleplay.sources.includes("conversion_insights") && aiRoleplay.sources.includes("pagespeed_insights"));
check("business impact available only with conversion row", aiRoleplay && aiRoleplay.businessImpact.status === "available");
check("business impact unavailable when no conversion row", storyDriven && storyDriven.businessImpact.status === "unavailable");
check("keyword-only ownership review has no invented target URL", storyDriven && storyDriven.url === "" && storyDriven.signals.some((signal) => signal.type === "keyword_evidence_review"));
check("vendor keyword signal stays bounded", storyDriven && storyDriven.signals.find((signal) => signal.type === "keyword_evidence_review").impact <= 60 && storyDriven.signals.find((signal) => signal.type === "keyword_evidence_review").confidence <= 60);
check("technical blocker prioritized", noindex && noindex.recommendedPriority === "P0");
check("proof needed is explicit", aiRoleplay && aiRoleplay.proofNeeded.includes("later GSC/Search Analytics row") && aiRoleplay.proofNeeded.includes("later GA4/product analytics row"));
check("summary evidence counts real rows", snapshot.summary.evidenceRows.traffic === 2 && snapshot.summary.evidenceRows.conversions === 1 && snapshot.summary.evidenceRows.pageSpeed === 1);
check("creates proof-required strategy tasks", snapshot.taskCount >= 1 && snapshot.tasks.every((task) => task.source === "impact_effort" && task.proof.required === true && task.proof.status === "missing"));
check("integrity says no fake business value", snapshot.integrity.join(" ").includes("Business impact is marked unavailable"));

const noConversionSnapshot = buildImpactEffortMatrix({ ...db, conversionSnapshots: [], impactEffortSnapshots: [] }, { host: "example.com" });
const noConversionCard = noConversionSnapshot.cards.find((card) => card.url === "https://example.com/ai-roleplay");
check("no conversion snapshot keeps business unavailable", noConversionCard && noConversionCard.businessImpact.status === "unavailable");

const blankConversionDb = JSON.parse(JSON.stringify(db));
blankConversionDb.trafficSnapshots = [];
blankConversionDb.keywordMatrices = [];
blankConversionDb.pageSpeedSnapshots = [];
blankConversionDb.siteAudits = [];
blankConversionDb.internalLinkGraphs = [];
blankConversionDb.serpEvidenceSnapshots = [];
blankConversionDb.tasks = [];
blankConversionDb.conversionSnapshots = [{ id: "conversion_blank", host: "example.com", rows: [{ landingPage: "https://example.com/unknown-conversion", sessions: 300, conversions: "", conversionRate: "", revenue: "" }] }];
const blankConversionImpact = buildImpactEffortMatrix(blankConversionDb, { host: "example.com" });
check("unknown conversions cannot create impact cards or P1 tasks", blankConversionImpact.cardCount === 0 && blankConversionImpact.taskCount === 0);

const needsDataPerformanceDb = JSON.parse(JSON.stringify(db));
needsDataPerformanceDb.trafficSnapshots = [];
needsDataPerformanceDb.keywordMatrices = [];
needsDataPerformanceDb.conversionSnapshots = [];
needsDataPerformanceDb.siteAudits = [];
needsDataPerformanceDb.internalLinkGraphs = [];
needsDataPerformanceDb.serpEvidenceSnapshots = [];
needsDataPerformanceDb.tasks = [];
needsDataPerformanceDb.pageSpeedSnapshots = [{
  id: "pagespeed_needs_data",
  host: "example.com",
  rows: [{
    url: "https://example.com/performance-needs-data",
    strategy: "mobile",
    cwvVerdict: "needs_data",
    canonicalVerdict: "needs_data",
    lcpMs: 9000,
    inpMs: 9000,
    cls: 9,
    canonicalMetrics: { lcpMs: 2000, inpMs: "", cls: 0.08, fcpMs: "", ttfbMs: "" },
    metricCoverage: { canonicalSource: "field", status: "partial", cwvComplete: false }
  }]
}];
const needsDataPerformanceSnapshot = buildImpactEffortMatrix(needsDataPerformanceDb, { host: "example.com" });
check("needs-data CWV does not create an impact card", needsDataPerformanceSnapshot.cardCount === 0 && needsDataPerformanceSnapshot.taskCount === 0);

const canonicalPerformanceDb = JSON.parse(JSON.stringify(needsDataPerformanceDb));
canonicalPerformanceDb.pageSpeedSnapshots[0].rows[0] = {
  ...canonicalPerformanceDb.pageSpeedSnapshots[0].rows[0],
  url: "https://example.com/canonical-performance",
  cwvVerdict: "poor",
  canonicalVerdict: "poor",
  canonicalMetrics: { lcpMs: 5100, inpMs: 620, cls: 0.31, fcpMs: "", ttfbMs: "" },
  metricCoverage: { canonicalSource: "field", status: "complete", cwvComplete: true },
  opportunities: ["lcp", "inp", "cls"]
};
const canonicalPerformanceSnapshot = buildImpactEffortMatrix(canonicalPerformanceDb, { host: "example.com" });
const canonicalPerformanceCard = canonicalPerformanceSnapshot.cards[0];
const canonicalPerformanceEvidence = canonicalPerformanceCard && canonicalPerformanceCard.signals[0] && canonicalPerformanceCard.signals[0].evidence;
check("impact card consumes canonical metrics", canonicalPerformanceCard && canonicalPerformanceCard.reason.includes("LCP=5100ms") && canonicalPerformanceEvidence.canonicalMetrics.lcpMs === 5100 && canonicalPerformanceEvidence.lcpMs == null);

const boundedInvestigation = {
  id: "decay_investigation",
  host: "example.com",
  source: "decay_freshness",
  priority: "P2",
  priorityCeiling: "P2",
  status: "todo",
  category: "traffic_change_investigation",
  title: "Investigate traffic change",
  url: "https://example.com/investigation-only",
  automationPermission: "propose",
  outcomeEligible: false,
  proof: { required: true, status: "missing" }
};
const boundedSnapshot = buildImpactEffortMatrix({ ...db, tasks: [boundedInvestigation], impactEffortSnapshots: [] }, { host: "example.com" });
const boundedCard = boundedSnapshot.cards.find((card) => card.url === boundedInvestigation.url);
check("investigation task cannot be promoted or emit strategy task", boundedCard && boundedCard.recommendedPriority === "P2" && boundedCard.priorityCeiling === "P2" && boundedCard.outcomeEligible === false && !boundedSnapshot.tasks.some((task) => task.url === boundedInvestigation.url));

const manualTrafficDb = JSON.parse(JSON.stringify(db));
manualTrafficDb.trafficSnapshots = [{ ...manualTrafficDb.trafficSnapshots[0], source: "manual", sourceLabel: "Manual traffic", verified: false, providerVerified: false, provenance: null }];
const manualTrafficSnapshot = buildImpactEffortMatrix(manualTrafficDb, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("manual traffic does not create verified gsc impact signal", !manualTrafficSnapshot.cards.some((card) => (card.sources || []).includes("verified_gsc")) && manualTrafficSnapshot.summary.evidenceRows.traffic === 0);

const trafficSignal = aiRoleplay && aiRoleplay.signals.find((signal) => signal.source === "verified_gsc");
check("impact matrix keeps CTR as an unvalidated heuristic and never estimates click loss", trafficSignal && trafficSignal.priority === "P2" && trafficSignal.evidence.expectedCtrBasis === "generic_unvalidated_prior" && trafficSignal.evidence.lostClicks === null && trafficSignal.evidence.lostClicksStatus === "not_estimated" && trafficSignal.reason.includes("does not estimate click gain") && !/estimated lost clicks/i.test(trafficSignal.reason));
const conversionSignal = aiRoleplay && aiRoleplay.signals.find((signal) => signal.source === "conversion_insights");
check("conversion thresholds stay P2 and proposal-only", conversionSignal && conversionSignal.priority === "P2" && conversionSignal.confidence <= 60 && aiRoleplay.priorityCeiling === "P2" && aiRoleplay.automationPermission === "propose");

const duplicateBacklinkDb = JSON.parse(JSON.stringify(db));
duplicateBacklinkDb.trafficSnapshots = [];
duplicateBacklinkDb.keywordMatrices = [];
duplicateBacklinkDb.conversionSnapshots = [];
duplicateBacklinkDb.pageSpeedSnapshots = [];
duplicateBacklinkDb.siteAudits = [];
duplicateBacklinkDb.internalLinkGraphs = [];
duplicateBacklinkDb.serpEvidenceSnapshots = [];
duplicateBacklinkDb.tasks = [];
const duplicatedLinkRow = { sourceType: "backlink_audit", sourceUrl: "https://source.example/a", targetUrl: "https://example.com/", anchor: "money anchor", vendorAction: "remove", rawToxicScore: 80, heuristicReviewBand: "elevated_review", reviewStatus: "manual_review", rowEvidenceId: "link_row_1" };
duplicateBacklinkDb.semrushImports = [{ id: "backlinks_duplicate", kind: "backlink_audit", host: "example.com", rows: Array.from({ length: 10 }, () => ({ ...duplicatedLinkRow })) }];
const oneLinkDb = JSON.parse(JSON.stringify(duplicateBacklinkDb));
oneLinkDb.semrushImports[0].rows = [duplicatedLinkRow];
const duplicatedLinkCard = buildImpactEffortMatrix(duplicateBacklinkDb, { host: "example.com" }).cards[0];
const oneLinkCard = buildImpactEffortMatrix(oneLinkDb, { host: "example.com" }).cards[0];
check("duplicate vendor rows do not increase signal count or confidence", duplicatedLinkCard && oneLinkCard && duplicatedLinkCard.signalCount === oneLinkCard.signalCount && duplicatedLinkCard.confidence === oneLinkCard.confidence);

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreImpactEffort(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores impact snapshot", stored.id && storeDb.impactEffortSnapshots.length === 1);
check("workbench stores generated tasks", storeDb.tasks.length > db.tasks.length && storeDb.tasks.some((task) => task.source === "impact_effort"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

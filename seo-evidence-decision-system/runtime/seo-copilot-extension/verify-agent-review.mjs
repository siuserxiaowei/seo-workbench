import { buildAgentReview } from "./agent-review.mjs";
import { buildAndStoreAgentReview } from "./workbench-api.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  siteAudits: [
    { host: "example.com", issues: [{ priority: "P0", title: "Page has noindex", url: "https://example.com/noindex" }] }
  ],
  trafficSnapshots: [
    gscImportedSnapshot({ host: "example.com", source: "gsc_csv", rows: [{ query: "ai roleplay app", page: "https://example.com/ai-roleplay", clicks: 12, impressions: 3000, ctr: 0.004, position: 4.2 }] })
  ],
  keywordMatrices: [
    { host: "example.com", matrix: [{ keyword: "ai roleplay app", action: "review_existing_page", priority: "P2", volume: 1200, intent: "commercial", myLandingPage: "https://example.com/ai-roleplay" }] }
  ],
  contentQualitySnapshots: [
    { host: "example.com", rows: [{ url: "https://example.com/thin", qualityScore: 35, scoreMeaning: "uncalibrated_triage_compatibility_only", reviewStatus: "manual_review", reviewPriority: "P2", helpfulContentRisk: "high", rewritePriority: "P2" }] }
  ],
  semrushImports: [
    {
      kind: "keyword_gap",
      host: "example.com",
      rows: [{ sourceType: "keyword_gap", keyword: "slow burn ai roleplay", gapType: "missing", competitor: "competitor.example", competitorUrl: "https://competitor.example/slow-burn" }]
    },
    {
      kind: "backlink_audit",
      host: "example.com",
      rows: [{ sourceType: "backlink_audit", sourceUrl: "https://spam.example/bad", targetUrl: "https://example.com/", rawToxicScore: 82, toxicScore: 82, vendorAction: null, heuristicReviewBand: "elevated_review", derivationSource: "local_heuristic", evidenceClass: "local_heuristic", reviewStatus: "manual_review", automationPermission: "propose", priorityCeiling: "P2" }]
    },
    {
      kind: "ai_visibility",
      host: "example.com",
      rows: [{ sourceType: "ai_visibility", host: "example.com", prompt: "best ai roleplay app", platform: "chatgpt", model: "gpt-5", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: "agent-sample-1", answerText: "Competitor", answerComplete: true, mentionedBrand: false, competitorsMentioned: ["Competitor"] }]
    }
  ],
  conversionSnapshots: [
    { host: "example.com", rows: [{ landingPage: "https://example.com/ai-roleplay", sessions: 300, conversions: 0 }] }
  ],
  pageSpeedSnapshots: [
    { host: "example.com", rows: [{ url: "https://example.com/ai-roleplay", primaryMetricSource: "field", fieldSource: "page", cwvVerdict: "poor", labVerdict: "unavailable" }] }
  ],
  impactEffortSnapshots: [
    { host: "example.com", cards: [{ id: "impact_1", title: "ai roleplay app", recommendedPriority: "P1", impactScore: 80, effortScore: 45, confidence: 85, sources: ["verified_gsc"], proofNeeded: ["later GSC/Search Analytics row"], recommendedAction: "Rewrite snippet and page intro." }] }
  ],
  tasks: [
    { id: "task_1", host: "example.com", priority: "P0", status: "todo", title: "Fix noindex", proof: { required: true, status: "missing" } },
    { id: "task_2", host: "example.com", priority: "P1", status: "done", title: "Rewrite title", proof: { required: true, status: "missing" } }
  ],
  agentReviews: []
};

const review = buildAgentReview(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("review ok", review.ok === true);
check("has expected agents", review.agentCount === 9 && review.agents.some((agent) => agent.id === "technical_seo") && review.agents.some((agent) => agent.id === "seo_strategy_reviewer"));
check("technical agent finds p0", review.agents.find((agent) => agent.id === "technical_seo").risk === "high");
check("gsc agent uses verified rows", review.agents.find((agent) => agent.id === "gsc_analytics").evidenceSources.includes("gsc_search_analytics"));
check("low evidence agents label inference", buildAgentReview({ tasks: [] }, { host: "empty.com" }).agents.some((agent) => agent.inference === true));
check("recommendations include reviewer impact card", review.recommendations.some((rec) => rec.sourceAgent === "SEO Strategy Reviewer" && rec.action.includes("Rewrite snippet")));
check("integrity says no fabricated facts", review.integrity.join(" ").includes("No agent fabricates clicks"));
check("boundaries are present", review.agents.every((agent) => agent.boundary));
check("content agent uses decision state not helpful-content claim", review.agents.find((agent) => agent.id === "content_quality").name === "Content Evidence Review Agent" && review.agents.find((agent) => agent.id === "content_quality").finding.includes("contextual content review"));
check("ux agent labels field CWV source", review.agents.find((agent) => agent.id === "ux_conversion").finding.includes("poor field-CWV"));
const aiAgent = review.agents.find((agent) => agent.id === "ai_visibility");
check("AI agent reports sample hypothesis without high confidence or causal claim", aiAgent.confidence < 60 && aiAgent.finding.includes("experiment hypothesis") && aiAgent.boundary.includes("Unknown rows never enter") && aiAgent.recommendation.includes("existing page"));
const unknownAiDb = JSON.parse(JSON.stringify(db));
unknownAiDb.semrushImports = [{ kind: "ai_visibility", host: "example.com", rows: [{ sourceType: "ai_visibility", prompt: "unknown", mentionedBrand: "unknown" }] }];
const unknownAiAgent = buildAgentReview(unknownAiDb, { host: "example.com" }).agents.find((agent) => agent.id === "ai_visibility");
check("unknown AI row stays needs data outside risk", unknownAiAgent.risk === "unknown" && unknownAiAgent.finding.includes("need data") && !unknownAiAgent.finding.includes("0/1"));

const ambiguousPerformanceDb = JSON.parse(JSON.stringify(db));
ambiguousPerformanceDb.pageSpeedSnapshots = [{ host: "example.com", rows: [{ url: "https://example.com/ai-roleplay", primaryMetricSource: "unknown", evidenceStatus: "source_ambiguous", cwvVerdict: "unavailable" }] }];
const ambiguousPerformanceReview = buildAgentReview(ambiguousPerformanceDb, { host: "example.com" });
const ambiguousUxAgent = ambiguousPerformanceReview.agents.find((agent) => agent.id === "ux_conversion");
check("source-ambiguous performance is not called poor CWV", ambiguousUxAgent.finding.includes("source-ambiguous performance") && !ambiguousUxAgent.topEvidence.some((item) => /CWV=poor/i.test(item)));
const backlinkAgent = review.agents.find((agent) => agent.id === "backlink_authority");
check("backlink agent preserves heuristic boundary", backlinkAgent.risk === "manual_review" && backlinkAgent.boundary.includes("raw toxic score") && backlinkAgent.recommendation.includes("P2"));
const analyticsOnlyDb = JSON.parse(JSON.stringify(db));
analyticsOnlyDb.semrushImports = [{ kind: "backlink_analytics", host: "example.com", rows: [{ sourceType: "backlink_analytics", sourceUrl: "https://editorial.example/a", targetUrl: "https://example.com/", authority: 50, metricProvider: "semrush", metricName: "authority_score" }] }];
const analyticsOnlyAgent = buildAgentReview(analyticsOnlyDb, { host: "example.com" }).agents.find((agent) => agent.id === "backlink_authority");
check("analytics-only agent does not claim low risk", analyticsOnlyAgent.risk === "unknown" && analyticsOnlyAgent.finding.includes("risk status is unknown"));

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreAgentReview(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores agent review", stored.id && storeDb.agentReviews.length === 1);

const manualTrafficDb = JSON.parse(JSON.stringify(db));
manualTrafficDb.trafficSnapshots = [{ ...manualTrafficDb.trafficSnapshots[0], source: "manual", sourceLabel: "Manual traffic", verified: false, providerVerified: false, provenance: null }];
const manualTrafficReview = buildAgentReview(manualTrafficDb, { host: "example.com", site: "example.com" });
const manualGscAgent = manualTrafficReview.agents.find((agent) => agent.id === "gsc_analytics");
check("manual traffic does not feed GSC agent", manualGscAgent && manualGscAgent.evidenceCount === 0 && manualGscAgent.finding.includes("No verified GSC"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

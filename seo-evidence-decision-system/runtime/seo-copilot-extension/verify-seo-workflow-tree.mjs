import { buildSitemapDiagnosticsSnapshot } from "./sitemap-diagnostics.mjs";
import { buildSeoWorkflowTree } from "./seo-workflow-tree.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  siteAudits: [
    {
      id: "site_audit_tree",
      host: "example.com",
      issueCount: 2,
      taskCount: 2,
      summary: { priorityCounts: { P0: 1, P1: 1 } },
      issues: [{ priority: "P0", title: "Missing title", url: "https://example.com/a" }]
    }
  ],
  keywordMatrices: [
    {
      id: "matrix_tree",
      host: "example.com",
      rowCount: 2,
      matrix: [{ keyword: "seo agent", action: "review_existing_page" }]
    }
  ],
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "gsc_tree",
      host: "example.com",
      source: "gsc_csv",
      rows: [{ query: "seo agent", page: "https://example.com/a", clicks: 1, impressions: 100 }]
    })
  ],
  tasks: [
    {
      id: "task_tree",
      host: "example.com",
      status: "verified",
      priority: "P1",
      proof: { evidenceId: "ev_tree" },
      title: "Rewrite title"
    }
  ],
  urlInventories: [
    {
      id: "inventory_scale_risk",
      host: "example.com",
      rowCount: 490183,
      summary: {
        indexable: 490000,
        orphanIndexable: 489000,
        sitemapOnly: 488000
      }
    }
  ],
  sitemapDiagnostics: [
    {
      id: "sitemap_scale_risk",
      host: "example.com",
      rowCount: 490183,
      taskCount: 0,
      summary: { uncrawled: 488000 }
    }
  ],
  contentQualitySnapshots: [
    {
      id: "quality_scale_risk",
      host: "example.com",
      summary: { highRisk: 12000, rewriteCandidates: 12000 },
      rows: [
        { url: "https://example.com/model/a", helpfulContentRisk: "template", recommendedAction: "Replace placeholder profile content with differentiated proof." }
      ]
    }
  ]
};

const tree = buildSeoWorkflowTree(db, { host: "example.com", generatedAt: "2026-06-25T00:00:00.000Z" });

check("workflow tree ok", tree.ok === true);
check("workflow tree has three main trees", tree.trees.length === 3 && tree.trees.map((item) => item.id).join(",") === "visibility_tree,growth_tree,proof_tree");
check("workflow tree has scoped checks", tree.checks.length >= 8 && tree.checks.every((item) => item.scope && item.scope.tree && item.scope.branch && item.scope.level));
check("workflow tree has index worthiness gate", tree.checks.some((item) => item.id === "index_worthiness_gate" && item.scope.branch === "index_worthiness"));
check("workflow tree flags large sitemap-only orphan risk", tree.handoff.openLines.some((item) => item.checkId === "index_worthiness_gate" && item.failSignal.includes("sitemap-only") && item.repairRoute.includes("lean sitemap")));
check("workflow tree checks expose looper permissions", tree.checks.every((item) => item.looperOutputPermission.canWrite.includes("evidence") && item.looperOutputPermission.cannotWrite.includes("verified_outcome")));
check("workflow tree uses bracket status with explicit not-applicable marker", tree.checks.every((item) => ["[ ]", "[_]", "[-]"].includes(item.status)));
check("workflow tree detects P0 open line", tree.handoff.openLines.some((item) => item.checkId === "crawl_index_gate" && item.failSignal.includes("P0")));
check("workflow tree does not promote title or H1 to P0", tree.checks.find((item) => item.id === "crawl_index_gate")?.repairRoute.includes("cannot be P0 by themselves"));
check("workflow tree carries forbidden drift", tree.handoff.forbiddenDrift.some((item) => item.includes("estimates as verified clicks")));
check("workflow tree carries target-site UX guard", tree.handoff.mustCarryForward.some((item) => item.includes("desktop/mobile UX Guard")) && tree.handoff.forbiddenDrift.some((item) => item.includes("first-viewport")));
check("workflow tree compares best practices", tree.bestPractices.length >= 6 && tree.bestPractices.some((item) => item.id === "google_search_essentials") && tree.bestPractices.some((item) => item.id === "google_large_site_quality") && tree.bestPractices.some((item) => item.id === "ai_seo_agent_pattern"));
check("workflow tree keeps best practice fit unknown while evidence or review is open", tree.summary.bestPracticeAverageFit === null);
check("workflow tree integrity blocks raw fact fabrication", tree.integrity.join(" ").includes("does not create raw SEO facts"));

const emptyTree = buildSeoWorkflowTree({}, { host: "empty.example" });
check("empty workflow tree shows missing evidence", emptyTree.summary.missingEvidence > 0 && emptyTree.handoff.missingEvidence.length > 0);
check("declared branches are never silently omitted", tree.trees.every((item) => item.uncoveredBranches.length === 0));

const strictHostTree = buildSeoWorkflowTree({
  siteAudits: [
    { id: "cross_host_spoof", host: "other-example.com", createdAt: "2026-08-01T00:00:00.000Z", summary: { priorityCounts: { P0: 0 } } },
    { id: "correct_host", host: "example.com", createdAt: "2026-07-01T00:00:00.000Z", summary: { priorityCounts: { P0: 2 } } }
  ]
}, { host: "example.com" });
check("host evidence match is exact rather than substring based", strictHostTree.checks.find((item) => item.id === "crawl_index_gate")?.failSignal.includes("2 P0"));

const unorderedEvidenceTree = buildSeoWorkflowTree({
  siteAudits: [
    { id: "newer", host: "time.example", createdAt: "2026-07-20T00:00:00.000Z", summary: { priorityCounts: { P0: 3 } } },
    { id: "older_last", host: "time.example", createdAt: "2026-06-20T00:00:00.000Z", summary: { priorityCounts: { P0: 0 } } }
  ]
}, { host: "time.example" });
check("latest evidence is selected by valid time rather than array order", unorderedEvidenceTree.checks.find((item) => item.id === "crawl_index_gate")?.failSignal.includes("3 P0"));

const unknownCountTree = buildSeoWorkflowTree({
  siteAudits: [{ id: "missing_count", host: "unknown.example", summary: { priorityCounts: {} } }],
  sitemapDiagnostics: [{ id: "missing_task_count", host: "unknown.example" }]
}, { host: "unknown.example" });
check("unknown gate counts do not become zero or pass", unknownCountTree.checks.find((item) => item.id === "crawl_index_gate")?.result === "insufficient_evidence"
  && unknownCountTree.checks.find((item) => item.id === "sitemap_canonical_gate")?.result === "insufficient_evidence");

const legacyRenderUnknownTree = buildSeoWorkflowTree({
  siteAudits: [{ id: "legacy_without_render", host: "legacy.example", renderingCoverage: { requested: null, evidenceStatus: "needs_data" } }]
}, { host: "legacy.example" });
const legacyRenderGate = legacyRenderUnknownTree.checks.find((item) => item.id === "javascript_rendering_evidence_gate");
check("unknown renderer request remains insufficient evidence", legacyRenderGate?.result === "insufficient_evidence"
  && legacyRenderGate.failSignal === "Required evidence is missing.");

const sourceNameSpoofTree = buildSeoWorkflowTree({
  trafficSnapshots: [{
    id: "fake_gsc_name",
    host: "example.com",
    source: "not-gsc-but-name-contains-gsc",
    verified: false,
    status: "available",
    rows: [{ query: "fake", page: "https://example.com/fake", clicks: 99, impressions: 100 }]
  }]
}, { host: "example.com" });
check("source text containing gsc cannot override explicit unverified state", sourceNameSpoofTree.checks.find((item) => item.id === "traffic_conversion_gate")?.result === "insufficient_evidence");

const unknownAuthorityTree = buildSeoWorkflowTree({
  aiVisibilityIntelligenceSnapshots: [{
    id: "ai_unknown_only",
    host: "example.com",
    summary: { observedMentions: 0, unknownMentions: 3, needsData: 3 }
  }]
}, { host: "example.com" });
const unknownAuthorityGate = unknownAuthorityTree.checks.find((item) => item.id === "authority_ai_gate");
check("unknown AI rows do not make authority gate pass", unknownAuthorityGate.result === "fail" && unknownAuthorityGate.failSignal.includes("needs data=3"));

const observedAuthorityTree = buildSeoWorkflowTree({
  aiVisibilityIntelligenceSnapshots: [{
    id: "ai_observed",
    host: "example.com",
    summary: { observedMentions: 2, unknownMentions: 0, needsData: 0 }
  }]
}, { host: "example.com" });
check("complete AI observations can become a candidate gate", observedAuthorityTree.checks.find((item) => item.id === "authority_ai_gate")?.result === "candidate_pass");

const observedOutcomeTree = buildSeoWorkflowTree({
  outcomeValidationSnapshots: [{
    id: "outcome_v2_observed",
    host: "example.com",
    schemaVersion: "2.0",
    evaluatorVersion: "2.1.0",
    rows: [{ outcomeStatus: "observed_change" }],
    summary: { observedChange: 1 }
  }]
}, { host: "example.com" });
const observedOutcomeGate = observedOutcomeTree.checks.find((item) => item.id === "outcome_validation_gate");
check("workflow accepts V2 classification availability without claiming improvement", observedOutcomeGate?.result === "candidate_pass" && observedOutcomeGate.failSignal === "" && observedOutcomeGate.repairRoute.includes("point deltas observational"));

const forgedCausalTree = buildSeoWorkflowTree({
  outcomeValidationSnapshots: [{
    id: "outcome_v2_forged_causal",
    host: "example.com",
    schemaVersion: "2.0",
    evaluatorVersion: "2.1.0",
    rows: [{ outcomeStatus: "causal_estimate_with_control", causalLanguageAllowed: true, proofStatus: "provided", experiment: {} }]
  }]
}, { host: "example.com" });
check("workflow rejects causal status without bound artifacts and receipt", forgedCausalTree.checks.find((item) => item.id === "outcome_validation_gate")?.result === "fail");

const legacyOutcomeTree = buildSeoWorkflowTree({
  outcomeValidationSnapshots: [{ id: "legacy_outcome", host: "example.com", rows: [{ outcomeStatus: "improved" }], summary: { improved: 1 } }]
}, { host: "example.com" });
const legacyOutcomeGate = legacyOutcomeTree.checks.find((item) => item.id === "outcome_validation_gate");
check("workflow rejects legacy improved status as V2 proof", legacyOutcomeGate?.result === "fail" && legacyOutcomeTree.handoff.openLines.some((item) => item.checkId === "outcome_validation_gate"));


const sitemapHost = "snapshot.example";
const sitemapUrl = "https://snapshot.example/asset";
const sitemapGateResults = (fetched, page) => {
  const store = page ? { siteAudits: [{ host: sitemapHost, pages: [page] }] } : {};
  store.sitemapDiagnostics = [buildSitemapDiagnosticsSnapshot({ host: sitemapHost, fetched }, store)];
  return buildSeoWorkflowTree(store, { host: sitemapHost }).checks
    .filter(c => ["sitemap_canonical_gate", "index_worthiness_gate"].includes(c.id));
};
for (const [label, fetched] of [
  ["failed", { sources: [], errors: [{ status: 503 }] }],
  ["truncated", { sources: [{ type: "sitemap_index", childSitemaps: [sitemapUrl] }], truncated: true }],
  ["partial", { sources: [{ urls: [sitemapUrl] }], errors: [{ status: 404 }] }],
  ["empty", { sources: [{ urls: [] }] }],
  ["uncrawled", { sources: [{ urls: [sitemapUrl] }] }]
]) {
  const gates = sitemapGateResults(fetched);
  check("unverified sitemap never passes either gate " + label, gates.length === 2 && gates.every(c => ["insufficient_evidence", "manual_review"].includes(c.result)));
}
const observedGates = sitemapGateResults({ sources: [{ urls: [sitemapUrl] }] }, { url: sitemapUrl, statusCode: 200, indexable: true });
check("complete observed sitemap supports a candidate review", observedGates.every(c => c.result === "candidate_pass"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

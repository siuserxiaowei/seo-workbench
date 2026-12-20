import { buildTrafficInsightTasks, buildTrafficInsights, expectedCtr, isCtrOpportunity, isLowRankOpportunity, isVerifiedGscSnapshot, isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";
import { gscImportedSnapshot, gscImportedSnapshotWithDeclaredRawHash, gscProviderSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const snapshot = gscImportedSnapshot({
  id: "traffic_test",
  host: "example.com",
  source: "gsc_csv",
  sourceLabel: "GSC CSV",
  dateRange: { start: "2026-05-01", end: "2026-05-28" },
  rows: [
    { query: "best ai pr tools", page: "https://example.com/best-ai-pr-tools", clicks: 12, impressions: 3000, ctr: 0.004, position: 4.2 },
    { query: "ai pr software", page: "https://example.com/ai-pr", clicks: 10, impressions: 1200, ctr: 0.0083, position: 8.5 },
    { query: "ai press release tool", page: "https://example.com/a", clicks: 5, impressions: 900, ctr: 0.0055, position: 9.2 },
    { query: "ai press release tool", page: "https://example.com/b", clicks: 3, impressions: 700, ctr: 0.0042, position: 10.1 },
    { query: "tiny query", page: "https://example.com/tiny", clicks: 0, impressions: 20, ctr: 0, position: 3 }
  ]
});

const insights = buildTrafficInsights(snapshot, { host: "example.com" });
const unknownMetricInsights = buildTrafficInsights(gscImportedSnapshot({
  id: "unknown_metrics",
  source: "gsc_csv",
  rows: [{ query: "unknown query", page: "https://example.com/unknown", impressions: 1000, clicks: "", ctr: "", position: "" }]
}));
const manualSnapshot = {
  id: "manual_traffic",
  host: "example.com",
  source: "manual",
  sourceLabel: "Manual traffic import",
  status: "available",
  verified: false,
  rows: [{ query: "manual keyword", page: "https://example.com/page", clicks: 10, impressions: 1000, ctr: 0.01, position: 6 }]
};
const manualInsights = buildTrafficInsights(manualSnapshot, { host: "example.com" });
check("expected ctr API retained as a triage prior", expectedCtr(4.2) > 0.05);
check("expected ctr preserves unknown position", expectedCtr("") === "" && expectedCtr(null) === "" && expectedCtr("unknown") === "");
check("verified GSC snapshot recognized", isVerifiedGscSnapshot(snapshot));
check("hash-bound imported GSC page snapshot recognized", isVerifiedGscTrafficSnapshot(gscImportedSnapshot({ rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] })));
check("provider artifact is distinguishable from imported export", gscProviderSnapshot({ host: "example.com", rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] }).providerVerified === true && snapshot.providerVerified === false && snapshot.evidenceTier === "imported_export");
const declaredRawHashImport = gscImportedSnapshotWithDeclaredRawHash({ host: "example.com", rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] }, "e".repeat(64));
check("client raw-file hash cannot replace the server snapshot binding", declaredRawHashImport.provenance.sourceArtifact.sha256 === declaredRawHashImport.provenance.sourceSnapshotHash && declaredRawHashImport.provenance.sourceArtifact.declaredRawFileHash === "e".repeat(64) && declaredRawHashImport.provenance.sourceArtifact.rawFileArtifactResolved === false && declaredRawHashImport.provenance.sourceArtifact.hashScope === "normalized_snapshot");
const tamperedProviderSnapshot = gscProviderSnapshot({ host: "example.com", rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] });
tamperedProviderSnapshot.rows[0].clicks = 999;
check("self-reported provider hash cannot survive payload tampering", !isVerifiedGscTrafficSnapshot(tamperedProviderSnapshot));
const forgedProviderSnapshot = gscProviderSnapshot({ host: "example.com", rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] });
forgedProviderSnapshot.provenance.verification.issuer = "client_self_report";
check("client issuer and hash-shaped artifact cannot manufacture provider verification", !isVerifiedGscTrafficSnapshot(forgedProviderSnapshot));
check("GSC-looking source without explicit verified state is rejected", !isVerifiedGscTrafficSnapshot({ source: "gsc_csv", rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] }));
check("client verified true cannot replace provenance", !isVerifiedGscTrafficSnapshot({ source: "gsc_csv", verified: true, rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] }));
check("self-declared custom source is not verified GSC", !isVerifiedGscTrafficSnapshot({ source: "custom_import", verified: true, rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] }));
check("page-level GSC without query is not query insight ready", !isVerifiedGscSnapshot(gscImportedSnapshot({ rows: [{ page: "https://example.com/page", clicks: 4, impressions: 100 }] })));
check("manual snapshot is not verified GSC", !isVerifiedGscSnapshot(manualSnapshot));
check("manual page-level snapshot is not verified GSC", !isVerifiedGscTrafficSnapshot(manualSnapshot));
check("manual traffic does not generate insights", manualInsights.insightCount === 0 && manualInsights.reason.includes("verified GSC"));
check("ctr triage screen", isCtrOpportunity({ impressions: 3000, ctr: 0.004, position: 4.2, lostClicks: 200 }));
check("low rank opportunity rule", isLowRankOpportunity({ impressions: 1200, position: 8.5 }));
check("insights ok", insights.ok);
check("insights use verified source", insights.source === "verified_gsc");
check("ctr prior review generated", insights.insights.some((item) => item.type === "ctr_prior_review" && item.query === "best ai pr tools"));
const ctrPriorReviews = insights.insights.filter((item) => item.type === "ctr_prior_review");
check("ctr curve is explicitly labeled as an unvalidated local heuristic", ctrPriorReviews.length > 0 && ctrPriorReviews.every((item) => item.expectedCtrBasis === "generic_unvalidated_prior" && item.expectedCtrPrior?.evidenceClass === "local_heuristic" && item.expectedCtrPrior?.role === "generic_unvalidated_position_ctr_prior" && item.expectedCtrPrior?.calibrationStatus === "not_calibrated_to_site"));
check("ctr heuristic is P2 triage only and not forecast eligible", ctrPriorReviews.every((item) => item.priority === "P2" && item.gateStatus === "needs_data" && item.automationPermission === "propose" && item.allowNewPages === false && item.expectedCtrPrior?.forecastEligible === false && item.lostClicks === null && item.lostClicksStatus === "not_estimated" && item.causal === false));
check("ctr heuristic serialization cannot claim calibrated status", ctrPriorReviews.every((item) => !/\"(?:evidenceClass|expectedCtrBasis)\":\"calibrated_(?:model|prior)\"/i.test(JSON.stringify(item))));
check("ranking observation generated", insights.insights.some((item) => item.type === "ranking_observation" && item.query === "ai pr software"));
check("multi-page ownership review generated", insights.insights.some((item) => item.type === "multi_page_ownership_review" && item.query === "ai press release tool"));
const ownershipReview = insights.insights.find((item) => item.type === "multi_page_ownership_review");
check("same-query pages do not establish cannibalization", ownershipReview?.decision === "cannibalization_not_established" && ownershipReview.reason.includes("does not establish cannibalization"));
check("ownership review requires contextual segmentation", ["intent", "locale", "device", "country", "time window", "SERP"].every((term) => ownershipReview.requiredChecks.join(" ").toLowerCase().includes(term.toLowerCase())));
check("ownership review does not prescribe destructive consolidation", ["merge", "canonical", "redirect"].every((action) => ownershipReview.prohibitedDefaultActions.includes(action)));
check("tiny query ignored", !insights.insights.some((item) => item.query === "tiny query"));
check("lost clicks are not estimated", insights.summary.estimatedLostClicks === null && insights.insights.every((item) => item.lostClicks === null));
check("insights never escalate above P2", insights.insights.every((item) => item.priority === "P2"));
check("unknown metrics do not become zero-valued insight evidence", unknownMetricInsights.insightCount === 0 && unknownMetricInsights.summary.estimatedLostClicks === null);
const unknownClickOwnership = buildTrafficInsights(gscImportedSnapshot({
  id: "unknown_clicks",
  source: "gsc_csv",
  rows: [
    { query: "multi page unknown clicks", page: "https://example.com/one", clicks: "", impressions: 400, ctr: "", position: 8 },
    { query: "multi page unknown clicks", page: "https://example.com/two", clicks: 3, impressions: 350, ctr: 0.008, position: 9 }
  ]
})).insights.find((item) => item.type === "multi_page_ownership_review");
check("ownership aggregation preserves unknown clicks and ctr", unknownClickOwnership?.clicks === "" && unknownClickOwnership?.ctr === "");
const tasks = buildTrafficInsightTasks(insights.insights.slice(0, 3), { host: "example.com" });
check("tasks generated", tasks.length === 3);
check("task source", tasks[0].source === "traffic_insight");
check("tasks require proof", tasks.every((task) => task.proof && task.proof.required && task.proof.status === "missing"));
check("verified proof steps include GSC", tasks.every((task) => task.verificationSteps.join(" ").includes("GSC")));
check("tasks are P2 propose-only and never create pages", tasks.every((task) => task.priority === "P2" && task.automationPermission === "propose" && task.allowNewPages === false));
check("tasks reject causal claims", tasks.every((task) => task.causal === false && task.causalClaim === false));
check("tasks require UX Guard", tasks.every((task) => task.uxGuard?.required && task.uxGuard.checks.some((item) => item.includes("first viewport"))));
check("apply and publish approvals are separate", tasks.every((task) => task.changeProposal?.applyApproval?.required && task.changeProposal?.publishApproval?.required && task.changeProposal.publishApproval.independentFromApply));
check("tasks do not prescribe rewrite expand or linking", tasks.every((task) => !/rewrite|expand|add internal link/i.test(`${task.how} ${task.verificationSteps.join(" ")}`)));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

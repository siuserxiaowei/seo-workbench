import { buildBacklinkIntelligenceSnapshot } from "./backlink-intelligence.mjs";
import { buildAndStoreBacklinkIntelligence, normalizeSemrushImport } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const analytics = normalizeSemrushImport({
  kind: "backlink_analytics",
  host: "example.com",
  site: "example.com",
  competitorHosts: ["competitor.example"],
  csv: [
    "Source URL,Target URL,Anchor,Authority,First Seen,Last Seen,Action",
    "https://editorial.example/best-ai-roleplay,https://competitor.example/ai-roleplay,best ai roleplay,64,2026-05-01,2026-06-01,new",
    "https://review.example/roleplay-tools,https://example.com/ai-roleplay,Example AI,42,2026-05-01,2026-06-01,active",
    "https://old.example/list,https://example.com/old,best ai roleplay,55,2026-04-01,2026-05-01,lost",
    "https://directory.example/tools,https://competitor.example/chat,best ai roleplay,51,2026-05-02,2026-06-02,new"
  ].join("\n")
});

const audit = normalizeSemrushImport({
  kind: "backlink_audit",
  host: "example.com",
  site: "example.com",
  csv: [
    "Source URL,Target URL,Anchor,Toxic Score,Category,Action",
    "https://spam.example/bad,https://example.com/ai-roleplay,cheap ai chat,88,link network,disavow",
    "https://risk.example/post,https://example.com/ai-roleplay,best ai roleplay,52,suspicious pattern,remove"
  ].join("\n")
});

check("imports ok", analytics.ok === true && audit.ok === true);

const snapshot = buildBacklinkIntelligenceSnapshot([analytics, audit], { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.rowCount === 6);
check("referring domains counted", snapshot.summary.referringDomains === 4);
check("risk rows detected", snapshot.summary.riskLinks === 2 && snapshot.summary.disavowCandidates === 1);
check("declared competitor candidates detected", snapshot.summary.outreachOpportunities === 2 && snapshot.opportunities.every((row) => row.opportunityType === "declared_competitor_link_candidate" && row.competitorStatus === "declared_competitor"));
const unconfiguredAnalytics = normalizeSemrushImport({
  kind: "backlink_analytics",
  host: "example.com",
  site: "example.com",
  csv: "Source URL,Target URL,Authority Score\nhttps://editorial.example/a,https://other.example/a,50\n"
});
const unconfiguredSnapshot = buildBacklinkIntelligenceSnapshot([unconfiguredAnalytics], { host: "example.com", site: "example.com" });
check("unconfigured non-owned target is preserved but not actionable", unconfiguredSnapshot.opportunities.length === 0 && unconfiguredSnapshot.summary.outreachOpportunities === 0 && unconfiguredSnapshot.summary.nonOwnedTargetCandidates === 1 && unconfiguredSnapshot.nonOwnedTargetCandidates[0].opportunityType === "non_owned_target_candidate");
check("lost links detected", snapshot.summary.lostLinks === 1 && snapshot.lostLinks[0].sourceHost === "old.example");
check("anchor risk detected", snapshot.summary.moneyAnchorRisks >= 1 && snapshot.anchors.some((row) => row.risk === "money_anchor_concentration"));
check("tasks proof gated", snapshot.taskCount >= 5 && snapshot.tasks.every((task) => task.source === "backlink_intelligence" && task.proof && task.proof.required));
check("risk tasks are P2 propose-only manual review", snapshot.tasks.filter((task) => task.category === "backlink_manual_review").every((task) => task.priority === "P2" && task.automationPermission === "propose" && task.reviewStatus === "manual_review"));
check("risk evidence preserves provenance", snapshot.risks.every((row) => Object.hasOwn(row, "vendorAction") && Object.hasOwn(row, "rawToxicScore") && Object.hasOwn(row, "heuristicReviewBand") && row.priorityCeiling === "P2"));
const analyticsOnlySnapshot = buildBacklinkIntelligenceSnapshot([analytics], { host: "example.com", site: "example.com" });
check("analytics-only intelligence keeps risk unavailable", analyticsOnlySnapshot.summary.riskAssessmentStatus === "unavailable" && analyticsOnlySnapshot.summary.disavowCandidates === 0 && analyticsOnlySnapshot.risks.length === 0);
const legacyActionSnapshot = buildBacklinkIntelligenceSnapshot([{ id: "legacy_action", kind: "backlink_audit", host: "example.com", site: "example.com", rows: [
  { sourceType: "backlink_audit", sourceUrl: "https://legacy.example/a", targetUrl: "https://example.com/", recommendedAction: "disavow" },
  { sourceType: "backlink_audit", sourceUrl: "https://negative.example/a", targetUrl: "https://example.com/", vendorAction: "do not disavow" },
  { sourceType: "backlink_audit", sourceUrl: "https://negative.example/b", targetUrl: "https://example.com/", vendorAction: "not remove" }
] }], { host: "example.com", site: "example.com" });
check("legacy and negative vendor text is fail-closed", legacyActionSnapshot.risks.length === 0 && legacyActionSnapshot.summary.disavowCandidates === 0 && legacyActionSnapshot.summary.riskAssessmentStatus === "needs_data");
check("integrity says no fake backlinks", snapshot.integrity.join(" ").includes("No backlink count") && snapshot.integrity.join(" ").includes("manual proof"));

const providerAFullOld = { id: "a_full_old", kind: "backlink_analytics", provider: "ahrefs", snapshotScope: "full", importedAt: "2026-01-01", host: "example.com", rows: [{ sourceType: "backlink_analytics", sourceUrl: "https://a.example/old", targetUrl: "https://example.com/", linkState: "new" }] };
const providerAFullNew = { id: "a_full_new", kind: "backlink_analytics", provider: "ahrefs", snapshotScope: "full", importedAt: "2026-02-01", host: "example.com", rows: [{ sourceType: "backlink_analytics", sourceUrl: "https://a.example/new", targetUrl: "https://example.com/", linkState: "new" }] };
const providerAPartial = { id: "a_partial", kind: "backlink_analytics", provider: "ahrefs", snapshotScope: "partial", importedAt: "2026-03-01", host: "example.com", rows: [{ sourceType: "backlink_analytics", sourceUrl: "https://a.example/partial", targetUrl: "https://example.com/", linkState: "new" }] };
const providerBFull = { id: "b_full", kind: "backlink_analytics", provider: "moz", snapshotScope: "full", importedAt: "2026-02-01", host: "example.com", rows: [{ sourceType: "backlink_analytics", sourceUrl: "https://b.example/full", targetUrl: "https://example.com/", linkState: "new" }] };
const scopeSnapshot = buildBacklinkIntelligenceSnapshot([providerAFullOld, providerAFullNew, providerAPartial, providerBFull], { host: "example.com" });
check("full snapshots replace only same provider and kind", scopeSnapshot.rowCount === 3 && !scopeSnapshot.newLinks.some((row) => row.sourceUrl === "https://a.example/old") && scopeSnapshot.newLinks.some((row) => row.sourceUrl === "https://a.example/new"));
check("partial and other-provider snapshots coexist", scopeSnapshot.domains.some((row) => row.domain === "a.example") && scopeSnapshot.domains.some((row) => row.domain === "b.example") && scopeSnapshot.evidenceCoverage.status === "partial_or_unknown");
check("backlink rows retain snapshot provenance", scopeSnapshot.newLinks.concat(scopeSnapshot.nonOwnedTargetCandidates).every((row) => row.snapshotScope && row.reportProvider && row.rowEvidenceId));

const duplicateAnchorRows = Array.from({ length: 4 }, () => ({ sourceType: "backlink_analytics", sourceUrl: "https://same.example/post", targetUrl: "https://example.com/page", anchor: "best ai roleplay", rowEvidenceId: "same-link-evidence" }));
const duplicateAnchorSnapshot = buildBacklinkIntelligenceSnapshot([{ id: "duplicate_anchor", kind: "backlink_analytics", provider: "semrush", snapshotScope: "partial", host: "example.com", rows: duplicateAnchorRows }], { host: "example.com" });
const duplicateAnchor = duplicateAnchorSnapshot.anchors.find((row) => row.anchor === "best ai roleplay");
check("duplicate backlink rows cannot manufacture money-anchor concentration", duplicateAnchor?.count === 1 && duplicateAnchor?.risk === "normal" && duplicateAnchorSnapshot.summary.moneyAnchorRisks === 0);

const db = { semrushImports: [analytics, audit], backlinkIntelligenceSnapshots: [], tasks: [] };
const stored = buildAndStoreBacklinkIntelligence(db, { host: "example.com", site: "example.com" });

check("workbench stores snapshot", stored.id && db.backlinkIntelligenceSnapshots.length === 1);
check("workbench stores backlink tasks", db.tasks.length === stored.taskCount && db.tasks.every((task) => task.category.includes("backlink") || task.category.includes("link") || task.category.includes("anchor")));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

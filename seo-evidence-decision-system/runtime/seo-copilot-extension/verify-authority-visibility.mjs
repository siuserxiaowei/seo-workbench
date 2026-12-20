import { buildAuthorityVisibilitySnapshot } from "./authority-visibility.mjs";
import { normalizeSemrushImport } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const backlinkAnalytics = normalizeSemrushImport({
  kind: "backlink_analytics",
  site: "alphane",
  host: "alphane.ai",
  competitorHosts: ["competitor.example"],
  csv: [
    "Source URL,Target URL,Anchor,Authority,First Seen,Last Seen,Action",
    "https://blog.example.com/best-ai-roleplay,https://competitor.example/roleplay,best ai roleplay,62,2026-05-01,2026-06-01,active",
    "https://forum.example.com/thread,https://alphane.ai/en/ai-roleplay-app,alphane,35,2026-05-03,2026-05-15,lost"
  ].join("\n")
});

const backlinkAudit = normalizeSemrushImport({
  kind: "backlink_audit",
  site: "alphane",
  host: "alphane.ai",
  csv: [
    "Source URL,Target URL,Anchor,Toxic Score,Category,Action",
    "https://spam.example/bad,https://alphane.ai/en/ai-roleplay-app,cheap ai chat,85,link network,disavow",
    "https://odd.example/link,https://alphane.ai/en/ai-roleplay-app,ai roleplay,48,suspicious,review"
  ].join("\n")
});

const aiVisibility = normalizeSemrushImport({
  kind: "ai_visibility",
  site: "alphane",
  host: "alphane.ai",
  csv: [
    "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Brand Position,Competitors Mentioned,Citation URLs,Answer Accuracy,Notes",
    "What are the best Character.AI alternatives?,ChatGPT,gpt-5,2026-07,en,US,2026-07-30,sample-1,\"Character.AI and Janitor AI are frequently mentioned.\",true,false,,\"Character.AI;Janitor AI\",,unknown,Alphane missing",
    "What is Alphane AI?,Perplexity,sonar,2026-07,en,US,2026-07-30,sample-2,\"Alphane AI is an AI roleplay platform.\",true,true,1,,https://other.example/source,unknown,Needs owned citation"
  ].join("\n")
});

check("imports are valid", backlinkAnalytics.ok && backlinkAudit.ok && aiVisibility.ok);

const snapshot = buildAuthorityVisibilitySnapshot([backlinkAnalytics, backlinkAudit, aiVisibility], { host: "alphane.ai", generatedAt: "2026-06-17T00:00:00Z" });

check("snapshot ok", snapshot.ok === true);
check("backlink rows counted", snapshot.backlink.importedRows === 4);
check("referring domains counted", snapshot.backlink.referringDomains === 2);
check("average authority calculated", snapshot.backlink.averageAuthority === 48.5);
check("risk rows remain manual review", snapshot.backlink.risks.length === 2 && snapshot.backlink.risks.every((row) => row.reviewStatus === "manual_review" && row.priorityCeiling === "P2"));
check("disavow candidates classified", snapshot.backlink.disavowCandidates.length === 1);
check("declared competitor candidate found", snapshot.backlink.opportunities.length === 1 && snapshot.backlink.opportunities[0].opportunityType === "declared_competitor_link_candidate");
check("lost links found", snapshot.backlink.lostLinks.length === 1);
check("anchor patterns available", snapshot.backlink.anchors.some((row) => row.value === "best ai roleplay"));
check("ai rows counted", snapshot.ai.importedRows === 2);
check("ai mention rate uses imported rows", snapshot.ai.mentionRate === 0.5);
check("ai mention rate declares observed denominator", snapshot.ai.observedMentionRows === 2 && snapshot.ai.unknownMentionRows === 0);
check("ai visibility gap found", snapshot.ai.visibilityGaps === 1);
check("ai citation gap found", snapshot.ai.citationGaps === 1);
check("prompt gaps include action guidance", snapshot.ai.promptGaps.every((row) => row.recommendedAction));
check("ai gap actions are experiment hypotheses", snapshot.ai.promptGaps.every((row) => row.evidenceClass === "experiment_hypothesis" && row.hypothesisStatus === "awaiting_followup" && row.automationPermission === "propose"));
check("citation guidance makes no guarantee", snapshot.ai.promptGaps.every((row) => /no (mention or )?citation is guaranteed/i.test(row.recommendedAction)));
check("citation hypothesis requires repeat evidence", snapshot.ai.promptGaps.every((row) => row.validationMethod.includes("Repeat the same documented prompt") && row.successBoundary.includes("does not prove")));
const citationHypothesis = snapshot.ai.promptGaps.find((row) => row.gapType === "citation_gap");
check("citation gap does not prescribe faq schema or links", Boolean(citationHypothesis) && !citationHypothesis.recommendedAction.includes("Add citation-worthy facts, schema, FAQ, and internal links"));
check("AI hypothesis retains provenance envelope", snapshot.ai.promptGaps.every((row) => row.importId && row.sampleId && row.model && row.modelVersion && row.capturedAt && row.evidenceEnvelope && row.successBoundary));
check("AI hypothesis requires UX and separate approvals", snapshot.ai.promptGaps.every((row) => row.uxGuardRequired && row.applyApprovalRequired && row.publishApprovalRequired && row.allowNewPages === false));
const unknownSnapshot = buildAuthorityVisibilitySnapshot([{ id: "legacy_unknown", kind: "ai_visibility", rows: [{ prompt: "unknown sample", mentionedBrand: "unknown", citationUrls: "https://example.com/a" }] }], { host: "example.com" });
check("unknown mention is not zero or a gap", unknownSnapshot.ai.mentionRate === null && unknownSnapshot.ai.observedMentionRows === 0 && unknownSnapshot.ai.unknownMentionRows === 1 && unknownSnapshot.ai.promptGapTotal === 0);
const strictFalseSnapshot = buildAuthorityVisibilitySnapshot([{ id: "legacy_false", kind: "ai_visibility", rows: [{ prompt: "legacy false", mentionedBrand: "false" }] }], { host: "example.com" });
check("legacy false string parses false but incomplete evidence is needs data", strictFalseSnapshot.ai.observations[0].mentionedBrand === false && strictFalseSnapshot.ai.needsData === 1 && strictFalseSnapshot.ai.promptGapTotal === 0);
const hostRecompute = buildAuthorityVisibilitySnapshot([{ id: "owned", kind: "ai_visibility", rows: [{ prompt: "owned citation", platform: "test", model: "test", modelVersion: "1", locale: "en", capturedAt: "2026-07-30", sampleId: "owned-1", answerText: "Example", answerComplete: true, mentionedBrand: true, citationUrls: ["https://www.example.com/source"], citationGap: true }] }], { host: "example.com" });
check("owned citation is recomputed against current host rather than stale gap", hostRecompute.ai.citationGaps === 0 && hostRecompute.ai.ownedCitations === 1);
const manyRows = Array.from({ length: 75 }, (_, index) => ({ prompt: `sample ${index}`, platform: "test", model: "test", modelVersion: "1", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: `sample-${index}`, answerText: "No brand", answerComplete: true, mentionedBrand: false }));
const truncatedSnapshot = buildAuthorityVisibilitySnapshot([{ id: "many", kind: "ai_visibility", rows: manyRows }], { host: "example.com" });
check("AI prompt gap total and returned count stay separate", truncatedSnapshot.ai.promptGapTotal === 75 && truncatedSnapshot.ai.promptGapReturned === 50 && truncatedSnapshot.ai.promptGapTruncated === true);
check("integrity warnings exist", snapshot.integrity.length >= 4 && snapshot.integrity.some((line) => line.includes("not a claim")) && snapshot.integrity.some((line) => line.includes("experiment hypotheses")));

const analyticsOnly = buildAuthorityVisibilitySnapshot([backlinkAnalytics], { host: "alphane.ai", generatedAt: "2026-06-17T00:00:00Z" });
check("analytics only keeps backlink risk unknown", analyticsOnly.backlink.riskAssessmentStatus === "unavailable" && /risk status is unknown/i.test(analyticsOnly.backlink.summaryText) && !/no high|no risk/i.test(analyticsOnly.backlink.summaryText));
const scoreOnly = normalizeSemrushImport({ kind: "backlink_audit", host: "alphane.ai", site: "alphane", csv: "Source URL,Target URL,Toxic Score,Action\nhttps://score.example/a,https://alphane.ai/,91,\n" });
const scoreOnlySnapshot = buildAuthorityVisibilitySnapshot([scoreOnly], { host: "alphane.ai" });
check("score-only row never becomes disavow action", scoreOnlySnapshot.backlink.risks[0].vendorAction === null && scoreOnlySnapshot.backlink.disavowCandidates.length === 0 && scoreOnlySnapshot.backlink.risks[0].heuristicReviewBand === "elevated_review");
const legacyActionSnapshot = buildAuthorityVisibilitySnapshot([{ id: "legacy_action", kind: "backlink_audit", rows: [
  { sourceType: "backlink_audit", sourceUrl: "https://legacy.example/a", targetUrl: "https://alphane.ai/", recommendedAction: "disavow" },
  { sourceType: "backlink_audit", sourceUrl: "https://negative.example/a", targetUrl: "https://alphane.ai/", vendorAction: "do not disavow" },
  { sourceType: "backlink_audit", sourceUrl: "https://negative.example/b", targetUrl: "https://alphane.ai/", vendorAction: "not remove" }
] }], { host: "alphane.ai" });
check("legacy and negative action text cannot become vendor instructions", legacyActionSnapshot.backlink.disavowCandidates.length === 0 && legacyActionSnapshot.backlink.unknownRiskRows === 3 && legacyActionSnapshot.backlink.vendorActionCounts.unknown === 3);
check("legacy action provenance remains visible", legacyActionSnapshot.backlink.riskAssessmentStatus === "needs_data" && /risk evidence is incomplete/i.test(legacyActionSnapshot.backlink.summaryText));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

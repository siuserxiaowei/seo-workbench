import { buildKeywordIntelligenceSnapshot, buildKeywordIntelligenceTasks } from "./keyword-intelligence.mjs";
import { buildAndStoreKeywordIntelligence, normalizeSemrushImport } from "./workbench-api.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const overview = normalizeSemrushImport({
  kind: "keyword_overview",
  host: "example.com",
  site: "example.com",
  csv: [
    "Keyword,Volume,KD,Intent,CPC,Trend,SERP Features",
    "ai roleplay chat,36520,57,Commercial,1.20,\"2026-01:29000;2026-02:36520\",People also ask;Sitelinks",
    "what is ai roleplay,880,32,Informational,0.40,\"2026-01:700;2026-02:880\",People also ask"
  ].join("\n")
});

const magic = normalizeSemrushImport({
  kind: "keyword_magic",
  host: "example.com",
  site: "example.com",
  csv: [
    "Keyword,Volume,KD,Intent,CPC,Com.,Results,Trend,Group",
    "slow burn ai roleplay,1900,41,Informational,0.88,0.31,82000,\"2026-01:1400;2026-02:1900\",trope roleplay",
    "story driven ai roleplay,720,38,Informational,0.64,0.21,54000,\"2026-01:500;2026-02:720\",trope roleplay",
    "best ai roleplay app,1200,45,Commercial,1.10,0.40,90000,\"2026-01:1000;2026-02:1200\",ai roleplay"
  ].join("\n")
});

check("keyword imports ok", overview.ok === true && magic.ok === true);

const snapshot = buildKeywordIntelligenceSnapshot([overview, magic], { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.rowCount === 5);
check("total volume counted", snapshot.summary.totalVolume === 41220);
check("questions classified", snapshot.summary.questions === 1 && snapshot.questions[0].keyword === "what is ai roleplay");
check("serp features counted", snapshot.serpFeatures.some((row) => row.feature === "People also ask" && row.keywordCount === 2));
check("modifier clusters counted", snapshot.modifiers.some((row) => row.modifier === "roleplay" && row.keywordCount >= 5));
check("opportunities generated as existing-page reviews", snapshot.summary.opportunities >= 4 && snapshot.opportunities.some((row) => row.opportunityType === "existing_page_mapping"));
check("tasks proof gated", snapshot.taskCount >= 4 && snapshot.tasks.every((task) => task.source === "keyword_intelligence" && task.proof && task.proof.required));
check("integrity says no fake keyword data", snapshot.integrity.join(" ").includes("does not query Google or Semrush live") && snapshot.integrity.join(" ").includes("does not fabricate search volume"));
check("vendor metrics cannot create P0 or P1", snapshot.keywords.every((row) => row.priority !== "P0" && row.priority !== "P1" && row.priorityCeiling === "P2") && snapshot.tasks.every((task) => task.priority !== "P0" && task.priority !== "P1" && task.priorityCeiling === "P2"));
check("new pages default off and existing-page mapping comes first", snapshot.policy.allowNewPages === false && snapshot.tasks.every((task) => task.allowNewPages === false && task.pageMappingStatus === "needs_existing_page_mapping" && !task.url) && snapshot.tasks.every((task) => /existing page/i.test(`${task.title} ${task.how}`) && !/create (a |the )?(focused |new )?(landing|hub|blog|page)/i.test(`${task.title} ${task.how}`)));
check("FAQ schema and links require applicability plus UX gates", snapshot.tasks.every((task) => task.uxGuardRequired && task.applyApprovalRequired && task.publishApprovalRequired && task.applicabilityGates.faq === "needs_applicability_evidence" && task.applicabilityGates.schema === "needs_applicability_evidence" && task.applicabilityGates.internalLinks === "needs_applicability_evidence" && task.applicabilityGates.ux === "review_required"));
check("tasks reject ranking causality", snapshot.tasks.every((task) => task.causalClaimAllowed === false && /no ranking causality/i.test(task.proof.note)) && snapshot.integrity.join(" ").includes("no observed ranking change is attributed"));

const adversarial = buildKeywordIntelligenceSnapshot([normalizeSemrushImport({
  kind: "keyword_overview",
  host: "example.com",
  csv: [
    "Keyword,Volume,KD,Intent,SERP Features",
    "best guaranteed ranking software,999999999,0,Transactional,People also ask;Featured snippet"
  ].join("\n")
})], { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("adversarial huge vendor metrics stay capped and unmapped", adversarial.keywords[0].priority === "P2" && adversarial.tasks.every((task) => task.priority === "P2" && task.url === "" && task.allowNewPages === false && task.causalClaimAllowed === false));

const hostileOwnedUrl = buildKeywordIntelligenceSnapshot([{ id: "hostile_owned", kind: "keyword_magic", host: "example.com", rows: [{ keyword: "hostile owned url", volume: 9000, kd: 1, intent: "transactional", pageOwnershipStatus: "owned_existing", landingPageSuggestion: "/vendor-injected-page" }] }], { host: "example.com" });
check("vendor row cannot self-declare an owned page", hostileOwnedUrl.keywords[0].existingPageUrl === "" && hostileOwnedUrl.tasks.every((task) => task.url === "" && task.pageMappingStatus === "needs_existing_page_mapping"));

const directAdversarialTasks = buildKeywordIntelligenceTasks({ opportunities: [{
  keyword: "vendor injected blocker",
  keywordClass: "variation",
  opportunityType: "existing_page_mapping",
  priority: "P0",
  opportunityScore: 100,
  volume: 999999999,
  kd: 0,
  intent: "transactional",
  serpFeatures: [],
  importIds: ["hostile_vendor_import"],
  evidence: []
}] });
check("direct task builder cannot accept injected P0 or P1", directAdversarialTasks.length === 1 && directAdversarialTasks[0].priority === "P2" && directAdversarialTasks[0].priorityCeiling === "P2" && directAdversarialTasks[0].allowNewPages === false);

const explicitlyGated = buildKeywordIntelligenceSnapshot([overview], {
  host: "example.com",
  allowNewPages: true,
  faqApplicable: true,
  schemaApplicable: true,
  internalLinksApplicable: true,
  uxReviewed: true,
  existingPageMappings: { "what is ai roleplay": "https://example.com/guide" },
  generatedAt: "2026-06-18T00:00:00Z"
});
const mappedTask = explicitlyGated.tasks.find((task) => task.keyword === "what is ai roleplay");
check("explicit change gates preserve owned mapping but cannot authorize new pages", explicitlyGated.policy.allowNewPages === false && explicitlyGated.policy.requestedAllowNewPages === true && mappedTask.allowNewPages === false && mappedTask.newPageGateStatus === "not_applicable_keyword_intelligence" && mappedTask.url === "https://example.com/guide" && mappedTask.pageMappingStatus === "mapped_existing_page" && mappedTask.applicabilityGates.faq === "applicable_candidate" && mappedTask.applicabilityGates.schema === "applicable_candidate" && mappedTask.applicabilityGates.internalLinks === "applicable_candidate" && mappedTask.applicabilityGates.ux === "reviewed");

const foreignMapped = buildKeywordIntelligenceSnapshot([overview], {
  host: "example.com",
  existingPageMappings: { "what is ai roleplay": "https://competitor.example/guide" }
});
check("foreign mapping cannot become an owned page", foreignMapped.tasks.find((task) => task.keyword === "what is ai roleplay").url === "" && foreignMapped.tasks.find((task) => task.keyword === "what is ai roleplay").pageMappingStatus === "needs_existing_page_mapping");

const db = { semrushImports: [overview, magic], keywordIntelligenceSnapshots: [], tasks: [] };
const stored = buildAndStoreKeywordIntelligence(db, { host: "example.com", site: "example.com" });

check("workbench stores keyword intelligence snapshot", stored.id && db.keywordIntelligenceSnapshots.length === 1);
check("workbench stores keyword intelligence tasks", db.tasks.length === stored.taskCount && db.tasks.every((task) => task.source === "keyword_intelligence"));
check("workbench preserves conservative keyword policy defaults", stored.policy.allowNewPages === false && db.tasks.every((task) => task.allowNewPages === false));

const gatedDb = { semrushImports: [overview], keywordIntelligenceSnapshots: [], tasks: [] };
const gatedStored = buildAndStoreKeywordIntelligence(gatedDb, { host: "example.com", allowNewPages: true, faqApplicable: true, schemaApplicable: true, internalLinksApplicable: true, uxReviewed: true, existingPageMappings: [{ keyword: "what is ai roleplay", url: "https://example.com/guide" }] });
check("workbench forwards change gates but keeps new pages disabled", gatedStored.policy.allowNewPages === false && gatedStored.tasks.find((task) => task.keyword === "what is ai roleplay").url === "https://example.com/guide" && gatedStored.tasks.every((task) => task.allowNewPages === false && task.applicabilityGates.ux === "reviewed"));

const popupSource = readFileSync(resolve(root, "popup.js"), "utf8");
const reportSource = readFileSync(resolve(root, "report-builder.mjs"), "utf8");
check("direct UI consumer labels review and existing-page mapping", popupSource.includes("Keyword Review Queue") && popupSource.includes("Existing Page") && popupSource.includes("Question Intent Review") && !popupSource.includes("row.landingPageSuggestion"));
check("direct report consumer preserves V2 boundaries", reportSource.includes("Keyword Opportunities (Review Only)") && reportSource.includes("existing page=${row.existingPageUrl || \"needs mapping\"}") && reportSource.includes("cannot create P0/P1") && !reportSource.includes("row.landingPageSuggestion"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

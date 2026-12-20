import { buildContentBriefsFromKeywordMatrix, buildKeywordMatrix, buildKeywordStructureMap, buildTasksFromImports, buildTasksFromKeywordMatrix } from "./keyword-matrix.mjs";
import { parseSemrushCsv } from "./semrush-parsers.mjs";

const imports = [
  {
    id: "magic_1",
    kind: "keyword_magic",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("keyword_magic", "Keyword,Volume,KD,Intent,CPC,Group\nslow burn ai roleplay,1900,41,Informational,0.88,trope roleplay\nai roleplay chat,36520,57,Commercial,1.20,ai roleplay\n", { site: "alphane" }).rows
  },
  {
    id: "gap_1",
    kind: "keyword_gap",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("keyword_gap", "Keyword,Volume,KD,Intent,My Position,My URL,Competitor,Competitor Position,Competitor URL\nslow burn ai roleplay,1900,41,Informational,,,competitor.example,7,https://competitor.example/slow-burn-roleplay\nai roleplay chat,36520,57,Commercial,8,https://alphane.ai/en/ai-roleplay-app,competitor.example,3,https://competitor.example/ai-roleplay-chat\n", { site: "alphane" }).rows
  },
  {
    id: "position_1",
    kind: "position_tracking",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("position_tracking", "Keyword,Position,Previous,Difference,URL\nai roleplay chat,8,12,4,https://alphane.ai/en/ai-roleplay-app\nstory driven ai roleplay,,22,,https://alphane.ai/en/story-driven-ai-roleplay\n", { site: "alphane" }).rows
  },
  {
    id: "backlink_audit_1",
    kind: "backlink_audit",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("backlink_audit", "Source URL,Target URL,Anchor,Toxic Score,Category,Action\nhttps://spam.example/bad-link,https://alphane.ai/en,cheap ai chat,88,link network,disavow\n", { site: "alphane", host: "alphane.ai" }).rows
  },
  {
    id: "backlink_analytics_1",
    kind: "backlink_analytics",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("backlink_analytics", "Source URL,Target URL,Anchor,Authority,First Seen,Last Seen,Action\nhttps://review.example/best-ai-chatbots,https://competitor.example/ai-roleplay,competitor anchor,55,2026-05-12,2026-06-11,new\n", { site: "alphane", host: "alphane.ai", competitorHosts: ["competitor.example"] }).rows
  },
  {
    id: "ai_visibility_1",
    kind: "ai_visibility",
    site: "alphane",
    host: "alphane.ai",
    rows: parseSemrushCsv("ai_visibility", "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Competitors Mentioned,Citation URLs\nWhat are the best AI roleplay apps?,chatgpt,gpt-5,2026-07,en,US,2026-07-30,matrix-ai-1,Character.AI,true,false,Character.AI,\n", { site: "alphane", host: "alphane.ai", brand: "Alphane" }).rows
  }
];

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const matrix = buildKeywordMatrix(imports, { site: "alphane", host: "alphane.ai" });
const tasks = buildTasksFromKeywordMatrix(matrix, { site: "alphane", host: "alphane.ai" });
const importTasks = buildTasksFromImports(imports, { site: "alphane", host: "alphane.ai" });
const briefs = buildContentBriefsFromKeywordMatrix(matrix, { site: "alphane", host: "alphane.ai" });
const authorizedMatrix = buildKeywordMatrix(imports, {
  site: "alphane",
  host: "alphane.life",
  allowNewPages: true,
  locale: "en",
  generatedAt: "2026-07-30T00:00:00Z",
  newPageAuthorizations: [{
    authorizationId: "new_page_auth_slow_burn",
    keyword: "slow burn ai roleplay",
    status: "active",
    scope: { keyword: "slow burn ai roleplay", host: "alphane.life", locale: "en" },
    intentEvidenceSource: "reviewed_serp_and_gsc",
    evidenceRefs: {
      intent: ["serp:intent:slow-burn"],
      serpShape: ["serp:shape:slow-burn"],
      pageOwnership: ["inventory:no-fit:slow-burn"],
      duplicateCoverage: ["corpus:duplicate-review:slow-burn"],
      businessValue: ["approval:business-value:slow-burn"]
    },
    approval: {
      approvalId: "approval_propose_slow_burn",
      actor: "human:owner",
      permission: "propose_new_page",
      approvedAt: "2026-07-29T00:00:00Z",
      expiresAt: "2026-08-30T00:00:00Z",
      scope: { keyword: "slow burn ai roleplay", host: "alphane.life", locale: "en" }
    }
  }]
});
const authorizedBriefs = buildContentBriefsFromKeywordMatrix(authorizedMatrix, { site: "alphane", host: "alphane.life" });
const booleanOnlyMatrix = buildKeywordMatrix(imports, {
  site: "alphane",
  host: "alphane.life",
  allowNewPages: true,
  locale: "en",
  intentEvidenceComplete: true,
  serpShapeEvidenceComplete: true,
  pageOwnershipReviewed: true,
  duplicateCoverageReviewed: true,
  businessValueApproved: true
});
const expiredAuthorizationMatrix = buildKeywordMatrix(imports, {
  site: "alphane",
  host: "alphane.life",
  allowNewPages: true,
  locale: "en",
  generatedAt: "2026-07-30T00:00:00Z",
  newPageAuthorizations: [{
    authorizationId: "expired",
    keyword: "slow burn ai roleplay",
    status: "active",
    scope: { keyword: "slow burn ai roleplay", host: "alphane.life", locale: "en" },
    intentEvidenceSource: "reviewed_serp",
    evidenceRefs: { intent: ["e:intent"], serpShape: ["e:serp"], pageOwnership: ["e:owner"], duplicateCoverage: ["e:duplicate"], businessValue: ["e:business"] },
    approval: { approvalId: "expired_approval", actor: "human:owner", permission: "propose_new_page", approvedAt: "2026-07-01T00:00:00Z", expiresAt: "2026-07-29T00:00:00Z", scope: { keyword: "slow burn ai roleplay", host: "alphane.life", locale: "en" } }
  }]
});
const structure = buildKeywordStructureMap(imports, { site: "alphane", host: "alphane.ai", generatedAt: "2026-06-18T00:00:00Z" });

const slowBurn = matrix.find((row) => row.keyword === "slow burn ai roleplay");
const aiRoleplay = matrix.find((row) => row.keyword === "ai roleplay chat");
const storyDriven = matrix.find((row) => row.keyword === "story driven ai roleplay");

check("matrix merges keywords", matrix.length === 3);
check("missing competitor page triggers ownership review by default", slowBurn.action === "page_ownership_review" && slowBurn.allowNewPages === false && slowBurn.newPageGate.status === "needs_data");
check("weak vendor row creates existing-page review", aiRoleplay.action === "review_existing_page");
check("lost rank creates observation review", storyDriven.action === "review_ranking_change");
check("complete new-page gate creates proposal only", authorizedMatrix.find((row) => row.keyword === "slow burn ai roleplay").action === "new_page_proposal" && authorizedMatrix.find((row) => row.keyword === "slow burn ai roleplay").newPageGate.status === "pass");
check("global booleans cannot replace per-keyword authorization", booleanOnlyMatrix.find((row) => row.keyword === "slow burn ai roleplay").action === "page_ownership_review" && booleanOnlyMatrix.find((row) => row.keyword === "slow burn ai roleplay").newPageGate.status === "needs_data");
check("expired authorization cannot create a proposal", expiredAuthorizationMatrix.find((row) => row.keyword === "slow burn ai roleplay").action === "page_ownership_review" && expiredAuthorizationMatrix.find((row) => row.keyword === "slow burn ai roleplay").newPageGate.missing.includes("approvalUnexpired"));
check("matrix keeps competitor url", slowBurn.competitorLandingPage.includes("competitor.example"));
check("matrix keeps my landing page", aiRoleplay.myLandingPage.includes("/en/ai-roleplay-app"));
check("matrix priority exists", slowBurn.priorityScore > 0 && slowBurn.priority);
check("tasks generated from matrix", tasks.length === 3);
check("keyword tasks are proposal-only P2-or-lower reviews", tasks.every((task) => !["P0", "P1"].includes(task.priority) && task.automationPermission === "propose" && task.reviewStatus === "manual_review" && task.applyApprovalRequired && task.publishApprovalRequired));
check("default keyword tasks forbid new pages", tasks.every((task) => task.allowNewPages === false) && tasks.some((task) => task.category === "page_ownership" && task.proof.status === "missing"));
check("import tasks generated", importTasks.length >= 2);
check("backlink risk task generated", importTasks.some((task) => task.category === "backlink_risk" && task.proof.status === "missing"));
check("backlink opportunity task generated", importTasks.some((task) => task.category === "backlink_opportunity"));
check("backlink tasks respect permission boundary", importTasks.filter((task) => task.category.startsWith("backlink_")).every((task) => task.priority !== "P1" && task.automationPermission === "propose" && task.reviewStatus === "manual_review"));
check("AI visibility task is a P2 propose-only UX guarded hypothesis", importTasks.some((task) => task.category === "ai_visibility" && task.priority === "P2" && task.evidenceClass === "experiment_hypothesis" && task.automationPermission === "propose" && task.uxGuardRequired && task.allowNewPages === false));
check("briefs generated", briefs.length >= 2);
check("brief does not generate title heading outline or FAQ", briefs.every((brief) => !brief.title && !brief.h1 && brief.outline.length === 0 && brief.faq.length === 0 && brief.faqStatus.includes("needs_visible")));
check("brief does not add schema by default", briefs.every((brief) => brief.schema.length === 0 && brief.schemaStatus.includes("needs_page_role")));
check("brief exposes applicability gates", briefs.every((brief) => brief.applicabilityCandidates.length === 6 && brief.uxGuardRequired && brief.automationPermission === "propose"));
check("authorized new-page brief is still empty guarded proposal", authorizedBriefs.some((brief) => brief.allowNewPages === true && !brief.title && brief.schema.length === 0 && brief.uxGuardRequired));
check("brief identity is scoped and carries lifecycle gate evidence", authorizedBriefs.every((brief) => brief.id.includes("alphane-life") && brief.snapshotId && brief.policyRevision && brief.lifecycleStatus === "current" && brief.newPageGate && Array.isArray(brief.newPageGate.evidenceRefs)));
check("brief never fabricates internal-link placements", briefs.every((brief) => brief.internalLinks.length === 0 && brief.internalLinkStatus.includes("source_sentence")));
check("keyword structure map builds", structure.keywordCount === 3 && structure.patternCount > 0 && structure.clusterCount > 0);
check("keyword structure map has long-tail pattern", structure.patterns.some((row) => row.pattern === "slow burn" || row.pattern === "roleplay"));
check("keyword structure detects missing landing page pattern", structure.missingLandingPagePatterns.some((row) => row.pattern === "slow burn" && row.competitorLandingPages > 0));
check("keyword structure creates tasks", structure.tasks.length >= 1 && structure.tasks.every((task) => task.source === "keyword_structure_map" && task.proof.status === "missing"));
check("keyword structure tasks default to ownership review", structure.tasks.every((task) => task.priority === "P2" && task.allowNewPages === false && task.automationPermission === "propose" && task.category === "page_ownership"));
check("keyword structure clusters never become P1 from vendor metrics", structure.clusters.every((cluster) => !["P0", "P1"].includes(cluster.priority) && cluster.allowNewPages === false));
check("keyword structure recommendations never create pages", structure.patterns.every((pattern) => !/create|publish|landing_page/.test(pattern.recommendation) && pattern.automationPermission === "propose" && pattern.allowNewPages === false));
check("keyword structure integrity says imported only", structure.integrity.join(" ").includes("imported keyword rows only") && structure.integrity.join(" ").includes("does not invent volume"));
check("keyword structure clusters have examples", structure.clusters.some((cluster) => Array.isArray(cluster.examples) && cluster.examples.length));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

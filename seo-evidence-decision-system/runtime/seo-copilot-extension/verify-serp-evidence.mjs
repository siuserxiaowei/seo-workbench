import { enrichBriefsWithSerpEvidence, parseSerpEvidenceCsv, summarizeSerpRows } from "./serp-evidence.mjs";
import { importSerpEvidenceSnapshot } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const csv = `query,country,device,timestamp,top10Results,serpFeatures,paaQuestions,redditForumPresence,videoPresence,aiOverviewPresence,competitorUrls,titlePatterns,metaPatterns
slow burn ai roleplay,US,desktop,2026-06-18,"https://competitor.example/slow-burn|Slow Burn AI Roleplay;https://alphane.ai/en/slow-burn-ai-roleplay|Alphane","People also ask;Featured snippet","What is slow burn roleplay?;How do you make AI roleplay slower?",true,true,true,"https://competitor.example/slow-burn","Best X;X Guide","Compare tools;Start free"
story driven ai roleplay,US,mobile,2026-06-18,"https://another.example/story|Story AI Roleplay","Video results","How do I make roleplay story based?",false,true,false,"https://another.example/story","Guide;Examples","Story arcs"`;

const snapshot = parseSerpEvidenceCsv(csv, { site: "alphane.ai", host: "alphane.ai", importedAt: "2026-06-18T00:00:00.000Z" });
const first = snapshot.rows[0];
const summary = summarizeSerpRows(snapshot.rows, snapshot.tasks);

check("snapshot ok", snapshot.ok === true);
check("parses rows", snapshot.rowCount === 2 && snapshot.rows.length === 2);
check("parses PAA questions", first.paaQuestions.length === 2 && first.paaQuestions[0].includes("slow burn"));
check("parses SERP features", first.serpFeatures.includes("People also ask") && first.serpFeatures.includes("Featured snippet"));
check("parses AI overview/forum/video", first.aiOverviewPresence === true && first.redditForumPresence === true && first.videoPresence === true);
check("parses competitor URLs from explicit and top results", first.competitorUrls.includes("https://competitor.example/slow-burn") && first.competitorUrls.includes("https://competitor.example/slow-burn|Slow Burn AI Roleplay") === false);
check("owned urls detected", first.ownedUrls.includes("https://alphane.ai/en/slow-burn-ai-roleplay"));
check("summary counts features", summary.aiOverview === 1 && summary.paa === 2 && summary.video === 2 && summary.competitorUrls >= 2);
check("creates SERP applicability tasks", snapshot.tasks.some((task) => task.category === "serp_applicability_review" && task.keyword === "slow burn ai roleplay"));
check("creates format review tasks", snapshot.tasks.some((task) => task.category === "serp_format_review" && task.keyword === "slow burn ai roleplay"));
check("creates competitor review tasks", snapshot.tasks.some((task) => task.category === "competitor_structure_review" && task.keyword === "slow burn ai roleplay"));
check("tasks require proof", snapshot.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("tasks are P2 propose-only UX guarded reviews", snapshot.tasks.every((task) => task.priority === "P2" && task.priorityCeiling === "P2" && task.automationPermission === "propose" && task.allowNewPages === false && task.uxGuardRequired && task.applyApprovalRequired && task.publishApprovalRequired && task.causalClaimAllowed === false));
check("tasks do not prescribe title FAQ schema or page creation", snapshot.tasks.every((task) => !/rewrite (the )?(title|snippet)|add faq|add schema|create (a |the )?(new |landing )?page|expand content/i.test(`${task.title} ${task.how}`)));
check("integrity says no scraping", snapshot.integrity.join(" ").includes("does not scrape Google"));
check("integrity rejects SERP feature overclaim", snapshot.integrity.join(" ").includes("do not prove demand") && snapshot.integrity.join(" ").includes("P2 propose-only"));

const briefs = enrichBriefsWithSerpEvidence([
  {
    host: "alphane.ai",
    keyword: "slow burn ai roleplay",
    title: "Slow Burn AI Roleplay",
    competitorEvidence: []
  },
  {
    host: "alphane.ai",
    keyword: "unmatched keyword",
    title: "Unmatched"
  }
], [snapshot]);

check("enriches matching brief with SERP evidence", Array.isArray(briefs[0].serpEvidence) && briefs[0].serpEvidence.length === 1);
check("enriches competitor evidence", briefs[0].competitorEvidence.some((item) => item.competitor === "competitor.example"));
check("does not enrich unmatched brief", !briefs[1].serpEvidence);

const db = { serpEvidenceSnapshots: [], tasks: [], contentBriefs: [{ host: "alphane.ai", keyword: "slow burn ai roleplay", title: "Slow Burn AI Roleplay" }] };
const imported = importSerpEvidenceSnapshot(db, { csv, site: "alphane.ai", host: "alphane.ai", sourceLabel: "verify serp csv" });
check("workbench import stores snapshot", imported.id && db.serpEvidenceSnapshots.length === 1);
check("workbench import stores tasks", db.tasks.length === imported.taskCount && db.tasks.every((task) => task.source === "serp_evidence"));
check("workbench import enriches stored briefs", db.contentBriefs[0].serpEvidence.length === 1);

let rejectedEmpty = false;
try {
  importSerpEvidenceSnapshot({ serpEvidenceSnapshots: [], tasks: [], contentBriefs: [] }, { csv: "query,country\n", site: "alphane.ai" });
} catch (error) {
  rejectedEmpty = error.message.includes("no query rows");
}
check("empty SERP CSV rejected", rejectedEmpty);

const placeholderSerp = parseSerpEvidenceCsv("query,country,device,timestamp,top10Results,serpFeatures,paaQuestions,redditForumPresence,videoPresence,aiOverviewPresence,competitorUrls,titlePatterns,metaPatterns\nsearch query,,,,,,,,,,,,", { host: "alphane.ai" });
check("placeholder SERP template ignored", placeholderSerp.rowCount === 0 && placeholderSerp.tasks.length === 0);
let rejectedPlaceholder = false;
try {
  importSerpEvidenceSnapshot({ serpEvidenceSnapshots: [], tasks: [], contentBriefs: [] }, { csv: "query,country,device,timestamp,top10Results,serpFeatures,paaQuestions,redditForumPresence,videoPresence,aiOverviewPresence,competitorUrls,titlePatterns,metaPatterns\nsearch query,,,,,,,,,,,,", site: "alphane.ai" });
} catch (error) {
  rejectedPlaceholder = error.message.includes("no query rows");
}
check("placeholder SERP import rejected", rejectedPlaceholder);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

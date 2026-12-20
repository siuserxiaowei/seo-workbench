import { buildOnPageIdeasSnapshot } from "./on-page-ideas.mjs";
import { buildAndStoreOnPageIdeas, normalizeSemrushImport } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const imported = normalizeSemrushImport({
  kind: "on_page_ideas",
  host: "example.com",
  site: "example.com",
  csv: [
    "Page,Idea Type,Idea,Priority,Difficulty",
    "https://example.com/slow-burn,Content Ideas,Add examples about pacing and memory,P1,Medium",
    "https://example.com/slow-burn,Semantic Ideas,Add related entities around tension and unresolved feelings,P2,Low",
    "https://example.com/story-driven,Technical Ideas,Add FAQPage schema,P1,Low"
  ].join("\n")
});

check("on page import ok", imported.ok === true && imported.rowCount === 3);

const snapshot = buildOnPageIdeasSnapshot([imported], { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.rowCount === 3);
check("groups pages", snapshot.pageCount === 2 && snapshot.pages[0].ideaCount >= 1);
check("keeps priority counts", snapshot.summary.priorityCounts.P1 === 2 && snapshot.summary.priorityCounts.P2 === 1);
check("creates tasks", snapshot.taskCount === 3 && snapshot.tasks.every((task) => task.source === "on_page_ideas" && task.proof.required));
check("vendor priorities are capped at P2 proposals", snapshot.tasks.every((task) => task.priority === "P2" && task.priorityScore === 50 && task.evidenceClass === "experiment_hypothesis" && task.automationPermission === "propose" && ["P1", "P2"].includes(task.sourcePriority)));
check("vendor ideas cannot create pages or enter outcome validation", snapshot.tasks.every((task) => task.allowNewPages === false && task.outcomeEligible === false && task.implementationTemplateEligible === false));
check("visible vendor ideas require UX and separate approvals", snapshot.tasks.filter((task) => ["visible_copy", "navigation_or_link_ui"].includes(task.changeType)).every((task) => task.requiresUxGuard === true && task.approvalPolicy.applyLocalRequired === true && task.approvalPolicy.publishExternalRequired === true && task.approvalPolicy.publishApprovalMustBeSeparate === true));
check("tasks review rather than directly apply vendor advice", snapshot.tasks.every((task) => task.verificationSteps[0].startsWith("Confirm") && !task.verificationSteps.some((step) => step === "Apply the recommendation on the target page.")));
check("integrity says imported csv only", snapshot.integrity.join(" ").includes("imported SEMrush On Page SEO Checker CSV rows only"));

const db = { semrushImports: [imported], onPageIdeasSnapshots: [], tasks: [] };
const stored = buildAndStoreOnPageIdeas(db, { host: "example.com", site: "example.com" });

check("workbench stores ideas snapshot", stored.id && db.onPageIdeasSnapshots.length === 1);
check("workbench stores idea tasks", db.tasks.length === 3 && db.tasks.every((task) => task.source === "on_page_ideas"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

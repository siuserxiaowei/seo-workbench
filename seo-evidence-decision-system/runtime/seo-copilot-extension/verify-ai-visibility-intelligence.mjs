import { buildAiVisibilityIntelligenceSnapshot } from "./ai-visibility-intelligence.mjs";
import { buildAndStoreAiVisibilityIntelligence, normalizeSemrushImport } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const imported = normalizeSemrushImport({
  kind: "ai_visibility",
  host: "example.com",
  site: "example.com",
  csv: [
    "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Brand Position,Competitors Mentioned,Citation URLs,Answer Accuracy,Notes",
    "What are the best AI roleplay apps?,chatgpt,gpt-5,2026-07,en,US,2026-06-17,sample-1,\"Character.AI and Janitor AI are commonly mentioned.\",true,false,,\"Character.AI;Janitor AI\",,partial,\"AI Overview observed manually\"",
    "What is Example AI?,chatgpt,gpt-5,2026-07,en,US,2026-06-17,sample-2,\"Example AI is an AI roleplay platform.\",true,true,1,,https://example.com/en,good,\"Brand entity understood\"",
    "Best Character AI alternatives,perplexity,sonar,2026-07,en,US,2026-06-18,sample-3,\"Character.AI, Janitor AI and Example AI are mentioned.\",true,true,3,\"Character.AI;Janitor AI\",https://competitor.example/guide,partial,\"Brand mentioned but no owned citation\"",
    "AI roleplay with memory,gemini,gemini-3,2026-07,en,US,2026-06-18,sample-4,\"Janitor AI is sometimes mentioned.\",true,false,,Janitor AI,,unknown,\"Brand missing\""
  ].join("\n")
});

check("ai visibility import ok", imported.ok === true && imported.rowCount === 4);

const snapshot = buildAiVisibilityIntelligenceSnapshot([imported], { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.rowCount === 4);
check("mention gaps counted", snapshot.summary.mentionGaps === 2 && snapshot.mentionGaps.length === 2);
check("citation gaps counted", snapshot.summary.citationGaps === 1 && snapshot.citationGaps[0].prompt.includes("Character AI"));
check("competitor patterns counted", snapshot.summary.competitors === 2 && snapshot.competitors.some((row) => row.competitor === "Janitor AI" && row.promptCount === 3));
check("owned citations counted", snapshot.summary.ownedCitations === 1);
check("AI intelligence exposes total/returned truncation metadata", snapshot.totals.prompts === 4 && snapshot.returned.prompts === 4 && snapshot.totals.citations === snapshot.returned.citations && snapshot.truncation.citations === false);
check("ai overview rows detected from notes", snapshot.summary.aiOverviewRows === 1);
check("tasks proof gated", snapshot.taskCount >= 4 && snapshot.tasks.every((task) => task.source === "ai_visibility_intelligence" && task.proof && task.proof.required));
check("AI gap tasks are P2 propose-only hypotheses with UX approvals", snapshot.tasks.filter((task) => task.category === "ai_mention_gap" || task.category === "ai_citation_gap").every((task) => task.priority === "P2" && task.evidenceClass === "experiment_hypothesis" && task.automationPermission === "propose" && task.uxGuardRequired && task.applyApprovalRequired && task.publishApprovalRequired && task.allowNewPages === false));
const competitorTasks = snapshot.tasks.filter((task) => task.category === "ai_competitor_prompt_gap");
check("competitor prompt tasks are bounded existing-page hypotheses", competitorTasks.every((task) => task.priority === "P2" && task.evidenceClass === "experiment_hypothesis" && task.automationPermission === "propose" && task.allowNewPages === false && task.outcomeEligible === false && task.uxGuardRequired && task.applyApprovalRequired && task.publishApprovalRequired && !/create a .*page|improved mention|improved citation/i.test(`${task.how} ${(task.verificationSteps || []).join(" ")}`)));
const incomplete = buildAiVisibilityIntelligenceSnapshot([{ id: "unknown", kind: "ai_visibility", host: "example.com", rows: [{ prompt: "unknown prompt", mentionedBrand: "unknown" }] }], { host: "example.com" });
check("incomplete AI observation becomes needs-data task only", incomplete.summary.mentionRate === null && incomplete.summary.needsData === 1 && incomplete.summary.mentionGaps === 0 && incomplete.tasks.every((task) => task.category === "ai_observation_needs_data"));
check("needs-data task separates evidence class and source type", incomplete.tasks.every((task) => task.evidenceClass === "local_heuristic" && task.evidenceSourceType === "imported_dataset" && task.evidenceStatus === "needs_data"));
check("AI tasks never invent an eighth evidence class", snapshot.tasks.concat(incomplete.tasks).every((task) => task.evidenceClass !== "direct_observation"));
check("integrity says no live AI or fake data", snapshot.integrity.join(" ").includes("does not query") && snapshot.integrity.join(" ").includes("No prompt"));

const db = { semrushImports: [imported], aiVisibilityIntelligenceSnapshots: [], tasks: [] };
const stored = buildAndStoreAiVisibilityIntelligence(db, { host: "example.com", site: "example.com" });

check("workbench stores ai visibility snapshot", stored.id && db.aiVisibilityIntelligenceSnapshots.length === 1);
check("workbench stores ai visibility tasks", db.tasks.length === stored.taskCount && db.tasks.every((task) => task.category.startsWith("ai_")));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

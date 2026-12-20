import { buildPositionTrackingSnapshot } from "./position-tracking.mjs";
import { buildAndStorePositionTracking, normalizeSemrushImport } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const imported = normalizeSemrushImport({
  kind: "position_tracking",
  host: "example.com",
  site: "example.com",
  csv: [
    "Keyword,Position,Previous,Difference,URL,SERP Features",
    "ai roleplay app,4,8,4,https://example.com/ai-roleplay,Sitelinks",
    "slow burn ai roleplay,18,9,-9,https://example.com/slow-burn,People also ask",
    "story driven ai roleplay,,12,,https://example.com/story-driven,",
    "ai character chat,7,,,https://example.com/chat,"
  ].join("\n")
});

check("position import ok", imported.ok === true && imported.rowCount === 4);

const snapshot = buildPositionTrackingSnapshot([imported], { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.rowCount === 4);
check("classifies winners", snapshot.summary.winners === 1 && snapshot.winners[0].keyword === "ai roleplay app");
check("classifies losers", snapshot.summary.losers === 1 && snapshot.losers[0].keyword === "slow burn ai roleplay");
check("classifies lost", snapshot.summary.lost === 1 && snapshot.lost[0].keyword === "story driven ai roleplay");
check("creates rank tasks", snapshot.taskCount === 2 && snapshot.tasks.every((task) => task.source === "position_tracking" && task.proof.required));
check("ranking changes stay P2 investigations", snapshot.tasks.every((task) => task.priority === "P2" && task.priorityCeiling === "P2" && task.category === "ranking_context_investigation" && task.evidenceClass === "local_heuristic" && task.automationPermission === "propose" && task.allowNewPages === false && task.outcomeEligible === false && task.requiresUxGuard === true));
check("ranking tasks do not prescribe visible refreshes", snapshot.tasks.every((task) => !/recover|refresh title|refresh h1|refresh content|refresh internal/i.test(`${task.title} ${task.how}`)));
check("integrity says no fake rankings", snapshot.integrity.join(" ").includes("does not fabricate rankings"));

const db = { semrushImports: [imported], positionTrackingSnapshots: [], tasks: [] };
const stored = buildAndStorePositionTracking(db, { host: "example.com", site: "example.com" });

check("workbench stores position snapshot", stored.id && db.positionTrackingSnapshots.length === 1);
check("workbench stores bounded position investigations", db.tasks.length === 2 && db.tasks.every((task) =>
  task.category === "ranking_context_investigation"
  && task.priority === "P2"
  && task.automationPermission === "propose"
  && task.outcomeEligible === false
  && task.implementationTemplateEligible === false
));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

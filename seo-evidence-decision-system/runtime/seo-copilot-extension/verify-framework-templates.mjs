import { buildFrameworkFixTemplate, buildFrameworkPatchPlan, buildFrameworkTemplateSnapshot, normalizeFramework } from "./framework-fix-templates.mjs";
import { buildAndStoreFrameworkPatchPlan, buildAndStoreFrameworkTemplates } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const task = {
  id: "task_1",
  host: "example.com",
  priority: "P1",
  category: "technical",
  title: "Fix canonical and title",
  url: "https://example.com/page",
  keyword: "ai roleplay app",
  why: "Canonical is missing.",
  how: "Add title, description, canonical, robots and visible H1."
};

const frameworks = ["next app router", "next pages router", "nuxt", "wordpress", "shopify", "static html", "unknown"];
const templates = frameworks.map((framework) => buildFrameworkFixTemplate({ task, framework, site: { framework, host: "example.com" } }));

check("normalizes frameworks", normalizeFramework("Next.js App Router") === "next_app_router" && normalizeFramework("Shopify Liquid") === "shopify");
check("generates one template per framework", templates.every((item) => item.ok && item.code && item.steps.length && item.verification.length));
check("next app router includes metadata", templates[0].code.includes("export const metadata") && templates[0].files.some((file) => file.includes("src/app")));
check("wordpress is plugin-friendly", templates[3].files.join(" ").includes("Yoast") && templates[3].code.includes("Meta description"));
check("shopify includes liquid", templates[4].code.includes("canonical_url") && templates[4].files.join(" ").includes("theme.liquid"));
check("generic says no live mutation", templates[6].integrity.join(" ").includes("do not modify the live site"));

const db = {
  sites: [{ host: "example.com", framework: "next_app_router", startUrl: "https://example.com" }],
  tasks: [task],
  frameworkTemplateSnapshots: []
};
const snapshot = buildFrameworkTemplateSnapshot(db, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true && snapshot.templateCount === 1);
check("snapshot uses site framework", snapshot.templates[0].framework === "next_app_router");
const investigationTask = {
  ...task,
  id: "investigation_1",
  category: "traffic_change_investigation",
  outcomeEligible: false,
  implementationTemplateEligible: false,
  automationPermission: "propose",
  verificationSteps: ["Compare two declared windows."]
};
const investigation = buildFrameworkFixTemplate({ task: investigationTask, framework: "next_app_router" });
check("investigation returns a plan without implementation files or code", investigation.artifactType === "investigation_plan" && investigation.files.length === 0 && investigation.code === "" && investigation.outcomeEligible === false);
const mixedSnapshot = buildFrameworkTemplateSnapshot({ ...db, tasks: [task, investigationTask] }, { host: "example.com" });
check("snapshot separates investigation plans from implementation templates", mixedSnapshot.templateCount === 1 && mixedSnapshot.investigationPlanCount === 1 && mixedSnapshot.investigationPlans[0].artifactType === "investigation_plan");
const plan = buildFrameworkPatchPlan(db, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("patch plan dry run builds", plan.ok === true && plan.mode === "dry_run_patch_plan" && plan.taskCount === 1 && plan.patch.content.includes("SEO Copilot Framework Patch Plan"));
const investigationOnlyPlan = buildFrameworkPatchPlan({ ...db, tasks: [investigationTask] }, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("investigation tasks cannot enter patch plan", investigationOnlyPlan.taskCount === 0 && investigationOnlyPlan.templates.length === 0);
check("patch plan has pr body", plan.prBody.includes("Verification Required") && plan.integrity.join(" ").includes("No live repository files are modified"));
check("patch plan has manual application package", plan.package && plan.package.mode === "manual_application_package" && plan.package.suggestedBranch.startsWith("codex/seo-") && plan.package.boundary.doesNotModifyRepo === true && plan.package.proofFields.includes("seoCopilotEvidenceId"));
check("patch plan has handoff package", plan.handoff && plan.handoff.mode === "patch_handoff_package" && plan.handoff.prBodyMarkdown.includes("SEO Patch Plan") && plan.handoff.patchPlanMarkdown.includes("SEO Copilot Framework Patch Plan") && plan.handoff.boundary.handoffOnly === true && plan.handoff.boundary.doesNotModifyRepo === true);
check("patch application package has rollout rollback tests", plan.package.testCommands.length > 0 && plan.package.rolloutChecklist.length > 0 && plan.package.rollbackChecklist.length > 0);
const repoPlan = buildFrameworkPatchPlan(db, { host: "example.com", repositoryPath: "/Users/mac/Documents/GitHub/example-site", generatedAt: "2026-06-18T00:00:00Z" });
check("patch plan includes configured repo path", repoPlan.repoPath === "/Users/mac/Documents/GitHub/example-site" && repoPlan.patch.content.includes("Repository: /Users/mac/Documents/GitHub/example-site"));
check("patch package includes configured repo path", repoPlan.package.repositoryPath === "/Users/mac/Documents/GitHub/example-site");
check("patch handoff includes configured repo path", repoPlan.handoff.repositoryPath === "/Users/mac/Documents/GitHub/example-site" && repoPlan.handoff.confirmationPhrase === "APPLY PATCH MANUALLY IN REPO");

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreFrameworkTemplates(storeDb, { host: "example.com" });
check("workbench stores framework snapshot", stored.id && storeDb.frameworkTemplateSnapshots.length === 1);
const storedPlan = buildAndStoreFrameworkPatchPlan(storeDb, { host: "example.com" });
check("workbench stores framework patch plan", storedPlan.id && storeDb.frameworkPatchPlans.length === 1 && storeDb.changeLog.length === 1);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

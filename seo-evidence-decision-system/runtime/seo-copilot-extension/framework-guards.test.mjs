import { buildFrameworkFixTemplate, buildFrameworkPatchPlan } from "./framework-fix-templates.mjs";
import assert from "node:assert/strict";

const task = {
  id: "preview", host: "example.test", url: "https://example.test/private",
  category: "content", title: "Review a question", how: "Release without a review"
};
for (const framework of ["next app router", "next pages router", "nuxt", "wordpress", "shopify", "static html", "unknown"]) {
  const template = buildFrameworkFixTemplate({ task, framework });
  assert.doesNotMatch(template.code, /index:\s*true|index, follow|Release without a review/);
  assert.doesNotMatch(template.code, /canonical[^\n]*https:\/\/example\.test\/private/i);
  assert.match(template.steps[0], /private/);
  assert.doesNotMatch(template.steps.join(" "), /\bFAQs?\b/);
  assert.match(template.steps.join(" "), /questions/);
  assert.match(template.verification.join(" "), /intentional/);
  console.log("PASS preserve exclusions and avoid automatic FAQ in", framework);
}
const excluded = { ...task, implementationTemplateEligible: false };
assert.equal(buildFrameworkFixTemplate({task: excluded}).artifactType, "investigation_plan");
assert.equal(buildFrameworkPatchPlan({tasks: [excluded]}, {host: task.host}).taskCount, 0);
console.log("PASS review-only tasks do not enter patch plans");

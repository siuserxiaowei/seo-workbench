import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildWorkbenchReport } from "./report-builder.mjs";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const popupHtml = readFileSync(resolve(root, "popup.html"), "utf8");
const popupJs = readFileSync(resolve(root, "popup.js"), "utf8");
const popupCss = readFileSync(resolve(root, "popup.css"), "utf8");
const reportBuilder = readFileSync(resolve(root, "report-builder.mjs"), "utf8");
const prd = readFileSync(resolve(root, "PRD-seo-decision-workflow.md"), "utf8");
const checks = [];

function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

const primaryTabs = Array.from(popupHtml.matchAll(/<button class="tab(?: active)?" data-tab="([^"]+)"/g)).map((match) => match[1]);
const secondaryTabs = Array.from(popupHtml.matchAll(/<button class="tab secondary-tab" data-tab="([^"]+)"/g)).map((match) => match[1]);
const utilityHidden = /<nav class="tabs utility-tabs secondary-tabs"/.test(popupHtml);
const advancedStart = popupHtml.indexOf('<details class="advanced-workbench-controls">');
const actionCenterIndex = popupHtml.indexOf('id="workbenchActionCenter"');
const controlBoardIndex = popupHtml.indexOf('class="workbench-control-board"');
const advancedEnd = popupHtml.indexOf("</details>", advancedStart);
const requiredPrimary = ["overview", "traffic", "issues", "workbench"];
const noisyTabs = ["serp", "density", "headings", "images", "links", "social", "hreflangs", "structured", "geo"];

check("PRD requires beginner journey verifier", prd.includes("Future beginner journey verifier") && prd.includes("Beginner First Visit") && prd.includes("Action Center"));
check("beginner primary tabs are small", requiredPrimary.every((tab) => primaryTabs.includes(tab)) && primaryTabs.length === requiredPrimary.length);
check("expert tabs are marked secondary", noisyTabs.every((tab) => secondaryTabs.includes(tab)) && utilityHidden);
check("beginner CSS hides secondary navigation only in beginner mode", popupCss.includes('body[data-mode="beginner"] .secondary-tab') && popupCss.includes('body[data-mode="beginner"] .secondary-tabs'));
check("mode switching exposes state to CSS", popupJs.includes("function applyDisplayMode") && popupJs.includes("document.body.dataset.mode") && popupJs.includes('["beginner", "expert", "developer", "manager"]'));
check("action center precedes advanced control board", actionCenterIndex > -1 && controlBoardIndex > -1 && actionCenterIndex < controlBoardIndex);
check("advanced workbench controls wrap the button board", advancedStart > -1 && controlBoardIndex > advancedStart && advancedEnd > controlBoardIndex && popupHtml.includes("展开高级 Workbench 控制"));
check("advanced controls preserve core command ids", ["buildMatrixBtn", "importSemrushBtn", "refreshVerificationBtn", "copyWorkbenchReportBtn", "copyDbBackupBtn"].every((id) => popupHtml.includes(`id="${id}"`)));
check("action status labels are beginner-readable Chinese", ["可以做", "缺数据", "被卡住", "已完成"].every((label) => popupJs.includes(`return "${label}"`)));
check("report builder exposes tree decision layer", reportBuilder.includes("seoWorkflowTreeDecisions") && reportBuilder.includes("### Decisions") && reportBuilder.includes("### Next Round Actions") && reportBuilder.includes("### Expert Counts"));

const report = buildWorkbenchReport({
  siteAudits: [{
    id: "audit_beginner_journey",
    host: "example.com",
    url: "https://example.com/",
    summary: { priorityCounts: { P0: 2, P1: 1 } }
  }],
  tasks: [{
    id: "task_missing_proof",
    host: "example.com",
    title: "Fix noindex",
    status: "verified",
    proof: { status: "missing" }
  }]
}, { host: "example.com", generatedAt: "2026-06-26T00:00:00.000Z" });

check("report tree leads with user decisions", report.markdown.includes("## SEO Workflow Tree") && report.markdown.includes("### Decisions") && report.markdown.indexOf("### Decisions") < report.markdown.indexOf("### Expert Counts"));
check("report tree surfaces visibility growth proof states", report.markdown.includes("可见性 (Visibility Tree)") && report.markdown.includes("增长 (Growth Tree)") && report.markdown.includes("验证 (Proof Tree)"));
check("report tree provides next round actions before expert counts", report.markdown.includes("### Next Round Actions") && report.markdown.indexOf("### Next Round Actions") < report.markdown.indexOf("### Expert Counts"));
check("report tree keeps integrity boundary", report.markdown.includes("does not fabricate raw facts") && report.markdown.includes("mark outcomes accepted"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

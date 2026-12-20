import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const html = readFileSync(resolve(root, "popup.html"), "utf8");
const js = readFileSync(resolve(root, "popup.js"), "utf8");
const css = readFileSync(resolve(root, "popup.css"), "utf8");
const readme = readFileSync(resolve(root, "README.md"), "utf8");
const prd = readFileSync(resolve(root, "PRD.md"), "utf8");

const checks = [];
function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

function attrs(tag) {
  const out = {};
  for (const match of tag.matchAll(/\s([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g)) {
    out[match[1]] = match[2] == null ? true : match[2];
  }
  return out;
}

function tags(name) {
  const re = new RegExp(`<${name}\\b[^>]*>`, "gi");
  return Array.from(html.matchAll(re)).map((match) => ({ raw: match[0], attrs: attrs(match[0]) }));
}

function panelIds() {
  return Array.from(html.matchAll(/<section\b[^>]*\bid="([^"]+)"[^>]*\bclass="[^"]*\bpanel\b[^"]*"[^>]*>/gi)).map((match) => match[1]);
}

function staticButtonName(buttonTag) {
  const aria = buttonTag.attrs["aria-label"] || "";
  const title = buttonTag.attrs.title || "";
  const bodyMatch = html.slice(html.indexOf(buttonTag.raw) + buttonTag.raw.length).match(/^([\s\S]*?)<\/button>/i);
  const body = bodyMatch ? bodyMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  return `${aria} ${title} ${body}`.trim();
}

const allIds = Array.from(html.matchAll(/\bid="([^"]+)"/g)).map((match) => match[1]);
const duplicateIds = allIds.filter((id, index) => allIds.indexOf(id) !== index);
const tabs = tags("button").filter((button) => button.attrs["data-tab"]);
const tabsByTarget = tabs.map((button) => button.attrs["data-tab"]);
const panels = panelIds();
const staticButtons = tags("button").filter((button) => button.attrs.id);
const unnamedButtons = staticButtons.filter((button) => !staticButtonName(button));
const unreferencedButtons = staticButtons.filter((button) => {
  const id = button.attrs.id;
  return !js.includes(`getElementById("${id}")`) && !js.includes(`getElementById('${id}')`) && !js.includes(`#${id}`);
});
const hiddenInputs = tags("input").filter((input) => input.attrs.type === "file");
const unreferencedInputs = hiddenInputs.filter((input) => {
  const id = input.attrs.id;
  return !js.includes(`getElementById("${id}")`) && !js.includes(`getElementById('${id}')`) && !js.includes(`#${id}`);
});
const selects = tags("select").filter((select) => select.attrs.id);
const unlabeledSelects = selects.filter((select) => !select.attrs["aria-label"]);
const textInputs = tags("input").filter((input) => input.attrs.id && input.attrs.type !== "file" && input.attrs.type !== "hidden");
const unlabeledTextInputs = textInputs.filter((input) => !input.attrs["aria-label"] && !html.includes(`for="${input.attrs.id}"`));

check("no duplicate static ids", duplicateIds.length === 0);
check("each tab targets a panel", tabsByTarget.every((id) => panels.includes(id)));
check("each panel has a tab", panels.every((id) => tabsByTarget.includes(id)));
check("tablist and tabpanel setup exists", html.includes('role="tablist"') && js.includes('setAttribute("role", "tab")') && js.includes('setAttribute("role", "tabpanel")'));
check("keyboard navigation setup exists", js.includes("handleTabKeyboard") && js.includes("ArrowDown") && js.includes("ArrowRight") && js.includes("Home") && js.includes("End"));
check("skip link focus path exists", html.includes("skip-link") && css.includes(".skip-link:focus") && css.includes(":focus-visible"));
check("live status region exists", html.includes('role="status"') && html.includes('aria-live="polite"') && js.includes("setScreenReaderAnnouncement"));
check("screen reader summary region exists", html.includes("screenReaderSummary") && html.includes('aria-live="polite"') && js.includes("bindScreenReaderSummaryControls") && js.includes("copyScreenReaderSummary") && css.includes(".screen-reader-summary"));
check("all static buttons have accessible names", unnamedButtons.length === 0);
check("all static buttons are referenced by popup logic", unreferencedButtons.length === 0);
check("all file inputs are referenced by popup logic", unreferencedInputs.length === 0);
check("all static selects are labeled", unlabeledSelects.length === 0);
check("all static text inputs are labeled", unlabeledTextInputs.length === 0);
check("workbench groups are present", ["站点与系统", "导入真实数据", "关键词、排名与落地页", "技术、内容与框架修复", "竞品、权威与 AI 可见性", "任务、验证与影响评估", "报告、历史与备份"].every((text) => html.includes(text)));
check("command finder explains no execution", html.includes("搜索只定位现有功能，不会执行操作，也不会生成任何数据") && js.includes("focusWorkbenchCommandTarget"));
check("command finder and jump links expose controls inside details", js.includes("function openAncestorDetails") && (js.match(/openAncestorDetails\(target\)/g) || []).length >= 2);
check("JavaScript capability and receipt states have distinct accessible text", js.includes("Workbench Core") && js.includes("API 在线不等于 Chrome 渲染成功") && js.includes("JavaScript 逐页回执由服务端重新计算 truth") && js.includes("本地浏览器证据不证明 Google"));
check("Site Audit unknown counts have a spoken unknown state", js.includes('const displayObserved = (...values)') && js.includes('return value == null ? "未知"') && js.includes('const observedPriorityCount = (priority)'));
check("score and zero issue states avoid health or pass claims", !js.includes("Health Score") && !js.includes("这页基础 SEO 很健康") && !js.includes("这页基础 SEO 已经挺干净") && !js.includes("当前页基础问题干净") && !js.includes("可索引基础信号通过"));
check("dangerous actions require in-page confirmation", html.includes("restoreDbConfirmPhraseInput") && js.includes("renderExportConfirmPanel") && js.includes("site-delete-confirm") && !js.includes("window.confirm") && !js.includes("window.prompt"));
check("issue dry run is clearly non-live", html.includes("dryRunIssuesBtn") && js.includes("没有创建任何 issue") && js.includes("noExternalApiCalled"));
check("verified requires traceable proof in UI", js.includes("没有填写 proof，任务不会被标记为 verified") && js.includes("proof 还不够可追踪") && js.includes("renderTaskProofForm") && js.includes("isTraceableProofInput") && js.includes("data-task-proof-note"));
check("real data imports remain visible", ["semrushFileInput", "trafficFileInput", "geoFileInput", "serpFileInput", "conversionFileInput", "logFileInput", "pageSpeedFileInput"].every((id) => html.includes(`id="${id}"`)));
check("README documents UI closure verifier", readme.includes("verify-ui-closure.mjs"));
check("PRD documents UI closure verifier", prd.includes("verify-ui-closure.mjs"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  if (duplicateIds.length) console.error(`duplicate ids: ${Array.from(new Set(duplicateIds)).join(", ")}`);
  if (unnamedButtons.length) console.error(`unnamed buttons: ${unnamedButtons.map((button) => button.attrs.id).join(", ")}`);
  if (unreferencedButtons.length) console.error(`unreferenced buttons: ${unreferencedButtons.map((button) => button.attrs.id).join(", ")}`);
  if (unreferencedInputs.length) console.error(`unreferenced file inputs: ${unreferencedInputs.map((input) => input.attrs.id).join(", ")}`);
  if (unlabeledSelects.length) console.error(`unlabeled selects: ${unlabeledSelects.map((select) => select.attrs.id).join(", ")}`);
  if (unlabeledTextInputs.length) console.error(`unlabeled text inputs: ${unlabeledTextInputs.map((input) => input.attrs.id).join(", ")}`);
  process.exitCode = 1;
}

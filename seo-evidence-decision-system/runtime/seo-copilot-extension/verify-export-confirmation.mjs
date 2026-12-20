import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const popupJs = readFileSync(resolve(root, "popup.js"), "utf8");

function extractFunction(sourceText, name) {
  let start = sourceText.indexOf(`function ${name}`);
  if (start === -1) throw new Error(`Missing function ${name}`);
  if (sourceText.slice(Math.max(0, start - 6), start) === "async ") {
    start -= 6;
  }
  const parenStart = sourceText.indexOf("(", start);
  let parenDepth = 0;
  let bodySearchStart = -1;
  for (let i = parenStart; i < sourceText.length; i += 1) {
    const char = sourceText[i];
    if (char === "(") parenDepth += 1;
    if (char === ")") parenDepth -= 1;
    if (parenDepth === 0) {
      bodySearchStart = i + 1;
      break;
    }
  }
  const braceStart = sourceText.indexOf("{", bodySearchStart);
  let depth = 0;
  for (let i = braceStart; i < sourceText.length; i += 1) {
    const char = sourceText[i];
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (depth === 0) return sourceText.slice(start, i + 1);
  }
  throw new Error(`Could not extract function ${name}`);
}

const names = [
  "escapeHtml",
  "formatNumber",
  "safeHostname",
  "buildExportSensitivityNotice",
  "formatExportSensitivityNotice",
  "buildSensitiveExportText",
  "renderExportConfirmPanel",
  "focusExportConfirmation",
  "openSensitiveExportConfirmation",
  "clearSensitiveExportConfirmation",
  "confirmPendingSensitiveExport",
  "cancelPendingSensitiveExport",
  "copySensitiveExportText",
  "setActionStatus",
  "getActionError"
];

let clipboardText = "";
let panelHtml = "";
let statusText = "";
let statusClassName = "";
let scrollCount = 0;
let focusedExportControl = "";

Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
  clipboard: {
    async writeText(text) {
      clipboardText = text;
    }
  }
  }
});

globalThis.document = {
  getElementById(id) {
    if (id === "exportConfirmPanel") {
      return {
        get innerHTML() {
          return panelHtml;
        },
        set innerHTML(value) {
          panelHtml = value;
        },
        scrollIntoView() {
          scrollCount += 1;
        },
        querySelector(selector) {
          if (selector !== "[data-export-confirm]") return null;
          return {
            focus() {
              focusedExportControl = "confirm";
            }
          };
        }
      };
    }
    if (id === "actionStatus") {
      return {
        get textContent() {
          return statusText;
        },
        set textContent(value) {
          statusText = value;
        },
        get className() {
          return statusClassName;
        },
        set className(value) {
          statusClassName = value;
        }
      };
    }
    return null;
  }
};

const source = [
  "let pendingSensitiveExport = null;",
  "async function copyText(text) { await navigator.clipboard.writeText(text); }",
  ...names.map((name) => extractFunction(popupJs, name)),
  `return {
    get pendingSensitiveExport() { return pendingSensitiveExport; },
    buildExportSensitivityNotice,
    buildSensitiveExportText,
    renderExportConfirmPanel,
    focusExportConfirmation,
    copySensitiveExportText,
    confirmPendingSensitiveExport,
    cancelPendingSensitiveExport
  };`
].join("\n");

const fns = Function(source)();
const checks = [];

function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const notice = fns.buildExportSensitivityNotice("页面 JSON 审计数据", { raw: { url: "https://example.com/a", host: "example.com" } }, {});
check("notice carries host", notice.host === "example.com");
check("notice excludes secret classes", notice.intentionallyExcluded.includes("Google OAuth refresh token") && notice.intentionallyExcluded.includes("浏览器 cookie"));

const jsonText = fns.buildSensitiveExportText('{"ok":true}', notice, { jsonPayload: true });
check("json payload includes sensitivity notice", JSON.parse(jsonText).sensitivityNotice.kind === "页面 JSON 审计数据");
const markdownText = fns.buildSensitiveExportText("body", notice, { includeNotice: true });
check("markdown payload prepends notice", markdownText.startsWith("# Export Sensitivity Notice") && markdownText.includes("---\n\nbody"));
check("raw payload stays machine readable", fns.buildSensitiveExportText("a,b\n1,2", notice, {}) === "a,b\n1,2");

const pendingPromise = fns.copySensitiveExportText("任务 CSV", "task_id,title\nt1,Fix title", { raw: { url: "https://example.com/a", host: "example.com" } }, {});
await Promise.resolve();
check("copy waits for in-page confirmation", clipboardText === "" && fns.pendingSensitiveExport && fns.pendingSensitiveExport.notice.kind === "任务 CSV");
check("confirmation panel renders warning", panelHtml.includes("导出前确认") && panelHtml.includes("确认复制到剪贴板") && panelHtml.includes("明确不会主动包含"));
check("confirmation panel scrolls into view", scrollCount === 1);
check("confirmation focuses confirm button", focusedExportControl === "confirm");
fns.cancelPendingSensitiveExport();
let cancelRejected = false;
try {
  await pendingPromise;
} catch (error) {
  cancelRejected = /用户取消导出/.test(error.message || String(error));
}
check("cancel rejects pending export", cancelRejected);
check("cancel does not copy clipboard", clipboardText === "");
check("cancel clears panel", panelHtml === "");

const confirmPromise = fns.copySensitiveExportText("页面完整报告", "# Report", { raw: { url: "https://example.com/a", host: "example.com" } }, { includeNotice: true });
await Promise.resolve();
await fns.confirmPendingSensitiveExport();
await confirmPromise;
check("confirm copies only after button", clipboardText.includes("# Export Sensitivity Notice") && clipboardText.includes("# Report"));
check("confirm clears pending export", fns.pendingSensitiveExport === null && panelHtml === "");
check("confirm sets success status", /已复制页面完整报告/.test(statusText) && statusClassName.includes("good"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const popupPath = resolve(root, "popup.html");
const artifactDir = join(tmpdir(), `seo-copilot-browser-smoke-${process.pid}-${Date.now()}`);
const screenshotPath = resolve(artifactDir, "popup-browser-smoke.png");
const domPath = resolve(artifactDir, "popup-browser-smoke.dom.html");
const userDataDir = resolve(artifactDir, "chrome-profile");
process.once("exit", () => {
  try { rmSync(artifactDir, { recursive: true, force: true }); } catch (_error) {}
});

const checks = [];
function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

function runChrome() {
  mkdirSync(artifactDir, { recursive: true });
  rmSync(screenshotPath, { force: true });
  rmSync(domPath, { force: true });
  mkdirSync(userDataDir, { recursive: true });
  try {
    const result = spawnSync(chromePath, [
      "--headless=new",
      "--disable-gpu",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-domain-reliability",
      "--disable-sync",
      "--no-first-run",
      `--user-data-dir=${userDataDir}`,
      "--window-size=1280,900",
      "--virtual-time-budget=5000",
      `--screenshot=${screenshotPath}`,
      "--dump-dom",
      `file://${popupPath}`
    ], {
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      timeout: 30000,
      env: {
        ...process.env,
        NO_PROXY: "*"
      }
    });
    const dom = String(result.stdout || "");
    writeFileSync(domPath, dom);
    return {
      ok: result.status === 0,
      status: result.status,
      signal: result.signal,
      dom,
      error: String(result.stderr || result.error?.message || "")
    };
  } catch (error) {
    return {
      ok: false,
      status: null,
      signal: null,
      dom: String(error.stdout || ""),
      error: String(error.stderr || error.message || error)
    };
  }
}

try {
  const result = runChrome();
  const dom = result.dom || (existsSync(domPath) ? readFileSync(domPath, "utf8") : "");
  const screenshotSize = existsSync(screenshotPath) ? statSync(screenshotPath).size : 0;
  const renderEvidenceOk = screenshotSize > 50000 && dom.length > 50000;

  check("Chrome exists", existsSync(chromePath));
  check("popup html exists", existsSync(popupPath));
  check("Chrome produced render evidence", renderEvidenceOk);
  check("screenshot generated", screenshotSize > 50000);
  check("DOM dump generated", dom.length > 50000);
  check("renders copilot shell", dom.includes("copilot-shell"));
  check("renders SEO Copilot brand", dom.includes("SEO") && dom.includes("Copilot"));
  check("renders preview decision state", /id="decisionCount"[^>]*>\s*\d+\s*</.test(dom));
  check("renders preview mode status", dom.includes("预览模式"));
  check("renders screen reader action summary", dom.includes("screenReaderSummary") && dom.includes("读屏行动摘要") && dom.includes("复制读屏摘要") && dom.includes("跳到下一步"));
  check("renders runtime tab ARIA", dom.includes('role="tab"') && dom.includes('aria-selected="true"'));
  check("renders runtime tabpanel ARIA", dom.includes('role="tabpanel"'));
  check("renders Workbench command search", dom.includes("workbenchCommandSearch"));
  check("renders real data import group", dom.includes("导入真实数据"));
  check("renders keyword matrix action", dom.includes("构建关键词矩阵"));
  check("renders verifier suite selector", dom.includes("verifierSuiteSelect") && dom.includes("选择验证套件"));
  check("renders verifier privileged checkbox", dom.includes("verifierIncludeNetwork") && dom.includes("本机 Chrome"));
  check("renders verifier suite UI without a client fallback claim", !dom.includes("前端 fallback suite 列表") && !dom.includes("真正运行时后端仍会校验 allowlist"));
  check("renders selected verifier run button", dom.includes("data-run-selected-verifiers") && dom.includes("运行选中 Verifiers"));
  check("renders GSC service account panel", dom.includes("gsc-service-account-panel") && dom.includes("Service Account Backend Sync"));
  check("renders GSC clicks troubleshooter", dom.includes("GSC Clicks Troubleshooter") && dom.includes("GSC 真实点击排障阶梯") && dom.includes("不会把网络、key、权限或配置诊断当成 GSC traffic proof"));
  check("renders GSC troubleshooter action buttons", dom.includes("data-refresh-traffic-from-troubleshooter") && dom.includes('data-run-gsc-service-account="dry_run"') && dom.includes('data-run-gsc-service-account="sync"'));
  check("renders GSC network check action", dom.includes("data-run-gsc-network-check") && dom.includes("检查 Google API 网络"));
  check("renders GSC network diagnostic copy action", dom.includes("data-copy-gsc-network-diagnostic") && dom.includes("复制 Google API 网络诊断包"));
  check("renders GSC live proof run action", dom.includes("data-run-gsc-live-proof") && dom.includes("一键跑 GSC 证据流") && dom.includes("GSC 证据流：尚未运行"));
  check("renders GSC service account copy action", dom.includes("data-copy-gsc-service-account-readiness") && dom.includes("复制 Service Account 同步清单"));
  check("renders GSC service account key path form", dom.includes("data-gsc-service-account-key-path-form") && dom.includes('name="keyPath"') && dom.includes("保存 key 路径并解析") && dom.includes("不保存 JSON 内容"));
  check("renders GSC readiness setup task action", dom.includes("data-create-gsc-readiness-tasks") && dom.includes("生成 GSC 设置任务"));
  check("renders data readiness setup task action", dom.includes("data-create-data-readiness-tasks") && dom.includes("生成补数任务"));
  check("renders data readiness proof attach action", dom.includes("data-attach-data-readiness-proof") && dom.includes("附数据 proof 到任务"));
  check("renders PRD coverage setup task action", dom.includes("data-create-prd-coverage-tasks") && dom.includes("生成 PRD 覆盖任务"));
  check("renders PRD verifier proof attach action", dom.includes("data-attach-prd-verifier-proof") && dom.includes("附 verifier proof 到任务"));
  check("renders PRD external boundary proof attach action", dom.includes("data-attach-prd-external-boundary-proof") && dom.includes("附外部边界 proof"));
  check("renders verification center evidence UI", dom.includes("闭环验证中心") && dom.includes("Evidence Ledger") && dom.includes("证据账本") && dom.includes("Proof provided 才能 verified"));
  check("renders GSC service account sync command", dom.includes("sync-gsc-service-account.mjs") && dom.includes("--list-sites") && dom.includes("--timeout-ms 60000"));
  check("renders GSC service account no-overclaim text", dom.includes("不会在浏览器里保存私钥") && dom.includes("不会把 key 可解析说成 GSC 已同步"));
  check("does not show startup JS errors", !/(TypeError|ReferenceError|SyntaxError|Uncaught)/.test(dom));

  for (const [name, ok] of checks) {
    console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  }

  console.log(JSON.stringify({
    artifactType: "ephemeral_local_verifier_output",
    screenshotBytes: screenshotSize,
    chromeExitStatus: result.status,
    chromeExitSignal: result.signal,
    chromeExitClean: result.ok,
    cleanedAfterVerification: true,
    requires: "local Chrome headless permission; no network and no external SEO data claims"
  }, null, 2));

  if (!renderEvidenceOk && !result.ok) {
    console.error(result.error || "Chrome headless failed");
  }

  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
} finally {
  rmSync(artifactDir, { recursive: true, force: true });
}

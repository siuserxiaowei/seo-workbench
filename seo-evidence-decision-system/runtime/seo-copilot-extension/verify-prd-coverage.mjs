import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPrdCoverage } from "./prd-coverage.mjs";
import { currentVerifierFingerprint, normalizeExecutedVerifierResult } from "./verifier-integrity.mjs";
import { VERIFIER_MANIFEST } from "./verifier-manifest.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const readme = readFileSync(resolve(root, "README.md"), "utf8");
const prd = readFileSync(resolve(root, "PRD.md"), "utf8");
const verifierFiles = readdirSync(root).filter((file) => /^verify-.*\.mjs$/.test(file)).sort();
const documentationOnlyVerifierFiles = VERIFIER_MANIFEST.cliOnly;
const runtimeVerifierFiles = VERIFIER_MANIFEST.runtime;
const checks = [];
const generatedAt = new Date().toISOString();

function passingResult(file, assertions = 1) {
  return normalizeExecutedVerifierResult({ file, ok: true, exitCode: 0, passedAssertions: assertions, failedAssertions: 0, totalAssertions: assertions }, file, {
    fingerprint: currentVerifierFingerprint(file, { root })
  });
}

function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

const coverage = buildPrdCoverage({
  generatedAt,
  exists: (file) => existsSync(resolve(root, file))
});
const coverageWithRuns = buildPrdCoverage({
  generatedAt,
  exists: (file) => existsSync(resolve(root, file)),
  verifierRuns: [{
    id: "verifier_run_test",
    suite: "quick",
    finishedAt: generatedAt,
    results: [
      passingResult("verify-static.mjs", 10),
      passingResult("verify-logic.mjs", 5),
      { file: "verify-workbench.mjs", ok: false, requiresLocalPermission: true, failureKind: "local_permission_or_environment", failureNote: "localhost unavailable", passCount: 0, failCount: 1 }
    ]
  }]
});
const coverageWithAllRuns = buildPrdCoverage({
  generatedAt,
  exists: (file) => existsSync(resolve(root, file)),
  verifierRuns: [{
    id: "verifier_run_all_test",
    suite: "full_plus_privileged",
    finishedAt: generatedAt,
    results: verifierFiles.map((file) => passingResult(file, 1))
  }]
});

check("coverage without run evidence is not ok", coverage.ok === false && coverage.summary.implementationVerifierStatus === "needs_latest_verifier_evidence");
check("coverage with partial run evidence is not ok", coverageWithRuns.ok === false);
check("coverage with all verifier run evidence is ok", coverageWithAllRuns.ok === true && coverageWithAllRuns.summary.implementationVerifierStatus === "verified_by_latest_runs");
check("declared capabilities are broad without claiming closure", coverage.summary.declaredCapabilities >= 35 && coverage.summary.closed === null);
check("external limits are explicit", coverage.summary.externalLimits >= 6);
check("live claim audit unknown stays unknown", coverage.summary.liveClaims === null && coverage.summary.liveClaimAuditStatus === "not_evaluated");
check("verifier files exist", coverage.summary.missingVerifierFiles === 0);
check("has accessibility coverage", coverage.closed.some((item) => item.name === "Accessibility / screen reader" && item.verifiers.includes("verify-static.mjs")));
check("accessibility coverage records read-aloud summary", coverage.closed.some((item) => item.name === "Accessibility / screen reader" && item.scope.includes("top read-aloud action summary") && item.scope.includes("report/Excel screen-reader action summary") && item.verifiers.includes("verify-popup-runtime.mjs") && item.verifiers.includes("verify-browser-render.mjs") && item.verifiers.includes("verify-report-builder.mjs")));
check("has data readiness coverage", coverage.closed.some((item) => item.name === "Data readiness panel" && item.verifiers.includes("verify-logic.mjs") && item.verifiers.includes("verify-workbench-logic.mjs")));
check("has export sensitivity coverage", coverage.closed.some((item) => item.name === "Export sensitivity warning" && item.verifiers.includes("verify-report-builder.mjs")));
check("reports coverage records screen-reader summary", coverage.closed.some((item) => item.name === "Reports" && item.scope.includes("first-section screen-reader action summary") && item.verifiers.includes("verify-report-builder.mjs")));
check("has semrush parser coverage", coverage.closed.some((item) => item.name === "Semrush CSV parsers" && item.scope.includes("Keyword Overview")));
check("GSC coverage records live proof run", coverage.closed.some((item) => item.name === "GSC setup guide / OAuth readiness / service account readiness" && item.scope.includes("one-click GSC live proof run") && item.scope.includes("network/key/list-sites/dry-run")));
check("has GSC boundary", coverage.externalLimits.some((item) => item.name === "Google Request Indexing" && item.status.includes("not automatable")));
check("has Semrush permission boundary", coverage.externalLimits.some((item) => item.name === "Semrush paid exports" && item.requirement.includes("cannot bypass")));
check("integrity avoids overclaim", coverage.integrity.some((item) => item.includes("latest local verifier run evidence")) && coverage.integrity.some((item) => item.includes("not treated as proof that it recently passed")));
check("integrity avoids fake outcomes", coverage.integrity.some((item) => item.includes("No traffic, ranking, revenue, indexing")));
check("coverage separates file presence from run proof", coverage.verifierEvidence.notRunFiles > 0 && coverage.closed.some((item) => item.evidenceStatus === "verifier_files_present_run_missing"));
check("coverage maps latest verifier pass evidence", coverageWithRuns.verifierEvidence.latestPassedFiles >= 2 && coverageWithRuns.closed.some((item) => item.evidence.some((row) => row.file === "verify-static.mjs" && row.runStatus === "passed")));
check("coverage maps local permission verifier evidence", coverageWithRuns.verifierEvidence.latestLocalPermissionFiles >= 1 && coverageWithRuns.closed.some((item) => item.evidence.some((row) => row.file === "verify-workbench.mjs" && row.runStatus === "local_permission_or_environment")));
check("coverage integrity says file presence is not pass", coverage.integrity.some((item) => item.includes("not treated as proof that it recently passed")));
check("coverage produces action items", Array.isArray(coverage.actionItems) && coverage.actionItems.some((item) => item.type === "verifier_not_run") && coverage.actionItems.some((item) => item.type === "external_dependency"));
check("coverage action items explain next steps", coverage.actionItems.some((item) => item.nextStep.includes("Verifier Run Center") || item.nextStep.includes("full verifier command")) && coverage.actionItems.every((item) => item.priority && item.capability && item.nextStep));
check("coverage run evidence produces local permission action", coverageWithRuns.actionItems.some((item) => item.type === "local_permission_or_environment" && item.priority === "P1"));
check("README full verifier command uses manifest runner", readme.includes("node scripts/run-verifiers.mjs --suite=all --include-privileged") && readme.includes("verifier-manifest.mjs"));
check("PRD full verifier command uses manifest runner", prd.includes("node scripts/run-verifiers.mjs --suite=all --include-privileged") && prd.includes("verifier-manifest.mjs"));
check("documented verifier inventory matches manifest", readme.includes(`${verifierFiles.length} 个 verifier`) && prd.includes(`${verifierFiles.length} 个 verifier`) && runtimeVerifierFiles.length + documentationOnlyVerifierFiles.length === verifierFiles.length);
check("documentation-only verifier boundary is explicit", documentationOnlyVerifierFiles.every((file) => readme.includes(file) && prd.includes(file)) && readme.includes("CLI/CI 专用 verifier") && prd.includes("不进入插件 suite"));
check("PRD main checklists do not show stale blank status", !/^\| ⬜ \|/m.test(prd));
check("PRD keeps external dependency boundaries", prd.includes("| ✅ | OAuth 授权 |") && prd.includes("真实授权依赖 Google callback") && prd.includes("Google Request Indexing | 不可自动化") && prd.includes("Semrush 付费导出 | 依赖账号权限"));
check("README documents workbench action center workflow", readme.includes("下一步行动中心") && readme.includes("Ready") && readme.includes("Needs data") && readme.includes("Blocked") && readme.includes("Done"));
check("README documents grouped workbench controls", readme.includes("站点与系统") && readme.includes("导入真实数据") && readme.includes("关键词、排名与落地页") && readme.includes("任务、验证与影响评估") && readme.includes("报告、历史与备份"));
check("README documents focus-to-control accessibility", readme.includes("把焦点放到具体控件") && readme.includes("连接本机 GSC") && readme.includes("导入 Semrush CSV") && readme.includes("构建关键词矩阵"));
check("README documents screen reader action summary", readme.includes("读屏行动摘要") && readme.includes("复制读屏摘要") && readme.includes("未知点击不会被写成 0") && readme.includes("Screen Reader Action Summary") && readme.includes("报告第一节"));
check("README documents workbench command finder", readme.includes("操作搜索") && readme.includes("只会定位到原按钮") && readme.includes("不会执行操作，也不会生成任何数据"));
check("README documents import diagnostics", readme.includes("最近导入诊断") && readme.includes("复制诊断") && readme.includes("缺少哪些必需列") && readme.includes("不会生成假点击、假排名或假外链") && readme.includes("关闭再打开插件仍可回看") && readme.includes("不保存上传 CSV 原文"));
check("README GSC template keeps metrics blank", readme.includes("search query,https://example.com/page,,,,,,YYYY-MM-DD") && readme.includes("只填 GSC Search Analytics 真实导出的指标") && !readme.includes("ai companion app,https://example.com/page,12,800"));
check("README estimate template keeps values blank", readme.includes("similarweb_or_semrush_import") && readme.includes("空值不是 0") && !readme.includes("example.com,250420"));
check("README semrush api example keeps metrics blank", readme.includes('"csv":"Keyword,Volume,KD,Intent,CPC\\nsearch keyword,,,,\\n"') && readme.includes("API 示例只演示字段格式") && !readme.includes("ai roleplay chat,36520"));
check("PRD records workbench action center closure", prd.includes("| Workbench Action Center | ✅ 已闭环 |") && prd.includes("聚焦到具体控件"));
check("PRD records workbench command finder closure", prd.includes("| Workbench Command Finder | ✅ 已闭环 |") && prd.includes("不执行操作、不生成数据"));
check("PRD records workbench grouped controls closure", prd.includes("| Workbench Grouped Controls | ✅ 已闭环 |") && prd.includes("保留所有核心按钮 id"));
check("PRD records import diagnostics closure", prd.includes("| CSV Import Diagnostics | ✅ 已闭环 |") && prd.includes("读屏友好的最近导入诊断") && prd.includes("模板/占位行") && prd.includes("安全持久化到 Chrome 本地 storage") && prd.includes("不保存 CSV 原文"));
check("PRD records screen reader action summary closure", prd.includes("| Accessibility / Screen Reader | ✅ 已闭环 |") && prd.includes("页面顶部新增读屏行动摘要") && prd.includes("未知点击不写成 0") && prd.includes("报告第一节新增 `Screen Reader Action Summary`"));
check("PRD records report screen reader summary closure", prd.includes("| Reports | ✅ 已闭环 |") && prd.includes("Excel `Screen Reader Summary` sheet") && prd.includes("GSC live proof 卡点"));
check("coverage records import diagnostics capability", coverage.closed.some((item) => item.name === "CSV import diagnostics" && item.scope.includes("safe local persistence") && item.verifiers.includes("verify-static.mjs")));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

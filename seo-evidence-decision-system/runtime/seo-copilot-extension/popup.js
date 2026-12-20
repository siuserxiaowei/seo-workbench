"use strict";

const app = document.getElementById("app");
const readyTemplate = document.getElementById("readyTemplate");
const errorTemplate = document.getElementById("errorTemplate");
let currentAudit = null;
let latestSiteAuditState = null;
let latestJavascriptRenderSnapshotState = null;
let activeTabId = null;
let currentMode = "beginner";
let siteAuditFilter = { priority: "all", category: "all", page: 1, pageSize: 12 };
let urlInspectionFilter = { page: 1, pageSize: 12 };
let urlInventoryFilter = { page: 1, pageSize: 12 };
let sitemapDiagnosticsFilter = { page: 1, pageSize: 12 };
let positionTrackingFilter = { page: 1, pageSize: 12 };
let onPageIdeasFilter = { page: 1, pageSize: 12 };
let keywordIntelligenceFilter = { page: 1, pageSize: 12 };
let backlinkIntelligenceFilter = { page: 1, pageSize: 12 };
let aiVisibilityIntelligenceFilter = { page: 1, pageSize: 12 };
let conversionFilter = { page: 1, pageSize: 12 };
let logAnalysisFilter = { page: 1, pageSize: 12 };
let trafficFilter = { pageQueryPage: 1, pageQueryPageSize: 12, siteQueryPage: 1, siteQueryPageSize: 12, sitePagePage: 1, sitePagePageSize: 12, estimateKeywordPage: 1, estimateKeywordPageSize: 12 };
let trafficInsightsFilter = { page: 1, pageSize: 12 };
let geoObservationFilter = { page: 1, pageSize: 12 };
let competitorFilter = { patternPage: 1, patternPageSize: 12, pagePage: 1, pagePageSize: 12, missingPage: 1, missingPageSize: 12, weakPage: 1, weakPageSize: 12 };
let internalLinkGraphFilter = { recommendationsPage: 1, recommendationsPageSize: 12, weakPage: 1, weakPageSize: 12 };
let pageSpeedFilter = { page: 1, pageSize: 12 };
let authorityFilter = { riskPage: 1, riskPageSize: 12, opportunityPage: 1, opportunityPageSize: 12, promptPage: 1, promptPageSize: 12 };
let businessImpactFilter = { page: 1, pageSize: 12 };
let impactEffortFilter = { page: 1, pageSize: 12 };
let outcomeValidationFilter = { page: 1, pageSize: 12 };
let keywordStructureFilter = { page: 1, pageSize: 12 };
let verificationCenterFilter = { page: 1, pageSize: 12 };
let semrushImportFilter = { page: 1, pageSize: 12 };
let siteProfileFilter = { page: 1, pageSize: 12 };
let jobFilter = { page: 1, pageSize: 12 };
let changeLogFilter = { page: 1, pageSize: 12 };
let agentReviewFilter = { page: 1, pageSize: 12 };
let entityBrandFilter = { page: 1, pageSize: 12 };
let localSeoFilter = { page: 1, pageSize: 12 };
let internationalSeoFilter = { page: 1, pageSize: 12 };
let decayFreshnessFilter = { page: 1, pageSize: 12 };
let frameworkTemplateFilter = { page: 1, pageSize: 12 };
let frameworkPatchFilter = { page: 1, pageSize: 12 };
let externalIssueFilter = { page: 1, pageSize: 12 };
let alertFilter = { page: 1, pageSize: 12 };
let prdCoverageFilter = { actionPage: 1, actionPageSize: 12, closedPage: 1, closedPageSize: 12 };
let importDiagnosticFilter = { placeholderPage: 1, placeholderPageSize: 12, issuePage: 1, issuePageSize: 12 };
let workbenchCommandFilter = { query: "", page: 1, pageSize: 8 };
let taskFilter = { status: "open", priority: "all", source: "all", proof: "all", query: "", page: 1, pageSize: 12 };
let briefFilter = { page: 1, pageSize: 5 };
let qualityFilter = { page: 1, pageSize: 12 };
let keywordMatrixFilter = {
  action: "all",
  intent: "all",
  minVolume: "",
  maxKd: "",
  include: "",
  exclude: "",
  sortBy: "priorityScore",
  sortDir: "desc",
  page: 1,
  pageSize: 25,
  columns: ["keyword", "action", "intent", "volume", "kd", "currentRank", "competitorRank", "myLandingPage", "competitorLandingPage", "evidence"]
};
let serpEvidenceFilter = { query: "", page: 1, pageSize: 12 };
let pendingImportPreview = null;
let pendingDbRestore = null;
let pendingSensitiveExport = null;
let lastImportDiagnostic = null;
let activeTaskProofFormId = "";
let activeTaskAssignFormId = "";
let activeAlertResolveFormId = "";
let siteDeleteConfirmOpen = false;
const HISTORY_KEY = "seoCopilotAuditHistory";
const WORKBENCH_SETTINGS_KEY = "seoCopilotWorkbenchSettings";
const IMPORT_DIAGNOSTIC_KEY = "seoCopilotLastImportDiagnostic";
const DEFAULT_WORKBENCH_API = "http://127.0.0.1:4312/api";
const DEFAULT_WORKBENCH_TOKEN = "seo-copilot-local-dev-token";
let workbenchSettings = {
  apiBase: DEFAULT_WORKBENCH_API,
  token: DEFAULT_WORKBENCH_TOKEN,
  tokenSource: "default"
};
// Suite definitions come only from the local Workbench verifier manifest. Offline preview
// intentionally shows no made-up suite list rather than duplicating a stale allowlist.
const DEFAULT_VERIFIER_SUITES = [];
const HAS_CHROME_EXTENSION_API = typeof chrome !== "undefined" && chrome.tabs && chrome.scripting;
const ALPHANE_GEO_PROFILE = {
  siteId: "alphane",
  host: "alphane.ai",
  brandTerms: ["alphane", "alphane.ai"],
  competitors: ["character.ai", "character ai", "janitor ai", "crushon ai", "polybuzz", "chub ai", "spicychat"],
  englishDefinition: "Alphane is an AI roleplay and character chat platform for immersive storytelling, original characters, and long-running interactive conversations.",
  chineseDefinition: "Alphane 是一个面向沉浸式 AI 角色扮演、AI 角色聊天和原创角色互动剧情的平台，适合用户创建角色、体验长线剧情和进行更有连续感的 AI 对话。",
  targetPages: {
    en: ["/en/ai-roleplay-app", "/en/character-ai-alternative", "/en/slow-burn-ai-roleplay", "/en/ai-character-chat", "/en/create-ai-character", "/en/ai-roleplay-prompts", "/en/oc-ai-roleplay", "/en/romance-ai-roleplay"],
    zh: ["/zh/roleplay", "/zh/character-ai-alternative", "/zh/slow-burn-ai-roleplay", "/zh/ai-character-chat", "/zh/create-ai-character", "/zh/ai-yuc", "/zh/oc-ai-roleplay", "/zh/ai-roleplay-prompts"]
  }
};

if (HAS_CHROME_EXTENSION_API) {
  runAudit();
} else {
  loadWorkbenchSettings();
  loadLastImportDiagnostic();
  currentAudit = buildAudit(createPreviewRaw());
  renderAudit(currentAudit);
  setActionStatus("预览模式：当前不是 Chrome 扩展运行环境，按钮不会操作真实网页。", "good");
}

async function runAudit() {
  showLoading();
  try {
    await loadWorkbenchSettings();
    await loadLastImportDiagnostic();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !/^https?:/i.test(tab.url || "")) {
      throw new Error("请在普通网页上使用，比如 https://example.com。Chrome 设置页、扩展页、PDF 页面不能读取。");
    }
    activeTabId = tab.id;
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: collectSeoSignals
    });
    const external = await collectExternalSignals(result.result);
    currentAudit = buildAudit({ ...result.result, external });
    await saveAuditHistory(currentAudit);
    renderAudit(currentAudit);
    await refreshSiteAudit(currentAudit, false);
  } catch (error) {
    showError(error.message || String(error));
  }
}

function showLoading() {
  app.innerHTML = '<section class="loading"><div class="spinner"></div><p>正在读取当前页面...</p></section>';
}

function showError(message) {
  const node = errorTemplate.content.cloneNode(true);
  node.getElementById("errorText").textContent = message;
  app.innerHTML = "";
  app.appendChild(node);
  document.getElementById("retryBtn").addEventListener("click", runAudit);
}

function renderAudit(audit) {
  const node = readyTemplate.content.cloneNode(true);
  app.innerHTML = "";
  app.appendChild(node);
  applyDisplayMode(currentMode);

  document.getElementById("refreshBtn").addEventListener("click", runAudit);
  const decision = buildDecisionOverview(audit);
  const decisionState = document.getElementById("decisionState");
  decisionState.classList.toggle("warn", decision.level === "warn");
  decisionState.classList.toggle("bad", decision.level === "bad");
  document.getElementById("decisionCount").textContent = String(decision.count);
  document.getElementById("decisionLabel").textContent = decision.label;
  document.getElementById("hostName").textContent = safeHostname(audit.url);
  document.getElementById("pageUrl").textContent = audit.url;
  document.getElementById("summaryTitle").textContent = audit.summary.title;
  document.getElementById("summaryText").textContent = audit.summary.text;

  document.getElementById("screenReaderSummary").innerHTML = renderScreenReaderSummary(audit);
  document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
  document.getElementById("workflowGuidePanel").innerHTML = renderWorkflowGuide(audit);
  document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
  document.getElementById("plainCards").innerHTML = audit.cards.map((card, index) => renderCard(card, index)).join("");
  document.getElementById("fixList").innerHTML = audit.fixes.length
    ? audit.fixes.map(renderFix).join("")
    : '<div class="empty">当前页面采集没有生成修复项。这只描述已观察范围，不证明整页、整站、Googlebot、收录或排名状态。</div>';
  document.getElementById("toolGrid").innerHTML = renderTools(audit);
  document.getElementById("impactSummary").innerHTML = renderImpact(audit);
  document.getElementById("serpPreview").innerHTML = renderSerpPreview(audit);
  document.getElementById("snippetIdeas").innerHTML = renderSnippetIdeas(audit);
  document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
  document.getElementById("densityPanel").innerHTML = renderDensityPanel(audit);
  document.getElementById("headingsPanel").innerHTML = renderHeadingsPanel(audit);
  document.getElementById("imagesPanel").innerHTML = renderImagesPanel(audit);
  document.getElementById("linksPanel").innerHTML = renderLinksPanel(audit);
  document.getElementById("socialPanel").innerHTML = renderSocialPanel(audit);
  document.getElementById("hreflangsPanel").innerHTML = renderHreflangsPanel(audit);
  document.getElementById("structuredPanel").innerHTML = renderStructuredPanel(audit);
  document.getElementById("geoPanel").innerHTML = renderGeoPanel(audit);
  bindGeoObservationControls(audit);
  document.getElementById("projectDashboardPanel").innerHTML = renderProjectDashboard(audit, { sites: [], matched: null, status: "未刷新" });
  document.getElementById("workbenchStatus").innerHTML = renderWorkbenchStatus(audit);
  document.getElementById("securityStatus").innerHTML = renderSecurityStatus(audit.raw.external.security || emptySecurityState());
  document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel();
  document.getElementById("closurePanel").innerHTML = renderClosurePanel(audit);
  document.getElementById("workbenchActionCenter").innerHTML = renderWorkbenchActionCenter(audit);
  document.getElementById("designIntelligencePanel").innerHTML = renderDesignIntelligencePanel({ ok: false, status: "未刷新", sources: [], receipts: [], summary: {} });
  const dataReadinessState = currentDataReadinessState(audit);
  document.getElementById("dataReadinessPanel").innerHTML = renderDataReadinessPanel(dataReadinessState);
  document.getElementById("importDiagnosticPanel").innerHTML = renderImportDiagnosticPanel(lastImportDiagnostic);
  document.getElementById("siteProfilePanel").innerHTML = renderSiteProfilePanel({ sites: [], matched: null, status: "未刷新" }, audit);
  document.getElementById("jobPanel").innerHTML = renderJobPanel({ jobs: [], summary: {}, status: "未刷新" });
  document.getElementById("changeLogPanel").innerHTML = renderChangeLogPanel({ events: [], summary: {}, status: "未刷新" });
  document.getElementById("schedulePanel").innerHTML = renderSchedulePanel({ schedules: [], summary: {}, status: "未刷新" });
  document.getElementById("agentReviewPanel").innerHTML = renderAgentReviewPanel({ status: "未刷新" });
  bindAgentReviewControls({ status: "未刷新" });
  document.getElementById("keywordIntelligencePanel").innerHTML = renderKeywordIntelligencePanel({ status: "未刷新" }, keywordIntelligenceFilter);
  document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel({ status: "未刷新" }, positionTrackingFilter);
  document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel({ status: "未刷新" }, onPageIdeasFilter);
  document.getElementById("backlinkIntelligencePanel").innerHTML = renderBacklinkIntelligencePanel({ status: "未刷新" }, backlinkIntelligenceFilter);
  document.getElementById("aiVisibilityIntelligencePanel").innerHTML = renderAiVisibilityIntelligencePanel({ status: "未刷新" }, aiVisibilityIntelligenceFilter);
  document.getElementById("decayFreshnessPanel").innerHTML = renderDecayFreshnessPanel({ status: "未刷新" });
  bindDecayFreshnessControls({ status: "未刷新" });
  document.getElementById("frameworkTemplatePanel").innerHTML = renderFrameworkTemplatePanel({ status: "未刷新" });
  bindFrameworkTemplateControls({ status: "未刷新" });
  document.getElementById("frameworkPatchPanel").innerHTML = renderFrameworkPatchPanel({ status: "未运行" });
  bindFrameworkPatchPanelControls(audit, { status: "未运行" });
  document.getElementById("alertPanel").innerHTML = renderAlertPanel({ alerts: [], summary: {}, status: "未刷新" }, alertFilter);
  pendingImportPreview = null;
  document.getElementById("importWizardPanel").innerHTML = renderImportWizardPanel({ status: "未选择文件" });
  document.getElementById("semrushImportPanel").innerHTML = renderSemrushImportPanel({ imports: [] });
  bindSemrushImportControls({ imports: [] });
  document.getElementById("keywordStructurePanel").innerHTML = renderKeywordStructurePanel({ status: "未刷新" }, keywordStructureFilter);
  document.getElementById("competitorPanel").innerHTML = renderCompetitorPanel({ status: "未刷新" });
  document.getElementById("verificationPanel").innerHTML = renderVerificationPanel({ status: "未刷新" }, verificationCenterFilter);
  document.getElementById("outcomeValidationPanel").innerHTML = renderOutcomeValidationPanel({ status: "未刷新" }, outcomeValidationFilter);
  document.getElementById("prdCoveragePanel").innerHTML = renderPrdCoveragePanel({ status: "未刷新" });
  document.getElementById("verifierRunPanel").innerHTML = renderVerifierRunPanel({ status: "未运行" });
  bindVerifierRunPanelControls(audit);
  document.getElementById("qualityPanel").innerHTML = renderQualityPanel({ status: "未刷新" });
  document.getElementById("authorityPanel").innerHTML = renderAuthorityPanel({ status: "未刷新" });
  bindAuthorityControls({ status: "未刷新" });
  document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel({ status: "未刷新" });
  document.getElementById("conversionPanel").innerHTML = renderConversionPanel({ status: "未刷新" });
  document.getElementById("logAnalysisPanel").innerHTML = renderLogAnalysisPanel({ status: "未刷新" });
  document.getElementById("internalLinkGraphPanel").innerHTML = renderInternalLinkGraphPanel({ status: "未刷新" });
  document.getElementById("pageSpeedPanel").innerHTML = renderPageSpeedPanel({ status: "未刷新" });
  document.getElementById("businessImpactPanel").innerHTML = renderBusinessImpactPanel({ status: "未刷新" }, businessImpactFilter);
  document.getElementById("impactEffortPanel").innerHTML = renderImpactEffortPanel({ status: "未刷新" }, impactEffortFilter);
  document.getElementById("entityBrandPanel").innerHTML = renderEntityBrandPanel({ status: "未刷新" });
  bindEntityBrandControls({ status: "未刷新" });
  document.getElementById("localSeoPanel").innerHTML = renderLocalSeoPanel({ status: "未刷新" }, localSeoFilter);
  bindLocalSeoControls({ status: "未刷新" });
  document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel({ status: "未刷新", audits: [] });
  document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel({ inspections: [] }, urlInspectionFilter);
  document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel({ status: "未刷新" }, urlInventoryFilter);
  document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel({ status: "未刷新" }, sitemapDiagnosticsFilter);
  document.getElementById("internationalSeoPanel").innerHTML = renderInternationalSeoPanel({ status: "未刷新" }, internationalSeoFilter);
  bindInternationalSeoControls({ status: "未刷新" });
  document.getElementById("matrixPanel").innerHTML = renderMatrixPanel({ status: "未刷新" });
  document.getElementById("briefPanel").innerHTML = renderBriefPanel({ briefs: [] }, briefFilter);
  document.getElementById("taskPanel").innerHTML = renderTaskPanel({ tasks: [] });
  document.getElementById("exportConfirmPanel").innerHTML = renderExportConfirmPanel(null);
  document.getElementById("dbRestorePanel").innerHTML = renderDbRestorePanel(null);
  document.getElementById("externalIssuePanel").innerHTML = renderExternalIssuePanel({ status: "未运行" });
  bindExternalIssuePanelControls(audit);

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  setupAccessibleNavigation();
  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToTabTarget(btn));
  });
  const copyWorkflowBtn = document.querySelector("[data-copy-workflow]");
  if (copyWorkflowBtn) copyWorkflowBtn.addEventListener("click", () => copyWorkflowRunbook(audit));
  const copyWorkbenchActionsBtn = document.querySelector("[data-copy-workbench-actions]");
  if (copyWorkbenchActionsBtn) copyWorkbenchActionsBtn.addEventListener("click", () => copyWorkbenchActionCenter(audit));
  bindScreenReaderSummaryControls(audit);
  bindDataReadinessPanelControls(audit, dataReadinessState);
  bindImportDiagnosticPanelControls();
  bindTrafficControls(audit);
  bindSiteProfilePanelControls({ sites: [], matched: null, status: "未刷新" }, audit);
  bindJobPanelControls({ jobs: [], summary: {}, status: "未刷新" }, audit);
  bindChangeLogControls({ events: [], summary: {}, status: "未刷新" });
  bindScheduleRunbookButton({ schedules: [], summary: {}, status: "未刷新" }, audit);
  bindCompetitorControls({ ok: false, status: "未刷新" }, audit);
  setupWorkbenchCommandFinder();
  document.querySelectorAll(".mode").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentMode = btn.dataset.mode;
      applyDisplayMode(currentMode);
      document.querySelectorAll(".mode").forEach((x) => x.classList.toggle("active", x === btn));
      document.getElementById("plainCards").innerHTML = audit.cards.map((card, index) => renderCard(card, index)).join("");
      document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
      bindEvidenceButtons(audit);
    });
  });
  document.getElementById("evidenceDrawer").innerHTML = renderEvidenceDrawer();
  bindEvidenceButtons(audit);
  renderHistory();
  // Restore persisted site-crawl and per-page JS receipts on first open. A
  // failed read remains an explicit unavailable state rather than an empty,
  // healthy-looking panel.
  void refreshSiteAudit(audit, false);
  void refreshDesignIntelligence(audit, false);

  document.getElementById("copyReportTopBtn").addEventListener("click", () => runAction("复制完整报告", () => copySensitiveExportText("页面完整报告", formatReport(audit), audit, { includeNotice: true }), "已复制完整报告。导出前已提示可能包含敏感运营数据。"));
  document.getElementById("refreshTrafficBtn").addEventListener("click", () => refreshTrafficData(audit));
  document.getElementById("connectGscBtn").addEventListener("click", () => diagnoseLocalGsc(audit));
  document.getElementById("importTrafficBtn").addEventListener("click", () => document.getElementById("trafficFileInput").click());
  document.getElementById("trafficFileInput").addEventListener("change", (event) => importTrafficCsv(event, audit));
  document.getElementById("importEstimateBtn").addEventListener("click", () => document.getElementById("estimateFileInput").click());
  document.getElementById("estimateFileInput").addEventListener("change", (event) => importEstimateCsv(event, audit));
  document.getElementById("copyTrafficTemplateBtn").addEventListener("click", () => runAction("复制 GSC CSV 模板", () => copyText("query,page,clicks,impressions,ctr,position,country,device,date\nsearch query,https://example.com/page,,,,,,YYYY-MM-DD"), "已复制 GSC CSV 模板。空值不是 0，请只填 GSC Search Analytics 真实导出的指标。"));
  document.getElementById("copyEstimateTemplateBtn").addEventListener("click", () => runAction("复制估算 CSV 模板", () => copyText("host,monthly_visits,bounce_rate,pages_per_visit,visit_duration,global_rank,country_rank,country,domain_created_at,domain_expires_at,domain_age_years,source,captured_at,direct,search,referrals,social,display_ads,mail,other,top_keywords\nexample.com,,,,,,,,,,,similarweb_or_semrush_import,,,,,,,,\"keyword:estimated_traffic:volume:cpc\""), "已复制估算 CSV 模板。空值不是 0，请只填你有来源的估算数据。"));
  document.getElementById("createTrafficTasksBtn").addEventListener("click", () => createTrafficInsightTasks(audit));
  document.getElementById("refreshGeoBtn").addEventListener("click", () => refreshGeoData(audit));
  document.getElementById("importGeoBtn").addEventListener("click", () => document.getElementById("geoFileInput").click());
  document.getElementById("geoFileInput").addEventListener("change", (event) => importGeoCsv(event, audit));
  document.getElementById("copyGeoTemplateBtn").addEventListener("click", () => runAction("复制 AI Visibility CSV 模板", () => copyText("prompt,platform,model,model_version,locale,region,captured_at,sample_id,answer_text,answer_complete,mentioned_brand,brand_position,competitors_mentioned,citation_urls,answer_accuracy,notes\nyour prompt,chatgpt,model-name,model-version,en,US,YYYY-MM-DD,sample-id,,false,,,,,unknown,"), "已复制 AI Visibility CSV 模板。空值不是 0；只有显式 mention true/false 加完整 model/version/date/locale/sample/answer 才能形成实验假设。"));
  document.getElementById("sendGeoScoreBtn").addEventListener("click", () => sendGeoScoreToWorkbench(audit));
  document.getElementById("createTasksBtn").addEventListener("click", () => createWorkbenchTasks(audit));
  document.getElementById("copyFixesBtn").addEventListener("click", () => runAction("复制修复清单", () => copySensitiveExportText("页面修复清单", formatFixes(audit), audit, { includeNotice: true }), "已复制修复清单。导出前已提示可能包含敏感运营数据。"));
  document.getElementById("copyReportBtn").addEventListener("click", () => runAction("复制完整报告", () => copySensitiveExportText("页面完整报告", formatReport(audit), audit, { includeNotice: true }), "已复制完整报告。导出前已提示可能包含敏感运营数据。"));
  const sendWorkbenchBtn = document.getElementById("sendWorkbenchBtn");
  if (sendWorkbenchBtn) {
    sendWorkbenchBtn.addEventListener("click", () => sendAuditToWorkbench(audit));
  }
  document.getElementById("markHeadingsBtn").addEventListener("click", () => runAction("页面 H 标签标记", () => sendToPage("mark-headings"), "已在页面叠加 H 标签标记。"));
  document.getElementById("markAltBtn").addEventListener("click", () => runAction("缺 alt 图片标记", () => sendToPage("mark-missing-alt"), "已在页面叠加缺 alt 图片标记。"));
  document.getElementById("markNofollowBtn").addEventListener("click", () => runAction("nofollow 链接标记", () => sendToPage("mark-nofollow"), "已在页面叠加 nofollow 链接标记。"));
  document.getElementById("clearMarksBtn").addEventListener("click", () => runAction("清除页面标记", () => sendToPage("clear-marks"), "已清除页面标记。"));
  document.getElementById("clearMarksLinksBtn").addEventListener("click", () => runAction("清除页面标记", () => sendToPage("clear-marks"), "已清除页面标记。"));
  document.getElementById("loadHistoryBtn").addEventListener("click", () => runAction("刷新历史", renderHistory, "历史已刷新。"));
  document.getElementById("exportJsonBtn").addEventListener("click", () => runAction("导出 JSON", () => copySensitiveExportText("页面 JSON 审计数据", JSON.stringify(toExportPayload(audit), null, 2), audit, { jsonPayload: true }), "已复制 JSON 审计数据。导出前已提示可能包含敏感运营数据。"));
  document.getElementById("captureShotBtn").addEventListener("click", () => runAction("复制页面截图", captureVisibleScreenshot, "已复制当前页面截图。"));
  document.getElementById("saveSiteProfileBtn").addEventListener("click", () => saveCurrentSiteProfile(audit));
  document.getElementById("refreshSitesBtn").addEventListener("click", () => refreshSiteProfiles(audit));
  document.getElementById("refreshJobsBtn").addEventListener("click", () => refreshJobsPanel(audit));
  document.getElementById("refreshChangeLogBtn").addEventListener("click", () => refreshChangeLogPanel(audit));
  document.getElementById("initSchedulesBtn").addEventListener("click", () => initSchedules(audit));
  document.getElementById("refreshSchedulesBtn").addEventListener("click", () => refreshSchedulesPanel(audit));
  document.getElementById("buildAgentReviewBtn").addEventListener("click", () => buildAgentReview(audit));
  document.getElementById("refreshAgentReviewBtn").addEventListener("click", () => refreshAgentReview(audit));
  document.getElementById("buildKeywordIntelligenceBtn").addEventListener("click", () => buildKeywordIntelligence(audit));
  document.getElementById("refreshKeywordIntelligenceBtn").addEventListener("click", () => refreshKeywordIntelligence(audit));
  document.getElementById("buildPositionTrackingBtn").addEventListener("click", () => buildPositionTracking(audit));
  document.getElementById("refreshPositionTrackingBtn").addEventListener("click", () => refreshPositionTracking(audit));
  document.getElementById("buildOnPageIdeasBtn").addEventListener("click", () => buildOnPageIdeas(audit));
  document.getElementById("refreshOnPageIdeasBtn").addEventListener("click", () => refreshOnPageIdeas(audit));
  document.getElementById("buildBacklinkIntelligenceBtn").addEventListener("click", () => buildBacklinkIntelligence(audit));
  document.getElementById("refreshBacklinkIntelligenceBtn").addEventListener("click", () => refreshBacklinkIntelligence(audit));
  document.getElementById("buildAiVisibilityIntelligenceBtn").addEventListener("click", () => buildAiVisibilityIntelligence(audit));
  document.getElementById("refreshAiVisibilityIntelligenceBtn").addEventListener("click", () => refreshAiVisibilityIntelligence(audit));
  document.getElementById("buildDecayFreshnessBtn").addEventListener("click", () => buildDecayFreshness(audit));
  document.getElementById("refreshDecayFreshnessBtn").addEventListener("click", () => refreshDecayFreshness(audit));
  document.getElementById("buildFrameworkTemplatesBtn").addEventListener("click", () => buildFrameworkTemplates(audit));
  document.getElementById("refreshFrameworkTemplatesBtn").addEventListener("click", () => refreshFrameworkTemplates(audit));
  document.getElementById("buildFrameworkPatchBtn").addEventListener("click", () => buildFrameworkPatchPlan(audit));
  document.getElementById("generateAlertsBtn").addEventListener("click", () => generateWorkbenchAlerts(audit));
  document.getElementById("refreshAlertsBtn").addEventListener("click", () => refreshWorkbenchAlerts(audit));
  document.getElementById("importSemrushBtn").addEventListener("click", () => document.getElementById("semrushFileInput").click());
  document.getElementById("semrushFileInput").addEventListener("change", (event) => previewSemrushCsv(event, audit));
  document.getElementById("confirmImportBtn").addEventListener("click", () => confirmPendingImport(audit));
  document.getElementById("copySemrushTemplateBtn").addEventListener("click", () => copySemrushTemplate());
  document.getElementById("importSiteAuditBtn").addEventListener("click", () => document.getElementById("siteAuditFileInput").click());
  document.getElementById("siteAuditFileInput").addEventListener("change", (event) => importSiteAuditCsv(event, audit));
  document.getElementById("copySiteAuditTemplateBtn").addEventListener("click", () => copySiteAuditTemplate());
  document.getElementById("importUrlInspectionBtn").addEventListener("click", () => document.getElementById("urlInspectionFileInput").click());
  document.getElementById("urlInspectionFileInput").addEventListener("change", (event) => importUrlInspectionCsv(event, audit));
  document.getElementById("copyUrlInspectionTemplateBtn").addEventListener("click", () => copyUrlInspectionTemplate());
  document.getElementById("buildUrlInventoryBtn").addEventListener("click", () => buildUrlInventory(audit));
  document.getElementById("refreshUrlInventoryBtn").addEventListener("click", () => refreshUrlInventory(audit));
  document.getElementById("buildSitemapDiagnosticsBtn").addEventListener("click", () => buildSitemapDiagnostics(audit));
  document.getElementById("refreshSitemapDiagnosticsBtn").addEventListener("click", () => refreshSitemapDiagnostics(audit));
  document.getElementById("buildInternationalSeoBtn").addEventListener("click", () => buildInternationalSeo(audit));
  document.getElementById("refreshInternationalSeoBtn").addEventListener("click", () => refreshInternationalSeo(audit));
  document.getElementById("importSerpBtn").addEventListener("click", () => document.getElementById("serpFileInput").click());
  document.getElementById("serpFileInput").addEventListener("change", (event) => importSerpCsv(event, audit));
  document.getElementById("copySerpTemplateBtn").addEventListener("click", () => copySerpTemplate());
  document.getElementById("refreshSerpBtn").addEventListener("click", () => refreshSerpEvidence(audit));
  document.getElementById("importConversionBtn").addEventListener("click", () => document.getElementById("conversionFileInput").click());
  document.getElementById("conversionFileInput").addEventListener("change", (event) => importConversionCsv(event, audit));
  document.getElementById("copyConversionTemplateBtn").addEventListener("click", () => copyConversionTemplate());
  document.getElementById("refreshConversionBtn").addEventListener("click", () => refreshConversions(audit));
  document.getElementById("importLogBtn").addEventListener("click", () => document.getElementById("logFileInput").click());
  document.getElementById("logFileInput").addEventListener("change", (event) => importLogCsv(event, audit));
  document.getElementById("copyLogTemplateBtn").addEventListener("click", () => copyLogTemplate());
  document.getElementById("refreshLogBtn").addEventListener("click", () => refreshLogAnalysis(audit));
  document.getElementById("importPageSpeedBtn").addEventListener("click", () => document.getElementById("pageSpeedFileInput").click());
  document.getElementById("pageSpeedFileInput").addEventListener("change", (event) => importPageSpeedFile(event, audit));
  document.getElementById("copyPageSpeedTemplateBtn").addEventListener("click", () => copyPageSpeedTemplate());
  document.getElementById("refreshPageSpeedBtn").addEventListener("click", () => refreshPageSpeed(audit));
  document.getElementById("buildBusinessImpactBtn").addEventListener("click", () => buildBusinessImpact(audit));
  document.getElementById("refreshBusinessImpactBtn").addEventListener("click", () => refreshBusinessImpact(audit));
  document.getElementById("buildImpactEffortBtn").addEventListener("click", () => buildImpactEffort(audit));
  document.getElementById("refreshImpactEffortBtn").addEventListener("click", () => refreshImpactEffort(audit));
  document.getElementById("buildEntityBrandBtn").addEventListener("click", () => buildEntityBrand(audit));
  document.getElementById("refreshEntityBrandBtn").addEventListener("click", () => refreshEntityBrand(audit));
  document.getElementById("buildLocalSeoBtn").addEventListener("click", () => buildLocalSeo(audit));
  document.getElementById("refreshLocalSeoBtn").addEventListener("click", () => refreshLocalSeo(audit));
  document.getElementById("refreshWorkbenchAllBtn").addEventListener("click", () => refreshWorkbenchAll(audit));
  document.getElementById("refreshDesignIntelligenceBtn").addEventListener("click", () => refreshDesignIntelligence(audit));
  document.getElementById("createDesignPlanBtn").addEventListener("click", () => createDesignCollectionPlan(audit));
  bindDesignIntelligenceControls(audit, { ok: false, status: "未刷新", sources: [], receipts: [], summary: {} });
  document.getElementById("securityStatus").addEventListener("click", (event) => {
    if (event.target && event.target.matches("[data-copy-security-guide]")) copySecurityGuide(audit);
    if (event.target && event.target.matches("[data-preview-site-delete]")) previewDeleteCurrentSiteData(audit);
    if (event.target && event.target.matches("[data-confirm-site-delete]")) confirmDeleteCurrentSiteData(audit);
    if (event.target && event.target.matches("[data-site-delete-cancel]")) closeSiteDeleteConfirm(audit);
  });
  document.getElementById("securityStatus").addEventListener("submit", (event) => {
    if (event.target && event.target.matches("[data-site-delete-confirm-form]")) submitSiteDeleteConfirm(event, audit);
  });
  document.getElementById("workbenchSettingsPanel").addEventListener("click", (event) => {
    if (event.target && event.target.matches("[data-workbench-test-connection]")) testWorkbenchConnection();
    if (event.target && event.target.matches("[data-workbench-reset-settings]")) resetWorkbenchSettings(audit);
  });
  document.getElementById("workbenchSettingsPanel").addEventListener("submit", (event) => {
    if (event.target && event.target.matches("[data-workbench-settings-form]")) saveWorkbenchSettingsFromForm(event, audit);
  });
  document.getElementById("exportConfirmPanel").addEventListener("click", (event) => {
    if (event.target && event.target.matches("[data-export-confirm]")) confirmPendingSensitiveExport();
    if (event.target && event.target.matches("[data-export-cancel]")) cancelPendingSensitiveExport();
  });
  document.getElementById("refreshAuthorityBtn").addEventListener("click", () => refreshAuthorityPanel(audit));
  document.getElementById("refreshCompetitorBtn").addEventListener("click", () => refreshCompetitorPanel(audit));
  document.getElementById("refreshVerificationBtn").addEventListener("click", () => refreshVerificationPanel(audit));
  document.getElementById("buildOutcomeValidationBtn").addEventListener("click", () => buildOutcomeValidation(audit));
  document.getElementById("refreshOutcomeValidationBtn").addEventListener("click", () => refreshOutcomeValidation(audit));
  document.getElementById("refreshPrdCoverageBtn").addEventListener("click", () => refreshPrdCoveragePanel(audit));
  document.getElementById("runVerifierQuickBtn").addEventListener("click", () => runQuickVerifiers(audit));
  document.getElementById("refreshVerifierRunsBtn").addEventListener("click", () => refreshVerifierRuns(audit));
  document.getElementById("runQualityBtn").addEventListener("click", () => runQualityScan(audit));
  document.getElementById("refreshQualityBtn").addEventListener("click", () => refreshQualityPanel(audit));
  document.getElementById("refreshSiteAuditBtn").addEventListener("click", () => refreshSiteAudit(audit));
  document.getElementById("crawlSiteBtn").addEventListener("click", () => crawlCurrentSite(audit));
  document.getElementById("buildInternalLinksBtn").addEventListener("click", () => buildInternalLinkGraph(audit));
  document.getElementById("refreshInternalLinksBtn").addEventListener("click", () => refreshInternalLinkGraph(audit));
  document.getElementById("buildMatrixBtn").addEventListener("click", () => buildKeywordMatrixFromWorkbench(audit));
  document.getElementById("buildKeywordStructureBtn").addEventListener("click", () => buildKeywordStructureMapFromWorkbench(audit));
  document.getElementById("refreshKeywordStructureBtn").addEventListener("click", () => refreshKeywordStructureMap(audit));
  document.getElementById("refreshMatrixBtn").addEventListener("click", () => refreshWorkbenchMatrix(audit));
  document.getElementById("refreshTasksBtn").addEventListener("click", () => refreshWorkbenchTasks(audit));
  document.getElementById("copyWorkbenchReportBtn").addEventListener("click", () => copyWorkbenchReport(audit));
  document.getElementById("copyVerificationReportBtn").addEventListener("click", () => copyVerificationReport(audit));
  document.getElementById("copyExcelReportBtn").addEventListener("click", () => copyExcelReport(audit));
  document.getElementById("copyPdfReportBtn").addEventListener("click", () => copyPdfReport(audit));
  document.getElementById("copyPrintReportBtn").addEventListener("click", () => copyPrintReport(audit));
  document.getElementById("copyTaskReportBtn").addEventListener("click", () => copyTaskReport(audit));
  document.getElementById("copyBriefReportBtn").addEventListener("click", () => copyBriefReport(audit));
  document.getElementById("copyTaskCsvBtn").addEventListener("click", () => copyTaskCsv(audit));
  document.getElementById("dryRunIssuesBtn").addEventListener("click", () => dryRunExternalIssues(audit));
  document.getElementById("liveCreateIssuesBtn").addEventListener("click", () => liveCreateExternalIssues(audit));
  document.getElementById("copyDbBackupBtn").addEventListener("click", () => copyDbBackup(audit));
  document.getElementById("restoreDbPreviewBtn").addEventListener("click", () => document.getElementById("dbRestoreFileInput").click());
  document.getElementById("restoreDbConfirmBtn").addEventListener("click", () => confirmDbRestore(audit));
  document.getElementById("dbRestoreFileInput").addEventListener("change", (event) => previewDbRestore(event, audit));
  document.getElementById("buildSqliteMirrorBtn").addEventListener("click", () => buildSqliteMirrorFromWorkbench());
}

function switchTab(tab) {
  const activeButton = document.querySelector(`.tab[data-tab="${cssEscape(tab)}"]`);
  document.querySelectorAll(".tab").forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.setAttribute("tabindex", active ? "0" : "-1");
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    const active = panel.id === tab;
    panel.classList.toggle("active", active);
    panel.toggleAttribute("hidden", !active);
  });
  if (activeButton) {
    const label = activeButton.textContent.replace(/\s+/g, " ").trim();
    setScreenReaderAnnouncement(`已切换到 ${label} 模块`);
  }
}

function applyDisplayMode(mode) {
  const normalized = ["beginner", "expert", "developer", "manager"].includes(mode) ? mode : "beginner";
  document.body.dataset.mode = normalized;
  const shell = document.querySelector(".copilot-shell");
  if (shell) shell.dataset.mode = normalized;
}

function jumpToTabTarget(button) {
  if (!button) return;
  switchTab(button.dataset.jumpTab);
  const targetId = button.dataset.focusTarget;
  if (!targetId) return;
  window.setTimeout(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    openAncestorDetails(target);
    if (!/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/i.test(target.tagName)) {
      target.setAttribute("tabindex", "-1");
    }
    target.focus({ preventScroll: false });
    const label = target.textContent ? target.textContent.replace(/\s+/g, " ").trim() : target.getAttribute("aria-label") || targetId;
    setScreenReaderAnnouncement(`已定位到 ${label}`);
  }, 0);
}

function setupWorkbenchCommandFinder() {
  const input = document.getElementById("workbenchCommandSearch");
  const results = document.getElementById("workbenchCommandResults");
  if (!input || !results) return;
  const commands = buildWorkbenchCommandIndex();
  const render = () => renderWorkbenchCommandResults(input.value, commands, results);
  input.addEventListener("input", () => {
    workbenchCommandFilter.query = input.value;
    workbenchCommandFilter.page = 1;
    render();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const first = results.querySelector("[data-command-target]");
    if (!first) return;
    event.preventDefault();
    focusWorkbenchCommandTarget(first.dataset.commandTarget);
  });
  results.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-command-target]");
    if (!btn) return;
    focusWorkbenchCommandTarget(btn.dataset.commandTarget);
  });
  results.addEventListener("click", (event) => {
    const prev = event.target.closest && event.target.closest("[data-workbench-command-prev]");
    const next = event.target.closest && event.target.closest("[data-workbench-command-next]");
    if (!prev && !next) return;
    if (prev) workbenchCommandFilter.page = Math.max(1, workbenchCommandFilter.page - 1);
    if (next) workbenchCommandFilter.page += 1;
    render();
  });
  render();
}

function buildWorkbenchCommandIndex() {
  const workbenchCommands = Array.from(document.querySelectorAll(".workbench-control-group")).flatMap((group) => {
    const heading = group.querySelector("h3");
    const groupName = cleanText(heading ? heading.textContent : "Workbench");
    const hint = cleanText((group.querySelector("p") || {}).textContent || "");
    return Array.from(group.querySelectorAll("button[id], select[id]")).map((control) => commandFromControl(control, groupName, hint, "workbench"));
  });
  const crossTabCommands = [
    ...commandsFromToolbar("traffic", "Traffic / GSC", "真实 GSC 点击、Search Analytics、估算流量和 Traffic 任务。"),
    ...commandsFromToolbar("issues", "Issues / 当前页任务", "当前页 P0/P1/P2 修复项、页面任务和报告。")
  ];
  const diagnosticCommand = {
    id: "importDiagnosticPanel",
    label: "最近导入诊断",
    group: "导入真实数据",
    hint: "查看最近一次 CSV 导入失败的行号、缺列、模板占位和下一步。",
    tab: "workbench",
    searchText: "最近导入诊断 csv import diagnostic 失败 行号 缺列 模板 占位 下一步"
  };
  return [...crossTabCommands, diagnosticCommand, ...workbenchCommands];
}

function commandsFromToolbar(tabId, groupName, hint) {
  const panel = document.getElementById(tabId);
  if (!panel) return [];
  return Array.from(panel.querySelectorAll(".toolbar button[id], .toolbar select[id]")).map((control) => commandFromControl(control, groupName, hint, tabId));
}

function commandFromControl(control, groupName, hint, tab) {
  const label = cleanText(control.textContent || control.getAttribute("aria-label") || control.id);
  const optionText = control.tagName === "SELECT" ? Array.from(control.options || []).map((option) => option.textContent).join(" ") : "";
  return {
    id: control.id,
    label,
    group: groupName,
    hint,
    tab,
    disabled: Boolean(control.disabled),
    searchText: normalizeSearchText([label, groupName, hint, control.id, optionText].join(" "))
  };
}

function renderWorkbenchCommandResults(query, commands, container) {
  const normalized = normalizeSearchText(query);
  if (!normalized) {
    container.innerHTML = '<div class="workbench-command-empty">输入关键词后，这里会列出匹配操作。搜索不会执行按钮，只会定位。</div>';
    return;
  }
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const matches = commands
    .filter((command) => tokens.every((token) => command.searchText.includes(token)));
  if (!matches.length) {
    container.innerHTML = `<div class="workbench-command-empty">没有找到 “${escapeHtml(query)}”。可以试试 GSC、Semrush、任务、报告、外链、索引、矩阵。</div>`;
    setScreenReaderAnnouncement(`操作搜索没有找到 ${query}`);
    return;
  }
  const pageSize = Math.max(1, Number(workbenchCommandFilter.pageSize || 8));
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(Math.max(1, Number(workbenchCommandFilter.page || 1)), totalPages);
  workbenchCommandFilter.page = currentPage;
  const start = (currentPage - 1) * pageSize;
  const visibleMatches = matches.slice(start, start + pageSize);
  container.innerHTML = `
    <div class="workbench-command-summary" role="status">
      找到 ${matches.length} 个匹配操作，当前第 ${currentPage}/${totalPages} 页。页面内可用分页读完全部操作搜索结果；搜索只定位按钮，不执行操作。
    </div>
    ${visibleMatches.map((command) => `
    <button type="button" role="listitem" data-command-target="${escapeAttr(command.id)}" data-command-tab="${escapeAttr(command.tab || "workbench")}" ${command.disabled ? 'aria-disabled="true"' : ""}>
      <b>${escapeHtml(command.label)}</b>
      <span>${escapeHtml(command.group)}</span>
      <small>${escapeHtml(command.disabled ? "当前按钮不可用，定位后需要先满足前置条件。" : command.hint)}</small>
    </button>
  `).join("")}
    <div class="workbench-command-pager" aria-label="操作搜索分页">
      <button type="button" data-workbench-command-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
      <button type="button" data-workbench-command-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
    </div>
  `;
  setScreenReaderAnnouncement(`操作搜索找到 ${matches.length} 个结果，当前第 ${currentPage}/${totalPages} 页`);
}

function focusWorkbenchCommandTarget(targetId) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const panel = target.closest ? target.closest(".panel") : null;
  switchTab(panel && panel.id ? panel.id : "workbench");
  openAncestorDetails(target);
  target.focus({ preventScroll: false });
  target.scrollIntoView({ block: "center", inline: "nearest" });
  const label = cleanText(target.textContent || target.getAttribute("aria-label") || target.id);
  setScreenReaderAnnouncement(`已定位到 ${label}`);
}

function openAncestorDetails(target) {
  let ancestor = target.parentElement;
  while (ancestor) {
    if (String(ancestor.tagName || "").toLowerCase() === "details") ancestor.open = true;
    ancestor = ancestor.parentElement;
  }
}

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function normalizeSearchText(value) {
  return String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function setupAccessibleNavigation() {
  const tabs = Array.from(document.querySelectorAll(".tab"));
  const panels = Array.from(document.querySelectorAll(".panel"));
  tabs.forEach((btn) => {
    const tab = btn.dataset.tab;
    const panel = document.getElementById(tab);
    const tabId = `tab-${tab}`;
    btn.id = tabId;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-controls", tab);
    btn.setAttribute("aria-selected", btn.classList.contains("active") ? "true" : "false");
    btn.setAttribute("tabindex", btn.classList.contains("active") ? "0" : "-1");
    if (panel) panel.setAttribute("aria-labelledby", tabId);
    btn.addEventListener("keydown", (event) => handleTabKeyboard(event, tabs, btn));
  });
  panels.forEach((panel) => {
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("tabindex", "0");
    panel.toggleAttribute("hidden", !panel.classList.contains("active"));
  });
}

function handleTabKeyboard(event, tabs, currentButton) {
  const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const currentIndex = tabs.indexOf(currentButton);
  let nextIndex = currentIndex;
  if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = tabs.length - 1;
  const next = tabs[nextIndex];
  if (!next) return;
  next.focus();
  switchTab(next.dataset.tab);
}

function setScreenReaderAnnouncement(message) {
  const box = document.getElementById("actionStatus");
  if (!box || box.textContent) return;
  box.textContent = message;
  window.setTimeout(() => {
    if (box.textContent === message) box.textContent = "";
  }, 1400);
}

function renderCard(card, index = 0) {
  const modeNote = getModeNote(card);
  return `
    <article class="card">
      <div class="status ${card.status}">${card.status === "good" ? "✓" : card.status === "warn" ? "!" : card.status === "observed" ? "•" : "×"}</div>
      <div>
        <h3>${escapeHtml(card.title)}</h3>
        <p>${escapeHtml(card.text)}</p>
        <div class="plain">${escapeHtml(card.plain)}</div>
        ${modeNote ? `<div class="plain">${escapeHtml(modeNote)}</div>` : ""}
        <button class="inline-evidence-btn" type="button" data-evidence-card="${escapeAttr(String(index))}" aria-label="打开这条建议的证据">Evidence</button>
      </div>
    </article>
  `;
}

function renderEvidenceDrawer(detail = null) {
  if (!detail) return '<section class="drawer-empty">选择任一 Evidence 按钮后，这里会展开来源、数值、proof 和验证步骤。</section>';
  const rows = Array.isArray(detail.rows) ? detail.rows : [];
  return `
    <section class="drawer-panel">
      <div class="drawer-head">
        <h2>${escapeHtml(detail.title || "Evidence")}</h2>
        <button type="button" data-close-evidence="true" aria-label="关闭证据抽屉">Close</button>
      </div>
      ${detail.summary ? `<p>${escapeHtml(detail.summary)}</p>` : ""}
      ${rows.length ? rows.map((row) => `
        <div class="evidence-row">
          <b>${escapeHtml(row.label || "Evidence")}</b>
          <span>${escapeHtml(row.value == null || row.value === "" ? "—" : String(row.value))}</span>
          ${row.source ? `<small>${escapeHtml(row.source)}</small>` : ""}
        </div>
      `).join("") : '<div class="empty">这条记录没有绑定细粒度证据。它不能被当成 verified proof。</div>'}
    </section>
  `;
}

function openEvidenceDrawer(detail) {
  const drawer = document.getElementById("evidenceDrawer");
  if (!drawer) return;
  drawer.innerHTML = renderEvidenceDrawer(detail);
  const close = drawer.querySelector("[data-close-evidence]");
  if (close) close.addEventListener("click", () => {
    drawer.innerHTML = renderEvidenceDrawer();
  });
}

function evidenceRowsFromCard(card, audit) {
  return [
    { label: "URL", value: audit.url, source: "current page" },
    { label: "Category", value: card.category || "unknown", source: "rule classification" },
    { label: "Status", value: card.status || "unknown", source: "plugin rule" },
    { label: "Evidence", value: card.evidence || "DOM / raw HTML / external check", source: card.evidence ? "declared source" : "derived from audit" },
    { label: "Impact", value: card.impact || "—", source: "recommendation context" },
    { label: "Developer note", value: card.dev || "—", source: "fix guidance" },
    { label: "Evidence ID", value: audit.evidenceId, source: "local audit ledger" }
  ];
}

function evidenceRowsFromTask(task) {
  const proof = task && task.proof ? task.proof : {};
  return [
    { label: "Task ID", value: task.id || "", source: "workbench task" },
    { label: "URL", value: task.url || "", source: task.source || "task source" },
    { label: "Keyword", value: task.keyword || "", source: task.source || "task source" },
    { label: "Priority", value: task.priority || "P2", source: "task prioritization" },
    { label: "Evidence ID", value: task.evidenceId || "", source: "source snapshot" },
    { label: "Proof status", value: proof.status || "missing", source: "verification center" },
    { label: "Proof note", value: proof.note || "", source: "user-provided proof" },
    { label: "Verification", value: Array.isArray(task.verificationSteps) ? task.verificationSteps.join("; ") : "", source: "task checklist" }
  ];
}

function bindEvidenceButtons(audit, taskState = null) {
  document.querySelectorAll("[data-evidence-card]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = audit.cards[Number(btn.dataset.evidenceCard)] || {};
      openEvidenceDrawer({
        title: card.title || "Page evidence",
        summary: "这是当前页面审计建议的证据来源。推理类字段只作为建议背景，不能单独作为 verified proof。",
        rows: evidenceRowsFromCard(card, audit)
      });
    });
  });
  const tasks = taskState && Array.isArray(taskState.tasks) ? taskState.tasks : [];
  document.querySelectorAll("[data-task-evidence][data-task-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const task = tasks.find((item) => item.id === btn.dataset.taskId) || {};
      openEvidenceDrawer({
        title: task.title || task.keyword || "Task evidence",
        summary: "这是任务绑定的证据和 proof 状态。Verified 必须有 proof note、URL、evidenceId 或截图。",
        rows: evidenceRowsFromTask(task)
      });
    });
  });
}

function getModeNote(card) {
  if (currentMode === "beginner") return "";
  if (currentMode === "expert") return card.evidence ? `证据：${card.evidence}` : "证据：当前页面 DOM / 外部检查。";
  if (currentMode === "developer") return card.dev || "";
  if (currentMode === "manager") return card.impact || "";
  return "";
}

function renderFix(fix) {
  return `
    <article class="fix">
      <div class="fix-head">
        <span class="priority">${escapeHtml(fix.priority)}</span>
        <h3>${escapeHtml(fix.title)}</h3>
      </div>
      <p>${escapeHtml(fix.why)}</p>
      <code>${escapeHtml(fix.how)}</code>
    </article>
  `;
}

function renderExecutiveGrid(audit) {
  const raw = audit.raw;
  const p0 = audit.impact.p0;
  const rawHeaderObserved = Boolean(raw.external?.rawHtml?.ok);
  const robotsObserved = Boolean(raw.external?.robots?.ok);
  const noindex = raw.hasNoindex || (rawHeaderObserved && raw.external.rawHtml.xRobotsNoindex);
  const crawlRestricted = robotsObserved && raw.external.robots.blocksCurrent;
  const indexState = noindex ? "Noindex observed"
    : crawlRestricted ? "Crawl restricted"
    : rawHeaderObserved && robotsObserved ? "No block observed" : "Unknown";
  const canonicalState = !raw.canonical ? "Missing"
    : raw.external.canonical.checked && !raw.external.canonical.ok ? "Recheck"
    : raw.canonical !== raw.url ? "Other URL" : "Set";
  const sitemapState = raw.external.sitemap.containsCurrent ? "Found" : raw.external.sitemap.ok ? "Not found" : "Unknown";
  const workbenchState = raw.external.workbench.ok ? "Core online" : "Core offline";
  const evidenceGaps = Number(!raw.external?.rawHtml?.ok) + Number(!raw.external?.robots?.ok) + Number(!(raw.external?.traffic?.available && raw.external?.traffic?.verified));
  const items = [
    ["Verified P0", String(p0), p0 ? "bad" : "good"],
    ["Needs evidence", String(evidenceGaps), evidenceGaps ? "warn" : "good"],
    ["Indexability", indexState, indexState === "No block observed" ? "good" : "warn"],
    ["Canonical", canonicalState, canonicalState === "Set" ? "good" : "warn"],
    ["Sitemap", sitemapState, sitemapState === "Found" ? "good" : "warn"],
    ["Workbench Core", workbenchState, workbenchState === "Core online" ? "good" : "warn"]
  ];
  return items.map(([label, value, level]) => `
    <div class="kpi ${level}">
      <b>${escapeHtml(value)}</b>
      <span>${escapeHtml(label)}</span>
    </div>
  `).join("");
}

function decisionEvidenceGapCount(audit) {
  const raw = audit.raw || {};
  let gaps = 0;
  if (!raw.external?.rawHtml?.ok) gaps += 1;
  if (!raw.external?.robots?.ok) gaps += 1;
  if (!(raw.external?.traffic?.available && raw.external?.traffic?.verified)) gaps += 1;
  return gaps;
}

function buildDecisionOverview(audit) {
  const p0 = audit.impact?.p0 || audit.fixes.filter((fix) => fix.priority === "P0").length;
  if (p0) return { count: p0, label: "verified P0", level: "bad" };
  const gaps = decisionEvidenceGapCount(audit);
  if (gaps) return { count: gaps, label: "needs evidence", level: "warn" };
  return { count: 0, label: "P0 observed", level: "good" };
}

function buildScreenReaderSummary(audit) {
  const raw = audit.raw || {};
  const external = raw.external || {};
  const traffic = external.traffic || emptyTrafficState();
  const workbenchOnline = Boolean(external.workbench && external.workbench.ok);
  const p0 = audit.impact && audit.impact.p0 != null ? audit.impact.p0 : audit.fixes.filter((fix) => fix.priority === "P0").length;
  const p1 = audit.impact && audit.impact.p1 != null ? audit.impact.p1 : audit.fixes.filter((fix) => fix.priority === "P1").length;
  const rawHeaderObserved = Boolean(raw.external?.rawHtml?.ok);
  const robotsObserved = Boolean(raw.external?.robots?.ok);
  const noindex = raw.hasNoindex || (rawHeaderObserved && raw.external.rawHtml.xRobotsNoindex);
  const crawlRestricted = robotsObserved && raw.external.robots.blocksCurrent;
  const indexBlocked = noindex || crawlRestricted;
  const indexEvidenceAvailable = rawHeaderObserved && robotsObserved;
  const canonicalBroken = Boolean(raw.canonical && raw.external?.canonical?.checked && !raw.external?.canonical?.ok);
  const sitemapFound = Boolean(raw.external?.sitemap?.containsCurrent);
  const trueTrafficReady = Boolean(traffic.available && traffic.verified);
  const trafficEvidenceTier = trueTrafficReady ? traffic.evidenceTier || "legacy_unbound" : "unavailable";
  const trafficSourceSummary = trafficEvidenceTier === "provider_verified"
    ? "provider-verified GSC collection"
    : trafficEvidenceTier === "imported_export"
      ? "hash-bound user-imported GSC export; provider identity and completeness are not verified"
      : "no usable provenance-bound GSC evidence";
  const next = p0
    ? { tab: "issues", focusTarget: "fixList", label: "先打开 Issues 修 P0 可索引问题" }
    : !trueTrafficReady
      ? { tab: "traffic", focusTarget: "connectGscBtn", label: "打开 Traffic 接入真实 GSC 点击" }
      : workbenchOnline
        ? { tab: "workbench", focusTarget: "buildMatrixBtn", label: "打开 Workbench 构建关键词矩阵和任务" }
        : { tab: "workbench", focusTarget: "workbenchStatus", label: "打开 Workbench 连接本地 API" };
  const siteAudits = latestSiteAuditState && latestSiteAuditState.ok && Array.isArray(latestSiteAuditState.audits)
    ? latestSiteAuditState.audits
    : [];
  const latestSiteAudit = siteAudits[0] || null;
  const siteAuditView = latestSiteAudit ? buildSiteAuditUserView(latestSiteAudit, latestSiteAudit.summary?.priorityCounts || {}) : null;
  const siteAuditCollectionLine = siteAuditView
    ? `采集状态：当前页面 ${safeHostname(audit.url)} 已采集；最新站点审计 JavaScript 请求=${siteAuditView.renderingRequestKnown ? siteAuditView.renderingRequested ? "是" : "否" : "未知"}，coverage=${siteAuditView.renderingStatus}，尝试=${siteAuditView.renderAttemptedPages == null ? "未知" : formatNumber(siteAuditView.renderAttemptedPages)}，取得 DOM=${siteAuditView.renderedCapturePages == null ? "未知" : formatNumber(siteAuditView.renderedCapturePages)}，失败=${siteAuditView.renderUnavailablePages == null ? "未知" : formatNumber(siteAuditView.renderUnavailablePages)}。`
    : `采集状态：当前页面 ${safeHostname(audit.url)} 已采集；最新站点 JavaScript 审计尚未成功回读，覆盖与时间窗口未知。`;
  const strongestConclusion = siteAuditView
    ? `最强允许结论：${siteAuditView.strongestRenderingConclusion}`
    : indexBlocked || p0
      ? "最强允许结论：需对照页面用途和预期访问策略复核，当前观察无法确认整站状态。"
      : indexEvidenceAvailable
        ? "最强允许结论：当前页已检查的响应头与 robots 证据未观察到阻挡；这不是整站健康、收录或排名证明。"
        : "最强允许结论：当前页外部响应头或 robots 证据不可用；不能排除抓取/索引阻挡，也不能将未知当作健康。";
  const siteAuditGap = latestSiteAuditState && latestSiteAuditState.ok === false
    ? `；Site Audit 回读失败：${latestSiteAuditState.error || latestSiteAuditState.status || "未知错误"}`
    : !latestSiteAudit ? "；Site Audit 尚无可回读记录" : "";
  const lines = [
    siteAuditCollectionLine,
    strongestConclusion,
    `最大风险或证据缺口：P0 ${p0} 个，P1 ${p1} 个；GSC 证据为 ${trafficSourceSummary}${siteAuditGap}。`,
    `建议下一步：${next.label}。`,
    "批准状态：本摘要未请求 apply；publish 需要独立批准。",
    indexBlocked
      ? `索引状态：${noindex ? "观察到 noindex。" : ""}${crawlRestricted ? "robots.txt 限制抓取，无法由此判断是否已收录。" : ""}先核对页面用途与预期排除策略。`
      : indexEvidenceAvailable
        ? "索引状态：已检查范围未观察到阻挡；不是 Google 收录证明。"
        : "索引状态：外部响应头或 robots 证据不可用，状态未知。",
    canonicalBroken ? "Canonical：HTTP 或指向有风险。" : raw.canonical ? "Canonical：已设置。" : "Canonical：缺失。",
    sitemapFound ? "Sitemap：当前 URL 已在 sitemap 中发现。" : "Sitemap：当前 URL 未确认在 sitemap 中。",
    workbenchOnline ? "Workbench：本地 API 在线。" : "Workbench：本地 API 未连接，不能写任务或读取本机数据库。",
    trueTrafficReady
      ? `GSC Search Analytics：${trafficSourceSummary}，${formatNumber(traffic.totals && traffic.totals.clicks)} clicks，${formatNumber(traffic.totals && traffic.totals.impressions)} impressions。`
      : "GSC Search Analytics：暂无 provenance-bound query/page 行；不会用估算访问量冒充点击。"
  ];
  return { lines, next };
}

function renderScreenReaderSummary(audit) {
  const summary = buildScreenReaderSummary(audit);
  return `
    <div class="screen-reader-summary-head">
      <div>
        <b>读屏行动摘要</b>
        <span>打开插件后先听这里：当前风险、真实数据状态和下一步。</span>
      </div>
      <div class="screen-reader-summary-actions">
        <button type="button" data-copy-screen-reader-summary="true">复制读屏摘要</button>
        <button type="button" data-jump-tab="${escapeAttr(summary.next.tab)}" data-focus-target="${escapeAttr(summary.next.focusTarget)}">跳到下一步</button>
      </div>
    </div>
    <p>${escapeHtml(summary.lines.join(" "))}</p>
  `;
}

async function copyScreenReaderSummary(audit) {
  const summary = buildScreenReaderSummary(audit);
  const text = [
    "# SEO Copilot 读屏行动摘要",
    "",
    `URL: ${audit.url}`,
    `Evidence ID: ${audit.evidenceId}`,
    "",
    ...summary.lines,
    "",
    "真实性规则:",
    "- Search Analytics 证据会区分 provider_verified、imported_export 与 legacy_unbound；用户导出不会冒充 provider API。",
    "- 第三方 monthly visits 只能标为 estimate，不能当真实点击。",
    "- Done 不等于 Verified；Verified 必须有可追踪 proof。"
  ].join("\n");
  await runAction("复制读屏行动摘要", () => copySensitiveExportText("读屏行动摘要", text, audit, { includeNotice: true }), "已复制读屏行动摘要。导出前已提示可能包含敏感运营数据。");
}

function bindScreenReaderSummaryControls(audit) {
  const panel = document.getElementById("screenReaderSummary");
  if (!panel) return;
  const copyBtn = panel.querySelector("[data-copy-screen-reader-summary]");
  if (copyBtn) copyBtn.addEventListener("click", () => copyScreenReaderSummary(audit));
  panel.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToTabTarget(btn));
  });
}

function buildWorkflowSteps(audit) {
  const raw = audit.raw || {};
  const traffic = raw.external && raw.external.traffic ? raw.external.traffic : emptyTrafficState();
  const hasP0 = audit.fixes.some((fix) => fix.priority === "P0");
  const workbenchOnline = Boolean(raw.external && raw.external.workbench && raw.external.workbench.ok);
  const siteCrawlRouteReady = Boolean(raw.external?.workbench?.supportsSiteCrawl);
  const receiptRouteReady = Boolean(raw.external?.workbench?.supportsJavascriptRenderSnapshots);
  const browserReady = raw.external?.workbench?.javascriptRendering?.browserReadiness?.status === "available_unverified";
  const javascriptPreflightReady = workbenchOnline && siteCrawlRouteReady && receiptRouteReady && browserReady;
  const trueTrafficReady = Boolean(traffic.available && traffic.verified);
  return [
    {
      step: "1",
      title: "先取得受控抓取和 JavaScript 回执",
      status: javascriptPreflightReady ? "todo" : "locked",
      tab: "workbench",
      focusTarget: "crawlSiteBtn",
      action: "运行抓取站点（含 JS），把 raw HTML 与本机 Chrome DOM 绑定到逐页回执；失败、partial 和未尝试保持未知。",
      proof: `Core API=${workbenchOnline ? "online" : "offline"}；site-crawl=${siteCrawlRouteReady ? "available" : "missing"}；receipt endpoint=${receiptRouteReady ? "available" : "missing"}；Chrome readiness=${browserReady ? "available_unverified" : "unknown_or_missing"}。任何一项都不单独证明渲染成功；逐页回执也不等于 Googlebot、收录或排名。`
    },
    {
      step: "2",
      title: "复核直接观察到的抓取和索引阻断",
      status: hasP0 ? "blocked" : "ready",
      tab: "issues",
      action: hasP0 ? "复核有直接 HTTP、robots/noindex、CDN 或大范围生产证据的 P0；title/H1 不单独成为 P0。" : "当前页没有已证实的 P0 blocker，继续看真实数据。",
      proof: hasP0 ? "当前还有 P0 修复项，需要逐条核对证据与范围。" : "当前页审计未发现已证实 P0；这不是整站健康结论。"
    },
    {
      step: "3",
      title: "接入真实点击和曝光",
      status: trueTrafficReady ? "ready" : "todo",
      tab: "traffic",
      action: trueTrafficReady ? "查看 query/page 点击、曝光、CTR 和 position。" : "连接本机 GSC 或导入 Search Analytics CSV；不要用估算访问量冒充点击。",
      proof: trueTrafficReady ? `${formatNumber(traffic.totals && traffic.totals.clicks)} clicks / ${formatNumber(traffic.totals && traffic.totals.impressions)} impressions` : "暂无 verified GSC/Search Analytics 数据。"
    },
    {
      step: "4",
      title: "导入关键词、竞品和页面建议 CSV",
      status: workbenchOnline ? "ready" : "todo",
      tab: "workbench",
      action: "导入 Semrush/Ahrefs/AI Visibility/URL Inspection 等 CSV，先预检再确认导入。",
      proof: workbenchOnline ? "本地 workbench API 在线，可以写入数据。" : "本地 workbench API 离线；只能复制报告，不能入库。"
    },
    {
      step: "5",
      title: "构建关键词矩阵、Brief 和任务",
      status: workbenchOnline ? "todo" : "locked",
      tab: "workbench",
      action: "点构建关键词矩阵，再刷新矩阵、证据 Brief 和任务队列；未映射词只生成现有页面归属评审，不会自动生成页面任务。",
      proof: "矩阵只使用已导入的 GSC/CSV/任务证据，不猜排名或点击。"
    },
    {
      step: "6",
      title: "验证、导出、复查",
      status: workbenchOnline ? "todo" : "locked",
      tab: "workbench",
      action: "任务完成后补 proof，再刷新验证中心；导出报告前会提示敏感数据。",
      proof: "Verified 必须有 proof；Done 不能冒充 verified。"
    }
  ];
}

function renderWorkflowGuide(audit) {
  const steps = buildWorkflowSteps(audit);
  return `
    <section class="workflow-panel" aria-label="SEO 操作向导">
      <div class="workflow-head">
        <div>
          <b>SEO Runbook</b>
          <span>按这个顺序做，避免先看排名却没有真实数据。</span>
        </div>
        <button type="button" data-copy-workflow="true">复制操作清单</button>
      </div>
      <ol class="workflow-list">
        ${steps.map((item) => `
          <li class="${escapeAttr(item.status)}">
            <span>${escapeHtml(item.step)}</span>
            <div>
              <b>${escapeHtml(item.title)}</b>
              <p>${escapeHtml(item.action)}</p>
              <small>${escapeHtml(item.proof)}</small>
            </div>
            <button type="button" data-jump-tab="${escapeAttr(item.tab)}"${item.focusTarget ? ` data-focus-target="${escapeAttr(item.focusTarget)}"` : ""} aria-label="打开 ${escapeAttr(item.title)} 对应模块">打开</button>
          </li>
        `).join("")}
      </ol>
    </section>
  `;
}

async function copyWorkflowRunbook(audit) {
  const lines = [
    "# SEO Copilot 操作清单",
    "",
    `URL: ${audit.url}`,
    `Evidence ID: ${audit.evidenceId}`,
    "",
    "真实性规则:",
    "- 真实 clicks/impressions/CTR/position 只来自 GSC/Search Analytics/GA4/server log 或合法 CSV。",
    "- 第三方 monthly visits 只能当估算，不能当真实点击。",
    "- Verified 必须有 proof；没有 proof 最多是 Done。",
    "",
    "步骤:",
    ...buildWorkflowSteps(audit).map((item) => `${item.step}. ${item.title}\n   状态: ${item.status}\n   操作: ${item.action}\n   证据: ${item.proof}`)
  ].join("\n");
  await runAction("复制 SEO 操作清单", () => copySensitiveExportText("SEO 操作清单", lines, audit, { includeNotice: true }), "已复制 SEO 操作清单。导出前已提示可能包含敏感运营数据。");
}

function buildWorkbenchActionItems(audit) {
  const raw = audit.raw || {};
  const external = raw.external || {};
  const traffic = external.traffic || emptyTrafficState();
  const workbenchOnline = Boolean(external.workbench && external.workbench.ok);
  const trueTrafficReady = Boolean(traffic.available && traffic.verified);
  const hasP0 = audit.fixes.some((fix) => fix.priority === "P0");
  const p0Count = audit.fixes.filter((fix) => fix.priority === "P0").length;
  const status = (value) => value;
  const items = [];

  items.push({
    order: 1,
    title: workbenchOnline ? "本地 Workbench API 已连接" : "启动本地 Workbench API",
    status: workbenchOnline ? status("ready") : status("blocked"),
    target: "Workbench connection",
    tab: "workbench",
    focusTarget: "workbenchStatus",
    action: workbenchOnline ? "可以保存站点、导入 CSV、生成任务和报告。" : "先启动本地 API；离线时只能看当前页审计，不能写入数据、任务或报告。",
    proof: workbenchOnline ? "workbench health check ok" : "workbench health check offline/timeout"
  });

  const siteCrawlRouteReady = Boolean(external.workbench?.supportsSiteCrawl);
  const receiptRouteReady = Boolean(external.workbench?.supportsJavascriptRenderSnapshots);
  const jsRouteReady = siteCrawlRouteReady && receiptRouteReady;
  const browserReady = external.workbench?.javascriptRendering?.browserReadiness?.status === "available_unverified";
  items.push({
    order: 2,
    title: jsRouteReady && browserReady ? "运行受控 JavaScript 站点抓取" : "补齐 JavaScript 扫描前置能力",
    status: jsRouteReady && browserReady ? status("needs-data") : status("blocked"),
    target: "Site Crawl / JS receipts",
    tab: "workbench",
    focusTarget: "crawlSiteBtn",
    action: jsRouteReady && browserReady
      ? "抓取 raw HTML 并用本机 Chrome 执行 JavaScript，再回读服务端重新验真的逐页 receipt。"
      : "确认 /api/site-crawl、/api/javascript-render-snapshots 和本机 Chrome readiness；API 在线不代表 renderer 可用。",
    proof: `site-crawl=${siteCrawlRouteReady ? "available" : "missing"}; receipts=${receiptRouteReady ? "available" : "missing"}; browser=${browserReady ? "ready_unverified" : "unknown_or_missing"}`
  });

  items.push({
    order: 3,
    title: hasP0 ? "先修 P0 可索引问题" : "当前页没有 P0 blocker",
    status: hasP0 ? status("blocked") : status("ready"),
    target: "Issues",
    tab: "issues",
    focusTarget: "fixList",
    action: hasP0 ? `先复核 ${p0Count} 个 P0 是否有直接 HTTP、robots/noindex、CDN、安全或大范围生产故障证据。title、description、H1、canonical 或 Schema 不能单独成为 P0。` : "当前页面采集未生成已证实 P0；继续补站点抓取、逐页 JavaScript 回执和真实搜索数据。",
    proof: hasP0 ? `${p0Count} current-page P0 candidates require evidence and scope review` : "no evidenced P0 was generated for the observed current-page scope; this is not an indexability pass"
  });

  items.push({
    order: 4,
    title: trueTrafficReady ? "真实 GSC 点击数据可用" : "接入真实 GSC 点击数据",
    status: trueTrafficReady ? status("ready") : status("needs-data"),
    target: "Traffic",
    tab: "traffic",
    focusTarget: trueTrafficReady ? "trafficPanel" : "connectGscBtn",
    action: trueTrafficReady ? "查看 query/page clicks、impressions、CTR、average position，并从 CTR/排名机会生成任务。" : "连接本机 GSC 或导入 Search Analytics CSV；不要用估算访问量冒充点击。",
    proof: trueTrafficReady ? `${formatNumber(traffic.totals && traffic.totals.clicks)} clicks / ${formatNumber(traffic.totals && traffic.totals.impressions)} impressions` : "暂无 verified GSC/Search Analytics data"
  });

  items.push({
    order: 6,
    title: "导入 Semrush/Ahrefs/AI Visibility CSV",
    status: workbenchOnline ? status("needs-data") : status("blocked"),
    target: "Import wizard",
    tab: "workbench",
    focusTarget: "importSemrushBtn",
    action: "用导入预检识别 Keyword Magic、Keyword Overview、Keyword Gap、Position Tracking、On Page Ideas、Backlink、AI Visibility 等 CSV。",
    proof: "只解析用户合法提供的 CSV；Semrush 付费导出不能绕过。"
  });

  items.push({
    order: 5,
    title: "构建关键词矩阵、内容 Brief 和落地页任务",
    status: workbenchOnline && trueTrafficReady ? status("ready") : status("needs-data"),
    target: "Keyword Matrix / Brief / Tasks",
    tab: "workbench",
    focusTarget: "buildMatrixBtn",
    action: "先构建关键词矩阵，再刷新 Content Brief 和 Task Queue；缺承接页、高意图长尾、竞品承接差距会进入任务。",
    proof: trueTrafficReady ? "有真实 Search Analytics 可参与矩阵。" : "缺少真实点击/曝光时，矩阵不会假装知道 rank 或 CTR。"
  });

  items.push({
    order: 7,
    title: "刷新验证中心并补 proof",
    status: workbenchOnline ? status("ready") : status("blocked"),
    target: "Verification Center",
    tab: "workbench",
    focusTarget: "refreshVerificationBtn",
    action: "任务做完只能先标 Done；重新审计、GSC 结果、PR/发布 URL、截图或证据 ID 补齐后才允许 Verified。",
    proof: "Verified 必须有 proof；没有 proof 最多是 Done。"
  });

  items.push({
    order: 8,
    title: "补业务影响和结果复盘数据",
    status: workbenchOnline ? status("needs-data") : status("blocked"),
    target: "Business Impact / Outcome Validation",
    tab: "workbench",
    focusTarget: "buildBusinessImpactBtn",
    action: "导入 GA4/转化 CSV、后续排名或 GSC 对比数据后，再计算影响、优先级和优化结果。",
    proof: "没有转化/后续证据时显示未知，不编 revenue、conversion 或 uplift。"
  });

  return items;
}

function renderWorkbenchActionCenter(audit) {
  const items = buildWorkbenchActionItems(audit);
  const readyCount = items.filter((item) => item.status === "ready" || item.status === "done").length;
  const blockedCount = items.filter((item) => item.status === "blocked").length;
  const needsDataCount = items.filter((item) => item.status === "needs-data").length;
  return `
    <section class="workbench-action-center" aria-label="Workbench 下一步行动中心">
      <div class="workflow-head">
        <div>
          <b>下一步行动中心</b>
          <span>把高级功能翻译成可执行顺序；真实数据缺口会明确标出。</span>
        </div>
        <button type="button" data-copy-workbench-actions="true">复制行动清单</button>
      </div>
      <div class="action-center-summary" aria-label="行动中心摘要">
        <span>${readyCount} ready/done</span>
        <span>${needsDataCount} needs data</span>
        <span>${blockedCount} blocked</span>
      </div>
      <ol class="action-center-list">
        ${items.map((item) => `
          <li class="${escapeAttr(item.status)}">
            <div>
              <span class="action-status">${escapeHtml(actionStatusLabel(item.status))}</span>
              <b>${escapeHtml(item.order)}. ${escapeHtml(item.title)}</b>
              <p>${escapeHtml(item.action)}</p>
              <small>证据: ${escapeHtml(item.proof)}</small>
              <small>目标模块: ${escapeHtml(item.target)}</small>
            </div>
            <button type="button" data-jump-tab="${escapeAttr(item.tab)}" data-focus-target="${escapeAttr(item.focusTarget || "")}" aria-label="打开 ${escapeAttr(item.target)} 并定位到对应控件">打开</button>
          </li>
        `).join("")}
      </ol>
      <p class="action-center-rule">规则：不要用估算访问量冒充点击；排名、CTR、转化、竞品数据都必须来自可追溯来源。Verified 必须有 proof。</p>
    </section>
  `;
}

function actionStatusLabel(status) {
  if (status === "done") return "已完成";
  if (status === "ready") return "可以做";
  if (status === "needs-data") return "缺数据";
  if (status === "blocked") return "被卡住";
  return statusLabel(status);
}

function buildDataReadiness(audit) {
  const raw = audit.raw || {};
  const external = raw.external || {};
  const workbenchOnline = Boolean(external.workbench && external.workbench.ok);
  const traffic = external.traffic || emptyTrafficState();
  const dataSource = external.dataSource || emptyDataSourceState(raw);
  const aiVisibility = external.aiVisibility || emptyAiVisibilityState();
  const hasTraffic = Boolean(traffic.available && traffic.verified);
  const aiRows = Array.isArray(aiVisibility.observations) ? aiVisibility.observations.length : 0;
  const status = (ready, blocked = false) => blocked ? "blocked" : ready ? "ready" : "needs-data";
  const items = [
    {
      key: "gsc",
      name: "GSC Search Analytics",
      status: status(hasTraffic, !workbenchOnline),
      proof: hasTraffic ? `${formatNumber(dataSource.rows || 0)} source rows · ${formatNumber(traffic.totals && traffic.totals.clicks)} clicks` : "缺 verified Search Analytics query/page 行；GSC 配置或 unavailable bridge 不算 ready，不会用估算访问量冒充点击。",
      action: "连接本机 GSC 或导入 query/page CSV，用于 clicks、impressions、CTR、position。",
      tab: "traffic",
      focusTarget: hasTraffic ? "refreshTrafficBtn" : "connectGscBtn"
    },
    {
      key: "semrush",
      name: "Semrush / Ahrefs CSV",
      status: status(false, !workbenchOnline),
      proof: "需要用户合法导出的 Keyword Overview、Keyword Magic、Keyword Gap、Position Tracking、On Page Ideas、Backlink CSV。",
      action: "先点导入 Semrush CSV 预检字段，再确认入库；不能绕过账号导出权限。",
      tab: "workbench",
      focusTarget: "importSemrushBtn"
    },
    {
      key: "url-inspection",
      name: "URL Inspection / Indexing",
      status: status(false, !workbenchOnline),
      proof: "Google 没有通用 Request Indexing API；索引状态需要 GSC 手动 inspection/导出整理。",
      action: "导入 URL Inspection CSV 后，系统才能识别 noindex、canonical、not indexed、accepted exclusions。",
      tab: "workbench",
      focusTarget: "importUrlInspectionBtn"
    },
    {
      key: "serp",
      name: "SERP Evidence",
      status: status(false, !workbenchOnline),
      proof: "PAA、SERP features、AI Overview presence 和竞品 URL 只来自合法 SERP API/CSV/人工采样。",
      action: "复制 SERP 模板并导入，补强 brief、CTR 机会和竞品结构证据。",
      tab: "workbench",
      focusTarget: "importSerpBtn"
    },
    {
      key: "ai-visibility",
      name: "AI Visibility",
      status: status(aiRows > 0, !workbenchOnline),
      proof: aiRows > 0 ? `${formatNumber(aiRows)} prompt observations` : "缺 prompt / mention / citation 观察，不会编 AI 提及或引用。",
      action: "导入 AI Visibility CSV，跟踪 prompt、mention、citation、competitor mentions。",
      tab: "geo",
      focusTarget: aiRows > 0 ? "refreshGeoBtn" : "importGeoBtn"
    },
    {
      key: "conversion",
      name: "Conversion / GA4",
      status: status(false, !workbenchOnline),
      proof: "缺 GA4/转化 CSV 时，Business Impact 只显示不可估算，不编 revenue 或 uplift。",
      action: "导入转化 CSV，再构建 Business Impact 和 Outcome Validation。",
      tab: "workbench",
      focusTarget: "importConversionBtn"
    },
    {
      key: "logs",
      name: "Server / CDN Logs",
      status: status(false, !workbenchOnline),
      proof: "Googlebot 4xx/5xx、crawl waste 只能来自日志 CSV；没有日志不会假装已抓取。",
      action: "导入 Cloudflare/Nginx/Vercel/CDN log CSV，生成 crawl waste 和技术任务。",
      tab: "workbench",
      focusTarget: "importLogBtn"
    },
    {
      key: "pagespeed",
      name: "PageSpeed / CrUX",
      status: status(false, !workbenchOnline),
      proof: "CWV 只来自 PSI JSON、CrUX CSV 或人工导入；不会编 LCP/INP/CLS。",
      action: "导入 PageSpeed JSON 或 CWV CSV，生成 LCP、INP、CLS、TTFB 任务。",
      tab: "workbench",
      focusTarget: "importPageSpeedBtn"
    }
  ];
  const summary = {
    ready: items.filter((item) => item.status === "ready").length,
    needsData: items.filter((item) => item.status === "needs-data").length,
    blocked: items.filter((item) => item.status === "blocked").length,
    total: items.length
  };
  return { ok: true, workbenchOnline, items, summary };
}

function currentDataReadinessState(audit) {
  return audit && audit.raw && audit.raw.external && audit.raw.external.dataReadiness && audit.raw.external.dataReadiness.ok
    ? audit.raw.external.dataReadiness
    : buildDataReadiness(audit || { raw: {} });
}

function renderDataReadinessPanel(state) {
  const items = state && Array.isArray(state.items) ? state.items : [];
  const summary = state && state.summary ? state.summary : { ready: 0, needsData: 0, blocked: 0, total: 0 };
  return `
    <section class="workbench-section data-readiness-panel" aria-label="真实数据就绪度">
      <div class="workflow-head">
        <div>
          <b>真实数据就绪度</b>
          <span>先看缺什么证据，再决定导入哪个 CSV 或刷新哪个模块。</span>
        </div>
        <div class="inline-actions">
          <button type="button" data-refresh-data-readiness="true">刷新就绪度</button>
          <button type="button" data-copy-data-readiness="true">复制补数清单</button>
          <button type="button" data-create-data-readiness-tasks="true">生成补数任务</button>
          <button type="button" data-attach-data-readiness-proof="true">附数据 proof 到任务</button>
        </div>
      </div>
      <div class="action-center-summary" aria-label="数据就绪度摘要">
        <span>${formatNumber(summary.ready)} ready</span>
        <span>${formatNumber(summary.needsData)} needs data</span>
        <span>${formatNumber(summary.blocked)} blocked</span>
      </div>
      <div class="data-readiness-list">
        ${items.map((item) => `
          <article class="data-readiness-card ${escapeAttr(item.status)}">
            <div>
              <span class="action-status">${escapeHtml(actionStatusLabel(item.status))}</span>
              <h3>${escapeHtml(item.name)}</h3>
              <p>${escapeHtml(item.action)}</p>
              <small>入库状态：${formatNumber(item.count || 0)} snapshots/imports · ${formatNumber(item.rowCount || 0)} rows${item.latestAt ? ` · latest ${escapeHtml(item.latestAt)}` : ""}</small>
              <small>证据边界：${escapeHtml(item.proof)}</small>
            </div>
            <button type="button" data-jump-tab="${escapeAttr(item.tab)}" data-focus-target="${escapeAttr(item.focusTarget)}" aria-label="定位到 ${escapeAttr(item.name)} 的下一步控件">定位</button>
          </article>
        `).join("")}
      </div>
      <p class="action-center-rule">规则：这个面板只诊断输入状态并定位控件，不导入数据、不调用外部平台、不生成任何假指标。</p>
    </section>
  `;
}

async function copyDataReadinessChecklist(audit, state) {
  const readiness = state && state.ok ? state : currentDataReadinessState(audit);
  const summary = readiness.summary || {};
  const lines = [
    "# SEO Copilot 真实数据补数清单",
    "",
    `URL: ${audit.url}`,
    `Host: ${readiness.host || audit.raw.host || safeHostname(audit.url)}`,
    `Evidence ID: ${audit.evidenceId}`,
    `Source: ${readiness.source || "workbench_db_or_browser_fallback"}`,
    readiness.generatedAt ? `Generated at: ${readiness.generatedAt}` : "",
    "",
    "当前就绪度:",
    `- Ready: ${formatNumber(summary.ready || 0)}`,
    `- Needs data: ${formatNumber(summary.needsData || 0)}`,
    `- Blocked: ${formatNumber(summary.blocked || 0)}`,
    `- Total sources: ${formatNumber(summary.total || (readiness.items || []).length)}`,
    "",
    "数据源:",
    ...(readiness.items || []).map((item) => [
      `- [${actionStatusLabel(item.status)}] ${item.name || item.key}`,
      `  入库: ${formatNumber(item.count || 0)} snapshots/imports · ${formatNumber(item.rowCount || 0)} rows${item.latestAt ? ` · latest ${item.latestAt}` : ""}`,
      `  下一步: ${item.action || "—"}`,
      `  定位: ${item.tab || "workbench"} / ${item.focusTarget || "—"}`,
      `  证据边界: ${item.proof || "—"}`
    ].join("\n")),
    "",
    "真实性规则:",
    "- 不编 clicks、impressions、CTR、rank、traffic、conversion、revenue。",
    "- 第三方 monthly visits 只能标为 estimate，不能当真实 GSC 点击。",
    "- Semrush/Ahrefs/AI Visibility 只解析用户合法提供的 CSV，不能绕过账号权限。",
    "- Google Request Indexing 没有公开自动化 API；URL Inspection 证据需要 GSC 手动检查或导入。",
    "- 未知值保持为空或 —，不要用 0 冒充未知；真实 0 才显示 0。",
    ...(readiness.integrity || []).map((item) => `- ${item}`)
  ].filter((line) => line !== "").join("\n");
  await runAction("复制真实数据补数清单", () => copySensitiveExportText("真实数据补数清单", lines, audit, { includeNotice: true }), "已复制真实数据补数清单。导出前已提示可能包含敏感运营数据。");
}

async function manuallyRefreshDataReadiness(audit) {
  await runAction("刷新真实数据就绪度", async () => {
    await refreshAuditDataReadiness(audit);
  }, "真实数据就绪度已从本地 Workbench DB 重新读取。没有导入新数据，也没有生成指标。");
}

function bindDataReadinessPanelControls(audit, state) {
  const panel = document.getElementById("dataReadinessPanel");
  if (!panel) return;
  panel.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToTabTarget(btn));
  });
  const copyBtn = panel.querySelector("[data-copy-data-readiness]");
  if (copyBtn) copyBtn.addEventListener("click", () => copyDataReadinessChecklist(audit, state));
  const refreshBtn = panel.querySelector("[data-refresh-data-readiness]");
  if (refreshBtn) refreshBtn.addEventListener("click", () => manuallyRefreshDataReadiness(audit));
  const createTasksBtn = panel.querySelector("[data-create-data-readiness-tasks]");
  if (createTasksBtn) createTasksBtn.addEventListener("click", () => createDataReadinessTasks(audit));
  const attachProofBtn = panel.querySelector("[data-attach-data-readiness-proof]");
  if (attachProofBtn) attachProofBtn.addEventListener("click", () => attachDataReadinessProof(audit));
}

function refreshDataReadinessPanel(audit) {
  const panel = document.getElementById("dataReadinessPanel");
  if (!panel) return;
  const state = currentDataReadinessState(audit);
  panel.innerHTML = renderDataReadinessPanel(state);
  bindDataReadinessPanelControls(audit, state);
}

async function copyWorkbenchActionCenter(audit) {
  const lines = [
    "# SEO Copilot Workbench 下一步行动中心",
    "",
    `URL: ${audit.url}`,
    `Evidence ID: ${audit.evidenceId}`,
    "",
    "真实性规则:",
    "- 不编 clicks、impressions、CTR、rank、traffic、conversion、revenue。",
    "- 第三方 monthly visits 只能标为 estimate，不能当真实点击。",
    "- Verified 必须有 proof；没有 proof 最多是 Done。",
    "- Semrush/Ahrefs/AI Visibility 只解析用户合法提供的 CSV。",
    "",
    "行动:",
    ...buildWorkbenchActionItems(audit).map((item) => [
      `${item.order}. ${item.title}`,
      `   状态: ${actionStatusLabel(item.status)}`,
      `   模块: ${item.target}`,
      `   操作: ${item.action}`,
      `   证据: ${item.proof}`
    ].join("\n"))
  ].join("\n");
  await runAction("复制 Workbench 行动清单", () => copySensitiveExportText("Workbench 行动清单", lines, audit, { includeNotice: true }), "已复制 Workbench 行动清单。导出前已提示可能包含敏感运营数据。");
}

function refreshWorkbenchActionCenter(audit) {
  const panel = document.getElementById("workbenchActionCenter");
  if (!panel) return;
  panel.innerHTML = renderWorkbenchActionCenter(audit);
  panel.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToTabTarget(btn));
  });
  const copyBtn = panel.querySelector("[data-copy-workbench-actions]");
  if (copyBtn) copyBtn.addEventListener("click", () => copyWorkbenchActionCenter(audit));
}

function renderModuleStatusGrid(audit) {
  const rows = buildModuleStatus(audit);
  return rows.map((item) => `
    <button class="module-card ${item.status}" data-jump-tab="${escapeAttr(item.tab)}">
      <div class="module-head">
        <b>${escapeHtml(item.name)}</b>
        <span>${escapeHtml(statusLabel(item.status))}</span>
      </div>
      <p>${escapeHtml(item.summary)}</p>
      <small>${escapeHtml(item.source)}</small>
    </button>
  `).join("");
}

function buildModuleStatus(audit) {
  const raw = audit.raw;
  const dataReady = raw.external.workbench.ok;
  const traffic = raw.external.traffic;
  const estimate = raw.external.trafficEstimate;
  const trafficAvailable = Boolean(traffic && traffic.available && traffic.verified);
  const estimateAvailable = Boolean(estimate && estimate.available);
  return [
    {
      name: "Traffic",
      tab: "traffic",
      status: trafficAvailable ? "good" : dataReady ? "warn" : "locked",
      summary: trafficAvailable ? `${formatNumber(traffic.totals.clicks)} clicks / ${formatNumber(traffic.totals.impressions)} impressions / ${formatPct(traffic.totals.ctr)} CTR` : "当前域名没有可验证 GSC 点击数据。",
      source: trafficAvailable ? traffic.sourceLabel : estimateAvailable ? `只有估算：${estimate.sourceLabel}` : "连接 Search Console 或本机 GSC SQLite"
    },
    {
      name: "Issues",
      tab: "issues",
      status: audit.fixes.some((fix) => fix.priority === "P0") ? "bad" : audit.fixes.length ? "warn" : "good",
      summary: audit.fixes.length ? `${audit.fixes.length} 个待复核修复项` : "当前已观察范围未生成修复项",
      source: "DOM + raw HTML + robots + sitemap + canonical"
    },
    {
      name: "SERP",
      tab: "serp",
      status: raw.title && raw.description ? "good" : "bad",
      summary: raw.title && raw.description ? "搜索摘要可预览" : "缺 title 或 description",
      source: "title / meta description / canonical"
    },
    {
      name: "Density",
      tab: "density",
      status: raw.topTerms && raw.topTerms.length ? "good" : "warn",
      summary: raw.topTerms && raw.topTerms.length ? `已提取 ${raw.topTerms.length} 个正文高频词` : "正文太少或不可读",
      source: "当前页面可见正文"
    },
    {
      name: "Headings",
      tab: "headings",
      status: "observed",
      summary: `${raw.h1Count} 个 H1 / ${raw.headings.length} 个 H 标签`,
      source: "DOM headings"
    },
    {
      name: "Images",
      tab: "images",
      status: raw.images.missingAlt || raw.images.missingSize ? "warn" : "good",
      summary: `${raw.images.missingAlt} 缺 alt / ${raw.images.missingSize} 缺尺寸`,
      source: "DOM images"
    },
    {
      name: "Links",
      tab: "links",
      status: raw.links.total ? raw.links.blankNoNoopener ? "warn" : "good" : "bad",
      summary: `${raw.links.internal} 内链 / ${raw.links.external} 外链 / ${raw.links.nofollow} nofollow`,
      source: "DOM links"
    },
    {
      name: "Structured",
      tab: "structured",
      status: raw.schema.invalid ? "bad" : raw.schema.total ? "good" : "warn",
      summary: `${raw.schema.total} JSON-LD / ${raw.schema.invalid} invalid`,
      source: "DOM structured data"
    },
    {
      name: "GEO",
      tab: "geo",
      status: raw.geo ? "warn" : "unknown",
      summary: raw.geo ? `${(raw.geo.signals || []).filter((item) => item.status === "observed").length}/${(raw.geo.signals || []).length} extractability observations · manual review` : "Extractability not observed",
      source: "DOM/metadata local heuristics + separately imported AI observations"
    }
  ];
}

function statusLabel(status) {
  if (status === "observed") return "Observed";
  if (status === "good") return "OK";
  if (status === "warn") return "Check";
  if (status === "bad") return "Fix";
  return "Need data";
}

function renderTrafficPanel(audit, filter = trafficFilter, insightFilter = trafficInsightsFilter) {
  const raw = audit.raw;
  const traffic = raw.external.traffic || emptyTrafficState();
  const trafficInsights = raw.external.trafficInsights || emptyTrafficInsightsState();
  const estimate = raw.external.trafficEstimate || emptyEstimateState();
  const dataSource = raw.external.dataSource || traffic.sourceStatus || emptyDataSourceState(raw);
  const gscGuide = raw.external.gscSetupGuide || emptyGscSetupGuide(raw);
  const serviceAccount = raw.external.gscServiceAccountReadiness || emptyGscServiceAccountReadiness(raw);
  const available = Boolean(traffic.ok && traffic.available && traffic.verified);
  const estimateAvailable = Boolean(estimate.ok && estimate.available);
  const sourceProblem = traffic.reason || traffic.error || traffic.status || "No verified GSC source";
  const dateRange = formatDateRange(traffic.dateRange);
  const trafficDiagnosis = buildTrafficDiagnosis(raw, traffic);
  const gscTroubleshooter = buildGscTrafficTroubleshooter(raw, traffic, dataSource, serviceAccount);
  const gates = [
    ["未见抓取或索引限制（需完整证据）", raw.external.rawHtml.ok && raw.external.robots.ok && !(raw.hasNoindex || raw.external.rawHtml.xRobotsNoindex || raw.external.robots.blocksCurrent)],
    ["搜索摘要", Boolean(raw.title && raw.description)],
    ["站点地图发现", raw.external.sitemap.containsCurrent],
    ["工作台入库", raw.external.workbench.ok],
    ["真实 GSC 点击", available],
    ["估算访问量（可选）", estimateAvailable]
  ];
  const pageScope = traffic.scope && traffic.scope.page ? traffic.scope.page : emptyTrafficState().scope.page;
  const siteScope = traffic.scope && traffic.scope.site ? traffic.scope.site : emptyTrafficState().scope.site;
  const activeFilter = normalizeTrafficFilter(filter);
  const pageQueryState = paginateRows(pageScope.topQueries || [], activeFilter.pageQueryPage, activeFilter.pageQueryPageSize);
  const siteQueryState = paginateRows(siteScope.topQueries || traffic.topQueries || [], activeFilter.siteQueryPage, activeFilter.siteQueryPageSize);
  const sitePageState = paginateRows(siteScope.topPages || traffic.topPages || [], activeFilter.sitePagePage, activeFilter.sitePagePageSize);
  const estimateKeywordState = paginateRows(estimate.topKeywords || [], activeFilter.estimateKeywordPage, activeFilter.estimateKeywordPageSize);
  const pageTrend = (pageScope.trend || []).slice(-6);
  const siteTrend = (siteScope.trend || traffic.trend || []).slice(-6);
  const sourceBlock = renderDataSourceCard(dataSource, raw, traffic);
  const gscBlock = available ? `
    <section class="traffic-hero connected">
      <div>
        <span class="traffic-eyebrow">Verified Search Console</span>
        <h2>真实 GSC 点击数据已接入</h2>
        <p>${escapeHtml(`来源：${traffic.sourceLabel}${dateRange ? `，Search Analytics 日期：${dateRange}` : ""}。下面分开显示当前页面和全站，避免把站点数据误当页面数据。`)}</p>
      </div>
      <strong>${formatNumber(siteScope.totals.clicks)}</strong>
    </section>
    <h2 class="section-title">当前页面 GSC 数据</h2>
    ${pageScope.available ? `
      <div class="traffic-metrics">
        ${renderMetric("Clicks", pageScope.totals.clicks, true)}
        ${renderMetric("Impressions", pageScope.totals.impressions)}
        ${renderMetric("CTR", formatPct(pageScope.totals.ctr))}
        ${renderMetric("Avg Position", formatDecimal(pageScope.totals.avgPosition))}
      </div>
      <h2 class="section-title">当前页面 Queries</h2>
      ${renderTrafficPager("pageQuery", "page-query", "当前页面 Queries", pageQueryState, activeFilter.pageQueryPageSize, "这里只展示当前 URL 命中的真实 GSC query/page 行；可分页读完，不会用全站 query 冒充页面 query。")}
      ${renderGscQueryTable(pageQueryState.rows, "这次 GSC 快照没有当前页面 query 维度。")}
      <h2 class="section-title">当前页面趋势</h2>
      ${renderTrafficTrend(pageTrend, true)}
    ` : `
      <section class="page-scope-empty">
        <b>当前 URL 暂无页面级 GSC 数据</b>
        <p>全站有 Search Console 数据，但最新快照里没有这条 URL 的 query/page 行。可能是页面还没获得展示、URL canonical 不一致，或 GSC 同步维度没有覆盖当前页面。</p>
      </section>
    `}
    <h2 class="section-title">全站 GSC 汇总</h2>
    <div class="traffic-metrics">
      ${renderMetric("Site Clicks", siteScope.totals.clicks, true)}
      ${renderMetric("Site Impressions", siteScope.totals.impressions)}
      ${renderMetric("Site CTR", formatPct(siteScope.totals.ctr))}
      ${renderMetric("Site Avg Position", formatDecimal(siteScope.totals.avgPosition))}
    </div>
    <h2 class="section-title">全站趋势</h2>
    ${renderTrafficTrend(siteTrend, true)}
    <h2 class="section-title">全站 Top Queries</h2>
    ${renderTrafficPager("siteQuery", "site-query", "全站 Top Queries", siteQueryState, activeFilter.siteQueryPageSize, "这些是全站真实 GSC query 汇总；不是第三方估算关键词。")}
    ${renderGscQueryTable(siteQueryState.rows, "这次 GSC 快照没有 query 维度。")}
    <h2 class="section-title">全站 Top Pages</h2>
    ${renderTrafficPager("sitePage", "site-page", "全站 Top Pages", sitePageState, activeFilter.sitePagePageSize, "这些是全站真实 GSC page 汇总，用来找高曝光弱承接页。")}
    ${renderGscPageTable(sitePageState.rows, "这次 GSC 快照没有 page 维度。")}
  ` : `
    <section class="traffic-empty">
      <span class="traffic-eyebrow">No Verified Click Source</span>
      <h2>这个域名现在不能显示真实点击</h2>
      <p>${escapeHtml(trafficDiagnosis.message)}</p>
      <div class="traffic-next-steps">
        ${trafficDiagnosis.steps.map((step) => `<div><b>${escapeHtml(step.title)}</b><span>${escapeHtml(step.text)}</span></div>`).join("")}
      </div>
      <div class="traffic-source-line">
        <span>当前域名</span><b>${escapeHtml(raw.host || safeHostname(raw.url))}</b>
        <span>真实数据源</span><b>${escapeHtml(sourceProblem)}</b>
      </div>
    </section>
  `;
  const estimateBlock = estimateAvailable ? `
    <section class="traffic-estimate">
      <div class="estimate-head">
        <span class="traffic-eyebrow">Optional Estimate</span>
        <b>估算访问量已接入</b>
        <p>${escapeHtml(`来源：${estimate.sourceLabel}。Monthly Visits / Bounce Rate / Rank 是第三方估算，不等于 GSC 真实点击。`)}</p>
      </div>
      <div class="traffic-metrics compact">
        <div class="metric-card"><span>Monthly Visits</span><b>${formatNumber(estimate.metrics.monthlyVisits)}</b></div>
        <div class="metric-card"><span>Bounce Rate</span><b>${formatPct(estimate.metrics.bounceRate)}</b></div>
        <div class="metric-card"><span>Pages / Visit</span><b>${formatDecimal(estimate.metrics.pagesPerVisit)}</b></div>
        <div class="metric-card"><span>Global Rank</span><b>${formatNumber(estimate.metrics.globalRank)}</b></div>
      </div>
      <h2 class="section-title">Estimated Visits Over Time</h2>
      ${renderEstimateTrend(estimate.trend || [], estimateAvailable)}
      <h2 class="section-title">Estimated Sources</h2>
      ${renderTrafficSources(estimate.trafficSources || [], estimateAvailable)}
      <h2 class="section-title">Estimated Top Keywords</h2>
      ${renderTrafficPager("estimateKeyword", "estimate-keyword", "Estimated Top Keywords", estimateKeywordState, activeFilter.estimateKeywordPageSize, "这是 Similarweb / Semrush / Ahrefs / 手动估算关键词，明确不是 GSC 真实 clicks。")}
      <table class="data-table">
        <thead><tr><th>Keyword</th><th>Traffic</th><th>Volume</th><th>CPC</th></tr></thead>
        <tbody>
          ${estimateKeywordState.rows.length ? estimateKeywordState.rows.map((row) => `<tr><td>${escapeHtml(row.keyword)}</td><td>${formatNumber(row.traffic)}</td><td>${formatNumber(row.volume)}</td><td>${formatCurrency(row.cpc)}</td></tr>`).join("") : '<tr><td colspan="4">估算源没有关键词明细。</td></tr>'}
        </tbody>
      </table>
    </section>
  ` : `
    <section class="estimate-note">
      <b>Monthly Visits 暂不显示</b>
      <p>这是第三方估算指标，不是 Google 的真实点击。没有 Similarweb / Semrush / Ahrefs / 日志来源时，插件保持空白，不造数。</p>
    </section>
  `;
  return `
    ${sourceBlock}
    ${renderGscTroubleshooter(gscTroubleshooter)}
    ${renderGscSetupGuidePanel(gscGuide, dataSource, traffic, raw)}
    ${renderGscServiceAccountPanel(serviceAccount, gscGuide, traffic)}
    ${gscBlock}
    ${estimateBlock}
    <h2 class="section-title">Traffic Readiness</h2>
    <div class="check-list">
      ${gates.map(([name, ok]) => `<div class="check-row ${ok ? "good" : "warn"}"><span>${ok ? "✓" : "!"}</span><b>${escapeHtml(name)}</b><small>${escapeHtml(ok ? "已具备基础信号" : "需要处理或导入真实数据")}</small></div>`).join("")}
    </div>
    <h2 class="section-title">Traffic Opportunities</h2>
    ${renderTrafficInsightsPanel(trafficInsights, insightFilter)}
    <section class="data-banner">
      <b>真实数据规则</b>
      <p>GSC Search Analytics 可提供 clicks、impressions、CTR、position。URL Inspection 只查索引状态，不提供点击。任意竞品站如果没有 Search Console 权限，只能做第三方估算或公开页面审计，不能显示真实点击。</p>
    </section>
  `;
}

function renderGscServiceAccountPanel(readiness, guide, traffic) {
  const state = readiness || emptyGscServiceAccountReadiness();
  const serviceAccount = state.serviceAccount || {};
  const networkCheck = state.networkCheck || state.lastNetworkCheck || emptyGscNetworkCheck();
  const checks = Array.isArray(state.checks) ? state.checks : [];
  const nextActions = Array.isArray(state.nextActions) ? state.nextActions : [];
  const boundary = state.boundary || {};
  const configured = Boolean(serviceAccount.configured);
  const keyValid = serviceAccount.status === "valid_service_account_key";
  const trafficReady = Boolean(traffic && traffic.ok && traffic.available && traffic.verified);
  const statusClass = trafficReady ? "ready" : keyValid ? "warn" : "missing";
  const email = serviceAccount.clientEmail || "—";
  const project = serviceAccount.projectId || "—";
  const listCommand = serviceAccount.listSitesCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000";
  const syncCommand = serviceAccount.syncCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000";
  const sqlite = serviceAccount.recommendedDb || (guide && guide.recommendedConfig && guide.recommendedConfig.db) || "—";
  return `
    <section class="gsc-service-account-panel ${statusClass}" aria-label="GSC Service Account 后端同步诊断">
      <div class="gsc-guide-head">
        <span class="traffic-eyebrow">Service Account Backend Sync</span>
        <h2>${escapeHtml(trafficReady ? "Search Analytics 已有本机数据" : keyValid ? "Service account key 已配置，等待权限/网络/同步验证" : configured ? "Service account key 配置有问题" : "Service account key 尚未配置到 Workbench")}</h2>
        <p>这块只检查后端同步准备度，不会在浏览器里保存私钥，不会返回 access token，也不会把 key 可解析说成 GSC 已同步。</p>
        <div class="gsc-guide-actions">
          <button type="button" data-copy-gsc-service-account-readiness="true">复制 Service Account 同步清单</button>
          <button type="button" data-copy-gsc-network-diagnostic="true">复制 Google API 网络诊断包</button>
          <button type="button" data-run-gsc-live-proof="true">一键跑 GSC 证据流</button>
          <button type="button" data-run-gsc-network-check="true">检查 Google API 网络</button>
          <button type="button" data-run-gsc-service-account="list_sites">只读列出 GSC Property</button>
          <button type="button" data-run-gsc-service-account="list_sitemaps">只读列出 GSC Sitemap</button>
          <button type="button" data-run-gsc-service-account="dry_run">试运行 Search Analytics</button>
          <button type="button" data-run-gsc-service-account="sync">同步到 SQLite</button>
          <button type="button" data-create-gsc-readiness-tasks="true">生成 GSC 设置任务</button>
        </div>
      </div>
      <div class="gsc-service-account-summary">
        <div><span>Key 状态</span><b>${escapeHtml(serviceAccount.status || state.status || "not_configured")}</b></div>
        <div><span>账号邮箱</span><b>${escapeHtml(email)}</b></div>
        <div><span>Google Cloud 项目</span><b>${escapeHtml(project)}</b></div>
        <div><span>目标 property</span><b>${escapeHtml(state.property || serviceAccount.property || "—")}</b></div>
        <div><span>SQLite 入库</span><b>${escapeHtml(sqlite)}</b></div>
      </div>
      <div class="gsc-guide-grid">
        <div>
          <b>同步前置检查</b>
          ${checks.length ? checks.map((item) => `
            <div class="gsc-guide-row ${item.ok ? "good" : "warn"}">
              <span>${item.ok ? "OK" : "Need"}</span>
              <strong>${escapeHtml(item.label || item.id || "check")}</strong>
              <small>${escapeHtml(item.evidence || "—")}</small>
            </div>
          `).join("") : '<p class="muted-note">还没有拿到 service account readiness。启动 Workbench API 后刷新。</p>'}
        </div>
        <div>
          <b>下一步</b>
          ${nextActions.length ? nextActions.map((item) => `<div class="gsc-guide-action">${escapeHtml(item)}</div>`).join("") : '<p class="muted-note">当前没有额外动作。</p>'}
          <b>真实性边界</b>
          ${Object.entries(boundary).length ? Object.entries(boundary).map(([key, value]) => `<div class="gsc-guide-rule">${escapeHtml(key)}: ${value ? "yes" : "no"}</div>`).join("") : '<div class="gsc-guide-rule">不会返回私钥、access token 或 refresh token。</div>'}
        </div>
      </div>
      <form class="gsc-key-path-form" data-gsc-service-account-key-path-form="true" aria-label="保存 GSC Service Account key 文件路径">
        <label>
          <span>Service account key 文件路径</span>
          <input name="keyPath" autocomplete="off" spellcheck="false" placeholder="/secure/path/service-account.json">
        </label>
        <button type="submit">保存 key 路径并解析</button>
        <p>这里只保存本机 JSON 文件路径，不保存 JSON 内容、私钥字段、key id 字段或 token。保存成功只代表 key 文件可解析，不代表 GSC 已授权，也不代表已有 clicks。</p>
      </form>
      <details class="gsc-config-template">
        <summary>只读验证命令</summary>
        <pre>${escapeHtml(listCommand)}</pre>
      </details>
      <details class="gsc-config-template">
        <summary>同步到本机 SQLite 命令</summary>
        <pre>${escapeHtml(syncCommand)}</pre>
      </details>
      <form class="gsc-source-form" data-gsc-service-account-form="true" aria-label="GSC Service Account 同步参数">
        <label>
          <span>Property</span>
          <input name="property" value="${escapeAttr(state.property || serviceAccount.property || guide && guide.recommendedConfig && guide.recommendedConfig.property || "")}" placeholder="sc-domain:example.com">
        </label>
        <label>
          <span>SQLite</span>
          <input name="db" value="${escapeAttr(sqlite === "—" ? "" : sqlite)}" placeholder="/absolute/path/gsc.sqlite">
        </label>
        <label>
          <span>Start</span>
          <input name="start" placeholder="YYYY-MM-DD">
        </label>
        <label>
          <span>End</span>
          <input name="end" placeholder="YYYY-MM-DD">
        </label>
        <p>按钮会调用本机 Workbench 后端的固定同步脚本。key 路径只从后端环境变量读取；这里不输入、不保存私钥。</p>
      </form>
      ${renderGscNetworkCheckResult(networkCheck)}
      ${renderGscLiveProofRunResult(state.lastLiveProofRun)}
      ${state.lastRun ? renderGscServiceAccountRunResult(state.lastRun) : '<div class="gsc-guide-rule">最近运行：暂无。可以先点“只读列出 GSC Property”验证网络和权限。</div>'}
    </section>
  `;
}

function buildGscTrafficTroubleshooter(raw, traffic, dataSource, readiness) {
  const external = raw.external || {};
  const workbench = external.workbench || {};
  const state = readiness || emptyGscServiceAccountReadiness(raw);
  const serviceAccount = state.serviceAccount || {};
  const networkCheck = state.networkCheck || state.lastNetworkCheck || external.gscNetworkCheck || emptyGscNetworkCheck();
  const lastRun = state.lastRun || null;
  const lastDiagnostic = lastRun && lastRun.diagnostic || {};
  const rows = Number((dataSource && dataSource.rows) || 0);
  const trafficReady = Boolean(traffic && traffic.ok && traffic.available && traffic.verified);
  const networkKnown = networkCheck.status && networkCheck.status !== "not_run";
  const networkOk = Boolean(networkCheck.ok);
  const keyConfigured = Boolean(serviceAccount.configured);
  const keyValid = serviceAccount.status === "valid_service_account_key";
  const permissionOk = Boolean(lastRun && lastRun.ok && (lastRun.mode === "list_sites" || lastRun.mode === "list_sitemaps" || lastRun.mode === "dry_run" || lastRun.mode === "sync"));
  const sqliteReady = Boolean(dataSource && dataSource.active && rows > 0);
  const steps = [
    {
      id: "workbench",
      label: "1. 本机 Workbench",
      ok: Boolean(workbench.ok),
      status: workbench.ok ? "已连接" : "未连接",
      detail: workbench.ok ? "插件能读取本机工作台 API。" : "先启动本机 Workbench API，否则插件不能读取 GSC SQLite 或运行诊断。",
      action: workbench.ok ? "继续检查 Google API 网络。" : "启动 Workbench，然后刷新页面审计。",
      buttonHtml: '<button type="button" data-refresh-traffic-from-troubleshooter="true">刷新真实点击</button>'
    },
    {
      id: "google-network",
      label: "2. Google API 网络",
      ok: networkOk,
      status: networkKnown ? networkCheck.status : "未检查",
      detail: networkKnown ? networkCheck.diagnosis || "Google API 网络已检查。" : "还没检查 oauth2.googleapis.com 和 searchconsole.googleapis.com。",
      action: networkOk ? "继续验证 key 和 GSC property 权限。" : "点“检查 Google API 网络”；若 timeout，先修 VPN、代理、DNS 或防火墙。",
      buttonHtml: '<button type="button" data-run-gsc-network-check="true">检查 Google API 网络</button>'
    },
    {
      id: "gsc-permission",
      label: "3. Key 与 GSC 权限",
      ok: keyValid && permissionOk,
      status: keyValid ? permissionOk ? "权限已验证" : lastDiagnostic.category || "key 可解析，未验证权限" : serviceAccount.status || "not_configured",
      detail: keyValid ? `Service account: ${serviceAccount.clientEmail || "已配置"}。${permissionOk ? "最近一次只读/API 验证成功。" : "还需要 list-sites 或 dry-run 验证 property 权限。"}` : "需要在后端配置 service account key，并把邮箱加入 Search Console property。",
      action: keyValid ? "点“只读列出 GSC Property”，确认能看到目标 property。" : "配置 key 环境变量，并把 service account 邮箱加进 GSC。",
      buttonHtml: '<button type="button" data-run-gsc-service-account="list_sites">只读列出 GSC Property</button>'
    },
    {
      id: "sqlite",
      label: "4. Search Analytics 入库",
      ok: trafficReady && sqliteReady,
      status: trafficReady ? "真实点击已可用" : sqliteReady ? "SQLite 有行，等待页面刷新" : dataSource && dataSource.configured ? dataSource.status || "未入库" : "未配置",
      detail: trafficReady ? "真实 clicks / impressions / CTR / position 已从本机 Search Analytics rows 读取。" : sqliteReady ? `${rows} rows 已入库；刷新真实点击即可展示。` : "还没有 verified Search Analytics query/page rows，不能显示真实点击。",
      action: trafficReady ? "可以开始看页面级 query、全站 query 和 CTR opportunity。" : "先 dry-run，再同步到 SQLite；成功后刷新真实点击。",
      buttonHtml: trafficReady
        ? '<button type="button" data-refresh-traffic-from-troubleshooter="true">刷新真实点击</button>'
        : '<button type="button" data-run-gsc-service-account="dry_run">试运行 Search Analytics</button><button type="button" data-run-gsc-service-account="sync">同步到 SQLite</button>'
    }
  ];
  const blocked = steps.find((step) => !step.ok) || null;
  return {
    ok: trafficReady,
    blockedAt: blocked ? blocked.id : "",
    headline: trafficReady ? "真实 GSC 点击链路已闭环" : `真实 GSC 点击卡在：${blocked ? blocked.label : "未知步骤"}`,
    summary: trafficReady ? "现在可以用真实 Search Analytics 行做 CTR、排名、页面承接和任务验证。" : blocked ? blocked.action : "继续按顺序检查。",
    steps,
    boundary: "这个排障阶梯只解释为什么能或不能显示真实点击；不会把网络、key、权限或配置诊断当成 GSC traffic proof。"
  };
}

function renderGscTroubleshooter(state) {
  const steps = Array.isArray(state.steps) ? state.steps : [];
  return `
    <section class="gsc-troubleshooter ${state.ok ? "ready" : "blocked"}" aria-label="GSC 真实点击排障阶梯">
      <div class="gsc-troubleshooter-head">
        <span class="traffic-eyebrow">GSC Clicks Troubleshooter</span>
        <h2>${escapeHtml(state.headline || "真实 GSC 点击排障")}</h2>
        <p>${escapeHtml(state.summary || "按顺序检查 Workbench、Google API 网络、GSC 权限和 SQLite 入库。")}</p>
      </div>
      <div class="gsc-troubleshooter-steps">
        ${steps.map((step) => `
          <div class="gsc-troubleshooter-step ${step.ok ? "good" : step.id === state.blockedAt ? "blocked" : "pending"}">
            <span>${step.ok ? "OK" : step.id === state.blockedAt ? "BLOCKED" : "WAIT"}</span>
            <b>${escapeHtml(step.label)}</b>
            <strong>${escapeHtml(step.status || "unknown")}</strong>
            <small>${escapeHtml(step.detail || "")}</small>
            <em>${escapeHtml(step.action || "")}</em>
            <div class="gsc-troubleshooter-actions">${step.buttonHtml || ""}</div>
          </div>
        `).join("")}
      </div>
      <div class="gsc-guide-rule">${escapeHtml(state.boundary || "")}</div>
    </section>
  `;
}

function renderGscNetworkCheckResult(result) {
  const state = result || emptyGscNetworkCheck();
  const probes = Array.isArray(state.probes) ? state.probes : [];
  const hasRun = state.status && state.status !== "not_run";
  return `
    <div class="gsc-guide-grid" aria-label="Google API 网络诊断结果">
      <div>
        <b>Google API 网络诊断</b>
        <div class="gsc-guide-row ${state.ok ? "good" : hasRun ? "warn" : "warn"}">
          <span>${state.ok ? "OK" : "Need"}</span>
          <strong>${escapeHtml(hasRun ? state.status : "not_run")}</strong>
          <small>${escapeHtml(hasRun ? state.diagnosis || "网络诊断已完成。" : "先检查 oauth2.googleapis.com 和 searchconsole.googleapis.com 是否能访问。")}</small>
        </div>
        <div class="gsc-guide-rule">这个检查不使用 service account key，不换 token，不调用 Search Analytics，也不会生成 clicks。</div>
      </div>
      <div>
        <b>Endpoint</b>
        ${probes.length ? probes.map((probe) => `
          <div class="gsc-guide-rule">${escapeHtml(`${probe.ok ? "OK" : "Need"} · ${probe.endpoint || "—"} · ${probe.category || "—"} · HTTP ${probe.status == null ? "—" : probe.status} · ${probe.latencyMs == null ? "—" : `${probe.latencyMs}ms`}`)}</div>
        `).join("") : '<div class="gsc-guide-rule">还没有运行网络检查。</div>'}
      </div>
    </div>
    ${hasRun && Array.isArray(state.nextActions) && state.nextActions.length ? `<div class="audit-result-note">${escapeHtml(state.nextActions.join(" "))}</div>` : ""}
  `;
}

function renderGscLiveProofRunResult(run) {
  if (!run) {
    return '<div class="gsc-guide-rule">GSC 证据流：尚未运行。点击“一键跑 GSC 证据流”会按顺序检查 Google API 网络、key、GSC property 和 Search Analytics dry-run。</div>';
  }
  const steps = Array.isArray(run.steps) ? run.steps : [];
  return `
    <div class="gsc-live-proof ${run.ok ? "ready" : "blocked"}" aria-label="GSC Service Account 一键证据流结果">
      <div class="gsc-guide-head">
        <span class="traffic-eyebrow">GSC Live Proof Run</span>
        <h2>${escapeHtml(run.ok ? run.didSync ? "GSC 已同步到 SQLite" : "GSC 已验证到 dry-run" : `GSC 证据流卡在 ${run.blockedAt || "未知步骤"}`)}</h2>
        <p>${escapeHtml(run.summary || "这个流程只产出可追踪证据，不会编造 clicks。默认不写 SQLite。")}</p>
      </div>
      <div class="gsc-live-proof-steps">
        ${steps.map((step) => `
          <div class="gsc-live-proof-step ${step.ok ? "good" : "blocked"}">
            <span>${step.ok ? "OK" : "BLOCKED"}</span>
            <b>${escapeHtml(step.label || step.id || "step")}</b>
            <strong>${escapeHtml(step.status || "unknown")}</strong>
            <small>${escapeHtml(step.evidence || "—")}</small>
            <em>${escapeHtml(step.nextAction || "")}</em>
          </div>
        `).join("")}
      </div>
      <div class="gsc-guide-rule">${escapeHtml(`Proof level: ${run.proofLevel || "diagnostic"} · Rows: ${formatNumber(run.rowCount || 0)} · SQLite write: ${run.didSync ? "yes" : "no"}`)}</div>
      ${(run.nextActions || []).map((item) => `<div class="gsc-guide-action">${escapeHtml(item)}</div>`).join("")}
      <div class="gsc-guide-rule">边界：不会返回 private key、key path、access token、refresh token、cookie、client secret；dry-run 通过也不等于已经显示真实 clicks。</div>
    </div>
  `;
}

function renderGscServiceAccountRunResult(run) {
  const diagnostic = run.diagnostic || {};
  const context = diagnostic.context || {};
  const summary = run.summary || {};
  const rows = summary.rowCount != null ? summary.rowCount : run.rowCount;
  const gscSitemaps = Array.isArray(run.sitemaps) ? run.sitemaps : [];
  return `
    <div class="gsc-guide-grid" aria-label="GSC Service Account 最近运行结果">
      <div>
        <b>最近运行结果</b>
        <div class="gsc-guide-row ${run.ok ? "good" : "warn"}">
          <span>${run.ok ? "OK" : "Need"}</span>
          <strong>${escapeHtml(run.mode || "unknown")}</strong>
          <small>${escapeHtml(run.ok ? "运行成功" : run.error || diagnostic.category || "运行失败")}</small>
        </div>
        <div class="gsc-guide-rule">${escapeHtml(`Rows: ${rows == null ? "—" : formatNumber(rows)} · Property: ${run.property || "—"}`)}</div>
      </div>
      <div>
        <b>诊断</b>
        <div class="gsc-guide-rule">${escapeHtml(`Stage: ${diagnostic.stage || "—"}`)}</div>
        <div class="gsc-guide-rule">${escapeHtml(`Category: ${diagnostic.category || "—"}`)}</div>
        <div class="gsc-guide-rule">${escapeHtml(`Endpoint: ${diagnostic.endpoint || "—"}`)}</div>
        <div class="gsc-guide-rule">${escapeHtml(`Key parsed: ${context.keyParsed ? "yes" : "—"} · Account: ${context.serviceAccount || run.serviceAccount || "—"}`)}</div>
        <div class="gsc-guide-rule">${escapeHtml(`Project: ${context.projectId || "—"} · Diagnostic mode: ${context.mode || run.mode || "—"}`)}</div>
        <div class="gsc-guide-rule">最近运行会保存为安全诊断快照；它不是 GSC traffic proof。</div>
      </div>
    </div>
    ${gscSitemaps.length ? `
      <div class="audit-result-note">${escapeHtml(`GSC Sitemap 只读结果：${gscSitemaps.length} 个 sitemap，submitted=${formatNumber(summary.totalSubmitted || 0)}，indexed=${summary.totalIndexed == null ? "—" : formatNumber(summary.totalIndexed || 0)}，errors=${formatNumber(summary.totalErrors || 0)}，warnings=${formatNumber(summary.totalWarnings || 0)}。这是 Search Console sitemap 状态，不是 Search Analytics clicks。`)}</div>
      <table class="data-table">
        <thead><tr><th>Path</th><th>Submitted</th><th>Indexed</th><th>Errors</th><th>Warnings</th><th>Last downloaded</th></tr></thead>
        <tbody>
          ${gscSitemaps.slice(0, 12).map((row) => {
            const contents = Array.isArray(row.contents) ? row.contents : [];
            const submitted = contents.reduce((sum, item) => sum + Number(item.submitted || 0), 0);
            const indexedValues = contents.map((item) => item.indexed).filter((value) => value != null);
            const indexed = indexedValues.length ? indexedValues.reduce((sum, value) => sum + Number(value || 0), 0) : null;
            return `
              <tr>
                <td>${escapeHtml(shortUrl(row.path || ""))}</td>
                <td>${escapeHtml(formatNumber(submitted))}</td>
                <td>${escapeHtml(indexed == null ? "—" : formatNumber(indexed))}</td>
                <td>${escapeHtml(formatNumber(row.errors || 0))}</td>
                <td>${escapeHtml(formatNumber(row.warnings || 0))}</td>
                <td>${escapeHtml(row.lastDownloaded || "—")}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    ` : ""}
  `;
}

function renderGscSetupGuidePanel(guide, dataSource, traffic, raw) {
  const sourceReady = Boolean(dataSource && dataSource.active);
  const trafficReady = Boolean(traffic && traffic.ok && traffic.available && traffic.verified);
  const checks = Array.isArray(guide.checks) ? guide.checks : [];
  const nextActions = Array.isArray(guide.nextActions) ? guide.nextActions : [];
  const integrity = Array.isArray(guide.integrity) ? guide.integrity : [];
  const recommendedConfig = guide.recommendedConfig || emptyGscSetupGuide(raw).recommendedConfig;
  return `
    <section class="gsc-setup-guide ${trafficReady ? "ready" : sourceReady ? "warn" : "missing"}" aria-label="GSC 连接向导">
      <div class="gsc-guide-head">
        <span class="traffic-eyebrow">GSC Connection Guide</span>
        <h2>${escapeHtml(trafficReady ? "真实点击已接入" : "真实点击连接向导")}</h2>
        <p>${escapeHtml(trafficReady ? "这个域名已经有可验证的 Search Analytics 快照。" : "这里直接告诉你为什么现在不能显示 clicks / impressions / CTR / position，以及下一步该做什么。")}</p>
        <div class="gsc-guide-actions">
          <button type="button" data-copy-gsc-checklist="true">复制 GSC 执行清单</button>
          <button type="button" data-copy-gsc-config="true">复制配置 JSON</button>
          <button type="button" data-copy-gsc-oauth-readiness="true">复制 OAuth 安全接入包</button>
          <button type="button" data-start-gsc-oauth="true">生成 OAuth 授权链接</button>
        </div>
      </div>
      <form class="gsc-source-form" data-gsc-source-form="true" aria-label="保存本机 GSC 数据源配置">
        <label>
          <span>Host</span>
          <input name="host" value="${escapeAttr(recommendedConfig.host || raw.host || "")}" autocomplete="off">
        </label>
        <label>
          <span>GSC property</span>
          <input name="property" value="${escapeAttr(recommendedConfig.property || "")}" autocomplete="off">
        </label>
        <label>
          <span>本机 SQLite 路径</span>
          <input name="db" value="${escapeAttr(recommendedConfig.db || "")}" autocomplete="off">
        </label>
        <label>
          <span>Source label</span>
          <input name="sourceLabel" value="${escapeAttr(recommendedConfig.sourceLabel || "GSC Search Analytics · local SQLite")}" autocomplete="off">
        </label>
        <button type="submit">保存并重新诊断</button>
        <p>只保存 host/property/db/source label；不要粘贴 Google OAuth token、cookie 或 client secret。保存配置不等于已有 clicks，SQLite 文件和 Search Analytics 行数会单独检查。</p>
      </form>
      <div class="gsc-guide-grid">
        <div>
          <b>诊断检查</b>
          ${checks.length ? checks.map((item) => `
            <div class="gsc-guide-row ${item.ok ? "good" : "warn"}">
              <span>${item.ok ? "OK" : "Need"}</span>
              <strong>${escapeHtml(item.label || item.id || "check")}</strong>
              <small>${escapeHtml(item.evidence || "—")}</small>
            </div>
          `).join("") : '<p class="muted-note">还没有拿到诊断。点击“连接本机 GSC”刷新。</p>'}
        </div>
        <div>
          <b>下一步</b>
          ${nextActions.length ? nextActions.map((item) => `<div class="gsc-guide-action">${escapeHtml(item)}</div>`).join("") : '<p class="muted-note">当前没有额外动作。</p>'}
          <b>真实性边界</b>
          ${(integrity.length ? integrity : ["不会执行 Google OAuth。", "不会编造 clicks、impressions、CTR 或 position。"]).map((item) => `<div class="gsc-guide-rule">${escapeHtml(item)}</div>`).join("")}
        </div>
      </div>
      <details class="gsc-config-template">
        <summary>配置模板</summary>
        <pre>${escapeHtml(JSON.stringify(recommendedConfig, null, 2))}</pre>
      </details>
    </section>
  `;
}

function renderTrafficPager(idPrefix, dataPrefix, label, pageState, pageSize, note) {
  if (!pageState || pageState.total <= pageSize && pageState.totalPages <= 1) {
    return `<div class="audit-result-note">${escapeHtml(`${label}: ${formatNumber(pageState ? pageState.total : 0)} rows. ${note}`)}</div>`;
  }
  return renderPanelPaginationControls(idPrefix, dataPrefix, label, { pageSize }, pageState.total, pageState.page, pageState.totalPages, note);
}

function renderTrafficInsightsPanel(insightState, filter = trafficInsightsFilter) {
  const allInsights = insightState && Array.isArray(insightState.insights) ? insightState.insights : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allInsights, activeFilter.page, activeFilter.pageSize);
  const insights = pageState.rows;
  const summary = insightState && insightState.summary ? insightState.summary : {};
  if (!allInsights.length) {
    return `
      <section class="estimate-note">
        <b>暂无可验证流量机会</b>
        <p>只有导入或读取到真实 GSC Search Analytics query/page 行后，才会计算 CTR 机会、排名机会和关键词蚕食风险。这里不会使用估算访问量造机会。</p>
      </section>
    `;
  }
  return `
    <section class="source-status-card active">
      <div class="source-status-head">
        <span class="traffic-eyebrow">Verified GSC Strategy</span>
        <b>${escapeHtml(`${insightState.insightCount || insights.length} traffic opportunities`)}</b>
        <small>${escapeHtml(`Lost-click estimate: ${summary.estimatedLostClicksStatus || "not_estimated"}. Verified Search Analytics rows support observations; the generic CTR prior is not a click forecast.`)}</small>
      </div>
      <div class="source-facts">
        <div><span>CTR review</span><b>${formatNumber((summary.typeCounts && summary.typeCounts.ctr_prior_review) || 0)}</b></div>
        <div><span>Rank review</span><b>${formatNumber((summary.typeCounts && summary.typeCounts.ranking_observation) || 0)}</b></div>
        <div><span>Ownership</span><b>${formatNumber((summary.typeCounts && summary.typeCounts.multi_page_ownership_review) || 0)}</b></div>
        <div><span>P1</span><b>${formatNumber((summary.priorityCounts && summary.priorityCounts.P1) || 0)}</b></div>
      </div>
    </section>
    ${renderPanelPaginationControls("trafficInsights", "traffic-insights", "Traffic Opportunities", activeFilter, allInsights.length, pageState.page, pageState.totalPages, "机会列表来自 verified GSC rows，可分页读完全部行；创建任务后仍需 14/28 天 Search Analytics 复查才能 Verified。")}
    <table class="data-table">
      <thead><tr><th>Type</th><th>Keyword</th><th>Impr.</th><th>CTR</th><th>Task</th></tr></thead>
      <tbody>
        ${insights.map((item) => `<tr><td>${escapeHtml(item.type || "")}</td><td>${escapeHtml(item.query || "")}</td><td>${formatNumber(item.impressions)}</td><td>${formatPct(item.ctr)}</td><td>${escapeHtml(item.action || "")}</td></tr>`).join("")}
      </tbody>
    </table>
  `;
}

function buildTrafficDiagnosis(raw, traffic) {
  const host = raw.host || safeHostname(raw.url);
  if (traffic.status === "未连接" || traffic.status === "超时") {
    return {
      message: "本地 workbench API 没连上，所以插件现在不能读取本机 GSC SQLite。先启动本地服务，再点刷新真实点击。",
      steps: [
        { title: "启动工作台", text: "运行 SEO_COPILOT_PORT=4312 node workbench-api.mjs。" },
        { title: "再刷新", text: "服务启动后点“刷新真实点击”，插件会重新读取数据。" }
      ]
    };
  }
  if (traffic.status === "no_verified_gsc_source") {
    return {
      message: `${host} 没有配置 Search Console / GA4 / 服务端日志数据源，所以不能显示真实点击。`,
      steps: [
        { title: "有权限的网站", text: "把 GSC Search Analytics 拉到本机 SQLite，并在 gsc-sources.json 加上这个域名。" },
        { title: "竞品或无权限网站", text: "只能做公开 SEO 审计或第三方估算，不能显示真实 clicks。" }
      ]
    };
  }
  if (traffic.status === "local_gsc_query_failed" || traffic.status === "missing_local_gsc_db") {
    return {
      message: "已经找到数据源配置，但本机 SQLite 不存在或读取失败。",
      steps: [
        { title: "检查路径", text: traffic.reason || "确认 gsc-sources.json 里的 db 文件真实存在。" },
        { title: "重新拉取", text: "重新执行该站点的 GSC Search Analytics 同步任务。" }
      ]
    };
  }
  return {
    message: "这个域名当前没有可验证的真实点击快照。插件不会用 0 或估算访问量冒充真实点击。",
    steps: [
      { title: "接入 GSC", text: "用 Search Analytics API 拉取 clicks / impressions / CTR / position。" },
      { title: "保留边界", text: "Monthly Visits 是估算指标，有来源才显示。" }
    ]
  };
}

function renderDataSourceCard(source, raw, traffic) {
  const status = source.active ? "active" : source.configured ? "warn" : "missing";
  const host = source.host || raw.host || safeHostname(raw.url);
  const searchRange = formatDateRange(source.searchDateRange || traffic.dateRange);
  const facts = [
    ["域名", host || "未知"],
    ["数据源", source.configured ? source.sourceLabel || source.type : "未配置"],
    ["GSC 属性", source.property || "未配置"],
    ["本机 SQLite", source.db ? shortPath(source.db) : "未配置"],
    ["最新同步", source.latestCapturedAt ? shortDateTime(source.latestCapturedAt) : "无"],
    ["搜索日期", searchRange || "未知"],
    ["行数", source.rows ? formatNumber(source.rows) : "0"],
    ["维度", source.dimensions && source.dimensions.length ? source.dimensions.join(", ") : "未知"]
  ];
  return `
    <section class="source-status-card ${status}">
      <div class="source-status-head">
        <span class="traffic-eyebrow">Data Source</span>
        <b>${escapeHtml(source.active ? "真实数据源已就绪" : source.configured ? "数据源配置异常" : "这个域名还没接入真实数据源")}</b>
        <small>${escapeHtml(source.active ? "插件正在读取本机 Search Analytics 快照。" : source.reason || traffic.reason || "需要配置 Search Console / GA4 / 服务端日志。")}</small>
      </div>
      <div class="source-facts">
        ${facts.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><b title="${escapeAttr(value)}">${escapeHtml(value)}</b></div>`).join("")}
      </div>
    </section>
  `;
}

function renderMetric(label, value, primary = false) {
  const text = typeof value === "number" ? formatNumber(value) : value;
  return `<div class="metric-card ${primary ? "primary" : ""}"><span>${escapeHtml(label)}</span><b>${escapeHtml(text)}</b></div>`;
}

function renderGscQueryTable(rows, emptyText) {
  return `
    <table class="data-table">
      <thead><tr><th>Keyword</th><th>Clicks</th><th>Impr.</th><th>CTR</th><th>Pos.</th></tr></thead>
      <tbody>
        ${rows.length ? rows.map((row) => `<tr><td>${escapeHtml(row.query || row.keyword || "(not set)")}</td><td>${formatNumber(row.clicks)}</td><td>${formatNumber(row.impressions)}</td><td>${formatPct(row.ctr)}</td><td>${formatDecimal(row.position)}</td></tr>`).join("") : `<tr><td colspan="5">${escapeHtml(emptyText)}</td></tr>`}
      </tbody>
    </table>
  `;
}

function renderGscPageTable(rows, emptyText) {
  return `
    <table class="data-table">
      <thead><tr><th>Page</th><th>Clicks</th><th>Impr.</th><th>CTR</th><th>Pos.</th></tr></thead>
      <tbody>
        ${rows.length ? rows.map((row) => `<tr><td>${escapeHtml(shortUrl(row.page || row.url || ""))}</td><td>${formatNumber(row.clicks)}</td><td>${formatNumber(row.impressions)}</td><td>${formatPct(row.ctr)}</td><td>${formatDecimal(row.position)}</td></tr>`).join("") : `<tr><td colspan="5">${escapeHtml(emptyText)}</td></tr>`}
      </tbody>
    </table>
  `;
}

function renderTrafficTrend(trend, available) {
  const points = available && trend.length ? trend : [
    { date: "No data", clicks: 0, impressions: 0 },
    { date: "Import CSV", clicks: 0, impressions: 0 },
    { date: "Then refresh", clicks: 0, impressions: 0 }
  ];
  const max = Math.max(...points.map((p) => p.clicks), 1);
  const bars = points.map((p) => {
    const height = Math.max(4, Math.round((p.clicks / max) * 90));
    return `<div class="trend-bar"><i style="height:${height}px"></i><b>${formatNumber(p.clicks)}</b><span>${escapeHtml(shortDate(p.date))}</span></div>`;
  }).join("");
  return `<div class="trend-chart ${available ? "" : "empty-trend"}">${bars}</div>`;
}

function renderEstimateTrend(trend, available) {
  const points = available && trend.length ? trend : [
    { date: "No data", visits: 0 },
    { date: "Import CSV", visits: 0 },
    { date: "Then refresh", visits: 0 }
  ];
  const max = Math.max(...points.map((p) => p.visits), 1);
  const bars = points.map((p) => {
    const height = Math.max(4, Math.round((p.visits / max) * 90));
    return `<div class="trend-bar"><i style="height:${height}px"></i><b>${formatNumber(p.visits)}</b><span>${escapeHtml(shortDate(p.date))}</span></div>`;
  }).join("");
  return `<div class="trend-chart ${available ? "" : "empty-trend"}">${bars}</div>`;
}

function renderTrafficSources(sources, available) {
  const rows = available && sources.length ? sources : [
    { source: "Direct", share: 0 },
    { source: "Search", share: 0 },
    { source: "Referrals", share: 0 },
    { source: "Social", share: 0 },
    { source: "Display Ads", share: 0 },
    { source: "Mail", share: 0 },
    { source: "Other", share: 0 }
  ];
  return `
    <div class="source-list ${available ? "" : "empty-trend"}">
      ${rows.map((row) => `<div class="source-row"><span>${escapeHtml(row.source)}</span><b>${formatPct(row.share)}</b><i><em style="width:${Math.max(2, Math.round((row.share || 0) * 100))}%"></em></i></div>`).join("")}
    </div>
  `;
}

function renderDensityPanel(audit) {
  const terms = audit.raw.topTerms || [];
  const rows = terms.length
    ? terms.map((term) => `
      <tr>
        <td>${escapeHtml(term.term)}</td>
        <td>${escapeHtml(term.count)}</td>
        <td>${escapeHtml(term.density)}%</td>
      </tr>
    `).join("")
    : '<tr><td colspan="3">正文太少，无法提取可靠词频。</td></tr>';
  return `
    <section class="data-banner">
      <b>当前页正文词频</b>
      <p>这是从浏览器可见正文提取的页面级词频，不等于关键词排名，也不等于搜索量。</p>
    </section>
    <table class="data-table">
      <thead><tr><th>Term</th><th>Count</th><th>Density</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderHeadingsPanel(audit) {
  const headings = audit.raw.headings;
  return `
    <div class="kpi-grid compact">
      <div class="kpi observed"><b>${audit.raw.h1Count}</b><span>H1 observed</span></div>
      <div class="kpi"><b>${headings.filter((h) => h.tag === "H2").length}</b><span>H2</span></div>
      <div class="kpi"><b>${headings.length}</b><span>Total</span></div>
    </div>
    <div class="row-list">
      ${headings.length ? headings.map((h) => `<div class="row-card"><b>${escapeHtml(h.tag)}</b><span>${escapeHtml(h.text || "(空标题)")}</span></div>`).join("") : '<div class="empty">页面里没有 H 标签。先结合可见标题、读屏路径和页面角色人工评审。</div>'}
    </div>
  `;
}

function renderImagesPanel(audit) {
  const images = audit.raw.images.sample;
  return `
    <div class="kpi-grid compact">
      <div class="kpi"><b>${audit.raw.images.total}</b><span>Images</span></div>
      <div class="kpi ${audit.raw.images.missingAlt ? "warn" : "good"}"><b>${audit.raw.images.missingAlt}</b><span>Missing alt</span></div>
      <div class="kpi ${audit.raw.images.missingSize ? "warn" : "good"}"><b>${audit.raw.images.missingSize}</b><span>Missing size</span></div>
    </div>
    <div class="row-list">
      ${images.length ? images.map((img) => `<div class="row-card"><b>${img.alt ? "有 alt" : "缺 alt"}${!img.width || !img.height ? " · 缺尺寸" : ""}</b><span>${escapeHtml(img.alt || "这张图没有说明文字")}</span><small>${escapeHtml(img.src)}</small></div>`).join("") : '<div class="empty">初始页面里没有发现图片。</div>'}
    </div>
  `;
}

function renderLinksPanel(audit) {
  const links = audit.raw.links.sample;
  return `
    <div class="kpi-grid compact">
      <div class="kpi"><b>${audit.raw.links.total}</b><span>Total</span></div>
      <div class="kpi"><b>${audit.raw.links.internal}</b><span>Internal</span></div>
      <div class="kpi"><b>${audit.raw.links.external}</b><span>External</span></div>
      <div class="kpi ${audit.raw.links.nofollow ? "warn" : "good"}"><b>${audit.raw.links.nofollow}</b><span>Nofollow</span></div>
    </div>
    <div class="row-list">
      ${links.length ? links.map((l) => `<div class="row-card"><b>${l.internal ? "站内链接" : "外部链接"}${l.nofollow ? " · nofollow" : ""}${l.target === "_blank" && !l.noopener ? " · 缺 noopener" : ""}</b><span>${escapeHtml(l.text || "(没有锚文本)")}</span><small>${escapeHtml(l.href)}</small></div>`).join("") : '<div class="empty">初始页面里没有发现链接。小白理解：Google 不容易顺着这个页面发现其他页面。</div>'}
    </div>
  `;
}

function renderSocialPanel(audit) {
  const s = audit.raw.social;
  const rows = [
    ["og:title", s.ogTitle],
    ["og:description", s.ogDescription],
    ["og:image", s.ogImage],
    ["twitter:card", s.twitterCard]
  ];
  return `
    <section class="data-banner">
      <b>社交卡片</b>
      <p>影响分享点击和品牌展示，不直接等于 Google 排名。</p>
    </section>
    <div class="row-list">
      ${rows.map(([name, value]) => `<div class="row-card"><b>${escapeHtml(name)}</b><span>${escapeHtml(value || "缺失")}</span></div>`).join("")}
    </div>
  `;
}

function renderHreflangsPanel(audit) {
  const h = audit.raw.hreflang;
  return `
    <div class="kpi-grid compact">
      <div class="kpi"><b>${h.total}</b><span>Alternates</span></div>
      <div class="kpi ${h.missingLang ? "warn" : "good"}"><b>${h.missingLang}</b><span>Missing lang</span></div>
      <div class="kpi ${h.missingHref ? "warn" : "good"}"><b>${h.missingHref}</b><span>Missing href</span></div>
    </div>
    <div class="row-list">
      ${h.items.length ? h.items.map((item) => `<div class="row-card"><b>${escapeHtml(item.lang || "缺 hreflang")}</b><span>${escapeHtml(item.href || "缺 href")}</span></div>`).join("") : '<div class="empty">没有发现 hreflang。单语言站可以忽略，多语言站要补。</div>'}
    </div>
  `;
}

function renderStructuredPanel(audit) {
  const schema = audit.raw.schema;
  return `
    <div class="kpi-grid compact">
      <div class="kpi ${schema.total ? "good" : "warn"}"><b>${schema.total}</b><span>JSON-LD</span></div>
      <div class="kpi ${schema.invalid ? "bad" : "good"}"><b>${schema.invalid}</b><span>Invalid</span></div>
      <div class="kpi"><b>${schema.types.length}</b><span>Types</span></div>
    </div>
    <div class="row-list">
      ${schema.types.length ? schema.types.map((t) => `<div class="row-card"><b>Schema 类型</b><span>${escapeHtml(t)}</span></div>`).join("") : '<div class="empty">没有发现 JSON-LD Schema。小白理解：Google 少了一份结构化说明书。</div>'}
    </div>
    <div class="toolbar single">
      <a class="button-link" href="https://validator.schema.org/#url=${encodeURIComponent(audit.url)}" target="_blank" rel="noopener noreferrer">打开 Schema Validator</a>
    </div>
  `;
}

function renderGeoPanel(audit) {
  const geo = audit.raw.geo || buildGeoAudit(audit.raw);
  const visibility = audit.raw.external.aiVisibility || emptyAiVisibilityState();
  const mentionRate = visibility.summary && visibility.summary.observedMentions ? visibility.summary.mentionRate : null;
  const signals = geo.signals || [];
  const reviewQuestions = Array.isArray(geo.reviewQuestions) ? geo.reviewQuestions : [];
  const researchCandidatePrompts = Array.isArray(geo.researchCandidatePrompts) ? geo.researchCandidatePrompts : [];
  const entityAuditItems = geo.entityAudit && Array.isArray(geo.entityAudit.items) ? geo.entityAudit.items : [];
  const observedSignals = signals.filter((item) => item.status === "observed").length;
  const reviewSignals = signals.filter((item) => item.status === "manual_review").length;
  const needsDataSignals = signals.filter((item) => item.status === "needs_data").length;
  return `
    <section class="geo-hero warn">
      <div>
        <span class="traffic-eyebrow">Answer Extractability Review</span>
        <h2>逐项页面观察，需要人工判断</h2>
        <p>${escapeHtml(geo.summary)}</p>
      </div>
      <strong>${escapeHtml(signals.length)}</strong>
    </section>
    <div class="traffic-metrics compact">
      <div class="metric-card primary"><span>Observed signals</span><b>${observedSignals}</b></div>
      <div class="metric-card"><span>Manual review</span><b>${reviewSignals}</b></div>
      <div class="metric-card"><span>Needs data</span><b>${needsDataSignals}</b></div>
      <div class="metric-card"><span>AI Mentions</span><b>${mentionRate == null ? "—" : formatPct(mentionRate)}</b></div>
    </div>
    <div class="audit-result-note">这些是 DOM/metadata 的 local_heuristic 观察，不是 Google 规则、AI readiness 分数、citation 概率或排名证据。没有真实 prompt observation 时，AI 提及与 owned citation 保持未知。</div>
    <h2 class="section-title">Extractability Signals</h2>
    <div class="row-list">
      ${signals.map((item) => `<div class="check-row ${item.status === "observed" ? "good" : "warn"}"><span>${item.status === "observed" ? "✓" : "!"}</span><b>${escapeHtml(item.label)}</b><small>${escapeHtml(`${item.status}: ${item.evidence}`)}</small></div>`).join("")}
    </div>
    <h2 class="section-title">Entity / Brand Audit</h2>
    <div class="row-list">
      ${entityAuditItems.map((item) => `<div class="check-row ${item.ok ? "good" : "warn"}"><span>${item.ok ? "✓" : "!"}</span><b>${escapeHtml(item.label)}</b><small>${escapeHtml(item.evidence)}</small></div>`).join("")}
    </div>
    <h2 class="section-title">Manual Review Questions</h2>
    <div class="row-list">
      ${reviewQuestions.length ? reviewQuestions.map((question) => `<div class="row-card"><b>${escapeHtml(question)}</b><span>先验证页面类型、搜索意图和用户体验；任何可见改动只能 propose，并需 UX Guard 与人工批准。</span></div>`).join("") : '<div class="empty">没有由当前观察触发的人工复核问题；这不证明 AI citation 或排名表现良好。</div>'}
    </div>
    <h2 class="section-title">Research Candidate Prompts</h2>
    <div class="row-list">
      ${researchCandidatePrompts.map((item) => `<div class="row-card"><b>${escapeHtml(item.prompt)}</b><span>${escapeHtml(item.researchQuestion)}</span><small>${escapeHtml(`${item.targetUrl} · candidate only · not observed`)}</small></div>`).join("")}
    </div>
    <h2 class="section-title">AI Visibility</h2>
    ${renderAiVisibilitySummary(visibility, geoObservationFilter)}
  `;
}

function renderAiVisibilitySummary(visibility, filter = geoObservationFilter) {
  const observations = visibility.observations || [];
  const observationCollection = visibility.collections && visibility.collections.observations || visibility.collection || null;
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(observations, activeFilter.page, activeFilter.pageSize);
  const visibleObservations = pageState.rows;
  return `
    <section class="source-status-card ${observations.length ? "active" : "missing"}">
      <div class="source-status-head">
        <span class="traffic-eyebrow">Prompt Tracking</span>
        <b>${escapeHtml(observations.length ? `${observations.length} AI observations returned` : "No AI observations yet")}</b>
        <small>${escapeHtml(observations.length ? aiCollectionDisclosure(observationCollection, observations.length, "observations") : "Import the AI Visibility CSV to start prompt monitoring.")}</small>
      </div>
      <div class="source-facts">
        <div><span>Prompts</span><b>${formatNumber(visibility.summary ? visibility.summary.total : 0)}</b></div>
        <div><span>Alphane mentions</span><b>${formatNumber(visibility.summary ? visibility.summary.mentions : 0)}</b></div>
        <div><span>Mention rate</span><b>${visibility.summary && visibility.summary.observedMentions ? formatPct(visibility.summary.mentionRate) : "—"}</b></div>
        <div><span>Citations</span><b>${formatNumber(visibility.summary ? visibility.summary.citationCount : 0)}</b></div>
      </div>
    </section>
    ${observations.length ? renderPanelPaginationControls("geoObservation", "geo-observation", "AI Visibility observations", activeFilter, observations.length, pageState.page, pageState.totalPages, `${aiCollectionDisclosure(observationCollection, observations.length, "observations")} mention/citation 只来自导入 CSV 或工作台 API。`) : ""}
    <table class="data-table">
      <thead><tr><th>Prompt</th><th>Platform</th><th>Brand</th><th>Competitors</th></tr></thead>
      <tbody>
        ${observations.length ? visibleObservations.map((row) => `<tr><td>${escapeHtml(row.prompt)}</td><td>${escapeHtml(row.platform)}</td><td>${escapeHtml(aiMentionLabel(row.mentionedBrand))}</td><td>${escapeHtml((row.competitorsMentioned || []).join(", ") || "-")}</td></tr>`).join("") : '<tr><td colspan="4">暂无 AI prompt 观察。先导入 CSV 或通过工作台 API 写入。</td></tr>'}
      </tbody>
    </table>
  `;
}

function aiCollectionDisclosure(collection, returnedCount, label) {
  const hasReturned = Boolean(collection) && collection.returnedCount != null && collection.returnedCount !== "" && Number.isFinite(Number(collection.returnedCount));
  const hasTotal = Boolean(collection) && collection.totalEligible != null && collection.totalEligible !== "" && Number.isFinite(Number(collection.totalEligible));
  const returned = hasReturned ? Number(collection.returnedCount) : Number(returnedCount || 0);
  const total = hasTotal ? Number(collection.totalEligible) : null;
  if (total == null) return `当前返回 ${returned} 条 ${label}，总数未知。`;
  if (collection && collection.truncated === true) return `当前返回 ${returned}/${total} 条 ${label}；这是截断窗口，未返回部分不能被解释为不存在。`;
  return `当前返回全部 ${total} 条 ${label}。`;
}

function renderClosurePanel(audit) {
  const rows = buildClosureChecklist(audit);
  return `
    <h2 class="section-title">Closure Checklist</h2>
    <div class="check-list">
      ${rows.map((item) => `<div class="check-row ${item.ok ? "good" : "warn"}"><span>${item.ok ? "✓" : "!"}</span><b>${escapeHtml(item.item)}</b><small>${escapeHtml(item.evidence)}</small></div>`).join("")}
    </div>
  `;
}

function buildGeoAudit(raw) {
  const text = `${raw.title} ${raw.description} ${(raw.headings || []).map((h) => h.text).join(" ")} ${(raw.topTerms || []).map((t) => t.term).join(" ")}`.toLowerCase();
  const schemaTypes = (raw.schema && raw.schema.types || []).map((type) => String(type).toLowerCase());
  const headings = raw.headings || [];
  const hasQuestionHeading = headings.some((h) => /\?|what|how|why|best|compare|faq|常见|什么|如何|怎么|区别|替代/i.test(h.text || ""));
  const hasSummaryCandidate = Boolean(raw.description && raw.description.trim());
  const hasFaq = schemaTypes.includes("faqpage") || /faq|frequently asked|常见问题|问答|问题/.test(text) || headings.filter((h) => /\?|吗|什么|如何|怎么|why|what|how/i.test(h.text || "")).length >= 3;
  const hasComparison = /vs|versus|alternative|alternatives|compare|comparison|替代|对比|区别/.test(text) || headings.some((h) => /vs|alternative|替代|对比|区别/i.test(h.text || ""));
  const hasEvidence = /case|example|template|updated|last updated|data|study|示例|案例|模板|更新|数据|截图/.test(text);
  const hasEntity = ALPHANE_GEO_PROFILE.brandTerms.some((term) => text.includes(term)) || raw.host && normalizeHost(raw.host) === ALPHANE_GEO_PROFILE.host;
  const hasSoftwareSchema = schemaTypes.includes("softwareapplication");
  const hasOrgSchema = schemaTypes.includes("organization");
  const hasArticleSchema = schemaTypes.includes("article") || schemaTypes.includes("blogposting");
  const rawHtmlAvailable = Boolean(raw.external && raw.external.rawHtml && raw.external.rawHtml.checked && raw.external.rawHtml.ok);
  const crawlObserved = raw.external && raw.external.robots && raw.external.robots.ok
    && raw.external.rawHtml && raw.external.rawHtml.ok
    ? !(raw.hasNoindex || raw.external.rawHtml.xRobotsNoindex || raw.external.robots.blocksCurrent)
    : null;
  const signals = [
    { id: "summary_candidate", label: "Summary candidate", status: hasSummaryCandidate ? "observed" : "manual_review", evidence: hasSummaryCandidate ? "A meta description is present; verify whether visible copy actually answers the user task." : "No summary candidate was observed in the available metadata." },
    { id: "question_structure", label: "Question-oriented structure", status: hasQuestionHeading ? "observed" : "manual_review", evidence: hasQuestionHeading ? "A question-oriented heading was observed." : "No question-oriented heading was observed; this may be not_applicable for the page role." },
    { id: "faq_presence", label: "FAQ or Q&A presence", status: hasFaq ? "observed" : "manual_review", evidence: hasFaq ? "Question wording or FAQPage markup was observed. Check visible usefulness. Google has retired FAQ rich results." : "FAQ was not observed; absence is not an SEO or citation defect by itself." },
    { id: "comparison_presence", label: "Comparison structure", status: hasComparison ? "observed" : "manual_review", evidence: hasComparison ? "Comparison wording was observed." : "Comparison structure was not observed; verify search intent before proposing one." },
    { id: "source_example_cues", label: "Source/example cues", status: hasEvidence ? "observed" : "manual_review", evidence: hasEvidence ? "Example/data/update wording was observed; source truth and citation accuracy remain unverified." : "No source/example cue was observed in the sampled text." },
    { id: "entity_cues", label: "Brand/entity cues", status: hasEntity ? "observed" : "manual_review", evidence: hasEntity ? "A configured brand term or owned host match was observed." : "Configured brand cues were not observed in the sampled fields." },
    { id: "schema_parse", label: "Structured data parse", status: raw.schema && raw.schema.invalid ? "manual_review" : raw.schema && raw.schema.total ? "observed" : "manual_review", evidence: raw.schema && raw.schema.invalid ? `${raw.schema.invalid} JSON-LD block(s) did not parse.` : raw.schema && raw.schema.total ? `${raw.schema.total} JSON-LD block(s) parsed; applicability and visible-content consistency are not proven.` : "No JSON-LD was observed; schema may be not_applicable." },
    { id: "crawl_access", label: "Observed crawl/index access", status: crawlObserved == null ? "needs_data" : crawlObserved ? "observed" : "manual_review", evidence: crawlObserved == null ? "Robots/header evidence was not available." : crawlObserved ? "The checked robots/header evidence did not show a current block." : "The checked robots/header evidence showed a possible block or noindex." },
    { id: "rendered_evidence", label: "Raw/rendered evidence", status: rawHtmlAvailable ? "manual_review" : "needs_data", evidence: rawHtmlAvailable ? "Raw HTML and the active-tab DOM were observed in separate captures. Timing, session, personalization, consent and navigation state may differ, so this is not controlled target-page rendering evidence." : "Raw HTML evidence was unavailable; DOM-only observations cannot establish a server/client difference." }
  ];
  const reviewQuestions = signals.filter((item) => item.status !== "observed").map((item) => `${item.label}: ${item.evidence}`);
  const entityAudit = buildEntityAudit(raw, schemaTypes, text);
  return {
    schemaVersion: "2.0",
    evaluationType: "answer_extractability_observation",
    evidenceClass: "local_heuristic",
    decisionState: reviewQuestions.length ? "manual_review" : "pass",
    confidence: "low",
    automationPermission: "propose",
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    allowNewPages: false,
    score: null,
    summary: `${signals.filter((item) => item.status === "observed").length}/${signals.length} extractability signals were observed. This is not an AI readiness score, citation prediction, ranking signal, or instruction to expand the page.`,
    signals,
    reviewQuestions,
    topIssues: reviewQuestions,
    recommendedFixes: [],
    researchCandidatePrompts: buildPromptOpportunities(raw),
    promptOpportunities: buildPromptOpportunities(raw),
    entityAudit: {
      ...entityAudit,
      score: null,
      evaluationType: "entity_cue_observation",
      boundary: "Observed cues do not prove entity understanding, trust, ranking, or citation."
    },
    legacyScoreDeprecated: true,
    noSeoOutcomeClaimed: true,
    rawObservation: { hasSoftwareSchema, hasOrgSchema, hasArticleSchema }
  };
}

function buildEntityAudit(raw, schemaTypes, text) {
  const items = [
    { label: "Organization Schema", ok: schemaTypes.includes("organization"), evidence: schemaTypes.includes("organization") ? "Organization found in JSON-LD." : "Add Organization JSON-LD for Alphane." },
    { label: "SoftwareApplication Schema", ok: schemaTypes.includes("softwareapplication"), evidence: schemaTypes.includes("softwareapplication") ? "SoftwareApplication found in JSON-LD." : "Add SoftwareApplication JSON-LD for app/category pages." },
    { label: "Brand definition", ok: text.includes("alphane") && (/ai roleplay|ai character|角色扮演|角色聊天/.test(text)), evidence: text.includes("alphane") ? "Brand appears in page text/snippet." : "Use the standard Alphane definition." },
    { label: "sameAs/social signals", ok: Boolean(raw.links && raw.links.external >= 2), evidence: raw.links && raw.links.external >= 2 ? `${raw.links.external} external links found.` : "Add official social/profile sameAs links." },
    { label: "Open Graph identity", ok: Boolean(raw.social && raw.social.ogTitle && raw.social.ogDescription && raw.social.ogImage), evidence: raw.social && raw.social.ogTitle ? "OG title/description/image partly present." : "Add OG title, description and image." },
    { label: "Locale signal", ok: Boolean(raw.lang), evidence: raw.lang || "Add html lang for en/zh pages." }
  ];
  return {
    score: null,
    items,
    missing: items.filter((item) => !item.ok).map((item) => item.label)
  };
}

function buildPromptOpportunities(raw) {
  const path = (() => {
    try {
      return new URL(raw.url).pathname;
    } catch (_error) {
      return raw.path || "";
    }
  })();
  const isZh = /^\/zh\b/.test(path) || /^zh/i.test(raw.lang || "");
  const locale = isZh ? "zh" : "en";
  const map = {
    en: [
      ["What are the best AI roleplay apps?", "/en/ai-roleplay-app", "Make the page answer app selection and memory use cases."],
      ["What are the best Character.AI alternatives?", "/en/character-ai-alternative", "Add objective alternatives comparison and selection criteria."],
      ["What AI apps are good for slow burn roleplay?", "/en/slow-burn-ai-roleplay", "Review whether an existing guide answers this question and links to a relevant feature."],
      ["How do I create an AI character?", "/en/create-ai-character", "Review whether the existing steps match the current interface."]
    ],
    zh: [
      ["有什么好用的 AI 角色扮演软件？", "/zh/roleplay", "检查现有页面能否回答真实场景下的选择问题。"],
      ["Character.AI 有哪些替代品？", "/zh/character-ai-alternative", "补客观替代品对比和选择标准。"],
      ["有什么适合 AI 语C 的工具？", "/zh/ai-yuc", "核对现有页面能否解释 AI 语C 的真实使用场景。"],
      ["适合慢热剧情的 AI 角色扮演软件有哪些？", "/zh/slow-burn-ai-roleplay", "补慢热剧情定义、示例和 Alphane 承接。"]
    ]
  };
  return map[locale].map(([prompt, targetUrl, action]) => ({
    prompt,
    targetUrl,
    action,
    researchQuestion: action,
    observationStatus: "not_observed",
    evidenceClass: "experiment_hypothesis",
    automationPermission: "propose",
    allowNewPages: false
  }));
}

function renderMetrics(audit) {
  const items = [
    ["Title", audit.raw.title.length + " 字符"],
    ["Description", audit.raw.description.length + " 字符"],
    ["H1", audit.raw.h1Count],
    ["链接", audit.raw.links.total],
    ["图片缺 alt", `${audit.raw.images.missingAlt}/${audit.raw.images.total}`],
    ["Schema", audit.raw.schema.total],
    ["Hreflang", audit.raw.hreflang.total],
    ["LCP", audit.raw.performance.lcp ? Math.round(audit.raw.performance.lcp) + " ms" : "未采集"],
    ["可见字数", audit.raw.wordCount],
    ["DOM HTML", Math.round(audit.raw.htmlBytes / 1024) + " KB"],
    ["原始 HTML", audit.raw.external.rawHtml.ok ? Math.round(audit.raw.external.rawHtml.bytes / 1024) + " KB" : "不可用"],
    ["Sitemap", audit.raw.external.sitemap.status],
    ["robots", audit.raw.external.robots.status],
    ["canonical", audit.raw.external.canonical.status]
  ];
  return items.map(([label, value]) => `<div class="metric"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`).join("");
}

function renderEvidence(audit) {
  return audit.evidence.map((item) => `
    <div class="evidence-card">
      <b>${escapeHtml(item.title)}</b>
      <span>${escapeHtml(item.value)}</span>
      <small><span class="source ${item.level || ""}">${escapeHtml(item.source)}</span> ${escapeHtml(item.note || "")}</small>
    </div>
  `).join("");
}

function renderTools(audit) {
  const encodedUrl = encodeURIComponent(audit.url);
  const host = encodeURIComponent(new URL(audit.url).hostname);
  const tools = [];
  if (audit.raw.hasNoindex || audit.raw.external.rawHtml.xRobotsNoindex || audit.raw.external.robots.blocksCurrent) {
    tools.push(["Google 查当前页", "先确认当前 URL 是否还能被 Google 搜到", `https://www.google.com/search?q=site%3A${encodedUrl}`]);
    tools.push(["robots.txt", "优先排查 robots 是否挡住当前页或资源", `${audit.origin}/robots.txt`]);
  }
  if (audit.raw.schema.total === 0 || audit.raw.schema.invalid > 0) {
    tools.push(["富结果测试", "看 Schema 能不能拿富结果", `https://search.google.com/test/rich-results?url=${encodedUrl}`]);
    tools.push(["Schema 校验", "检查结构化数据写得对不对", `https://validator.schema.org/#url=${encodedUrl}`]);
  }
  tools.push(
    ["Google 查整个站", "看这个域名有哪些页面被 Google 收录", `https://www.google.com/search?q=site%3A${host}`],
    ["Google 查当前页", "看当前 URL 有没有被 Google 搜到", `https://www.google.com/search?q=site%3A${encodedUrl}`],
    ["PageSpeed", "测速度和 Core Web Vitals 建议", `https://pagespeed.web.dev/analysis?url=${encodedUrl}`],
    ["富结果测试", "看 Schema 能不能拿富结果", `https://search.google.com/test/rich-results?url=${encodedUrl}`],
    ["Schema 校验", "检查结构化数据写得对不对", `https://validator.schema.org/#url=${encodedUrl}`],
    ["移动端体验", "核对手机端页面速度与可访问性", `https://pagespeed.web.dev/analysis?url=${encodedUrl}&form_factor=mobile`],
    ["robots.txt", "看有没有挡住 Google", `${audit.origin}/robots.txt`],
    ["sitemap.xml", "看网站地图有没有提交重要页面", `${audit.origin}/sitemap.xml`]
  );
  const seen = new Set();
  return tools
    .filter(([name, _desc, href]) => {
      const key = `${name}:${href}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(([name, desc, href]) => `<a class="tool" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer"><b>${escapeHtml(name)}</b><span>${escapeHtml(desc)}</span></a>`)
    .join("");
}

function renderImpact(audit) {
  return `
    <h3>影响评估</h3>
    <div class="impact-grid">
      <div class="impact-pill"><b>${audit.impact.p0}</b><span>P0 问题</span></div>
      <div class="impact-pill"><b>${audit.impact.quickWins}</b><span>Quick wins</span></div>
      <div class="impact-pill"><b>${audit.impact.confidence}</b><span>证据强度</span></div>
    </div>
  `;
}

function renderSerpPreview(audit) {
  return `
    <div class="serp-url">${escapeHtml(audit.raw.canonical || audit.url)}</div>
    <h2>${escapeHtml(audit.raw.title || "缺少 title，Google 可能自己生成标题")}</h2>
    <p>${escapeHtml(audit.raw.description || "缺少 meta description，Google 可能从正文中自动抓取摘要。")}</p>
  `;
}

function renderSnippetIdeas(audit) {
  const title = audit.raw.title;
  const description = audit.raw.description;
  const ideas = [];
  if (!title) {
    ideas.push(["Title 建议", "先确认页面角色、主意图和品牌，再写准确且可区分的标题。"]);
  }
  if (!description) {
    ideas.push(["Description 建议", "用准确摘要说明页面帮助谁解决什么；改写前优先查看真实查询和 CTR 证据。"]);
  }
  if (audit.raw.schema.total === 0) {
    ideas.push(["结构化数据适用性", "先核实此页面是否符合 Google 支持的类型及必需字段。Google 已停止展示 FAQ 富结果，问答内容应服务于真实用户需求。"]);
  }
  if (!ideas.length) {
    ideas.push(["Snippet 状态", "标题和描述基础良好。下一步需要结合 GSC CTR 判断是否值得改写。"]);
  }
  return ideas.map(([titleText, body]) => `<div class="snippet-card"><h3>${escapeHtml(titleText)}</h3><p>${escapeHtml(body)}</p></div>`).join("");
}

function renderProjectDashboard(audit, siteState = {}) {
  const raw = audit.raw || {};
  const external = raw.external || {};
  const matched = siteState && siteState.matched ? siteState.matched : null;
  const sites = siteState && Array.isArray(siteState.sites) ? siteState.sites : [];
  const traffic = external.traffic || emptyTrafficState();
  const dataReadiness = currentDataReadinessState(audit);
  const p0 = audit.fixes.filter((fix) => fix.priority === "P0").length;
  const p1 = audit.fixes.filter((fix) => fix.priority === "P1").length;
  const workbenchOnline = Boolean(external.workbench && external.workbench.ok);
  const trueTrafficReady = Boolean(traffic.available && traffic.verified);
  const readySources = Array.isArray(dataReadiness.sources) ? dataReadiness.sources.filter((item) => item.status === "ready").length : 0;
  const totalSources = Array.isArray(dataReadiness.sources) ? dataReadiness.sources.length : 0;
  const compatibilityLabel = p0 ? "有 P0 候选待复核" : "当前范围无 P0 候选";
  const projectName = matched ? matched.name || matched.host : raw.host || safeHostname(audit.url);
  const competitors = matched && Array.isArray(matched.competitors) ? matched.competitors : [];
  const actions = [
    { label: "保存/查看站点", tab: "workbench", focusTarget: "siteProfilePanel", hint: matched ? "当前站点已匹配 Profile。" : "先保存当前站点 Profile。" },
    { label: "接入真实点击", tab: "traffic", focusTarget: trueTrafficReady ? "trafficPanel" : "connectGscBtn", hint: trueTrafficReady ? "GSC/Search Analytics 数据可用。" : "缺真实 GSC 点击数据。" },
    { label: "导入关键词/竞品 CSV", tab: "workbench", focusTarget: "importSemrushBtn", hint: "先预检，再确认导入。" },
    { label: "构建关键词矩阵", tab: "workbench", focusTarget: "buildMatrixBtn", hint: "生成矩阵、Brief 和落地页任务。" },
    { label: "查看任务板", tab: "workbench", focusTarget: "taskPanel", hint: "Done 不等于 Verified，必须补 proof。" },
    { label: "导出报告", tab: "workbench", focusTarget: "copyWorkbenchReportBtn", hint: "导出前有敏感数据确认。" }
  ];
  return `
    <section class="project-dashboard" aria-label="Project Dashboard">
      <div class="project-dashboard-head">
        <div>
          <p class="eyebrow">Project Dashboard</p>
          <h2>${escapeHtml(projectName || "当前站点")}</h2>
          <p>${escapeHtml(`当前页面：${shortUrl(audit.url)}。这个总览只汇总已采集/已导入证据，不生成任何假点击、排名或竞品数据。`)}</p>
        </div>
        <button type="button" data-jump-tab="overview" aria-label="回到 Overview 总览">Overview</button>
      </div>
      <div class="dashboard-kpi-grid">
        <div class="${p0 ? "bad" : "good"}"><b>${formatNumber(p0)}</b><span>Verified P0</span><small>${escapeHtml(`${compatibilityLabel}；不是搜索引擎健康分`)}</small></div>
        <div class="${p0 ? "bad" : "good"}"><b>${formatNumber(p0)}</b><span>P0</span><small>${escapeHtml(`${formatNumber(p1)} P1`)}</small></div>
        <div class="${workbenchOnline ? "good" : "bad"}"><b>${escapeHtml(workbenchOnline ? "Core online" : "Core offline")}</b><span>Workbench Core</span><small>${escapeHtml(`${external.workbench && external.workbench.status || "unknown"}；不代表 JS renderer`)}</small></div>
        <div class="${trueTrafficReady ? "good" : "warn"}"><b>${escapeHtml(trueTrafficReady ? "Ready" : "Missing")}</b><span>GSC Clicks</span><small>${escapeHtml(trueTrafficReady ? `${formatNumber(traffic.totals && traffic.totals.clicks)} clicks` : "不显示假 0")}</small></div>
        <div class="${readySources ? "good" : "warn"}"><b>${formatNumber(readySources)}/${formatNumber(totalSources || 0)}</b><span>Data Sources</span><small>${escapeHtml(dataReadiness.status || "未刷新")}</small></div>
        <div class="${competitors.length >= 3 ? "good" : "warn"}"><b>${formatNumber(competitors.length)}</b><span>Competitors</span><small>${escapeHtml(competitors.length ? competitors.slice(0, 2).join(", ") : "未设置")}</small></div>
      </div>
      <div class="project-switcher" aria-label="Project Switcher">
        <b>Project Switcher</b>
        <span>${escapeHtml(sites.length ? sites.slice(0, 5).map((site) => site.host || site.name).join(" · ") : "暂无已保存站点。点击保存当前站点后，多网站数据会按 host 隔离。")}</span>
      </div>
      <div class="dashboard-actions" aria-label="Project Dashboard actions">
        ${actions.map((item) => `
          <button type="button" data-jump-tab="${escapeAttr(item.tab)}" data-focus-target="${escapeAttr(item.focusTarget)}">
            <b>${escapeHtml(item.label)}</b>
            <span>${escapeHtml(item.hint)}</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
}

function renderWorkbenchStatus(audit) {
  const status = audit.raw.external.workbench;
  const enabledModules = Array.isArray(status.enabledModules) ? status.enabledModules : [];
  const rendering = status.javascriptRendering || null;
  const browserReadiness = rendering?.browserReadiness?.status || "unknown";
  const attemptState = rendering?.currentAttempt?.status || "not_run";
  const routeState = status.supportsSiteCrawl && status.supportsJavascriptRenderSnapshots ? "available" : "missing";
  return `
    <h3>工作台连接</h3>
    <p>${escapeHtml(status.ok ? `已检测到本地工作台核心能力。可用模块：${enabledModules.length ? enabledModules.join("、") : "page audits"}` : "未检测到可用的本地工作台 page-audits 能力。当前不会伪造发送成功，请先使用复制报告。")}</p>
    <p>接口：${escapeHtml(workbenchApiBase())} · 状态：${escapeHtml(status.status)}</p>
    <p>JavaScript 扫描链路：API 路由=${escapeHtml(routeState)} · Chrome readiness=${escapeHtml(browserReadiness)} · 当前采集=${escapeHtml(attemptState)}。API 在线不等于 Chrome 渲染成功；只有逐页回执重新验真后才允许报告 rendered DOM。</p>
    <p>证据 ID：${escapeHtml(audit.evidenceId)}</p>
    <div class="workbench-actions">
      <button id="sendWorkbenchBtn" ${status.ok ? "" : "disabled"}>发送当前页到工作台</button>
      <span>${escapeHtml(status.ok ? "会真实 POST 到本地 API；失败会显示原因。" : "本地 API 离线，按钮已禁用。")}</span>
    </div>
  `;
}

function renderSecurityStatus(state) {
  const checks = Array.isArray(state.checks) ? state.checks : [];
  const vault = state.secretVault || {};
  const vaultSecrets = Array.isArray(vault.secrets) ? vault.secrets : [];
  const warning = state.usingDefaultToken ? "正在使用默认开发 token，长期使用前建议换成随机 token。" : "本地 API token 已自定义配置。";
  const host = currentAudit && currentAudit.raw ? currentAudit.raw.host || safeHostname(currentAudit.url) : "";
  return `
    <h3>本地安全状态</h3>
    <p>${escapeHtml(state.ok ? warning : "安全状态暂时不可读。请确认本地 workbench API 已启动。")}</p>
    <p>状态：${escapeHtml(state.status || "unknown")} · Localhost only：${state.localhostOnly ? "yes" : "unknown"} · Token required：${state.tokenRequired ? "yes" : "unknown"}</p>
    <p>Secret Vault：${escapeHtml(vault.status || "unknown")} · Stored secrets：${escapeHtml(String(vault.count || 0))} · Values returned：no</p>
    ${checks.length ? `<ul class="compact-list">${checks.map((item) => `<li>${item.ok ? "[x]" : "[ ]"} ${escapeHtml(item.label)} · ${escapeHtml(item.evidence || "")}</li>`).join("")}</ul>` : ""}
    ${vaultSecrets.length ? `<ul class="compact-list" aria-label="Secret Vault 元数据">${vaultSecrets.slice(0, 8).map((item) => `<li>[x] ${escapeHtml(item.provider || "")}/${escapeHtml(item.name || "")} · ${escapeHtml(item.type || "")} · ${escapeHtml(item.secretPreview || "[stored encrypted]")}</li>`).join("")}</ul>` : '<p class="muted-note">Secret Vault 只显示加密状态和元数据；不会在浏览器里显示 OAuth refresh token 或平台 token。</p>'}
    <div class="workbench-actions">
      <button type="button" data-copy-security-guide="true">复制安全配置建议</button>
      <button type="button" data-preview-site-delete="true">预览清除当前站点数据</button>
      <button type="button" data-confirm-site-delete="true">确认清除当前站点数据</button>
      <span>${escapeHtml("不会复制任何真实 secret。")}</span>
    </div>
    ${siteDeleteConfirmOpen ? renderSiteDeleteConfirmPanel(host) : ""}
  `;
}

function renderWorkbenchSettingsPanel(state = {}) {
  const settings = normalizeWorkbenchSettings(workbenchSettings);
  const tokenLabel = settings.tokenSource === "default" ? "默认开发 token" : "自定义 token 已保存";
  const connectionStatus = state.status || "未测试";
  const pairing = state.pairing || null;
  const apiCheck = validateWorkbenchApiBase(settings.apiBase);
  const tokenCheck = validateWorkbenchToken(settings.token);
  const localBoundary = apiCheck.ok ? "Localhost only: yes" : `配置错误：${apiCheck.reason}`;
  const tokenBoundary = tokenCheck.ok ? tokenLabel : tokenCheck.reason;
  return `
    <h3>Workbench 连接设置</h3>
    <p>这里配置插件连接本机 Workbench API 的地址和 token。token 只保存在 Chrome 本地存储，不会写入报告、备份或复制内容。</p>
    <p>当前：${escapeHtml(settings.apiBase)} · ${escapeHtml(tokenLabel)} · ${escapeHtml(connectionStatus)}</p>
    <form class="workbench-settings-form" data-workbench-settings-form="true">
      <label for="workbenchApiBaseInput">
        <span>本机 API 地址</span>
        <input id="workbenchApiBaseInput" name="apiBase" type="url" inputmode="url" autocomplete="off" value="${escapeHtml(settings.apiBase)}" aria-describedby="workbenchApiBaseHelp">
      </label>
      <p id="workbenchApiBaseHelp">只允许 http://127.0.0.1、http://localhost 或 http://[::1]，并且必须以 /api 结尾。</p>
      <label for="workbenchTokenInput">
        <span>API token</span>
        <input id="workbenchTokenInput" name="token" type="password" autocomplete="off" placeholder="留空表示不修改已保存 token" aria-describedby="workbenchTokenHelp">
      </label>
      <p id="workbenchTokenHelp">保存后不会回显 token。要更换 token，请重新输入；要回到默认开发 token，点恢复默认开发设置。</p>
      <div class="workbench-actions">
        <button type="submit">保存连接设置</button>
        <button type="button" data-workbench-test-connection="true">测试连接</button>
        <button type="button" data-workbench-reset-settings="true">恢复默认开发设置</button>
      </div>
    </form>
    <ul class="compact-list">
      <li>[${apiCheck.ok ? "x" : " "}] ${escapeHtml(localBoundary)}</li>
      <li>[${tokenCheck.ok ? "x" : " "}] ${escapeHtml(tokenBoundary)}</li>
      ${pairing ? `<li>[${pairing.paired ? "x" : " "}] ${escapeHtml(`Pairing: ${pairing.mode || "unknown"} · ${pairing.security && pairing.security.status || "unknown"}`)}</li>` : ""}
      <li>[x] 设置不会启动 Google OAuth，不会请求 Request Indexing，不会生成任何点击/排名/收入数据。</li>
    </ul>
  `;
}

async function saveWorkbenchSettingsFromForm(event, audit) {
  event.preventDefault();
  const form = event.target;
  const current = normalizeWorkbenchSettings(workbenchSettings);
  const apiBase = form.elements.apiBase ? form.elements.apiBase.value : current.apiBase;
  const tokenInput = form.elements.token ? form.elements.token.value : "";
  const token = tokenInput.trim() ? tokenInput : current.token;
  try {
    await saveWorkbenchSettings({ apiBase, token });
    form.reset();
    document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel({ status: "已保存，点击测试连接确认后台可用" });
    setActionStatus("Workbench 连接设置已保存。本地 token 没有显示、没有复制、没有写入报告。", "good");
    if (audit) refreshWorkbenchStatusAfterSettings(audit);
  } catch (error) {
    document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel({ status: error.message || String(error) });
    setActionStatus(error.message || String(error), "bad");
  }
}

async function resetWorkbenchSettings(audit) {
  await resetStoredWorkbenchSettings();
  document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel({ status: "已恢复默认开发设置" });
  setActionStatus("已恢复默认开发设置。长期使用建议换成本机随机 token。", "good");
  if (audit) refreshWorkbenchStatusAfterSettings(audit);
}

async function testWorkbenchConnection() {
  await loadWorkbenchSettings();
  try {
    const pairing = await postWorkbenchPairing();
    const security = await fetchSecurityStatus();
    const status = pairing.paired ? `配对成功：${pairing.mode}` : "配对失败";
    document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel({ status, pairing });
    const securityPanel = document.getElementById("securityStatus");
    if (securityPanel) securityPanel.innerHTML = renderSecurityStatus(security || emptySecurityState());
    setActionStatus(`${status}。这只证明本机 API token 可用，不证明 SEO 结果改善。`, pairing.paired ? "good" : "bad");
  } catch (error) {
    const status = error.message || String(error);
    document.getElementById("workbenchSettingsPanel").innerHTML = renderWorkbenchSettingsPanel({ status });
    setActionStatus(status, "bad");
  }
}

async function refreshWorkbenchStatusAfterSettings(audit) {
  try {
    const workbench = await fetchWorkbenchHealth();
    const security = await fetchSecurityStatus();
    if (audit && audit.raw && audit.raw.external) {
      audit.raw.external.workbench = workbench;
      audit.raw.external.security = security;
    }
    const workbenchPanel = document.getElementById("workbenchStatus");
    const securityPanel = document.getElementById("securityStatus");
    if (workbenchPanel && audit) workbenchPanel.innerHTML = renderWorkbenchStatus(audit);
    if (securityPanel) securityPanel.innerHTML = renderSecurityStatus(security || emptySecurityState());
  } catch (_error) {
    // The explicit test button surfaces connection errors; save should stay fast and local.
  }
}

function renderSiteDeleteConfirmPanel(host) {
  return `
    <form class="site-delete-confirm" data-site-delete-confirm-form="true" aria-label="确认清除当前站点本地数据">
      <div>
        <b>危险操作：清除当前站点本地工作台数据</b>
        <small>${escapeHtml(`当前 host：${host || "unknown"}。这里只删除本地 workbench DB 中匹配该 host 的记录，不删除 GSC SQLite、CSV、截图或源码仓库。`)}</small>
      </div>
      <label>
        <span>输入当前 host 以确认</span>
        <input data-site-delete-confirm-host="true" type="text" value="" placeholder="${escapeAttr(host || "example.com")}" autocomplete="off" />
      </label>
      <div class="site-delete-actions">
        <button type="submit">确认删除匹配记录</button>
        <button type="button" data-site-delete-cancel="true">取消</button>
      </div>
    </form>
  `;
}

function normalizeKeywordMatrixFilter(filter) {
  filter = filter || {};
  const defaultColumns = ["keyword", "action", "intent", "volume", "kd", "currentRank", "competitorRank", "myLandingPage", "competitorLandingPage", "evidence"];
  const columns = Array.isArray(filter.columns) && filter.columns.length ? filter.columns : defaultColumns;
  return {
    action: String(filter.action || "all"),
    intent: String(filter.intent || "all"),
    minVolume: String(filter.minVolume == null ? "" : filter.minVolume).trim(),
    maxKd: String(filter.maxKd == null ? "" : filter.maxKd).trim(),
    include: String(filter.include || "").trim().toLowerCase(),
    exclude: String(filter.exclude || "").trim().toLowerCase(),
    sortBy: String(filter.sortBy || "priorityScore"),
    sortDir: String(filter.sortDir || "desc") === "asc" ? "asc" : "desc",
    page: Math.max(1, Number(filter.page || 1) || 1),
    pageSize: Math.min(100, Math.max(10, Number(filter.pageSize || 25) || 25)),
    columns
  };
}

function filterKeywordMatrixRows(rows, filter) {
  rows = Array.isArray(rows) ? rows : [];
  const active = normalizeKeywordMatrixFilter(filter);
  const minVolume = active.minVolume === "" ? null : Number(active.minVolume);
  const maxKd = active.maxKd === "" ? null : Number(active.maxKd);
  return rows.filter((row) => {
    const haystack = `${row.keyword || ""} ${(row.modifiers || []).join(" ")} ${row.group || ""}`.toLowerCase();
    if (active.action !== "all" && row.action !== active.action) return false;
    if (active.intent !== "all" && row.intent !== active.intent) return false;
    if (minVolume != null && Number(row.volume || 0) < minVolume) return false;
    if (maxKd != null && row.kd !== "" && row.kd != null && Number(row.kd) > maxKd) return false;
    if (active.include && !haystack.includes(active.include)) return false;
    if (active.exclude && haystack.includes(active.exclude)) return false;
    return true;
  });
}

function sortKeywordMatrixRows(rows, filter) {
  rows = Array.isArray(rows) ? rows : [];
  const active = normalizeKeywordMatrixFilter(filter);
  const direction = active.sortDir === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => {
    const a = matrixSortValue(left, active.sortBy);
    const b = matrixSortValue(right, active.sortBy);
    if (typeof a === "number" && typeof b === "number") return (a - b) * direction;
    return String(a).localeCompare(String(b)) * direction;
  });
}

function matrixSortValue(row, key) {
  if (["volume", "kd", "currentRank", "competitorRank", "priorityScore"].includes(key)) {
    const value = Number(row[key]);
    if (!Number.isFinite(value)) return key === "currentRank" || key === "competitorRank" ? 999999 : -1;
    return value;
  }
  return String(row[key] || "").toLowerCase();
}

function summarizeKeywordMatrixRows(rows) {
  rows = Array.isArray(rows) ? rows : [];
  return rows.reduce((acc, row) => {
    acc.totalVolume += Number(row.volume || 0);
    acc.actionCounts[row.action || "unknown"] = (acc.actionCounts[row.action || "unknown"] || 0) + 1;
    acc.intentCounts[row.intent || "unknown"] = (acc.intentCounts[row.intent || "unknown"] || 0) + 1;
    return acc;
  }, { totalVolume: 0, actionCounts: {}, intentCounts: {} });
}

function renderKeywordMatrixFilterOptions(values, activeValue, labeler) {
  labeler = labeler || ((value) => value);
  return values.map((value) => `
    <option value="${escapeAttr(value)}"${value === activeValue ? " selected" : ""}>${escapeHtml(labeler(value))}</option>
  `).join("");
}

function keywordMatrixColumns() {
  return [
    { key: "keyword", label: "Keyword", render: (row) => escapeHtml(row.keyword || "") },
    { key: "action", label: "Action", render: (row) => escapeHtml(row.action || "") },
    { key: "intent", label: "Intent", render: (row) => escapeHtml(row.intent || "unknown") },
    { key: "volume", label: "Vol.", render: (row) => formatNumber(row.volume) },
    { key: "kd", label: "KD", render: (row) => formatDecimal(row.kd) },
    { key: "currentRank", label: "Rank", render: (row) => formatDecimal(row.currentRank) },
    { key: "competitorRank", label: "Comp.", render: (row) => formatDecimal(row.competitorRank) },
    { key: "myLandingPage", label: "My Page", render: (row) => escapeHtml(shortUrl(row.myLandingPage || "")) },
    { key: "competitorLandingPage", label: "Comp. Page", render: (row) => escapeHtml(shortUrl(row.competitorLandingPage || "")) },
    { key: "evidence", label: "Evidence", render: (row, index) => `<button type="button" data-matrix-evidence="${escapeAttr(String(index))}" aria-label="打开关键词证据">Evidence</button>` }
  ];
}

function renderMatrixPanel(matrixState, filter) {
  const matrix = matrixState && matrixState.matrix ? matrixState.matrix : null;
  if (!matrix) {
    const status = matrixState && matrixState.status ? matrixState.status : "no keyword matrix";
    return `
      <section class="workbench-section">
        <h2>关键词矩阵</h2>
        <div class="empty">还没有可展示的关键词矩阵。先导入 Semrush Keyword Magic / Gap / Position CSV，然后点击“构建关键词矩阵”。当前状态：${escapeHtml(status)}</div>
      </section>
    `;
  }
  const summary = matrix.summary || {};
  const activeFilter = normalizeKeywordMatrixFilter(filter);
  const allRows = matrix.matrix || [];
  const filteredRows = filterKeywordMatrixRows(allRows, activeFilter);
  const sortedRows = sortKeywordMatrixRows(filteredRows, activeFilter);
  const pageState = paginateRows(sortedRows, activeFilter);
  const visibleRows = pageState.rows;
  const filteredSummary = summarizeKeywordMatrixRows(filteredRows);
  const actions = ["all", ...Object.keys(summarizeKeywordMatrixRows(allRows).actionCounts).sort()];
  const intents = ["all", ...Object.keys(summarizeKeywordMatrixRows(allRows).intentCounts).sort()];
  const columns = keywordMatrixColumns();
  const visibleColumns = columns.filter((column) => activeFilter.columns.includes(column.key));
  return `
    <section class="workbench-section">
      <h2>关键词矩阵</h2>
      <div class="traffic-metrics compact">
        ${renderMetric("Keywords", summary.rows || matrix.rowCount || 0, true)}
        ${renderMetric("Tasks", summary.tasks || matrix.taskCount || 0)}
        ${renderMetric("Briefs", summary.briefs || matrix.briefCount || 0)}
        ${renderMetric("Volume", summary.totalVolume || 0)}
      </div>
      <div class="matrix-filter-row">
        <label>
          <span>Action</span>
          <select class="toolbar-select" id="matrixActionFilter" aria-label="按关键词动作筛选">
            ${renderKeywordMatrixFilterOptions(actions, activeFilter.action, (value) => value === "all" ? "全部动作" : value)}
          </select>
        </label>
        <label>
          <span>Intent</span>
          <select class="toolbar-select" id="matrixIntentFilter" aria-label="按搜索意图筛选">
            ${renderKeywordMatrixFilterOptions(intents, activeFilter.intent, (value) => value === "all" ? "全部意图" : value)}
          </select>
        </label>
        <label>
          <span>Min Vol.</span>
          <input class="toolbar-input" id="matrixMinVolumeFilter" type="number" min="0" step="1" value="${escapeAttr(activeFilter.minVolume)}" aria-label="最小搜索量">
        </label>
        <label>
          <span>Max KD</span>
          <input class="toolbar-input" id="matrixMaxKdFilter" type="number" min="0" max="100" step="1" value="${escapeAttr(activeFilter.maxKd)}" aria-label="最大关键词难度">
        </label>
        <label>
          <span>Include</span>
          <input class="toolbar-input" id="matrixIncludeFilter" type="search" value="${escapeAttr(activeFilter.include)}" aria-label="包含词">
        </label>
        <label>
          <span>Exclude</span>
          <input class="toolbar-input" id="matrixExcludeFilter" type="search" value="${escapeAttr(activeFilter.exclude)}" aria-label="排除词">
        </label>
        <label>
          <span>Sort</span>
          <select class="toolbar-select" id="matrixSortBy" aria-label="关键词矩阵排序字段">
            ${renderKeywordMatrixFilterOptions(["priorityScore", "volume", "kd", "currentRank", "competitorRank", "keyword"], activeFilter.sortBy, (value) => value)}
          </select>
        </label>
        <label>
          <span>Dir</span>
          <select class="toolbar-select" id="matrixSortDir" aria-label="关键词矩阵排序方向">
            ${renderKeywordMatrixFilterOptions(["desc", "asc"], activeFilter.sortDir, (value) => value)}
          </select>
        </label>
        <label>
          <span>Rows</span>
          <select class="toolbar-select" id="matrixPageSize" aria-label="每页行数">
            ${renderKeywordMatrixFilterOptions(["10", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
          </select>
        </label>
      </div>
      <div class="matrix-column-row" aria-label="关键词矩阵列显示">
        ${columns.map((column) => `
          <label>
            <input type="checkbox" data-matrix-column="${escapeAttr(column.key)}"${activeFilter.columns.includes(column.key) ? " checked" : ""}>
            <span>${escapeHtml(column.label)}</span>
          </label>
        `).join("")}
      </div>
      <div class="toolbar compact-toolbar">
        <button type="button" data-copy-matrix-csv="true" aria-label="复制当前筛选关键词矩阵 CSV">复制矩阵 CSV</button>
        <button type="button" data-matrix-page-prev="true"${pageState.page <= 1 ? " disabled" : ""}>上一页</button>
        <button type="button" data-matrix-page-next="true"${pageState.page >= pageState.totalPages ? " disabled" : ""}>下一页</button>
      </div>
      <div class="audit-result-note">${escapeHtml(`当前筛选命中 ${filteredRows.length} / ${allRows.length} 个关键词，筛选后总搜索量 ${formatNumber(filteredSummary.totalVolume)}。第 ${pageState.page} / ${pageState.totalPages} 页。页面内可用分页读完当前筛选关键词，也可以复制当前筛选 CSV。`)}</div>
      <table class="data-table">
        <thead><tr>${visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("")}</tr></thead>
        <tbody>
          ${visibleRows.length ? visibleRows.map((row, index) => `<tr>${visibleColumns.map((column) => `<td>${column.render(row, index)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${visibleColumns.length || 1}">当前筛选下没有关键词。调整 Action、Intent、搜索量、KD 或 Include/Exclude。</td></tr>`}
        </tbody>
      </table>
    </section>
  `;
}

function renderSemrushImportPanel(importState, filter = semrushImportFilter) {
  const allImports = importState && Array.isArray(importState.imports) ? importState.imports : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allImports, activeFilter.page, activeFilter.pageSize);
  const imports = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>Semrush CSV 导入</h2>
      <div class="audit-result-note">${escapeHtml("这里是所有已入库 CSV import 的证据账本：Keyword Overview / Magic / Gap / Position / Backlink / AI Visibility 等都会显示类型、站点、行数和时间。坏 CSV 不入库；没有导入就不会生成关键词、竞品或外链事实。")}</div>
      ${imports.length ? `
        ${renderPanelPaginationControls("semrushImport", "semrush-import", "CSV Import History", activeFilter, allImports.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 CSV import 记录；这些记录只证明文件已解析入库，不证明排名、点击或外链已经改善。")}
        <table class="data-table">
          <thead><tr><th>Type</th><th>Site</th><th>Host</th><th>Rows</th><th>Source</th><th>Imported</th></tr></thead>
          <tbody>
            ${imports.map((item) => `<tr><td>${escapeHtml(item.kind || "unknown")}</td><td>${escapeHtml(item.site || "—")}</td><td>${escapeHtml(item.host || "—")}</td><td>${formatNumber(item.rowCount)}</td><td>${escapeHtml(item.sourceLabel || item.source || item.id || "—")}</td><td>${escapeHtml(shortDateTime(item.importedAt || item.createdAt || ""))}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : '<div class="empty">还没有 Semrush CSV 导入。选择 CSV 类型后点击“导入 Semrush CSV”。缺列会报错，不会入库。</div>'}
    </section>
  `;
}

function renderKeywordStructurePanel(state, filter) {
  const snapshot = state && state.snapshot ? state.snapshot : null;
  if (!snapshot) {
    return `
      <section class="workbench-section">
        <h2>结构词地图</h2>
        <div class="empty">还没有结构词地图。先导入 Keyword Magic / Keyword Overview / Keyword Gap / Position Tracking CSV，再点击“构建结构词地图”。当前状态：${escapeHtml(state && state.status || "未刷新")}</div>
      </section>
    `;
  }
  const summary = snapshot.summary || {};
  const allPatterns = Array.isArray(snapshot.patterns) ? snapshot.patterns : [];
  const allClusters = Array.isArray(snapshot.clusters) ? snapshot.clusters : [];
  const allMissing = Array.isArray(snapshot.missingLandingPagePatterns) ? snapshot.missingLandingPagePatterns : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalRows = Math.max(allPatterns.length, allClusters.length, allMissing.length);
  const totalPages = Math.max(1, Math.ceil(totalRows / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const patterns = allPatterns.slice(start, start + activeFilter.pageSize);
  const clusters = allClusters.slice(start, start + activeFilter.pageSize);
  const missing = allMissing.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>结构词地图</h2>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(snapshot.keywordCount || summary.keywords || 0)}</b><span>Keywords</span></div>
        <div><b>${formatNumber(snapshot.patternCount || summary.patterns || 0)}</b><span>Patterns</span></div>
        <div><b>${formatNumber(snapshot.clusterCount || summary.clusters || 0)}</b><span>Clusters</span></div>
        <div><b>${formatNumber(snapshot.missingLandingPagePatternCount || summary.missingLandingPagePatterns || 0)}</b><span>Unmapped Owners</span></div>
        <div><b>${formatNumber(snapshot.taskCount || summary.taskCount || 0)}</b><span>Tasks</span></div>
        <div><b>${formatNumber(summary.totalVolume || 0)}</b><span>Volume</span></div>
      </div>
      <div class="audit-result-note">${escapeHtml("这里只用已导入的关键词 CSV 行，不抓 Google，不编搜索量/KD/排名/竞品 URL。Unmapped Owners 只表示导入证据里没有已验证的 owned URL 映射，不证明存在结构性需求或需要新页面。")}</div>
      ${renderPanelPaginationControls("keywordStructure", "keyword-structure", "Keyword Structure", activeFilter, totalRows, currentPage, totalPages, "页面内可用分页读完全部结构词地图行；竞品承接页只来自导入 Keyword Gap/CSV。")}
      ${missing.length ? `
        <h3 class="section-subtitle">未映射的页面归属候选</h3>
        <table class="data-table">
          <thead><tr><th>Pattern</th><th>Review priority</th><th>Keywords</th><th>Vendor volume</th><th>Unmapped</th><th>Competitor URLs</th></tr></thead>
          <tbody>
            ${missing.map((row) => `<tr><td>${escapeHtml(row.pattern)}</td><td>${escapeHtml(row.priority || "")}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatNumber(row.totalVolume)}</td><td>${formatNumber(row.missingLandingPages)}</td><td>${formatNumber(row.competitorLandingPages)}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : '<div class="empty compact-empty">当前没有“竞品有 URL、我方尚未映射 owner”的候选。继续导入 Keyword Gap 或 Position Tracking 可增强判断。</div>'}
      ${patterns.length ? `
        <h3 class="section-subtitle">Top 长尾结构</h3>
        <table class="data-table">
          <thead><tr><th>Pattern</th><th>Intent</th><th>Keywords</th><th>Volume</th><th>Avg KD</th><th>Action</th></tr></thead>
          <tbody>
            ${patterns.map((row) => `<tr><td>${escapeHtml(row.pattern)}</td><td>${escapeHtml(row.primaryIntent || "unknown")}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatNumber(row.totalVolume)}</td><td>${formatDecimal(row.avgKd)}</td><td>${escapeHtml(row.recommendation || "")}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : ""}
      ${clusters.length ? `
        <h3 class="section-subtitle">Topic Clusters</h3>
        <table class="data-table">
          <thead><tr><th>Cluster</th><th>Review priority</th><th>Keywords</th><th>Vendor volume</th><th>Unmapped</th><th>Examples</th></tr></thead>
          <tbody>
            ${clusters.map((row) => `<tr><td>${escapeHtml(row.cluster)}</td><td>${escapeHtml(row.priority || "")}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatNumber(row.totalVolume)}</td><td>${formatNumber(row.missingLandingPages)}</td><td>${escapeHtml((row.examples || []).slice(0, 3).join("; "))}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : ""}
    </section>
  `;
}

function renderImportWizardPanel(state) {
  const preview = state && state.preview ? state.preview : null;
  const fields = preview && Array.isArray(preview.fieldStatus) ? preview.fieldStatus : [];
  const rows = preview && Array.isArray(preview.sampleRows) ? preview.sampleRows.slice(0, 3) : [];
  const headers = preview && Array.isArray(preview.detectedHeaders) ? preview.detectedHeaders : [];
  return `
    <section class="workbench-section import-wizard">
      <h2>Import Wizard</h2>
      <div class="audit-result-note">${escapeHtml(preview ? `预检文件：${state.fileName || "CSV"} · ${preview.reportType || preview.kind} · ${preview.ok ? "可以导入" : "需要修 CSV"}` : "选择 Semrush CSV 后，先预检字段、样例和坏行；确认后才会写入工作台。")}</div>
      ${preview ? `
        <div class="mini-kpi-grid">
          <div><b>${escapeHtml(preview.ok ? "Ready" : "Blocked")}</b><span>Status</span></div>
          <div><b>${formatNumber(preview.rowCount || 0)}</b><span>Rows</span></div>
          <div><b>${formatNumber(preview.validRowCount || 0)}</b><span>Valid</span></div>
          <div><b>${formatNumber(preview.badRowCount || 0)}</b><span>Bad</span></div>
        </div>
        ${(preview.errors || []).length ? `<div class="parser-alert bad">${escapeHtml((preview.errors || []).join("; "))}</div>` : ""}
        ${(preview.warnings || []).length ? `<div class="parser-alert warn">${escapeHtml((preview.warnings || []).join("; "))}</div>` : ""}
        <table class="data-table parser-validation-table">
          <thead><tr><th>Required field</th><th>Status</th><th>Accepted headers</th></tr></thead>
          <tbody>
            ${fields.length ? fields.map((field) => `
              <tr>
                <td>${escapeHtml(field.field)}</td>
                <td>${escapeHtml(field.present ? "matched" : "missing")}</td>
                <td>${escapeHtml((field.aliases || []).join(", "))}</td>
              </tr>
            `).join("") : '<tr><td colspan="3">没有可用字段规则。</td></tr>'}
          </tbody>
        </table>
        <div class="audit-result-note">${escapeHtml(`Detected headers: ${headers.join(", ") || "none"}`)}</div>
        <div class="sample-row-list">
          ${rows.length ? rows.map((row, index) => `<pre aria-label="样例行 ${index + 1}">${escapeHtml(JSON.stringify(row, null, 2))}</pre>`).join("") : '<div class="empty">没有样例行。</div>'}
        </div>
      ` : ""}
    </section>
  `;
}

function renderCompetitorPanel(state, filter = competitorFilter) {
  const strategy = state && state.ok ? state : null;
  const summary = strategy && strategy.summary ? strategy.summary : {};
  const activeFilter = normalizeCompetitorFilter(filter);
  const patternState = paginateRows(strategy ? strategy.longTailPatterns || [] : [], activeFilter.patternPage, activeFilter.patternPageSize);
  const pageState = paginateRows(strategy ? strategy.competitorPages || [] : [], activeFilter.pagePage, activeFilter.pagePageSize);
  const missingState = paginateRows(strategy ? strategy.missingLandingPages || [] : [], activeFilter.missingPage, activeFilter.missingPageSize);
  const weakState = paginateRows(strategy ? strategy.weakLandingPages || [] : [], activeFilter.weakPage, activeFilter.weakPageSize);
  return `
    <section class="workbench-section">
      <h2>竞品策略</h2>
      <div class="audit-result-note">${escapeHtml("基于 Keyword Gap / Position / Keyword Magic CSV 的证据回答：竞品哪些词在 rank、排名多少、哪个 URL 承接、我有没有承接页、反复出现的长尾结构是什么。没有导入竞品 URL 时不会猜。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.missing || 0)}</b><span>Missing</span></div>
        <div><b>${formatNumber(summary.weak || 0)}</b><span>Weak</span></div>
        <div><b>${formatNumber(summary.untapped || 0)}</b><span>Untapped</span></div>
        <div><b>${formatNumber(summary.competitorPages || 0)}</b><span>Comp. Pages</span></div>
      </div>
      <div class="compact-toolbar">
        <button type="button" data-copy-competitor-evidence="true">复制竞品证据清单</button>
      </div>
      <div class="authority-grid">
        <article class="authority-card">
          <h3>长尾结构</h3>
          ${renderCompetitorPager("competitorPattern", "competitor-pattern", "长尾结构", patternState, activeFilter.patternPageSize, "只来自导入关键词和 Keyword Gap 行；不是实时 Google SERP 抓取。")}
          ${patternState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Pattern</th><th>Count</th><th>Vol.</th><th>Intent</th><th>Page Type</th></tr></thead>
              <tbody>${patternState.rows.map((row) => `<tr><td>${escapeHtml(row.pattern)}</td><td>${formatNumber(row.count)}</td><td>${formatNumber(row.totalVolume)}</td><td>${escapeHtml((row.intents || []).join(", ") || "—")}</td><td>${escapeHtml(row.suggestedPageType || "—")}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无重复长尾结构。导入 Keyword Magic / Keyword Gap 后再刷新。</div>'}
        </article>
        <article class="authority-card">
          <h3>竞品承接页</h3>
          ${renderCompetitorPager("competitorPage", "competitor-page", "竞品承接页", pageState, activeFilter.pagePageSize, "只显示 CSV 里出现的 competitor URL、rank 和关键词聚合；没有 URL 不猜页面。")}
          ${pageState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Competitor</th><th>Keywords</th><th>Best Rank</th><th>Vol.</th><th>URL</th></tr></thead>
              <tbody>${pageState.rows.map((row) => `<tr><td>${escapeHtml(row.competitor || "—")}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatDecimal(row.bestRank)}</td><td>${formatNumber(row.totalVolume)}</td><td>${escapeHtml(shortUrl(row.url || ""))}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无竞品 URL。Keyword Gap CSV 需要包含 Competitor URL。</div>'}
        </article>
        <article class="authority-card">
          <h3>Unmapped Page Owners</h3>
          ${renderCompetitorPager("competitorMissing", "competitor-missing", "Unmapped Page Owners", missingState, activeFilter.missingPageSize, "这些词有竞品 URL，但当前导入里没有已验证的 owned-page 映射；这不会授权创建或发布页面。")}
          ${missingState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Keyword</th><th>Intent</th><th>Vol.</th><th>KD</th><th>Competitor</th><th>Comp. URL</th></tr></thead>
              <tbody>${missingState.rows.map((row) => `<tr><td>${escapeHtml(row.keyword || "")}</td><td>${escapeHtml(row.intent || "unknown")}</td><td>${formatNumber(row.volume)}</td><td>${formatDecimal(row.kd)}</td><td>${escapeHtml(`${row.competitor || "—"} #${formatDecimal(row.competitorPosition)}`)}</td><td>${escapeHtml(shortUrl(row.competitorUrl || ""))}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无未映射的页面归属候选。</div>'}
        </article>
        <article class="authority-card">
          <h3>Existing Page Fit Reviews</h3>
          ${renderCompetitorPager("competitorWeak", "competitor-weak", "Existing Page Fit Reviews", weakState, activeFilter.weakPageSize, "这些词已有映射页面且厂商报告显示相对差异；它只触发意图和页面适配评审，不能诊断原因或授权改 UI。")}
          ${weakState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Keyword</th><th>Intent</th><th>Mine</th><th>My URL</th><th>Comp.</th><th>Comp. URL</th></tr></thead>
              <tbody>${weakState.rows.map((row) => `<tr><td>${escapeHtml(row.keyword || "")}</td><td>${escapeHtml(row.intent || "unknown")}</td><td>${formatDecimal(row.myPosition)}</td><td>${escapeHtml(shortUrl(row.myUrl || ""))}</td><td>${escapeHtml(`${row.competitor || "—"} #${formatDecimal(row.competitorPosition)}`)}</td><td>${escapeHtml(shortUrl(row.competitorUrl || ""))}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无现有页面适配评审候选。</div>'}
        </article>
      </div>
    </section>
  `;
}

function renderCompetitorPager(idPrefix, dataPrefix, label, pageState, pageSize, note) {
  if (!pageState || pageState.total <= pageSize && pageState.totalPages <= 1) {
    return `<div class="audit-result-note">${escapeHtml(`${label}: ${formatNumber(pageState ? pageState.total : 0)} rows. ${note}`)}</div>`;
  }
  return renderPanelPaginationControls(idPrefix, dataPrefix, label, { pageSize }, pageState.total, pageState.page, pageState.totalPages, note);
}

function renderVerificationPanel(state, filter) {
  const verification = state && state.ok ? state : null;
  const summary = verification && verification.summary ? verification.summary : {};
  const allRows = verification ? (verification.taskRows || []) : [];
  const allActions = verification ? (verification.actionItems || []) : [];
  const ledger = verification ? (verification.evidenceLedger || []) : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalRows = Math.max(allRows.length, allActions.length);
  const totalPages = Math.max(1, Math.ceil(totalRows / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const actions = allActions.slice(start, start + activeFilter.pageSize);
  const ledgerRows = ledger.slice(0, 8);
  return `
    <section class="workbench-section">
      <h2>闭环验证中心</h2>
      <div class="audit-result-note">${escapeHtml("这里专门回答：哪些任务真的闭环了，哪些只是 Done，哪些缺 proof，哪些需要重新审计、导入 GSC/排名或 URL Inspection。没有证据不会显示成 verified。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.verified || 0)}</b><span>Verified</span></div>
        <div><b>${formatNumber(summary.readyToVerify || 0)}</b><span>Ready</span></div>
        <div><b>${formatNumber(summary.proofMissing || 0)}</b><span>Missing Proof</span></div>
        <div><b>${formatNumber(summary.actionItems || 0)}</b><span>Actions</span></div>
      </div>
      <div class="audit-result-note">${escapeHtml(`证据账本：${formatNumber(summary.evidenceRows || ledger.length)} rows。Proof provided 才能 verified；follow-up evidence 只是提示你该检查，不会自动关闭任务。`)}</div>
      ${verification ? renderPanelPaginationControls("verificationCenter", "verification-center", "Verification Center", activeFilter, totalRows, currentPage, totalPages, "页面内可用分页读完全部闭环验证行；没有 proof 不会显示成 verified。") : ""}
      <div class="authority-grid">
        <article class="authority-card full">
          <h3>待闭环任务</h3>
          ${rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Priority</th><th>State</th><th>Source</th><th>Proof</th><th>Proof Kind</th><th>Evidence</th><th>Task</th><th>Next</th></tr></thead>
              <tbody>${rows.map((row) => `<tr>
                <td>${escapeHtml(row.priority || "")}</td>
                <td>${escapeHtml(row.closureState || "")}</td>
                <td>${escapeHtml(row.source || "manual")}</td>
                <td>${escapeHtml(row.proofStatus || "missing")}</td>
                <td>${escapeHtml(row.proofKind || "missing")}</td>
                <td>${renderVerificationEvidenceCounts(row.evidenceCounts)}</td>
                <td><b>${escapeHtml(row.title || "")}</b><small>${escapeHtml(row.verdict || "")}</small></td>
                <td>${escapeHtml(row.nextStep || "")}</td>
              </tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无任务验证行。先创建任务、导入数据或刷新任务队列。</div>'}
        </article>
        <article class="authority-card full">
          <h3>下一步动作</h3>
          ${actions.length ? actions.map((item) => `
            <div class="row-card">
              <b>${escapeHtml(`[${item.priority || "P2"}] ${item.title || "Action"}`)}</b>
              <span>${escapeHtml(item.nextStep || "")}</span>
              <small>${escapeHtml(item.url || item.sourceId || item.category || "")}</small>
            </div>
          `).join("") : '<div class="empty compact-empty">当前没有验证动作。注意：这只代表已有数据里没发现缺口，不代表未来排名已保证。</div>'}
        </article>
        <article class="authority-card full">
          <h3>Evidence Ledger</h3>
          ${ledgerRows.length ? ledgerRows.map((item) => `
            <div class="row-card">
              <b>${escapeHtml(`${item.type || "evidence"} ${item.id || ""}`.trim())}</b>
              <span>${escapeHtml(item.summary || "—")}</span>
              <small>${escapeHtml([item.capturedAt || "", item.url || ""].filter(Boolean).join(" · ") || "—")}</small>
            </div>
          `).join("") : '<div class="empty compact-empty">还没有 evidence ledger。导入审计、GSC、URL Inspection、Position Tracking 或 GSC readiness 后会出现。</div>'}
        </article>
      </div>
    </section>
  `;
}

function renderVerificationEvidenceCounts(counts = {}) {
  const pairs = [
    ["audit", counts.pageAudit || 0],
    ["site", counts.siteIssues || 0],
    ["index", counts.urlInspection || 0],
    ["gsc", counts.trafficRows || 0],
    ["rank", counts.rankingRows || 0],
    ["setup", counts.gscReadiness || 0]
  ];
  return `<div class="verification-evidence-counts" aria-label="${escapeAttr(pairs.map(([label, value]) => `${label} ${value}`).join(", "))}">${pairs.map(([label, value]) => `<span>${escapeHtml(label)}:${formatNumber(value)}</span>`).join("")}</div>`;
}

function renderPrdCoveragePanel(state, filter = prdCoverageFilter) {
  const coverage = state && state.ok !== false && state.summary ? state : null;
  const summary = coverage ? coverage.summary || {} : {};
  const verifierEvidence = coverage ? coverage.verifierEvidence || {} : {};
  const closed = coverage ? (coverage.capabilities || coverage.closed || []) : [];
  const limits = coverage ? (coverage.externalLimits || []) : [];
  const actionItems = coverage ? (coverage.actionItems || []) : [];
  const activeFilter = normalizePrdCoverageFilter(filter);
  const actionPageState = paginateRows(actionItems, activeFilter.actionPage, activeFilter.actionPageSize);
  const closedPageState = paginateRows(closed, activeFilter.closedPage, activeFilter.closedPageSize);
  return `
    <section class="workbench-section">
      <h2>PRD 覆盖中心</h2>
      <div class="audit-result-note">${escapeHtml("这里回答：PRD 哪些能力已经有本地实现、verifier 文件和最近本地 verifier 运行证据，哪些仍是外部权限或平台限制。文件存在不等于测试通过；没有运行记录会显示 not_run。")}</div>
      <div class="workbench-actions">
        <button type="button" data-create-prd-coverage-tasks="true">生成 PRD 覆盖任务</button>
        <button type="button" data-attach-prd-verifier-proof="true">附 verifier proof 到任务</button>
        <button type="button" data-attach-prd-external-boundary-proof="true">附外部边界 proof</button>
        <span>${escapeHtml("把 not_run、failed verifier、本机权限和外部边界转成可跟踪任务；创建任务不等于功能完成。")}</span>
      </div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.declaredCapabilities)}</b><span>Declared Capabilities</span></div>
        <div><b>${formatNumber(summary.externalLimits || 0)}</b><span>External Limits</span></div>
        <div><b>${formatNumber(summary.missingVerifierFiles || 0)}</b><span>Missing Verifiers</span></div>
        <div><b>${formatNumber(summary.liveClaims)}</b><span>Live-Claim Findings (${escapeHtml(summary.liveClaimAuditStatus || "not evaluated")})</span></div>
      </div>
      ${coverage ? `
        <div class="mini-kpi-grid">
          <div><b>${formatNumber(verifierEvidence.latestPassedFiles || 0)}</b><span>Latest Passed Files</span></div>
          <div><b>${formatNumber(verifierEvidence.latestFailedFiles || 0)}</b><span>Latest Failed Files</span></div>
          <div><b>${formatNumber(verifierEvidence.notRunFiles || 0)}</b><span>Not Run Files</span></div>
          <div><b>${formatNumber((verifierEvidence.indeterminateFiles || 0) + (verifierEvidence.staleRunFiles || 0))}</b><span>Indeterminate / Stale</span></div>
        </div>
        <div class="audit-result-note">${escapeHtml(verifierEvidence.note || "最近运行证据来自本地 Workbench verifierRuns；它不证明真实排名、点击、收录或收入已经改善。")}</div>
      ` : ""}
      ${coverage ? `
        <div class="authority-grid">
          <article class="authority-card full">
            <h3>下一步行动</h3>
            ${actionItems.length ? `
              ${renderPanelPaginationControls("prdCoverageAction", "prd-coverage-action", "PRD Coverage Action Items", { pageSize: activeFilter.actionPageSize }, actionItems.length, actionPageState.page, actionPageState.totalPages, "页面内可用分页读完全部 PRD 覆盖行动项；行动项不是 SEO 结果 proof。")}
              <table class="data-table compact-table">
                <caption>${escapeHtml("PRD 覆盖行动项。它把 missing verifier、failed verifier、local permission、not_run 和外部边界转成可执行下一步；不会把行动项当作真实 SEO 结果。")}</caption>
                <thead><tr><th>Priority</th><th>Capability</th><th>Issue</th><th>Next</th></tr></thead>
                <tbody>${actionPageState.rows.map((item) => `<tr><td>${escapeHtml(item.priority || "")}</td><td>${escapeHtml(item.capability || "")}</td><td>${escapeHtml(item.title || item.type || "")}</td><td>${escapeHtml(item.nextStep || "")}</td></tr>`).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">当前没有 PRD 覆盖行动项。继续按 Verifier Run Center 定期刷新证据。</div>'}
          </article>
          <article class="authority-card full">
            <h3>能力声明与验证证据</h3>
            ${closed.length ? renderPanelPaginationControls("prdCoverageClosed", "prd-coverage-closed", "PRD Capability Evidence", { pageSize: activeFilter.closedPageSize }, closed.length, closedPageState.page, closedPageState.totalPages, "页面内可用分页读完全部 PRD 已闭环能力证据；文件存在和能力清单不是最近测试通过 proof。") : ""}
            <table class="data-table compact-table">
              <caption>${escapeHtml("完整能力清单。每一行都列出 PRD 能力、覆盖范围、verifier 文件、最近运行证据和当前证据状态。")}</caption>
              <thead><tr><th>Capability</th><th>Scope</th><th>Verifier Files</th><th>Latest Run Evidence</th><th>Status</th></tr></thead>
              <tbody>${closedPageState.rows.map((item) => `<tr><td>${escapeHtml(item.name || "")}</td><td>${escapeHtml(item.scope || "")}</td><td>${escapeHtml((item.verifiers || []).join(", "))}</td><td>${escapeHtml(formatCoverageEvidence(item.evidence || []))}</td><td>${escapeHtml(item.evidenceStatus || "")}</td></tr>`).join("")}</tbody>
            </table>
          </article>
          <article class="authority-card full">
            <h3>外部依赖 / 不可自动化边界</h3>
            ${limits.length ? limits.map((item) => `
              <div class="row-card">
                <b>${escapeHtml(item.name || "")}</b>
                <span>${escapeHtml(item.status || "")}</span>
                <small>${escapeHtml(item.requirement || "")}</small>
              </div>
            `).join("") : '<div class="empty compact-empty">当前没有外部边界记录。</div>'}
          </article>
          <article class="authority-card full">
            <h3>Integrity</h3>
            ${(coverage.integrity || []).map((item) => `<div class="check-row good"><span>✓</span><b>${escapeHtml(item)}</b></div>`).join("")}
          </article>
        </div>
      ` : `<div class="empty">PRD 覆盖未刷新：${escapeHtml(state && (state.status || state.error) || "点击刷新 PRD 覆盖")}</div>`}
    </section>
  `;
}

function formatCoverageEvidence(evidence = []) {
  const rows = (Array.isArray(evidence) ? evidence : []).map((item) => {
    const suffix = item.latestRunAt ? ` @ ${shortDateTime(item.latestRunAt)}` : "";
    return `${item.file}: ${item.runStatus || (item.exists ? "file_present" : "missing_file")}${suffix}`;
  });
  return rows.join("; ");
}

function renderVerifierRunPanel(state) {
  const latest = state && (state.latest || state.run || (Array.isArray(state.runs) ? state.runs[0] : null));
  const proofAttach = state && state.proofAttach ? state.proofAttach : latest && latest.proofAttach || null;
  const suites = state && Array.isArray(state.suites) ? state.suites : [];
  const selectedSuite = state && state.selectedSuite ? state.selectedSuite : "quick";
  const suiteOptions = suites.length ? suites : DEFAULT_VERIFIER_SUITES;
  const results = latest && Array.isArray(latest.results) ? latest.results : [];
  const failed = results.filter((item) => item.resultStatus === "failed" || (!item.resultStatus && item.ok === false));
  const indeterminate = results.filter((item) => ["indeterminate", "stale_run", "local_permission_or_environment"].includes(item.resultStatus));
  const selected = suiteOptions.find((suite) => suite.name === selectedSuite) || suiteOptions[0] || {};
  const selectedPrivileged = Boolean(selected.includesPrivilegedLocalVerifier);
  return `
    <section class="workbench-section verifier-run-panel" aria-label="Verifier 运行中心">
      <h2>Verifier 运行中心</h2>
      <div class="audit-result-note">${escapeHtml("这里可以从网页端运行固定白名单 verifier，结果会写入本地工作台和 Change Log。它验证实现和防幻觉规则，不证明真实排名、点击、收录或收入已经改善。")}</div>
      <div class="verifier-run-form" role="group" aria-label="选择并运行 verifier suite">
        <label for="verifierSuiteSelect">选择验证套件</label>
        <select class="toolbar-select" id="verifierSuiteSelect" aria-describedby="verifierSuiteHelp">
          ${suiteOptions.map((suite) => `<option value="${escapeAttr(suite.name)}"${suite.name === selectedSuite ? " selected" : ""}>${escapeHtml(`${suite.name} (${suite.count || (suite.files || []).length || 0})`)}</option>`).join("")}
        </select>
        <p id="verifierSuiteHelp">${escapeHtml(suites.length
          ? selected.notes || "只运行固定 allowlist verifier，不接受任意命令。"
          : "尚未从本机 Workbench 读取 verifier manifest；不能在前端猜测或运行任何 suite。")}</p>
        <label class="inline-check">
          <input type="checkbox" id="verifierIncludeNetwork"${selectedPrivileged ? "" : " disabled"} aria-describedby="verifierPrivilegeHelp">
          <span>允许本机 Chrome / localhost 权限 verifier</span>
        </label>
        <p id="verifierPrivilegeHelp">${escapeHtml(selectedPrivileged ? "当前 suite 包含 privileged verifier，必须勾选后才会运行；这仍然只运行固定 allowlist 文件。" : "当前 suite 不需要本机 Chrome 或 localhost 权限。")}</p>
        <button type="button" data-run-selected-verifiers="true">运行选中 Verifiers</button>
      </div>
      <div class="workbench-actions">
        <button type="button" data-copy-verifier-report="true">复制 Verifier 运行报告</button>
        <span>${escapeHtml("Quick/full 默认不运行需要本机 Chrome 或 localhost 权限的 privileged verifier。")}</span>
      </div>
      <div class="mini-kpi-grid">
        <div><b>${escapeHtml(latest && latest.summary ? latest.summary.status : state && state.status || "—")}</b><span>Status</span></div>
        <div><b>${formatNumber(latest ? latest.passed : null)}</b><span>Passed Files</span></div>
        <div><b>${formatNumber(latest ? latest.failed : null)}</b><span>Failed Files</span></div>
        <div><b>${formatNumber(latest ? latest.indeterminate : null)}</b><span>Indeterminate Files</span></div>
      </div>
      ${proofAttach ? `
        <div class="mini-kpi-grid" aria-label="PRD verifier proof attach result">
          <div><b>${formatNumber(proofAttach.updated || 0)}</b><span>Proof Attached</span></div>
          <div><b>${formatNumber(proofAttach.skipped || 0)}</b><span>Skipped</span></div>
          <div><b>${formatNumber(proofAttach.noMatch || 0)}</b><span>No Match</span></div>
          <div><b>${escapeHtml(proofAttach.run && proofAttach.run.id || "—")}</b><span>Proof Run</span></div>
        </div>
        <div class="audit-result-note">${escapeHtml("PRD proof attach 只把匹配到的本地 verifier run 摘要写入任务 proof；不会自动标记 verified，也不会证明真实排名、点击、收录或外部平台状态。")}</div>
      ` : ""}
      ${suites.length ? `
        <details class="gsc-config-template">
          <summary>可运行 suite</summary>
          <pre>${escapeHtml(suites.map((suite) => `${suite.name}: ${suite.count} files${suite.includesPrivilegedLocalVerifier ? " · privileged" : ""}\n  ${suite.notes || ""}\n  files: ${(suite.files || []).join(", ")}`).join("\n\n"))}</pre>
        </details>
      ` : ""}
      ${latest ? `
        <table class="data-table compact-table">
          <thead><tr><th>Verifier</th><th>Status</th><th>Passed Assertions</th><th>Failed Assertions</th><th>ms</th></tr></thead>
          <tbody>${results.map((row) => `
            <tr>
              <td>${escapeHtml(row.file || "")}</td>
              <td>${escapeHtml(row.resultStatus || (row.ok === true ? "legacy pass (unbound)" : row.ok === false ? "failed" : "indeterminate"))}</td>
              <td>${formatNumber(row.passedAssertions ?? row.passCount)}</td>
              <td>${formatNumber(row.failedAssertions ?? row.failCount)}</td>
              <td>${formatNumber(row.durationMs || 0)}</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${(failed.length || indeterminate.length) ? `
          <details class="gsc-config-template" open>
            <summary>失败或不确定日志尾部</summary>
            <pre>${escapeHtml([...failed, ...indeterminate].map((row) => `## ${row.file} [${row.resultStatus || "unknown"}]\n${row.failureNote || ""}\n${row.logTail || ""}`).join("\n\n"))}</pre>
          </details>
        ` : '<div class="check-row good"><span>✓</span><b>最新 verifier run 的全部文件都有当前可用 PASS。</b></div>'}
        <ul class="compact-list">${(latest.integrity || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      ` : `<div class="empty">还没有运行记录。选择 suite 后点击“运行选中 Verifiers”会真实执行固定 allowlist，并把结果写入本地工作台。</div>`}
    </section>
  `;
}

function renderQualityPanel(state, filter = qualityFilter) {
  const quality = state && state.ok ? state : null;
  const summary = quality && quality.summary ? quality.summary : {};
  const allRows = quality ? (quality.rows || []) : [];
  const scoredRows = allRows.filter((row) => Number.isFinite(Number(row.qualityScore)));
  const needsDataRows = allRows.filter((row) => row.qualityScore == null || row.qualityScore === "" || row.evidenceStatus === "needs_data");
  const averageScore = Number.isFinite(summary.averageScore) ? summary.averageScore : null;
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>内容质量证据审查</h2>
      <div class="audit-result-note">${escapeHtml("这个模块按页面类型和可比语料检查正文、模板重复、需求与转化证据。分数只是有足够证据页面的本地兼容指标，不是 Google 分数；未知页面保持 needs_data。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${averageScore == null ? "unknown" : formatNumber(averageScore)}</b><span>Comparable Avg</span></div>
        <div><b>${formatNumber(scoredRows.length)}</b><span>Scored Coverage</span></div>
        <div><b>${formatNumber(needsDataRows.length)}</b><span>Needs Data</span></div>
        <div><b>${formatNumber(summary.highRisk || 0)}</b><span>High Risk</span></div>
      </div>
      ${rows.length ? `
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="qualityPageSize" aria-label="内容质量评分每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-quality-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-quality-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前 ${allRows.length} 行，其中 ${scoredRows.length} 行具备可评分证据、${needsDataRows.length} 行需要补数据；第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Content Quality 行。低分只产生人工审查候选，不授权 rewrite、merge、noindex 或发布。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>Status / Score</th><th>Risk</th><th>Page</th><th>Top Gaps</th></tr></thead>
          <tbody>${rows.map((row) => `
            <tr>
              <td>${row.qualityScore == null || row.qualityScore === "" ? "needs_data" : formatNumber(row.qualityScore)}</td>
              <td>${escapeHtml(row.helpfulContentRisk || "")}</td>
              <td>${escapeHtml(shortUrl(row.url || ""))}</td>
              <td>${escapeHtml((row.evidenceNeeded || []).slice(0, 2).join("; ") || row.recommendedAction || "")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
      ` : '<div class="empty">暂无质量评分。先保存/发送页面审计，或运行 Site Audit 抓取，再点击“运行质量评分”。</div>'}
    </section>
  `;
}

function renderSiteProfilePanel(state, audit, filter = siteProfileFilter) {
  const sites = state && Array.isArray(state.sites) ? state.sites : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(sites, activeFilter.page, activeFilter.pageSize);
  const matched = state && state.matched ? state.matched : null;
  const currentHost = audit && audit.raw ? audit.raw.host || safeHostname(audit.url) : "";
  const competitorCount = matched && Array.isArray(matched.competitors) ? matched.competitors.length : 0;
  const competitorStatus = matched ? competitorCount >= 3 && competitorCount <= 5 ? "完整" : competitorCount ? "需补到 3-5 个" : "未设置" : "—";
  return `
    <section class="workbench-section">
      <h2>站点 Profile</h2>
      <div class="audit-result-note">${escapeHtml("多网站工作台入口：保存 Profile 后，导入、任务、报告会按 host 过滤，避免 Alphane、Watcha、WaytoAGI、AICollective 这类不同站点串数据。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(sites.length)}</b><span>Sites</span></div>
        <div><b>${escapeHtml(matched ? "已匹配" : "未匹配")}</b><span>Current</span></div>
        <div><b>${escapeHtml(currentHost || "—")}</b><span>Host</span></div>
        <div><b>${escapeHtml(matched ? matched.framework || "unknown" : "—")}</b><span>Framework</span></div>
      </div>
      ${matched ? `
        <article class="brief-card">
          <b>${escapeHtml(matched.name || matched.host)}</b>
          <span>${escapeHtml(matched.origin || matched.startUrl || "")}</span>
          <small>${escapeHtml(`Competitors：${(matched.competitors || []).join(", ") || "未设置"} · GSC：${matched.gscProperty || "未设置"}`)}</small>
          <small>${escapeHtml(`Sitemap：${(matched.sitemapUrls || []).join(", ") || "未设置"}`)}</small>
        </article>
        <article class="profile-competitor-card">
          <div>
            <b>${escapeHtml(`竞品追踪：${competitorStatus}`)}</b>
            <span>${escapeHtml(`已配置 ${competitorCount} 个竞品。PRD 建议每个站点配置 3-5 个核心竞品，用于 Keyword Gap、SERP、Backlink 和 AI Visibility 对比。`)}</span>
            <label class="profile-competitor-input" for="siteCompetitorsInput">
              <span>核心竞品域名，逗号分隔</span>
              <input
                id="siteCompetitorsInput"
                type="text"
                value="${escapeHtml((matched.competitors || []).join(", "))}"
                aria-describedby="siteCompetitorsHelp"
                placeholder="character.ai, janitorai.com, crushon.ai"
              />
            </label>
            <small id="siteCompetitorsHelp">${escapeHtml("建议 3-5 个。这里只保存配置，不读取竞品真实点击；排名、URL、外链和 AI mention 仍需 CSV/SERP 证据。")}</small>
          </div>
          <div class="profile-competitor-actions">
            <button type="button" data-set-site-competitors="true">设置竞品</button>
            <button type="button" data-copy-site-profile="true">复制站点/竞品配置</button>
          </div>
        </article>
      ` : '<div class="empty">当前页面还没有匹配到站点 Profile。点击“保存当前站点”创建，后续 CSV、任务和报告会按这个 host 归档。</div>'}
      ${sites.length ? `
        ${renderPanelPaginationControls("siteProfile", "site-profile", "Site Profiles", activeFilter, sites.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部站点 Profile；这里只是站点配置，不代表竞品数据已导入。")}
        <table class="data-table compact-table">
          <thead><tr><th>Site</th><th>Host</th><th>Framework</th></tr></thead>
          <tbody>
            ${pageState.rows.map((site) => `<tr><td>${escapeHtml(site.name || site.host)}</td><td>${escapeHtml(site.host || "")}</td><td>${escapeHtml(site.framework || "unknown")}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : ""}
    </section>
  `;
}

function renderJobPanel(state, filter = jobFilter) {
  const allJobs = state && Array.isArray(state.jobs) ? state.jobs : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allJobs, activeFilter.page, activeFilter.pageSize);
  const jobs = pageState.rows;
  const summary = state && state.summary ? state.summary : {};
  return `
    <section class="workbench-section">
      <h2>Job / Snapshot 历史</h2>
      <div class="audit-result-note">${escapeHtml("这里记录工作台写操作：CSV 导入、站点抓取、关键词矩阵、任务创建、提醒生成、GSC/AI/GEO 数据入库。失败也会保留错误原因，不会假装成功。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.succeeded || 0)}</b><span>Succeeded</span></div>
        <div><b>${formatNumber(summary.failed || 0)}</b><span>Failed</span></div>
        <div><b>${formatNumber(summary.running || 0)}</b><span>Running</span></div>
        <div><b>${formatNumber(summary.total || allJobs.length)}</b><span>Total</span></div>
      </div>
      ${jobs.length ? `
        ${renderPanelPaginationControls("job", "job", "Job History", activeFilter, allJobs.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Job / Snapshot 历史；失败记录保留错误原因，不会被当作成功。")}
        <table class="data-table compact-table">
          <thead><tr><th>Type</th><th>Status</th><th>Snapshot</th><th>Message</th><th>Action</th></tr></thead>
          <tbody>${jobs.map((job) => `
            <tr>
              <td>${escapeHtml(job.jobType || "")}</td>
              <td>${escapeHtml(job.status || "")}</td>
              <td>${escapeHtml(job.snapshotId || (job.outputRefs || []).join("; ") || "—")}</td>
              <td>${escapeHtml(job.errorMessage || shortDateTime(job.finishedAt || job.createdAt || ""))}</td>
              <td>${job.status === "failed" ? `<button type="button" data-job-retry="${escapeAttr(job.jobId || "")}">Retry</button>` : "—"}</td>
            </tr>
          `).join("")}</tbody>
        </table>
      ` : '<div class="empty">暂无 Job 历史。导入 CSV、抓取站点、构建关键词矩阵或生成任务后，这里会出现运行记录。</div>'}
    </section>
  `;
}

function renderChangeLogPanel(state, filter = changeLogFilter) {
  const allEvents = state && Array.isArray(state.events) ? state.events : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allEvents, activeFilter.page, activeFilter.pageSize);
  const events = pageState.rows;
  const summary = state && state.summary ? state.summary : {};
  return `
    <section class="workbench-section">
      <h2>Change Log 时间线</h2>
      <div class="audit-result-note">${escapeHtml("这里按时间记录导入、构建、任务状态、提醒状态和 snapshot 创建。它证明工作流发生过什么；排名、点击、收入仍然必须看对应 GSC/GA4/导入证据。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.total || allEvents.length)}</b><span>Events</span></div>
        <div><b>${formatNumber(summary.verifiedTasks || 0)}</b><span>Verified</span></div>
        <div><b>${formatNumber(summary.proofProvided || 0)}</b><span>Proof</span></div>
        <div><b>${formatNumber(summary.failedJobs || 0)}</b><span>Failed Jobs</span></div>
      </div>
      ${events.length ? `
        ${renderPanelPaginationControls("changeLog", "change-log", "Change Log", activeFilter, allEvents.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Change Log 事件；事件证明动作发生过，不自动证明排名、点击或收入改善。")}
        <table class="data-table compact-table">
          <thead><tr><th>Time</th><th>Entity</th><th>Action</th><th>Title</th><th>Proof</th></tr></thead>
          <tbody>${events.map((event) => `
            <tr>
              <td>${escapeHtml(shortDateTime(event.occurredAt || ""))}</td>
              <td>${escapeHtml(`${event.entityType || "event"} ${event.entityId || ""}`.trim())}</td>
              <td>${escapeHtml(event.action || "")}</td>
              <td>${escapeHtml(event.title || event.url || event.keyword || "—")}</td>
              <td>${escapeHtml(event.proofStatus || "—")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
      ` : '<div class="empty">暂无 Change Log。刷新后会从 Job、Snapshot、Task 自动重建时间线；之后的任务/提醒状态变化会写入明确事件。</div>'}
      ${state && state.integrity && state.integrity.length ? `<div class="audit-result-note">${escapeHtml(state.integrity.join(" "))}</div>` : ""}
    </section>
  `;
}

function renderSchedulePanel(state) {
  const schedules = state && Array.isArray(state.schedules) ? state.schedules : [];
  const summary = state && state.summary ? state.summary : {};
  return `
    <section class="workbench-section">
      <h2>网页端运行计划</h2>
      <div class="audit-result-note">${escapeHtml("这里保存 daily/weekly SEO 运行计划和下一次运行时间。它只是网页端可见配置，不会安装系统 cron，也不会通过小七/OpenClaw 提醒；真正跑过必须有 Job 历史。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.active || 0)}</b><span>Active</span></div>
        <div><b>${formatNumber(summary.paused || 0)}</b><span>Paused</span></div>
        <div><b>${formatNumber(summary.daily || 0)}</b><span>Daily</span></div>
        <div><b>${formatNumber(summary.weekly || 0)}</b><span>Weekly</span></div>
      </div>
      <div class="compact-toolbar">
        <button type="button" data-copy-schedule-runbook="true">复制运行清单</button>
      </div>
      ${schedules.length ? `
        <table class="data-table compact-table">
          <thead><tr><th>Name</th><th>Status</th><th>When</th><th>Next</th><th>Modules</th></tr></thead>
          <tbody>${schedules.map((schedule) => `
            <tr>
              <td>${escapeHtml(schedule.name || schedule.id || "")}</td>
              <td>${escapeHtml(schedule.status || "")}</td>
              <td>${escapeHtml(schedule.frequency === "weekly" ? `${schedule.dayOfWeek || ""} ${schedule.timeLocal || ""}` : `${schedule.frequency || ""} ${schedule.timeLocal || ""}`)}</td>
              <td>${escapeHtml(shortDateTime(schedule.nextRunAt || ""))}</td>
              <td>${escapeHtml((schedule.modules || []).join(", ") || "—")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
      ` : '<div class="empty">暂无运行计划。点击“初始化计划”会创建一个 daily 轻量刷新和一个 weekly 完整 SEO snapshot 配置。</div>'}
      ${state && state.integrity && state.integrity.length ? `<div class="audit-result-note">${escapeHtml(state.integrity.join(" "))}</div>` : ""}
    </section>
  `;
}

function renderAgentReviewPanel(state, filter = agentReviewFilter) {
  const review = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : review && review.summary || {};
  const agents = review && Array.isArray(review.agents) ? review.agents : [];
  const allRecommendations = review && Array.isArray(review.recommendations) ? review.recommendations : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allRecommendations, activeFilter.page, activeFilter.pageSize);
  const recommendations = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>Agent Review 策略层</h2>
      <div class="audit-result-note">${escapeHtml("这里把 Technical、GSC、Keyword、Content Quality、Competitor、Backlink、AI Visibility、UX Conversion 和 Reviewer 的证据合成一张专家审查表。每张卡都有证据边界；inference 不会伪装成原始事实，也不会生成原始事实。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${review ? formatNumber(summary.agents || agents.length) : "—"}</b><span>Agents</span></div>
        <div><b>${review ? formatNumber(summary.highRisk || 0) : "—"}</b><span>High Risk</span></div>
        <div><b>${review ? formatNumber(summary.lowConfidence || 0) : "—"}</b><span>Low Conf.</span></div>
        <div><b>${review ? formatNumber(summary.recommendations || 0) : "—"}</b><span>Recs</span></div>
      </div>
      ${review ? `
        <div class="authority-grid">
          ${agents.map((agent) => `
            <article class="authority-card">
              <h3>${escapeHtml(agent.name || agent.id || "Agent")}</h3>
              <p>${escapeHtml(agent.finding || "")}</p>
              <small>${escapeHtml(`risk=${agent.risk || "unknown"} · confidence=${formatNumber(agent.confidence)} · evidence=${formatNumber(agent.evidenceCount)} · inference=${agent.inference ? "yes" : "no"}`)}</small>
              <small>${escapeHtml(agent.recommendation || "")}</small>
              <small>${escapeHtml(`边界：${agent.boundary || ""}`)}</small>
            </article>
          `).join("")}
        </div>
        ${recommendations.length ? `
          ${renderPanelPaginationControls("agentReview", "agent-review", "Agent Recommendations", activeFilter, allRecommendations.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Agent Review recommendations；recommendation 是证据合成建议，不是原始事实。")}
          <table class="data-table compact-table">
            <thead><tr><th>Priority</th><th>Agent</th><th>Action</th><th>Proof</th></tr></thead>
            <tbody>${recommendations.map((rec) => `
              <tr>
                <td>${escapeHtml(rec.priority || "")}</td>
                <td>${escapeHtml(rec.sourceAgent || "")}</td>
                <td>${escapeHtml(rec.action || rec.title || "")}</td>
                <td>${escapeHtml(rec.proofNeeded || "")}</td>
              </tr>
            `).join("")}</tbody>
          </table>
        ` : '<div class="empty compact-empty">当前没有 Reviewer recommendations。</div>'}
        ${review.integrity && review.integrity.length ? `<div class="audit-result-note">${escapeHtml(review.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Agent Review。先导入/构建基础模块，然后点“构建 Agent Review”。</div>'}
    </section>
  `;
}

function renderPositionTrackingPanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const rows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const losers = snapshot && Array.isArray(snapshot.losers) ? snapshot.losers : rows.filter((row) => row.status === "down");
  const lost = snapshot && Array.isArray(snapshot.lost) ? snapshot.lost : rows.filter((row) => row.status === "lost");
  const winners = snapshot && Array.isArray(snapshot.winners) ? snapshot.winners : rows.filter((row) => row.status === "up");
  const visibleSource = [...lost, ...losers, ...winners, ...rows.filter((row) => !["lost", "down", "up"].includes(row.status || ""))];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(visibleSource.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const visible = visibleSource.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>Position Tracking 排名变化</h2>
      <div class="audit-result-note">${escapeHtml("这里展示导入的 Position Tracking CSV：当前排名、上次排名、变化、lost/down/up/new。没有导入排名 CSV 时不会猜排名，也不会抓 Google。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.rows || rows.length) : "—"}</b><span>Keywords</span></div>
        <div><b>${snapshot ? formatNumber(summary.lost || lost.length) : "—"}</b><span>Lost</span></div>
        <div><b>${snapshot ? formatNumber(summary.losers || losers.length) : "—"}</b><span>Losers</span></div>
        <div><b>${snapshot ? formatNumber(summary.winners || winners.length) : "—"}</b><span>Winners</span></div>
      </div>
      ${snapshot ? `
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="positionTrackingPageSize" aria-label="Position Tracking 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-position-tracking-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-position-tracking-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前 Position Tracking 可执行行 ${visibleSource.length} 条，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部排名变化；排名只来自导入 CSV。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>Status</th><th>Keyword</th><th>Current</th><th>Previous</th><th>Change</th><th>URL</th></tr></thead>
          <tbody>${visible.map((row) => `
            <tr>
              <td>${escapeHtml(row.status || "")}</td>
              <td>${escapeHtml(row.keyword || "")}</td>
              <td>${escapeHtml(displayMetric(row.position))}</td>
              <td>${escapeHtml(displayMetric(row.previous))}</td>
              <td>${escapeHtml(displayMetric(row.difference))}</td>
              <td>${escapeHtml(row.url || "—")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Position Tracking 快照。先导入 Semrush Position Tracking CSV，或点击“构建 Position Tracking”从已导入 CSV 生成快照。</div>'}
    </section>
  `;
}

function renderKeywordIntelligencePanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allOpportunities = snapshot && Array.isArray(snapshot.opportunities) ? snapshot.opportunities : [];
  const allQuestions = snapshot && Array.isArray(snapshot.questions) ? snapshot.questions : [];
  const allModifiers = snapshot && Array.isArray(snapshot.modifiers) ? snapshot.modifiers : [];
  const allSerp = snapshot && Array.isArray(snapshot.serpFeatures) ? snapshot.serpFeatures : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalRows = Math.max(allOpportunities.length, allQuestions.length, allModifiers.length, allSerp.length);
  const totalPages = Math.max(1, Math.ceil(totalRows / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const opportunities = allOpportunities.slice(start, start + activeFilter.pageSize);
  const questions = allQuestions.slice(start, start + activeFilter.pageSize);
  const modifiers = allModifiers.slice(start, start + activeFilter.pageSize);
  const serp = allSerp.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>Keyword Intelligence</h2>
      <div class="audit-result-note">${escapeHtml("这里只使用导入的 Keyword Overview / Keyword Magic CSV。第三方 volume、KD、intent 只能排序 review candidates，不能产生 P0/P1、个性化难度或排名因果结论。默认先映射现有页面；FAQ、schema、内链和可见内容改动仍需适用性证据、UX review 与发布审批。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.keywords || snapshot.rowCount || 0) : "—"}</b><span>Keywords</span></div>
        <div><b>${snapshot ? formatNumber(summary.totalVolume || 0) : "—"}</b><span>Volume</span></div>
        <div><b>${snapshot ? formatNumber(summary.questions || 0) : "—"}</b><span>Questions</span></div>
        <div><b>${snapshot ? formatNumber(summary.opportunities || 0) : "—"}</b><span>Opps</span></div>
        <div><b>${snapshot ? formatNumber(summary.existingPageMappingOpportunities || 0) : "—"}</b><span>Page Maps</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("keywordIntelligence", "keyword-intelligence", "Keyword Intelligence", activeFilter, totalRows, currentPage, totalPages, "页面内可用分页读完全部 Keyword Intelligence 队列；搜索量/KD 只来自导入 CSV。")}
        <div class="authority-grid">
          <article class="authority-card full">
            <h3>Keyword Review Queue</h3>
            ${opportunities.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Priority</th><th>Keyword</th><th>Intent</th><th>Volume</th><th>KD</th><th>Review Type</th><th>Existing Page</th></tr></thead>
                <tbody>${opportunities.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.priority || "")}</td>
                    <td>${escapeHtml(row.keyword || "")}</td>
                    <td>${escapeHtml(row.intent || "unknown")}</td>
                    <td>${formatNumber(row.volume)}</td>
                    <td>${escapeHtml(displayMetric(row.kd))}</td>
                    <td>${escapeHtml(row.opportunityType || "monitor")}</td>
                    <td>${escapeHtml(row.existingPageUrl || "Needs mapping")}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有关键词机会。先导入 Keyword Overview / Keyword Magic CSV，或检查 volume/KD/intent 字段。</div>'}
          </article>
          <article class="authority-card">
            <h3>Question Intent Review</h3>
            ${questions.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Question</th><th>Volume</th><th>KD</th><th>SERP</th></tr></thead>
                <tbody>${questions.map((row) => `<tr><td>${escapeHtml(row.keyword)}</td><td>${formatNumber(row.volume)}</td><td>${escapeHtml(displayMetric(row.kd))}</td><td>${escapeHtml((row.serpFeatures || []).join(", ") || "—")}</td></tr>`).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有 question-style keywords。CSV 没有问题词时不会猜 FAQ。</div>'}
          </article>
          <article class="authority-card">
            <h3>Modifier Clusters</h3>
            ${modifiers.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Modifier</th><th>Keywords</th><th>Volume</th><th>Examples</th></tr></thead>
                <tbody>${modifiers.map((row) => `<tr><td>${escapeHtml(row.modifier)}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatNumber(row.totalVolume)}</td><td>${escapeHtml((row.examples || []).slice(0, 2).join("; "))}</td></tr>`).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有 modifier cluster。导入更多 Keyword Magic rows 后会更有用。</div>'}
          </article>
          <article class="authority-card full">
            <h3>SERP Features</h3>
            ${serp.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Feature</th><th>Keywords</th><th>Volume</th><th>Examples</th></tr></thead>
                <tbody>${serp.map((row) => `<tr><td>${escapeHtml(row.feature)}</td><td>${formatNumber(row.keywordCount)}</td><td>${formatNumber(row.totalVolume)}</td><td>${escapeHtml((row.examples || []).slice(0, 3).join("; "))}</td></tr>`).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有 SERP feature 字段。CSV 没有时不会编 PAA/Sitelinks。</div>'}
          </article>
        </div>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Keyword Intelligence 快照。先导入 Keyword Overview / Keyword Magic CSV，然后点“构建 Keyword Intelligence”。</div>'}
    </section>
  `;
}

function renderOnPageIdeasPanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allPages = snapshot && Array.isArray(snapshot.pages) ? snapshot.pages : [];
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(Math.max(allPages.length, allRows.length) / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const pages = allPages.slice(start, start + activeFilter.pageSize);
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>On Page SEO Ideas</h2>
      <div class="audit-result-note">${escapeHtml("这里展示导入的 Semrush On Page SEO Checker ideas：按页面聚合，生成可执行任务。没有 CSV 不会猜 184 ideas/29 pages，也不会把建议当已修复。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.rows || snapshot.rowCount || 0) : "—"}</b><span>Ideas</span></div>
        <div><b>${snapshot ? formatNumber(summary.pages || snapshot.pageCount || 0) : "—"}</b><span>Pages</span></div>
        <div><b>${snapshot ? formatNumber(summary.p1 || 0) : "—"}</b><span>P1</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="onPageIdeasPageSize" aria-label="On Page Ideas 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-on-page-ideas-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-on-page-ideas-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前 On Page Ideas：${allRows.length} 条 idea / ${allPages.length} 个页面，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 On Page SEO Ideas；没有 CSV 不会猜数量。`)}</div>
        ${pages.length ? `
          <table class="data-table compact-table">
            <thead><tr><th>Page</th><th>Ideas</th><th>P1</th><th>Types</th><th>Top Idea</th></tr></thead>
            <tbody>${pages.map((page) => `
              <tr>
                <td>${escapeHtml(page.page || "")}</td>
                <td>${escapeHtml(displayMetric(page.ideaCount))}</td>
                <td>${escapeHtml(displayMetric(page.p1))}</td>
                <td>${escapeHtml((page.types || []).join(", ") || "—")}</td>
                <td>${escapeHtml(page.topIdeas && page.topIdeas[0] ? page.topIdeas[0].idea : "—")}</td>
              </tr>
            `).join("")}</tbody>
          </table>
        ` : ""}
        ${rows.length ? `
          <table class="data-table compact-table">
            <thead><tr><th>Priority</th><th>Page</th><th>Type</th><th>Idea</th><th>Difficulty</th></tr></thead>
            <tbody>${rows.map((row) => `
              <tr>
                <td>${escapeHtml(row.priority || "")}</td>
                <td>${escapeHtml(row.page || row.url || "")}</td>
                <td>${escapeHtml(row.ideaType || row.type || "")}</td>
                <td>${escapeHtml(row.idea || row.recommendation || "")}</td>
                <td>${escapeHtml(row.difficulty || "—")}</td>
              </tr>
            `).join("")}</tbody>
          </table>
        ` : ""}
        ${!allPages.length && allRows.length ? `<div class="empty compact-empty">${escapeHtml(`已导入 ${allRows.length} 条 ideas，但没有可聚合页面。`)}</div>` : ""}
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 On Page Ideas 快照。先导入 Semrush On Page Ideas CSV，或点击“构建 On Page Ideas”从已导入 CSV 生成页面建议和任务。</div>'}
    </section>
  `;
}

function renderBacklinkIntelligencePanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allDomains = snapshot && Array.isArray(snapshot.domains) ? snapshot.domains : [];
  const allAnchors = snapshot && Array.isArray(snapshot.anchors) ? snapshot.anchors : [];
  const allRisks = snapshot && Array.isArray(snapshot.risks) ? snapshot.risks : [];
  const allOpportunities = snapshot && Array.isArray(snapshot.opportunities) ? snapshot.opportunities : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalRows = Math.max(allDomains.length, allAnchors.length, allRisks.length, allOpportunities.length);
  const totalPages = Math.max(1, Math.ceil(totalRows / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const domains = allDomains.slice(start, start + activeFilter.pageSize);
  const anchors = allAnchors.slice(start, start + activeFilter.pageSize);
  const risks = allRisks.slice(start, start + activeFilter.pageSize);
  const opportunities = allOpportunities.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>Backlink Intelligence</h2>
      <div class="audit-result-note">${escapeHtml("这里只使用导入的 Backlink Analytics / Backlink Audit CSV。供应商 action、原始 toxic score 和本地复核带分开保存；Authority Score、DA、DR 不跨指标平均；非自有目标不是自动确认的竞品。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.referringDomains) : "—"}</b><span>Ref Domains</span></div>
        <div><b>${snapshot ? formatNumber(summary.riskLinks) : "—"}</b><span>Risk Links</span></div>
        <div><b>${snapshot ? formatNumber(summary.outreachOpportunities) : "—"}</b><span>Outreach</span></div>
        <div><b>${snapshot ? formatNumber(summary.lostLinks) : "—"}</b><span>Lost Links</span></div>
        <div><b>${snapshot ? formatNumber(summary.moneyAnchorRisks) : "—"}</b><span>Anchor Risk</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks ?? snapshot.taskCount) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("backlinkIntelligence", "backlink-intelligence", "Backlink Intelligence", activeFilter, totalRows, currentPage, totalPages, "页面内可用分页读完全部 Backlink Intelligence 行；外链权重和风险只来自导入 CSV。")}
        <div class="authority-grid">
          <article class="authority-card full">
            <h3>Domain Review Queue</h3>
            ${domains.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Domain</th><th>Backlinks</th><th>Authority metrics</th><th>Review</th><th>Vendor disavow</th><th>Declared candidate</th><th>Status</th></tr></thead>
                <tbody>${domains.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.domain || "")}</td>
                    <td>${formatNumber(row.backlinks || 0)}</td>
                    <td>${escapeHtml(formatAuthorityMetricGroupsForUi(row.authorityMetricGroups))}</td>
                    <td>${formatNumber(row.riskLinks || 0)}</td>
                    <td>${formatNumber(row.disavowCandidates || 0)}</td>
                    <td>${formatNumber(row.competitorLinks || 0)}</td>
                    <td>${escapeHtml(row.reviewStatus || "monitor")}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有可展示的 referring domains。先导入 Backlink Analytics CSV。</div>'}
          </article>
          <article class="authority-card">
            <h3>Risk / Disavow Review</h3>
            ${risks.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Status</th><th>Raw toxic</th><th>Vendor action</th><th>Review band</th><th>Source</th></tr></thead>
                <tbody>${risks.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.reviewStatus || "manual_review")}</td>
                    <td>${escapeHtml(displayMetric(row.rawToxicScore))}</td>
                    <td>${escapeHtml(row.vendorAction || "not provided")}</td>
                    <td>${escapeHtml(row.heuristicReviewBand || "needs_data")}</td>
                    <td>${escapeHtml(shortUrl(row.sourceUrl || ""))}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : `<div class="empty compact-empty">${escapeHtml(summary.riskAssessmentStatus === "unavailable" ? "没有导入 Backlink Audit，外链风险状态未知。" : "没有观察到较高复核候选；这不证明所有外链安全。")}</div>`}
          </article>
          <article class="authority-card">
            <h3>Declared Competitor Candidates</h3>
            ${opportunities.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Authority</th><th>Anchor</th><th>Target</th><th>Source</th></tr></thead>
                <tbody>${opportunities.map((row) => `
                  <tr>
                    <td>${escapeHtml(authorityMetricLabelForUi(row))}</td>
                    <td>${escapeHtml(row.anchor || "—")}</td>
                    <td>${escapeHtml(row.targetHost || shortUrl(row.targetUrl || ""))}</td>
                    <td>${escapeHtml(shortUrl(row.sourceUrl || ""))}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有已配置竞品的候选行；普通非自有目标不会自动升级为竞品机会。</div>'}
          </article>
          <article class="authority-card full">
            <h3>Anchor Text Patterns</h3>
            ${anchors.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Anchor</th><th>Count</th><th>Hosts</th><th>Risk</th><th>Source Hosts</th></tr></thead>
                <tbody>${anchors.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.anchor || "")}</td>
                    <td>${formatNumber(row.count || 0)}</td>
                    <td>${formatNumber(row.sourceHostCount || 0)}</td>
                    <td>${escapeHtml(row.risk || "normal")}</td>
                    <td>${escapeHtml((row.sourceHosts || []).slice(0, 3).join(", ") || "—")}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有锚文本数据。导入 Backlink Analytics / Audit CSV 后会显示。</div>'}
          </article>
        </div>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Backlink Intelligence 快照。先导入 Backlink Analytics / Backlink Audit CSV，然后点“构建 Backlink Intelligence”。</div>'}
    </section>
  `;
}

function renderAiVisibilityIntelligencePanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allPrompts = snapshot && Array.isArray(snapshot.prompts) ? snapshot.prompts : [];
  const allCompetitors = snapshot && Array.isArray(snapshot.competitors) ? snapshot.competitors : [];
  const allCitations = snapshot && Array.isArray(snapshot.citations) ? snapshot.citations : [];
  const allPlatforms = snapshot && Array.isArray(snapshot.platforms) ? snapshot.platforms : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalRows = Math.max(allPrompts.length, allCompetitors.length, allCitations.length, allPlatforms.length);
  const totalPages = Math.max(1, Math.ceil(totalRows / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const prompts = allPrompts.slice(start, start + activeFilter.pageSize);
  const competitors = allCompetitors.slice(start, start + activeFilter.pageSize);
  const citations = allCitations.slice(start, start + activeFilter.pageSize);
  const platforms = allPlatforms.slice(start, start + activeFilter.pageSize);
  const snapshotDisclosure = aiCollectionDisclosure(state && state.collection, state && state.count || 0, "intelligence snapshots");
  const citationTotal = snapshot && snapshot.totals && Number.isFinite(Number(snapshot.totals.citations)) ? Number(snapshot.totals.citations) : null;
  const citationDisclosure = citationTotal == null
    ? `当前返回 ${allCitations.length} 条 citation rows，总数未知。`
    : snapshot && snapshot.truncation && snapshot.truncation.citations
      ? `当前返回 ${allCitations.length}/${citationTotal} 条 citation rows；这是截断窗口。`
      : `当前返回全部 ${citationTotal} 条 citation rows。`;
  return `
    <section class="workbench-section">
      <h2>AI Visibility Intelligence</h2>
      <div class="audit-result-note">${escapeHtml(`这里只使用导入的 AI Visibility prompt CSV。Mention rate、citation、competitor mention、AI Overview 都是导入观察，不代表全网实时 AI 搜索覆盖；没有 CSV 时不会编造 AI 可见性。${snapshotDisclosure} ${citationDisclosure}`)}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.prompts || snapshot.rowCount || 0) : "—"}</b><span>Prompts</span></div>
        <div><b>${snapshot && summary.observedMentions ? formatPct(summary.mentionRate) : "—"}</b><span>Mention Rate</span></div>
        <div><b>${snapshot ? formatNumber(summary.mentionGaps || 0) : "—"}</b><span>Mention Gaps</span></div>
        <div><b>${snapshot ? formatNumber(summary.citationGaps || 0) : "—"}</b><span>Citation Gaps</span></div>
        <div><b>${snapshot ? formatNumber(summary.competitors || 0) : "—"}</b><span>Competitors</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("aiVisibilityIntelligence", "ai-visibility-intelligence", "AI Visibility Intelligence", activeFilter, totalRows, currentPage, totalPages, `页面内分页只覆盖当前返回窗口。${citationDisclosure} 不会编 AI 提及。`)}
        <div class="authority-grid">
          <article class="authority-card full">
            <h3>Prompt Gap Queue</h3>
            ${prompts.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Gap</th><th>Prompt</th><th>Platform</th><th>Brand</th><th>Competitors</th><th>Action</th></tr></thead>
                <tbody>${prompts.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.gapType || "covered")}</td>
                    <td>${escapeHtml(row.prompt || "")}</td>
                    <td>${escapeHtml(row.platform || "manual")}</td>
                    <td>${escapeHtml(aiMentionLabel(row.mentionedBrand))}</td>
                    <td>${escapeHtml((row.competitorsMentioned || []).join(", ") || "—")}</td>
                    <td>${escapeHtml(row.recommendedAction || "")}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有 prompt 观察。先导入 AI Visibility CSV。</div>'}
          </article>
          <article class="authority-card">
            <h3>Competitor Mentions</h3>
            ${competitors.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Competitor</th><th>Prompts</th><th>Brand Missing</th><th>Platforms</th></tr></thead>
                <tbody>${competitors.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.competitor || "")}</td>
                    <td>${formatNumber(row.promptCount || 0)}</td>
                    <td>${formatNumber(row.brandMissingCount || 0)}</td>
                    <td>${escapeHtml((row.platforms || []).join(", ") || "—")}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有竞品提及数据。CSV 中没有 competitors 时不会猜。</div>'}
          </article>
          <article class="authority-card">
            <h3>Citations</h3>
            ${citations.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Owned</th><th>Host</th><th>Prompt</th><th>URL</th></tr></thead>
                <tbody>${citations.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.owned ? "owned" : "other")}</td>
                    <td>${escapeHtml(row.host || "—")}</td>
                    <td>${escapeHtml(row.prompt || "")}</td>
                    <td>${escapeHtml(shortUrl(row.url || ""))}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有 citation URL。没有引用时保持空，不会补假链接。</div>'}
          </article>
          <article class="authority-card full">
            <h3>Platform Summary</h3>
            ${platforms.length ? `
              <table class="data-table compact-table">
                <thead><tr><th>Platform</th><th>Prompts</th><th>Mentions</th><th>Mention Rate</th><th>Mention Gaps</th><th>Citation Gaps</th></tr></thead>
                <tbody>${platforms.map((row) => `
                  <tr>
                    <td>${escapeHtml(row.platform || "manual")}</td>
                    <td>${formatNumber(row.prompts || 0)}</td>
                    <td>${formatNumber(row.mentions || 0)}</td>
                    <td>${formatPct(row.mentionRate)}</td>
                    <td>${formatNumber(row.mentionGaps || 0)}</td>
                    <td>${formatNumber(row.citationGaps || 0)}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            ` : '<div class="empty compact-empty">没有平台统计。导入 prompt rows 后会显示。</div>'}
          </article>
        </div>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 AI Visibility Intelligence 快照。先导入 AI Visibility CSV，然后点“构建 AI Visibility Intelligence”。</div>'}
    </section>
  `;
}

function renderDecayFreshnessPanel(state, filter = decayFreshnessFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allRows, activeFilter.page, activeFilter.pageSize);
  const rows = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>Decay / Freshness</h2>
      <div class="audit-result-note">${escapeHtml("这里只用可追溯的 GSC 观察和明确的时效证据。流量下降先标 observed/uncertain；页面年龄本身不代表内容过期，任何可见改动仍需桌面与移动 UX Guard。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.rows || snapshot.rowCount || 0) : "—"}</b><span>Pages</span></div>
        <div><b>${snapshot ? displayMetric(summary.observedChanges) : "—"}</b><span>Observed</span></div>
        <div><b>${snapshot ? displayMetric(summary.statisticallyUncertain) : "—"}</b><span>Uncertain</span></div>
        <div><b>${snapshot ? displayMetric(summary.freshnessManualReview) : "—"}</b><span>Freshness Review</span></div>
        <div><b>${snapshot ? displayMetric(summary.needsData) : "—"}</b><span>Needs Data</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("decayFreshness", "decay-freshness", "Decay / Freshness rows", activeFilter, allRows.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部行；低样本、时间意图或混杂因素不完整时必须保持 needs_data / statistically_uncertain。")}
        <table class="data-table compact-table">
          <thead><tr><th>Review</th><th>Outcome</th><th>Freshness</th><th>Page</th><th>Prev Clicks</th><th>Recent Clicks</th><th>Change</th><th>Reason</th></tr></thead>
          <tbody>${rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.status || "")}</td>
              <td>${escapeHtml(row.outcomeStatus || "")}</td>
              <td>${escapeHtml(row.freshnessStatus || "")}</td>
              <td>${escapeHtml(row.page || "")}</td>
              <td>${escapeHtml(displayMetric(row.previousClicks))}</td>
              <td>${escapeHtml(displayMetric(row.recentClicks))}</td>
              <td>${escapeHtml(row.clickChangePct === "" || row.clickChangePct == null ? "—" : formatPct(row.clickChangePct))}</td>
              <td>${escapeHtml(row.reason || "")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Decay/Freshness 快照。先导入带 date 的 GSC CSV，或在已有多个 GSC 快照后点击“构建 Decay/Freshness”。</div>'}
    </section>
  `;
}

function renderFrameworkTemplatePanel(state, filter = frameworkTemplateFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allTemplates = snapshot && Array.isArray(snapshot.templates) ? snapshot.templates : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allTemplates, activeFilter.page, activeFilter.pageSize);
  const templates = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>框架修复模板</h2>
      <div class="audit-result-note">${escapeHtml("这里把任务转换成框架级修复模板：Next.js App Router、Next.js Pages Router、Nuxt、WordPress、Shopify、Static HTML 或 Generic。模板只是开发指引，不会自动改线上代码。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.templates || snapshot.templateCount || 0) : "—"}</b><span>Templates</span></div>
        <div><b>${escapeHtml(snapshot ? snapshot.framework || "generic" : "—")}</b><span>Framework</span></div>
        <div><b>${snapshot ? formatNumber(Object.keys(summary.categoryCounts || {}).length) : "—"}</b><span>Categories</span></div>
        <div><b>${snapshot ? formatNumber(Object.keys(summary.frameworkCounts || {}).length) : "—"}</b><span>Types</span></div>
      </div>
      ${templates.length ? `
        ${renderPanelPaginationControls("frameworkTemplate", "framework-template", "Framework Templates", activeFilter, allTemplates.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Framework Fix Templates；模板只是开发指引，不会自动改线上代码。")}
        <table class="data-table compact-table">
          <thead><tr><th>Task</th><th>Framework</th><th>Category</th><th>Files</th></tr></thead>
          <tbody>${templates.map((item) => `
            <tr>
              <td>${escapeHtml(item.title || item.taskId || "")}</td>
              <td>${escapeHtml(item.frameworkLabel || item.framework || "")}</td>
              <td>${escapeHtml(item.category || "")}</td>
              <td>${escapeHtml((item.files || []).join(", ") || "—")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有框架模板。先保存站点 profile 的 framework，再生成任务，然后点击“构建框架模板”。每个任务卡也可以单独复制 Template。</div>'}
    </section>
  `;
}

function renderFrameworkPatchPanel(state, filter = frameworkPatchFilter) {
  const plan = state && (state.latest || state.plan || state);
  const files = plan && Array.isArray(plan.files) ? plan.files : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(files, activeFilter.page, activeFilter.pageSize);
  const applicationPackage = plan && plan.package ? plan.package : state && state.package ? state.package : null;
  return `
    <section class="workbench-section">
      <h2>框架 Patch Plan</h2>
      <div class="audit-result-note">${escapeHtml("这里生成可复制的 patch plan 和 PR body，但不直接改仓库、不声称已经上线。")}</div>
      <form class="framework-repo-form" data-framework-repo-form="true" aria-label="保存框架仓库路径">
        <label>
          <span>本机 repo 路径</span>
          <input name="repositoryPath" value="${escapeAttr(plan && plan.repoPath || "")}" placeholder="/absolute/path/site-repo" autocomplete="off">
        </label>
        <button type="submit">保存路径并重新生成</button>
        <p>只保存本机路径到站点 Profile；不会读取、修改、git apply、commit、push 或创建 PR。</p>
      </form>
      <div class="workbench-actions">
        <button type="button" data-copy-framework-application-package="true">复制 Patch 交付包</button>
        <button type="button" data-copy-framework-handoff="true">复制 Patch Handoff</button>
        <span>${escapeHtml("交付包/Handoff 包含分支、测试、上线、回滚、PR body、patch plan 和 proof 字段；不会读取或修改代码。")}</span>
      </div>
      <div class="mini-kpi-grid">
        <div><b>${escapeHtml(plan && plan.frameworkLabel || plan && plan.framework || "—")}</b><span>Framework</span></div>
        <div><b>${formatNumber(plan && plan.taskCount != null ? plan.taskCount : 0)}</b><span>Tasks</span></div>
        <div><b>${formatNumber(plan && plan.fileCount != null ? plan.fileCount : files.length)}</b><span>Files</span></div>
        <div><b>${escapeHtml(plan && plan.mode || "dry-run")}</b><span>Mode</span></div>
      </div>
      ${applicationPackage ? `
        <section class="source-status-card active" aria-label="Patch application package summary">
          <div class="source-status-head">
            <span class="traffic-eyebrow">Manual Application Package</span>
            <b>${escapeHtml(applicationPackage.suggestedBranch || "branch not generated")}</b>
            <small>${escapeHtml(`Repo: ${applicationPackage.repositoryPath || "not configured"}`)}</small>
          </div>
          <div class="source-facts">
            <div><span>Tests</span><b>${formatNumber((applicationPackage.testCommands || []).length)}</b></div>
            <div><span>Proof fields</span><b>${formatNumber((applicationPackage.proofFields || []).length)}</b></div>
            <div><span>Rollout</span><b>${formatNumber((applicationPackage.rolloutChecklist || []).length)}</b></div>
            <div><span>Rollback</span><b>${formatNumber((applicationPackage.rollbackChecklist || []).length)}</b></div>
          </div>
        </section>
      ` : ""}
      ${files.length ? `
        ${renderPanelPaginationControls("frameworkPatch", "framework-patch", "Patch files to review", activeFilter, files.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Patch Plan 文件清单；这里仍然是 dry-run，不读取或修改仓库。")}
        <table class="data-table">
          <thead><tr><th>Files to review</th></tr></thead>
          <tbody>${pageState.rows.map((file) => `<tr><td>${escapeHtml(file)}</td></tr>`).join("")}</tbody>
        </table>
      ` : '<div class="empty">还没有 patch plan。先生成任务和框架模板，再点“生成 Patch Plan”。</div>'}
      ${plan && plan.integrity ? `<ul class="compact-list">${plan.integrity.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}
    </section>
  `;
}

function renderAlertPanel(state, filter) {
  const alerts = state && Array.isArray(state.alerts) ? state.alerts : [];
  const summary = state && state.summary ? state.summary : {};
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(alerts.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const visible = alerts.slice(start, start + activeFilter.pageSize);
  const openResolveAlertId = typeof activeAlertResolveFormId === "undefined" ? "" : String(activeAlertResolveFormId || "");
  const collection = state && state.collection || null;
  const collectionNote = collection && collection.truncated === true
    ? `服务端当前返回 ${collection.returnedCount}/${collection.totalEligible} 条提醒；这是截断窗口，未返回部分不能解释为不存在。`
    : collection && collection.totalEligible != null
      ? `服务端返回 ${collection.returnedCount}/${collection.totalEligible} 条提醒。`
      : "服务端提醒总数未知；当前列表不能证明没有其他提醒。";
  return `
    <section class="workbench-section">
      <h2>网页端提醒</h2>
      <div class="audit-result-note">${escapeHtml("提醒只来自已导入/已抓取/已入库的证据：Position Tracking、GSC、Site Audit、任务 proof、Backlink Audit、AI Visibility。不会通过小七/OpenClaw，也不会凭空生成排名或点击。")}</div>
      <div class="audit-result-note">${escapeHtml(collectionNote)}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.open || alerts.filter((item) => item.status === "open").length)}</b><span>Open</span></div>
        <div><b>${formatNumber((summary.priorityCounts && summary.priorityCounts.P1) || 0)}</b><span>P1</span></div>
        <div><b>${formatNumber(summary.acknowledged || 0)}</b><span>Ack</span></div>
        <div><b>${formatNumber(summary.total || alerts.length)}</b><span>Total</span></div>
      </div>
      ${alerts.length ? renderPanelPaginationControls("alert", "alert", "网页端提醒", activeFilter, alerts.length, currentPage, totalPages, "页面内可用分页读完全部网页端提醒；提醒只来自真实入库证据。") : ""}
      ${visible.length ? visible.map((alert) => `
        <article class="alert-card ${escapeAttr((alert.priority || "P2").toLowerCase())}" data-alert-id="${escapeAttr(alert.id || "")}">
          <div class="task-meta"><b>${escapeHtml(alert.priority || "P2")}</b><span>${escapeHtml(alert.status || "open")}</span><span>${escapeHtml(alert.source || "workbench")}</span></div>
          <strong>${escapeHtml(alert.title || "SEO alert")}</strong>
          <small>${escapeHtml(alert.message || "")}</small>
          <small>${escapeHtml(`URL：${alert.url || "—"} · Keyword/Prompt：${alert.keyword || "—"}`)}</small>
          <small>${escapeHtml(`Action：${alert.recommendedAction || "查看证据并创建/更新任务"}`)}</small>
          <small>${escapeHtml(`Verify：${alert.verification || "用后续快照或证据复查"}`)}</small>
          <div class="task-actions alert-actions" aria-label="提醒状态操作">
            <button type="button" data-alert-status="acknowledged" data-alert-id="${escapeAttr(alert.id || "")}">Ack</button>
            <button type="button" data-alert-status="resolved" data-alert-id="${escapeAttr(alert.id || "")}">Resolved</button>
            <button type="button" data-alert-status="ignored" data-alert-id="${escapeAttr(alert.id || "")}">Ignore</button>
          </div>
          ${openResolveAlertId === String(alert.id || "") ? renderAlertResolveForm(alert) : ""}
        </article>
      `).join("") : '<div class="empty">暂无提醒。点击“生成提醒”会根据当前站点已入库数据生成，不会伪造没有证据的异常。</div>'}
    </section>
  `;
}

function renderAlertResolveForm(alert) {
  const alertId = String(alert && alert.id || "");
  return `
    <form class="alert-resolve-form" data-alert-resolve-form="true" data-alert-id="${escapeAttr(alertId)}" aria-label="填写提醒解决证据">
      <div>
        <b>填写 resolved 证据</b>
        <small>必须选择 proof 类型并填写真实 artifact ID。自由文本和任意 URL 不能关闭提醒；服务端保存结构化 proofRef。</small>
      </div>
      <label>
        <span>Proof type</span>
        <select data-alert-resolve-proof-type="true">
          <option value="import">Import</option>
          <option value="evidence">Evidence</option>
          <option value="task">Task</option>
          <option value="screenshot">Screenshot</option>
          <option value="job">Job</option>
          <option value="run">Run</option>
          <option value="pull_request">Pull request</option>
          <option value="live_observation">Live observation</option>
        </select>
      </label>
      <label>
        <span>Proof artifact ID</span>
        <input type="text" data-alert-resolve-proof-id="true" value="${escapeAttr(alert && alert.proofRef && alert.proofRef.id || "")}" placeholder="例如 import_position_123" autocomplete="off">
      </label>
      <label>
        <span>Review note</span>
        <textarea data-alert-resolve-note="true" rows="3" placeholder="说明该 artifact 如何证明当前提醒已处理。">${escapeHtml(alert && alert.note || "")}</textarea>
      </label>
      <div class="alert-resolve-actions">
        <button type="submit">提交证据并标记 Resolved</button>
        <button type="button" data-alert-resolve-cancel="true">取消</button>
      </div>
    </form>
  `;
}

function renderAuthorityPanel(state, filter = authorityFilter) {
  const backlink = state && state.backlink ? state.backlink : null;
  const ai = state && state.ai ? state.ai : null;
  const hasBacklink = Boolean(backlink && backlink.importedRows);
  const hasAi = Boolean(ai && ai.importedRows);
  const activeFilter = normalizeAuthorityFilter(filter);
  const riskState = paginateRows(hasBacklink ? backlink.risks || [] : [], activeFilter.riskPage, activeFilter.riskPageSize);
  const opportunityState = paginateRows(hasBacklink ? backlink.opportunities || [] : [], activeFilter.opportunityPage, activeFilter.opportunityPageSize);
  const promptState = paginateRows(hasAi ? ai.promptGaps || [] : [], activeFilter.promptPage, activeFilter.promptPageSize);
  return `
    <section class="workbench-section">
      <h2>外链 / AI Visibility</h2>
      <div class="audit-result-note">${escapeHtml("这里只展示已导入 CSV 的证据：Backlink 风险需要人工复核，AI Visibility 只代表导入的 prompt 观察，不代表全网真实覆盖。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(hasBacklink ? backlink.referringDomains : "")}</b><span>Ref Domains</span></div>
        <div><b>${formatNumber(hasBacklink ? backlink.totals && backlink.totals.riskReviewCandidates : "")}</b><span>Review Candidates</span></div>
        <div><b>${formatNumber(hasBacklink ? backlink.totals && backlink.totals.declaredCompetitorCandidates : "")}</b><span>Declared Candidates</span></div>
        <div><b>${hasAi && ai.observedMentionRows ? formatPct(ai.mentionRate) : "—"}</b><span>AI Mention</span></div>
      </div>
      <div class="authority-grid">
        <article class="authority-card">
          <h3>Backlink Risk</h3>
          <p>${escapeHtml(hasBacklink ? backlink.summaryText || "" : "还没有 Backlink Analytics / Audit CSV。导入后这里会显示风险、拒绝候选和外联机会。")}</p>
          ${renderAuthorityPager("authorityRisk", "authority-risk", "Backlink Risk", riskState, activeFilter.riskPageSize, "风险只来自导入 Backlink Audit CSV；remove/disavow 前必须人工复核。")}
          ${riskState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Status</th><th>Raw toxic</th><th>Vendor action</th><th>Review band</th><th>Source</th><th>Target</th></tr></thead>
              <tbody>${riskState.rows.map((row) => `<tr><td>${escapeHtml(row.reviewStatus || "manual_review")}</td><td>${formatNumber(row.rawToxicScore)}</td><td>${escapeHtml(row.vendorAction || "not provided")}</td><td>${escapeHtml(row.heuristicReviewBand || "needs_data")}</td><td>${escapeHtml(shortUrl(row.sourceUrl || ""))}</td><td>${escapeHtml(shortUrl(row.targetUrl || ""))}</td></tr>`).join("")}</tbody>
            </table>
          ` : `<div class="empty compact-empty">${escapeHtml(backlink && backlink.riskAssessmentStatus === "unavailable" ? "没有导入 Backlink Audit，外链风险状态未知。" : "没有观察到较高复核候选；这不证明所有外链安全。")}</div>`}
        </article>
        <article class="authority-card">
          <h3>Declared Competitor Candidates</h3>
          <p>${escapeHtml(hasBacklink ? "只展示站点配置中已声明竞品的候选行；普通非自有目标不会自动成为外联机会。各供应商权威指标分开显示。" : "导入 Backlink Analytics CSV 并显式配置竞品后显示候选。")}</p>
          ${renderAuthorityPager("authorityOpportunity", "authority-opportunity", "Backlink Opportunity", opportunityState, activeFilter.opportunityPageSize, "机会只代表 CSV 中的潜在 outreach 目标，不代表已获得链接。")}
          ${opportunityState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Authority</th><th>Anchor</th><th>Source</th><th>Target</th></tr></thead>
              <tbody>${opportunityState.rows.map((row) => `<tr><td>${escapeHtml(authorityMetricLabelForUi(row))}</td><td>${escapeHtml(row.anchor || "—")}</td><td>${escapeHtml(shortUrl(row.sourceUrl || ""))}</td><td>${escapeHtml(shortUrl(row.targetUrl || ""))}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无已配置竞品候选；普通非自有目标保持待人工判断。</div>'}
        </article>
        <article class="authority-card full">
          <h3>AI Prompt / Citation Gap</h3>
          <p>${escapeHtml(hasAi ? ai.summaryText || "" : "导入 AI Visibility CSV 后，这里会显示品牌未被提及、被提及但没有自有引用、竞品反复出现的 prompt。")}</p>
          ${renderAuthorityPager("authorityPrompt", "authority-prompt", "AI Prompt / Citation Gap", promptState, activeFilter.promptPageSize, "Prompt gap 只代表导入的观察行；不是全网 AI 覆盖率，也不自动证明优化完成。")}
          ${promptState.rows.length ? `
            <table class="data-table compact-table">
              <thead><tr><th>Gap</th><th>Platform</th><th>Prompt</th><th>Competitors</th><th>Citations</th></tr></thead>
              <tbody>${promptState.rows.map((row) => `<tr><td>${escapeHtml(row.gapType || "")}</td><td>${escapeHtml([row.platform, row.locale, row.region].filter(Boolean).join(" / ") || "—")}</td><td>${escapeHtml(row.prompt || "")}</td><td>${escapeHtml((row.competitorsMentioned || []).join(", ") || "—")}</td><td>${formatNumber((row.citationUrls || []).length)}</td></tr>`).join("")}</tbody>
            </table>
          ` : '<div class="empty compact-empty">暂无 AI prompt gap。没有导入 prompt 观察时不会猜测 AI 可见性。</div>'}
        </article>
      </div>
    </section>
  `;
}

function renderAuthorityPager(idPrefix, dataPrefix, label, pageState, pageSize, note) {
  if (!pageState || pageState.total <= pageSize && pageState.totalPages <= 1) {
    return `<div class="audit-result-note">${escapeHtml(`${label}: ${formatNumber(pageState ? pageState.total : 0)} rows. ${note}`)}</div>`;
  }
  return renderPanelPaginationControls(idPrefix, dataPrefix, label, { pageSize }, pageState.total, pageState.page, pageState.totalPages, note);
}

function normalizeSerpEvidenceFilter(filter) {
  filter = filter || {};
  const base = normalizeSimplePageFilter(filter, 12);
  return {
    query: String(filter.query || "").trim(),
    page: base.page,
    pageSize: base.pageSize
  };
}

function filterSerpEvidenceRows(rows, filter) {
  const activeFilter = normalizeSerpEvidenceFilter(filter);
  const query = activeFilter.query.toLowerCase();
  if (!query) return rows;
  return rows.filter((row) => {
    const haystack = [
      row.query,
      row.intent,
      row.recommendedAction,
      row.titlePattern,
      row.metaPattern,
      ...(Array.isArray(row.serpFeatures) ? row.serpFeatures : []),
      ...(Array.isArray(row.paaQuestions) ? row.paaQuestions : []),
      ...(Array.isArray(row.competitorUrls) ? row.competitorUrls : []),
      row.aiOverviewPresence ? "ai overview" : "",
      row.redditForumPresence ? "forum reddit ugc" : "",
      row.videoPresence ? "video" : ""
    ].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(query);
  });
}

function renderSerpEvidencePanel(state, filter = serpEvidenceFilter) {
  const snapshots = state && Array.isArray(state.snapshots) ? state.snapshots : [];
  const latest = state && state.latest ? state.latest : snapshots[0] || null;
  const summary = state && state.summary ? state.summary : latest && latest.summary || {};
  const allRows = latest && Array.isArray(latest.rows) ? latest.rows : [];
  const activeFilter = normalizeSerpEvidenceFilter(filter);
  const filteredRows = filterSerpEvidenceRows(allRows, activeFilter);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = filteredRows.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>SERP Snapshot Viewer</h2>
      <div class="audit-result-note">${escapeHtml("这里解析导入的 SERP CSV：PAA、AI Overview、论坛/视频结果、竞品承接 URL、标题/描述结构。它不会实时抓 Google，也不会把导入特征当成真实排名 proof。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.queries || summary.rows || 0)}</b><span>Queries</span></div>
        <div><b>${formatNumber(summary.aiOverview || 0)}</b><span>AI Overview</span></div>
        <div><b>${formatNumber(summary.paa || 0)}</b><span>PAA</span></div>
        <div><b>${formatNumber(summary.competitorUrls || 0)}</b><span>Comp. URLs</span></div>
      </div>
      ${latest ? `
        <div class="audit-result-note">${escapeHtml(`最近导入：${latest.sourceLabel || latest.id || "SERP CSV"} · ${formatNumber(latest.rowCount || allRows.length)} rows · ${formatNumber(latest.taskCount || 0)} tasks`)}</div>
        <div class="task-filter-row">
          <label>
            <span>搜索 SERP 行</span>
            <input id="serpEvidenceSearchFilter" type="search" value="${escapeAttr(activeFilter.query)}" placeholder="query / PAA / feature / competitor URL" aria-label="搜索 SERP Snapshot 行">
          </label>
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="serpEvidencePageSize" aria-label="SERP Snapshot 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-serp-evidence-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-serp-evidence-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前筛选命中 ${filteredRows.length} / ${allRows.length} 个 SERP Snapshot 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部导入行；这里不会实时抓 Google、不会伪造排名或 SERP features。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>Query</th><th>Features</th><th>PAA</th><th>Competitors</th><th>Action</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.query || "")}</td>
              <td>${escapeHtml([
                ...(row.serpFeatures || []),
                row.aiOverviewPresence ? "AI Overview" : "",
                row.redditForumPresence ? "Forum" : "",
                row.videoPresence ? "Video" : ""
              ].filter(Boolean).join("; ") || "—")}</td>
              <td>${escapeHtml((row.paaQuestions || []).slice(0, 2).join("; ") || "—")}</td>
              <td>${escapeHtml((row.competitorUrls || []).slice(0, 2).map(shortUrl).join("; ") || "—")}</td>
              <td>${escapeHtml(row.recommendedAction || "review imported SERP evidence")}</td>
            </tr>
          `).join("") : '<tr><td colspan="5">当前筛选下没有 SERP Snapshot 行。换一个 query、feature、PAA 或竞品 URL 继续查。</td></tr>'}</tbody>
        </table>
        ${latest.integrity && latest.integrity.length ? `<div class="audit-result-note">${escapeHtml(latest.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 SERP Evidence。点击“复制 SERP 模板”，把合法 SERP API/第三方导出或人工采样结果填进去，再导入。导入后会生成 CTR/内容格式/竞品结构任务，并补强内容 brief。</div>'}
    </section>
  `;
}

function renderConversionPanel(state, filter = conversionFilter) {
  const snapshots = state && Array.isArray(state.snapshots) ? state.snapshots : [];
  const latest = state && state.latest ? state.latest : snapshots[0] || null;
  const summary = state && state.summary ? state.summary : latest && latest.summary || {};
  const allRows = latest && Array.isArray(latest.rows) ? latest.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const gapRows = allRows.filter((row) => row.opportunityType && row.opportunityType !== "monitor").slice(0, 6);
  return `
    <section class="workbench-section">
      <h2>转化 / UX Insights</h2>
      <div class="audit-result-note">${escapeHtml("这里只解析 GA4、产品埋点或你手动导入的真实转化 CSV。没有导入数据时不会显示假的 sessions、conversions 或 revenue。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${latest ? formatNumber(summary.sessions) : "—"}</b><span>Sessions</span></div>
        <div><b>${latest ? formatNumber(summary.conversions) : "—"}</b><span>Conversions</span></div>
        <div><b>${latest ? formatPct(summary.conversionRate) : "—"}</b><span>CVR</span></div>
        <div><b>${latest ? formatNumber(summary.tasks || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${latest ? `
        <div class="audit-result-note">${escapeHtml(`最近导入：${latest.sourceLabel || latest.id || "Conversion CSV"} · ${formatNumber(latest.rowCount || allRows.length)} rows · 转化值已知 ${formatNumber(summary.knownConversions)} / 未知 ${formatNumber(summary.unknownConversions)} · 高流量真实零转化 ${formatNumber(summary.highTrafficNoConversion)} · 低互动 ${formatNumber(summary.lowEngagement)}`)}</div>
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="conversionPageSize" aria-label="Conversion / UX Insights 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-conversion-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-conversion-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前转化导入 ${allRows.length} 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Conversion / UX Insights 行；没有导入的 sessions、conversions、revenue 仍保持不可用，不会补 0 或估算。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>Landing Page</th><th>Sessions</th><th>Conv.</th><th>CVR</th><th>Opportunity</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(shortUrl(row.landingPage || ""))}</td>
              <td>${formatNumber(row.sessions)}</td>
              <td>${formatNumber(row.conversions)}</td>
              <td>${formatPct(row.conversionRate)}</td>
              <td>${escapeHtml(row.opportunityType || "monitor")}</td>
            </tr>
          `).join("") : '<tr><td colspan="5">转化导入没有可展示行。</td></tr>'}</tbody>
        </table>
        ${gapRows.length ? `
          <div class="authority-grid">
            <article class="authority-card full">
              <h3>优先修复的转化缺口</h3>
              ${gapRows.map((row) => `
                <div class="row-card">
                  <b>${escapeHtml(row.opportunityType || "conversion gap")}</b>
                  <span>${escapeHtml(shortUrl(row.landingPage || ""))}</span>
                  <small>${escapeHtml(row.recommendedAction || "review conversion path")}</small>
                </div>
              `).join("")}
            </article>
          </div>
        ` : '<div class="empty compact-empty">当前导入的转化行没有达到自动生成任务阈值。可继续监控或导入更长时间窗口。</div>'}
        ${latest.integrity && latest.integrity.length ? `<div class="audit-result-note">${escapeHtml(latest.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有转化数据。点击“复制转化模板”，从 GA4 Landing page / Organic traffic / Key events 导出或整理 CSV 后导入；导入后会生成高流量无转化、低互动、SEO 流量无转化等任务。</div>'}
    </section>
  `;
}

function renderLogAnalysisPanel(state, filter = logAnalysisFilter) {
  const snapshots = state && Array.isArray(state.snapshots) ? state.snapshots : [];
  const latest = state && state.latest ? state.latest : snapshots[0] || null;
  const summary = state && state.summary ? state.summary : latest && latest.summary || {};
  const allRows = latest && Array.isArray(latest.rows) ? latest.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const issues = allRows.filter((row) => row.isGooglebot && row.issueType && !["monitor", "accepted_noise"].includes(row.issueType)).slice(0, 6);
  return `
    <section class="workbench-section">
      <h2>Log Analysis</h2>
      <div class="audit-result-note">${escapeHtml("这里只解析你导入的服务器/CDN 日志 CSV。只有日志里 user-agent 或 bot 字段明确是 Googlebot，才会算 Googlebot 抓取证据。chats、journey、静态资源等可接受噪音不会生成 SEO 修复任务。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${latest ? formatNumber(summary.googlebotHits || 0) : "—"}</b><span>Googlebot</span></div>
        <div><b>${latest ? formatNumber(summary.googlebotErrors || 0) : "—"}</b><span>Errors</span></div>
        <div><b>${latest ? formatNumber(summary.googlebotRedirects || 0) : "—"}</b><span>Redirects</span></div>
        <div><b>${latest ? formatPct(summary.crawlWasteRatio || 0) : "—"}</b><span>Accepted Noise</span></div>
      </div>
      ${latest ? `
        <div class="audit-result-note">${escapeHtml(`最近导入：${latest.sourceLabel || latest.id || "Log CSV"} · ${formatNumber(latest.rowCount || allRows.length)} rows · ${formatNumber(latest.taskCount || 0)} tasks`)}</div>
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="logAnalysisPageSize" aria-label="Log Analysis 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-log-analysis-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-log-analysis-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前日志导入 ${allRows.length} 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Log Analysis 行；只有导入 user-agent/bot 字段明确为 Googlebot 时才算 Googlebot 抓取证据。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>URL</th><th>Status</th><th>Bot</th><th>Issue</th><th>Accepted</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(shortUrl(row.url || ""))}</td>
              <td>${formatNumber(row.status)}</td>
              <td>${escapeHtml(row.botFamily || "—")}</td>
              <td>${escapeHtml(row.issueType || "monitor")}</td>
              <td>${escapeHtml(row.acceptedCrawlNoise ? "yes" : "no")}</td>
            </tr>
          `).join("") : '<tr><td colspan="5">Log 导入没有可展示行。</td></tr>'}</tbody>
        </table>
        ${issues.length ? `
          <div class="authority-grid">
            <article class="authority-card full">
              <h3>Googlebot 抓取问题</h3>
              ${issues.map((row) => `
                <div class="row-card">
                  <b>${escapeHtml(`${row.issueType || "issue"} · HTTP ${row.status || "—"}`)}</b>
                  <span>${escapeHtml(shortUrl(row.url || ""))}</span>
                  <small>${escapeHtml(row.recommendedAction || "review log evidence")}</small>
                </div>
              `).join("")}
            </article>
          </div>
        ` : '<div class="empty compact-empty">当前导入日志里没有非接受类 Googlebot 抓取问题。</div>'}
        ${latest.integrity && latest.integrity.length ? `<div class="audit-result-note">${escapeHtml(latest.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Log Analysis。点击“复制 Log 模板”，从 Cloudflare、Nginx、Vercel、服务器日志或 CDN 导出 URL/status/userAgent 后导入。导入后会发现 Googlebot 4xx/5xx/重定向浪费。</div>'}
    </section>
  `;
}

function normalizeInternalLinkGraphFilter(filter) {
  filter = filter || {};
  const rec = normalizeSimplePageFilter({ page: filter.recommendationsPage || 1, pageSize: filter.recommendationsPageSize || 12 }, 12);
  const weak = normalizeSimplePageFilter({ page: filter.weakPage || 1, pageSize: filter.weakPageSize || 12 }, 12);
  return {
    recommendationsPage: rec.page,
    recommendationsPageSize: rec.pageSize,
    weakPage: weak.page,
    weakPageSize: weak.pageSize
  };
}

function renderInternalLinkGraphPanel(state, filter = internalLinkGraphFilter) {
  const graph = state && state.latest ? state.latest : state && state.graph ? state.graph : null;
  const summary = state && state.summary ? state.summary : graph && graph.summary || {};
  const activeFilter = normalizeInternalLinkGraphFilter(filter);
  const allRecs = graph && Array.isArray(graph.recommendations) ? graph.recommendations : [];
  const allWeak = graph && Array.isArray(graph.metrics) ? graph.metrics.filter((row) => row.isOrphan || row.isDeep || row.isWeak) : [];
  const recTotalPages = Math.max(1, Math.ceil(allRecs.length / activeFilter.recommendationsPageSize));
  const recPage = Math.min(activeFilter.recommendationsPage, recTotalPages);
  const recStart = (recPage - 1) * activeFilter.recommendationsPageSize;
  const recs = allRecs.slice(recStart, recStart + activeFilter.recommendationsPageSize);
  const weakTotalPages = Math.max(1, Math.ceil(allWeak.length / activeFilter.weakPageSize));
  const weakPage = Math.min(activeFilter.weakPage, weakTotalPages);
  const weakStart = (weakPage - 1) * activeFilter.weakPageSize;
  const weak = allWeak.slice(weakStart, weakStart + activeFilter.weakPageSize);
  return `
    <section class="workbench-section">
      <h2>内链图谱</h2>
      <div class="audit-result-note">${escapeHtml("这里用最近一次 Site Audit / Crawl 的真实链接证据构建 source-target 图谱，找孤儿页、深层页、弱入口页，并生成 hub-spoke 内链任务。没有抓取证据时不会猜链接。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${graph ? formatNumber(summary.orphanPages) : "—"}</b><span>Orphans</span></div>
        <div><b>${graph ? formatNumber(summary.deepPages || 0) : "—"}</b><span>Deep</span></div>
        <div><b>${graph ? formatNumber(summary.weakPages || 0) : "—"}</b><span>Weak</span></div>
        <div><b>${graph ? formatNumber(graph.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${graph ? `
        <div class="audit-result-note">${escapeHtml(`图谱：${formatNumber(graph.pageCount || 0)} pages · ${formatNumber(graph.edgeCount || 0)} edges · source audit ${graph.sourceAuditId || "unknown"}`)}</div>
        <div class="task-filter-row">
          <label>
            <span>推荐 Rows</span>
            <select class="toolbar-select" id="internalLinkRecommendationsPageSize" aria-label="内链推荐每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.recommendationsPageSize), (value) => value)}
            </select>
          </label>
          <label>
            <span>弱页 Rows</span>
            <select class="toolbar-select" id="internalLinkWeakPageSize" aria-label="弱入口页面每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.weakPageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-internal-link-recommendations-page-prev="true"${recPage <= 1 ? " disabled" : ""}>推荐上一页</button>
          <button type="button" data-internal-link-recommendations-page-next="true"${recPage >= recTotalPages ? " disabled" : ""}>推荐下一页</button>
          <button type="button" data-internal-link-weak-page-prev="true"${weakPage <= 1 ? " disabled" : ""}>弱页上一页</button>
          <button type="button" data-internal-link-weak-page-next="true"${weakPage >= weakTotalPages ? " disabled" : ""}>弱页下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`内链推荐 ${allRecs.length} 行，第 ${recPage} / ${recTotalPages} 页；弱入口/孤儿/深层页面 ${allWeak.length} 行，第 ${weakPage} / ${weakTotalPages} 页。页面内可用分页读完全部 Internal Link Graph 行；没有抓取证据时不会猜链接。`)}</div>
        ${recs.length ? `
          <table class="data-table compact-table">
            <thead><tr><th>Priority</th><th>Source</th><th>Target</th><th>Anchor</th><th>Reason</th></tr></thead>
            <tbody>${recs.map((row) => `
              <tr>
                <td>${escapeHtml(row.priority || "")}</td>
                <td>${escapeHtml(shortUrl(row.sourceUrl || ""))}</td>
                <td>${escapeHtml(shortUrl(row.targetUrl || ""))}</td>
                <td>${escapeHtml(row.anchor || "—")}</td>
                <td>${escapeHtml(row.reason || "")}</td>
              </tr>
            `).join("")}</tbody>
          </table>
        ` : '<div class="empty compact-empty">当前图谱没有内链推荐。先抓取更多页面或导入包含 linkDetails 的 crawl 数据。</div>'}
        ${weak.length ? `
          <div class="authority-grid">
            <article class="authority-card full">
              <h3>弱入口目标页</h3>
              ${weak.map((row) => `
                <div class="row-card">
                  <b>${escapeHtml(shortUrl(row.url || ""))}</b>
                  <span>${escapeHtml(`inlinks ${formatNumber(row.inlinks)} · outlinks ${formatNumber(row.outlinks)} · depth ${formatNumber(row.depth)}`)}</span>
                  <small>${escapeHtml(row.isOrphan ? "orphan page" : row.isDeep ? "deep page" : "weak internal support")}</small>
                </div>
              `).join("")}
            </article>
          </div>
        ` : ""}
        ${graph.integrity && graph.integrity.length ? `<div class="audit-result-note">${escapeHtml(graph.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有内链图谱。先点击“抓取当前站点”或导入 Site Audit，然后点“构建内链图谱”。</div>'}
    </section>
  `;
}

function renderPageSpeedPanel(state, filter = pageSpeedFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>PageSpeed / Core Web Vitals</h2>
      <div class="audit-result-note">${escapeHtml("这里只展示导入的 PageSpeed Insights、CrUX、Lighthouse 或一方性能数据。插件当前页面采到的 LCP 只是本次浏览器会话信号，不会冒充真实 CrUX。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.goodCwv || 0) : "—"}</b><span>Good</span></div>
        <div><b>${snapshot ? formatNumber(summary.needsImprovement || 0) : "—"}</b><span>Needs</span></div>
        <div><b>${snapshot ? formatNumber(summary.poorCwv || 0) : "—"}</b><span>Poor</span></div>
        <div><b>${snapshot ? formatNumber(snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        <div class="audit-result-note">${escapeHtml(`最近导入：${snapshot.sourceLabel || snapshot.id || "PageSpeed import"} · ${formatNumber(snapshot.rowCount || allRows.length)} rows`)}</div>
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="pageSpeedPageSize" aria-label="PageSpeed / Core Web Vitals 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-pagespeed-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-pagespeed-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前 PageSpeed / CrUX 导入 ${allRows.length} 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 PageSpeed / Core Web Vitals 行；空指标保持 unavailable，不会把浏览器会话 LCP 冒充 CrUX。`)}</div>
        <table class="data-table compact-table">
          <thead><tr><th>URL</th><th>CWV</th><th>LCP</th><th>INP</th><th>CLS</th><th>Opp.</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(shortUrl(row.url || ""))}</td>
              <td>${escapeHtml(row.cwvVerdict || "unavailable")}</td>
              <td>${formatNumber(row.lcpMs)}</td>
              <td>${formatNumber(row.inpMs)}</td>
              <td>${formatDecimal(row.cls)}</td>
              <td>${escapeHtml((row.opportunities || []).join(", ") || "—")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">PageSpeed 导入没有可展示行。</td></tr>'}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 PageSpeed / CrUX 数据。点击“复制 CWV 模板”或导入 PageSpeed Insights JSON / CrUX CSV；导入后会生成 LCP、INP、CLS、TTFB 任务。</div>'}
    </section>
  `;
}

function renderImpactEffortPanel(state, filter = impactEffortFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allCards = snapshot && Array.isArray(snapshot.cards) ? snapshot.cards : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allCards.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const cards = allCards.slice(start, start + activeFilter.pageSize);
  const evidenceRows = snapshot && snapshot.summary && snapshot.summary.evidenceRows ? snapshot.summary.evidenceRows : {};
  return `
    <section class="workbench-section">
      <h2>Impact / Effort 优先级</h2>
      <div class="audit-result-note">${escapeHtml("这里把已有证据合并成“先做什么”的策略板：GSC、关键词矩阵、转化、CWV、技术审计、内链、SERP、外链和 AI visibility。没有转化/收入证据时，业务影响会显示不可用，不会编。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.cards || snapshot.cardCount || 0) : "—"}</b><span>Cards</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
        <div><b>${snapshot ? formatNumber((summary.priorityCounts && summary.priorityCounts.P1 || 0) + (summary.priorityCounts && summary.priorityCounts.P0 || 0)) : "—"}</b><span>P0/P1</span></div>
        <div><b>${snapshot ? formatNumber(summary.businessImpactAvailable || 0) : "—"}</b><span>Business Proof</span></div>
      </div>
      ${snapshot ? `
        <div class="audit-result-note">${escapeHtml(`最近构建：${snapshot.id || "impact effort"} · 证据行 traffic=${formatNumber(evidenceRows.traffic || 0)}, keyword=${formatNumber(evidenceRows.keywordMatrix || 0)}, conversion=${formatNumber(evidenceRows.conversions || 0)}, cwv=${formatNumber(evidenceRows.pageSpeed || 0)}, tasks=${formatNumber(evidenceRows.tasks || 0)}`)}</div>
        ${renderPanelPaginationControls("impactEffort", "impact-effort", "Impact / Effort cards", activeFilter, allCards.length, currentPage, totalPages, "页面内可用分页读完全部 Impact / Effort cards；卡片只是证据合成优先级，不证明真实 SEO 结果已经改善。")}
        ${cards.length ? cards.map((card) => `
          <article class="task-card">
            <div class="task-card-head">
              <span class="priority">${escapeHtml(card.recommendedPriority || "P2")}</span>
              <b>${escapeHtml(card.title || card.keyword || shortUrl(card.url || ""))}</b>
            </div>
            <div class="task-meta">${escapeHtml(`${card.url ? shortUrl(card.url) : "keyword/prompt card"} · impact ${formatNumber(card.impactScore)} · effort ${formatNumber(card.effortScore)} · confidence ${formatNumber(card.confidence)} · sources ${(card.sources || []).join(", ") || "—"}`)}</div>
            <p>${escapeHtml(card.recommendedAction || "")}</p>
            <small>${escapeHtml(card.businessImpact && card.businessImpact.status === "available" ? `业务证据：sessions=${formatNumber(card.businessImpact.sessions)} conversions=${formatNumber(card.businessImpact.conversions)} revenue=${formatNumber(card.businessImpact.revenue)}` : "业务影响：—（没有导入匹配的转化/收入证据）")}</small>
            <small>${escapeHtml(`需要证明：${(card.proofNeeded || []).join("; ") || "later evidence snapshot"}`)}</small>
          </article>
        `).join("") : '<div class="empty compact-empty">当前证据不足以生成 Impact/Effort 卡片。先导入 GSC、关键词、转化、CWV、Site Audit 或构建内链图谱。</div>'}
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Impact/Effort 策略板。导入或刷新数据后，点击“构建 Impact/Effort”，它会把证据合并成优先级卡片和可验证任务。</div>'}
    </section>
  `;
}

function renderBusinessImpactPanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const missingRows = rows.filter((row) => row.forecastStatus !== "value_forecast_available").slice(0, 5);
  return `
    <section class="workbench-section">
      <h2>Business Impact Forecast</h2>
      <div class="audit-result-note">${escapeHtml("这里只显示有明确校准模型和不确定性边界的 business-impact 预测。当前固定排名到 CTR 曲线不再估算 lost clicks，因此即使有 GSC 与 GA4 数据也不会自动推算 clicks、conversions、revenue 或 priority。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.estimatedClickGain || 0) : "—"}</b><span>Click Gain</span></div>
        <div><b>${snapshot ? formatNumber(summary.estimatedConversions || 0) : "—"}</b><span>Est. Conv.</span></div>
        <div><b>${snapshot && summary.valueForecastAvailable ? formatNumber(summary.estimatedValue || 0) : "—"}</b><span>Est. Value</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        <div class="audit-result-note">${escapeHtml(`最近构建：${snapshot.id || "business impact"} · value forecasts ${formatNumber(summary.valueForecastAvailable || 0)} · missing conversion proof ${formatNumber(summary.missingConversionProof || 0)} · missing value proof ${formatNumber(summary.missingValueProof || 0)}`)}</div>
        ${renderPanelPaginationControls("businessImpact", "business-impact", "Business Impact", activeFilter, allRows.length, currentPage, totalPages, "页面内可用分页读完全部 Business Impact 行；没有转化或 value proof 就显示不可估算。")}
        <table class="data-table compact-table">
          <thead><tr><th>Keyword</th><th>Page</th><th>Click Gain</th><th>CVR</th><th>Value</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.query || "—")}</td>
              <td>${escapeHtml(shortUrl(row.page || ""))}</td>
              <td>${formatNumber(row.estimatedClickGain)}</td>
              <td>${formatPct(row.conversionRate)}</td>
              <td>${row.estimatedValue === "" || row.estimatedValue == null ? "—" : formatNumber(row.estimatedValue)}</td>
              <td>${escapeHtml(row.forecastStatus || "unknown")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">当前没有可计算的业务影响行。需要先有 GSC CTR/ranking 机会。</td></tr>'}</tbody>
        </table>
        ${missingRows.length ? `
          <div class="authority-grid">
            <article class="authority-card full">
              <h3>缺口：不能乱算业务价值</h3>
              ${missingRows.map((row) => `
                <div class="row-card">
                  <b>${escapeHtml(row.forecastStatus || "missing proof")}</b>
                  <span>${escapeHtml(row.query || shortUrl(row.page || ""))}</span>
                  <small>${escapeHtml(row.recommendedAction || "Import conversion/value evidence.")}</small>
                </div>
              `).join("")}
            </article>
          </div>
        ` : '<div class="empty compact-empty">当前可展示行都有业务价值证据。后续仍需要 14/28 天复查 GSC 和转化快照。</div>'}
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Business Impact Forecast。先导入真实 GSC Search Analytics 和 GA4/转化 CSV，然后点“构建 Business Impact”。没有 value proxy 时只会算 estimated conversions，不会编收入。</div>'}
    </section>
  `;
}

function renderOutcomeValidationPanel(state, filter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const needsAttention = rows.filter((row) => ["regressed", "statistically_uncertain", "no_measurable_change", "awaiting_followup"].includes(row.outcomeStatus)
    || (row.outcomeStatus === "observed_change" && ["negative", "mixed"].includes(row.observedDirection))).slice(0, 5);
  return `
    <section class="workbench-section">
      <h2>Outcome Validation V2</h2>
      <div class="audit-result-note">${escapeHtml("这里区分后续观察、统计推断和带 control 的因果估计。任务 Verified、技术修复或单点指标上涨都不等于 SEO 已改善；没有来源绑定的实验定义、变更后结果、实施凭证和计算 receipt 时只显示 Observed change。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot && summary.observedChange != null ? formatNumber(summary.observedChange) : "—"}</b><span>Observed</span></div>
        <div><b>${snapshot && summary.statisticallyUncertain != null ? formatNumber(summary.statisticallyUncertain) : "—"}</b><span>Uncertain</span></div>
        <div><b>${snapshot && summary.likelyImprovement != null ? formatNumber(summary.likelyImprovement) : "—"}</b><span>Likely, non-causal</span></div>
        <div><b>${snapshot && summary.causalEstimateWithControl != null ? formatNumber(summary.causalEstimateWithControl) : "—"}</b><span>Causal + control</span></div>
        <div><b>${snapshot && summary.regressed != null ? formatNumber(summary.regressed) : "—"}</b><span>Regressed</span></div>
        <div><b>${snapshot && summary.awaitingFollowup != null ? formatNumber(summary.awaitingFollowup) : "—"}</b><span>Waiting</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        <div class="audit-result-note">${escapeHtml(`最近构建：${snapshot.id || "outcome validation"} · follow-up evidence ${formatNumber(summary.withFollowupEvidence || 0)} · no measurable change ${formatNumber(summary.noMeasurableChange || 0)} · proof without outcome ${formatNumber(summary.proofWithoutOutcome || 0)}。区间跨零通常显示 Statistically uncertain；预先声明且区间完全落在等效边界内的等效检验除外。Causal estimate 还必须有可追溯实施 proof、来源绑定的 definition/outcome、变更后时间、控制与诊断 evidence refs 和验证过的 computation receipt。`)}</div>
        ${renderPanelPaginationControls("outcomeValidation", "outcome-validation", "Outcome Validation", activeFilter, allRows.length, currentPage, totalPages, "页面内可用分页读完全部 Outcome Validation 行；Verified 不等于效果改善。")}
        <table class="data-table compact-table">
          <thead><tr><th>Task</th><th>URL / Keyword</th><th>Outcome</th><th>Follow-up</th><th>Proof</th><th>Next Step</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.title || row.taskId || "SEO task")}</td>
              <td>${escapeHtml(row.keyword || shortUrl(row.url || "") || "—")}</td>
              <td>${escapeHtml(outcomeStatusLabel(row.outcomeStatus))}</td>
              <td>${row.followupEvidence == null ? "—" : formatNumber(row.followupEvidence)}</td>
              <td>${escapeHtml(row.proofStatus || "missing")}</td>
              <td>${escapeHtml(row.nextStep || "Review evidence manually.")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">当前没有任务可复查。先生成任务并导入后续 GSC、排名、转化或审计快照。</td></tr>'}</tbody>
        </table>
        ${needsAttention.length ? `
          <div class="authority-grid">
            <article class="authority-card full">
              <h3>需要继续闭环</h3>
              ${needsAttention.map((row) => `
                <div class="row-card">
                  <b>${escapeHtml(outcomeStatusLabel(row.outcomeStatus))}</b>
                  <span>${escapeHtml(row.title || row.keyword || shortUrl(row.url || ""))}</span>
                  <small>${escapeHtml(row.nextStep || "")}</small>
                </div>
              `).join("")}
            </article>
          </div>
        ` : '<div class="empty compact-empty">当前展示行没有需要立即复查的问题。继续按计划导入下一轮 GSC、排名、转化和审计快照。</div>'}
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Outcome Validation。先完成一些任务，再导入任务之后的新 GSC、Position Tracking、Conversion 或 Site Audit/Page Audit 快照，然后点“构建 Outcome Validation”。</div>'}
    </section>
  `;
}

function outcomeStatusLabel(status) {
  const labels = {
    awaiting_followup: "Waiting / 等待可比后续证据",
    observed_change: "Observed change / 仅观察到变化",
    statistically_uncertain: "Statistically uncertain / 统计不确定",
    likely_improvement: "Likely improvement / 可能改善，非因果",
    causal_estimate_with_control: "Causal estimate with control / 带对照因果估计",
    regressed: "Regressed / 统计证据显示回退",
    no_measurable_change: "No measurable change / 等效检验未见实质变化"
  };
  return labels[status] || status || "unknown";
}

function renderEntityBrandPanel(state, filter = entityBrandFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allRows, activeFilter.page, activeFilter.pageSize);
  const rows = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>Entity / Brand SEO</h2>
      <div class="audit-result-note">${escapeHtml("这里检查品牌实体是否能被搜索引擎和 AI 系统理解：Organization/WebSite/SoftwareApplication schema、sameAs 官方资料、品牌定义、AI prompt mention/citation。没有证据就显示不可用，不会声称社媒或引用已经存在。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.pass || 0) : "—"}</b><span>Pass</span></div>
        <div><b>${snapshot ? formatNumber(summary.weak || 0) : "—"}</b><span>Weak</span></div>
        <div><b>${snapshot ? formatNumber(summary.missing || 0) : "—"}</b><span>Missing</span></div>
        <div><b>${snapshot ? formatNumber(snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        <div class="audit-result-note">${escapeHtml(`品牌：${snapshot.brand || "—"} · schema=${(summary.schemaTypes || []).join(", ") || "—"} · sameAs/profile=${formatNumber(summary.socialProfiles || 0)} · AI rows=${formatNumber(summary.aiRows || 0)}`)}</div>
        ${renderPanelPaginationControls("entityBrand", "entity-brand", "Entity / Brand checks", activeFilter, allRows.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Entity / Brand 检查行；没有证据的 profile、sameAs、AI mention 保持 missing/unavailable。")}
        <table class="data-table compact-table">
          <thead><tr><th>Check</th><th>Status</th><th>Priority</th><th>Evidence</th><th>Action</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.title || row.checkId || "")}</td>
              <td>${escapeHtml(row.status || "")}</td>
              <td>${escapeHtml(row.priority || "")}</td>
              <td>${escapeHtml(row.evidence || "")}</td>
              <td>${escapeHtml(row.recommendation || "")}</td>
            </tr>
          `).join("") : '<tr><td colspan="5">暂无 Entity/Brand 检查行。</td></tr>'}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Entity/Brand SEO 快照。先保存站点 Profile、导入 AI Visibility 或抓取站点，然后点“构建 Entity/Brand”。</div>'}
    </section>
  `;
}

function renderLocalSeoPanel(state, filter = localSeoFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allRows, activeFilter.page, activeFilter.pageSize);
  const rows = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>Local SEO</h2>
      <div class="audit-result-note">${escapeHtml("这里检查真实配置过的城市/服务区域、NAP、LocalBusiness schema、城市/服务页、评论证据、map-pack/local SERP 证据和城市页重复风险。没有 Google Business Profile、Reviews、Maps 或本地排名证据时显示 unavailable，不会编 GBP 状态或 map-pack 排名。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.locations || 0) : "—"}</b><span>Locations</span></div>
        <div><b>${snapshot ? formatNumber(summary.serviceAreas || 0) : "—"}</b><span>Areas</span></div>
        <div><b>${snapshot ? formatNumber(summary.cityPages || 0) : "—"}</b><span>City pages</span></div>
        <div><b>${snapshot ? formatNumber(summary.localKeywords || 0) : "—"}</b><span>Keywords</span></div>
        <div><b>${snapshot ? formatNumber(summary.weak || 0) : "—"}</b><span>Weak</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("localSeo", "local-seo", "Local SEO checks", activeFilter, allRows.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 Local SEO 检查行；GBP、Reviews、Maps、map-pack 排名必须来自配置或导入证据，不会编。")}
        <table class="data-table compact-table">
          <thead><tr><th>Priority</th><th>Status</th><th>Check</th><th>URL</th><th>Evidence</th><th>Action</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.priority || "P3")}</td>
              <td>${escapeHtml(row.status || "unavailable")}</td>
              <td>${escapeHtml(row.title || row.checkId || "")}</td>
              <td>${escapeHtml(row.url || "—")}</td>
              <td>${escapeHtml(row.evidence || "—")}</td>
              <td>${escapeHtml(row.recommendation || "—")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">没有 Local SEO 检查行。先保存城市/服务区域/NAP profile，或运行 Site Audit/SERP evidence。</td></tr>'}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 Local SEO 快照。先保存真实城市/服务区域/NAP profile，运行 crawl/Site Audit 或导入 local SERP evidence，然后点“构建 Local SEO”。</div>'}
    </section>
  `;
}

function renderInternationalSeoPanel(state, filter = internationalSeoFilter) {
  const snapshot = state && state.latest ? state.latest : null;
  const summary = state && state.summary ? state.summary : snapshot && snapshot.summary || {};
  const allRows = snapshot && Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(allRows, activeFilter.page, activeFilter.pageSize);
  const rows = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>International SEO</h2>
      <div class="audit-result-note">${escapeHtml("这里检查多语言站的 locale、hreflang、return tags、x-default、localized canonical、localized sitemap、混合语言和跨语言重复风险。只使用本地 profile/crawl/page audit/sitemap 证据，不会调用 Google 收录系统、geo SERP 或翻译 API。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${snapshot ? formatNumber(summary.locales || 0) : "—"}</b><span>Locales</span></div>
        <div><b>${snapshot ? formatNumber(summary.localizedPages || 0) : "—"}</b><span>Pages</span></div>
        <div><b>${snapshot ? formatNumber(summary.pagesWithHreflang || 0) : "—"}</b><span>Hreflang</span></div>
        <div><b>${snapshot ? formatNumber(summary.returnIssues || 0) : "—"}</b><span>Return</span></div>
        <div><b>${snapshot ? formatNumber(summary.mixedLanguage || 0) : "—"}</b><span>Mixed</span></div>
        <div><b>${snapshot ? formatNumber(summary.tasks || snapshot.taskCount || 0) : "—"}</b><span>Tasks</span></div>
      </div>
      ${snapshot ? `
        ${renderPanelPaginationControls("internationalSeo", "international-seo", "International SEO checks", activeFilter, allRows.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 International SEO 检查行；Google-selected locale、收录和 geo-SERP 行为保持 unavailable，除非你导入后续证据。")}
        <table class="data-table compact-table">
          <thead><tr><th>Priority</th><th>Status</th><th>Check</th><th>URL</th><th>Evidence</th><th>Action</th></tr></thead>
          <tbody>${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.priority || "P3")}</td>
              <td>${escapeHtml(row.status || "unavailable")}</td>
              <td>${escapeHtml(row.title || row.checkId || "")}</td>
              <td>${escapeHtml(row.url || "—")}</td>
              <td>${escapeHtml(row.evidence || "—")}</td>
              <td>${escapeHtml(row.recommendation || "—")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">没有 International SEO 检查行。先保存 locale profile 或运行 Site Audit/Sitemap Diagnostics。</td></tr>'}</tbody>
        </table>
        ${snapshot.integrity && snapshot.integrity.length ? `<div class="audit-result-note">${escapeHtml(snapshot.integrity.join(" "))}</div>` : ""}
      ` : '<div class="empty">还没有 International SEO 快照。先保存站点 locale/profile，运行 crawl 或导入 Site Audit/Sitemap Diagnostics，然后点“构建 International SEO”。</div>'}
    </section>
  `;
}

function normalizeSiteAuditFilter(filter) {
  filter = filter || {};
  const page = Number(filter.page || 1);
  const pageSize = Number(filter.pageSize || 12);
  return {
    priority: String(filter.priority || "all"),
    category: String(filter.category || "all"),
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: [12, 25, 50, 100].includes(pageSize) ? pageSize : 12
  };
}

function normalizeSimplePageFilter(filter, defaultPageSize = 12) {
  filter = filter || {};
  const allowed = [8, 12, 25, 50, 100];
  const page = Number(filter.page || 1);
  const pageSize = Number(filter.pageSize || defaultPageSize);
  return {
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: allowed.includes(pageSize) ? pageSize : defaultPageSize
  };
}

function paginateRows(rows, page = 1, pageSize = 12) {
  const list = Array.isArray(rows) ? rows : [];
  const pageInput = page && typeof page === "object" ? page.page : page;
  const pageSizeInput = page && typeof page === "object" ? page.pageSize : pageSize;
  const normalized = normalizeSimplePageFilter({ page: pageInput, pageSize: pageSizeInput }, 12);
  const totalPages = Math.max(1, Math.ceil(list.length / normalized.pageSize));
  const currentPage = Math.min(normalized.page, totalPages);
  const start = (currentPage - 1) * normalized.pageSize;
  return {
    rows: list.slice(start, start + normalized.pageSize),
    total: list.length,
    page: currentPage,
    pageSize: normalized.pageSize,
    totalPages
  };
}

function normalizeTrafficFilter(filter) {
  filter = filter || {};
  const pageQuery = normalizeSimplePageFilter({ page: filter.pageQueryPage || 1, pageSize: filter.pageQueryPageSize || 12 }, 12);
  const siteQuery = normalizeSimplePageFilter({ page: filter.siteQueryPage || 1, pageSize: filter.siteQueryPageSize || 12 }, 12);
  const sitePage = normalizeSimplePageFilter({ page: filter.sitePagePage || 1, pageSize: filter.sitePagePageSize || 12 }, 12);
  const estimateKeyword = normalizeSimplePageFilter({ page: filter.estimateKeywordPage || 1, pageSize: filter.estimateKeywordPageSize || 12 }, 12);
  return {
    pageQueryPage: pageQuery.page,
    pageQueryPageSize: pageQuery.pageSize,
    siteQueryPage: siteQuery.page,
    siteQueryPageSize: siteQuery.pageSize,
    sitePagePage: sitePage.page,
    sitePagePageSize: sitePage.pageSize,
    estimateKeywordPage: estimateKeyword.page,
    estimateKeywordPageSize: estimateKeyword.pageSize
  };
}

function normalizeCompetitorFilter(filter) {
  filter = filter || {};
  const pattern = normalizeSimplePageFilter({ page: filter.patternPage || 1, pageSize: filter.patternPageSize || 12 }, 12);
  const page = normalizeSimplePageFilter({ page: filter.pagePage || 1, pageSize: filter.pagePageSize || 12 }, 12);
  const missing = normalizeSimplePageFilter({ page: filter.missingPage || 1, pageSize: filter.missingPageSize || 12 }, 12);
  const weak = normalizeSimplePageFilter({ page: filter.weakPage || 1, pageSize: filter.weakPageSize || 12 }, 12);
  return {
    patternPage: pattern.page,
    patternPageSize: pattern.pageSize,
    pagePage: page.page,
    pagePageSize: page.pageSize,
    missingPage: missing.page,
    missingPageSize: missing.pageSize,
    weakPage: weak.page,
    weakPageSize: weak.pageSize
  };
}

function normalizePrdCoverageFilter(filter) {
  filter = filter || {};
  const action = normalizeSimplePageFilter({ page: filter.actionPage || 1, pageSize: filter.actionPageSize || 12 }, 12);
  const closed = normalizeSimplePageFilter({ page: filter.closedPage || 1, pageSize: filter.closedPageSize || 12 }, 12);
  return {
    actionPage: action.page,
    actionPageSize: action.pageSize,
    closedPage: closed.page,
    closedPageSize: closed.pageSize
  };
}

function normalizeImportDiagnosticFilter(filter) {
  filter = filter || {};
  const placeholder = normalizeSimplePageFilter({ page: filter.placeholderPage || 1, pageSize: filter.placeholderPageSize || 12 }, 12);
  const issue = normalizeSimplePageFilter({ page: filter.issuePage || 1, pageSize: filter.issuePageSize || 12 }, 12);
  return {
    placeholderPage: placeholder.page,
    placeholderPageSize: placeholder.pageSize,
    issuePage: issue.page,
    issuePageSize: issue.pageSize
  };
}

function normalizeAuthorityFilter(filter) {
  filter = filter || {};
  const risk = normalizeSimplePageFilter({ page: filter.riskPage || 1, pageSize: filter.riskPageSize || 12 }, 12);
  const opportunity = normalizeSimplePageFilter({ page: filter.opportunityPage || 1, pageSize: filter.opportunityPageSize || 12 }, 12);
  const prompt = normalizeSimplePageFilter({ page: filter.promptPage || 1, pageSize: filter.promptPageSize || 12 }, 12);
  return {
    riskPage: risk.page,
    riskPageSize: risk.pageSize,
    opportunityPage: opportunity.page,
    opportunityPageSize: opportunity.pageSize,
    promptPage: prompt.page,
    promptPageSize: prompt.pageSize
  };
}

function siteAuditPriorityRank(priority) {
  return { P0: 0, P1: 1, P2: 2, P3: 3 }[priority] ?? 9;
}

function siteAuditCategoryLabel(category) {
  const labels = {
    http_status: "HTTP 状态",
    indexability: "可索引性",
    canonical: "Canonical",
    snippet: "标题/描述",
    content: "内容/H1",
    duplicate_content: "重复内容",
    sitemap: "Sitemap",
    internal_link: "内链",
    redirect: "重定向",
    media: "图片",
    structured_data: "结构化数据",
    rendering_evidence: "JS 渲染证据",
    https: "HTTPS"
  };
  return labels[category] || category || "其他";
}

function filterSiteAuditIssues(issues, filter) {
  issues = Array.isArray(issues) ? issues : [];
  const active = normalizeSiteAuditFilter(filter);
  return issues
    .filter((issue) => active.priority === "all" || issue.priority === active.priority)
    .filter((issue) => active.category === "all" || issue.category === active.category)
    .sort((a, b) => {
      const priorityDiff = siteAuditPriorityRank(a.priority) - siteAuditPriorityRank(b.priority);
      if (priorityDiff) return priorityDiff;
      return String(a.category || "").localeCompare(String(b.category || ""));
    });
}

function summarizeSiteAuditIssuesForUi(issues) {
  issues = Array.isArray(issues) ? issues : [];
  return issues.reduce((acc, issue) => {
    const priority = issue.priority || "unknown";
    const category = issue.category || "unknown";
    acc.priorityCounts[priority] = (acc.priorityCounts[priority] || 0) + 1;
    acc.categoryCounts[category] = (acc.categoryCounts[category] || 0) + 1;
    return acc;
  }, { priorityCounts: {}, categoryCounts: {} });
}

function renderSiteAuditFilterOptions(values, activeValue, labeler = (value) => value) {
  return values.map((value) => `
    <option value="${escapeAttr(value)}"${value === activeValue ? " selected" : ""}>${escapeHtml(labeler(value))}</option>
  `).join("");
}

function renderSiteAuditCategoryChips(categoryCounts) {
  categoryCounts = categoryCounts || {};
  const entries = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (!entries.length) return '<div class="empty compact-empty">没有可聚合的问题类型。</div>';
  return `
    <div class="audit-chip-grid" aria-label="Site Audit 问题类型统计">
      ${entries.map(([category, count]) => `
        <span class="audit-chip">
          <b>${escapeHtml(siteAuditCategoryLabel(category))}</b>
          <small>${formatNumber(count)}</small>
        </span>
      `).join("")}
    </div>
  `;
}

function buildSiteAuditUserView(latest, priorityCounts) {
  priorityCounts = priorityCounts && typeof priorityCounts === "object" ? priorityCounts : {};
  const summary = latest && latest.summary ? latest.summary : {};
  const assessments = latest && Array.isArray(latest.pageAssessments) ? latest.pageAssessments : [];
  const observedNumber = (value) => value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
  const issuesObserved = Boolean(latest && latest.issuesObserved === true && Array.isArray(latest.issues));
  const p0 = observedNumber(priorityCounts.P0) ?? (issuesObserved ? 0 : null);
  const p1 = observedNumber(priorityCounts.P1) ?? (issuesObserved ? 0 : null);
  const averageScore = Number.isFinite(summary.averagePageScore) ? Number(summary.averagePageScore) : null;
  const weakOrBlocked = observedNumber(summary.weakOrBlockedPages);
  const totalPages = observedNumber(latest?.pageCount) ?? observedNumber(summary.pages);
  const topRisks = Array.isArray(summary.topPageRisks) ? summary.topPageRisks.slice(0, 3) : [];
  const pageGradeCounts = summary.pageGradeCounts || {};
  const blockedPages = observedNumber(pageGradeCounts.blocked);
  const needsDataPages = observedNumber(summary.needsDataPages) ?? observedNumber(pageGradeCounts.needs_data);
  const crawlCoverage = summary.crawlCoverage || latest && latest.crawlCoverage || {};
  const crawlCoverageStatus = crawlCoverage.evidenceStatus || "needs_data";
  const renderingCoverage = summary.renderingCoverage || latest && latest.renderingCoverage || {};
  const renderingTruth = latest && latest.renderingEvidenceTruth && typeof latest.renderingEvidenceTruth === "object"
    ? latest.renderingEvidenceTruth
    : null;
  const renderingRequestKnown = renderingTruth && typeof renderingTruth.requested === "boolean";
  const renderingRequested = renderingTruth?.requested === true;
  const declaredRenderingStatus = String(renderingTruth?.evidenceStatus || "").toLowerCase();
  const renderingStatus = ["available", "partial", "unavailable", "not_requested"].includes(declaredRenderingStatus)
    ? declaredRenderingStatus
    : "needs_data";
  const renderingCandidatePass = renderingStatus === "available" && renderingTruth?.candidatePass === true;
  const observedRenderCount = (value) => value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
  const verifiedRenderingCounts = renderingTruth && renderingTruth.counts && typeof renderingTruth.counts === "object" ? renderingTruth.counts : {};
  const renderAttemptedPages = observedRenderCount(verifiedRenderingCounts.attemptedPages);
  const renderAvailablePages = observedRenderCount(verifiedRenderingCounts.availablePages);
  const renderPartialPages = observedRenderCount(verifiedRenderingCounts.partialPages);
  const renderUnavailablePages = observedRenderCount(verifiedRenderingCounts.unavailablePages);
  const renderNotAttemptedPages = observedRenderCount(verifiedRenderingCounts.notAttemptedPages);
  const renderedCapturePages = renderAvailablePages == null || renderPartialPages == null ? null : renderAvailablePages + renderPartialPages;
  const renderingFailureDetails = (latest && Array.isArray(latest.pages) ? latest.pages : [])
    .map((page) => page && page.renderedEvidence ? {
      code: page.renderedEvidence.failureCode || "",
      reason: page.renderedEvidence.failureReason || ""
    } : null)
    .filter((item) => item && item.code && !["not_requested", "render_limit_reached"].includes(item.code))
    .filter((item, index, rows) => rows.findIndex((row) => row.code === item.code && row.reason === item.reason) === index)
    .slice(0, 3);
  const renderingFailureCodes = renderingFailureDetails.map((item) => item.code);
  const strongestRenderingConclusion = renderingTruth && renderingTruth.strongestPermittedConclusion
    ? `${renderingTruth.strongestPermittedConclusion} 本地浏览器证据不证明 Google 的渲染、收录、排名或流量结果。`
    : "缺少服务端逐页 artifact 校验结果；aggregate 不能替代证据，未知或失败不能当作零差异、健康或搜索问题。";
  let verdict = "站点审计证据不完整；先确认覆盖范围、来源和逐页回执。";
  let tone = "watch";
  if (needsDataPages != null && totalPages != null && needsDataPages > 0 && needsDataPages >= totalPages) {
    verdict = `当前 ${formatNumber(needsDataPages)} 个页面都缺少可用抓取证据，不能判断站点健康。`;
    tone = "watch";
  } else if (Number(p0) > 0 || Number(blockedPages) > 0) {
    verdict = `先别急着做内容，${formatNumber(Number(p0) > 0 ? p0 : blockedPages)} 个阻断信号可能影响收录或页面资格。`;
    tone = "bad";
  } else if (Number(weakOrBlocked) > 0 || Number(p1) > 0) {
    verdict = "页面可以继续推进；先核实直接技术风险和待评审页面，不要用审计分数驱动扩写。";
    tone = "warn";
  } else if (Number(totalPages) > 0 && crawlCoverageStatus === "available" && renderingCandidatePass) {
    verdict = "已抓取且已渲染的范围内未见当前规则阻断；这不是整站健康、Google 渲染或搜索结果证明。";
    tone = "good";
  } else if (Number(totalPages) > 0) {
    verdict = `已观察 ${formatNumber(totalPages)} 个页面，但 crawl=${crawlCoverageStatus}、JavaScript 渲染=${renderingStatus}，不能判断整站基础健康。`;
    tone = "watch";
  }
  const actions = [];
  if (Number(needsDataPages) > 0) actions.push(`先补抓取证据：${formatNumber(needsDataPages)} 个页面仍是 needs_data；未知不能当作健康或零问题。`);
  if (crawlCoverageStatus !== "available") actions.push(`补齐 crawl/graph coverage（当前 ${crawlCoverageStatus}）；观察子集不能证明整站零问题。`);
  if (!renderingRequested || renderingStatus === "unavailable" || renderingStatus === "needs_data") actions.push("目标页 JavaScript 渲染证据不可用；静态 HTML 不能冒充 rendered DOM，也不能据此判断 JS 风险。");
  else if (renderingStatus === "partial") actions.push("补抓失败/不完整的 JS 页面；当前只能复核已观察字段，不能给整站或 Googlebot 结论。");
  if (Number(p0) > 0) actions.push("先修有独立证据的 P0：HTTP、访问、robots/noindex、CDN、安全或大范围生产阻断。");
  if (topRisks.length) actions.push(`优先打开风险页：${topRisks.map((row) => shortUrl(row.url || "")).join("、")}。`);
  if (Number(weakOrBlocked) > 0) actions.push("逐页核对 page role、证据覆盖和用户任务；分数本身不授权扩写、合并或 noindex。");
  if (Number(p1) > 0) actions.push("逐项复核 P1 的直接证据、范围和验收；上下文型 metadata、H1、schema、sitemap 观察保持 P2。");
  if (!actions.length) actions.push("继续导入 GSC/排名证据，用真实点击和曝光验证修复效果。");
  const dimensions = summarizeAssessmentDimensions(assessments);
  return {
    verdict,
    tone,
    averageScore,
    weakOrBlocked,
    blockedPages,
    needsDataPages,
    crawlCoverageStatus,
    renderingRequestKnown,
    renderingRequested,
    renderingStatus,
    renderingCandidatePass,
    renderingCoverage,
    renderingTruth,
    renderAttemptedPages,
    renderAvailablePages,
    renderPartialPages,
    renderUnavailablePages,
    renderNotAttemptedPages,
    renderedCapturePages,
    renderingFailureDetails,
    renderingFailureCodes,
    strongestRenderingConclusion,
    topRisks,
    actions: actions.slice(0, 3),
    dimensions
  };
}

function summarizeAssessmentDimensions(assessments) {
  const rows = [];
  const labels = {
    indexability: "收录资格",
    snippet: "搜索摘要",
    intent_focus: "页面意图",
    content_depth: "内容深度",
    architecture: "内链入口",
    trust_safety: "信任安全",
    experience_media: "体验图片",
    structured_data: "结构化数据"
  };
  assessments.forEach((assessment) => {
    (assessment.dimensions || []).forEach((dimension) => {
      const row = rows.find((item) => item.id === dimension.id);
      if (row) {
        if (Number.isFinite(dimension.score)) row.total += dimension.score; else row.unknown += 1;
        row.count += 1;
        row.blocked += dimension.status === "blocked" ? 1 : 0;
        row.needsWork += dimension.status === "needs-work" ? 1 : 0;
      } else {
        rows.push({
          id: dimension.id,
          label: labels[dimension.id] || dimension.id,
          total: Number.isFinite(dimension.score) ? dimension.score : 0,
          unknown: Number.isFinite(dimension.score) ? 0 : 1,
          count: 1,
          blocked: dimension.status === "blocked" ? 1 : 0,
          needsWork: dimension.status === "needs-work" ? 1 : 0
        });
      }
    });
  });
  return rows
    .map((row) => ({ ...row, score: !row.unknown && row.count ? Math.round(row.total / row.count) : null }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 4);
}

function renderSiteAuditUserSummary(view) {
  const displayCount = (value) => value == null ? "未知" : formatNumber(value);
  const requestedLabel = view.renderingRequestKnown ? view.renderingRequested ? "是" : "否" : "未知";
  let failureLabel = "是否执行及失败原因未知";
  if (view.renderingRequestKnown && !view.renderingRequested) {
    failureLabel = "未请求目标页 JavaScript 渲染";
  } else if (view.renderingRequested && view.renderingFailureDetails.length) {
    failureLabel = view.renderingFailureDetails.map((item) => item.reason ? `${item.code}：${item.reason}` : item.code).join("；");
  } else if (view.renderingRequested && view.renderUnavailablePages === 0 && Number(view.renderAttemptedPages) > 0) {
    failureLabel = "已尝试范围内未观察到采集失败";
  } else if (view.renderingRequested && view.renderUnavailablePages == null) {
    failureLabel = "失败原因未知";
  } else if (view.renderingRequested && Number(view.renderUnavailablePages) > 0) {
    failureLabel = "失败原因未返回";
  } else if (view.renderingRequested) {
    failureLabel = "没有页面进入渲染尝试";
  }
  const evidenceFirst = `JavaScript 渲染请求=${requestedLabel}；覆盖=${view.renderingStatus}；尝试=${displayCount(view.renderAttemptedPages)}；取得 DOM=${displayCount(view.renderedCapturePages)}；失败=${displayCount(view.renderUnavailablePages)}；未尝试=${displayCount(view.renderNotAttemptedPages)}；失败原因=${failureLabel}。允许的最强结论：${view.strongestRenderingConclusion}`;
  return `
    <div class="site-audit-summary ${escapeAttr(view.tone)}" role="region" aria-label="Site Audit 证据优先摘要">
      <p class="sr-only">${escapeHtml(evidenceFirst)}</p>
      <div class="site-audit-verdict">
        <span>${escapeHtml(siteAuditToneLabel(view.tone))}</span>
        <b>${escapeHtml(view.verdict)}</b>
      </div>
      <div class="site-audit-facts" aria-label="Site Audit 关键判断">
        <span><b>${view.averageScore == null ? "—" : formatNumber(view.averageScore)}</b><small>上下文审计分</small></span>
        <span><b>${escapeHtml(displayCount(view.weakOrBlocked))}</b><small>弱/阻断页</small></span>
        <span><b>${escapeHtml(displayCount(view.blockedPages))}</b><small>阻断页</small></span>
      </div>
      <div class="site-audit-next">
        <p><b>证据状态：</b>JavaScript 渲染请求=${escapeHtml(requestedLabel)}；coverage=${escapeHtml(view.renderingStatus)}；尝试=${escapeHtml(displayCount(view.renderAttemptedPages))}；取得 DOM=${escapeHtml(displayCount(view.renderedCapturePages))}；其中完整=${escapeHtml(displayCount(view.renderAvailablePages))}、partial=${escapeHtml(displayCount(view.renderPartialPages))}；失败=${escapeHtml(displayCount(view.renderUnavailablePages))}；未尝试=${escapeHtml(displayCount(view.renderNotAttemptedPages))}。crawl=${escapeHtml(view.crawlCoverageStatus)}。</p>
        <p><b>失败状态：</b>${escapeHtml(failureLabel)}。</p>
        <p><b>允许的最强结论：</b>${escapeHtml(view.strongestRenderingConclusion)}</p>
        ${view.actions.map((action) => `<p>${escapeHtml(action)}</p>`).join("")}
      </div>
      ${view.dimensions.length ? `
        <div class="site-audit-dimensions" aria-label="最弱页面维度">
          ${view.dimensions.map((row) => `
            <span>
              <b>${escapeHtml(row.label)}</b>
              <small>${formatNumber(row.score)}/100${row.blocked ? ` · 阻断 ${formatNumber(row.blocked)}` : row.needsWork ? ` · 待改 ${formatNumber(row.needsWork)}` : ""}</small>
            </span>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function siteAuditToneLabel(tone) {
  return tone === "bad" ? "先修阻断" : tone === "warn" ? "可以推进" : tone === "good" ? "已测范围可用" : "待判断";
}

function renderSiteAuditPanel(siteAuditState, filter) {
  const audits = siteAuditState && Array.isArray(siteAuditState.audits) ? siteAuditState.audits : [];
  const loadError = siteAuditState && siteAuditState.ok === false
    ? siteAuditState.error || siteAuditState.status || "Site Audit 回读失败"
    : "";
  const latest = audits[0] || null;
  const summary = latest && latest.summary ? latest.summary : {};
  const activeFilter = normalizeSiteAuditFilter(filter);
  const allIssues = latest && Array.isArray(latest.issues) ? latest.issues : [];
  const filteredIssues = filterSiteAuditIssues(allIssues, activeFilter);
  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const visibleIssues = filteredIssues.slice(start, start + activeFilter.pageSize);
  const uiSummary = summarizeSiteAuditIssuesForUi(allIssues);
  const priorityCounts = { ...(summary.priorityCounts || {}), ...uiSummary.priorityCounts };
  const categoryCounts = { ...(summary.issueCounts || {}), ...uiSummary.categoryCounts };
  const categories = ["all", ...Object.keys(categoryCounts).sort((a, b) => siteAuditCategoryLabel(a).localeCompare(siteAuditCategoryLabel(b)))];
  const userView = latest ? buildSiteAuditUserView(latest, priorityCounts) : null;
  const displayObserved = (...values) => {
    const value = values.find((item) => item != null && item !== "" && Number.isFinite(Number(item)));
    return value == null ? "未知" : formatNumber(Number(value));
  };
  const issuesCollectionObserved = Boolean(latest && latest.issuesObserved === true && Array.isArray(latest.issues));
  const observedPriorityCount = (priority) => Object.prototype.hasOwnProperty.call(priorityCounts, priority)
    ? displayObserved(priorityCounts[priority])
    : issuesCollectionObserved ? "0" : "未知";
  return `
    <section class="workbench-section">
      <h2>Site Audit</h2>
      ${latest ? `
        ${renderSiteAuditUserSummary(userView)}
        <div class="mini-kpi-grid">
          <div><b>${escapeHtml(displayObserved(latest.pageCount, summary.pages))}</b><span>Pages</span></div>
          <div><b>${escapeHtml(displayObserved(latest.issueCount, issuesCollectionObserved ? allIssues.length : null))}</b><span>Issues</span></div>
          <div><b>${escapeHtml(displayObserved(latest.taskCount, summary.tasks))}</b><span>Tasks</span></div>
          <div><b>${escapeHtml(observedPriorityCount("P0"))}</b><span>P0</span></div>
        </div>
        <div class="audit-priority-grid" aria-label="Site Audit 优先级统计">
          ${["P0", "P1", "P2", "P3"].map((priority) => `
            <span class="audit-priority ${priority.toLowerCase()}">
              <b>${escapeHtml(priority)}</b>
              <small>${escapeHtml(observedPriorityCount(priority))}</small>
            </span>
          `).join("")}
        </div>
        ${renderSiteAuditCategoryChips(categoryCounts)}
        <div class="audit-filter-row">
          <label>
            <span>优先级</span>
            <select class="toolbar-select" id="siteAuditPriorityFilter" aria-label="按 Site Audit 优先级筛选">
              ${renderSiteAuditFilterOptions(["all", "P0", "P1", "P2", "P3"], activeFilter.priority, (value) => value === "all" ? "全部优先级" : value)}
            </select>
          </label>
          <label>
            <span>问题类型</span>
            <select class="toolbar-select" id="siteAuditCategoryFilter" aria-label="按 Site Audit 问题类型筛选">
              ${renderSiteAuditFilterOptions(categories, activeFilter.category, (value) => value === "all" ? "全部问题类型" : siteAuditCategoryLabel(value))}
            </select>
          </label>
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="siteAuditPageSize" aria-label="Site Audit 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-site-audit-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-site-audit-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前筛选命中 ${filteredIssues.length} / ${allIssues.length} 个问题，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Site Audit 问题。只有有直接证据的 P0/P1 才进入任务队列；上下文启发式保持 P2，Verified 仍必须有 proof。`)}</div>
        ${visibleIssues.length ? `
          <table class="data-table">
            <thead><tr><th>Priority</th><th>Type</th><th>Issue</th><th>URL</th></tr></thead>
            <tbody>
              ${visibleIssues.map((issue) => `<tr><td>${escapeHtml(issue.priority || "")}</td><td>${escapeHtml(siteAuditCategoryLabel(issue.category || ""))}</td><td>${escapeHtml(issue.title || "")}</td><td>${escapeHtml(shortUrl(issue.url || ""))}</td></tr>`).join("")}
            </tbody>
          </table>
        ` : '<div class="empty">当前筛选下没有问题。换一个优先级或问题类型继续看。</div>'}
        ${renderJavascriptRenderReceipts(latestJavascriptRenderSnapshotState)}
      ` : loadError
        ? `<div class="empty">Site Audit 数据不可用：${escapeHtml(loadError)}。没有把回读失败显示成零条问题或健康状态。</div>`
        : '<div class="empty">还没有 Site Audit。可以先点“抓取站点（含 JS）”取得本机 Chrome 逐页回执，或导入 Site Audit CSV。导入数据会保持 imported_unverified，不能冒充本机渲染证据。</div>'}
    </section>
  `;
}

function renderJavascriptRenderReceipts(state) {
  if (state && state.ok === false) {
    return `<div class="audit-result-note">JavaScript 逐页回执不可用：${escapeHtml(state.error || state.status || "未知错误")}。回读失败不会显示成零失败或渲染成功。</div>`;
  }
  const snapshots = state && Array.isArray(state.snapshots) ? state.snapshots : [];
  if (!snapshots.length) {
    return '<div class="audit-result-note">JavaScript 逐页回执：尚无可显示记录。浏览器可执行文件存在只表示 readiness，不是渲染证据。</div>';
  }
  return `
    <div class="audit-result-note">JavaScript 逐页回执由服务端重新计算 truth；存储标签、导入字段和空数组都不能自行获得通过。这里只证明一次本机 Chrome 观察，不证明 Googlebot、收录、排名或流量。</div>
    <table class="data-table" aria-label="JavaScript 逐页渲染回执">
      <thead><tr><th>URL</th><th>Truth</th><th>Browser</th><th>时间</th><th>证据</th></tr></thead>
      <tbody>${snapshots.slice(0, 10).map((row) => {
        const truth = row.renderingTruth || {};
        const evidence = row.renderedEvidence || {};
        const browser = evidence.browser || {};
        const response = evidence.mainDocumentResponse || {};
        const comparison = row.comparison || {};
        const problems = Array.isArray(truth.problems) ? truth.problems : [];
        const hashPart = (value) => /^[a-f0-9]{64}$/i.test(String(value || "")) ? String(value).slice(0, 12) : "未知";
        const responseLabel = response.status != null || response.mimeType
          ? `${response.status == null ? "状态未知" : `HTTP ${response.status}`} / ${response.mimeType || "MIME 未知"}`
          : "主文档响应未知";
        const evidenceLabel = [
          `raw=${hashPart(row.rawHtmlHash)}`,
          `rendered=${hashPart(evidence.renderedDomHash)}`,
          `snapshot=${hashPart(evidence.snapshotHash)}`,
          `document=${responseLabel}`,
          `comparison=${comparison.classification || comparison.state || "needs_data"}`,
          problems.length ? `problems=${problems.slice(0, 3).join(", ")}` : "problems=未返回"
        ].join("；");
        const requestedUrl = row.requestedUrl || row.url || "未知";
        const finalUrl = evidence.finalUrl || "未知";
        return `<tr><td>${escapeHtml(shortUrl(requestedUrl))}<br><small>final: ${escapeHtml(shortUrl(finalUrl))}</small></td><td>${escapeHtml(truth.state || "needs_data")}</td><td>${escapeHtml([browser.name, browser.version].filter(Boolean).join(" ") || "未知")}</td><td>${escapeHtml(evidence.completedAt || row.createdAt || "未知")}</td><td>${escapeHtml(evidenceLabel)}</td></tr>`;
      }).join("")}</tbody>
    </table>
  `;
}

function renderUrlInspectionPanel(state, filter) {
  const inspections = state && Array.isArray(state.inspections) ? state.inspections : [];
  const latest = inspections[0] || null;
  const summary = latest && latest.summary ? latest.summary : {};
  const allRows = latest && Array.isArray(latest.rows) ? latest.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>URL Inspection</h2>
      ${latest ? `
        <div class="mini-kpi-grid">
          <div><b>${formatNumber(latest.rowCount || allRows.length || 0)}</b><span>URLs</span></div>
          <div><b>${formatNumber(latest.taskCount || 0)}</b><span>Tasks</span></div>
          <div><b>${formatNumber(summary.acceptedExclusions || 0)}</b><span>Accepted</span></div>
          <div><b>${formatNumber((summary.severityCounts && (summary.severityCounts.P0 || 0)) || 0)}</b><span>P0</span></div>
        </div>
        <div class="audit-result-note">${escapeHtml("Accepted 表示聊天、进度、静态资源、已删除 mock/角色等不需要索引的 URL。它们会沉淀为证据，但不会生成 P0 修复任务。")}</div>
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="urlInspectionPageSize" aria-label="URL Inspection 每页数量">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-url-inspection-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-url-inspection-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前导入 ${allRows.length} 个 URL Inspection 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 URL Inspection 行；不会调用 Google Request Indexing API。`)}</div>
        <table class="data-table">
          <thead><tr><th>Severity</th><th>Category</th><th>URL</th><th>Status</th></tr></thead>
          <tbody>
            ${rows.length ? rows.map((row) => `<tr><td>${escapeHtml(row.severity || "")}</td><td>${escapeHtml(row.category || "")}</td><td>${escapeHtml(shortUrl(row.url || ""))}</td><td>${escapeHtml(row.coverageState || row.verdict || row.reason || "")}</td></tr>`).join("") : '<tr><td colspan="4">URL Inspection 导入没有行。</td></tr>'}
          </tbody>
        </table>
      ` : '<div class="empty">还没有 URL Inspection 导入。可从 GSC 手动整理 CSV：URL、Coverage State、Verdict、Indexing Allowed、Crawl Allowed、User Canonical、Google Canonical、Last Crawl、Sitemap、Notes。</div>'}
    </section>
  `;
}

function renderUrlInventoryPanel(state, filter) {
  const snapshot = state && state.snapshot ? state.snapshot : null;
  if (!snapshot) {
    return `
      <section class="workbench-section">
        <h2>URL Inventory / Sitemap Coverage</h2>
        <div class="empty">还没有 URL 台账。先抓取当前站点或导入 Site Audit CSV；如果有 GSC URL Inspection CSV，再导入后点击“构建 URL Inventory”。当前状态：${escapeHtml(state && state.status || "未刷新")}</div>
      </section>
    `;
  }
  const summary = snapshot.summary || {};
  const allRows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const sourceStatus = snapshot.sourceStatus || {};
  return `
    <section class="workbench-section">
      <h2>URL Inventory / Sitemap Coverage</h2>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(snapshot.rowCount || summary.urls || 0)}</b><span>URLs</span></div>
        <div><b>${formatNumber(summary.inSitemap)}</b><span>In Sitemap</span></div>
        <div><b>${formatNumber(summary.indexableMissingSitemap)}</b><span>Missing Sitemap</span></div>
        <div><b>${formatNumber(summary.sitemapNonIndexable)}</b><span>Sitemap Bad</span></div>
        <div><b>${formatNumber(summary.orphanIndexable)}</b><span>Orphans</span></div>
        <div><b>${formatNumber(snapshot.taskCount || summary.tasks || 0)}</b><span>Tasks</span></div>
      </div>
      <div class="audit-result-note">${escapeHtml(`证据源：Site Audit=${sourceStatus.siteAudit || "unavailable"}，URL Inspection=${sourceStatus.urlInspection || "unavailable"}，Site Profile=${sourceStatus.siteProfile || "unavailable"}。这里不会调用 Google Request Indexing，也不会脑补收录状态。Accepted=${summary.acceptedExclusions || 0}。`)}</div>
      <div class="task-filter-row">
        <label>
          <span>Rows</span>
          <select class="toolbar-select" id="urlInventoryPageSize" aria-label="URL Inventory 每页数量">
            ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
          </select>
        </label>
      </div>
      <div class="toolbar compact-toolbar">
        <button type="button" data-url-inventory-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
        <button type="button" data-url-inventory-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
      </div>
      <div class="audit-result-note">${escapeHtml(`当前 URL 台账 ${allRows.length} 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 URL Inventory 行，未知字段仍显示为 — 或 unknown。`)}</div>
      <table class="data-table">
        <thead><tr><th>Priority</th><th>State</th><th>URL</th><th>Status</th><th>Sitemap</th><th>Inlinks</th><th>Reason</th></tr></thead>
        <tbody>
          ${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.priority || "")}</td>
              <td>${escapeHtml(urlInventoryStateLabel(row.inventoryState))}</td>
              <td>${escapeHtml(shortUrl(row.url || ""))}</td>
              <td>${escapeHtml(row.statusCode === "" || row.statusCode == null ? "—" : String(row.statusCode))}</td>
              <td>${escapeHtml(row.inSitemap === true ? "yes" : row.inSitemap === false ? "no" : "unknown")}</td>
              <td>${escapeHtml(row.inlinks === "" || row.inlinks == null ? "—" : String(row.inlinks))}</td>
              <td>${escapeHtml(row.reason || "")}</td>
            </tr>
          `).join("") : '<tr><td colspan="7">没有 URL 台账行。</td></tr>'}
        </tbody>
      </table>
      ${(snapshot.integrity || []).length ? `<div class="audit-result-note">${escapeHtml((snapshot.integrity || []).join(" "))}</div>` : ""}
    </section>
  `;
}

function urlInventoryStateLabel(value) {
  return {
    healthy: "Healthy",
    indexable_missing_sitemap: "Indexable missing sitemap",
    sitemap_non_indexable: "Sitemap non-indexable",
    orphan_indexable: "Orphan indexable",
    inspection_not_indexed: "Inspection not indexed",
    canonical_conflict: "Canonical conflict",
    accepted_exclusion: "Accepted exclusion",
    inspection_only: "Inspection only",
    sitemap_unknown: "Sitemap unknown",
    review: "Review"
  }[value] || value || "Review";
}

function renderSitemapDiagnosticsPanel(state, filter) {
  const snapshot = state && state.snapshot ? state.snapshot : null;
  if (!snapshot) {
    return `
      <section class="workbench-section">
        <h2>Sitemap Diagnostics</h2>
        <div class="empty">还没有 Sitemap Diagnostics。先保存站点 Profile 或让当前页面能推导出 /sitemap.xml，然后点击“构建 Sitemap Diagnostics”。当前状态：${escapeHtml(state && state.status || "未刷新")}</div>
      </section>
    `;
  }
  const summary = snapshot.summary || {};
  const allRows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const totalPages = Math.max(1, Math.ceil(allRows.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const rows = allRows.slice(start, start + activeFilter.pageSize);
  const sourceStatus = snapshot.sourceStatus || {};
  return `
    <section class="workbench-section">
      <h2>Sitemap Diagnostics</h2>
      <div class="mini-kpi-grid">
        <div><b>${formatNumber(summary.urls)}</b><span>Sitemap URLs</span></div>
        <div><b>${formatNumber(snapshot.sourceCount || summary.sources || 0)}</b><span>Sources</span></div>
        <div><b>${formatNumber(summary.sitemap4xx)}</b><span>4xx</span></div>
        <div><b>${formatNumber(summary.sitemapNoindex)}</b><span>Noindex</span></div>
        <div><b>${formatNumber(summary.canonicalConflicts || 0)}</b><span>Canonical</span></div>
        <div><b>${formatNumber(snapshot.taskCount || summary.tasks || 0)}</b><span>Tasks</span></div>
      </div>
      <div class="audit-result-note">${escapeHtml(`公开 sitemap 诊断：覆盖=${summary.coverage || "unknown"}，实测 URL=${formatNumber(summary.observedUrls ?? snapshot.rowCount)}，各状态仅统计已观察行。Fetch=${sourceStatus.fetch || "not_run"}，Site Audit=${sourceStatus.siteAudit || "unavailable"}，URL Inventory=${sourceStatus.urlInventory || "unavailable"}。这不是 GSC Sitemaps API 提交/发现状态。Roots：${(snapshot.roots || []).join(", ") || "未设置"}`)}</div>
      ${snapshot.fetchErrors && snapshot.fetchErrors.length ? `<div class="audit-result-note">${escapeHtml(`抓取错误：${snapshot.fetchErrors.map((item) => `${item.url || ""} ${item.error || item.status || ""}`).join("; ")}`)}</div>` : ""}
      <div class="task-filter-row">
        <label>
          <span>Rows</span>
          <select class="toolbar-select" id="sitemapDiagnosticsPageSize" aria-label="Sitemap Diagnostics 每页数量">
            ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
          </select>
        </label>
      </div>
      <div class="toolbar compact-toolbar">
        <button type="button" data-sitemap-diagnostics-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
        <button type="button" data-sitemap-diagnostics-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
      </div>
      <div class="audit-result-note">${escapeHtml(`当前 sitemap 诊断 ${allRows.length} 行，第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Sitemap Diagnostics 行；不会把公开 sitemap 检查说成 GSC 提交状态。`)}</div>
      <table class="data-table">
        <thead><tr><th>Priority</th><th>Issue</th><th>URL</th><th>Status</th><th>Lastmod</th><th>Reason</th></tr></thead>
        <tbody>
          ${rows.length ? rows.map((row) => `
            <tr>
              <td>${escapeHtml(row.priority || "")}</td>
              <td>${escapeHtml(sitemapIssueLabel(row.issueType))}</td>
              <td>${escapeHtml(shortUrl(row.url || ""))}</td>
              <td>${escapeHtml(row.statusCode === "" || row.statusCode == null ? "—" : String(row.statusCode))}</td>
              <td>${escapeHtml(row.lastmod || "—")}</td>
              <td>${escapeHtml(row.reason || "")}</td>
            </tr>
          `).join("") : '<tr><td colspan="6">没有 sitemap URL 行。公开 sitemap 可能不可访问，或还没有保存 sitemap URL。</td></tr>'}
        </tbody>
      </table>
      ${(snapshot.integrity || []).length ? `<div class="audit-result-note">${escapeHtml((snapshot.integrity || []).join(" "))}</div>` : ""}
    </section>
  `;
}

function sitemapIssueLabel(value) {
  return {
    ok: "OK",
    sitemap_4xx: "Sitemap 4xx",
    sitemap_noindex: "Sitemap noindex",
    sitemap_redirect: "Sitemap redirect",
    sitemap_canonical_conflict: "Canonical conflict",
    sitemap_uncrawled: "Uncrawled",
    accepted_exclusion: "Accepted exclusion"
  }[value] || value || "Review";
}

function normalizeBriefFilter(filter) {
  filter = filter || {};
  const page = Number(filter.page || 1);
  const pageSize = Number(filter.pageSize || 5);
  return {
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: [5, 10, 25, 50].includes(pageSize) ? pageSize : 5
  };
}

function renderBriefPanel(briefState, filter) {
  const allBriefs = briefState && Array.isArray(briefState.briefs) ? briefState.briefs : [];
  const activeFilter = normalizeBriefFilter(filter);
  const totalPages = Math.max(1, Math.ceil(allBriefs.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const briefs = allBriefs.slice(start, start + activeFilter.pageSize);
  return `
    <section class="workbench-section">
      <h2>内容 Brief</h2>
      ${allBriefs.length ? `
        <div class="task-filter-row">
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="briefPageSize" aria-label="Brief 每页数量">
              ${renderTaskFilterOptions(["5", "10", "25", "50"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-brief-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-brief-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前共有 ${allBriefs.length} 个内容 Brief。第 ${currentPage} / ${totalPages} 页。页面内可用分页读完全部 Brief，也可以复制 Brief 报告用于交付。`)}</div>
      ` : ""}
      ${briefs.length ? briefs.map((brief) => `
        <article class="brief-card">
          <b>${escapeHtml(brief.keyword)}</b>
          <span>${escapeHtml(brief.title || brief.h1 || "")}</span>
          <small>${escapeHtml(`目标：${brief.targetUrl || "未设置"} · 意图：${brief.intent || "unknown"} · 类型：${brief.pageType || "unknown"}`)}</small>
          <small>${escapeHtml(`状态：${brief.lifecycleStatus || brief.status || "manual_review"} · 权限：${brief.automationPermission || "propose"} · 新页面：${brief.allowNewPages === true ? "仅空白提案获授权" : "禁止"}`)}</small>
          <small>${escapeHtml(`新页面 Gate：${brief.newPageGate && brief.newPageGate.status || "needs_data"} · 缺失：${brief.newPageGate && Array.isArray(brief.newPageGate.missing) && brief.newPageGate.missing.length ? brief.newPageGate.missing.join(", ") : "无已知缺失"}`)}</small>
          <small>${escapeHtml(`UX Guard：${brief.uxGuardRequired ? "必需" : "unknown"} · Apply approval：${brief.applyApprovalRequired ? "必需" : "unknown"} · Publish approval：${brief.publishApprovalRequired ? "独立且必需" : "unknown"}`)}</small>
          <small>${escapeHtml(`Outline：${(brief.outline || []).length ? (brief.outline || []).length : "未选择"} · FAQ：${(brief.faq || []).length ? (brief.faq || []).length : brief.faqStatus || "needs_data"} · Schema：${(brief.schema || []).length ? (brief.schema || []).join(", ") : brief.schemaStatus || "needs_data_or_not_applicable_review"}`)}</small>
          <small>${escapeHtml((brief.competitorEvidence || []).length ? `竞品证据：${brief.competitorEvidence.map((item) => item.url).join(", ")}` : "竞品证据：未导入竞品 URL")}</small>
          <small>${escapeHtml((brief.serpEvidence || []).length ? `SERP 证据：${brief.serpEvidence.map((item) => `${item.query}: ${(item.serpFeatures || []).join("/") || "standard"}; PAA ${(item.paaQuestions || []).length}; competitors ${(item.competitorUrls || []).length}`).join(" | ")}` : "SERP 证据：未导入")}</small>
        </article>
      `).join("") : '<div class="empty">暂无 Brief。构建关键词矩阵后，页面归属或现有页复核候选会生成空白评审 Brief；不会自动生成新页面、文案、FAQ 或 Schema。</div>'}
    </section>
  `;
}

function normalizeTaskFilter(filter) {
  filter = filter || {};
  const page = Number(filter.page || 1);
  const pageSize = Number(filter.pageSize || 12);
  return {
    status: String(filter.status || "open"),
    priority: String(filter.priority || "all"),
    source: String(filter.source || "all"),
    proof: String(filter.proof || "all"),
    query: String(filter.query || "").trim().toLowerCase(),
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: [12, 25, 50, 100].includes(pageSize) ? pageSize : 12
  };
}

function isTaskOpen(task) {
  return !["done", "verified"].includes(task.status || "todo");
}

function taskProofStatus(task) {
  if (task && task.proof && task.proof.status === "provided") return "provided";
  if (task && task.proof && task.proof.required === false) return "not_required";
  return "missing";
}

function taskProofKind(task) {
  const proof = task && task.proof ? task.proof : {};
  const text = `${proof.kind || ""} ${proof.note || ""} ${proof.evidenceId || ""}`.toLowerCase();
  if (text.includes("external_boundary") || text.includes("external boundary proof") || text.includes("boundary decision")) return "external_boundary";
  if (taskProofStatus(task) === "provided") return "standard";
  if (taskProofStatus(task) === "not_required") return "not_required";
  return "missing";
}

function taskProofSummary(task) {
  const proofStatus = taskProofStatus(task);
  const proofKind = taskProofKind(task);
  const proof = task && task.proof ? task.proof : {};
  if (proofKind === "external_boundary") {
    return "Proof：external_boundary，只记录外部平台/权限/导出边界；不代表依赖已解决，也不能直接 Verified。";
  }
  if (proofStatus === "provided") return `Proof：standard · ${proof.note || proof.url || "已提供"}`;
  if (proofStatus === "not_required") return "Proof：not_required · 该任务不要求 proof。";
  return "Proof：missing · 未提供，完成验收前必须补证据。";
}

function filterWorkbenchTasks(tasks, filter) {
  tasks = Array.isArray(tasks) ? tasks : [];
  const active = normalizeTaskFilter(filter);
  return tasks.filter((task) => {
    const status = task.status || "todo";
    const proofStatus = taskProofStatus(task);
    if (active.status === "open" && !isTaskOpen(task)) return false;
    if (active.status !== "all" && active.status !== "open" && status !== active.status) return false;
    if (active.priority !== "all" && (task.priority || "P2") !== active.priority) return false;
    if (active.source !== "all" && (task.source || "unknown") !== active.source) return false;
    if (active.proof !== "all" && proofStatus !== active.proof) return false;
    if (active.query) {
      const haystack = [
        task.title,
        task.url,
        task.keyword,
        task.source,
        task.owner,
        task.dueDate,
        task.category,
        task.priority,
        task.status,
        task.proof && task.proof.note,
        task.proof && task.proof.url,
        task.evidenceId
      ].map((value) => String(value || "").toLowerCase()).join(" ");
      if (!haystack.includes(active.query)) return false;
    }
    return true;
  });
}

function summarizeWorkbenchTasksForUi(tasks) {
  tasks = Array.isArray(tasks) ? tasks : [];
  return tasks.reduce((acc, task) => {
    const status = task.status || "todo";
    const priority = task.priority || "P2";
    const source = task.source || "unknown";
    const proof = taskProofStatus(task);
    acc.statusCounts[status] = (acc.statusCounts[status] || 0) + 1;
    acc.priorityCounts[priority] = (acc.priorityCounts[priority] || 0) + 1;
    acc.sourceCounts[source] = (acc.sourceCounts[source] || 0) + 1;
    acc.proofCounts[proof] = (acc.proofCounts[proof] || 0) + 1;
    if (isTaskOpen(task)) acc.open += 1;
    return acc;
  }, { open: 0, statusCounts: {}, priorityCounts: {}, sourceCounts: {}, proofCounts: {} });
}

function renderTaskFilterOptions(values, activeValue, labeler) {
  labeler = labeler || ((value) => value);
  return values.map((value) => `
    <option value="${escapeAttr(value)}"${value === activeValue ? " selected" : ""}>${escapeHtml(labeler(value))}</option>
  `).join("");
}

function renderTaskPanel(taskState, filter) {
  const allTasks = taskState && Array.isArray(taskState.tasks) ? taskState.tasks : [];
  const activeFilter = normalizeTaskFilter(filter);
  const filteredTasks = filterWorkbenchTasks(allTasks, activeFilter);
  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / activeFilter.pageSize));
  const currentPage = Math.min(activeFilter.page, totalPages);
  const start = (currentPage - 1) * activeFilter.pageSize;
  const tasks = filteredTasks.slice(start, start + activeFilter.pageSize);
  const summary = summarizeWorkbenchTasksForUi(allTasks);
  const sources = ["all", ...Object.keys(summary.sourceCounts).sort()];
  const openProofTaskId = typeof activeTaskProofFormId === "undefined" ? "" : String(activeTaskProofFormId || "");
  const openAssignTaskId = typeof activeTaskAssignFormId === "undefined" ? "" : String(activeTaskAssignFormId || "");
  const issueProviderLabel = typeof externalIssueProviderLabel === "function" ? externalIssueProviderLabel() : "GitHub";
  return `
    <section class="workbench-section">
      <h2>任务队列</h2>
      ${allTasks.length ? `
        <div class="mini-kpi-grid">
          <div><b>${formatNumber(summary.open)}</b><span>Open</span></div>
          <div><b>${formatNumber(summary.priorityCounts.P0 || 0)}</b><span>P0</span></div>
          <div><b>${formatNumber(summary.proofCounts.missing || 0)}</b><span>Missing Proof</span></div>
          <div><b>${formatNumber(summary.statusCounts.verified || 0)}</b><span>Verified</span></div>
        </div>
        <div class="task-filter-row">
          <label>
            <span>状态</span>
            <select class="toolbar-select" id="taskStatusFilter" aria-label="按任务状态筛选">
              ${renderTaskFilterOptions(["open", "all", "todo", "doing", "done", "verified", "blocked"], activeFilter.status, (value) => value === "open" ? "未关闭" : value)}
            </select>
          </label>
          <label>
            <span>优先级</span>
            <select class="toolbar-select" id="taskPriorityFilter" aria-label="按任务优先级筛选">
              ${renderTaskFilterOptions(["all", "P0", "P1", "P2", "P3"], activeFilter.priority, (value) => value === "all" ? "全部优先级" : value)}
            </select>
          </label>
          <label>
            <span>来源</span>
            <select class="toolbar-select" id="taskSourceFilter" aria-label="按任务来源筛选">
              ${renderTaskFilterOptions(sources, activeFilter.source, (value) => value === "all" ? "全部来源" : value)}
            </select>
          </label>
          <label>
            <span>Proof</span>
            <select class="toolbar-select" id="taskProofFilter" aria-label="按任务证据状态筛选">
              ${renderTaskFilterOptions(["all", "missing", "provided", "not_required"], activeFilter.proof, (value) => value === "all" ? "全部 proof" : value)}
            </select>
          </label>
          <label>
            <span>搜索</span>
            <input class="toolbar-input" id="taskSearchFilter" type="search" value="${escapeAttr(activeFilter.query)}" aria-label="搜索任务标题、URL、关键词、负责人或证据">
          </label>
          <label>
            <span>Rows</span>
            <select class="toolbar-select" id="taskPageSize" aria-label="任务每页行数">
              ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
            </select>
          </label>
        </div>
        <div class="toolbar compact-toolbar">
          <button type="button" data-copy-issue-payloads="true" aria-label="复制当前筛选任务的外部 Issue 包">复制 Issue 包</button>
          <span class="issue-provider-hint">${escapeHtml(`Issue Dry Run 平台：${issueProviderLabel}`)}</span>
          <button type="button" data-task-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
          <button type="button" data-task-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
        </div>
        <div class="audit-result-note">${escapeHtml(`当前筛选命中 ${filteredTasks.length} / ${allTasks.length} 个任务。第 ${currentPage} / ${totalPages} 页。verified 必须有 proof，missing proof 不会被当成完成。`)}</div>
      ` : ""}
      ${tasks.length ? tasks.map((task) => `
        <article class="task-card" data-task-id="${escapeAttr(task.id || "")}">
          <div class="task-meta"><b>${escapeHtml(task.priority || "P2")}</b><span>${escapeHtml(task.status || "todo")}</span></div>
          <strong>${escapeHtml(task.title || task.keyword || "SEO task")}</strong>
          <small>${escapeHtml(`${task.source || "unknown"} · ${task.url || task.keyword || ""}`)}</small>
          <small>${escapeHtml(`Owner：${task.owner || "未分配"} · Due：${task.dueDate || "未设置"}`)}</small>
          <small>${escapeHtml(taskProofSummary(task))}</small>
          <small>${escapeHtml(`Permission：${task.automationPermission || "propose"} · UX Guard：${task.uxGuardRequired ? "required for visible change" : "not declared"} · Apply/Publish：${task.applyApprovalRequired || task.publishApprovalRequired ? "separate approval required" : "not declared"}`)}</small>
          <div class="task-actions" aria-label="任务状态操作">
            <button type="button" data-task-status="doing" data-task-id="${escapeAttr(task.id || "")}" aria-label="标记为进行中">Doing</button>
            <button type="button" data-task-status="done" data-task-id="${escapeAttr(task.id || "")}" aria-label="标记为已完成待验证">Done</button>
            <button type="button" data-task-status="verified" data-task-id="${escapeAttr(task.id || "")}" aria-label="填写证据并标记为已验证">Verified</button>
            <button type="button" data-task-status="blocked" data-task-id="${escapeAttr(task.id || "")}" aria-label="标记为阻塞">Blocked</button>
            <button type="button" data-task-assign="true" data-task-id="${escapeAttr(task.id || "")}" data-task-owner="${escapeAttr(task.owner || "")}" data-task-due="${escapeAttr(task.dueDate || "")}" aria-label="设置负责人和截止日期">Assign</button>
            ${task.implementationTemplateEligible === false || task.outcomeEligible === false ? `<button type="button" data-task-template="true" data-task-id="${escapeAttr(task.id || "")}" aria-label="复制调查计划">Investigation Plan</button>` : `<button type="button" data-task-template="true" data-task-id="${escapeAttr(task.id || "")}" aria-label="复制框架修复模板">Template</button>`}
            <button type="button" data-task-evidence="true" data-task-id="${escapeAttr(task.id || "")}" aria-label="打开任务证据">Evidence</button>
          </div>
          ${openAssignTaskId === String(task.id || "") ? renderTaskAssignForm(task) : ""}
          ${openProofTaskId === String(task.id || "") ? renderTaskProofForm(task) : ""}
        </article>
      `).join("") : (allTasks.length ? '<div class="empty">当前筛选下没有任务。换一个状态、优先级、来源或 proof 条件继续看。</div>' : '<div class="empty">暂无工作台任务。可以从 Issues 创建当前页任务，或构建关键词矩阵生成落地页/改写/排名恢复任务。</div>')}
      ${filteredTasks.length ? '<div class="audit-result-note">需要全量离线处理时，可复制任务 CSV；页面内也可以用分页读完当前筛选的所有任务。</div>' : ""}
    </section>
  `;
}

function getActiveTaskProofFormId() {
  try {
    return typeof activeTaskProofFormId === "undefined" ? "" : String(activeTaskProofFormId || "");
  } catch (_error) {
    return "";
  }
}

function renderTaskAssignForm(task) {
  const taskId = String(task && task.id || "");
  return `
    <form class="task-assign-form" data-task-assign-form="true" data-task-id="${escapeAttr(taskId)}" aria-label="设置任务负责人和截止日期">
      <div>
        <b>设置负责人和截止日期</b>
        <small>用于运营排期，不会改变任务 proof，也不会把任务标记为完成。</small>
      </div>
      <div class="task-assign-grid">
        <label>
          <span>Owner</span>
          <input data-task-owner-input="true" type="text" value="${escapeAttr(task && task.owner || "")}" placeholder="名字、邮箱或团队" />
        </label>
        <label>
          <span>Due date</span>
          <input data-task-due-input="true" type="date" value="${escapeAttr(task && task.dueDate || "")}" />
        </label>
      </div>
      <div class="task-assign-actions">
        <button type="submit">保存排期</button>
        <button type="button" data-task-assign-cancel="true">取消</button>
      </div>
    </form>
  `;
}

function renderTaskProofForm(task) {
  const taskId = String(task && task.id || "");
  const proof = task && task.proof && typeof task.proof === "object" ? task.proof : {};
  return `
    <form class="task-proof-form" data-task-proof-form="true" data-task-id="${escapeAttr(taskId)}" aria-label="填写任务验证证据">
      <div>
        <b>填写 Verified 证据</b>
        <small>必须至少填写可追踪证据：proof URL、evidence ID、screenshot ID，或在 note 中写明 ev/import/job/run/PR/URL 等可复查引用。纯文字“已修复”不能 Verified。</small>
      </div>
      <label>
        <span>Proof note</span>
        <textarea data-task-proof-note="true" rows="3" placeholder="例如：重新审计 ev_123 通过；附上 14 天后同范围 GSC 观察；PR 已上线。">${escapeHtml(proof.note || "")}</textarea>
      </label>
      <label>
        <span>Proof URL</span>
        <input data-task-proof-url="true" type="url" value="${escapeAttr(proof.url || "")}" placeholder="https://..." />
      </label>
      <div class="task-proof-grid">
        <label>
          <span>Evidence ID</span>
          <input data-task-proof-evidence-id="true" type="text" value="${escapeAttr(proof.evidenceId || "")}" placeholder="ev_..." />
        </label>
        <label>
          <span>Screenshot ID</span>
          <input data-task-proof-screenshot-id="true" type="text" value="${escapeAttr(proof.screenshotId || "")}" placeholder="shot_..." />
        </label>
      </div>
      <div class="task-proof-actions">
        <button type="submit">提交 proof 并标记 Verified</button>
        <button type="button" data-task-proof-cancel="true">取消</button>
      </div>
    </form>
  `;
}

function renderExternalIssuePanel(state, filter = externalIssueFilter) {
  const payloads = state && Array.isArray(state.payloads) ? state.payloads : [];
  const errors = state && Array.isArray(state.configErrors) ? state.configErrors : [];
  const provider = state && state.provider || selectedExternalIssueProvider();
  const config = state && state.config ? state.config : {};
  const checks = state && Array.isArray(state.checks) ? state.checks : [];
  const curls = state && Array.isArray(state.curlPreviews) ? state.curlPreviews : [];
  const activeFilter = normalizeSimplePageFilter(filter, 12);
  const pageState = paginateRows(payloads, activeFilter.page, activeFilter.pageSize);
  const visiblePayloads = pageState.rows;
  return `
    <section class="workbench-section">
      <h2>外部 Issue 闭环</h2>
      <div class="audit-result-note">${escapeHtml("默认只做配置检查和 dry-run；Live Create 只有在 env token、配置、payload 和精确确认短语都满足时才会调用 GitHub/Jira/Linear。创建外部 issue 不是 SEO 修复完成。")}</div>
      ${renderExternalIssueConfigForm(provider, config)}
      <div class="workbench-actions">
        <button type="button" data-copy-external-issue-readiness="true">复制 Live Readiness</button>
        <button type="button" data-live-create-external-issues="true">Issue Live Create</button>
        <span>${escapeHtml("Readiness 只检查配置、env token 状态和 payload，不调用外部 API；Live Create 需要上方确认短语 CREATE EXTERNAL ISSUES。")}</span>
      </div>
      <div class="mini-kpi-grid">
        <div><b>${escapeHtml(provider || "—")}</b><span>Provider</span></div>
        <div><b>${formatNumber(state && state.taskCount != null ? state.taskCount : payloads.length)}</b><span>Tasks</span></div>
        <div><b>${state && state.canCreateLive ? "yes" : "no"}</b><span>Live Ready</span></div>
        <div><b>${formatNumber(errors.length)}</b><span>Missing Config</span></div>
      </div>
      ${checks.length ? `<ul class="compact-list">${checks.map((item) => `<li>${item.ok ? "[x]" : "[ ]"} ${escapeHtml(item.label)} · ${escapeHtml(item.evidence || "")}</li>`).join("")}</ul>` : ""}
      ${errors.length ? `<ul class="compact-list">${errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>` : ""}
      ${state && state.nextStep ? `<div class="audit-result-note">${escapeHtml(state.nextStep)}</div>` : ""}
      ${payloads.length ? `
        ${renderPanelPaginationControls("externalIssue", "external-issue", "External Issue payloads", activeFilter, payloads.length, pageState.page, pageState.totalPages, "页面内可用分页读完全部 External Issue dry-run payload；dry-run 不调用外部 API，不创建 issue。")}
        <table class="data-table">
          <thead><tr><th>Task</th><th>Endpoint</th><th>Title</th></tr></thead>
          <tbody>
            ${visiblePayloads.map((item) => `<tr><td>${escapeHtml(item.taskId || "")}</td><td>${escapeHtml(item.endpoint || "")}</td><td>${escapeHtml((item.payload && (item.payload.title || item.payload.fields && item.payload.fields.summary)) || "")}</td></tr>`).join("")}
          </tbody>
        </table>
      ` : '<div class="empty">还没有 dry-run payload。先刷新任务，再点击 Issue Dry Run。</div>'}
      ${curls.length ? `
        <details class="gsc-config-template">
          <summary>curl preview，不含真实 token</summary>
          <pre>${escapeHtml(curls.join("\n\n"))}</pre>
        </details>
      ` : ""}
    </section>
  `;
}

function renderExternalIssueConfigForm(provider, config = {}) {
  const github = config.github || {};
  const jira = config.jira || {};
  const linear = config.linear || {};
  const tokenNote = "Token 仍然只允许通过环境变量配置；这个表单不会保存任何 secret，也不会调用外部 API。";
  if (provider === "jira") {
    return `
      <form class="external-issue-config-form" data-external-issue-config-form="true" aria-label="保存 Jira 非敏感配置">
        <label><span>Jira base URL</span><input name="baseUrl" value="${escapeAttr(jira.baseUrl || "")}" autocomplete="off"></label>
        <label><span>Project key</span><input name="projectKey" value="${escapeAttr(jira.projectKey || "")}" autocomplete="off"></label>
        <label><span>Account email</span><input name="email" value="" placeholder="${escapeAttr(jira.emailConfigured ? "configured outside this form" : "name@example.com")}" autocomplete="off"></label>
        <button type="submit">保存配置并 Dry Run</button>
        <p>${escapeHtml(tokenNote)}</p>
      </form>
    `;
  }
  if (provider === "linear") {
    return `
      <form class="external-issue-config-form" data-external-issue-config-form="true" aria-label="保存 Linear 非敏感配置">
        <label><span>Linear team ID</span><input name="teamId" value="${escapeAttr(linear.teamId || "")}" autocomplete="off"></label>
        <button type="submit">保存配置并 Dry Run</button>
        <p>${escapeHtml(tokenNote)}</p>
      </form>
    `;
  }
  return `
    <form class="external-issue-config-form" data-external-issue-config-form="true" aria-label="保存 GitHub 非敏感配置">
      <label><span>GitHub owner</span><input name="owner" value="${escapeAttr(github.owner || "")}" autocomplete="off"></label>
      <label><span>GitHub repo</span><input name="repo" value="${escapeAttr(github.repo || "")}" autocomplete="off"></label>
      <button type="submit">保存配置并 Dry Run</button>
      <p>${escapeHtml(tokenNote)}</p>
    </form>
  `;
}

function renderDbRestorePanel(state) {
  const plan = state && state.plan ? state.plan : null;
  const counts = plan && plan.counts ? plan.counts : {};
  const rows = Object.keys(counts).filter((key) => {
    const row = counts[key] || {};
    return row.incoming || row.willAdd || row.duplicate || row.after;
  }).sort().slice(0, 10);
  return `
    <section class="workbench-section db-restore-panel">
      <h2>DB Restore Wizard</h2>
      <div class="audit-result-note">${escapeHtml("先选择恢复模式并预检 JSON 备份。确认恢复前必须在上方输入精确确认短语；恢复不会触碰 GSC SQLite、CSV、截图、源码仓库或 secret，也不会自动 verified 任务。")}</div>
      ${plan ? `
        <div class="mini-kpi-grid">
          <div><b>${escapeHtml(plan.restoreMode || "merge")}</b><span>Mode</span></div>
          <div><b>${formatNumber(plan.totalIncoming || 0)}</b><span>Incoming</span></div>
          <div><b>${formatNumber(plan.totalAdded || 0)}</b><span>Will Add</span></div>
          <div><b>${escapeHtml(plan.confirmation || "—")}</b><span>Confirm</span></div>
        </div>
        <div class="db-restore-confirm-line">
          <b>${escapeHtml(plan.destructive ? "Replace 会覆盖当前本地工作台 DB" : "Merge 只追加不重复记录")}</b>
          <span>${escapeHtml(`请在“输入 DB 恢复确认短语”里输入：${plan.confirmation || "RESTORE MERGE"}`)}</span>
        </div>
        ${rows.length ? `
          <table class="data-table compact-table">
            <thead><tr><th>Collection</th><th>Current</th><th>Incoming</th><th>Duplicate</th><th>Will Add</th><th>After</th></tr></thead>
            <tbody>${rows.map((key) => {
              const row = counts[key] || {};
              return `<tr><td>${escapeHtml(key)}</td><td>${formatNumber(row.current || 0)}</td><td>${formatNumber(row.incoming || 0)}</td><td>${formatNumber(row.duplicate || 0)}</td><td>${formatNumber(row.willAdd || 0)}</td><td>${formatNumber(row.after || 0)}</td></tr>`;
            }).join("")}</tbody>
          </table>
        ` : '<div class="empty compact-empty">备份里没有可恢复记录。</div>'}
      ` : '<div class="empty">还没有恢复预检。先选择 merge 或 replace，再点击“预检恢复备份”选择 JSON 文件。</div>'}
    </section>
  `;
}

function renderExportConfirmPanel(state) {
  const notice = state && state.notice ? state.notice : null;
  if (!notice) return "";
  const contains = Array.isArray(notice.contains) ? notice.contains.slice(0, 6) : [];
  const excluded = Array.isArray(notice.intentionallyExcluded) ? notice.intentionallyExcluded : [];
  const integrity = Array.isArray(notice.integrity) ? notice.integrity : [];
  return `
    <section class="workbench-section export-confirm-panel" aria-label="导出敏感数据确认">
      <h2>导出前确认</h2>
      <div class="audit-result-note">${escapeHtml("这一步只确认复制到剪贴板，不会发送给第三方，也不会把任何任务标记为 verified。")}</div>
      <div class="mini-kpi-grid">
        <div><b>${escapeHtml(notice.kind || "导出")}</b><span>Export</span></div>
        <div><b>${escapeHtml(notice.host || "—")}</b><span>Host</span></div>
        <div><b>${formatNumber(state.contentLength || 0)}</b><span>Chars</span></div>
        <div><b>${escapeHtml(state.format || "text")}</b><span>Format</span></div>
      </div>
      <div class="export-confirm-grid">
        <div>
          <b>可能包含</b>
          <ul class="compact-list">${contains.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </div>
        <div>
          <b>明确不会主动包含</b>
          <ul class="compact-list">${excluded.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </div>
      </div>
      <div class="db-restore-confirm-line">
        <b>真实性规则</b>
        <span>${escapeHtml(integrity.join(" "))}</span>
      </div>
      <div class="inline-form-actions">
        <button type="button" data-export-confirm="true">确认复制到剪贴板</button>
        <button type="button" data-export-cancel="true">取消导出</button>
      </div>
    </section>
  `;
}

function focusExportConfirmation(panel) {
  const confirmButton = panel && panel.querySelector ? panel.querySelector("[data-export-confirm]") : null;
  if (confirmButton && confirmButton.focus) confirmButton.focus();
}

function buildAudit(raw) {
  raw.geo = buildGeoAudit(raw);
  const cards = [];
  const fixes = [];
  const evidence = buildEvidence(raw);
  const evidenceId = makeEvidenceId(raw.url);
  const addCard = (status, title, text, plain, extra = {}) => cards.push({ status, title, text, plain, category: extra.category || "enhancement", ...extra });
  const addFix = (priority, title, why, how) => fixes.push({ priority, title, why, how });

  const addPolicyReview = (title, why, how) => fixes.push({
    priority: "P2", title, why, how,
    automationPermission: "propose",
    implementationTemplateEligible: false,
    outcomeEligible: false,
    verificationSteps: [how]
  });

  // Single-page observations do not establish the intended index policy or scope.
  const policyReview = "核对页面用途、访问权限和预期排除策略。私有、登录、预览及计划排除的页面应保留限制。仅在应公开的页面复测并确认影响范围后提出变更。";
  if (raw.hasNoindex) {
    addCard("observed", "页面声明 noindex", "搜索引擎抓取并处理该指令后会排除此页。", policyReview, { category: "indexability", evidence: "DOM meta robots/googlebot" });
    addPolicyReview("复核页面 noindex 的用途", "当前 DOM 中观察到排除指令。", policyReview);
  } else {
    addCard("observed", "页面未发现 noindex", "本次 DOM 检查未发现该指令。", "还需检查响应头和抓取状态。", { category: "indexability", evidence: "DOM meta robots/googlebot" });
  }

  if (raw.external.rawHtml.ok && raw.external.rawHtml.xRobotsNoindex) {
    addCard("observed", "响应头包含 X-Robots-Tag noindex", "核对指令适用的爬虫，以及服务端和 CDN 的配置。", policyReview, { category: "indexability", evidence: "extension fetch response headers" });
    addPolicyReview("复核响应头 noindex 的用途", "响应头可能专门控制某类 URL 的收录。", policyReview);
  } else if (raw.external.rawHtml.ok && raw.external.rawHtml.xRobotsTag) {
    addCard("observed", "响应头未发现 noindex", `X-Robots-Tag 为 ${raw.external.rawHtml.xRobotsTag}。`, "单次响应无法确认实际收录。", { category: "indexability", evidence: "extension fetch response headers" });
  }

  if (!raw.title) {
    addCard("warn", "页面没有标题", "标题缺失会降低搜索结果和浏览器标签页的清晰度，但它不是抓取或收录阻断。", "人话：先确认这页的用途，再拟一个不改页面布局的标题。", { category: "snippet" });
    addFix("P2", "评审并补 title", "先确认页面类型、主题和业务价值；title 属于 metadata-only 改动，不能承诺排名或点击提升。", "<title>页面主题 | 品牌名</title>");
  } else {
    addCard("observed", "标题已观察", `当前标题 ${raw.title.length} 个字符；长度仅供预览，不是搜索引擎规则。`, "人话：先看是否准确、可区分且符合页面用途。", { category: "snippet" });
  }

  if (!raw.description) {
    addCard("warn", "页面没有描述", "搜索引擎可以从正文生成摘要；缺失本身不是紧急事故。", "人话：可以补一句页面承诺，但不能保证点击率会上升。", { category: "snippet" });
    addFix("P2", "评审 meta description", "根据真实查询意图和页面承诺拟写；这是 metadata-only 建议，不改可见 UI。", '<meta name="description" content="用 1-2 句话准确说明页面能帮助谁解决什么问题。">');
  } else {
    addCard("observed", "描述已观察", `当前描述 ${raw.description.length} 个字符；长度仅供预览，不是搜索引擎规则。`, "人话：先看是否准确、可区分且符合页面承诺。", { category: "snippet" });
  }

  const canonicalReview = "核对页面归属、重复内容、索引意图、重定向和 Google 选定的主版本。跨域转载、参数页和重复页可能有意指向其他 URL。";
  if (!raw.canonical) {
    addCard("observed", "未发现 canonical", "页面存在多个重复版本时才需要进一步核对。", canonicalReview, { category: "canonical" });
    addPolicyReview("复核 canonical 适用性", "仅凭缺失无法确认主版本冲突。", canonicalReview);
  } else if (raw.canonicalHostMismatch || raw.canonical !== raw.url) {
    addCard("observed", "canonical 指向其他 URL", raw.canonical, canonicalReview, { category: "canonical" });
    addPolicyReview("复核 canonical 指向", "需核对声明的主版本是否符合预期。", canonicalReview);
  } else {
    addCard("observed", "canonical 指向当前 URL", "已观察到页面的主版本声明。", "Google 可能选择不同的规范网址。", { category: "canonical" });
  }

  if (raw.h1Count === 0) {
    addCard("observed", "主标题结构需要评审", "没有观察到 H1，但标签数量本身不是排名规则。", "人话：先看页面是否已有清楚的可见标题和读屏结构。", { category: "structure" });
    addFix("P2", "评审可见标题层级", "H1 属于 visible change；只有用户理解或无障碍确实受损时，才经桌面/移动 UX Guard 和人工批准修改。", "保持一个清楚的可见主标题和合理 heading 层级。");
  } else if (raw.h1Count > 1) {
    addCard("observed", "H1 层级需要评审", `当前有 ${raw.h1Count} 个 H1；多个 H1 不是通用 Google 错误。`, "人话：只看用户和读屏顺序是否真的混乱。", { category: "structure" });
    addFix("P2", "评审 heading 层级", "可见标题改动需证明改善用户理解或无障碍，并通过 UX Guard；不能为统一数量机械改 UI。", "按页面语义和组件结构选择 H1/H2/H3。");
  } else {
    addCard("observed", "H1 已观察", "页面有一个 H1；数量本身不能证明搜索表现或无障碍质量。", "人话：仍要结合可见层级和读屏路径评审。", { category: "structure" });
  }

  if (!raw.lang) {
    addCard("warn", "没有语言标记", "HTML lang 能告诉搜索引擎和浏览器页面语言。", "人话：中文页最好写 zh-CN，英文页写 en。", { category: "structure" });
    addFix("P1", "补 html lang", "语言标记有助于多语言 SEO 和可访问性。", '<html lang="zh-CN">');
  } else {
    addCard("good", "语言标记存在", `当前 lang="${raw.lang}"。`, "人话：浏览器和搜索引擎知道这页是什么语言。", { category: "structure" });
  }

  if (raw.images.total > 0 && raw.images.missingAlt > 0) {
    addCard("warn", "有图片没有说明文字", `${raw.images.missingAlt}/${raw.images.total} 张图片缺 alt。`, "人话：Google 和读屏用户不知道这些图是什么。", { category: "enhancement" });
    addFix("P2", "给重要图片补 alt", "产品图、截图、内容图应该有说明；纯装饰图可以 alt 为空。", '<img src="..." alt="清楚描述这张图的内容">');
  } else if (raw.images.total > 0) {
    addCard("good", "图片 alt 基本 OK", "没有发现缺 alt 的图片。", "人话：图片说明比较完整。", { category: "enhancement" });
  } else {
    addCard("warn", "当前浏览器 DOM 未观察到图片", "当前页面会话中没有找到 img 元素；这可能符合页面角色，也可能使用 CSS 背景、视频、canvas 或受会话状态影响。", "人话：这条观察不能证明图片依赖 JavaScript，也不能说明搜索引擎看不到媒体内容。", { category: "enhancement", evidence: "active-tab DOM observation", dev: "先确认页面角色和媒体实现；需要 raw/rendered 对照时使用 Workbench 同 URL 浏览器采集。", impact: "影响：manual review；不自动生成 JavaScript 修复任务。" });
  }

  if (raw.images.total > 0 && raw.images.missingSize > 0) {
    addCard("warn", "部分图片没有宽高尺寸", `${raw.images.missingSize}/${raw.images.total} 张图片缺 width/height 或可识别尺寸。`, "人话：图片没预留空间，页面加载时容易跳动。", { category: "enhancement", evidence: "DOM images", dev: "给内容图设置 width/height 或 CSS aspect-ratio。", impact: "影响：可能影响 CLS 和页面体验。" });
    addFix("P2", "给重要图片补尺寸", "图片尺寸能减少布局偏移，改善体验和 Core Web Vitals。", '<img src="..." width="1200" height="630" alt="...">');
  }

  if (raw.schema.total === 0) {
    addCard("observed", "未观察到结构化数据", "Schema 只在页面类型适用、字段真实且与可见内容一致时有意义；缺失可以是 not applicable。", "人话：不是每页都要加，先确认资格和真实字段。", { category: "enhancement" });
    addFix("P2", "评审 Schema 适用性", "先按页面类型核对官方支持、必需字段和可见内容一致性；不得为评分统一添加 FAQ 或 Schema。", "只有适用且可验证时才生成 JSON-LD 预览。");
  } else if (raw.schema.invalid > 0) {
    addCard("bad", "结构化数据有错误", `${raw.schema.invalid} 段 JSON-LD 无法解析。`, "人话：说明书写坏了，Google 可能读不了。", { category: "enhancement" });
    addFix("P1", "修复 JSON-LD 格式", "结构化数据必须是合法 JSON。", "用 Google Rich Results Test 或 Schema Validator 检查。");
  } else {
    addCard("observed", "结构化数据存在", `发现 ${raw.schema.total} 段 JSON-LD。`, "人话：页面有给 Google 的结构化说明。", { category: "enhancement" });
  }

  if (raw.hreflang.total > 0) {
    if (raw.hreflang.missingHref > 0 || raw.hreflang.missingLang > 0) {
      addCard("warn", "hreflang 不完整", `发现 ${raw.hreflang.total} 条 hreflang，其中 ${raw.hreflang.missingLang} 条缺语言，${raw.hreflang.missingHref} 条缺 URL。`, "人话：多语言页面之间的对应关系可能没说清。", { category: "structure", evidence: "DOM alternate hreflang", dev: "确保每条 alternate hreflang 都有 hreflang 和 href。", impact: "影响：多语言 SEO 匹配可能不稳定。" });
      addFix("P1", "修复 hreflang 标记", "多语言站需要清楚声明各语言版本 URL。", '<link rel="alternate" hreflang="en" href="https://example.com/en/page">');
    } else {
      addCard("good", "hreflang 存在", `发现 ${raw.hreflang.total} 条 alternate hreflang。`, "人话：多语言版本关系有基础声明。", { category: "structure", evidence: "DOM alternate hreflang" });
    }
  }

  if (!raw.social.ogTitle || !raw.social.ogDescription || !raw.social.ogImage || !raw.social.twitterCard) {
    const missing = [
      !raw.social.ogTitle && "og:title",
      !raw.social.ogDescription && "og:description",
      !raw.social.ogImage && "og:image",
      !raw.social.twitterCard && "twitter:card"
    ].filter(Boolean).join(", ");
    addCard("warn", "社交分享信息不完整", `缺少：${missing}。`, "人话：别人分享这页时，标题、描述或图片可能不好看。", { category: "enhancement", evidence: "DOM social meta", dev: "补齐 Open Graph 和 Twitter Card meta。", impact: "影响：主要影响分享点击率和品牌展示。" });
    addFix("P2", "补齐 OG/Twitter Card", "社交卡片不直接决定排名，但会影响分享转化和品牌一致性。", '<meta property="og:title" content="...">\\n<meta property="og:description" content="...">\\n<meta property="og:image" content="...">\\n<meta name="twitter:card" content="summary_large_image">');
  } else {
    addCard("good", "社交分享信息完整", "OG title/description/image 和 Twitter Card 都存在。", "人话：分享到社交平台时基础展示比较完整。", { category: "enhancement", evidence: "DOM social meta" });
  }

  if (raw.links.total === 0) {
    addCard("warn", "当前浏览器 DOM 未观察到链接", "当前页面会话中没有找到链接；这可能符合页面角色，也可能受登录、个性化、同意状态或采集时机影响。", "人话：这里只有一次当前标签页 DOM 观察，不能据此断定页面依赖 JavaScript、Google 看不到链接或需要改导航。", { category: "structure", evidence: "active-tab DOM observation", dev: "先确认页面角色；如需判断渲染差异，使用 Workbench 对同一 URL 采集 raw HTML 与本机浏览器 DOM，再人工复核重要链接。", impact: "影响：needs_data / manual review；不自动生成 JavaScript 修复任务。" });
  } else if (raw.links.blankNoNoopener > 0) {
    addCard("warn", "新窗口外链缺安全属性", `${raw.links.blankNoNoopener} 个 target=_blank 链接缺 noopener。`, "人话：这偏安全和质量，不是排名大坑，但该修。", { category: "enhancement" });
    addFix("P3", "给新窗口链接加 noopener", "外链开新窗口时建议加 rel。", '<a target="_blank" rel="noopener noreferrer" href="...">');
  } else {
    addCard("good", "链接基础正常", `发现 ${raw.links.total} 个链接。`, "人话：Google 可以顺着链接理解页面关系。", { category: "structure" });
  }

  if (raw.external.rawHtml.ok) {
    const domTextRich = raw.wordCount > 80;
    const rawTextThin = raw.external.rawHtml.bodyTextLength < 120;
    const rawStructuralThin = raw.external.rawHtml.headingCount === 0 || raw.external.rawHtml.linkCount === 0;
    if (domTextRich && (rawTextThin || rawStructuralThin)) {
      addCard("observed", "观察到原始 HTML 与当前 DOM 差异", "浏览器当前 DOM 的正文或结构多于另一次匿名 raw HTML 请求。两次采集的时间、会话、个性化、地区、同意状态和最终 URL 可能不同。", "人话：这里只能确认两份证据不一样，不能据此断定 Google 看不到内容、页面一定依赖 JS，或排名受到影响。", { category: "visibility", evidence: "separate active-tab DOM and credentials-omitted raw HTML observations", dev: "用 Workbench 的同 URL 本机 Chrome 渲染抓取复现，并核对 browser/version、final URL、raw/rendered hash 和时间。", impact: "影响：当前仅为 manual review 候选；没有直接搜索结果结论。" });
    } else {
      addCard("observed", "原始 HTML 可读取", `原始 HTML 约 ${Math.round(raw.external.rawHtml.bytes / 1024)} KB，发现 ${raw.external.rawHtml.headingCount} 个标题、${raw.external.rawHtml.linkCount} 个链接。`, "人话：插件实际抓到了服务器返回的 HTML，这条证据不是猜的。", { category: "visibility", evidence: "extension fetch current URL" });
    }
    if (raw.external.rawHtml.bytes > 2 * 1024 * 1024) {
      addCard("warn", "原始 HTML 超过 2MB", `原始 HTML 约 ${Math.round(raw.external.rawHtml.bytes / 1024)} KB。`, "人话：HTML 太大，重要 SEO 内容最好出现在前面。", { category: "visibility", evidence: "extension fetch current URL", dev: "压缩 HTML，减少内联数据，把重要 head/meta/正文前置。", impact: "影响：Google 抓取和解析效率可能下降。" });
      addFix("P1", "降低 HTML 体积并前置重要内容", "过大的 HTML 会增加抓取和解析成本。", "减少内联 JSON、无用脚本和重复内容，确保 title/meta/H1/首屏正文靠前。");
    }
  } else {
    addCard("warn", "原始 HTML 暂时无法读取", raw.external.rawHtml.error || "可能被登录、CORS、网络或站点策略限制。", "人话：这项不是失败结论，只是插件拿不到服务器原始 HTML。", { category: "unknown", evidence: "extension fetch current URL failed" });
  }

  if (raw.performance.lcp) {
    const lcpStatus = raw.performance.lcp <= 2500 ? "good" : raw.performance.lcp <= 4000 ? "warn" : "bad";
    addCard("observed", "页面 LCP 初步信号", `当前页面观测到 LCP 约 ${Math.round(raw.performance.lcp)} ms。`, "人话：这是浏览器当前会话里的首屏最大内容加载速度，不等于 CrUX 真实用户数据。", { category: "visibility", evidence: "PerformanceObserver / performance entries", dev: "用 PageSpeed/CrUX 复核真实 Core Web Vitals。", impact: "影响：速度和体验可能影响转化，也可能影响搜索体验信号。" });
    if (lcpStatus !== "good") {
      addFix("P2", "复核 LCP 样本", "单次会话不能证明真实用户普遍遇到慢加载。", "分别查看移动与桌面端的 CrUX 第 75 百分位、日期范围和 URL 级覆盖，再定位耗时。");
    }
  }

  if (raw.external.canonical.checked) {
    if (raw.external.canonical.ok && !raw.external.canonical.redirected) {
      addCard("observed", "canonical URL 可访问", `canonical 返回 HTTP ${raw.external.canonical.statusCode}。`, "仍需核对主版本选择。", { category: "canonical", evidence: "extension fetch canonical URL" });
    } else {
      const evidence = raw.external.canonical.ok ? `发生跳转，最终 URL 为 ${raw.external.canonical.finalUrl}` : `检查未成功，状态为 ${raw.external.canonical.status}`;
      addCard("observed", "需要复测 canonical 目标", evidence, canonicalReview, { category: "canonical", evidence: "extension fetch canonical URL" });
      addPolicyReview("复测 canonical 目标", evidence, canonicalReview);
    }
  }

  if (raw.external.sitemap.ok) {
    if (raw.external.sitemap.containsCurrent) {
      addCard("observed", "站点地图中找到相关 URL", "所查站点地图包含当前 URL 或其声明的规范网址。", "这不能证明搜索引擎已收录。", { category: "canonical", evidence: "extension fetch sitemap.xml" });
    } else {
      addCard("observed", "所查站点地图未见相关 URL", "可能只读取了部分地图，也可能是有意排除。", policyReview, { category: "canonical", evidence: "extension fetch sitemap.xml / robots sitemap" });
      addPolicyReview("核对站点地图的收录范围", "仅考虑希望公开收录的主版本 URL。", policyReview);
    }
  }

  if (raw.external.robots.checked && raw.external.robots.ok) {
    if (raw.external.robots.blocksCurrent) {
      const rule = raw.external.robots.matchedRule || "未知 Disallow 规则";
      addCard("observed", "robots.txt 限制当前页面抓取", `命中 ${rule}。仅凭抓取限制不能确认网址已从索引移除。`, "抓取受限时 Google 可能无法读取页面上的 noindex。私有内容应使用访问控制。", { category: "indexability", evidence: `extension fetch robots.txt / ${rule}`, dev: policyReview });
      addPolicyReview("复核 robots.txt 抓取策略", `命中 ${rule}。`, policyReview);
    } else if (raw.external.robots.blocksNext) {
      addCard("observed", "robots.txt 声明阻止 /_next/ 路径", "直接观察到 robots.txt 对 /_next/ 的规则，但尚未证明当前页面请求、依赖或因该规则无法取得任何用户关键资源。", "人话：这是一条资源可达性复核线索，不是已经证实的 JavaScript 索引故障。", { category: "indexability", evidence: "extension fetch robots.txt", dev: "列出当前页面实际请求的关键 JS/CSS URL，逐个复核命中规则、HTTP 状态和同 URL rendered DOM；确认生产影响范围后再提案。", impact: "影响：manual review；没有资源清单和目标页渲染失败证据时不生成 P0 或自动修复。" });
    } else if (raw.external.robots.ok) {
      addCard("observed", "robots.txt 可读取", "已读取 robots.txt，且当前检查未观察到页面路径或 /_next/ 规则命中。", "人话：这里只报告已检查的规则，不证明所有渲染资源都可抓取。", { category: "indexability", evidence: "extension fetch robots.txt" });
    }
  }

  addCard("observed", "页面可提取性需要人工复核", raw.geo.summary, "人话：这里显示的是页面上观察到的结构线索，不是 AI 可引用分数，也不能说明排名、提及或引用会提高。", { category: "enhancement", evidence: "DOM/metadata local_heuristic observations", dev: "结合页面类型、真实搜索意图和导入的重复 prompt observation 决定是否提出实验；可见改动必须先过 UX Guard。", impact: "边界：不会自动生成加 FAQ、Schema、比较表、内链或扩字数的修复任务。" });

  const score = calculateScore(cards);
  const summary = summarize(score, fixes);
  const impact = buildImpact(cards, fixes, evidence);
  return { url: raw.url, origin: raw.origin, score, summary, cards, fixes, raw, evidence, evidenceId, impact };
}

function calculateScore(cards) {
  const weights = {
    indexability: 30,
    canonical: 20,
    snippet: 15,
    structure: 15,
    visibility: 10,
    enhancement: 10,
    unknown: 0
  };
  const grouped = {};
  cards.forEach((card) => {
    if (!["good", "warn", "bad"].includes(card.status)) return;
    const category = card.category || "enhancement";
    if (!grouped[category]) grouped[category] = [];
    grouped[category].push(card);
  });
  let weighted = 0;
  let totalWeight = 0;
  Object.entries(weights).forEach(([category, weight]) => {
    if (!weight || !grouped[category] || !grouped[category].length) return;
    const categoryScore = grouped[category].reduce((sum, card) => {
      if (card.status === "good") return sum + 100;
      if (card.status === "warn") return sum + 55;
      return sum;
    }, 0) / grouped[category].length;
    weighted += categoryScore * weight;
    totalWeight += weight;
  });
  const rawScore = totalWeight ? Math.round(weighted / totalWeight) : 0;
  const hasP0Blocker = cards.some((card) => card.status === "bad" && ["indexability", "canonical"].includes(card.category));
  const hasAnyBad = cards.some((card) => card.status === "bad");
  if (hasP0Blocker) return Math.min(rawScore, 45);
  if (hasAnyBad) return Math.min(rawScore, 70);
  return rawScore;
}

function buildImpact(cards, fixes, evidence) {
  const p0 = fixes.filter((fix) => fix.priority === "P0").length;
  const quickWins = fixes.filter((fix) => ["P0", "P1"].includes(fix.priority)).length;
  const strongEvidence = evidence.filter((item) => item.source !== "inference" && item.level !== "bad").length;
  const confidence = strongEvidence >= 8 ? "高" : strongEvidence >= 5 ? "中" : "低";
  return { p0, quickWins, confidence, bad: cards.filter((c) => c.status === "bad").length, warn: cards.filter((c) => c.status === "warn").length };
}

function buildEvidence(raw) {
  const e = [];
  e.push({ title: "当前 URL", value: raw.url, source: "DOM location" });
  e.push({ title: "Title", value: raw.title || "缺失", source: "DOM document.title", level: raw.title ? "" : "bad" });
  e.push({ title: "Description", value: raw.description || "缺失", source: "DOM meta description", level: raw.description ? "" : "bad" });
  e.push({ title: "Canonical", value: raw.canonical || "缺失", source: "DOM link canonical", level: raw.canonical ? "" : "observed" });
  e.push({ title: "Robots meta", value: raw.robots || "未设置", source: "DOM meta robots", level: raw.hasNoindex ? "observed" : "" });
  e.push({ title: "X-Robots-Tag", value: raw.external.rawHtml.xRobotsTag || "未设置/不可读", source: "extension fetch headers", level: raw.external.rawHtml.xRobotsNoindex ? "observed" : "" });
  e.push({ title: "H1 数量", value: String(raw.h1Count), source: "DOM headings", level: "observed", note: "数量是上下文观察，不是通用规则。" });
  e.push({ title: "图片 alt", value: `${raw.images.missingAlt}/${raw.images.total} 缺失`, source: "DOM images", level: raw.images.missingAlt ? "warn" : "" });
  e.push({ title: "图片尺寸", value: `${raw.images.missingSize}/${raw.images.total} 缺失`, source: "DOM images", level: raw.images.missingSize ? "warn" : "" });
  e.push({ title: "链接数量", value: `${raw.links.total} total / ${raw.links.internal} internal`, source: "DOM links", level: raw.links.total ? "" : "bad" });
  e.push({ title: "Schema", value: `${raw.schema.total} JSON-LD / ${raw.schema.invalid} invalid`, source: "DOM structured data", level: raw.schema.invalid ? "bad" : raw.schema.total ? "" : "warn" });
  e.push({ title: "Hreflang", value: `${raw.hreflang.total} alternate / ${raw.hreflang.missingLang} missing lang / ${raw.hreflang.missingHref} missing href`, source: "DOM alternate hreflang", level: raw.hreflang.missingLang || raw.hreflang.missingHref ? "warn" : "" });
  e.push({ title: "Social meta", value: `${raw.social.ogTitle ? "OG title" : "no OG title"} / ${raw.social.ogImage ? "OG image" : "no OG image"} / ${raw.social.twitterCard || "no twitter card"}`, source: "DOM social meta", level: raw.social.ogTitle && raw.social.ogDescription && raw.social.ogImage && raw.social.twitterCard ? "" : "warn" });
  e.push({ title: "Performance", value: raw.performance.lcp ? `LCP ${Math.round(raw.performance.lcp)} ms` : "LCP 未采集", source: "browser performance", level: raw.performance.lcp > 4000 ? "bad" : raw.performance.lcp > 2500 ? "warn" : "" });
  e.push({ title: "Raw HTML", value: raw.external.rawHtml.ok ? `${Math.round(raw.external.rawHtml.bytes / 1024)} KB` : raw.external.rawHtml.status, source: "extension fetch", level: raw.external.rawHtml.ok ? "" : "warn", note: raw.external.rawHtml.error || "" });
  e.push({ title: "robots.txt", value: raw.external.robots.status, source: "extension fetch", level: !raw.external.robots.ok ? "warn" : raw.external.robots.blocksCurrent || raw.external.robots.blocksNext ? "observed" : "", note: !raw.external.robots.ok ? "抓取规则未知" : raw.external.robots.blocksCurrent && raw.external.robots.matchedRule ? `Matched blocking rule ${raw.external.robots.matchedRule} for ${raw.external.robots.checkedPath}` : `No blocking rule matched for ${raw.external.robots.checkedPath || raw.pathWithSearch || raw.path}` });
  e.push({ title: "sitemap.xml", value: raw.external.sitemap.status, source: "extension fetch", level: raw.external.sitemap.ok && raw.external.sitemap.containsCurrent ? "" : "warn" });
  e.push({ title: "Canonical HTTP", value: raw.external.canonical.status, source: "extension fetch", level: raw.external.canonical.ok || !raw.external.canonical.checked ? "" : "warn" });
  e.push({ title: "Workbench API", value: raw.external.workbench.status, source: "localhost health", level: raw.external.workbench.ok ? "" : "warn" });
  return e;
}

function makeEvidenceId(url) {
  let hash = 0;
  for (let i = 0; i < url.length; i += 1) hash = ((hash << 5) - hash + url.charCodeAt(i)) | 0;
  return `ev_${Math.abs(hash)}_${Date.now()}`;
}

function summarize(_score, fixes) {
  const p0 = fixes.filter((fix) => fix.priority === "P0").length;
  if (p0) return { title: "已观察到需复核的 P0 风险", text: `先验证并处理 ${fixes.filter((fix) => fix.priority === "P0").slice(0, 2).map((fix) => fix.title).join("、")}。这不证明整站收录或排名状态。` };
  if (fixes.length) return { title: "当前范围有待评审事项", text: `下一步优先评审 ${fixes.slice(0, 2).map((fix) => fix.title).join("、")}；完成建议不等于搜索效果改善。` };
  return { title: "当前范围没有已验证 P0", text: "这只描述已观察范围；仍需补充渲染、索引、查询和用户体验证据。" };
}

function formatFixes(audit) {
  if (!audit.fixes.length) return "暂无必须修复项。";
  return audit.fixes.map((fix, i) => `${i + 1}. [${fix.priority}] ${fix.title}\n原因：${fix.why}\n做法：${fix.how}`).join("\n\n");
}

function formatReport(audit) {
  return [
    "# SEO Copilot 页面闭环审计报告",
    "",
    `URL: ${audit.url}`,
    "Decision summary: no universal SEO score is shown; conclusions are bounded by collected evidence.",
    `结论: ${audit.summary.title}`,
    audit.summary.text,
    "",
    "## 基础数据",
    `Title: ${audit.raw.title || "缺失"}`,
    `Description: ${audit.raw.description || "缺失"}`,
    `Canonical: ${audit.raw.canonical || "缺失"}`,
    `Robots: ${audit.raw.robots || "未设置"}`,
    `X-Robots-Tag: ${audit.raw.external.rawHtml.xRobotsTag || "未设置/不可读"}`,
    `H1 数量: ${audit.raw.h1Count}`,
    `Hreflang: ${audit.raw.hreflang.total}`,
    `图片缺 alt: ${audit.raw.images.missingAlt}/${audit.raw.images.total}`,
    `图片缺尺寸: ${audit.raw.images.missingSize}/${audit.raw.images.total}`,
    `链接数量: ${audit.raw.links.total}`,
    `Schema: ${audit.raw.schema.types.join(", ") || "无"}`,
    `Social: OG title=${audit.raw.social.ogTitle ? "yes" : "no"}, OG image=${audit.raw.social.ogImage ? "yes" : "no"}, Twitter=${audit.raw.social.twitterCard || "no"}`,
    `Performance: LCP=${audit.raw.performance.lcp ? Math.round(audit.raw.performance.lcp) + "ms" : "not collected"}`,
    `Raw HTML: ${audit.raw.external.rawHtml.status}`,
    `robots.txt: ${audit.raw.external.robots.status}`,
    `sitemap.xml: ${audit.raw.external.sitemap.status}`,
    `Canonical HTTP: ${audit.raw.external.canonical.status}`,
    `Workbench API: ${audit.raw.external.workbench.status}`,
    `Evidence ID: ${audit.evidenceId}`,
    "",
    "## 影响评估",
    `P0 问题: ${audit.impact.p0}`,
    `Quick wins: ${audit.impact.quickWins}`,
    `证据强度: ${audit.impact.confidence}`,
    "",
    "## 修复清单",
    formatFixes(audit),
    "",
    "## 证据",
    audit.evidence.map((item) => `- ${item.title}: ${item.value} (${item.source})`).join("\n"),
    "",
    "## 闭环校验",
    buildClosureChecklist(audit).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.item}: ${item.evidence}`).join("\n")
  ].join("\n");
}

function formatVerificationReport(report) {
  const summary = report.summary || {};
  const rows = Array.isArray(report.taskRows) ? report.taskRows : [];
  const actions = Array.isArray(report.actionItems) ? report.actionItems : [];
  const evidence = Array.isArray(report.evidenceLedger) ? report.evidenceLedger : [];
  return [
    "# SEO Copilot 闭环验证报告",
    "",
    `Host: ${report.host || "all"}`,
    `Generated: ${report.generatedAt || new Date().toISOString()}`,
    "",
    "## Summary",
    `- Tasks: ${summary.tasks || 0}`,
    `- Verified: ${summary.verified || 0}`,
    `- Ready to verify: ${summary.readyToVerify || 0}`,
    `- Done missing proof: ${summary.doneMissingProof || 0}`,
    `- Invalid verified: ${summary.invalidVerified || 0}`,
    `- Needs recheck: ${summary.needsRecheck || 0}`,
    `- Missing proof: ${summary.proofMissing || 0}`,
    `- Evidence rows: ${summary.evidenceRows || 0}`,
    "",
    "## Closure Rows",
    rows.length ? rows.map((row) => `- [${row.priority || "P2"}][${row.closureState || "unknown"}] ${row.title || "SEO task"}\n  Source: ${row.source || "manual"}\n  URL: ${row.url || "—"}\n  Proof: ${row.proofStatus || "missing"}\n  Proof kind: ${row.proofKind || "missing"}\n  Evidence counts: ${formatVerificationEvidenceCountsText(row.evidenceCounts)}\n  Verdict: ${row.verdict || "—"}\n  Next: ${row.nextStep || "—"}\n  Evidence: ${(row.evidence || []).join("; ") || "—"}`).join("\n") : "No task verification rows.",
    "",
    "## Action Items",
    actions.length ? actions.map((item) => `- [${item.priority || "P2"}][${item.category || "verification"}] ${item.title || "Action"}\n  Target: ${item.url || item.sourceId || "—"}\n  Next: ${item.nextStep || "—"}`).join("\n") : "No open verification action items.",
    "",
    "## Evidence Ledger",
    evidence.length ? evidence.map((item) => `- ${item.type || "evidence"} ${item.id || ""} ${item.capturedAt || ""}: ${item.summary || ""} ${item.url || ""}`).join("\n") : "No evidence rows.",
    "",
    "## Integrity",
    (report.integrity || []).map((item) => `- ${item}`).join("\n")
  ].join("\n");
}

function formatVerificationEvidenceCountsText(counts = {}) {
  return [
    `pageAudit=${counts.pageAudit || 0}`,
    `siteIssues=${counts.siteIssues || 0}`,
    `urlInspection=${counts.urlInspection || 0}`,
    `trafficRows=${counts.trafficRows || 0}`,
    `rankingRows=${counts.rankingRows || 0}`,
    `gscReadiness=${counts.gscReadiness || 0}`
  ].join(", ");
}

function formatFrameworkTemplate(template) {
  return [
    "# SEO Copilot 框架修复模板",
    "",
    `Task: ${template.title || template.taskId || "SEO task"}`,
    `Framework: ${template.frameworkLabel || template.framework || "Generic"}`,
    `Category: ${template.category || "seo_task"}`,
    `URL: ${template.url || "—"}`,
    "",
    "## Files",
    (template.files || []).map((file) => `- ${file}`).join("\n") || "- Check the relevant route/template files.",
    "",
    "## Steps",
    (template.steps || []).map((step) => `- ${step}`).join("\n") || "- Apply the SEO fix in the server-rendered template.",
    "",
    "## Code / Config",
    "```txt",
    template.code || "No code snippet available.",
    "```",
    "",
    "## Verification",
    (template.verification || []).map((step) => `- ${step}`).join("\n") || "- Rerun SEO Copilot page audit and attach proof.",
    "",
    "## Integrity",
    (template.integrity || []).map((line) => `- ${line}`).join("\n")
  ].join("\n");
}

async function copyText(text) {
  await navigator.clipboard.writeText(text);
}

function buildExportSensitivityNotice(kind, auditOrRaw = {}, options = {}) {
  const raw = auditOrRaw.raw || auditOrRaw || {};
  const url = auditOrRaw.url || raw.url || "";
  const host = raw.host || (url ? safeHostname(url) : options.host || "当前站点");
  const generatedAt = new Date().toISOString();
  const contains = [
    "当前页面 URL、canonical、title、description、H 标签、链接和结构化数据",
    "robots/sitemap/canonical HTTP 检查结果和证据 ID",
    "本地工作台任务、proof、change log、job 状态和验证结论",
    "导入的 GSC/Search Analytics、GA4、服务端日志、Semrush/Ahrefs/Similarweb/AI Visibility CSV 指标",
    "竞品 URL、关键词、排名、点击、曝光、CTR、position、backlink 或 citation 证据",
    "本机文件名、导入批次、内部开发任务或 patch plan 摘要"
  ];
  return {
    kind,
    generatedAt,
    host,
    url,
    warning: "这个导出可能包含真实 SEO 运营数据。分享给外部前请先人工检查并按需脱敏。",
    contains,
    intentionallyExcluded: [
      "本地 API token",
      "Google OAuth refresh token",
      "GitHub/Jira/Linear secret token",
      "浏览器 cookie"
    ],
    integrity: [
      "未知指标保持为空或显示为 —，不会用 0 冒充未知。",
      "第三方流量只能作为估算，不能当作真实 GSC 点击。",
      "Verified 仍必须有 proof；导出本身不代表任务已经上线或被 Google 收录。"
    ]
  };
}

function formatExportSensitivityNotice(notice) {
  return [
    "# Export Sensitivity Notice",
    "",
    `Export kind: ${notice.kind}`,
    `Generated: ${notice.generatedAt}`,
    `Host: ${notice.host || "—"}`,
    notice.url ? `URL: ${notice.url}` : "",
    "",
    `Warning: ${notice.warning}`,
    "",
    "May contain:",
    ...notice.contains.map((item) => `- ${item}`),
    "",
    "Intentionally excluded:",
    ...notice.intentionallyExcluded.map((item) => `- ${item}`),
    "",
    "Integrity rules:",
    ...notice.integrity.map((item) => `- ${item}`)
  ].filter(Boolean).join("\n");
}

function buildSensitiveExportText(content, notice, options = {}) {
  if (options.jsonPayload) {
    let payload = null;
    try {
      payload = JSON.parse(content);
    } catch (_error) {
      payload = { content };
    }
    return JSON.stringify({ sensitivityNotice: notice, ...payload }, null, 2);
  }
  if (options.includeNotice) {
    return `${formatExportSensitivityNotice(notice)}\n\n---\n\n${content}`;
  }
  return content;
}

function openSensitiveExportConfirmation(kind, content, auditOrRaw = {}, options = {}) {
  if (pendingSensitiveExport && typeof pendingSensitiveExport.reject === "function") {
    pendingSensitiveExport.reject(new Error("用户取消导出"));
  }
  const notice = buildExportSensitivityNotice(kind, auditOrRaw, options);
  const finalText = buildSensitiveExportText(content, notice, options);
  return new Promise((resolve, reject) => {
    pendingSensitiveExport = {
      notice,
      finalText,
      contentLength: finalText.length,
      format: options.jsonPayload ? "json" : options.includeNotice ? "markdown+notice" : "raw",
      resolve,
      reject
    };
    const panel = document.getElementById("exportConfirmPanel");
    if (panel) {
      panel.innerHTML = renderExportConfirmPanel(pendingSensitiveExport);
      panel.scrollIntoView({ block: "nearest" });
      focusExportConfirmation(panel);
    }
    setActionStatus("导出已预检。请在“导出前确认”面板里确认复制或取消。", "");
  });
}

function clearSensitiveExportConfirmation() {
  pendingSensitiveExport = null;
  const panel = document.getElementById("exportConfirmPanel");
  if (panel) panel.innerHTML = renderExportConfirmPanel(null);
}

async function confirmPendingSensitiveExport() {
  if (!pendingSensitiveExport || !pendingSensitiveExport.finalText) {
    setActionStatus("没有待确认的导出内容。", "bad");
    return;
  }
  const pending = pendingSensitiveExport;
  const kind = pendingSensitiveExport.notice && pendingSensitiveExport.notice.kind ? pendingSensitiveExport.notice.kind : "导出";
  try {
    await copyText(pending.finalText);
    clearSensitiveExportConfirmation();
    setActionStatus(`已复制${kind}。分享给外部前请人工检查并按需脱敏。`, "good");
    if (typeof pending.resolve === "function") pending.resolve();
  } catch (error) {
    clearSensitiveExportConfirmation();
    setActionStatus(`${kind}复制失败：${getActionError(error)}`, "bad");
    if (typeof pending.reject === "function") pending.reject(error);
  }
}

function cancelPendingSensitiveExport() {
  const pending = pendingSensitiveExport;
  clearSensitiveExportConfirmation();
  setActionStatus("导出已取消。没有复制任何内容。", "");
  if (pending && typeof pending.reject === "function") pending.reject(new Error("用户取消导出"));
}

async function copySensitiveExportText(kind, content, auditOrRaw = {}, options = {}) {
  await openSensitiveExportConfirmation(kind, content, auditOrRaw, options);
}

async function runAction(name, action, successMessage) {
  setActionStatus(`${name}处理中...`, "");
  try {
    await action();
    const outcome = typeof successMessage === "function" ? successMessage() : successMessage;
    if (outcome && typeof outcome === "object") {
      setActionStatus(outcome.message || `${name}已完成。`, outcome.tone || "");
    } else {
      setActionStatus(outcome, "good");
    }
  } catch (error) {
    if (error && /用户取消导出/.test(error.message || String(error))) {
      setActionStatus(`${name}已取消。没有复制任何内容。`, "");
      return;
    }
    setActionStatus(`${name}失败：${formatActionError(error)}`, "bad");
  }
}

async function refreshAuditDataReadiness(audit) {
  audit.raw.external.dataReadiness = await fetchDataReadiness(audit.raw);
  refreshDataReadinessPanel(audit);
}

async function autoAttachDataReadinessProofAfterInput(audit, context = "") {
  try {
    const result = await postDataReadinessProofAttach(audit);
    audit.raw.external.lastDataReadinessProofAttach = result;
    if (result && Number(result.updated || 0) > 0) {
      await refreshWorkbenchTasks(audit, false);
      await refreshVerificationCenter(audit, false);
      await refreshChangeLogPanel(audit, false);
      refreshWorkbenchActionCenter(audit);
    }
    return result;
  } catch (error) {
    audit.raw.external.lastDataReadinessProofAttach = {
      ok: false,
      context,
      error: getActionError(error),
      boundary: "Auto proof attach failure does not roll back the import and does not prove or disprove SEO outcomes."
    };
    return null;
  }
}

async function refreshTrafficData(audit) {
  await runAction("刷新真实点击", async () => {
    audit.raw.external.dataSource = await fetchDataSourceStatus(audit.raw);
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    audit.raw.external.trafficEstimate = await fetchTrafficEstimate(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "gsc_csv_import");
    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToTabTarget(btn));
    });
    await refreshJobsPanel(audit, false);
  }, "已刷新真实 GSC 点击数据。");
}

async function refreshGeoData(audit) {
  await runAction("刷新 GEO 数据", async () => {
    audit.raw.geo = buildGeoAudit(audit.raw);
    audit.raw.external.aiVisibility = await fetchAiVisibility(audit.raw);
    document.getElementById("geoPanel").innerHTML = renderGeoPanel(audit);
    bindGeoObservationControls(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToTabTarget(btn));
    });
    await refreshJobsPanel(audit, false);
  }, "已刷新 GEO 评分和 AI Visibility 数据。");
}

async function copyGscBridgeCommand(audit) {
  const host = safeHostname(audit.url);
  const source = audit.raw.external.traffic || emptyTrafficState();
  const guide = await fetchGscSetupGuide(audit.raw);
  const command = [
    "本机 GSC 连接诊断",
    "",
    `当前域名: ${host}`,
    "",
    "1. 搜索点击、展示、CTR 和平均排名来自有权限的 GSC 报告。GA4 会话和日志请求需单独分析。",
    "2. 本地工作台默认读取扩展目录下 data/gsc-sources.json 的配置。请在使用前确认实际数据库路径。",
    "3. 新站点要显示真实点击，需要先把它的 GSC Search Analytics 拉到本机 SQLite，再在 gsc-sources.json 增加 host/property/db。",
    "",
    `当前状态: ${source.available ? "已接入真实 GSC 点击" : source.reason || source.status || "没有可验证 GSC 数据源"}`,
    "",
    "诊断检查:",
    ...((guide.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "下一步:",
    ...((guide.nextActions || []).map((item) => `- ${item}`)),
    "",
    "真实性规则:",
    ...((guide.integrity || []).map((item) => `- ${item}`)),
    "",
    "可复制的配置模板:",
    JSON.stringify(guide.recommendedConfig || {
      host,
      property: `sc-domain:${host}`,
      db: `./data/seo-sites/${host.replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`,
      sourceLabel: "GSC Search Analytics · local SQLite"
    }, null, 2)
  ].join("\n");
  await runAction("复制本机 GSC 连接说明", () => copyText(command), "已复制配置模板。注意：这不是已经连上，只有配置真实 GSC/GA4/日志数据源后才会显示点击。");
}

async function diagnoseLocalGsc(audit) {
  await runAction("诊断本机 GSC", async () => {
    audit.raw.external.dataSource = await fetchDataSourceStatus(audit.raw);
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToTabTarget(btn));
    });
    await copyGscGuideText(audit);
  }, "已刷新并复制 GSC 连接诊断。Traffic 页现在会直接显示缺哪一步。");
}

function bindGscGuideButtons(audit) {
  const panel = document.getElementById("trafficPanel");
  if (!panel || panel.dataset.gscGuideBound === "true") return;
  panel.dataset.gscGuideBound = "true";
  panel.addEventListener("click", (event) => {
    const checklistBtn = event.target.closest && event.target.closest("[data-copy-gsc-checklist]");
    const configBtn = event.target.closest && event.target.closest("[data-copy-gsc-config]");
    const oauthBtn = event.target.closest && event.target.closest("[data-copy-gsc-oauth-readiness]");
    const oauthStartBtn = event.target.closest && event.target.closest("[data-start-gsc-oauth]");
    const serviceAccountBtn = event.target.closest && event.target.closest("[data-copy-gsc-service-account-readiness]");
    const networkDiagnosticBtn = event.target.closest && event.target.closest("[data-copy-gsc-network-diagnostic]");
    const liveProofBtn = event.target.closest && event.target.closest("[data-run-gsc-live-proof]");
    const networkCheckBtn = event.target.closest && event.target.closest("[data-run-gsc-network-check]");
    const serviceAccountRunBtn = event.target.closest && event.target.closest("[data-run-gsc-service-account]");
    const gscReadinessTasksBtn = event.target.closest && event.target.closest("[data-create-gsc-readiness-tasks]");
    const refreshTrafficBtn = event.target.closest && event.target.closest("[data-refresh-traffic-from-troubleshooter]");
    if (checklistBtn) {
      copyGscGuideChecklist(audit);
      return;
    }
    if (configBtn) {
      copyGscGuideConfig(audit);
      return;
    }
    if (oauthBtn) {
      copyGscOAuthReadiness(audit);
      return;
    }
    if (oauthStartBtn) {
      startGscOAuthFromPanel(audit);
      return;
    }
    if (networkCheckBtn) {
      runGscNetworkCheckFromPanel(audit);
      return;
    }
    if (liveProofBtn) {
      runGscLiveProofFromPanel(audit);
      return;
    }
    if (networkDiagnosticBtn) {
      copyGscNetworkDiagnostic(audit);
      return;
    }
    if (refreshTrafficBtn) {
      refreshTrafficData(audit);
      return;
    }
    if (gscReadinessTasksBtn) {
      createGscReadinessTasks(audit);
      return;
    }
    if (serviceAccountBtn) copyGscServiceAccountReadiness(audit);
    if (serviceAccountRunBtn) runGscServiceAccountFromPanel(serviceAccountRunBtn.dataset.runGscServiceAccount, audit);
  });
  panel.addEventListener("submit", (event) => {
    const form = event.target.closest && event.target.closest("[data-gsc-source-form]");
    const serviceAccountForm = event.target.closest && event.target.closest("[data-gsc-service-account-form]");
    const serviceAccountKeyPathForm = event.target.closest && event.target.closest("[data-gsc-service-account-key-path-form]");
    if (form) {
      event.preventDefault();
      saveGscSourceFromForm(form, audit);
    }
    if (serviceAccountKeyPathForm) {
      event.preventDefault();
      saveGscServiceAccountKeyPathFromForm(serviceAccountKeyPathForm, audit);
    }
    if (serviceAccountForm) {
      event.preventDefault();
    }
  });
}

async function copyGscGuideChecklist(audit) {
  await runAction("复制 GSC 执行清单", () => copyGscGuideText(audit), "已复制 GSC 执行清单。它只说明真实接入步骤，不会声称已经授权或同步。");
}

async function runGscNetworkCheckFromPanel(audit) {
  await runAction("检查 Google API 网络", async () => {
    const result = await fetchGscNetworkCheck(audit.raw);
    audit.raw.external.gscServiceAccountReadiness = audit.raw.external.gscServiceAccountReadiness || emptyGscServiceAccountReadiness(audit.raw);
    audit.raw.external.gscServiceAccountReadiness.networkCheck = result;
    audit.raw.external.gscServiceAccountReadiness.lastNetworkCheck = result;
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    if (!result.ok) {
      throw new Error(`${result.status || "google_api_unreachable"}：${result.diagnosis || "Google API 网络不可达。"} ${Array.isArray(result.nextActions) ? result.nextActions.join("；") : ""}`);
    }
    return result;
  }, "Google API 网络可达。下一步请点“只读列出 GSC Property”验证 Search Console 权限；这一步仍不代表已有真实 clicks。");
}

async function runGscServiceAccountFromPanel(mode, audit) {
  const form = document.querySelector("[data-gsc-service-account-form]");
  const formData = form ? new FormData(form) : new FormData();
  const raw = audit.raw || {};
  const readiness = raw.external && raw.external.gscServiceAccountReadiness || {};
  const serviceAccount = readiness.serviceAccount || {};
  const payload = {
    mode,
    url: raw.url || audit.url || "",
    origin: raw.origin || "",
    host: raw.host || safeHostname(raw.url || audit.url || ""),
    property: String(formData.get("property") || readiness.property || serviceAccount.property || "").trim(),
    db: String(formData.get("db") || serviceAccount.recommendedDb || "").trim(),
    start: String(formData.get("start") || "").trim(),
    end: String(formData.get("end") || "").trim(),
    timeoutMs: 60000
  };
  if ((mode === "list_sitemaps" || mode === "dry_run" || mode === "sync") && !payload.property) {
    await runAction("GSC Service Account 参数检查", () => {
      throw new Error("请先填写 Search Console property，例如 sc-domain:alphane.ai。");
    });
    return;
  }
  if (mode === "sync" && !payload.db) {
    await runAction("GSC Service Account 参数检查", () => {
      throw new Error("请先填写本机 SQLite 路径，成功同步后真实 clicks 才会从这里读取。");
    });
    return;
  }
  await runAction(`GSC Service Account ${mode}`, async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/service-account/run`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 70000);
    const data = await res.json().catch(() => ({}));
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.gscServiceAccountReadiness.lastRun = data;
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    audit.raw.external.dataSource = await fetchDataSourceStatus(audit.raw);
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    await refreshJobsPanel(audit, false);
    if (!res.ok || !data.ok) {
      const diagnostic = data.diagnostic || {};
      const hints = Array.isArray(data.hints) && data.hints.length ? ` 下一步：${data.hints.join("；")}` : "";
      throw new Error(`${data.error || `HTTP ${res.status}`} ${diagnostic.category ? `(${diagnostic.category})` : ""}${hints}`);
    }
    if (mode === "sync") await autoAttachDataReadinessProofAfterInput(audit, "gsc_service_account_sync");
    return data;
  }, mode === "list_sites" ? "已完成只读 GSC Property 列表诊断；如果返回空或权限错误，请把 service account 邮箱加入 GSC property。" : mode === "list_sitemaps" ? "已完成只读 GSC Sitemap 状态诊断；没有写 SQLite，也没有造 clicks。" : mode === "dry_run" ? "已完成 Search Analytics 试运行；没有写 SQLite，也没有造 clicks。" : "已同步 Search Analytics 到本机 SQLite，并刷新真实 GSC 点击状态。");
}

async function runGscLiveProofFromPanel(audit) {
  const form = document.querySelector("[data-gsc-service-account-form]");
  const formData = form ? new FormData(form) : new FormData();
  const raw = audit.raw || {};
  const readiness = raw.external && raw.external.gscServiceAccountReadiness || {};
  const serviceAccount = readiness.serviceAccount || {};
  const payload = {
    mode: "dry_run",
    url: raw.url || audit.url || "",
    origin: raw.origin || "",
    host: raw.host || safeHostname(raw.url || audit.url || ""),
    property: String(formData.get("property") || readiness.property || serviceAccount.property || "").trim(),
    db: String(formData.get("db") || serviceAccount.recommendedDb || "").trim(),
    start: String(formData.get("start") || "").trim(),
    end: String(formData.get("end") || "").trim(),
    timeoutMs: 60000
  };
  if (!payload.property) {
    await runAction("GSC 证据流参数检查", () => {
      throw new Error("请先填写 Search Console property，例如 sc-domain:alphane.ai。");
    });
    return;
  }
  await runAction("一键跑 GSC 证据流", async () => {
    const data = await postGscLiveProofRun(payload);
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.gscServiceAccountReadiness.lastLiveProofRun = data;
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    audit.raw.external.dataSource = await fetchDataSourceStatus(audit.raw);
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    await refreshChangeLogPanel(audit, false);
    await refreshJobsPanel(audit, false);
    if (!data.ok) {
      throw new Error(`${data.status || "blocked"}：${data.summary || data.blockedAt || "GSC 证据流未通过。"} ${Array.isArray(data.nextActions) ? data.nextActions.join("；") : ""}`);
    }
    return data;
  }, "GSC 证据流已跑到 Search Analytics dry-run。默认没有写 SQLite；要显示真实 clicks，请再执行“同步到 SQLite”。");
}

async function postGscLiveProofRun(payload) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/service-account/live-proof-run`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify(payload)
  }, 90000);
  const data = await res.json().catch(() => ({}));
  if (!data || data.mode !== "gsc_service_account_live_proof_run") throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function saveGscServiceAccountKeyPathFromForm(form, audit) {
  const formData = new FormData(form);
  const keyPath = String(formData.get("keyPath") || "").trim();
  if (!keyPath) {
    await runAction("保存 GSC key 路径", () => {
      throw new Error("请填写本机 service account JSON 文件路径。不要粘贴 JSON 内容或 private_key。");
    });
    return;
  }
  await runAction("保存 GSC key 路径", async () => {
    const data = await postGscServiceAccountKeyPath(keyPath);
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    return data;
  }, "已保存本机 key 文件路径并完成安全解析。下一步点“检查 Google API 网络”和“只读列出 GSC Property”；这还不是 clicks proof。");
}

async function postGscServiceAccountKeyPath(keyPath) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/service-account/key-path`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({ keyPath })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function copyGscGuideConfig(audit) {
  const guide = audit.raw.external.gscSetupGuide || emptyGscSetupGuide(audit.raw);
  const config = guide.recommendedConfig || emptyGscSetupGuide(audit.raw).recommendedConfig;
  await runAction("复制 GSC 配置 JSON", () => copyText(JSON.stringify(config, null, 2)), "已复制 gsc-sources.json 配置片段。只有真实 SQLite/CSV 数据存在后，插件才会显示 clicks。");
}

async function copyGscOAuthReadiness(audit) {
  await runAction("复制 OAuth 安全接入包", async () => {
    const readiness = await fetchGscOAuthReadiness(audit.raw);
    await copySensitiveExportText("GSC OAuth readiness package", formatGscOAuthReadiness(readiness), audit, { includeNotice: true });
  }, "已复制 OAuth 安全接入包。它不包含 refresh token/client secret，也不代表已经授权 Google。");
}

async function startGscOAuthFromPanel(audit) {
  await runAction("生成 GSC OAuth 授权链接", async () => {
    const data = await postGscOAuthStart(audit.raw);
    const text = [
      "# SEO Copilot GSC OAuth Authorization URL",
      "",
      "Open this URL in the same local machine browser only if you trust this Workbench instance:",
      data.authUrl,
      "",
      `Expires at: ${data.expiresAt || "—"}`,
      `Redirect URI: ${data.redirectUri || "—"}`,
      `Scope: ${data.scope || "—"}`,
      "",
      "Boundary:",
      "- This is only a consent URL; authorization is not proven until callback succeeds.",
      "- The browser never receives refresh token or access token from SEO Copilot.",
      "- Search Analytics clicks appear only after a later verified sync writes real rows."
    ].join("\n");
    await copySensitiveExportText("GSC OAuth authorization URL", text, audit, { includeNotice: true });
  }, "已复制 OAuth 授权链接。它只是 consent URL；callback 成功前不代表已授权，也不会产生 clicks。");
}

async function postGscOAuthStart(raw) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/oauth/start`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      host: raw.host || safeHostname(raw.url || ""),
      url: raw.url || "",
      origin: raw.origin || ""
    })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function copyGscServiceAccountReadiness(audit) {
  await runAction("复制 Service Account 同步清单", async () => {
    const readiness = await fetchGscServiceAccountReadiness(audit.raw);
    await copySensitiveExportText("GSC service account sync checklist", formatGscServiceAccountReadiness(readiness), audit, { includeNotice: true });
  }, "已复制 Service Account 同步清单。它只说明权限、网络和 SQLite 入库步骤，不包含私钥或 token，也不代表已经同步 GSC。");
}

async function copyGscNetworkDiagnostic(audit) {
  await runAction("复制 Google API 网络诊断包", async () => {
    const readiness = await fetchGscServiceAccountReadiness(audit.raw);
    const networkCheck = readiness.lastNetworkCheck || readiness.networkCheck || emptyGscNetworkCheck();
    await copySensitiveExportText("GSC Google API network diagnostic", formatGscNetworkDiagnostic(readiness, networkCheck), audit, { includeNotice: true });
  }, "已复制 Google API 网络诊断包。它只包含 endpoint 可达性、下一步和边界，不包含 key 或 token，也不代表已有 clicks。");
}

function formatGscServiceAccountReadiness(state) {
  const serviceAccount = state.serviceAccount || {};
  const networkCheck = state.lastNetworkCheck || state.networkCheck || emptyGscNetworkCheck();
  return [
    "# SEO Copilot GSC Service Account Sync Checklist",
    "",
    `Mode: ${state.mode || "service_account_readiness"}`,
    `Host: ${state.host || "—"}`,
    `Property: ${state.property || serviceAccount.property || "—"}`,
    `Service account status: ${serviceAccount.status || "unknown"}`,
    `Key source: ${serviceAccount.keySource || "not_configured"}`,
    `Local key path config: ${serviceAccount.configPath || "—"}`,
    `Service account email: ${serviceAccount.clientEmail || "—"}`,
    `Google Cloud project: ${serviceAccount.projectId || "—"}`,
    `Recommended SQLite: ${serviceAccount.recommendedDb || (state.sqliteContract && state.sqliteContract.recommendedConfig && state.sqliteContract.recommendedConfig.db) || "—"}`,
    `Last Google API network check: ${networkCheck.status || "not_run"}${networkCheck.checkedAt ? ` at ${networkCheck.checkedAt}` : ""}`,
    "",
    "Checks:",
    ...((state.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "Commands:",
    `- List visible GSC properties: ${serviceAccount.listSitesCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000"}`,
    `- Sync Search Analytics: ${serviceAccount.syncCommand || "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000"}`,
    "",
    "Next actions:",
    ...((state.nextActions || []).map((item) => `- ${item}`)),
    "",
    "Boundary:",
    ...Object.entries(state.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "",
    "Reality rules:",
    "- The browser may save a local key file path through Workbench, but never saves or exports the JSON key contents.",
    "- A valid JSON key only proves the key file can be parsed.",
    "- Real clicks appear only after the service account can list/read the target GSC property and Search Analytics rows are written to local SQLite.",
    "- Network failures such as oauth2.googleapis.com timeout mean permission has not been proven yet.",
    "- This checklist never includes private key material, private key id, access token, refresh token, cookies, or client secret."
  ].join("\n");
}

function formatGscNetworkDiagnostic(readiness, networkCheck) {
  const state = networkCheck || emptyGscNetworkCheck();
  const probes = Array.isArray(state.probes) ? state.probes : [];
  const nextActions = Array.isArray(state.nextActions) ? state.nextActions : [];
  const boundary = state.boundary || {};
  return [
    "# SEO Copilot GSC Google API Network Diagnostic",
    "",
    `Host: ${readiness.host || "—"}`,
    `Property: ${readiness.property || "—"}`,
    `Checked at: ${state.checkedAt || "not_run"}`,
    `Status: ${state.status || "not_run"}`,
    `Diagnosis: ${state.diagnosis || "Google API network has not been checked yet."}`,
    "",
    "Endpoint probes:",
    ...(probes.length ? probes.map((probe) => `- ${probe.ok ? "[x]" : "[ ]"} ${probe.endpoint || "—"} · ${probe.category || "unknown"} · HTTP ${probe.status == null ? "—" : probe.status} · ${probe.latencyMs == null ? "—" : `${probe.latencyMs}ms`}${probe.error ? ` · ${probe.error}` : ""}`) : ["- [ ] No endpoint probe has been run yet."]),
    "",
    "Next actions:",
    ...(nextActions.length ? nextActions.map((item) => `- ${item}`) : ["- Click Check Google API Network in the Traffic panel."]),
    "",
    "Suggested manual checks:",
    "- curl -I https://oauth2.googleapis.com/token",
    "- curl -I https://searchconsole.googleapis.com/webmasters/v3/sites",
    "- If both time out, fix VPN/proxy/DNS/firewall before changing SEO tasks.",
    "",
    "Boundary:",
    ...Object.entries(boundary).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "- Network reachability is not GSC permission.",
    "- Network reachability is not Search Analytics data.",
    "- This diagnostic never includes service account private key, private key id, access token, refresh token, cookie, authorization header, or client secret.",
    "- Real clicks appear only after a successful Search Analytics sync writes verified rows into local SQLite."
  ].join("\n");
}

function formatGscOAuthReadiness(state) {
  const oauth = state.oauth || {};
  return [
    "# SEO Copilot GSC OAuth Readiness",
    "",
    `Mode: ${state.mode || "readiness_only"}`,
    `Status: ${state.status || "unknown"}`,
    `Host: ${state.host || "—"}`,
    `Property: ${state.property || "—"}`,
    "",
    "Required scopes:",
    ...((state.requiredScopes || []).map((item) => `- ${item}`)),
    "",
    "Checks:",
    ...((state.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "SQLite contract:",
    `- requiredDimensions: ${((state.sqliteContract && state.sqliteContract.requiredDimensions) || []).join(", ") || "—"}`,
    `- recommendedColumns: ${((state.sqliteContract && state.sqliteContract.recommendedColumns) || []).join(", ") || "—"}`,
    `- acceptedTableHints: ${((state.sqliteContract && state.sqliteContract.acceptedTableHints) || []).join(", ") || "—"}`,
    "",
    "Implementation checklist:",
    ...((state.implementationChecklist || []).map((item) => `- ${item}`)),
    "",
    "Next actions:",
    ...((state.nextActions || []).map((item) => `- ${item}`)),
    "",
    "OAuth status:",
    `- clientConfigured: ${oauth.clientConfigured ? "yes" : "no"}`,
    `- clientSecretConfigured: ${oauth.clientSecretConfigured ? "yes" : "no"}`,
    `- vaultReady: ${oauth.vaultReady ? "yes" : "no"}`,
    `- storedRefreshToken: ${oauth.storedRefreshToken ? "yes" : "no"}`,
    `- pendingCount: ${oauth.pendingCount == null ? "—" : oauth.pendingCount}`,
    `- redirectUri: ${oauth.redirectUri || "—"}`,
    "",
    "Boundary:",
    ...Object.entries(state.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "",
    "Integrity:",
    ...((state.integrity || []).map((item) => `- ${item}`))
  ].join("\n");
}

async function copyGscGuideText(audit) {
  const host = safeHostname(audit.url);
  const source = audit.raw.external.traffic || emptyTrafficState();
  const guide = audit.raw.external.gscSetupGuide || await fetchGscSetupGuide(audit.raw);
  const command = [
    "本机 GSC 连接诊断",
    "",
    `当前域名: ${host}`,
    "",
    "1. 搜索点击、展示、CTR 和平均排名来自有权限的 GSC 报告。GA4 会话和日志请求需单独分析。",
    "2. 本地工作台默认读取扩展目录下 data/gsc-sources.json 的配置。请在使用前确认实际数据库路径。",
    "3. 新站点要显示真实点击，需要先把它的 GSC Search Analytics 拉到本机 SQLite，再在 gsc-sources.json 增加 host/property/db。",
    "",
    `当前状态: ${source.available ? "已接入真实 GSC 点击" : source.reason || source.status || "没有可验证 GSC 数据源"}`,
    "",
    "诊断检查:",
    ...((guide.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "下一步:",
    ...((guide.nextActions || []).map((item) => `- ${item}`)),
    "",
    "真实性规则:",
    ...((guide.integrity || []).map((item) => `- ${item}`)),
    "",
    "可复制的配置模板:",
    JSON.stringify(guide.recommendedConfig || {
      host,
      property: `sc-domain:${host}`,
      db: `./data/seo-sites/${host.replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`,
      sourceLabel: "GSC Search Analytics · local SQLite"
    }, null, 2)
  ].join("\n");
  await copyText(command);
}

async function saveGscSourceFromForm(form, audit) {
  const formData = new FormData(form);
  const payload = {
    host: String(formData.get("host") || "").trim(),
    property: String(formData.get("property") || "").trim(),
    db: String(formData.get("db") || "").trim(),
    sourceLabel: String(formData.get("sourceLabel") || "").trim()
  };
  await runAction("保存本机 GSC 数据源", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/source`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    audit.raw.external.dataSource = await fetchDataSourceStatus(audit.raw);
    audit.raw.external.gscSetupGuide = await fetchGscSetupGuide(audit.raw);
    audit.raw.external.gscServiceAccountReadiness = await fetchGscServiceAccountReadiness(audit.raw);
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    await refreshJobsPanel(audit, false);
  }, "本机 GSC 数据源配置已保存并重新诊断。只有 SQLite 文件和真实 Search Analytics 行存在时，才会显示 clicks。");
}

async function copySecurityGuide(audit) {
  const state = audit.raw.external.security || await fetchSecurityStatus();
  const text = [
    "SEO Copilot 本地安全配置建议",
    "",
    `Status: ${state.status || "unknown"}`,
    `Localhost only: ${state.localhostOnly ? "yes" : "unknown"}`,
    `Token required: ${state.tokenRequired ? "yes" : "unknown"}`,
    `Using default token: ${state.usingDefaultToken ? "yes" : "no"}`,
    "",
    "Checks:",
    ...((state.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "Recommendations:",
    ...((state.recommendations || []).map((item) => `- ${item}`)),
    "",
    "Example launch with custom token:",
    "SEO_COPILOT_TOKEN='<long-random-local-token>' SEO_COPILOT_PORT=4312 node workbench-api.mjs",
    "",
    "Integrity:",
    ...((state.integrity || []).map((item) => `- ${item}`))
  ].join("\n");
  await runAction("复制安全配置建议", () => copyText(text), "已复制安全配置建议。没有复制任何真实 secret。");
}

async function previewDeleteCurrentSiteData(audit) {
  const host = audit.raw.host || safeHostname(audit.url);
  await runAction("预览清除站点数据", async () => {
    const plan = await postSiteDataDeletePlan(host);
    await copySensitiveExportText("站点数据清除预览", formatSiteDataDeletePlan(plan), audit, { includeNotice: true });
  }, "已复制清除预览。导出前已提示可能包含敏感运营数据；这里只是 dry-run，没有删除任何数据。");
}

async function confirmDeleteCurrentSiteData(audit) {
  siteDeleteConfirmOpen = true;
  document.getElementById("securityStatus").innerHTML = renderSecurityStatus(audit.raw.external.security || {});
  const input = document.querySelector("[data-site-delete-confirm-host]");
  if (input && input.focus) input.focus();
  setActionStatus("请在安全状态卡片内输入当前 host，确认后才会清除本地工作台记录。", "bad");
}

function closeSiteDeleteConfirm(audit) {
  siteDeleteConfirmOpen = false;
  document.getElementById("securityStatus").innerHTML = renderSecurityStatus(audit.raw.external.security || {});
  setActionStatus("已取消清除站点数据。", "good");
}

async function submitSiteDeleteConfirm(event, audit) {
  event.preventDefault();
  const host = audit.raw.host || safeHostname(audit.url);
  const input = event.target.querySelector("[data-site-delete-confirm-host]");
  const typed = input ? input.value : "";
  if (normalizeHost(typed) !== normalizeHost(host)) {
    setActionStatus("确认 host 不匹配，已取消清除。", "bad");
    return;
  }
  await runAction("确认清除站点数据", async () => {
    const result = await postSiteDataDelete(host);
    await copySensitiveExportText("站点数据清除结果", formatSiteDataDeletePlan(result), audit, { includeNotice: true });
    siteDeleteConfirmOpen = false;
    audit.raw.external.security = audit.raw.external.security || {};
    document.getElementById("securityStatus").innerHTML = renderSecurityStatus(audit.raw.external.security);
    await refreshSiteProfiles(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
    await refreshWorkbenchTasks(audit, false);
  }, "当前站点的本地工作台记录已清除。导出前已提示可能包含敏感运营数据；外部 GSC SQLite、CSV、截图和源码仓库没有被删除。");
}

function formatSiteDataDeletePlan(plan) {
  const counts = plan.counts || {};
  return [
    "# SEO Copilot Site Data Delete",
    "",
    `Mode: ${plan.mode || "dry_run"}`,
    `Host: ${plan.host || "—"}`,
    `Total records: ${plan.totalRecords || 0}`,
    `External files untouched: ${plan.externalFilesUntouched ? "yes" : "unknown"}`,
    plan.error ? `Error: ${plan.error}` : "",
    "",
    "Counts:",
    ...Object.keys(counts).filter((key) => counts[key]).sort().map((key) => `- ${key}: ${counts[key]}`),
    "",
    "Integrity:",
    ...((plan.integrity || []).map((item) => `- ${item}`))
  ].filter(Boolean).join("\n");
}

function setActionStatus(message, level = "") {
  const box = document.getElementById("actionStatus");
  if (!box) return;
  box.textContent = message;
  box.className = `action-status ${level}`.trim();
}

function formatActionError(error) {
  if (!error) return "未知错误";
  if (error.name === "AbortError") return "请求超时";
  if (error.diagnostic && Array.isArray(error.diagnostic.lines)) return error.diagnostic.lines.join("\n");
  return error.message || String(error);
}

function getActionError(error) {
  if (!error) return "未知错误";
  if (error.name === "AbortError") return "请求超时";
  if (error.diagnostic && Array.isArray(error.diagnostic.lines)) return error.diagnostic.lines.join("\n");
  return error.message || String(error);
}

async function saveAuditHistory(audit) {
  try {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;
    const summary = {
      evidenceId: audit.evidenceId,
      checkedAt: new Date().toISOString(),
      url: audit.url,
      score: audit.score,
      title: audit.raw.title,
      description: audit.raw.description,
      canonical: audit.raw.canonical,
      p0: audit.impact.p0,
      quickWins: audit.impact.quickWins,
      evidence: audit.evidence,
      fixes: audit.fixes
    };
    const existing = await chrome.storage.local.get({ [HISTORY_KEY]: [] });
    const history = [summary, ...existing[HISTORY_KEY]].slice(0, 25);
    await chrome.storage.local.set({ [HISTORY_KEY]: history });
  } catch (_error) {
    // 审计历史只是留档能力，不能因为 storage 异常阻断页面检查。
  }
}

async function getAuditHistory() {
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return [];
  const existing = await chrome.storage.local.get({ [HISTORY_KEY]: [] });
  return existing[HISTORY_KEY] || [];
}

async function renderHistory() {
  const box = document.getElementById("historyList");
  if (!box) return;
  try {
    const history = await getAuditHistory();
    box.innerHTML = history.length
      ? history.map(renderHistoryItem).join("")
      : '<div class="empty">还没有本地历史。打开网页检查一次后，这里会保存最近 25 次审计摘要。</div>';
  } catch (error) {
    box.innerHTML = `<div class="empty">历史读取失败：${escapeHtml(error.message || String(error))}</div>`;
  }
}

function renderHistoryItem(item) {
  return `
    <article class="history-card">
      <b>${escapeHtml(item.score)}/100 · P0 ${escapeHtml(item.p0)} · Quick wins ${escapeHtml(item.quickWins)}</b>
      <span>${escapeHtml(item.url)}</span>
      <small>${escapeHtml(new Date(item.checkedAt).toLocaleString())} · ${escapeHtml(item.evidenceId)}</small>
    </article>
  `;
}

function toExportPayload(audit) {
  return {
    exportedAt: new Date().toISOString(),
    audit,
    checklist: buildClosureChecklist(audit)
  };
}

function buildClosureChecklist(audit) {
  return [
    { item: "页面可读取", ok: Boolean(audit.url), evidence: audit.url },
    { item: "DOM 信号已采集", ok: Boolean(audit.raw.title || audit.raw.description || audit.raw.headings.length), evidence: "title/description/headings" },
    { item: "原始 HTML 已尝试抓取", ok: audit.raw.external.rawHtml.checked, evidence: audit.raw.external.rawHtml.status },
    { item: "响应头 X-Robots 已检查", ok: audit.raw.external.rawHtml.checked, evidence: audit.raw.external.rawHtml.xRobotsTag || "未设置/不可读" },
    { item: "robots.txt 已检查", ok: audit.raw.external.robots.checked, evidence: audit.raw.external.robots.status },
    { item: "sitemap 已检查", ok: audit.raw.external.sitemap.checked, evidence: audit.raw.external.sitemap.status },
    { item: "canonical 已检查", ok: audit.raw.external.canonical.checked, evidence: audit.raw.external.canonical.status },
    { item: "hreflang 已检查", ok: true, evidence: `${audit.raw.hreflang.total} alternate` },
    { item: "性能信号已采集", ok: true, evidence: audit.raw.performance.lcp ? `LCP ${Math.round(audit.raw.performance.lcp)} ms` : "LCP 未采集" },
    { item: "修复项已生成", ok: true, evidence: `${audit.fixes.length} fixes` },
    { item: "证据账本已生成", ok: audit.evidence.length > 0, evidence: `${audit.evidence.length} evidence rows` },
    { item: "本地历史已尝试保存", ok: true, evidence: audit.evidenceId },
    { item: "工作台连接已检查", ok: audit.raw.external.workbench.checked, evidence: audit.raw.external.workbench.status }
  ];
}

async function sendAuditToWorkbench(audit) {
  setActionStatus("正在发送到本地工作台...", "");
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/pages/capture`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(toWorkbenchPayload(audit))
    }, 3500);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setActionStatus("已真实发送到本地工作台。", "good");
  } catch (error) {
    setActionStatus(`发送失败：${getActionError(error)}。报告仍已保存在插件本地历史。`, "bad");
  }
}

async function createWorkbenchTasks(audit) {
  setActionStatus("正在创建工作台任务...", "");
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/create-from-page`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(toTaskPayload(audit))
    }, 3500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    setActionStatus(`已创建 ${data.inserted || 0} 条真实工作台任务。`, "good");
  } catch (error) {
    setActionStatus(`创建任务失败：${getActionError(error)}。未伪造任务，请先启动本地工作台 API。`, "bad");
  }
}

async function createGscReadinessTasks(audit) {
  await runAction("生成 GSC 设置任务", async () => {
    const raw = audit.raw || {};
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/create-from-gsc-readiness`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: raw.host || safeHostname(raw.url || audit.url || ""),
        url: raw.url || audit.url || "",
        origin: raw.origin || ""
      })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    refreshWorkbenchActionCenter(audit);
    return data;
  }, "已按当前 GSC readiness 生成设置任务；这些任务需要后续网络、权限、SQLite 或 Traffic proof 才能 verified。");
}

async function createDataReadinessTasks(audit) {
  await runAction("生成真实数据补数任务", async () => {
    const raw = audit.raw || {};
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/create-from-data-readiness`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: raw.host || safeHostname(raw.url || audit.url || ""),
        url: raw.url || audit.url || "",
        origin: raw.origin || ""
      })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshAuditDataReadiness(audit);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    refreshWorkbenchActionCenter(audit);
    await refreshVerificationCenter(audit, false);
    return data;
  }, "已把缺失真实输入生成补数任务；这些任务只代表数据管道待办，必须附上后续 CSV/API/SQLite/import proof 才能 verified。");
}

async function attachDataReadinessProof(audit) {
  await runAction("附数据 proof 到补数任务", async () => {
    const data = await postDataReadinessProofAttach(audit);
    if (audit) {
      await refreshAuditDataReadiness(audit);
      await refreshWorkbenchTasks(audit, false);
      await refreshJobsPanel(audit, false);
      await refreshVerificationCenter(audit, false);
      await refreshChangeLogPanel(audit, false);
      refreshWorkbenchActionCenter(audit);
    }
    return data;
  }, "已把 ready 的真实数据输入摘要附到对应补数任务 proof；没有自动标记 verified，也没有证明点击、排名、收入或外部平台结果已改善。");
}

async function postDataReadinessProofAttach(audit) {
  const raw = audit && audit.raw || {};
  const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/attach-data-readiness-proof`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      host: raw.host || safeHostname(raw.url || audit && audit.url || ""),
      url: raw.url || audit && audit.url || "",
      origin: raw.origin || ""
    })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function createPrdCoverageTasks(audit) {
  await runAction("生成 PRD 覆盖任务", async () => {
    const raw = audit && audit.raw || {};
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/create-from-prd-coverage`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: raw.host || safeHostname(raw.url || audit && audit.url || ""),
        url: raw.url || audit && audit.url || "",
        origin: raw.origin || ""
      })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (audit) {
      await refreshPrdCoveragePanel(audit, false);
      await refreshWorkbenchTasks(audit, false);
      await refreshJobsPanel(audit, false);
      await refreshVerificationCenter(audit, false);
      refreshWorkbenchActionCenter(audit);
    }
    return data;
  }, "已把 PRD 覆盖行动项生成任务；这些任务只代表 verifier/边界待办，必须附上后续 run id、PASS 结果或外部决策 proof 才能 verified。");
}

async function attachPrdVerifierProof(audit) {
  await runAction("附 verifier proof 到 PRD 任务", async () => {
    const data = await postPrdVerifierProofAttach(audit);
    if (audit) {
      await refreshPrdCoveragePanel(audit, false);
      await refreshWorkbenchTasks(audit, false);
      await refreshJobsPanel(audit, false);
      await refreshVerificationCenter(audit, false);
      refreshWorkbenchActionCenter(audit);
    }
    return data;
  }, "已把匹配到的本地 verifier run 摘要附到 PRD 覆盖任务 proof；没有自动标记 verified，也没有证明真实排名、点击或外部平台状态。");
}

async function attachPrdExternalBoundaryProof(audit) {
  await runAction("附外部边界 proof 到 PRD 任务", async () => {
    const data = await postPrdExternalBoundaryProofAttach(audit);
    if (audit) {
      await refreshPrdCoveragePanel(audit, false);
      await refreshWorkbenchTasks(audit, false);
      await refreshJobsPanel(audit, false);
      await refreshVerificationCenter(audit, false);
      await refreshChangeLogPanel(audit, false);
      refreshWorkbenchActionCenter(audit);
    }
    return data;
  }, "已把 Google/Semrush/live connector 等外部边界决策附到 PRD 外部依赖任务 proof；没有自动标记 verified，也没有证明外部权限已解决或 SEO 结果已改善。");
}

async function postPrdVerifierProofAttach(audit) {
  const raw = audit && audit.raw || {};
  const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/attach-prd-verifier-proof`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      host: raw.host || safeHostname(raw.url || audit && audit.url || ""),
      url: raw.url || audit && audit.url || "",
      origin: raw.origin || ""
    })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postPrdExternalBoundaryProofAttach(audit) {
  const raw = audit && audit.raw || {};
  const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/attach-prd-external-boundary-proof`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      host: raw.host || safeHostname(raw.url || audit && audit.url || ""),
      url: raw.url || audit && audit.url || "",
      origin: raw.origin || ""
    })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function buildKeywordMatrixFromWorkbench(audit) {
  await runAction("构建关键词矩阵", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-matrix/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ site: audit.raw.host || safeHostname(audit.url), host: audit.raw.host || safeHostname(audit.url) })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshSemrushImports(audit, false);
    await refreshWorkbenchMatrix(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "已构建关键词矩阵，并刷新 brief / task 视图。");
}

async function buildKeywordStructureMapFromWorkbench(audit) {
  await runAction("构建结构词地图", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-structure-map/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ site: audit.raw.host || safeHostname(audit.url), host: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshKeywordStructureMap(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "结构词地图已构建：长尾结构、缺承接页结构和结构任务已刷新。");
}

async function previewSemrushCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const kind = document.getElementById("semrushKindSelect").value;
  const csv = await file.text();
  pendingImportPreview = null;
  document.getElementById("confirmImportBtn").disabled = true;
  await runAction("预检 Semrush CSV", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/import/preview`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        source: "semrush",
        kind,
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        sourceLabel: `${kind} · ${file.name}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    const preview = data.preview || {};
    document.getElementById("importWizardPanel").innerHTML = renderImportWizardPanel({ preview, fileName: file.name });
    if (!res.ok || !data.ok || !preview.ok) {
      throw createImportDiagnosticError("Semrush / Ahrefs CSV", {
        totalRows: preview.rowCount || 0,
        acceptedRows: preview.validRowCount || 0,
        placeholderRows: (preview.errors || []).filter((item) => /placeholder|template/i.test(item)).map((item) => item),
        missingColumns: (preview.fieldStatus || []).filter((field) => !field.present).map((field) => field.field),
        sampleIssues: [...(preview.errors || []), ...(preview.warnings || []), data.error || ""].filter(Boolean),
        nextSteps: [`当前选择类型是 ${kind}，请确认导出的 CSV 类型一致`, "按预检面板里的必需列补齐真实导出字段", "不要导入复制出来的空模板"]
      });
    }
    pendingImportPreview = { source: "semrush", kind, csv, fileName: file.name };
    document.getElementById("confirmImportBtn").disabled = false;
  }, "CSV 预检通过。请点“确认导入预检文件”写入工作台。");
}

async function confirmPendingImport(audit) {
  if (!pendingImportPreview || !pendingImportPreview.csv) {
    setActionStatus("没有可确认的预检文件。请先选择 CSV 并通过 Import Wizard 预检。", "bad");
    return;
  }
  const { kind, csv, fileName } = pendingImportPreview;
  await runAction("导入 Semrush CSV", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/semrush/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        kind,
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        sourceLabel: `${kind} · ${fileName}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error((data.errors || [data.error || `HTTP ${res.status}`]).join("; "));
    pendingImportPreview = null;
    clearImportDiagnostic();
    document.getElementById("confirmImportBtn").disabled = true;
    document.getElementById("importWizardPanel").innerHTML = renderImportWizardPanel({ status: "已导入" });
    await refreshSemrushImports(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "semrush_import");
    await refreshJobsPanel(audit, false);
  }, `已导入 ${kind} CSV。可以继续点“构建关键词矩阵”。`);
}

async function importSiteAuditCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 Site Audit CSV", async () => {
    const csv = await file.text();
    const parsedRows = parseCsv(csv);
    const diagnostics = { totalRows: parsedRows.length, acceptedRows: 0, placeholderRows: [], missingColumns: [], sampleIssues: [] };
    const headers = parsedRows.length ? Object.keys(parsedRows[0]).map((key) => key.toLowerCase().replace(/[^a-z0-9]+/g, "")) : [];
    if (!headers.includes("url") && !headers.includes("address")) diagnostics.missingColumns.push("URL");
    const rows = parsedRows.map((row, index) => ({ ...normalizeSiteAuditCsvRow(row), __rowNumber: csvRowNumber(index) })).filter((row) => {
      if (!row.url) return false;
      if (isPlaceholderSiteAuditRow(row)) {
        diagnostics.placeholderRows.push(`第 ${row.__rowNumber} 行 example.com 空审计模板`);
        return false;
      }
      return true;
    }).map(({ __rowNumber, ...row }) => row);
    diagnostics.acceptedRows = rows.length;
    if (!rows.length) throw createImportDiagnosticError("Site Audit CSV", diagnostics);
    const res = await fetchWithTimeout(`${workbenchApiBase()}/site-audits`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        sourceLabel: `Site Audit CSV · ${file.name}`,
        pages: rows
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    clearImportDiagnostic();
    await refreshSiteAudit(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await refreshJobsPanel(audit, false);
  }, "已导入 Site Audit CSV，并生成 P0/P1 技术任务。");
}

async function importUrlInspectionCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 URL Inspection CSV", async () => {
    const csv = await file.text();
    const res = await fetchWithTimeout(`${workbenchApiBase()}/url-inspections/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        sourceLabel: `GSC URL Inspection · ${file.name}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshUrlInspections(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "url_inspection_import");
    await refreshJobsPanel(audit, false);
  }, "已导入 URL Inspection CSV；该修的索引问题已生成任务，可接受排除已保留为证据。");
}

async function importSerpCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 SERP Evidence CSV", async () => {
    const csv = await file.text();
    const res = await fetchWithTimeout(`${workbenchApiBase()}/serp-evidence/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        sourceLabel: `SERP Evidence CSV · ${file.name}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshSerpEvidence(audit, false);
    await refreshWorkbenchMatrix(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "serp_evidence_import");
    await refreshJobsPanel(audit, false);
  }, "已导入 SERP Evidence CSV，相关 SERP CTR、内容格式和竞品结构任务已进入队列。");
}

async function importConversionCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 GA4 / 转化 CSV", async () => {
    const csv = await file.text();
    const res = await fetchWithTimeout(`${workbenchApiBase()}/conversions/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        origin: audit.raw.origin || audit.origin,
        sourceLabel: `GA4 / Conversion CSV · ${file.name}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshConversions(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "conversion_import");
    await refreshJobsPanel(audit, false);
  }, "已导入转化 CSV，高流量无转化、低互动、SEO 流量无转化页面已生成任务。");
}

async function importLogCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 Server / CDN Log CSV", async () => {
    const csv = await file.text();
    const res = await fetchWithTimeout(`${workbenchApiBase()}/log-analysis/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        csv,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        origin: audit.raw.origin || audit.origin,
        sourceLabel: `Server / CDN Log CSV · ${file.name}`
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshLogAnalysis(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "log_import");
    await refreshJobsPanel(audit, false);
  }, "已导入 Log CSV，Googlebot 4xx/5xx/重定向抓取问题已生成任务。");
}

async function importPageSpeedFile(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 PageSpeed / CrUX", async () => {
    const data = await file.text();
    const res = await fetchWithTimeout(`${workbenchApiBase()}/pagespeed/import`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        data,
        site: audit.raw.host || safeHostname(audit.url),
        host: audit.raw.host || safeHostname(audit.url),
        origin: audit.raw.origin || audit.origin,
        sourceLabel: `PageSpeed / CrUX · ${file.name}`
      })
    }, 7000);
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.ok) throw new Error(payload.error || `HTTP ${res.status}`);
    await refreshPageSpeed(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "pagespeed_import");
    await refreshJobsPanel(audit, false);
  }, "已导入 PageSpeed / CrUX 数据，CWV 性能任务已进入队列。");
}

async function crawlCurrentSite(audit) {
  let crawlResult = null;
  await runAction("抓取当前站点", async () => {
    const liveCapability = await fetchWorkbenchHealth();
    if (!liveCapability.ok) throw new Error(`Workbench API 不可用：${liveCapability.error || liveCapability.status || "unknown"}`);
    if (!liveCapability.supportsSiteCrawl) throw new Error("Workbench 缺少 /api/site-crawl，不能声称 JavaScript 扫描已连接。");
    if (!liveCapability.supportsJavascriptRenderSnapshots) throw new Error("Workbench 缺少 /api/javascript-render-snapshots，无法保存并回读逐页 JavaScript 回执。");
    if (liveCapability.javascriptRendering?.browserReadiness?.status !== "available_unverified") {
      throw new Error("本机 Chrome/Chromium 未就绪。API 在线不等于 JavaScript renderer 可用，本次未发起抓取。");
    }
    const res = await fetchWithTimeout(`${workbenchApiBase()}/site-crawl`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        startUrl: audit.url,
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url),
        maxPages: 25,
        sameHostOnly: true,
        renderJavaScript: true,
        renderMaxPages: 10,
        renderTimeoutMs: 20000,
        renderSettleTimeMs: 3000
      })
    }, 240000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    crawlResult = data;
    const refreshResults = await Promise.allSettled([
      refreshSiteAudit(audit, false),
      refreshWorkbenchTasks(audit, false),
      refreshJobsPanel(audit, false)
    ]);
    crawlResult.uiRefreshFailures = refreshResults.flatMap((item) => {
      if (item.status === "rejected") return [getActionError(item.reason)];
      if (!item.value || item.value.ok !== true) return [item.value?.error || item.value?.status || "面板回读状态未知"];
      return [];
    });
  }, () => summarizeSiteCrawlCompletion(crawlResult));
}

function summarizeSiteCrawlCompletion(result) {
  const coverage = result && (result.renderingCoverage || result.crawl && result.crawl.renderingCoverage) || {};
  const truth = result && result.renderingEvidenceTruth && typeof result.renderingEvidenceTruth === "object"
    ? result.renderingEvidenceTruth
    : null;
  const requested = truth?.requested === true;
  const count = (value) => value != null && value !== "" && Number.isFinite(Number(value)) ? formatNumber(Number(value)) : "未知";
  const status = truth && ["available", "partial", "unavailable", "not_requested"].includes(truth.evidenceStatus)
    ? truth.evidenceStatus
    : "needs_data";
  const counts = truth && truth.counts && typeof truth.counts === "object" ? truth.counts : {};
  const attempted = count(counts.attemptedPages);
  const available = count(counts.availablePages);
  const partial = count(counts.partialPages);
  const unavailable = count(counts.unavailablePages);
  const notAttempted = count(counts.notAttemptedPages);
  const refreshFailureCount = result && Array.isArray(result.uiRefreshFailures) ? result.uiRefreshFailures.length : 0;
  const refreshNote = refreshFailureCount ? ` 后续面板有 ${refreshFailureCount} 项刷新失败；抓取证据已保存，可手动刷新查看。` : "";
  const message = `站点抓取已保存。JavaScript 渲染请求=${truth && typeof truth.requested === "boolean" ? requested ? "是" : "否" : "未知"}；coverage=${status}；尝试=${attempted}；完整 DOM=${available}；partial=${partial}；失败=${unavailable}；未尝试=${notAttempted}。${truth?.strongestPermittedConclusion || "缺少服务端逐页 artifact 校验结果；未知不能当作零差异或健康。"} 本地浏览器证据不证明 Google 的渲染、收录、排名或流量结果。${refreshNote}`;
  return { message, tone: status === "available" ? "good" : status === "partial" ? "" : "bad" };
}

async function buildInternalLinkGraph(audit) {
  await runAction("构建内链图谱", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/internal-link-graph/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url)
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshInternalLinkGraph(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "内链图谱已构建，孤儿页/深层页/弱入口页的内链任务已进入队列。");
}

async function buildImpactEffort(audit) {
  await runAction("构建 Impact/Effort", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/impact-effort/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url)
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshImpactEffort(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "Impact/Effort 已构建：优先级卡片和策略任务已进入工作台。");
}

async function buildEntityBrand(audit) {
  await runAction("构建 Entity/Brand", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/entity-brand/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url)
      })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshEntityBrand(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Entity/Brand SEO 已构建：品牌实体、schema、sameAs 和 AI visibility 任务已进入队列。");
}

function copyUrlInspectionTemplate() {
  const template = "URL,Coverage State,Verdict,Indexing Allowed,Crawl Allowed,Page Fetch,User Canonical,Google Canonical,Last Crawl,Referring Page,Sitemap,Notes\nhttps://example.com/page,,,,,,,,,,,";
  return runAction("复制 URL Inspection CSV 模板", () => copyText(template), "已复制 URL Inspection CSV 模板。空值不是 0，请只填 GSC URL Inspection 的真实检查结果。");
}

function copySerpTemplate() {
  const template = "query,country,device,timestamp,top10Results,serpFeatures,paaQuestions,redditForumPresence,videoPresence,aiOverviewPresence,competitorUrls,titlePatterns,metaPatterns\nsearch query,,,,,,,,,,,,";
  return runAction("复制 SERP Evidence CSV 模板", () => copyText(template), "已复制 SERP Evidence CSV 模板。空值不是 0；这里只能填合法 SERP API/第三方导出或人工采样证据，不要伪造排名。");
}

function copyConversionTemplate() {
  const template = "landingPage,query,sessions,users,views,engagedSessions,engagementRate,avgEngagementTime,conversions,conversionRate,revenue,sourceMedium,device,country,date\n/page,search query,,,,,,,,,,,,,YYYY-MM-DD";
  return runAction("复制 GA4 / 转化 CSV 模板", () => copyText(template), "已复制转化 CSV 模板。空值会保持未知，真实 0 会保留为 0；请只填 GA4/埋点真实导出。");
}

function copyLogTemplate() {
  const template = "timestamp,method,url,status,userAgent,responseTimeMs,bytes,referrer\nYYYY-MM-DDTHH:mm:ssZ,GET,/path,,,,,";
  return runAction("复制 Log CSV 模板", () => copyText(template), "已复制 Log CSV 模板。Googlebot 只有在 userAgent/bot 字段明确出现时才会被计入。");
}

function copyPageSpeedTemplate() {
  const template = "url,strategy,performanceScore,lcpMs,inpMs,cls,fcpMs,ttfbMs,source,capturedAt\n/page,mobile,,,,,,,,YYYY-MM-DD";
  return runAction("复制 PageSpeed / CrUX CSV 模板", () => copyText(template), "已复制 CWV 模板。空指标会保持未知；不要填 0 代替未知。");
}

async function refreshSemrushImports(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Semrush 导入列表...", "");
  try {
    const imports = await fetchSemrushImports(audit.raw);
    document.getElementById("semrushImportPanel").innerHTML = renderSemrushImportPanel(imports);
    bindSemrushImportControls(imports);
    if (showStatus) setActionStatus("Semrush 导入列表已刷新。", "good");
  } catch (error) {
    const emptyState = { imports: [] };
    document.getElementById("semrushImportPanel").innerHTML = renderSemrushImportPanel(emptyState);
    bindSemrushImportControls(emptyState);
    if (showStatus) setActionStatus(`刷新 Semrush 导入失败：${getActionError(error)}`, "bad");
  }
}

async function refreshUrlInspections(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 URL Inspection...", "");
  try {
    const inspections = await fetchUrlInspections(audit.raw);
    document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel(inspections, urlInspectionFilter);
    bindUrlInspectionControls(inspections);
    if (showStatus) setActionStatus("URL Inspection 已刷新。", "good");
  } catch (error) {
    document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel({ inspections: [] }, urlInspectionFilter);
    if (showStatus) setActionStatus(`刷新 URL Inspection 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshSerpEvidence(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 SERP Evidence...", "");
  try {
    const state = await fetchSerpEvidence(audit.raw);
    document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel(state, serpEvidenceFilter);
    bindSerpEvidenceControls(state);
    if (showStatus) setActionStatus("SERP Evidence 已刷新。", "good");
  } catch (error) {
    document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel({ ok: false, status: getActionError(error), snapshots: [] }, serpEvidenceFilter);
    if (showStatus) setActionStatus(`刷新 SERP Evidence 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshConversions(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新转化 / UX Insights...", "");
  try {
    const state = await fetchConversions(audit.raw);
    document.getElementById("conversionPanel").innerHTML = renderConversionPanel(state, conversionFilter);
    bindConversionControls(state);
    if (showStatus) setActionStatus("转化 / UX Insights 已刷新。", "good");
  } catch (error) {
    document.getElementById("conversionPanel").innerHTML = renderConversionPanel({ ok: false, status: getActionError(error), snapshots: [] }, conversionFilter);
    if (showStatus) setActionStatus(`刷新转化失败：${getActionError(error)}`, "bad");
  }
}

async function refreshLogAnalysis(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Log Analysis...", "");
  try {
    const state = await fetchLogAnalysis(audit.raw);
    document.getElementById("logAnalysisPanel").innerHTML = renderLogAnalysisPanel(state, logAnalysisFilter);
    bindLogAnalysisControls(state);
    if (showStatus) setActionStatus("Log Analysis 已刷新。", "good");
  } catch (error) {
    document.getElementById("logAnalysisPanel").innerHTML = renderLogAnalysisPanel({ ok: false, status: getActionError(error), snapshots: [] }, logAnalysisFilter);
    if (showStatus) setActionStatus(`刷新 Log Analysis 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshInternalLinkGraph(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新内链图谱...", "");
  try {
    const state = await fetchInternalLinkGraph(audit.raw);
    document.getElementById("internalLinkGraphPanel").innerHTML = renderInternalLinkGraphPanel(state, internalLinkGraphFilter);
    bindInternalLinkGraphControls(state);
    if (showStatus) setActionStatus("内链图谱已刷新。", "good");
  } catch (error) {
    document.getElementById("internalLinkGraphPanel").innerHTML = renderInternalLinkGraphPanel({ ok: false, status: getActionError(error), latest: null }, internalLinkGraphFilter);
    if (showStatus) setActionStatus(`刷新内链图谱失败：${getActionError(error)}`, "bad");
  }
}

async function refreshPageSpeed(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 PageSpeed / CWV...", "");
  try {
    const state = await fetchPageSpeed(audit.raw);
    document.getElementById("pageSpeedPanel").innerHTML = renderPageSpeedPanel(state, pageSpeedFilter);
    bindPageSpeedControls(state);
    if (showStatus) setActionStatus("PageSpeed / CWV 已刷新。", "good");
  } catch (error) {
    document.getElementById("pageSpeedPanel").innerHTML = renderPageSpeedPanel({ ok: false, status: getActionError(error), latest: null }, pageSpeedFilter);
    if (showStatus) setActionStatus(`刷新 PageSpeed / CWV 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshImpactEffort(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Impact/Effort...", "");
  try {
    const state = await fetchImpactEffort(audit.raw);
    document.getElementById("impactEffortPanel").innerHTML = renderImpactEffortPanel(state, impactEffortFilter);
    bindImpactEffortControls(state);
    if (showStatus) setActionStatus("Impact/Effort 已刷新。", "good");
  } catch (error) {
    document.getElementById("impactEffortPanel").innerHTML = renderImpactEffortPanel({ ok: false, status: getActionError(error), latest: null }, impactEffortFilter);
    if (showStatus) setActionStatus(`刷新 Impact/Effort 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshBusinessImpact(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Business Impact Forecast...", "");
  try {
    const state = await fetchBusinessImpact(audit.raw);
    document.getElementById("businessImpactPanel").innerHTML = renderBusinessImpactPanel(state, businessImpactFilter);
    bindBusinessImpactControls(state);
    if (showStatus) setActionStatus("Business Impact Forecast 已刷新。", "good");
  } catch (error) {
    document.getElementById("businessImpactPanel").innerHTML = renderBusinessImpactPanel({ ok: false, status: getActionError(error), latest: null }, businessImpactFilter);
    if (showStatus) setActionStatus(`刷新 Business Impact 失败：${getActionError(error)}`, "bad");
  }
}

async function buildBusinessImpact(audit) {
  await runAction("构建 Business Impact Forecast", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/business-impact/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshBusinessImpact(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Business Impact 已构建：只使用真实 GSC 和导入的转化/value 证据；缺证据的机会会生成补证任务，不会编收入。");
}

async function refreshOutcomeValidation(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Outcome Validation...", "");
  try {
    const state = await fetchOutcomeValidation(audit.raw);
    document.getElementById("outcomeValidationPanel").innerHTML = renderOutcomeValidationPanel(state, outcomeValidationFilter);
    bindOutcomeValidationControls(state);
    if (showStatus) setActionStatus("Outcome Validation 已刷新。", "good");
  } catch (error) {
    document.getElementById("outcomeValidationPanel").innerHTML = renderOutcomeValidationPanel({ ok: false, status: getActionError(error), latest: null }, outcomeValidationFilter);
    if (showStatus) setActionStatus(`刷新 Outcome Validation 失败：${getActionError(error)}`, "bad");
  }
}

async function buildOutcomeValidation(audit) {
  await runAction("构建 Outcome Validation", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/outcome-validation/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshOutcomeValidation(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Outcome Validation 已构建：只用任务之后的新证据判断是否变好；没有后续 GSC/排名/转化/审计快照时只显示等待证据。");
}

async function refreshEntityBrand(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Entity/Brand SEO...", "");
  try {
    const state = await fetchEntityBrand(audit.raw);
    document.getElementById("entityBrandPanel").innerHTML = renderEntityBrandPanel(state);
    bindEntityBrandControls(state);
    if (showStatus) setActionStatus("Entity/Brand SEO 已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("entityBrandPanel").innerHTML = renderEntityBrandPanel(errorState);
    bindEntityBrandControls(errorState);
    if (showStatus) setActionStatus(`刷新 Entity/Brand SEO 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshLocalSeo(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Local SEO...", "");
  try {
    const state = await fetchLocalSeo(audit.raw);
    document.getElementById("localSeoPanel").innerHTML = renderLocalSeoPanel(state, localSeoFilter);
    bindLocalSeoControls(state);
    if (showStatus) setActionStatus("Local SEO 已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("localSeoPanel").innerHTML = renderLocalSeoPanel(errorState, localSeoFilter);
    bindLocalSeoControls(errorState);
    if (showStatus) setActionStatus(`刷新 Local SEO 失败：${getActionError(error)}`, "bad");
  }
}

async function buildLocalSeo(audit) {
  await runAction("构建 Local SEO", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/local-seo/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshLocalSeo(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Local SEO 已构建：只用真实配置或导入证据检查城市/服务区、NAP、LocalBusiness、城市页和本地 SERP；不会编 GBP、Reviews、Maps 或 map-pack 排名。");
}

async function refreshInternationalSeo(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 International SEO...", "");
  try {
    const state = await fetchInternationalSeo(audit.raw);
    document.getElementById("internationalSeoPanel").innerHTML = renderInternationalSeoPanel(state, internationalSeoFilter);
    bindInternationalSeoControls(state);
    if (showStatus) setActionStatus("International SEO 已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("internationalSeoPanel").innerHTML = renderInternationalSeoPanel(errorState, internationalSeoFilter);
    bindInternationalSeoControls(errorState);
    if (showStatus) setActionStatus(`刷新 International SEO 失败：${getActionError(error)}`, "bad");
  }
}

async function buildInternationalSeo(audit) {
  await runAction("构建 International SEO", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/international-seo/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshInternationalSeo(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "International SEO 已构建：只用本地 locale/profile/crawl/page audit/sitemap 证据生成多语言 SEO 任务，不会声称 Google-selected locale、收录或 geo-SERP 已改善。");
}

async function refreshSiteAudit(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Site Audit...", "");
  try {
    const [audits, renderSnapshots] = await Promise.all([
      fetchSiteAudits(audit.raw),
      fetchJavascriptRenderSnapshots(audit.raw)
    ]);
    if (!audits || audits.ok !== true) throw new Error(audits && (audits.error || audits.status) || "Site Audit 回读失败");
    latestSiteAuditState = audits;
    latestJavascriptRenderSnapshotState = renderSnapshots;
    document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel(audits, siteAuditFilter);
    bindSiteAuditFilters(audits);
    refreshTopScreenReaderSummary(audit);
    const latestTruth = audits.audits?.[0]?.renderingEvidenceTruth;
    const renderingState = latestTruth && ["available", "partial", "unavailable", "not_requested"].includes(latestTruth.evidenceStatus)
      ? latestTruth.evidenceStatus
      : "needs_data";
    if (showStatus) {
      const snapshotState = renderSnapshots && renderSnapshots.ok === true ? `${renderSnapshots.snapshots.length} 条逐页回执` : "逐页回读不可用";
      setActionStatus(`Site Audit 数据回读完成；JavaScript evidence=${renderingState}；${snapshotState}。这不是 Google 渲染或收录结论。`, renderingState === "available" ? "good" : renderingState === "unavailable" || renderingState === "needs_data" ? "bad" : "");
    }
    return { ok: true, state: "available", count: audits.audits.length, renderingState };
  } catch (error) {
    const message = getActionError(error);
    latestSiteAuditState = { ok: false, status: "unavailable", audits: [], error: message };
    latestJavascriptRenderSnapshotState = { ok: false, status: "unavailable", snapshots: [], error: message };
    document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel(latestSiteAuditState);
    refreshTopScreenReaderSummary(audit);
    if (showStatus) setActionStatus(`刷新 Site Audit 失败：${getActionError(error)}`, "bad");
    return { ok: false, state: "unavailable", error: message };
  }
}

function refreshTopScreenReaderSummary(audit) {
  const panel = document.getElementById("screenReaderSummary");
  if (!panel || !audit) return;
  panel.innerHTML = renderScreenReaderSummary(audit);
  bindScreenReaderSummaryControls(audit);
}

function bindSiteAuditFilters(siteAuditState) {
  const priority = document.getElementById("siteAuditPriorityFilter");
  const category = document.getElementById("siteAuditCategoryFilter");
  const pageSize = document.getElementById("siteAuditPageSize");
  if (!priority || !category || !pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSiteAuditFilter({
      priority: priority.value || "all",
      category: category.value || "all",
      pageSize: pageSize.value || "12",
      page: pageOverride
    });
  const rerender = () => {
    siteAuditFilter = readFilter(1);
    document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel(siteAuditState, siteAuditFilter);
    bindSiteAuditFilters(siteAuditState);
  };
  priority.addEventListener("change", rerender);
  category.addEventListener("change", rerender);
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-site-audit-page-prev]");
  const next = document.querySelector("[data-site-audit-page-next]");
  if (prev) prev.addEventListener("click", () => {
    siteAuditFilter = readFilter(Math.max(1, normalizeSiteAuditFilter(siteAuditFilter).page - 1));
    document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel(siteAuditState, siteAuditFilter);
    bindSiteAuditFilters(siteAuditState);
  });
  if (next) next.addEventListener("click", () => {
    siteAuditFilter = readFilter(normalizeSiteAuditFilter(siteAuditFilter).page + 1);
    document.getElementById("siteAuditPanel").innerHTML = renderSiteAuditPanel(siteAuditState, siteAuditFilter);
    bindSiteAuditFilters(siteAuditState);
  });
}

function bindUrlInspectionControls(state) {
  const pageSize = document.getElementById("urlInspectionPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const rerender = () => {
    urlInspectionFilter = readFilter(1);
    document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel(state, urlInspectionFilter);
    bindUrlInspectionControls(state);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-url-inspection-page-prev]");
  const next = document.querySelector("[data-url-inspection-page-next]");
  if (prev) prev.addEventListener("click", () => {
    urlInspectionFilter = readFilter(Math.max(1, normalizeSimplePageFilter(urlInspectionFilter, 12).page - 1));
    document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel(state, urlInspectionFilter);
    bindUrlInspectionControls(state);
  });
  if (next) next.addEventListener("click", () => {
    urlInspectionFilter = readFilter(normalizeSimplePageFilter(urlInspectionFilter, 12).page + 1);
    document.getElementById("urlInspectionPanel").innerHTML = renderUrlInspectionPanel(state, urlInspectionFilter);
    bindUrlInspectionControls(state);
  });
}

function bindSerpEvidenceControls(state) {
  const search = document.getElementById("serpEvidenceSearchFilter");
  const pageSize = document.getElementById("serpEvidencePageSize");
  if (!search || !pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSerpEvidenceFilter({
    query: search.value || "",
    pageSize: pageSize.value || "12",
    page: pageOverride
  });
  const rerender = () => {
    serpEvidenceFilter = readFilter(1);
    document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel(state, serpEvidenceFilter);
    bindSerpEvidenceControls(state);
  };
  search.addEventListener("input", rerender);
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-serp-evidence-page-prev]");
  const next = document.querySelector("[data-serp-evidence-page-next]");
  if (prev) prev.addEventListener("click", () => {
    serpEvidenceFilter = readFilter(Math.max(1, normalizeSerpEvidenceFilter(serpEvidenceFilter).page - 1));
    document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel(state, serpEvidenceFilter);
    bindSerpEvidenceControls(state);
  });
  if (next) next.addEventListener("click", () => {
    serpEvidenceFilter = readFilter(normalizeSerpEvidenceFilter(serpEvidenceFilter).page + 1);
    document.getElementById("serpEvidencePanel").innerHTML = renderSerpEvidencePanel(state, serpEvidenceFilter);
    bindSerpEvidenceControls(state);
  });
}

function bindUrlInventoryControls(state) {
  const pageSize = document.getElementById("urlInventoryPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const rerender = () => {
    urlInventoryFilter = readFilter(1);
    document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel(state, urlInventoryFilter);
    bindUrlInventoryControls(state);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-url-inventory-page-prev]");
  const next = document.querySelector("[data-url-inventory-page-next]");
  if (prev) prev.addEventListener("click", () => {
    urlInventoryFilter = readFilter(Math.max(1, normalizeSimplePageFilter(urlInventoryFilter, 12).page - 1));
    document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel(state, urlInventoryFilter);
    bindUrlInventoryControls(state);
  });
  if (next) next.addEventListener("click", () => {
    urlInventoryFilter = readFilter(normalizeSimplePageFilter(urlInventoryFilter, 12).page + 1);
    document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel(state, urlInventoryFilter);
    bindUrlInventoryControls(state);
  });
}

function bindSitemapDiagnosticsControls(state) {
  const pageSize = document.getElementById("sitemapDiagnosticsPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const rerender = () => {
    sitemapDiagnosticsFilter = readFilter(1);
    document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel(state, sitemapDiagnosticsFilter);
    bindSitemapDiagnosticsControls(state);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-sitemap-diagnostics-page-prev]");
  const next = document.querySelector("[data-sitemap-diagnostics-page-next]");
  if (prev) prev.addEventListener("click", () => {
    sitemapDiagnosticsFilter = readFilter(Math.max(1, normalizeSimplePageFilter(sitemapDiagnosticsFilter, 12).page - 1));
    document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel(state, sitemapDiagnosticsFilter);
    bindSitemapDiagnosticsControls(state);
  });
  if (next) next.addEventListener("click", () => {
    sitemapDiagnosticsFilter = readFilter(normalizeSimplePageFilter(sitemapDiagnosticsFilter, 12).page + 1);
    document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel(state, sitemapDiagnosticsFilter);
    bindSitemapDiagnosticsControls(state);
  });
}

function bindPositionTrackingControls(state) {
  const pageSize = document.getElementById("positionTrackingPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const rerender = () => {
    positionTrackingFilter = readFilter(1);
    document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel(state, positionTrackingFilter);
    bindPositionTrackingControls(state);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-position-tracking-page-prev]");
  const next = document.querySelector("[data-position-tracking-page-next]");
  if (prev) prev.addEventListener("click", () => {
    positionTrackingFilter = readFilter(Math.max(1, normalizeSimplePageFilter(positionTrackingFilter, 12).page - 1));
    document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel(state, positionTrackingFilter);
    bindPositionTrackingControls(state);
  });
  if (next) next.addEventListener("click", () => {
    positionTrackingFilter = readFilter(normalizeSimplePageFilter(positionTrackingFilter, 12).page + 1);
    document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel(state, positionTrackingFilter);
    bindPositionTrackingControls(state);
  });
}

function bindOnPageIdeasControls(state) {
  const pageSize = document.getElementById("onPageIdeasPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const rerender = () => {
    onPageIdeasFilter = readFilter(1);
    document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel(state, onPageIdeasFilter);
    bindOnPageIdeasControls(state);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-on-page-ideas-page-prev]");
  const next = document.querySelector("[data-on-page-ideas-page-next]");
  if (prev) prev.addEventListener("click", () => {
    onPageIdeasFilter = readFilter(Math.max(1, normalizeSimplePageFilter(onPageIdeasFilter, 12).page - 1));
    document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel(state, onPageIdeasFilter);
    bindOnPageIdeasControls(state);
  });
  if (next) next.addEventListener("click", () => {
    onPageIdeasFilter = readFilter(normalizeSimplePageFilter(onPageIdeasFilter, 12).page + 1);
    document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel(state, onPageIdeasFilter);
    bindOnPageIdeasControls(state);
  });
}

function bindPaginatedPanelControls(options) {
  const pageSize = document.getElementById(options.pageSizeId);
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const render = () => {
    document.getElementById(options.panelId).innerHTML = options.renderPanel(options.state, options.getFilter());
    bindPaginatedPanelControls(options);
    if (typeof options.afterRender === "function") options.afterRender();
  };
  pageSize.addEventListener("change", () => {
    options.setFilter(readFilter(1));
    render();
  });
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (prev) prev.addEventListener("click", () => {
    options.setFilter(readFilter(Math.max(1, normalizeSimplePageFilter(options.getFilter(), 12).page - 1)));
    render();
  });
  if (next) next.addEventListener("click", () => {
    options.setFilter(readFilter(normalizeSimplePageFilter(options.getFilter(), 12).page + 1));
    render();
  });
}

function bindKeywordIntelligenceControls(state) {
  bindPaginatedPanelControls({
    panelId: "keywordIntelligencePanel",
    pageSizeId: "keywordIntelligencePageSize",
    prevSelector: "[data-keyword-intelligence-page-prev]",
    nextSelector: "[data-keyword-intelligence-page-next]",
    state,
    getFilter: () => keywordIntelligenceFilter,
    setFilter: (filter) => { keywordIntelligenceFilter = filter; },
    renderPanel: renderKeywordIntelligencePanel
  });
}

function bindPrdCoverageControls(state, audit) {
  const createTasksBtn = document.querySelector("[data-create-prd-coverage-tasks]");
  if (createTasksBtn) createTasksBtn.addEventListener("click", () => createPrdCoverageTasks(audit));
  const attachProofBtn = document.querySelector("[data-attach-prd-verifier-proof]");
  if (attachProofBtn) attachProofBtn.addEventListener("click", () => attachPrdVerifierProof(audit));
  const attachExternalBoundaryBtn = document.querySelector("[data-attach-prd-external-boundary-proof]");
  if (attachExternalBoundaryBtn) attachExternalBoundaryBtn.addEventListener("click", () => attachPrdExternalBoundaryProof(audit));
  bindPrdCoverageListControls(state, audit, {
    pageSizeId: "prdCoverageActionPageSize",
    prevSelector: "[data-prd-coverage-action-page-prev]",
    nextSelector: "[data-prd-coverage-action-page-next]",
    getPage: (filter) => filter.actionPage,
    setPage: (filter, page) => ({ ...filter, actionPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, actionPage: 1, actionPageSize: pageSize })
  });
  bindPrdCoverageListControls(state, audit, {
    pageSizeId: "prdCoverageClosedPageSize",
    prevSelector: "[data-prd-coverage-closed-page-prev]",
    nextSelector: "[data-prd-coverage-closed-page-next]",
    getPage: (filter) => filter.closedPage,
    setPage: (filter, page) => ({ ...filter, closedPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, closedPage: 1, closedPageSize: pageSize })
  });
}

function bindPrdCoverageListControls(state, audit, options) {
  const pageSize = document.getElementById(options.pageSizeId);
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (!pageSize && !prev && !next) return;
  const rerender = () => {
    const panel = document.getElementById("prdCoveragePanel");
    if (!panel) return;
    panel.innerHTML = renderPrdCoveragePanel(state, prdCoverageFilter);
    bindPrdCoverageControls(state, audit);
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    prdCoverageFilter = options.setPageSize(normalizePrdCoverageFilter(prdCoverageFilter), pageSize.value || "12");
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    const current = normalizePrdCoverageFilter(prdCoverageFilter);
    prdCoverageFilter = options.setPage(current, Math.max(1, options.getPage(current) - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    const current = normalizePrdCoverageFilter(prdCoverageFilter);
    prdCoverageFilter = options.setPage(current, options.getPage(current) + 1);
    rerender();
  });
}

function bindBacklinkIntelligenceControls(state) {
  bindPaginatedPanelControls({
    panelId: "backlinkIntelligencePanel",
    pageSizeId: "backlinkIntelligencePageSize",
    prevSelector: "[data-backlink-intelligence-page-prev]",
    nextSelector: "[data-backlink-intelligence-page-next]",
    state,
    getFilter: () => backlinkIntelligenceFilter,
    setFilter: (filter) => { backlinkIntelligenceFilter = filter; },
    renderPanel: renderBacklinkIntelligencePanel
  });
}

function bindAiVisibilityIntelligenceControls(state) {
  bindPaginatedPanelControls({
    panelId: "aiVisibilityIntelligencePanel",
    pageSizeId: "aiVisibilityIntelligencePageSize",
    prevSelector: "[data-ai-visibility-intelligence-page-prev]",
    nextSelector: "[data-ai-visibility-intelligence-page-next]",
    state,
    getFilter: () => aiVisibilityIntelligenceFilter,
    setFilter: (filter) => { aiVisibilityIntelligenceFilter = filter; },
    renderPanel: renderAiVisibilityIntelligencePanel
  });
}

function bindConversionControls(state) {
  bindPaginatedPanelControls({
    panelId: "conversionPanel",
    pageSizeId: "conversionPageSize",
    prevSelector: "[data-conversion-page-prev]",
    nextSelector: "[data-conversion-page-next]",
    state,
    getFilter: () => conversionFilter,
    setFilter: (filter) => { conversionFilter = filter; },
    renderPanel: renderConversionPanel
  });
}

function bindLogAnalysisControls(state) {
  bindPaginatedPanelControls({
    panelId: "logAnalysisPanel",
    pageSizeId: "logAnalysisPageSize",
    prevSelector: "[data-log-analysis-page-prev]",
    nextSelector: "[data-log-analysis-page-next]",
    state,
    getFilter: () => logAnalysisFilter,
    setFilter: (filter) => { logAnalysisFilter = filter; },
    renderPanel: renderLogAnalysisPanel
  });
}

function bindTrafficControls(audit) {
  bindTrafficListControls(audit, {
    pageSizeId: "pageQueryPageSize",
    prevSelector: "[data-page-query-page-prev]",
    nextSelector: "[data-page-query-page-next]",
    getPage: (filter) => filter.pageQueryPage,
    setPage: (filter, page) => ({ ...filter, pageQueryPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, pageQueryPage: 1, pageQueryPageSize: pageSize })
  });
  bindTrafficListControls(audit, {
    pageSizeId: "siteQueryPageSize",
    prevSelector: "[data-site-query-page-prev]",
    nextSelector: "[data-site-query-page-next]",
    getPage: (filter) => filter.siteQueryPage,
    setPage: (filter, page) => ({ ...filter, siteQueryPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, siteQueryPage: 1, siteQueryPageSize: pageSize })
  });
  bindTrafficListControls(audit, {
    pageSizeId: "sitePagePageSize",
    prevSelector: "[data-site-page-page-prev]",
    nextSelector: "[data-site-page-page-next]",
    getPage: (filter) => filter.sitePagePage,
    setPage: (filter, page) => ({ ...filter, sitePagePage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, sitePagePage: 1, sitePagePageSize: pageSize })
  });
  bindTrafficListControls(audit, {
    pageSizeId: "estimateKeywordPageSize",
    prevSelector: "[data-estimate-keyword-page-prev]",
    nextSelector: "[data-estimate-keyword-page-next]",
    getPage: (filter) => filter.estimateKeywordPage,
    setPage: (filter, page) => ({ ...filter, estimateKeywordPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, estimateKeywordPage: 1, estimateKeywordPageSize: pageSize })
  });
  bindTrafficInsightsControls(audit);
  bindGscGuideButtons(audit);
}

function bindTrafficInsightsControls(audit) {
  const pageSize = document.getElementById("trafficInsightsPageSize");
  const prev = document.querySelector("[data-traffic-insights-page-prev]");
  const next = document.querySelector("[data-traffic-insights-page-next]");
  if (!pageSize && !prev && !next) return;
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize ? pageSize.value || "12" : trafficInsightsFilter.pageSize || 12,
    page: pageOverride
  }, 12);
  const rerender = () => {
    const panel = document.getElementById("trafficPanel");
    if (!panel) return;
    panel.innerHTML = renderTrafficPanel(audit, trafficFilter, trafficInsightsFilter);
    bindTrafficControls(audit);
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    trafficInsightsFilter = readFilter(1);
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    trafficInsightsFilter = readFilter(Math.max(1, normalizeSimplePageFilter(trafficInsightsFilter, 12).page - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    trafficInsightsFilter = readFilter(normalizeSimplePageFilter(trafficInsightsFilter, 12).page + 1);
    rerender();
  });
}

function bindGeoObservationControls(audit) {
  bindPaginatedPanelControls({
    panelId: "geoPanel",
    pageSizeId: "geoObservationPageSize",
    prevSelector: "[data-geo-observation-page-prev]",
    nextSelector: "[data-geo-observation-page-next]",
    state: audit,
    getFilter: () => geoObservationFilter,
    setFilter: (filter) => { geoObservationFilter = filter; },
    renderPanel: renderGeoPanel
  });
}

function bindTrafficListControls(audit, options) {
  const pageSize = document.getElementById(options.pageSizeId);
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (!pageSize && !prev && !next) return;
  const rerender = () => {
    const panel = document.getElementById("trafficPanel");
    if (!panel) return;
    panel.innerHTML = renderTrafficPanel(audit, trafficFilter, trafficInsightsFilter);
    bindTrafficControls(audit);
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    trafficFilter = options.setPageSize(normalizeTrafficFilter(trafficFilter), pageSize.value || "12");
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    const current = normalizeTrafficFilter(trafficFilter);
    trafficFilter = options.setPage(current, Math.max(1, options.getPage(current) - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    const current = normalizeTrafficFilter(trafficFilter);
    trafficFilter = options.setPage(current, options.getPage(current) + 1);
    rerender();
  });
}

function bindCompetitorControls(state, audit) {
  bindCompetitorListControls(state, audit, {
    pageSizeId: "competitorPatternPageSize",
    prevSelector: "[data-competitor-pattern-page-prev]",
    nextSelector: "[data-competitor-pattern-page-next]",
    getPage: (filter) => filter.patternPage,
    setPage: (filter, page) => ({ ...filter, patternPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, patternPage: 1, patternPageSize: pageSize })
  });
  bindCompetitorListControls(state, audit, {
    pageSizeId: "competitorPagePageSize",
    prevSelector: "[data-competitor-page-page-prev]",
    nextSelector: "[data-competitor-page-page-next]",
    getPage: (filter) => filter.pagePage,
    setPage: (filter, page) => ({ ...filter, pagePage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, pagePage: 1, pagePageSize: pageSize })
  });
  bindCompetitorListControls(state, audit, {
    pageSizeId: "competitorMissingPageSize",
    prevSelector: "[data-competitor-missing-page-prev]",
    nextSelector: "[data-competitor-missing-page-next]",
    getPage: (filter) => filter.missingPage,
    setPage: (filter, page) => ({ ...filter, missingPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, missingPage: 1, missingPageSize: pageSize })
  });
  bindCompetitorListControls(state, audit, {
    pageSizeId: "competitorWeakPageSize",
    prevSelector: "[data-competitor-weak-page-prev]",
    nextSelector: "[data-competitor-weak-page-next]",
    getPage: (filter) => filter.weakPage,
    setPage: (filter, page) => ({ ...filter, weakPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, weakPage: 1, weakPageSize: pageSize })
  });
  bindCompetitorEvidenceButton(state, audit);
}

function bindCompetitorListControls(state, audit, options) {
  const pageSize = document.getElementById(options.pageSizeId);
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (!pageSize && !prev && !next) return;
  const rerender = () => {
    const panel = document.getElementById("competitorPanel");
    if (!panel) return;
    panel.innerHTML = renderCompetitorPanel(state, competitorFilter);
    bindCompetitorControls(state, audit);
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    competitorFilter = options.setPageSize(normalizeCompetitorFilter(competitorFilter), pageSize.value || "12");
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    const current = normalizeCompetitorFilter(competitorFilter);
    competitorFilter = options.setPage(current, Math.max(1, options.getPage(current) - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    const current = normalizeCompetitorFilter(competitorFilter);
    competitorFilter = options.setPage(current, options.getPage(current) + 1);
    rerender();
  });
}

function bindInternalLinkGraphControls(state) {
  const recSize = document.getElementById("internalLinkRecommendationsPageSize");
  const weakSize = document.getElementById("internalLinkWeakPageSize");
  if (!recSize || !weakSize) return;
  const readFilter = (overrides = {}) => normalizeInternalLinkGraphFilter({
    recommendationsPage: overrides.recommendationsPage || internalLinkGraphFilter.recommendationsPage || 1,
    recommendationsPageSize: recSize.value || internalLinkGraphFilter.recommendationsPageSize || 12,
    weakPage: overrides.weakPage || internalLinkGraphFilter.weakPage || 1,
    weakPageSize: weakSize.value || internalLinkGraphFilter.weakPageSize || 12
  });
  const rerender = () => {
    document.getElementById("internalLinkGraphPanel").innerHTML = renderInternalLinkGraphPanel(state, internalLinkGraphFilter);
    bindInternalLinkGraphControls(state);
  };
  recSize.addEventListener("change", () => {
    internalLinkGraphFilter = readFilter({ recommendationsPage: 1 });
    rerender();
  });
  weakSize.addEventListener("change", () => {
    internalLinkGraphFilter = readFilter({ weakPage: 1 });
    rerender();
  });
  const recPrev = document.querySelector("[data-internal-link-recommendations-page-prev]");
  const recNext = document.querySelector("[data-internal-link-recommendations-page-next]");
  const weakPrev = document.querySelector("[data-internal-link-weak-page-prev]");
  const weakNext = document.querySelector("[data-internal-link-weak-page-next]");
  if (recPrev) recPrev.addEventListener("click", () => {
    const current = normalizeInternalLinkGraphFilter(internalLinkGraphFilter);
    internalLinkGraphFilter = readFilter({ recommendationsPage: Math.max(1, current.recommendationsPage - 1) });
    rerender();
  });
  if (recNext) recNext.addEventListener("click", () => {
    const current = normalizeInternalLinkGraphFilter(internalLinkGraphFilter);
    internalLinkGraphFilter = readFilter({ recommendationsPage: current.recommendationsPage + 1 });
    rerender();
  });
  if (weakPrev) weakPrev.addEventListener("click", () => {
    const current = normalizeInternalLinkGraphFilter(internalLinkGraphFilter);
    internalLinkGraphFilter = readFilter({ weakPage: Math.max(1, current.weakPage - 1) });
    rerender();
  });
  if (weakNext) weakNext.addEventListener("click", () => {
    const current = normalizeInternalLinkGraphFilter(internalLinkGraphFilter);
    internalLinkGraphFilter = readFilter({ weakPage: current.weakPage + 1 });
    rerender();
  });
}

function bindPageSpeedControls(state) {
  bindPaginatedPanelControls({
    panelId: "pageSpeedPanel",
    pageSizeId: "pageSpeedPageSize",
    prevSelector: "[data-pagespeed-page-prev]",
    nextSelector: "[data-pagespeed-page-next]",
    state,
    getFilter: () => pageSpeedFilter,
    setFilter: (filter) => { pageSpeedFilter = filter; },
    renderPanel: renderPageSpeedPanel
  });
}

function bindAuthorityControls(state) {
  bindAuthorityListControls(state, {
    pageSizeId: "authorityRiskPageSize",
    prevSelector: "[data-authority-risk-page-prev]",
    nextSelector: "[data-authority-risk-page-next]",
    getPage: (filter) => filter.riskPage,
    setPage: (filter, page) => ({ ...filter, riskPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, riskPage: 1, riskPageSize: pageSize })
  });
  bindAuthorityListControls(state, {
    pageSizeId: "authorityOpportunityPageSize",
    prevSelector: "[data-authority-opportunity-page-prev]",
    nextSelector: "[data-authority-opportunity-page-next]",
    getPage: (filter) => filter.opportunityPage,
    setPage: (filter, page) => ({ ...filter, opportunityPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, opportunityPage: 1, opportunityPageSize: pageSize })
  });
  bindAuthorityListControls(state, {
    pageSizeId: "authorityPromptPageSize",
    prevSelector: "[data-authority-prompt-page-prev]",
    nextSelector: "[data-authority-prompt-page-next]",
    getPage: (filter) => filter.promptPage,
    setPage: (filter, page) => ({ ...filter, promptPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, promptPage: 1, promptPageSize: pageSize })
  });
}

function bindAuthorityListControls(state, options) {
  const pageSize = document.getElementById(options.pageSizeId);
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (!pageSize && !prev && !next) return;
  const rerender = () => {
    const panel = document.getElementById("authorityPanel");
    if (!panel) return;
    panel.innerHTML = renderAuthorityPanel(state, authorityFilter);
    bindAuthorityControls(state);
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    authorityFilter = options.setPageSize(normalizeAuthorityFilter(authorityFilter), pageSize.value || "12");
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    const current = normalizeAuthorityFilter(authorityFilter);
    authorityFilter = options.setPage(current, Math.max(1, options.getPage(current) - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    const current = normalizeAuthorityFilter(authorityFilter);
    authorityFilter = options.setPage(current, options.getPage(current) + 1);
    rerender();
  });
}

function bindQualityControls(state) {
  bindPaginatedPanelControls({
    panelId: "qualityPanel",
    pageSizeId: "qualityPageSize",
    prevSelector: "[data-quality-page-prev]",
    nextSelector: "[data-quality-page-next]",
    state,
    getFilter: () => qualityFilter,
    setFilter: (filter) => { qualityFilter = filter; },
    renderPanel: renderQualityPanel
  });
}

function bindBusinessImpactControls(state) {
  bindPaginatedPanelControls({
    panelId: "businessImpactPanel",
    pageSizeId: "businessImpactPageSize",
    prevSelector: "[data-business-impact-page-prev]",
    nextSelector: "[data-business-impact-page-next]",
    state,
    getFilter: () => businessImpactFilter,
    setFilter: (filter) => { businessImpactFilter = filter; },
    renderPanel: renderBusinessImpactPanel
  });
}

function bindImpactEffortControls(state) {
  bindPaginatedPanelControls({
    panelId: "impactEffortPanel",
    pageSizeId: "impactEffortPageSize",
    prevSelector: "[data-impact-effort-page-prev]",
    nextSelector: "[data-impact-effort-page-next]",
    state,
    getFilter: () => impactEffortFilter,
    setFilter: (filter) => { impactEffortFilter = filter; },
    renderPanel: renderImpactEffortPanel
  });
}

function bindOutcomeValidationControls(state) {
  bindPaginatedPanelControls({
    panelId: "outcomeValidationPanel",
    pageSizeId: "outcomeValidationPageSize",
    prevSelector: "[data-outcome-validation-page-prev]",
    nextSelector: "[data-outcome-validation-page-next]",
    state,
    getFilter: () => outcomeValidationFilter,
    setFilter: (filter) => { outcomeValidationFilter = filter; },
    renderPanel: renderOutcomeValidationPanel
  });
}

function bindKeywordStructureControls(state) {
  bindPaginatedPanelControls({
    panelId: "keywordStructurePanel",
    pageSizeId: "keywordStructurePageSize",
    prevSelector: "[data-keyword-structure-page-prev]",
    nextSelector: "[data-keyword-structure-page-next]",
    state,
    getFilter: () => keywordStructureFilter,
    setFilter: (filter) => { keywordStructureFilter = filter; },
    renderPanel: renderKeywordStructurePanel
  });
}

function bindVerificationCenterControls(state) {
  bindPaginatedPanelControls({
    panelId: "verificationPanel",
    pageSizeId: "verificationCenterPageSize",
    prevSelector: "[data-verification-center-page-prev]",
    nextSelector: "[data-verification-center-page-next]",
    state,
    getFilter: () => verificationCenterFilter,
    setFilter: (filter) => { verificationCenterFilter = filter; },
    renderPanel: renderVerificationPanel
  });
}

function bindSiteProfilePanelControls(state, audit) {
  bindSiteProfileCopyButton(state, audit);
  bindPaginatedPanelControls({
    panelId: "siteProfilePanel",
    pageSizeId: "siteProfilePageSize",
    prevSelector: "[data-site-profile-page-prev]",
    nextSelector: "[data-site-profile-page-next]",
    state,
    getFilter: () => siteProfileFilter,
    setFilter: (filter) => { siteProfileFilter = filter; },
    renderPanel: (nextState, filter) => renderSiteProfilePanel(nextState, audit, filter),
    afterRender: () => bindSiteProfileCopyButton(state, audit)
  });
}

function bindJobPanelControls(state, audit) {
  bindJobButtons(audit);
  bindPaginatedPanelControls({
    panelId: "jobPanel",
    pageSizeId: "jobPageSize",
    prevSelector: "[data-job-page-prev]",
    nextSelector: "[data-job-page-next]",
    state,
    getFilter: () => jobFilter,
    setFilter: (filter) => { jobFilter = filter; },
    renderPanel: renderJobPanel,
    afterRender: () => bindJobButtons(audit)
  });
}

function bindChangeLogControls(state) {
  bindPaginatedPanelControls({
    panelId: "changeLogPanel",
    pageSizeId: "changeLogPageSize",
    prevSelector: "[data-change-log-page-prev]",
    nextSelector: "[data-change-log-page-next]",
    state,
    getFilter: () => changeLogFilter,
    setFilter: (filter) => { changeLogFilter = filter; },
    renderPanel: renderChangeLogPanel
  });
}

function bindAgentReviewControls(state) {
  bindPaginatedPanelControls({
    panelId: "agentReviewPanel",
    pageSizeId: "agentReviewPageSize",
    prevSelector: "[data-agent-review-page-prev]",
    nextSelector: "[data-agent-review-page-next]",
    state,
    getFilter: () => agentReviewFilter,
    setFilter: (filter) => { agentReviewFilter = filter; },
    renderPanel: renderAgentReviewPanel
  });
}

function bindEntityBrandControls(state) {
  bindPaginatedPanelControls({
    panelId: "entityBrandPanel",
    pageSizeId: "entityBrandPageSize",
    prevSelector: "[data-entity-brand-page-prev]",
    nextSelector: "[data-entity-brand-page-next]",
    state,
    getFilter: () => entityBrandFilter,
    setFilter: (filter) => { entityBrandFilter = filter; },
    renderPanel: renderEntityBrandPanel
  });
}

function bindLocalSeoControls(state) {
  bindPaginatedPanelControls({
    panelId: "localSeoPanel",
    pageSizeId: "localSeoPageSize",
    prevSelector: "[data-local-seo-page-prev]",
    nextSelector: "[data-local-seo-page-next]",
    state,
    getFilter: () => localSeoFilter,
    setFilter: (filter) => { localSeoFilter = filter; },
    renderPanel: renderLocalSeoPanel
  });
}

function bindInternationalSeoControls(state) {
  bindPaginatedPanelControls({
    panelId: "internationalSeoPanel",
    pageSizeId: "internationalSeoPageSize",
    prevSelector: "[data-international-seo-page-prev]",
    nextSelector: "[data-international-seo-page-next]",
    state,
    getFilter: () => internationalSeoFilter,
    setFilter: (filter) => { internationalSeoFilter = filter; },
    renderPanel: renderInternationalSeoPanel
  });
}

function bindDecayFreshnessControls(state) {
  bindPaginatedPanelControls({
    panelId: "decayFreshnessPanel",
    pageSizeId: "decayFreshnessPageSize",
    prevSelector: "[data-decay-freshness-page-prev]",
    nextSelector: "[data-decay-freshness-page-next]",
    state,
    getFilter: () => decayFreshnessFilter,
    setFilter: (filter) => { decayFreshnessFilter = filter; },
    renderPanel: renderDecayFreshnessPanel
  });
}

function bindFrameworkTemplateControls(state) {
  bindPaginatedPanelControls({
    panelId: "frameworkTemplatePanel",
    pageSizeId: "frameworkTemplatePageSize",
    prevSelector: "[data-framework-template-page-prev]",
    nextSelector: "[data-framework-template-page-next]",
    state,
    getFilter: () => frameworkTemplateFilter,
    setFilter: (filter) => { frameworkTemplateFilter = filter; },
    renderPanel: renderFrameworkTemplatePanel
  });
}

function bindSemrushImportControls(state) {
  bindPaginatedPanelControls({
    panelId: "semrushImportPanel",
    pageSizeId: "semrushImportPageSize",
    prevSelector: "[data-semrush-import-page-prev]",
    nextSelector: "[data-semrush-import-page-next]",
    state,
    getFilter: () => semrushImportFilter,
    setFilter: (filter) => { semrushImportFilter = filter; },
    renderPanel: renderSemrushImportPanel
  });
}

function bindAlertPanelControls(state, audit) {
  const pageSize = document.getElementById("alertPageSize");
  if (!pageSize) {
    bindAlertActionButtons(audit);
    return;
  }
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize.value || "12",
    page: pageOverride
  }, 12);
  const render = () => {
    document.getElementById("alertPanel").innerHTML = renderAlertPanel(state, alertFilter);
    bindAlertPanelControls(state, audit);
  };
  pageSize.addEventListener("change", () => {
    alertFilter = readFilter(1);
    activeAlertResolveFormId = "";
    render();
  });
  const prev = document.querySelector("[data-alert-page-prev]");
  const next = document.querySelector("[data-alert-page-next]");
  if (prev) prev.addEventListener("click", () => {
    alertFilter = readFilter(Math.max(1, normalizeSimplePageFilter(alertFilter, 12).page - 1));
    activeAlertResolveFormId = "";
    render();
  });
  if (next) next.addEventListener("click", () => {
    alertFilter = readFilter(normalizeSimplePageFilter(alertFilter, 12).page + 1);
    activeAlertResolveFormId = "";
    render();
  });
  bindAlertActionButtons(audit);
}

function renderPanelPaginationControls(idPrefix, dataPrefix, label, activeFilter, totalRows, currentPage, totalPages, note) {
  return `
    <div class="task-filter-row">
      <label>
        <span>Rows</span>
        <select class="toolbar-select" id="${escapeAttr(idPrefix)}PageSize" aria-label="${escapeAttr(label)} 每页数量">
          ${renderTaskFilterOptions(["12", "25", "50", "100"], String(activeFilter.pageSize), (value) => value)}
        </select>
      </label>
    </div>
    <div class="toolbar compact-toolbar">
      <button type="button" data-${escapeAttr(dataPrefix)}-page-prev="true"${currentPage <= 1 ? " disabled" : ""}>上一页</button>
      <button type="button" data-${escapeAttr(dataPrefix)}-page-next="true"${currentPage >= totalPages ? " disabled" : ""}>下一页</button>
    </div>
    <div class="audit-result-note">${escapeHtml(`${note} 共 ${totalRows} 行，第 ${currentPage} / ${totalPages} 页。`)}</div>
  `;
}

function copySemrushTemplate() {
  const kind = document.getElementById("semrushKindSelect").value;
  const templates = {
    keyword_overview: "Keyword,Volume,KD,Intent,CPC,Trend,SERP Features\nsearch keyword,,,,,,",
    keyword_magic: "Keyword,Volume,KD,Intent,CPC,Com.,Results,Trend,Group\nsearch keyword,,,,,,,",
    keyword_gap: "Keyword,Volume,KD,Intent,My Position,My URL,Competitor,Competitor Position,Competitor URL\nsearch keyword,,,,,,,,",
    position_tracking: "Keyword,Position,Previous,Difference,URL,SERP Features\nsearch keyword,,,,,",
    on_page_ideas: "Page,Idea Type,Idea,Priority,Difficulty\nhttps://example.com/page,,,,",
    backlink_analytics: "Source URL,Target URL,Anchor,Authority,First Seen,Last Seen,Action\nhttps://source.example/page,https://example.com/page,,,,,",
    backlink_audit: "Source URL,Target URL,Anchor,Toxic Score,Category,Action\nhttps://source.example/page,https://example.com/page,,,,",
    ai_visibility: "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Brand Position,Competitors Mentioned,Citation URLs,Answer Accuracy,Notes\nyour prompt,,,,,,,,,,,,,,,"
  };
  return runAction("复制 Semrush CSV 模板", () => copyText(templates[kind] || templates.keyword_magic), `已复制 ${kind} 空模板。空值不是 0，请只粘贴你合法导出的 Semrush/Ahrefs 数据。`);
}

function copySiteAuditTemplate() {
  const template = "URL,Status Code,Title,Meta Description,Canonical,Canonical Count,Meta Robots,H1,H1 Count,Word Count,Inlinks,In Sitemap,Crawl Depth,Images,Images Missing Alt,Images Missing Size,Schema Count,Structured Data Errors,Mixed Content Count\nhttps://example.com/page,,,,,,,,,,,,,,,,,,";
  return runAction("复制 Site Audit CSV 模板", () => copyText(template), "已复制 Site Audit CSV 空模板。空值不是 0，请只填爬虫或 Site Audit 真实导出。");
}

function normalizeSiteAuditCsvRow(row) {
  const get = (...keys) => {
    for (const key of keys) {
      if (row[key] != null && row[key] !== "") return row[key];
      const normalized = key.toLowerCase().replace(/[^a-z0-9]+/g, "");
      const found = Object.keys(row).find((candidate) => candidate.toLowerCase().replace(/[^a-z0-9]+/g, "") === normalized);
      if (found && row[found] !== "") return row[found];
    }
    return "";
  };
  return {
    url: get("url", "address"),
    statusCode: numericCellOrBlank(get("statusCode", "status", "status code", "http status")),
    title: get("title"),
    description: get("description", "meta description", "metaDescription"),
    canonical: get("canonical"),
    canonicalCount: numericCellOrBlank(get("canonicalCount", "canonical count", "canonicals")),
    robots: get("robots", "meta robots", "metaRobots"),
    h1: get("h1", "h1 text"),
    h1Count: numericCellOrBlank(get("h1Count", "h1 count")),
    wordCount: numericCellOrBlank(get("wordCount", "word count", "words")),
    inlinks: numericCellOrBlank(get("inlinks", "internal inlinks")),
    inSitemap: get("inSitemap", "in sitemap", "sitemap"),
    depth: numericCellOrBlank(get("depth", "crawl depth")),
    imageCount: numericCellOrBlank(get("imageCount", "images", "total images")),
    missingAlt: numericCellOrBlank(get("missingAlt", "missing alt", "images missing alt")),
    missingImageSize: numericCellOrBlank(get("missingImageSize", "missing image size", "images missing size")),
    schemaCount: numericCellOrBlank(get("schemaCount", "schema count", "structured data count")),
    invalidSchemaCount: numericCellOrBlank(get("invalidSchemaCount", "invalid schema count", "structured data errors")),
    mixedContentCount: numericCellOrBlank(get("mixedContentCount", "mixed content count", "http resources"))
  };
}

function isPlaceholderSiteAuditRow(row) {
  return placeholderUrl(row.url)
    && !hasAnyEvidence(row, ["statusCode", "title", "description", "canonical", "canonicalCount", "robots", "h1", "h1Count", "wordCount", "inlinks", "inSitemap", "depth", "imageCount", "missingAlt", "missingImageSize", "schemaCount", "invalidSchemaCount", "mixedContentCount"]);
}

async function refreshWorkbenchMatrix(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新关键词矩阵...", "");
  try {
    const [matrix, briefs] = await Promise.all([
      fetchKeywordMatrix(audit.raw),
      fetchContentBriefs(audit.raw)
    ]);
    document.getElementById("matrixPanel").innerHTML = renderMatrixPanel(matrix, keywordMatrixFilter);
    bindKeywordMatrixFilters(matrix);
    document.getElementById("briefPanel").innerHTML = renderBriefPanel(briefs, briefFilter);
    bindBriefPanelControls(briefs);
    if (showStatus) setActionStatus("关键词矩阵已刷新。", "good");
  } catch (error) {
    document.getElementById("matrixPanel").innerHTML = renderMatrixPanel({ status: getActionError(error) });
    if (showStatus) setActionStatus(`刷新矩阵失败：${getActionError(error)}`, "bad");
  }
}

async function refreshKeywordStructureMap(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新结构词地图...", "");
  try {
    const state = await fetchKeywordStructureMap(audit.raw);
    document.getElementById("keywordStructurePanel").innerHTML = renderKeywordStructurePanel(state, keywordStructureFilter);
    bindKeywordStructureControls(state);
    if (showStatus) setActionStatus("结构词地图已刷新。", "good");
  } catch (error) {
    document.getElementById("keywordStructurePanel").innerHTML = renderKeywordStructurePanel({ status: getActionError(error) }, keywordStructureFilter);
    if (showStatus) setActionStatus(`刷新结构词地图失败：${getActionError(error)}`, "bad");
  }
}

async function buildUrlInventory(audit) {
  await runAction("构建 URL Inventory", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/url-inventory/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.raw.url), site: audit.raw.host || safeHostname(audit.raw.url) })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshUrlInventory(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "URL Inventory 已构建：已把 Site Audit / URL Inspection 证据合并成 URL 台账，并生成需要 proof 的任务。");
}

async function refreshUrlInventory(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 URL Inventory...", "");
  try {
    const state = await fetchUrlInventory(audit.raw);
    document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel(state, urlInventoryFilter);
    bindUrlInventoryControls(state);
    if (showStatus) setActionStatus("URL Inventory 已刷新。", "good");
  } catch (error) {
    document.getElementById("urlInventoryPanel").innerHTML = renderUrlInventoryPanel({ status: getActionError(error) }, urlInventoryFilter);
    if (showStatus) setActionStatus(`刷新 URL Inventory 失败：${getActionError(error)}`, "bad");
  }
}

async function buildSitemapDiagnostics(audit) {
  await runAction("构建 Sitemap Diagnostics", async () => {
    const raw = audit.raw || {};
    const res = await fetchWithTimeout(`${workbenchApiBase()}/sitemap-diagnostics/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: raw.host || safeHostname(raw.url),
        site: raw.host || safeHostname(raw.url),
        origin: raw.origin || audit.origin || "",
        url: raw.url || audit.url || "",
        sitemapUrls: raw.external && raw.external.robots && raw.external.robots.sitemapUrls && raw.external.robots.sitemapUrls.length
          ? raw.external.robots.sitemapUrls
          : [`${raw.origin || audit.origin}/sitemap.xml`]
      })
    }, 10000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshSitemapDiagnostics(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "Sitemap Diagnostics 已构建：公开 sitemap XML 已和本地 crawl/URL Inventory 证据合并，任务仍需要 proof。");
}

async function refreshSitemapDiagnostics(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Sitemap Diagnostics...", "");
  try {
    const state = await fetchSitemapDiagnostics(audit.raw);
    document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel(state, sitemapDiagnosticsFilter);
    bindSitemapDiagnosticsControls(state);
    if (showStatus) setActionStatus("Sitemap Diagnostics 已刷新。", "good");
  } catch (error) {
    document.getElementById("sitemapDiagnosticsPanel").innerHTML = renderSitemapDiagnosticsPanel({ status: getActionError(error) }, sitemapDiagnosticsFilter);
    if (showStatus) setActionStatus(`刷新 Sitemap Diagnostics 失败：${getActionError(error)}`, "bad");
  }
}

function bindKeywordMatrixFilters(matrixState) {
  const action = document.getElementById("matrixActionFilter");
  const intent = document.getElementById("matrixIntentFilter");
  const minVolume = document.getElementById("matrixMinVolumeFilter");
  const maxKd = document.getElementById("matrixMaxKdFilter");
  const include = document.getElementById("matrixIncludeFilter");
  const exclude = document.getElementById("matrixExcludeFilter");
  const sortBy = document.getElementById("matrixSortBy");
  const sortDir = document.getElementById("matrixSortDir");
  const pageSize = document.getElementById("matrixPageSize");
  const controls = [action, intent, minVolume, maxKd, include, exclude, sortBy, sortDir, pageSize];
  if (controls.some((item) => !item)) return;
  const readFilter = (pageOverride = 1) => normalizeKeywordMatrixFilter({
      action: action.value || "all",
      intent: intent.value || "all",
      minVolume: minVolume.value || "",
      maxKd: maxKd.value || "",
      include: include.value || "",
      exclude: exclude.value || "",
      sortBy: sortBy.value || "priorityScore",
      sortDir: sortDir.value || "desc",
      pageSize: pageSize.value || "25",
      page: pageOverride,
      columns: Array.from(document.querySelectorAll("[data-matrix-column]"))
        .filter((input) => input.checked)
        .map((input) => input.dataset.matrixColumn)
    });
  const rerender = () => {
    keywordMatrixFilter = readFilter(1);
    if (!keywordMatrixFilter.columns.length) keywordMatrixFilter.columns = ["keyword"];
    document.getElementById("matrixPanel").innerHTML = renderMatrixPanel(matrixState, keywordMatrixFilter);
    bindKeywordMatrixFilters(matrixState);
  };
  controls.forEach((control) => {
    control.addEventListener(control.tagName === "SELECT" ? "change" : "input", rerender);
  });
  document.querySelectorAll("[data-matrix-column]").forEach((input) => input.addEventListener("change", rerender));
  const prev = document.querySelector("[data-matrix-page-prev]");
  const next = document.querySelector("[data-matrix-page-next]");
  if (prev) prev.addEventListener("click", () => {
    keywordMatrixFilter = readFilter(Math.max(1, normalizeKeywordMatrixFilter(keywordMatrixFilter).page - 1));
    document.getElementById("matrixPanel").innerHTML = renderMatrixPanel(matrixState, keywordMatrixFilter);
    bindKeywordMatrixFilters(matrixState);
  });
  if (next) next.addEventListener("click", () => {
    keywordMatrixFilter = readFilter(normalizeKeywordMatrixFilter(keywordMatrixFilter).page + 1);
    document.getElementById("matrixPanel").innerHTML = renderMatrixPanel(matrixState, keywordMatrixFilter);
    bindKeywordMatrixFilters(matrixState);
  });
  const copyCsv = document.querySelector("[data-copy-matrix-csv]");
  if (copyCsv) copyCsv.addEventListener("click", () => copyKeywordMatrixCsv(matrixState));
  bindMatrixEvidenceButtons(matrixState);
}

function bindBriefPanelControls(briefState) {
  const pageSize = document.getElementById("briefPageSize");
  if (!pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeBriefFilter({
    pageSize: pageSize.value || "5",
    page: pageOverride
  });
  const rerender = () => {
    briefFilter = readFilter(1);
    document.getElementById("briefPanel").innerHTML = renderBriefPanel(briefState, briefFilter);
    bindBriefPanelControls(briefState);
  };
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-brief-page-prev]");
  const next = document.querySelector("[data-brief-page-next]");
  if (prev) prev.addEventListener("click", () => {
    briefFilter = readFilter(Math.max(1, normalizeBriefFilter(briefFilter).page - 1));
    document.getElementById("briefPanel").innerHTML = renderBriefPanel(briefState, briefFilter);
    bindBriefPanelControls(briefState);
  });
  if (next) next.addEventListener("click", () => {
    briefFilter = readFilter(normalizeBriefFilter(briefFilter).page + 1);
    document.getElementById("briefPanel").innerHTML = renderBriefPanel(briefState, briefFilter);
    bindBriefPanelControls(briefState);
  });
}

async function copyKeywordMatrixCsv(matrixState) {
  const matrix = matrixState && matrixState.matrix ? matrixState.matrix : null;
  const allRows = matrix && Array.isArray(matrix.matrix) ? matrix.matrix : [];
  const activeFilter = normalizeKeywordMatrixFilter(keywordMatrixFilter);
  const rows = sortKeywordMatrixRows(filterKeywordMatrixRows(allRows, activeFilter), activeFilter);
  const columns = keywordMatrixColumns().filter((column) => activeFilter.columns.includes(column.key) && column.key !== "evidence");
  await runAction("复制关键词矩阵 CSV", async () => {
    const raw = { host: matrix && matrix.host || "", url: matrix && matrix.url || "" };
    const csvRows = [
      columns.map((column) => column.label),
      ...rows.map((row) => columns.map((column) => matrixRawValue(row, column.key)))
    ];
    await copySensitiveExportText("关键词矩阵 CSV", csvRows.map((cells) => cells.map(csvCell).join(",")).join("\n"), raw, { includeNotice: false });
  }, `已复制 ${rows.length} 行关键词矩阵 CSV。导出前已提示可能包含敏感运营数据；空值保持为空，不用 0 冒充未知。`);
}

function bindMatrixEvidenceButtons(matrixState) {
  const matrix = matrixState && matrixState.matrix ? matrixState.matrix : null;
  const allRows = matrix && Array.isArray(matrix.matrix) ? matrix.matrix : [];
  const activeFilter = normalizeKeywordMatrixFilter(keywordMatrixFilter);
  const sortedRows = sortKeywordMatrixRows(filterKeywordMatrixRows(allRows, activeFilter), activeFilter);
  const pageState = paginateRows(sortedRows, activeFilter);
  document.querySelectorAll("[data-matrix-evidence]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const row = pageState.rows[Number(btn.dataset.matrixEvidence)] || {};
      openEvidenceDrawer({
        title: row.keyword || "Keyword evidence",
        summary: "这是关键词矩阵行的证据来源。排名来自导入的 Position Tracking，竞品 URL 来自 Keyword Gap，点击/曝光不会在这里伪造。",
        rows: evidenceRowsFromKeywordMatrixRow(row)
      });
    });
  });
}

function evidenceRowsFromKeywordMatrixRow(row) {
  return [
    { label: "Keyword", value: row.keyword || "", source: "keyword entity" },
    { label: "Action", value: row.action || "", source: "keyword matrix rule" },
    { label: "Intent", value: row.intent || "unknown", source: "Semrush CSV or inferred intent" },
    { label: "Search volume", value: row.volume === "" || row.volume == null ? "" : row.volume, source: "Keyword Overview / Magic / Gap CSV" },
    { label: "KD", value: row.kd === "" || row.kd == null ? "" : row.kd, source: "Keyword Overview / Magic / Gap CSV" },
    { label: "Current rank", value: row.currentRank === "" || row.currentRank == null ? "" : row.currentRank, source: "Position Tracking CSV" },
    { label: "My landing page", value: row.myLandingPage || "", source: "Position/Gap CSV" },
    { label: "Competitor rank", value: row.competitorRank === "" || row.competitorRank == null ? "" : row.competitorRank, source: "Keyword Gap CSV" },
    { label: "Competitor page", value: row.competitorLandingPage || "", source: "Keyword Gap CSV" },
    { label: "Priority", value: row.priority || "", source: "impact/confidence/effort heuristic" }
  ];
}

function matrixRawValue(row, key) {
  if (key === "keyword") return row.keyword || "";
  if (key === "action") return row.action || "";
  if (key === "intent") return row.intent || "";
  if (key === "volume") return row.volume === "" || row.volume == null ? "" : row.volume;
  if (key === "kd") return row.kd === "" || row.kd == null ? "" : row.kd;
  if (key === "currentRank") return row.currentRank === "" || row.currentRank == null ? "" : row.currentRank;
  if (key === "competitorRank") return row.competitorRank === "" || row.competitorRank == null ? "" : row.competitorRank;
  if (key === "myLandingPage") return row.myLandingPage || "";
  if (key === "competitorLandingPage") return row.competitorLandingPage || "";
  return row[key] == null ? "" : row[key];
}

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function refreshWorkbenchAll(audit) {
  await runAction("刷新工作台全部数据", async () => {
    await refreshSiteProfiles(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
    await refreshSchedulesPanel(audit, false);
    await refreshAgentReview(audit, false);
    await refreshKeywordIntelligence(audit, false);
    await refreshPositionTracking(audit, false);
    await refreshOnPageIdeas(audit, false);
    await refreshBacklinkIntelligence(audit, false);
    await refreshAiVisibilityIntelligence(audit, false);
    await refreshDecayFreshness(audit, false);
    await refreshFrameworkTemplates(audit, false);
    await refreshWorkbenchAlerts(audit, false);
    await refreshSemrushImports(audit, false);
    await refreshCompetitorPanel(audit, false);
    await refreshVerificationPanel(audit, false);
    await refreshVerifierRuns(audit, false);
    await refreshOutcomeValidation(audit, false);
    await refreshQualityPanel(audit, false);
    await refreshAuthorityPanel(audit, false);
    await refreshSerpEvidence(audit, false);
    await refreshConversions(audit, false);
    await refreshLogAnalysis(audit, false);
    await refreshInternalLinkGraph(audit, false);
    await refreshPageSpeed(audit, false);
    await refreshBusinessImpact(audit, false);
    await refreshImpactEffort(audit, false);
    await refreshEntityBrand(audit, false);
    await refreshSiteAudit(audit, false);
    await refreshUrlInspections(audit, false);
    await refreshUrlInventory(audit, false);
    await refreshSitemapDiagnostics(audit, false);
    await refreshWorkbenchMatrix(audit, false);
    await refreshKeywordStructureMap(audit, false);
    await refreshWorkbenchTasks(audit, false);
  }, "工作台数据已刷新：站点 Profile、Jobs、Change Log、运行计划、Agent Review、Keyword Intelligence、Position Tracking、On Page Ideas、Backlink Intelligence、AI Visibility Intelligence、Decay/Freshness、框架模板、提醒、Semrush、竞品策略、闭环验证、Verifier 运行、Outcome Validation、内容质量、外链/AI、SERP Evidence、转化/UX、Log Analysis、内链图谱、PageSpeed/CWV、Business Impact、Impact/Effort、Entity/Brand、Site Audit、URL Inspection、URL Inventory、Sitemap Diagnostics、关键词矩阵、结构词地图、Brief 和任务队列。");
}

async function generateWorkbenchAlerts(audit) {
  await runAction("生成网页端提醒", async () => {
    const state = await postGenerateAlerts(audit.raw);
    document.getElementById("alertPanel").innerHTML = renderAlertPanel(state, alertFilter);
    bindAlertPanelControls(state, audit);
    await refreshJobsPanel(audit, false);
  }, "已根据当前站点真实入库数据生成提醒。");
}

async function refreshJobsPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Job 历史...", "");
  try {
    const state = await fetchJobs(audit.raw);
    if (!state || state.ok !== true) throw new Error(state && (state.error || state.status) || "Job 历史回读失败");
    document.getElementById("jobPanel").innerHTML = renderJobPanel(state);
    bindJobPanelControls(state, audit);
    if (showStatus) setActionStatus("Job 历史已刷新。", "good");
    return { ok: true, state: "available", count: state.jobs.length };
  } catch (error) {
    const message = getActionError(error);
    const errorState = { jobs: [], summary: {}, status: getActionError(error) };
    document.getElementById("jobPanel").innerHTML = renderJobPanel(errorState);
    bindJobPanelControls(errorState, audit);
    if (showStatus) setActionStatus(`刷新 Job 历史失败：${getActionError(error)}`, "bad");
    return { ok: false, state: "unavailable", error: message };
  }
}

function bindJobButtons(audit) {
  document.querySelectorAll("[data-job-retry]").forEach((btn) => {
    btn.addEventListener("click", () => retryWorkbenchJob(audit, btn.dataset.jobRetry));
  });
}

async function refreshChangeLogPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Change Log...", "");
  try {
    const state = await fetchChangeLog(audit.raw);
    document.getElementById("changeLogPanel").innerHTML = renderChangeLogPanel(state);
    bindChangeLogControls(state);
    if (showStatus) setActionStatus("Change Log 已刷新。", "good");
  } catch (error) {
    const errorState = { events: [], summary: {}, status: getActionError(error) };
    document.getElementById("changeLogPanel").innerHTML = renderChangeLogPanel(errorState);
    bindChangeLogControls(errorState);
    if (showStatus) setActionStatus(`刷新 Change Log 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshSchedulesPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新运行计划...", "");
  try {
    const state = await fetchSchedules(audit.raw);
    document.getElementById("schedulePanel").innerHTML = renderSchedulePanel(state);
    bindScheduleRunbookButton(state, audit);
    if (showStatus) setActionStatus("运行计划已刷新。", "good");
  } catch (error) {
    const errorState = { schedules: [], summary: {}, status: getActionError(error) };
    document.getElementById("schedulePanel").innerHTML = renderSchedulePanel(errorState);
    bindScheduleRunbookButton(errorState, audit);
    if (showStatus) setActionStatus(`刷新运行计划失败：${getActionError(error)}`, "bad");
  }
}

async function initSchedules(audit) {
  await runAction("初始化运行计划", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/schedules/init-defaults`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 3000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    document.getElementById("schedulePanel").innerHTML = renderSchedulePanel(data.state || { schedules: [], summary: {} });
    bindScheduleRunbookButton(data.state || { schedules: [], summary: {} }, audit);
    await refreshChangeLogPanel(audit, false);
  }, "已创建网页端 daily/weekly SEO 运行计划配置。");
}

function bindScheduleRunbookButton(state, audit) {
  const btn = document.querySelector("[data-copy-schedule-runbook]");
  if (!btn) return;
  btn.addEventListener("click", () => copyScheduleRunbook(state, audit));
}

async function copyScheduleRunbook(state, audit) {
  const schedules = state && Array.isArray(state.schedules) ? state.schedules : [];
  const host = audit && audit.raw ? audit.raw.host || safeHostname(audit.url) : "";
  const lines = [
    "SEO Copilot 网页端运行清单",
    "",
    `站点: ${host || "unknown"}`,
    `计划数量: ${schedules.length}`,
    "",
    "真实性规则:",
    "- 这是网页端运行意图，不会安装系统 cron。",
    "- 不通过小七/OpenClaw 或系统通知。",
    "- 只有出现匹配的 Job 历史，才算真正跑过。",
    "- 结果改善必须看后续 GSC、Position Tracking、Site Audit、Conversion 或任务 proof。",
    ""
  ];
  if (!schedules.length) {
    lines.push("当前没有运行计划。先点击“初始化计划”创建 daily / weekly 配置。");
  } else {
    schedules.forEach((schedule, index) => {
      lines.push(`${index + 1}. ${schedule.name || schedule.id}`);
      lines.push(`   状态: ${schedule.status || "unknown"}`);
      lines.push(`   频率: ${schedule.frequency === "weekly" ? `${schedule.dayOfWeek || "monday"} ${schedule.timeLocal || ""}` : `${schedule.frequency || ""} ${schedule.timeLocal || ""}`}`);
      lines.push(`   下一次: ${shortDateTime(schedule.nextRunAt || "") || "unknown"}`);
      lines.push(`   模块: ${(schedule.modules || []).join(", ") || "—"}`);
      lines.push(`   执行动作: 打开 Workbench，按模块刷新/导入真实数据，生成任务或报告。`);
      lines.push(`   验证动作: 刷新 Jobs 和 Change Log，确认有对应 job/snapshot 记录。`);
      lines.push("");
    });
  }
  await runAction("复制运行清单", () => copyText(lines.join("\n")), "已复制网页端运行清单。它只是人工/网页端执行清单，不代表任务已经自动运行。");
}

async function refreshAgentReview(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Agent Review...", "");
  try {
    const state = await fetchAgentReview(audit.raw);
    document.getElementById("agentReviewPanel").innerHTML = renderAgentReviewPanel(state);
    bindAgentReviewControls(state);
    if (showStatus) setActionStatus("Agent Review 已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("agentReviewPanel").innerHTML = renderAgentReviewPanel(errorState);
    bindAgentReviewControls(errorState);
    if (showStatus) setActionStatus(`刷新 Agent Review 失败：${getActionError(error)}`, "bad");
  }
}

async function buildAgentReview(audit) {
  await runAction("构建 Agent Review", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/agent-review/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshAgentReview(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Agent Review 已构建：专家策略卡和 Reviewer recommendations 已刷新。");
}

async function refreshPositionTracking(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Position Tracking...", "");
  try {
    const state = await fetchPositionTracking(audit.raw);
    document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel(state, positionTrackingFilter);
    bindPositionTrackingControls(state);
    if (showStatus) setActionStatus("Position Tracking 已刷新。", "good");
  } catch (error) {
    document.getElementById("positionTrackingPanel").innerHTML = renderPositionTrackingPanel({ ok: false, status: getActionError(error), latest: null }, positionTrackingFilter);
    if (showStatus) setActionStatus(`刷新 Position Tracking 失败：${getActionError(error)}`, "bad");
  }
}

async function refreshKeywordIntelligence(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Keyword Intelligence...", "");
  try {
    const state = await fetchKeywordIntelligence(audit.raw);
    document.getElementById("keywordIntelligencePanel").innerHTML = renderKeywordIntelligencePanel(state, keywordIntelligenceFilter);
    bindKeywordIntelligenceControls(state);
    if (showStatus) setActionStatus("Keyword Intelligence 已刷新。", "good");
  } catch (error) {
    document.getElementById("keywordIntelligencePanel").innerHTML = renderKeywordIntelligencePanel({ ok: false, status: getActionError(error), latest: null }, keywordIntelligenceFilter);
    if (showStatus) setActionStatus(`刷新 Keyword Intelligence 失败：${getActionError(error)}`, "bad");
  }
}

async function buildKeywordIntelligence(audit) {
  await runAction("构建 Keyword Intelligence", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-intelligence/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshKeywordIntelligence(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Keyword Intelligence 已构建：现有页面映射候选、问题词、modifier、SERP feature 和 review tasks 已刷新；第三方指标不会创建 P0/P1。");
}

async function buildPositionTracking(audit) {
  await runAction("构建 Position Tracking", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/position-tracking/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshPositionTracking(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Position Tracking 已构建：排名 winners/losers/lost 和恢复任务已刷新。");
}

async function refreshOnPageIdeas(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 On Page Ideas...", "");
  try {
    const state = await fetchOnPageIdeas(audit.raw);
    document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel(state, onPageIdeasFilter);
    bindOnPageIdeasControls(state);
    if (showStatus) setActionStatus("On Page Ideas 已刷新。", "good");
  } catch (error) {
    document.getElementById("onPageIdeasPanel").innerHTML = renderOnPageIdeasPanel({ ok: false, status: getActionError(error), latest: null }, onPageIdeasFilter);
    if (showStatus) setActionStatus(`刷新 On Page Ideas 失败：${getActionError(error)}`, "bad");
  }
}

async function buildOnPageIdeas(audit) {
  await runAction("构建 On Page Ideas", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/on-page-ideas/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshOnPageIdeas(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "On Page Ideas 已构建：页面建议聚合和任务队列已刷新。");
}

async function refreshBacklinkIntelligence(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Backlink Intelligence...", "");
  try {
    const state = await fetchBacklinkIntelligence(audit.raw);
    document.getElementById("backlinkIntelligencePanel").innerHTML = renderBacklinkIntelligencePanel(state, backlinkIntelligenceFilter);
    bindBacklinkIntelligenceControls(state);
    if (showStatus) setActionStatus("Backlink Intelligence 已刷新。", "good");
  } catch (error) {
    document.getElementById("backlinkIntelligencePanel").innerHTML = renderBacklinkIntelligencePanel({ ok: false, status: getActionError(error), latest: null }, backlinkIntelligenceFilter);
    if (showStatus) setActionStatus(`刷新 Backlink Intelligence 失败：${getActionError(error)}`, "bad");
  }
}

async function buildBacklinkIntelligence(audit) {
  await runAction("构建 Backlink Intelligence", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/backlink-intelligence/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshBacklinkIntelligence(audit, false);
    await refreshAuthorityPanel(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Backlink Intelligence 已构建：风险、外联机会、锚文本和丢失链接任务已入队；所有验证仍需要 proof。");
}

async function refreshAiVisibilityIntelligence(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 AI Visibility Intelligence...", "");
  try {
    const state = await fetchAiVisibilityIntelligence(audit.raw);
    document.getElementById("aiVisibilityIntelligencePanel").innerHTML = renderAiVisibilityIntelligencePanel(state, aiVisibilityIntelligenceFilter);
    bindAiVisibilityIntelligenceControls(state);
    if (showStatus) setActionStatus("AI Visibility Intelligence 已刷新。", "good");
  } catch (error) {
    document.getElementById("aiVisibilityIntelligencePanel").innerHTML = renderAiVisibilityIntelligencePanel({ ok: false, status: getActionError(error), latest: null }, aiVisibilityIntelligenceFilter);
    if (showStatus) setActionStatus(`刷新 AI Visibility Intelligence 失败：${getActionError(error)}`, "bad");
  }
}

async function buildAiVisibilityIntelligence(audit) {
  await runAction("构建 AI Visibility Intelligence", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/ai-visibility-intelligence/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshAiVisibilityIntelligence(audit, false);
    await refreshAuthorityPanel(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "AI Visibility Intelligence 已构建：未知行只生成补数任务；完整 gap 仅形成 P2、propose-only 实验假设，任何可见改动仍需 UX Guard 与独立应用/发布批准。");
}

async function refreshDecayFreshness(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Decay/Freshness...", "");
  try {
    const state = await fetchDecayFreshness(audit.raw);
    document.getElementById("decayFreshnessPanel").innerHTML = renderDecayFreshnessPanel(state);
    bindDecayFreshnessControls(state);
    if (showStatus) setActionStatus("Decay/Freshness 已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("decayFreshnessPanel").innerHTML = renderDecayFreshnessPanel(errorState);
    bindDecayFreshnessControls(errorState);
    if (showStatus) setActionStatus(`刷新 Decay/Freshness 失败：${getActionError(error)}`, "bad");
  }
}

async function buildDecayFreshness(audit) {
  await runAction("构建 Decay/Freshness", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/decay-freshness/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshDecayFreshness(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Decay/Freshness 已构建：下降仅作为观察或不确定信号；年龄不会单独触发刷新，调查任务均为 P2、propose-only，任何可见改动仍需 UX Guard 与独立批准。");
}

async function refreshFrameworkTemplates(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新框架模板...", "");
  try {
    const state = await fetchFrameworkTemplates(audit.raw);
    document.getElementById("frameworkTemplatePanel").innerHTML = renderFrameworkTemplatePanel(state);
    bindFrameworkTemplateControls(state);
    if (showStatus) setActionStatus("框架模板已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error), latest: null };
    document.getElementById("frameworkTemplatePanel").innerHTML = renderFrameworkTemplatePanel(errorState);
    bindFrameworkTemplateControls(errorState);
    if (showStatus) setActionStatus(`刷新框架模板失败：${getActionError(error)}`, "bad");
  }
}

async function buildFrameworkTemplates(audit) {
  await runAction("构建框架模板", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-templates/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 7000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshFrameworkTemplates(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "框架修复模板已构建。每条模板都是开发指引，不代表已经上线。");
}

async function buildFrameworkPatchPlan(audit) {
  await runAction("生成框架 Patch Plan", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-patch-plan/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ host: audit.raw.host || safeHostname(audit.url), site: audit.raw.host || safeHostname(audit.url) })
    }, 8000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    document.getElementById("frameworkPatchPanel").innerHTML = renderFrameworkPatchPanel(data);
    bindFrameworkPatchPanelControls(audit, data);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
    await copySensitiveExportText("框架 Patch Plan", formatFrameworkPatchPlan(data), audit, { includeNotice: true });
  }, "Patch Plan 已生成并复制。导出前已提示可能包含敏感运营数据；它没有修改仓库文件，也不会把任务标记为 verified。");
}

function bindFrameworkPatchPanelControls(audit, state = null) {
  const panel = document.getElementById("frameworkPatchPanel");
  if (!panel || panel.dataset.frameworkPatchBound === "true") return;
  panel.dataset.frameworkPatchBound = "true";
  panel.addEventListener("click", (event) => {
    const packageBtn = event.target.closest && event.target.closest("[data-copy-framework-application-package]");
    if (packageBtn) copyFrameworkApplicationPackage(audit);
    const handoffBtn = event.target.closest && event.target.closest("[data-copy-framework-handoff]");
    if (handoffBtn) copyFrameworkPatchHandoff(audit);
  });
  panel.addEventListener("submit", (event) => {
    const form = event.target.closest && event.target.closest("[data-framework-repo-form]");
    if (!form) return;
    event.preventDefault();
    saveFrameworkRepoPathFromForm(form, audit);
  });
  const pageSize = document.getElementById("frameworkPatchPageSize");
  const rerender = () => {
    if (!state) return;
    panel.innerHTML = renderFrameworkPatchPanel(state, frameworkPatchFilter);
    panel.dataset.frameworkPatchBound = "false";
    bindFrameworkPatchPanelControls(audit, state);
  };
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    pageSize: pageSize ? pageSize.value || "12" : frameworkPatchFilter.pageSize || 12,
    page: pageOverride
  }, 12);
  if (pageSize) pageSize.addEventListener("change", () => {
    frameworkPatchFilter = readFilter(1);
    rerender();
  });
  const prev = panel.querySelector("[data-framework-patch-page-prev]");
  const next = panel.querySelector("[data-framework-patch-page-next]");
  if (prev) prev.addEventListener("click", () => {
    frameworkPatchFilter = readFilter(Math.max(1, normalizeSimplePageFilter(frameworkPatchFilter, 12).page - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    frameworkPatchFilter = readFilter(normalizeSimplePageFilter(frameworkPatchFilter, 12).page + 1);
    rerender();
  });
}

async function copyFrameworkApplicationPackage(audit) {
  await runAction("复制 Patch 交付包", async () => {
    const state = await fetchFrameworkPatchPackage(audit.raw);
    await copySensitiveExportText("框架 Patch 交付包", formatFrameworkApplicationPackage(state), audit, { includeNotice: true });
  }, "已复制 Patch 交付包。它只是开发执行清单，不读取/修改 repo，不创建分支或 PR。");
}

async function copyFrameworkPatchHandoff(audit) {
  await runAction("复制 Patch Handoff", async () => {
    const state = await fetchFrameworkPatchHandoff(audit.raw);
    await copySensitiveExportText("框架 Patch Handoff", formatFrameworkPatchHandoff(state), audit, { includeNotice: true });
  }, "已复制 Patch Handoff。它包含 patch plan、PR body 和人工应用清单，但不读取/修改 repo，不创建分支、commit、push 或 PR。");
}

async function saveFrameworkRepoPathFromForm(form, audit) {
  const formData = new FormData(form);
  const repositoryPath = String(formData.get("repositoryPath") || "").trim();
  if (!repositoryPath) {
    setActionStatus("请填写本机 repo 路径；不会读取或修改仓库。", "bad");
    return;
  }
  await runAction("保存 repo 路径并生成 Patch Plan", async () => {
    const matched = await matchSiteProfile(audit.raw);
    if (!matched || !matched.site) throw new Error("请先保存当前站点 Profile，再配置 repo 路径。");
    await postSiteProfile({ ...matched.site, repositoryPath });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-patch-plan/build`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url),
        repositoryPath
      })
    }, 8000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    document.getElementById("frameworkPatchPanel").innerHTML = renderFrameworkPatchPanel(data);
    bindFrameworkPatchPanelControls(audit, data);
    await refreshSiteProfiles(audit, false);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "Repo 路径已保存并重新生成 Patch Plan。没有读取、修改、git apply、commit、push 或创建 PR。");
}

function formatFrameworkPatchPlan(plan) {
  return [
    plan.patch && plan.patch.content ? plan.patch.content : "# SEO Copilot Framework Patch Plan\n\nNo patch plan content.",
    "",
    "## PR Body",
    "",
    plan.prBody || "",
    "",
    "## Integrity",
    ...(Array.isArray(plan.integrity) ? plan.integrity.map((item) => `- ${item}`) : ["- Dry-run only."])
  ].join("\n");
}

function formatFrameworkApplicationPackage(state) {
  const pkg = state && state.package ? state.package : null;
  if (!pkg) return "# SEO Copilot Framework Patch Application Package\n\nNo package available. Generate a Framework Patch Plan first.";
  const reviewRows = Array.isArray(pkg.fileReviewChecklist) ? pkg.fileReviewChecklist : [];
  return [
    "# SEO Copilot Framework Patch Application Package",
    "",
    `Plan ID: ${state.planId || "—"}`,
    `Package ID: ${pkg.id || "—"}`,
    `Mode: ${pkg.mode || "manual_application_package"}`,
    `Repository: ${pkg.repositoryPath || "not configured"}`,
    `Suggested branch: ${pkg.suggestedBranch || "—"}`,
    "",
    "File review checklist:",
    ...(reviewRows.map((item) => `- [ ] ${item.file || "file"} · ${item.status || "needs_review"} · proof: ${item.proof || "—"}`)),
    "",
    "Implementation checklist:",
    ...((pkg.implementationChecklist || []).map((item) => `- [ ] ${item}`)),
    "",
    "Test commands:",
    ...((pkg.testCommands || []).map((item) => `- ${item}`)),
    "",
    "Rollout checklist:",
    ...((pkg.rolloutChecklist || []).map((item) => `- [ ] ${item}`)),
    "",
    "Rollback checklist:",
    ...((pkg.rollbackChecklist || []).map((item) => `- [ ] ${item}`)),
    "",
    "Proof fields:",
    ...((pkg.proofFields || []).map((item) => `- ${item}`)),
    "",
    "Boundary:",
    ...Object.entries(pkg.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "",
    "Integrity:",
    ...((state.integrity || []).map((item) => `- ${item}`))
  ].join("\n");
}

function formatFrameworkPatchHandoff(state) {
  const handoff = state && state.handoff ? state.handoff : null;
  if (!handoff) return "# SEO Copilot Framework Patch Handoff\n\nNo handoff available. Generate a Framework Patch Plan first.";
  const pkg = handoff.applicationPackage || {};
  return [
    "# SEO Copilot Framework Patch Handoff",
    "",
    `Plan ID: ${state.planId || "—"}`,
    `Handoff ID: ${handoff.id || "—"}`,
    `Mode: ${handoff.mode || "patch_handoff_package"}`,
    `Repository: ${handoff.repositoryPath || "not configured"}`,
    `Suggested branch: ${handoff.suggestedBranch || "—"}`,
    `Confirmation phrase: ${handoff.confirmationPhrase || "APPLY PATCH MANUALLY IN REPO"}`,
    "",
    "Files:",
    ...((handoff.files || []).map((file) => `- ${file}`)),
    "",
    "Engineer checklist:",
    ...((handoff.engineerChecklist || []).map((item) => `- [ ] ${item}`)),
    "",
    "Test commands:",
    ...((pkg.testCommands || []).map((item) => `- ${item}`)),
    "",
    "Proof fields:",
    ...((pkg.proofFields || []).map((item) => `- ${item}`)),
    "",
    "PR Body:",
    "",
    handoff.prBodyMarkdown || "",
    "",
    "Patch Plan:",
    "",
    handoff.patchPlanMarkdown || "",
    "",
    "Boundary:",
    ...Object.entries(handoff.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "",
    "Integrity:",
    ...((handoff.integrity || state.integrity || []).map((item) => `- ${item}`))
  ].join("\n");
}

async function retryWorkbenchJob(audit, jobId) {
  if (!jobId) return;
  await runAction("重试 Job", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/jobs/${encodeURIComponent(jobId)}/retry`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({})
    }, 2500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "已创建 retry job 记录。注意：当前 retry 记录运行意图；真正重跑仍需要重新点对应导入/抓取动作。");
}

async function refreshWorkbenchAlerts(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新网页端提醒...", "");
  try {
    const state = await fetchWorkbenchAlerts(audit.raw);
    document.getElementById("alertPanel").innerHTML = renderAlertPanel(state, alertFilter);
    bindAlertPanelControls(state, audit);
    if (showStatus) setActionStatus("网页端提醒已刷新。", "good");
  } catch (error) {
    document.getElementById("alertPanel").innerHTML = renderAlertPanel({ alerts: [], summary: {}, status: getActionError(error) }, alertFilter);
    if (showStatus) setActionStatus(`刷新提醒失败：${getActionError(error)}`, "bad");
  }
}

function bindAlertActionButtons(audit) {
  document.querySelectorAll("[data-alert-status][data-alert-id]").forEach((btn) => {
    btn.addEventListener("click", () => updateWorkbenchAlert(audit, btn.dataset.alertId, btn.dataset.alertStatus));
  });
  document.querySelectorAll("[data-alert-resolve-form][data-alert-id]").forEach((form) => {
    form.addEventListener("submit", (event) => submitAlertResolveForm(event, audit, form));
  });
  document.querySelectorAll("[data-alert-resolve-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeAlertResolveFormId = "";
      if (currentAudit) refreshWorkbenchAlerts(currentAudit, false);
    });
  });
}

async function updateWorkbenchAlert(audit, alertId, status) {
  if (!alertId || !status) return;
  if (status === "resolved") {
    activeAlertResolveFormId = String(alertId);
    await refreshWorkbenchAlerts(audit, false);
    const form = document.querySelector(`[data-alert-resolve-form][data-alert-id="${cssEscape(alertId)}"]`);
    const note = form && form.querySelector("[data-alert-resolve-note]");
    if (note && note.focus) note.focus();
    setActionStatus("请在提醒卡片内填写 resolved 证据，再提交。", "good");
    return;
  }
  activeAlertResolveFormId = "";
  await runAction("更新提醒状态", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/alerts/${encodeURIComponent(alertId)}`, {
      method: "PATCH",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ status, note: "" })
    }, 2200);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWorkbenchAlerts(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, `提醒状态已更新为 ${status}。`);
}

async function submitAlertResolveForm(event, audit, form) {
  event.preventDefault();
  const alertId = form && form.dataset ? form.dataset.alertId : "";
  if (!alertId) return;
  const note = readTaskProofField(form, "[data-alert-resolve-note]");
  const proofType = readTaskProofField(form, "[data-alert-resolve-proof-type]");
  const proofId = readTaskProofField(form, "[data-alert-resolve-proof-id]");
  if (!proofType || !proofId) {
    setActionStatus("没有选择 proof 类型或填写 artifact ID，提醒不会标记 resolved。", "bad");
    return;
  }
  await runAction("提交提醒 resolved 证据", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/alerts/${encodeURIComponent(alertId)}`, {
      method: "PATCH",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ status: "resolved", note, proofRef: { type: proofType, id: proofId } })
    }, 2200);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    activeAlertResolveFormId = "";
    await refreshWorkbenchAlerts(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "提醒已带 resolved 证据关闭，并已刷新网页端提醒和 Change Log。");
}

async function saveCurrentSiteProfile(audit) {
  await runAction("保存当前站点 Profile", async () => {
    const raw = audit.raw || {};
    const existing = await matchSiteProfile(raw).catch(() => ({ site: null }));
    const previous = existing && existing.site ? existing.site : {};
    const payload = {
      ...previous,
      name: raw.host || safeHostname(audit.url),
      host: raw.host || safeHostname(audit.url),
      origin: raw.origin || audit.origin,
      startUrl: audit.url,
      framework: inferFrameworkFromPage(raw),
      locale: raw.lang || previous.locale || "",
      repositoryPath: previous.repositoryPath || previous.repoPath || "",
      competitors: previous.competitors || [],
      gscProperty: previous.gscProperty || "",
      sitemapUrls: raw.external && raw.external.robots && raw.external.robots.sitemapUrls && raw.external.robots.sitemapUrls.length
        ? raw.external.robots.sitemapUrls
        : previous.sitemapUrls && previous.sitemapUrls.length ? previous.sitemapUrls : [`${raw.origin || audit.origin}/sitemap.xml`],
      robotsUrl: `${raw.origin || audit.origin}/robots.txt`,
      notes: previous.notes || "Created from SEO Copilot current-page workbench."
    };
    const saved = await postSiteProfile(payload);
    const sites = await fetchSiteProfiles(audit.raw);
    const state = { sites: sites.sites || [], matched: saved.site || null };
    document.getElementById("projectDashboardPanel").innerHTML = renderProjectDashboard(audit, state);
    document.getElementById("siteProfilePanel").innerHTML = renderSiteProfilePanel(state, audit);
    bindSiteProfilePanelControls(state, audit);
  }, "当前站点 Profile 已保存，后续数据会按 host 过滤。");
}

async function refreshSiteProfiles(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新站点 Profile...", "");
  try {
    const [sites, matched] = await Promise.all([
      fetchSiteProfiles(audit.raw),
      matchSiteProfile(audit.raw)
    ]);
    const state = { sites: sites.sites || [], matched: matched.site || null };
    document.getElementById("projectDashboardPanel").innerHTML = renderProjectDashboard(audit, state);
    document.getElementById("siteProfilePanel").innerHTML = renderSiteProfilePanel(state, audit);
    bindSiteProfilePanelControls(state, audit);
    if (showStatus) setActionStatus("站点 Profile 已刷新。", "good");
  } catch (error) {
    const errorState = { sites: [], matched: null, status: getActionError(error) };
    document.getElementById("siteProfilePanel").innerHTML = renderSiteProfilePanel(errorState, audit);
    bindSiteProfilePanelControls(errorState, audit);
    if (showStatus) setActionStatus(`刷新站点 Profile 失败：${getActionError(error)}`, "bad");
  }
}

function bindSiteProfileCopyButton(state, audit) {
  const copyBtn = document.querySelector("[data-copy-site-profile]");
  if (copyBtn) copyBtn.addEventListener("click", () => copySiteProfileSummary(state, audit));
  const setBtn = document.querySelector("[data-set-site-competitors]");
  if (setBtn) setBtn.addEventListener("click", () => setSiteCompetitors(state, audit));
}

async function setSiteCompetitors(state, audit) {
  const matched = state && state.matched ? state.matched : null;
  if (!matched) {
    setActionStatus("请先保存当前站点 Profile，再设置竞品。", "bad");
    return;
  }
  const current = (matched.competitors || []).join(", ");
  const inputEl = document.getElementById("siteCompetitorsInput");
  if (!inputEl) {
    setActionStatus("竞品输入框没有渲染出来，请刷新站点 Profile 后在页面内输入核心竞品域名。", "bad");
    return;
  }
  const input = inputEl.value || current;
  const currentHost = normalizeHost(matched.host || audit && audit.raw && (audit.raw.host || audit.raw.url) || audit && audit.url || "");
  const competitors = [];
  splitListCell(input).map(normalizeHost).filter(Boolean).forEach((host) => {
    if (host === currentHost) return;
    if (!competitors.includes(host)) competitors.push(host);
  });
  if (!competitors.length) {
    setActionStatus("没有填写有效竞品，配置未更新。不要把当前站点自己填成竞品。", "bad");
    return;
  }
  if (competitors.length < 3 || competitors.length > 5) {
    setActionStatus(`建议配置 3-5 个核心竞品；当前 ${competitors.length} 个，仍会保存但标记为需补齐。`, "bad");
  }
  await runAction("保存竞品配置", async () => {
    const saved = await postSiteProfile({ ...matched, competitors });
    const sites = await fetchSiteProfiles(audit.raw);
    const nextState = { sites: sites.sites || [], matched: saved.site || null };
    document.getElementById("projectDashboardPanel").innerHTML = renderProjectDashboard(audit, nextState);
    document.getElementById("siteProfilePanel").innerHTML = renderSiteProfilePanel(nextState, audit);
    bindSiteProfilePanelControls(nextState, audit);
  }, "竞品配置已保存。后续 Keyword Gap、SERP、Backlink、AI Visibility 都会按该站点 Profile 归档。");
}

async function copySiteProfileSummary(state, audit) {
  const matched = state && state.matched ? state.matched : null;
  const currentHost = audit && audit.raw ? audit.raw.host || safeHostname(audit.url) : "";
  const competitors = matched && Array.isArray(matched.competitors) ? matched.competitors : [];
  const lines = [
    "SEO Copilot Site Profile / Competitor Config",
    "",
    `Current URL: ${audit && audit.url || ""}`,
    `Current host: ${currentHost || ""}`,
    `Matched: ${matched ? "yes" : "no"}`,
    ""
  ];
  if (!matched) {
    lines.push("No site profile matched this page. Click Save Current Site first.");
  } else {
    lines.push(`Name: ${matched.name || matched.host}`);
    lines.push(`Host: ${matched.host || ""}`);
    lines.push(`Framework: ${matched.framework || "unknown"}`);
    lines.push(`Locale: ${matched.locale || "unknown"}`);
    lines.push(`GSC property: ${matched.gscProperty || "not configured"}`);
    lines.push(`Sitemaps: ${(matched.sitemapUrls || []).join(", ") || "not configured"}`);
    lines.push(`Competitors (${competitors.length}): ${competitors.join(", ") || "not configured"}`);
    lines.push("");
    lines.push("Competitor tracking checklist:");
    lines.push(competitors.length >= 3 && competitors.length <= 5 ? "- [x] Core competitor count is in the recommended 3-5 range." : "- [ ] Add 3-5 core competitors for this site.");
    lines.push("- [ ] Import Keyword Gap CSV with competitor position and competitor URL.");
    lines.push("- [ ] Import SERP Evidence CSV for competitor result features and URL patterns.");
    lines.push("- [ ] Import Backlink Analytics/Audit CSV for competitor link opportunities.");
    lines.push("- [ ] Import AI Visibility CSV for competitor prompt mentions.");
    lines.push("- [ ] Refresh Competitor Strategy and verify missing/weak pages from imported evidence.");
  }
  lines.push("");
  lines.push("Integrity rules:");
  lines.push("- Competitor clicks are not available without competitor GSC/GA4/log access.");
  lines.push("- Competitor ranks and URLs must come from imported CSV/SERP evidence.");
  lines.push("- Do not use estimated visits as verified GSC clicks.");
  await runAction("复制站点/竞品配置", () => copyText(lines.join("\n")), "已复制站点/竞品配置。它只列出配置和导入清单，不会伪造竞品排名、点击或 URL。");
}

async function refreshAuthorityPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新外链 / AI Visibility...", "");
  try {
    const state = await fetchAuthorityVisibility(audit.raw);
    document.getElementById("authorityPanel").innerHTML = renderAuthorityPanel(state);
    bindAuthorityControls(state);
    if (showStatus) setActionStatus("外链 / AI Visibility 已刷新。", "good");
  } catch (error) {
    const errorState = { status: getActionError(error) };
    document.getElementById("authorityPanel").innerHTML = renderAuthorityPanel(errorState);
    bindAuthorityControls(errorState);
    if (showStatus) setActionStatus(`刷新外链 / AI Visibility 失败：${getActionError(error)}`, "bad");
  }
}

function renderDesignIntelligencePanel(state) {
  const snapshot = state && state.ok ? state : { sources: [], receipts: [], summary: {}, qualityFindings: [], status: state && state.status || "未连接" };
  const summary = snapshot.summary || {};
  const sources = Array.isArray(snapshot.sources) ? snapshot.sources : [];
  const findings = Array.isArray(snapshot.qualityFindings) ? snapshot.qualityFindings : [];
  return `
    <section class="design-intelligence-panel" aria-label="Design Intelligence 来源治理">
      <div class="design-kpi-grid">
        <div><b>${formatNumber(summary.sources || 0)}</b><span>来源</span></div>
        <div><b>${formatNumber(summary.publicEligible || 0)}</b><span>可规划公开采集</span></div>
        <div><b>${formatNumber(summary.policyHold || 0)}</b><span>Policy Hold</span></div>
        <div><b>${formatNumber(summary.receipts || 0)}</b><span>Hash 回执</span></div>
      </div>
      <div class="design-boundary">
        <b>GLOBAL-02 约束已接入</b>
        <span>仅公共无登录元数据/深链可进入计划；登录、付费、robots、条款不明来源保持 policy hold。此面板不发网络请求、不保存页面正文、截图、媒体或设计文件。</span>
      </div>
      <details class="design-register" open>
        <summary>登记设计参考来源</summary>
        <form data-design-source-form>
          <label>来源名称<input name="name" required placeholder="例如：公开设计博客 RSS"></label>
          <label>来源 URL<input name="url" type="url" required placeholder="https://example.com"></label>
          <label>Fetch URL<input name="fetchUrl" type="url" required placeholder="https://example.com/feed"></label>
          <label>来源类型<select name="kind"><option value="metadata">metadata</option><option value="rss">rss</option><option value="sitemap">sitemap</option><option value="public_page">public_page</option><option value="public_api">public_api</option><option value="open_icon">open_icon</option></select></label>
          <label>Access<select name="accessMode"><option value="public_no_login">public_no_login</option><option value="authorized_api">authorized_api</option><option value="paid_license">paid_license</option><option value="policy_hold">policy_hold</option><option value="terms_review_required">terms_review_required</option><option value="robots_disallowed">robots_disallowed</option></select></label>
          <label>策略<select name="collectionPolicy"><option value="metadata_plus_deep_link">metadata_plus_deep_link</option><option value="public_api_allowed">public_api_allowed</option><option value="policy_hold">policy_hold</option><option value="authorized_api_required">authorized_api_required</option><option value="paid_license_required">paid_license_required</option></select></label>
          <label>资产保存<select name="assetStoragePolicy"><option value="none">none</option><option value="derived_features_only">derived_features_only</option><option value="bounded_png_frame">bounded_png_frame</option><option value="open_svg_with_license">open_svg_with_license</option></select></label>
          <label>License URL（仅开放 SVG 必填）<input name="licenseUrl" type="url" placeholder="https://license.example"></label>
          <label>Allowed use<input name="allowedUse" value="internal_reference_only"></label>
          <button type="submit">登记来源（本地）</button>
        </form>
      </details>
      <div class="design-source-list">
        <h3>来源注册表</h3>
        ${sources.length ? sources.map((source) => `<article class="design-source-row"><div><b>${escapeHtml(source.name || source.sourceKey)}</b><small>${escapeHtml(source.sourceKey)} · ${escapeHtml(source.kind)} · ${escapeHtml(source.accessMode)}</small></div><span class="design-policy-pill ${escapeAttr(source.accessMode === "public_no_login" ? "allowed" : "hold")}">${escapeHtml(source.collectionPolicy)}</span><small>${escapeHtml(source.assetStoragePolicy)} · ${escapeHtml(source.sourceHash || "")}</small></article>`).join("") : '<div class="empty">暂无来源。请先登记可审计的来源与策略；没有来源不会生成采集或设计结论。</div>'}
      </div>
      <div class="design-quality-list">
        <h3>质量与去重</h3>
        ${findings.length ? findings.map((item) => `<p class="${escapeAttr(item.severity || "warning")}">${escapeHtml(item.type)}: ${escapeHtml(item.sourceKey || "")}${item.count ? ` (${formatNumber(item.count)})` : ""}</p>`).join("") : '<p class="good">没有本地重复或缺 license 的登记项。</p>'}
      </div>
    </section>
  `;
}

function bindDesignIntelligenceControls(audit, state) {
  const panel = document.getElementById("designIntelligencePanel");
  if (!panel) return;
  const form = panel.querySelector("[data-design-source-form]");
  if (form) form.addEventListener("submit", (event) => registerDesignSource(event, audit));
}

async function refreshDesignIntelligence(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Design Intelligence 来源注册表...", "");
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/design-intelligence`, { cache: "no-store", headers: workbenchAuthHeaders() }, 1800);
    const state = await res.json().catch(() => ({}));
    if (!res.ok || !state.ok) throw new Error(state.error || `HTTP ${res.status}`);
    document.getElementById("designIntelligencePanel").innerHTML = renderDesignIntelligencePanel(state);
    bindDesignIntelligenceControls(audit, state);
    if (showStatus) setActionStatus("Design Intelligence 来源注册表已刷新。", "good");
  } catch (error) {
    const state = { ok: false, status: getActionError(error), sources: [], receipts: [], summary: {} };
    document.getElementById("designIntelligencePanel").innerHTML = renderDesignIntelligencePanel(state);
    bindDesignIntelligenceControls(audit, state);
    if (showStatus) setActionStatus(`Design Intelligence 未连接：${getActionError(error)}`, "bad");
  }
}

async function registerDesignSource(event, audit) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  await runAction("登记设计来源", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/design-intelligence/sources`, { method: "POST", cache: "no-store", headers: workbenchHeaders(), body: JSON.stringify(values) }, 3000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error((data.errors || []).join("；") || data.error || `HTTP ${res.status}`);
    await refreshDesignIntelligence(audit, false);
  }, "来源已在本地登记，并带有采集、资产与许可边界；没有执行网络采集。");
}

async function createDesignCollectionPlan(audit) {
  await runAction("生成限量设计采集计划", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/design-intelligence/plans`, { method: "POST", cache: "no-store", headers: workbenchHeaders(), body: JSON.stringify({ lane: "raw_daily", limit: 20 }) }, 3000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshDesignIntelligence(audit, false);
    await copyText(JSON.stringify(data, null, 2));
  }, "已生成并复制本地限量计划；它不执行网络请求。只有 public_no_login 且 policy 允许的元数据/深链来源会被选中。");
}

async function refreshCompetitorPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新竞品策略...", "");
  try {
    const state = await fetchCompetitorStrategy(audit.raw);
    document.getElementById("competitorPanel").innerHTML = renderCompetitorPanel(state);
    bindCompetitorControls(state, audit);
    if (showStatus) setActionStatus("竞品策略已刷新。", "good");
  } catch (error) {
    const errorState = { ok: false, status: getActionError(error) };
    document.getElementById("competitorPanel").innerHTML = renderCompetitorPanel(errorState);
    bindCompetitorControls(errorState, audit);
    if (showStatus) setActionStatus(`刷新竞品策略失败：${getActionError(error)}`, "bad");
  }
}

function bindCompetitorEvidenceButton(state, audit) {
  const btn = document.querySelector("[data-copy-competitor-evidence]");
  if (!btn) return;
  btn.addEventListener("click", () => copyCompetitorEvidenceChecklist(state, audit));
}

async function copyCompetitorEvidenceChecklist(state, audit) {
  const summary = state && state.summary ? state.summary : {};
  const hasCompetitorUrls = Number(summary.competitorPages || 0) > 0;
  const hasMissing = Number(summary.missing || 0) > 0;
  const hasWeak = Number(summary.weak || 0) > 0;
  const hasPatterns = state && Array.isArray(state.longTailPatterns) && state.longTailPatterns.length > 0;
  const lines = [
    "SEO Copilot Competitor Evidence Checklist",
    "",
    `Site: ${audit && audit.raw ? audit.raw.host || safeHostname(audit.url) : ""}`,
    `Missing pages: ${formatNumber(summary.missing || 0)}`,
    `Weak pages: ${formatNumber(summary.weak || 0)}`,
    `Untapped keywords: ${formatNumber(summary.untapped || 0)}`,
    `Competitor pages with URLs: ${formatNumber(summary.competitorPages || 0)}`,
    "",
    "Evidence status:",
    hasCompetitorUrls ? "- [x] Competitor URL evidence exists from Keyword Gap / SERP imports." : "- [ ] Import Keyword Gap CSV with Competitor URL and Competitor Position.",
    hasPatterns ? "- [x] Long-tail pattern evidence exists from imported keyword rows." : "- [ ] Import Keyword Magic / Keyword Overview rows to extract repeated long-tail structures.",
    hasMissing ? "- [x] Missing landing page opportunities are visible." : "- [ ] Import Keyword Gap rows where competitors rank and owned URL is blank.",
    hasWeak ? "- [x] Weak landing page opportunities are visible." : "- [ ] Import Position Tracking / Keyword Gap rows to compare my rank vs competitor rank.",
    "",
    "Next imports for stronger competitor strategy:",
    "- Keyword Gap CSV: Keyword, Volume, KD, Intent, My Position, My URL, Competitor, Competitor Position, Competitor URL.",
    "- Position Tracking CSV: current rank, previous rank, difference, owned URL.",
    "- SERP Evidence CSV: competitor URLs, PAA, AI Overview, title/meta patterns.",
    "- Backlink Analytics/Audit CSV: competitor link opportunities and risk review.",
    "- AI Visibility CSV: competitors mentioned, citation URLs, prompt gaps.",
    "",
    "Integrity rules:",
    "- Do not invent competitor URLs, ranks, backlinks, AI mentions, clicks, or traffic.",
    "- Competitor true clicks require competitor GSC/GA4/log access; otherwise show only estimates with labels.",
    "- Refresh Competitor Strategy after importing new evidence, then generate tasks/briefs from imported rows."
  ];
  await runAction("复制竞品证据清单", () => copyText(lines.join("\n")), "已复制竞品证据清单。它只列出缺口和导入要求，不会伪造竞品数据。");
}

async function refreshVerificationPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新闭环验证中心...", "");
  try {
    const state = await fetchVerificationCenter(audit.raw);
    document.getElementById("verificationPanel").innerHTML = renderVerificationPanel(state, verificationCenterFilter);
    bindVerificationCenterControls(state);
    if (showStatus) setActionStatus("闭环验证中心已刷新。", "good");
  } catch (error) {
    document.getElementById("verificationPanel").innerHTML = renderVerificationPanel({ ok: false, status: getActionError(error) }, verificationCenterFilter);
    if (showStatus) setActionStatus(`刷新闭环验证失败：${getActionError(error)}`, "bad");
  }
}

async function refreshPrdCoveragePanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 PRD 覆盖中心...", "");
  try {
    const state = await fetchPrdCoverage(audit.raw);
    prdCoverageFilter = normalizePrdCoverageFilter(prdCoverageFilter);
    document.getElementById("prdCoveragePanel").innerHTML = renderPrdCoveragePanel(state, prdCoverageFilter);
    bindPrdCoverageControls(state, audit);
    if (showStatus) setActionStatus("PRD 覆盖中心已刷新。注意：这里列 verifier 文件和边界，不代表刚刚执行了测试。", "good");
  } catch (error) {
    document.getElementById("prdCoveragePanel").innerHTML = renderPrdCoveragePanel({ ok: false, status: getActionError(error) }, prdCoverageFilter);
    if (showStatus) setActionStatus(`刷新 PRD 覆盖失败：${getActionError(error)}`, "bad");
  }
}

async function refreshVerifierRuns(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新 Verifier 运行中心...", "");
  try {
    const state = await fetchVerifierRuns();
    document.getElementById("verifierRunPanel").innerHTML = renderVerifierRunPanel(state);
    bindVerifierRunPanelControls(audit);
    if (showStatus) setActionStatus("Verifier 运行中心已刷新。", "good");
  } catch (error) {
    document.getElementById("verifierRunPanel").innerHTML = renderVerifierRunPanel({ ok: false, status: getActionError(error) });
    if (showStatus) setActionStatus(`刷新 Verifier 运行失败：${getActionError(error)}`, "bad");
  }
}

async function runQuickVerifiers(audit) {
  await runSelectedVerifierSuite(audit, { suite: "quick", includeNetwork: false, label: "Quick Verifiers" });
}

async function runSelectedVerifierSuite(audit, override = null) {
  const panel = document.getElementById("verifierRunPanel");
  const suite = override && override.suite || panel?.querySelector("#verifierSuiteSelect")?.value || "quick";
  const includeNetwork = Boolean(override && override.includeNetwork) || Boolean(panel?.querySelector("#verifierIncludeNetwork")?.checked);
  const label = override && override.label || `${suite} Verifiers`;
  await runAction(`运行 ${label}`, async () => {
    const beforeState = await fetchVerifierRuns();
    const selectedSuite = (beforeState.suites || []).find((item) => item.name === suite);
    if (selectedSuite && selectedSuite.includesPrivilegedLocalVerifier && !includeNetwork) {
      throw new Error("这个 suite 包含本机 Chrome / localhost privileged verifier。请勾选权限确认后再运行。");
    }
    const run = await postVerifierRun({ suite, includeNetwork, requestedBy: "workbench_ui" });
    const proofAttach = await postPrdVerifierProofAttach(audit);
    run.proofAttach = proofAttach;
    document.getElementById("verifierRunPanel").innerHTML = renderVerifierRunPanel({ latest: run, proofAttach, suites: beforeState.suites || [], selectedSuite: suite });
    bindVerifierRunPanelControls(audit);
    await refreshPrdCoveragePanel(audit, false);
    await refreshWorkbenchTasks(audit, false);
    await refreshVerificationCenter(audit, false);
    await refreshChangeLogPanel(audit, false);
    await copySensitiveExportText("Verifier 运行报告", formatVerifierRunReport(run, proofAttach), audit, { includeNotice: true });
    return { run, proofAttach };
  }, `${label} 已真实运行并写入工作台；已尝试把匹配的 verifier proof 附到 PRD 覆盖任务。注意：这证明实现检查通过，不证明排名/点击/收录已经改善，也不会自动标记 verified。`);
}

function bindVerifierRunPanelControls(audit) {
  const panel = document.getElementById("verifierRunPanel");
  if (!panel || panel.dataset.verifierRunBound === "true") return;
  panel.dataset.verifierRunBound = "true";
  panel.addEventListener("change", (event) => {
    const select = event.target.closest && event.target.closest("#verifierSuiteSelect");
    if (!select) return;
    fetchVerifierRuns().then((state) => {
      panel.innerHTML = renderVerifierRunPanel({ ...state, selectedSuite: select.value });
      bindVerifierRunPanelControls(audit);
    }).catch(() => {});
  });
  panel.addEventListener("click", (event) => {
    const runBtn = event.target.closest && event.target.closest("[data-run-selected-verifiers]");
    if (runBtn) runSelectedVerifierSuite(audit);
    const copyBtn = event.target.closest && event.target.closest("[data-copy-verifier-report]");
    if (copyBtn) copyLatestVerifierRunReport(audit);
  });
}

async function copyLatestVerifierRunReport(audit) {
  await runAction("复制 Verifier 运行报告", async () => {
    const state = await fetchVerifierRuns();
    const latest = state.latest || null;
    if (!latest) throw new Error("还没有 verifier 运行记录。");
    await copySensitiveExportText("Verifier 运行报告", formatVerifierRunReport(latest, latest.proofAttach), audit, { includeNotice: true });
  }, "已复制最新 Verifier 运行报告。");
}

function formatVerifierRunReport(run, proofAttach = null) {
  if (!run) return "# SEO Copilot Verifier Run\n\nNo verifier run available.";
  const attach = proofAttach || run.proofAttach || null;
  return [
    "# SEO Copilot Verifier Run",
    "",
    `Run ID: ${run.id || "—"}`,
    `Mode: ${run.mode || "allowlist_node_verifier"}`,
    `Suite: ${run.suite || "—"}`,
    `Status: ${run.summary && run.summary.status || "indeterminate"}`,
    `Started: ${run.startedAt || "—"}`,
    `Finished: ${run.finishedAt || "—"}`,
    `Duration ms: ${run.durationMs || 0}`,
    `Passed files: ${run.passed == null ? "unknown" : run.passed}`,
    `Failed files: ${run.failed == null ? "unknown" : run.failed}`,
    `Indeterminate files: ${run.indeterminate == null ? "unknown" : run.indeterminate}`,
    `Total files: ${run.total == null ? "unknown" : run.total}`,
    `Passed assertions: ${run.assertionSummary && run.assertionSummary.passed != null ? run.assertionSummary.passed : "unknown"}`,
    `Failed assertions: ${run.assertionSummary && run.assertionSummary.failed != null ? run.assertionSummary.failed : "unknown"}`,
    "",
    "PRD Proof Attach:",
    attach ? `- updated: ${attach.updated || 0}` : "- not run in this UI action",
    attach ? `- skipped: ${attach.skipped || 0}` : "- skipped: —",
    attach ? `- noMatch: ${attach.noMatch || 0}` : "- noMatch: —",
    attach ? `- run: ${attach.run && attach.run.id || "—"}` : "- run: —",
    "- boundary: proof attach does not mark tasks verified and does not prove live SEO outcomes.",
    "",
    "Local Permission Notes:",
    ...((run.results || []).filter((row) => row.requiresLocalPermission).map((row) => `- ${row.file}: ${row.ok ? "passed" : "failed"}; ${row.failureNote || "Requires local Chrome or localhost permission."}`)),
    ...((run.results || []).some((row) => row.requiresLocalPermission) ? [] : ["- none"]),
    "",
    "Files:",
    ...((run.results || []).map((row) => `- ${row.resultStatus === "passed" ? "[x]" : "[ ]"} ${row.file}: status=${row.resultStatus || "indeterminate"}, passedAssertions=${row.passedAssertions ?? row.passCount ?? "unknown"}, failedAssertions=${row.failedAssertions ?? row.failCount ?? "unknown"}, ms=${row.durationMs || 0}${row.requiresLocalPermission ? ", local-permission=yes" : ""}`)),
    "",
    "Failure tails:",
    ...((run.results || []).filter((row) => row.resultStatus !== "passed").map((row) => [`## ${row.file} [${row.resultStatus || "indeterminate"}]`, row.failureNote || "", row.logTail || ""].join("\n"))),
    "",
    "Boundary:",
    ...Object.entries(run.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`),
    "",
    "Integrity:",
    ...((run.integrity || []).map((item) => `- ${item}`))
  ].join("\n");
}

async function runQualityScan(audit) {
  await runAction("运行内容质量评分", async () => {
    const state = await postContentQuality(audit.raw);
    document.getElementById("qualityPanel").innerHTML = renderQualityPanel(state, qualityFilter);
    bindQualityControls(state);
    await refreshWorkbenchTasks(audit, false);
    await refreshJobsPanel(audit, false);
  }, "内容质量评审已运行。低置信度或近重复信号只生成 P2 人工调查，不授权 rewrite、noindex、merge、建页或发布。");
}

async function refreshQualityPanel(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新内容质量评分...", "");
  try {
    const state = await fetchContentQuality(audit.raw);
    document.getElementById("qualityPanel").innerHTML = renderQualityPanel(state, qualityFilter);
    bindQualityControls(state);
    if (showStatus) setActionStatus("内容质量评分已刷新。", "good");
  } catch (error) {
    document.getElementById("qualityPanel").innerHTML = renderQualityPanel({ ok: false, status: getActionError(error) }, qualityFilter);
    if (showStatus) setActionStatus(`刷新内容质量失败：${getActionError(error)}`, "bad");
  }
}

async function refreshWorkbenchTasks(audit, showStatus = true) {
  if (showStatus) setActionStatus("正在刷新任务队列...", "");
  try {
    const tasks = await fetchWorkbenchTasks(audit.raw);
    if (!tasks || tasks.ok !== true) throw new Error(tasks && (tasks.error || tasks.status) || "任务队列回读失败");
    document.getElementById("taskPanel").innerHTML = renderTaskPanel(tasks, taskFilter);
    bindTaskPanelControls(audit, tasks);
    bindEvidenceButtons(audit, tasks);
    if (showStatus) setActionStatus("任务队列已刷新。", "good");
    return { ok: true, state: "available", count: tasks.tasks.length };
  } catch (error) {
    const message = getActionError(error);
    document.getElementById("taskPanel").innerHTML = renderTaskPanel({ tasks: [] });
    if (showStatus) setActionStatus(`刷新任务失败：${getActionError(error)}`, "bad");
    return { ok: false, state: "unavailable", error: message };
  }
}

async function copyWorkbenchReport(audit) {
  await runAction("复制工作台报告", async () => {
    const report = await fetchWorkbenchReport(audit.raw);
    if (!report.ok || !report.markdown) throw new Error(report.error || report.status || "report unavailable");
    await copySensitiveExportText("工作台 Markdown 报告", report.markdown, audit, { includeNotice: true });
  }, "已复制工作台 Markdown 报告。导出前已提示可能包含敏感运营数据。");
}

async function copyVerificationReport(audit) {
  await runAction("复制验证报告", async () => {
    const report = await fetchVerificationReport(audit.raw);
    if (!report.ok) throw new Error(report.error || report.status || "verification report unavailable");
    await copySensitiveExportText("闭环验证报告", formatVerificationReport(report), audit, { includeNotice: true });
  }, "已复制闭环验证报告。导出前已提示可能包含敏感运营数据。");
}

async function copyExcelReport(audit) {
  await runAction("复制 Excel 报告", async () => {
    const report = await fetchWorkbenchReportExports(audit.raw);
    const file = report.files && report.files.excel;
    if (!report.ok || !file || !file.content) throw new Error(report.error || report.status || "excel export unavailable");
    await copySensitiveExportText("Excel XML 报告", file.content, audit, { includeNotice: false });
  }, "已复制 Excel XML 报告。导出前已提示可能包含敏感运营数据；保存为 .xls 可用 Excel / Numbers 打开。");
}

async function copyPdfReport(audit) {
  await runAction("复制 PDF 报告", async () => {
    const report = await fetchWorkbenchReportExports(audit.raw);
    const file = report.files && report.files.pdf;
    if (!report.ok || !file || !file.contentBase64) throw new Error(report.error || report.status || "pdf export unavailable");
    await copySensitiveExportText("PDF base64 报告", [
      `filename: ${file.filename}`,
      `mimeType: ${file.mimeType}`,
      `encoding: ${file.encoding}`,
      `byteLength: ${file.byteLength}`,
      "",
      file.contentBase64
    ].join("\n"), audit, { includeNotice: false });
  }, "已复制真实 PDF 的 base64 内容和文件名。导出前已提示可能包含敏感运营数据；它不是打印 HTML。");
}

async function copyPrintReport(audit) {
  await runAction("复制打印 HTML", async () => {
    const report = await fetchWorkbenchReportExports(audit.raw);
    const file = report.files && report.files.html;
    if (!report.ok || !file || !file.content) throw new Error(report.error || report.status || "print html unavailable");
    await copySensitiveExportText("打印 HTML 报告", file.content, audit, { includeNotice: false });
  }, "已复制打印友好 HTML。导出前已提示可能包含敏感运营数据；用浏览器打开后可打印/另存为 PDF。");
}

async function copyTaskReport(audit) {
  await runAction("复制任务报告", async () => {
    const report = await fetchTaskReport(audit.raw);
    if (!report.ok || !report.markdown) throw new Error(report.error || report.status || "task report unavailable");
    await copySensitiveExportText("任务 Markdown 报告", report.markdown, audit, { includeNotice: true });
  }, "已复制任务 Markdown 报告。导出前已提示可能包含敏感运营数据。");
}

async function copyBriefReport(audit) {
  await runAction("复制 Brief 报告", async () => {
    const report = await fetchBriefReport(audit.raw);
    if (!report.ok || !report.markdown) throw new Error(report.error || report.status || "brief report unavailable");
    await copySensitiveExportText("内容 Brief Markdown 报告", report.markdown, audit, { includeNotice: true });
  }, "已复制内容 Brief Markdown 报告。导出前已提示可能包含敏感运营数据。");
}

async function copyTaskCsv(audit) {
  await runAction("复制任务 CSV", async () => {
    const report = await fetchTaskReport(audit.raw);
    if (!report.ok || !report.csv) throw new Error(report.error || report.status || "task csv unavailable");
    await copySensitiveExportText("任务 CSV", report.csv, audit, { includeNotice: false });
  }, "已复制任务 CSV。导出前已提示可能包含敏感运营数据。");
}

async function dryRunExternalIssues(audit) {
  const provider = selectedExternalIssueProvider();
  await runAction("外部 Issue dry-run", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/external-issues/dry-run`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        provider,
        host: audit.raw.host || safeHostname(audit.url),
        limit: 30
      })
    }, 6000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    externalIssueFilter = normalizeSimplePageFilter(externalIssueFilter, 12);
    document.getElementById("externalIssuePanel").innerHTML = renderExternalIssuePanel(data, externalIssueFilter);
    bindExternalIssuePanelControls(audit, data);
    await copySensitiveExportText("外部 Issue dry-run payload", formatExternalIssueDryRun(data), audit, { includeNotice: true });
  }, "Issue dry-run 已完成并复制 payload。导出前已提示可能包含敏感运营数据；没有调用外部 API，也没有创建任何 issue。");
}

async function liveCreateExternalIssues(audit) {
  const provider = selectedExternalIssueProvider();
  const confirmInput = document.getElementById("externalIssueLiveConfirmInput");
  const confirmation = confirmInput ? String(confirmInput.value || "").trim() : "";
  await runAction("外部 Issue live create", async () => {
    if (confirmation !== "CREATE EXTERNAL ISSUES") {
      throw new Error("请输入精确确认短语 CREATE EXTERNAL ISSUES。这个操作会调用外部 GitHub/Jira/Linear API。");
    }
    const res = await fetchWithTimeout(`${workbenchApiBase()}/external-issues/live-create`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        provider,
        host: audit.raw.host || safeHostname(audit.url),
        limit: 10,
        confirmLiveCreate: confirmation
      })
    }, 12000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 207 || !data.mode) throw new Error(data.error || `HTTP ${res.status}`);
    externalIssueFilter = normalizeSimplePageFilter(externalIssueFilter, 12);
    document.getElementById("externalIssuePanel").innerHTML = renderExternalIssuePanel({
      ...data,
      payloads: (data.created || []).map((item) => ({
        taskId: item.taskId,
        provider: data.provider,
        endpoint: item.externalUrl || item.externalId || "created",
        payload: { title: item.title || item.externalId || "Created external issue" }
      })),
      checks: [
        { label: "External API called", ok: true, evidence: "Explicit confirmation was supplied." },
        { label: "Secrets returned", ok: false, evidence: "No token value returned or stored in the UI." },
        { label: "SEO verification", ok: false, evidence: "Issue creation is not SEO outcome proof." }
      ],
      configErrors: (data.failed || []).map((row) => `${row.taskId}: ${row.error}`)
    }, externalIssueFilter);
    bindExternalIssuePanelControls(audit, null);
    await refreshChangeLogPanel(audit, false);
    await copySensitiveExportText("外部 Issue live create 结果", formatExternalIssueLiveCreate(data), audit, { includeNotice: true });
  }, "Issue live create 已完成或部分完成；结果已复制。SEO Copilot 任务仍需要实现和可追踪 proof 才能 Verified。");
}

function bindExternalIssuePanelControls(audit, state = null) {
  const panel = document.getElementById("externalIssuePanel");
  if (!panel || panel.dataset.externalIssueBound === "true") return;
  panel.dataset.externalIssueBound = "true";
  const rerender = () => {
    if (!state) return;
    panel.dataset.externalIssueBound = "";
    panel.innerHTML = renderExternalIssuePanel(state, externalIssueFilter);
    bindExternalIssuePanelControls(audit, state);
  };
  const readFilter = (pageOverride = 1) => normalizeSimplePageFilter({
    page: pageOverride,
    pageSize: panel.querySelector("#externalIssuePageSize") ? panel.querySelector("#externalIssuePageSize").value || "12" : externalIssueFilter.pageSize || 12
  }, 12);
  const pageSize = panel.querySelector("#externalIssuePageSize");
  if (pageSize) pageSize.addEventListener("change", () => {
    externalIssueFilter = readFilter(1);
    rerender();
  });
  panel.addEventListener("click", (event) => {
    const prevBtn = event.target.closest && event.target.closest("[data-external-issue-page-prev]");
    if (prevBtn) {
      externalIssueFilter = readFilter(Math.max(1, normalizeSimplePageFilter(externalIssueFilter, 12).page - 1));
      rerender();
      return;
    }
    const nextBtn = event.target.closest && event.target.closest("[data-external-issue-page-next]");
    if (nextBtn) {
      externalIssueFilter = readFilter(normalizeSimplePageFilter(externalIssueFilter, 12).page + 1);
      rerender();
      return;
    }
    const readinessBtn = event.target.closest && event.target.closest("[data-copy-external-issue-readiness]");
    if (readinessBtn) copyExternalIssueReadiness(audit);
    const liveCreateBtn = event.target.closest && event.target.closest("[data-live-create-external-issues]");
    if (liveCreateBtn) liveCreateExternalIssues(audit);
  });
  panel.addEventListener("submit", (event) => {
    const form = event.target.closest && event.target.closest("[data-external-issue-config-form]");
    if (!form) return;
    event.preventDefault();
    saveExternalIssueConfigFromForm(form, audit);
  });
}

async function copyExternalIssueReadiness(audit) {
  const provider = selectedExternalIssueProvider();
  await runAction("复制 Issue Live Readiness", async () => {
    const state = await fetchExternalIssueReadiness(audit.raw, provider);
    externalIssueFilter = normalizeSimplePageFilter(externalIssueFilter, 12);
    document.getElementById("externalIssuePanel").innerHTML = renderExternalIssuePanel(state, externalIssueFilter);
    bindExternalIssuePanelControls(audit, state);
    await copySensitiveExportText("外部 Issue live readiness", formatExternalIssueReadiness(state), audit, { includeNotice: true });
  }, "已复制 Issue live readiness。它没有调用外部 API，也没有创建 GitHub/Jira/Linear issue。");
}

async function saveExternalIssueConfigFromForm(form, audit) {
  const provider = selectedExternalIssueProvider();
  const formData = new FormData(form);
  const payload = { provider };
  ["owner", "repo", "baseUrl", "projectKey", "email", "teamId"].forEach((key) => {
    const value = String(formData.get(key) || "").trim();
    if (value) payload[key] = value;
  });
  await runAction("保存 Issue 非敏感配置", async () => {
    const saveRes = await fetchWithTimeout(`${workbenchApiBase()}/external-issues/config/public`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 5000);
    const saved = await saveRes.json().catch(() => ({}));
    if (!saveRes.ok || !saved.ok) throw new Error(saved.error || `HTTP ${saveRes.status}`);
    const readiness = await fetchExternalIssueReadiness(audit.raw, provider);
    externalIssueFilter = normalizeSimplePageFilter(externalIssueFilter, 12);
    document.getElementById("externalIssuePanel").innerHTML = renderExternalIssuePanel(readiness, externalIssueFilter);
    bindExternalIssuePanelControls(audit, readiness);
    await refreshChangeLogPanel(audit, false);
  }, "Issue 非敏感配置已保存，并完成 live readiness 校验。没有保存 token，也没有创建外部 issue。");
}

function selectedExternalIssueProvider() {
  const select = document.getElementById("externalIssueProviderSelect");
  const provider = select ? String(select.value || "github").trim().toLowerCase() : "github";
  return ["github", "jira", "linear"].includes(provider) ? provider : "github";
}

function externalIssueProviderLabel() {
  const provider = selectedExternalIssueProvider();
  if (provider === "jira") return "Jira";
  if (provider === "linear") return "Linear";
  return "GitHub";
}

function formatExternalIssueDryRun(state) {
  return [
    "# SEO Copilot External Issue Dry Run",
    "",
    `Provider: ${state.provider || "—"}`,
    `Mode: ${state.mode || "dry_run"}`,
    `Can create live: ${state.canCreateLive ? "yes" : "no"}`,
    `Task count: ${state.taskCount || 0}`,
    `Config errors: ${(state.configErrors || []).join("; ") || "none"}`,
    "",
    "Integrity:",
    "- No external API was called.",
    "- No GitHub/Jira/Linear issue was created.",
    "- Verified still requires proof inside SEO Copilot.",
    "",
    "```json",
    JSON.stringify(state.payloads || [], null, 2),
    "```"
  ].join("\n");
}

function formatExternalIssueLiveCreate(state) {
  return [
    "# SEO Copilot External Issue Live Create",
    "",
    `Provider: ${state.provider || "—"}`,
    `Mode: ${state.mode || "live_create"}`,
    `Run ID: ${state.runId || "—"}`,
    `Task count: ${state.taskCount || 0}`,
    `Created: ${state.createdCount || 0}`,
    `Failed: ${state.failedCount || 0}`,
    "",
    "Created:",
    ...((state.created || []).map((row) => `- ${row.taskId}: ${row.externalUrl || row.externalId || "created"}`)),
    "",
    "Failed:",
    ...((state.failed || []).map((row) => `- ${row.taskId}: ${row.error || "failed"}`)),
    "",
    "Boundary:",
    "- External issue creation is workflow evidence only.",
    "- It is not ranking, click, revenue, indexation, backlink, AI visibility, or implementation proof.",
    "- SEO Copilot tasks still require traceable implementation/outcome proof before Verified."
  ].join("\n");
}

function formatExternalIssueReadiness(state) {
  return [
    "# SEO Copilot External Issue Live Readiness",
    "",
    `Provider: ${state.provider || "—"}`,
    `Mode: ${state.mode || "readiness_only"}`,
    `Can create live: ${state.canCreateLive ? "yes" : "no"}`,
    `Config errors: ${(state.configErrors || []).join("; ") || "none"}`,
    "",
    "Checks:",
    ...((state.checks || []).map((item) => `- ${item.ok ? "[x]" : "[ ]"} ${item.label}: ${item.evidence || "—"}`)),
    "",
    "Runbook:",
    state.runbook || "—",
    "",
    "curl previews without real tokens:",
    ...((state.curlPreviews || []).map((item) => ["```bash", item, "```"].join("\n"))),
    "",
    "Boundary:",
    ...Object.entries(state.boundary || {}).map(([key, value]) => `- ${key}: ${value ? "yes" : "no"}`)
  ].join("\n");
}

async function buildSqliteMirrorFromWorkbench() {
  await runAction("生成 SQLite 镜像", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/db/sqlite-mirror`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({})
    }, 8000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await copySensitiveExportText("SQLite 镜像路径与表统计", [
      `SQLite mirror: ${data.path}`,
      `Generated at: ${data.generatedAt}`,
      `Tables: ${(data.tables || []).join(", ")}`,
      `Counts: ${JSON.stringify(data.counts || {})}`,
      data.note || ""
    ].join("\n"), { raw: { host: "" } }, { includeNotice: true });
  }, "已生成 SQLite 镜像，并复制路径/表/行数。导出前已提示可能包含本机路径和敏感运营数据。");
}

async function copyDbBackup(audit) {
  await runAction("复制 DB 备份", async () => {
    const backup = await fetchDbBackup();
    await copySensitiveExportText("Workbench DB JSON 备份", JSON.stringify(backup, null, 2), audit, { jsonPayload: true });
  }, "已复制 Workbench DB JSON 备份。导出前已提示可能包含敏感运营数据。");
}

async function previewDbRestore(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("预检恢复备份", async () => {
    const text = await file.text();
    let backup = null;
    try {
      backup = JSON.parse(text);
    } catch (_error) {
      throw new Error("备份文件不是合法 JSON。");
    }
    const mode = selectedDbRestoreMode();
    const plan = await postDbRestorePlan({ backup, mode });
    pendingDbRestore = { backup, mode, plan };
    const confirmBtn = document.getElementById("restoreDbConfirmBtn");
    if (confirmBtn) confirmBtn.disabled = !plan.ok;
    const phraseInput = document.getElementById("restoreDbConfirmPhraseInput");
    if (phraseInput) {
      phraseInput.value = "";
      phraseInput.placeholder = plan.confirmation || "RESTORE MERGE";
    }
    document.getElementById("dbRestorePanel").innerHTML = renderDbRestorePanel(pendingDbRestore);
    await copySensitiveExportText("Workbench DB 恢复预检", formatDbRestorePlan(plan), audit, { includeNotice: true });
  }, "已完成恢复预检并复制计划。还没有写入 DB；确认恢复前请检查 counts 和模式。");
}

function selectedDbRestoreMode() {
  const select = document.getElementById("restoreDbModeSelect");
  const mode = select ? String(select.value || "merge").trim().toLowerCase() : "merge";
  return mode === "replace" ? "replace" : "merge";
}

async function confirmDbRestore(audit) {
  if (!pendingDbRestore || !pendingDbRestore.plan) {
    setActionStatus("没有可确认的恢复预检。请先点击“预检恢复备份”。", "bad");
    return;
  }
  const phrase = pendingDbRestore.plan.confirmation || "RESTORE MERGE";
  const phraseInput = document.getElementById("restoreDbConfirmPhraseInput");
  const typed = phraseInput ? phraseInput.value : "";
  if (String(typed).trim() !== phrase) {
    setActionStatus("确认短语不匹配，恢复已取消。", "bad");
    return;
  }
  await runAction("确认恢复备份", async () => {
    const result = await postDbRestore({ backup: pendingDbRestore.backup, mode: pendingDbRestore.mode, confirmPhrase: phrase });
    pendingDbRestore = null;
    const confirmBtn = document.getElementById("restoreDbConfirmBtn");
    if (confirmBtn) confirmBtn.disabled = true;
    if (phraseInput) phraseInput.value = "";
    document.getElementById("dbRestorePanel").innerHTML = renderDbRestorePanel(null);
    await copySensitiveExportText("Workbench DB 恢复结果", formatDbRestorePlan(result), audit, { includeNotice: true });
    await refreshJobsPanel(audit, false);
    await refreshChangeLogPanel(audit, false);
    await refreshWorkbenchTasks(audit, false);
  }, "Workbench DB 备份已恢复，并复制恢复结果。外部 GSC SQLite、CSV、截图和源码仓库没有被恢复或覆盖。");
}

function formatDbRestorePlan(plan) {
  const counts = plan.counts || {};
  const rows = Object.keys(counts).sort().map((key) => {
    const row = counts[key] || {};
    return `- ${key}: current=${row.current || 0}, incoming=${row.incoming || 0}, duplicate=${row.duplicate || 0}, willAdd=${row.willAdd || 0}, after=${row.after || 0}`;
  });
  return [
    "# SEO Copilot Workbench DB Restore",
    "",
    `Mode: ${plan.mode || "dry_run"}`,
    `Restore mode: ${plan.restoreMode || "merge"}`,
    `Destructive: ${plan.destructive ? "yes" : "no"}`,
    `Total incoming: ${plan.totalIncoming || 0}`,
    `Total added: ${plan.totalAdded || 0}`,
    `Total duplicates: ${plan.totalDuplicates || 0}`,
    `Confirmation: ${plan.confirmation || "—"}`,
    plan.error ? `Error: ${plan.error}` : "",
    "",
    "Counts:",
    ...(rows.length ? rows : ["- none"]),
    "",
    "Integrity:",
    ...((plan.integrity || []).map((item) => `- ${item}`))
  ].filter(Boolean).join("\n");
}

function bindTaskPanelControls(audit, taskState) {
  bindTaskFilterControls(audit, taskState);
  bindTaskActionButtons(audit);
  bindIssuePayloadButton(taskState);
}

function bindTaskFilterControls(audit, taskState) {
  const status = document.getElementById("taskStatusFilter");
  const priority = document.getElementById("taskPriorityFilter");
  const source = document.getElementById("taskSourceFilter");
  const proof = document.getElementById("taskProofFilter");
  const query = document.getElementById("taskSearchFilter");
  const pageSize = document.getElementById("taskPageSize");
  if (!status || !priority || !source || !proof || !query || !pageSize) return;
  const readFilter = (pageOverride = 1) => normalizeTaskFilter({
    status: status.value || "open",
    priority: priority.value || "all",
    source: source.value || "all",
    proof: proof.value || "all",
    query: query.value || "",
    pageSize: pageSize.value || "12",
    page: pageOverride
  });
  const rerender = () => {
    taskFilter = readFilter(1);
    activeTaskProofFormId = "";
    activeTaskAssignFormId = "";
    document.getElementById("taskPanel").innerHTML = renderTaskPanel(taskState, taskFilter);
    bindTaskPanelControls(audit, taskState);
  };
  status.addEventListener("change", rerender);
  priority.addEventListener("change", rerender);
  source.addEventListener("change", rerender);
  proof.addEventListener("change", rerender);
  query.addEventListener("input", rerender);
  pageSize.addEventListener("change", rerender);
  const prev = document.querySelector("[data-task-page-prev]");
  const next = document.querySelector("[data-task-page-next]");
  if (prev) prev.addEventListener("click", () => {
    taskFilter = readFilter(Math.max(1, normalizeTaskFilter(taskFilter).page - 1));
    document.getElementById("taskPanel").innerHTML = renderTaskPanel(taskState, taskFilter);
    bindTaskPanelControls(audit, taskState);
  });
  if (next) next.addEventListener("click", () => {
    taskFilter = readFilter(normalizeTaskFilter(taskFilter).page + 1);
    document.getElementById("taskPanel").innerHTML = renderTaskPanel(taskState, taskFilter);
    bindTaskPanelControls(audit, taskState);
  });
}

function bindTaskActionButtons(audit) {
  document.querySelectorAll("[data-task-status][data-task-id]").forEach((btn) => {
    btn.addEventListener("click", () => updateWorkbenchTask(audit, btn.dataset.taskId, btn.dataset.taskStatus));
  });
  document.querySelectorAll("[data-task-proof-form][data-task-id]").forEach((form) => {
    form.addEventListener("submit", (event) => submitTaskProofForm(event, audit, form));
  });
  document.querySelectorAll("[data-task-proof-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTaskProofFormId = "";
      if (currentAudit) refreshWorkbenchTasks(currentAudit, false);
    });
  });
  document.querySelectorAll("[data-task-assign-form][data-task-id]").forEach((form) => {
    form.addEventListener("submit", (event) => submitTaskAssignForm(event, audit, form));
  });
  document.querySelectorAll("[data-task-assign-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTaskAssignFormId = "";
      if (currentAudit) refreshWorkbenchTasks(currentAudit, false);
    });
  });
  document.querySelectorAll("[data-task-assign][data-task-id]").forEach((btn) => {
    btn.addEventListener("click", () => assignWorkbenchTask(audit, btn.dataset.taskId, btn.dataset.taskOwner || "", btn.dataset.taskDue || ""));
  });
  document.querySelectorAll("[data-task-template][data-task-id]").forEach((btn) => {
    btn.addEventListener("click", () => copyFrameworkTemplateForTask(audit, btn.dataset.taskId));
  });
}

function bindIssuePayloadButton(taskState) {
  const btn = document.querySelector("[data-copy-issue-payloads]");
  if (!btn) return;
  btn.addEventListener("click", () => copyIssuePayloads(taskState));
}

async function copyIssuePayloads(taskState) {
  const allTasks = taskState && Array.isArray(taskState.tasks) ? taskState.tasks : [];
  const tasks = filterWorkbenchTasks(allTasks, taskFilter)
    .filter((task) => isTaskOpen(task))
    .slice(0, 30);
  if (!tasks.length) {
    setActionStatus("当前筛选下没有可复制的 open task。", "bad");
    return;
  }
  await runAction("复制外部 Issue 包", async () => {
    await copySensitiveExportText("外部 Issue 包", formatIssuePayloads(tasks), { raw: { host: tasks[0].host || "", url: tasks[0].url || "" } }, { includeNotice: true });
  }, `已复制 ${tasks.length} 条 GitHub/Jira/Linear 友好的 Issue 包。导出前已提示可能包含敏感运营数据；未调用外部 API，也没有伪造创建结果。`);
}

function formatIssuePayloads(tasks) {
  const payloads = tasks.map((task) => ({
    title: `[${task.priority || "P2"}] ${task.title || task.keyword || "SEO task"}`,
    labels: ["seo", String(task.priority || "P2").toLowerCase(), String(task.source || "workbench").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()],
    url: task.url || "",
    keyword: task.keyword || "",
    assignee: task.owner || "",
    dueDate: task.dueDate || "",
    body: [
      `Source: ${task.source || "workbench"}`,
      `URL: ${task.url || "—"}`,
      `Keyword: ${task.keyword || "—"}`,
      `Evidence ID: ${task.evidenceId || "—"}`,
      `Proof status: ${task.proof && task.proof.status || "missing"}`,
      `Automation permission: ${task.automationPermission || "propose"}`,
      `Outcome eligible: ${task.outcomeEligible === false ? "no - investigation only" : "not excluded"}`,
      `UX Guard required: ${task.uxGuardRequired ? "yes for any visible change" : "not declared"}`,
      `Apply approval required: ${task.applyApprovalRequired ? "yes" : "not declared"}`,
      `Publish approval required: ${task.publishApprovalRequired ? "yes" : "not declared"}`,
      `Causal claim allowed: ${task.causalClaimAllowed === true ? "yes" : "no"}`,
      "",
      "Acceptance criteria:",
      ...(Array.isArray(task.verificationSteps) && task.verificationSteps.length ? task.verificationSteps.map((step) => `- [ ] ${step}`) : ["- [ ] Re-audit the affected URL", "- [ ] Attach proof before marking verified"]),
      "",
      "Integrity rule:",
      "- Do not mark this issue verified until a traceable, applicable proof artifact is attached.",
      "- Investigation completion is not an implemented change or an SEO outcome. Apply and publish approvals remain separate."
    ].join("\n")
  }));
  return [
    "# SEO Copilot External Issue Payloads",
    "",
    "These are copyable payloads for GitHub Issues, Jira, or Linear. No external API was called.",
    "",
    "```json",
    JSON.stringify(payloads, null, 2),
    "```",
    "",
    payloads.map((payload, index) => [
      `## ${index + 1}. ${payload.title}`,
      "",
      payload.body,
      "",
      `Labels: ${payload.labels.join(", ")}`
    ].join("\n")).join("\n\n")
  ].join("\n");
}

async function copyFrameworkTemplateForTask(audit, taskId) {
  if (!taskId) return;
  await runAction("复制框架修复模板", async () => {
    const template = await fetchFrameworkTemplate(audit.raw, taskId);
    if (!template.ok) throw new Error(template.error || template.status || "framework template unavailable");
    await copySensitiveExportText("框架修复模板", formatFrameworkTemplate(template), audit, { includeNotice: true });
  }, "已复制框架修复模板。导出前已提示可能包含敏感运营数据；请让开发按站点真实框架和路由约定审查后应用。");
}

async function assignWorkbenchTask(audit, taskId, currentOwner = "", currentDueDate = "") {
  if (!taskId) return;
  activeTaskAssignFormId = String(taskId);
  activeTaskProofFormId = "";
  await refreshWorkbenchTasks(audit, false);
  const form = document.querySelector(`[data-task-assign-form][data-task-id="${cssEscape(taskId)}"]`);
  const ownerInput = form && form.querySelector("[data-task-owner-input]");
  if (ownerInput && ownerInput.focus) ownerInput.focus();
  setActionStatus("请在任务卡片内设置负责人和截止日期。", "good");
}

async function submitTaskAssignForm(event, audit, form) {
  event.preventDefault();
  const taskId = form && form.dataset ? form.dataset.taskId : "";
  if (!taskId) return;
  const owner = readTaskProofField(form, "[data-task-owner-input]");
  const dueDate = readTaskProofField(form, "[data-task-due-input]");
  await runAction("更新任务负责人", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ owner, dueDate })
    }, 3500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    activeTaskAssignFormId = "";
    await refreshWorkbenchTasks(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, "任务负责人和截止日期已更新，并已刷新任务队列和 Change Log。");
}

async function updateWorkbenchTask(audit, taskId, status) {
  if (!taskId || !status) return;
  const payload = { status };
  if (status === "verified") {
    activeTaskProofFormId = String(taskId);
    activeTaskAssignFormId = "";
    await refreshWorkbenchTasks(audit, false);
    const form = document.querySelector(`[data-task-proof-form][data-task-id="${cssEscape(taskId)}"]`);
    const firstField = form && form.querySelector("[data-task-proof-note]");
    if (firstField && firstField.focus) firstField.focus();
    setActionStatus("请在任务卡片内填写 proof，再提交 Verified。", "good");
    return;
  }
  activeTaskProofFormId = "";
  await runAction("更新任务状态", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 3500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWorkbenchTasks(audit, false);
    await refreshChangeLogPanel(audit, false);
  }, status === "verified" ? "任务已带 proof 标记为 verified。" : `任务状态已更新为 ${status}。`);
}

async function submitTaskProofForm(event, audit, form) {
  event.preventDefault();
  const taskId = form && form.dataset ? form.dataset.taskId : "";
  if (!taskId) return;
  const proofNote = readTaskProofField(form, "[data-task-proof-note]");
  const proofUrl = readTaskProofField(form, "[data-task-proof-url]");
  const evidenceId = readTaskProofField(form, "[data-task-proof-evidence-id]");
  const screenshotId = readTaskProofField(form, "[data-task-proof-screenshot-id]");
  if (!proofNote && !proofUrl && !evidenceId && !screenshotId) {
    setActionStatus("没有填写 proof，任务不会被标记为 verified。至少填 note、URL、evidence ID 或 screenshot ID。", "bad");
    return;
  }
  if (!isTraceableProofInput({ proofNote, proofUrl, evidenceId, screenshotId })) {
    setActionStatus("proof 还不够可追踪：请填写 proof URL、evidence ID、screenshot ID，或在 note 中写明 ev/import/job/run/PR/URL 引用。", "bad");
    return;
  }
  const payload = {
    status: "verified",
    proofNote,
    proofUrl,
    proof: {
      status: "provided",
      note: proofNote,
      url: proofUrl,
      evidenceId,
      screenshotId
    }
  };
  await runAction("提交任务 proof", async () => {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 3500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    activeTaskProofFormId = "";
    await refreshWorkbenchTasks(audit, false);
    await refreshChangeLogPanel(audit, false);
    await refreshVerificationCenter(audit, false);
  }, "任务已带 proof 标记为 verified，并已刷新任务队列、Change Log 和闭环验证中心。");
}

function readTaskProofField(form, selector) {
  const el = form && form.querySelector ? form.querySelector(selector) : null;
  return el ? String(el.value || "").trim() : "";
}

function isTraceableProofInput({ proofNote = "", proofUrl = "", evidenceId = "", screenshotId = "" } = {}) {
  if (String(proofUrl || "").trim()) return true;
  if (String(evidenceId || "").trim()) return true;
  if (String(screenshotId || "").trim()) return true;
  const note = String(proofNote || "").trim();
  return /\b(ev|evidence|audit|import|job|run|snapshot|shot|screenshot|traffic|gsc|position|serp|url_inspection)[:_\-#\s]+[a-z0-9][a-z0-9_.:/#-]*/i.test(note)
    || /\bpr\s*#?\s*\d+\b/i.test(note)
    || /\bpull request\s*#?\s*\d+\b/i.test(note)
    || /https?:\/\//i.test(note);
}

function cssEscape(value) {
  if (typeof CSS !== "undefined" && CSS.escape) return CSS.escape(String(value));
  return String(value).replace(/["\\]/g, "\\$&");
}

async function createTrafficInsightTasks(audit) {
  await runAction("生成 Traffic 任务", async () => {
    const insightState = audit.raw.external.trafficInsights || await fetchTrafficInsights(audit.raw);
    audit.raw.external.trafficInsights = insightState;
    const insights = Array.isArray(insightState.insights) ? insightState.insights : [];
    if (!insights.length) throw new Error("没有可生成任务的 GSC traffic opportunity。先导入真实 GSC Search Analytics。");
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks/create-from-traffic-insights`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        host: audit.raw.host || safeHostname(audit.url),
        site: audit.raw.host || safeHostname(audit.url),
        insights: insights.slice(0, 20)
      })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWorkbenchTasks(audit, false);
  }, "已把 CTR / 排名 / 蚕食机会生成任务，后续 verified 仍需要 GSC proof。");
}

async function importTrafficCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 GSC CSV", async () => {
    const text = await file.text();
    const parsedRows = parseCsv(text);
    const diagnostics = { totalRows: parsedRows.length, acceptedRows: 0, placeholderRows: [], missingColumns: [], sampleIssues: [] };
    const headers = parsedRows.length ? Object.keys(parsedRows[0]).map((key) => key.toLowerCase().replace(/[^a-z0-9]+/g, "")) : [];
    ["query", "page"].forEach((field) => {
      if (!headers.includes(field) && !(field === "query" && headers.includes("keyword")) && !(field === "page" && headers.includes("url"))) diagnostics.missingColumns.push(field);
    });
    const rows = parsedRows.map((row, index) => ({
      query: readCsvCell(row, ["query", "keyword", "Keyword"]),
      page: readCsvCell(row, ["page", "url", "Page"]),
      clicks: numericCellOrBlank(readCsvCell(row, ["clicks", "Clicks"])),
      impressions: numericCellOrBlank(readCsvCell(row, ["impressions", "Impressions"])),
      ctr: numericCellOrBlank(readCsvCell(row, ["ctr", "CTR"])),
      position: numericCellOrBlank(readCsvCell(row, ["position", "Position"])),
      country: readCsvCell(row, ["country", "Country"]),
      device: readCsvCell(row, ["device", "Device"]),
      date: readCsvCell(row, ["date", "Date"]),
      __rowNumber: csvRowNumber(index)
    })).filter((row) => {
      if (!row.query && !row.page) return false;
      if (isPlaceholderTrafficRow(row)) {
        diagnostics.placeholderRows.push(`第 ${row.__rowNumber} 行 search query/example.com 模板`);
        return false;
      }
      return true;
    }).map(({ __rowNumber, ...row }) => row);
    diagnostics.acceptedRows = rows.length;
    if (!rows.length) throw createImportDiagnosticError("GSC Search Analytics CSV", diagnostics);
    const payload = {
      source: "gsc_csv",
      sourceLabel: `GSC CSV · ${file.name}`,
      collectionMode: "user_imported_gsc_export",
      sourceArtifact: {
        kind: "normalized_import_payload",
        name: file.name,
        size: file.size
      },
      host: safeHostname(audit.url),
      origin: audit.origin,
      url: audit.url,
      rows
    };
    const res = await fetchWithTimeout(`${workbenchApiBase()}/traffic`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 5000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    clearImportDiagnostic();
    audit.raw.external.traffic = await fetchTrafficSnapshot(audit.raw);
    audit.raw.external.trafficInsights = await fetchTrafficInsights(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToTabTarget(btn));
    });
    await refreshJobsPanel(audit, false);
    return data;
  }, "已导入 GSC 点击数据，Traffic 面板已刷新。");
}

async function importEstimateCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入估算 CSV", async () => {
    const text = await file.text();
    const parsedRows = parseCsv(text);
    const [row] = parsedRows;
    if (!row) throw createImportDiagnosticError("第三方流量估算 CSV", { totalRows: 0, acceptedRows: 0, missingColumns: ["host 或 url"], nextSteps: defaultImportNextSteps("估算") });
    const topKeywords = parseEstimateKeywords(row.top_keywords || row.topKeywords || row.TopKeywords || row["Top Keywords"] || "");
    const trafficSources = {
      Direct: numericCell(row.direct || row.Direct),
      Search: numericCell(row.search || row.Search),
      Referrals: numericCell(row.referrals || row.Referrals),
      Social: numericCell(row.social || row.Social),
      "Display Ads": numericCell(row.display_ads || row.DisplayAds || row["Display Ads"]),
      Mail: numericCell(row.mail || row.Mail),
      Other: numericCell(row.other || row.Other)
    };
    const payload = {
      source: row.source || row.Source || "estimate_csv",
      sourceLabel: `${row.source || row.Source || "Estimate CSV"} · ${file.name}`,
      host: row.host || row.Host || safeHostname(audit.url),
      origin: audit.origin,
      url: audit.url,
      monthlyVisits: numericCellOrBlank(row.monthly_visits || row.monthlyVisits || row.MonthlyVisits || row["Monthly Visits"]),
      bounceRate: numericCellOrBlank(row.bounce_rate || row.bounceRate || row.BounceRate || row["Bounce Rate"]),
      pagesPerVisit: numericCellOrBlank(row.pages_per_visit || row.pagesPerVisit || row.PagesPerVisit || row["Pages Per Visit"]),
      visitDuration: row.visit_duration || row.visitDuration || row.VisitDuration || row["Visit Duration"] || "",
      globalRank: numericCellOrBlank(row.global_rank || row.globalRank || row.GlobalRank || row["Global Rank"]),
      countryRank: numericCellOrBlank(row.country_rank || row.countryRank || row.CountryRank || row["Country Rank"]),
      country: row.country || row.Country || "",
      domainCreatedAt: row.domain_created_at || row.domainCreatedAt || row.DomainCreatedAt || row["Domain Creation"] || "",
      domainExpiresAt: row.domain_expires_at || row.domainExpiresAt || row.DomainExpiresAt || row["Domain Expiration"] || "",
      domainAgeYears: numericCellOrBlank(row.domain_age_years || row.domainAgeYears || row.DomainAgeYears || row["Domain Age"]),
      capturedAt: row.captured_at || row.capturedAt || row.CapturedAt || "",
      trafficSources,
      topKeywords,
      trend: parseEstimateTrend(row.trend || row.Trend || "")
    };
    if (isPlaceholderEstimatePayload(payload)) {
      throw createImportDiagnosticError("第三方流量估算 CSV", {
        totalRows: parsedRows.length,
        acceptedRows: 0,
        placeholderRows: ["第 2 行 example.com 空估算模板"],
        sampleIssues: ["没有 monthly visits、rank、traffic source、top keyword 等任何真实估算指标。"],
        nextSteps: defaultImportNextSteps("估算")
      });
    }
    const res = await fetchWithTimeout(`${workbenchApiBase()}/traffic-estimates`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify(payload)
    }, 5000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    clearImportDiagnostic();
    audit.raw.external.trafficEstimate = await fetchTrafficEstimate(audit.raw);
    document.getElementById("trafficPanel").innerHTML = renderTrafficPanel(audit);
    bindTrafficControls(audit);
    document.getElementById("executiveGrid").innerHTML = renderExecutiveGrid(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToTabTarget(btn));
    });
    await refreshJobsPanel(audit, false);
    return data;
  }, "已导入第三方流量估算，Traffic 面板已刷新。");
}

async function importGeoCsv(event, audit) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  await runAction("导入 AI Visibility CSV", async () => {
    const text = await file.text();
    const parsedRows = parseCsv(text);
    const diagnostics = { totalRows: parsedRows.length, acceptedRows: 0, placeholderRows: [], missingColumns: [], sampleIssues: [] };
    const headers = parsedRows.length ? Object.keys(parsedRows[0]).map((key) => key.toLowerCase().replace(/[^a-z0-9]+/g, "")) : [];
    if (!headers.includes("prompt") && !headers.includes("question")) diagnostics.missingColumns.push("prompt");
    const rows = parsedRows.map((row, index) => ({ ...normalizeGeoObservationRow(row, audit), __rowNumber: csvRowNumber(index) })).filter((row) => {
      if (!row.prompt) return false;
      if (isPlaceholderGeoObservationRow(row)) {
        diagnostics.placeholderRows.push(`第 ${row.__rowNumber} 行 your prompt 模板`);
        return false;
      }
      return true;
    }).map(({ __rowNumber, ...row }) => row);
    diagnostics.acceptedRows = rows.length;
    if (!rows.length) throw createImportDiagnosticError("AI Visibility CSV", diagnostics);
    const res = await fetchWithTimeout(`${workbenchApiBase()}/ai-observations`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ siteId: ALPHANE_GEO_PROFILE.siteId, host: safeHostname(audit.url), observations: rows })
    }, 5000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    clearImportDiagnostic();
    audit.raw.external.aiVisibility = await fetchAiVisibility(audit.raw);
    audit.raw.geo = buildGeoAudit(audit.raw);
    document.getElementById("geoPanel").innerHTML = renderGeoPanel(audit);
    bindGeoObservationControls(audit);
    document.getElementById("moduleStatusGrid").innerHTML = renderModuleStatusGrid(audit);
    refreshWorkbenchActionCenter(audit);
    await refreshAuditDataReadiness(audit);
    await autoAttachDataReadinessProofAfterInput(audit, "ai_visibility_import");
    await refreshJobsPanel(audit, false);
  }, "已导入 AI Visibility 观察，GEO 面板已刷新。");
}

function normalizeGeoObservationRow(row, audit) {
  const answerText = row.answer_text || row.answerText || row.Answer || row.answer || "";
  const prompt = row.prompt || row.Prompt || row.question || row.Question || "";
  const competitorsText = row.competitors_mentioned || row.competitors || row.Competitors || "";
  const citationText = row.citation_urls || row.citations || row.Citations || "";
  const mentionedValue = row.mentioned_brand || row.mentionedBrand || row.MentionedBrand || "";
  const inferredMention = ALPHANE_GEO_PROFILE.brandTerms.some((term) => `${answerText} ${mentionedValue}`.toLowerCase().includes(term));
  return {
    prompt,
    platform: row.platform || row.Platform || "manual_other",
    locale: row.locale || row.Locale || "",
    region: row.region || row.Region || "",
    capturedAt: row.captured_at || row.capturedAt || row.CapturedAt || "",
    answerText,
    mentionedBrand: parseTriStateCell(mentionedValue),
    mentionInferenceHint: !String(mentionedValue || "").trim() && inferredMention ? "answer_contains_brand_term_unverified" : "",
    model: row.model || row.Model || "",
    modelVersion: row.model_version || row.modelVersion || row.ModelVersion || "",
    sampleId: row.sample_id || row.sampleId || row.SampleId || "",
    answerComplete: row.answer_complete || row.answerComplete || row.AnswerComplete || "",
    brandPosition: numericCell(row.brand_position || row.brandPosition || row.BrandPosition),
    competitorsMentioned: splitListCell(competitorsText),
    citationUrls: splitListCell(citationText),
    answerAccuracy: row.answer_accuracy || row.answerAccuracy || row.AnswerAccuracy || "unknown",
    notes: row.notes || row.Notes || "",
    sourceType: "csv_import",
    targetUrl: inferTargetUrlFromPrompt(prompt, audit.raw.lang)
  };
}

function isPlaceholderTrafficRow(row = {}) {
  const query = String(row.query || "").trim().toLowerCase();
  const page = String(row.page || "").trim().toLowerCase();
  const date = String(row.date || "").trim().toLowerCase();
  return query === "search query"
    && placeholderUrl(page)
    && (!date || date === "yyyy-mm-dd")
    && !hasAnyEvidence(row, ["clicks", "impressions", "position", "country", "device"]);
}

function isPlaceholderEstimatePayload(payload = {}) {
  const host = String(payload.host || "").trim().toLowerCase().replace(/^www\./, "");
  return host === "example.com"
    && !hasAnyEvidence(payload, ["monthlyVisits", "bounceRate", "pagesPerVisit", "visitDuration", "globalRank", "countryRank", "country", "domainCreatedAt", "domainExpiresAt", "domainAgeYears"])
    && !(payload.trafficSources && Object.values(payload.trafficSources).some((value) => Number(value) > 0))
    && !(Array.isArray(payload.topKeywords) && payload.topKeywords.some((item) => item.keyword && (Number(item.traffic) > 0 || Number(item.volume) > 0 || Number(item.cpc) > 0)));
}

function isPlaceholderGeoObservationRow(row = {}) {
  const prompt = String(row.prompt || "").trim().toLowerCase();
  const capturedAt = String(row.capturedAt || "").trim().toLowerCase();
  return prompt === "your prompt"
    && (!capturedAt || capturedAt === "yyyy-mm-dd")
    && !hasAnyEvidence(row, ["answerText", "brandPosition", "competitorsMentioned", "citationUrls", "notes"]);
}

function placeholderUrl(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "/page" || text === "https://example.com/page" || text === "http://example.com/page" || text === "https://source.example/page") return true;
  try {
    return new URL(text).pathname.replace(/\/$/, "") === "/page";
  } catch (_error) {
    return false;
  }
}

function hasAnyEvidence(row = {}, fields = []) {
  return fields.some((field) => {
    const value = row[field];
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "boolean") return value === true;
    return value !== "" && value != null && value !== "unknown" && value !== "manual";
  });
}

function createImportDiagnosticError(kind, diagnostics) {
  const normalized = normalizeImportDiagnostics(kind, diagnostics);
  recordImportDiagnostic(normalized);
  const error = new Error(normalized.lines.join("\n"));
  error.name = "ImportDiagnosticError";
  error.diagnostic = normalized;
  return error;
}

function normalizeImportDiagnostics(kind, diagnostics = {}) {
  const totalRows = Number(diagnostics.totalRows || 0);
  const acceptedRows = Number(diagnostics.acceptedRows || 0);
  const placeholderRows = Array.isArray(diagnostics.placeholderRows) ? diagnostics.placeholderRows : [];
  const missingColumns = Array.isArray(diagnostics.missingColumns) ? diagnostics.missingColumns : [];
  const sampleIssues = Array.isArray(diagnostics.sampleIssues) ? diagnostics.sampleIssues : [];
  const nextSteps = Array.isArray(diagnostics.nextSteps) && diagnostics.nextSteps.length ? diagnostics.nextSteps : defaultImportNextSteps(kind);
  const lines = [
    `${kind} 导入诊断：没有可入库的真实数据行。`,
    `读到 ${totalRows} 行，接受 ${acceptedRows} 行，跳过模板/占位 ${placeholderRows.length} 行。`,
    missingColumns.length ? `缺少必需列：${missingColumns.join(", ")}。` : "",
    placeholderRows.length ? `模板/占位行：${placeholderRows.slice(0, 5).join(", ")}${placeholderRows.length > 5 ? " 等" : ""}。` : "",
    ...sampleIssues.slice(0, 4),
    `下一步：${nextSteps.join("；")}`
  ].filter(Boolean);
  return { kind, totalRows, acceptedRows, placeholderRows, missingColumns, sampleIssues, nextSteps, lines };
}

function recordImportDiagnostic(diagnostic) {
  lastImportDiagnostic = sanitizeImportDiagnosticForStorage({
    ...(diagnostic || {}),
    capturedAt: new Date().toISOString()
  });
  refreshImportDiagnosticPanel();
  persistLastImportDiagnostic(lastImportDiagnostic);
}

function clearImportDiagnostic() {
  lastImportDiagnostic = null;
  refreshImportDiagnosticPanel();
  persistLastImportDiagnostic(null);
}

function refreshImportDiagnosticPanel() {
  const panel = document.getElementById("importDiagnosticPanel");
  if (!panel) return;
  panel.innerHTML = renderImportDiagnosticPanel(lastImportDiagnostic);
  bindImportDiagnosticPanelControls();
}

function renderImportDiagnosticPanel(diagnostic) {
  if (!diagnostic) {
    return `
      <section class="import-diagnostic-panel empty" aria-label="最近导入诊断" tabindex="-1">
        <div>
          <h3>最近导入诊断</h3>
          <p>还没有导入失败诊断。导入 CSV 失败时，这里会保留行号、原因和下一步，方便读屏回听和复制。只保存诊断摘要，不保存 CSV 原文、token 或私钥。</p>
        </div>
      </section>
    `;
  }
  const lines = Array.isArray(diagnostic.lines) ? diagnostic.lines : [];
  const activeFilter = normalizeImportDiagnosticFilter(importDiagnosticFilter);
  const placeholderRows = Array.isArray(diagnostic.placeholderRows) ? diagnostic.placeholderRows : [];
  const sampleIssues = Array.isArray(diagnostic.sampleIssues) ? diagnostic.sampleIssues : [];
  const placeholderPageState = paginateRows(placeholderRows, activeFilter.placeholderPage, activeFilter.placeholderPageSize);
  const issuePageState = paginateRows(sampleIssues, activeFilter.issuePage, activeFilter.issuePageSize);
  return `
    <section class="import-diagnostic-panel" aria-labelledby="importDiagnosticTitle" tabindex="-1">
      <div class="import-diagnostic-head">
        <div>
          <h3 id="importDiagnosticTitle">${escapeHtml(diagnostic.kind || "最近导入诊断")}</h3>
          <p>${escapeHtml(diagnostic.capturedAt ? `记录时间：${diagnostic.capturedAt}` : "最近一次导入失败诊断")}</p>
        </div>
        <div class="import-diagnostic-actions">
          <button type="button" data-copy-import-diagnostic="true">复制诊断</button>
          <button type="button" data-clear-import-diagnostic="true">清空</button>
        </div>
      </div>
      <div class="import-diagnostic-stats" aria-label="导入诊断统计">
        <span>读到 ${formatNumber(diagnostic.totalRows || 0)} 行</span>
        <span>接受 ${formatNumber(diagnostic.acceptedRows || 0)} 行</span>
        <span>模板/占位 ${formatNumber((diagnostic.placeholderRows || []).length)} 行</span>
        <span>缺列 ${formatNumber((diagnostic.missingColumns || []).length)} 项</span>
      </div>
      <ol class="import-diagnostic-lines">
        ${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
      </ol>
      ${placeholderRows.length ? `
        <div class="import-diagnostic-detail">
          <h4>模板/占位行明细</h4>
          ${renderPanelPaginationControls("importDiagnosticPlaceholder", "import-diagnostic-placeholder", "Import Diagnostic Placeholder Rows", { pageSize: activeFilter.placeholderPageSize }, placeholderRows.length, placeholderPageState.page, placeholderPageState.totalPages, "页面内可用分页读完全部导入诊断模板/占位行；这些行不会写入正式 SEO 数据。")}
          <ol class="import-diagnostic-lines">
            ${placeholderPageState.rows.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
          </ol>
        </div>
      ` : ""}
      ${sampleIssues.length ? `
        <div class="import-diagnostic-detail">
          <h4>错误 / 警告明细</h4>
          ${renderPanelPaginationControls("importDiagnosticIssue", "import-diagnostic-issue", "Import Diagnostic Issues", { pageSize: activeFilter.issuePageSize }, sampleIssues.length, issuePageState.page, issuePageState.totalPages, "页面内可用分页读完全部导入诊断错误/警告；诊断只解释失败原因，不会生成假点击、假排名或假外链。")}
          <ol class="import-diagnostic-lines">
            ${issuePageState.rows.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
          </ol>
        </div>
      ` : ""}
      <div class="audit-result-note">${escapeHtml("本地只持久化诊断摘要：行数、缺列、模板/占位说明和下一步。不保存上传 CSV 原文、OAuth token、API token、cookie 或私钥；这也不是已导入 SEO 证据。")}</div>
    </section>
  `;
}

function bindImportDiagnosticPanelControls() {
  const copyBtn = document.querySelector("[data-copy-import-diagnostic]");
  if (copyBtn) copyBtn.addEventListener("click", () => copyLastImportDiagnostic());
  const clearBtn = document.querySelector("[data-clear-import-diagnostic]");
  if (clearBtn) clearBtn.addEventListener("click", () => {
    clearImportDiagnostic();
    setActionStatus("已清空最近导入诊断。", "good");
  });
  bindImportDiagnosticListControls({
    pageSizeId: "importDiagnosticPlaceholderPageSize",
    prevSelector: "[data-import-diagnostic-placeholder-page-prev]",
    nextSelector: "[data-import-diagnostic-placeholder-page-next]",
    getPage: (filter) => filter.placeholderPage,
    setPage: (filter, page) => ({ ...filter, placeholderPage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, placeholderPage: 1, placeholderPageSize: pageSize })
  });
  bindImportDiagnosticListControls({
    pageSizeId: "importDiagnosticIssuePageSize",
    prevSelector: "[data-import-diagnostic-issue-page-prev]",
    nextSelector: "[data-import-diagnostic-issue-page-next]",
    getPage: (filter) => filter.issuePage,
    setPage: (filter, page) => ({ ...filter, issuePage: page }),
    setPageSize: (filter, pageSize) => ({ ...filter, issuePage: 1, issuePageSize: pageSize })
  });
}

function bindImportDiagnosticListControls(options) {
  const pageSize = document.getElementById(options.pageSizeId);
  const prev = document.querySelector(options.prevSelector);
  const next = document.querySelector(options.nextSelector);
  if (!pageSize && !prev && !next) return;
  const rerender = () => {
    const panel = document.getElementById("importDiagnosticPanel");
    if (!panel) return;
    panel.innerHTML = renderImportDiagnosticPanel(lastImportDiagnostic);
    bindImportDiagnosticPanelControls();
  };
  if (pageSize) pageSize.addEventListener("change", () => {
    importDiagnosticFilter = options.setPageSize(normalizeImportDiagnosticFilter(importDiagnosticFilter), pageSize.value || "12");
    rerender();
  });
  if (prev) prev.addEventListener("click", () => {
    const current = normalizeImportDiagnosticFilter(importDiagnosticFilter);
    importDiagnosticFilter = options.setPage(current, Math.max(1, options.getPage(current) - 1));
    rerender();
  });
  if (next) next.addEventListener("click", () => {
    const current = normalizeImportDiagnosticFilter(importDiagnosticFilter);
    importDiagnosticFilter = options.setPage(current, options.getPage(current) + 1);
    rerender();
  });
}

function copyLastImportDiagnostic() {
  if (!lastImportDiagnostic) {
    setActionStatus("没有可复制的导入诊断。", "bad");
    return;
  }
  return runAction("复制导入诊断", () => copyText(formatImportDiagnosticText(lastImportDiagnostic)), "已复制最近导入诊断。");
}

function formatImportDiagnosticText(diagnostic) {
  const placeholderRows = Array.isArray(diagnostic.placeholderRows) ? diagnostic.placeholderRows : [];
  const sampleIssues = Array.isArray(diagnostic.sampleIssues) ? diagnostic.sampleIssues : [];
  return [
    `# ${diagnostic.kind || "导入诊断"}`,
    diagnostic.capturedAt ? `记录时间: ${diagnostic.capturedAt}` : "",
    "",
    ...(Array.isArray(diagnostic.lines) ? diagnostic.lines : []),
    placeholderRows.length ? "" : "",
    placeholderRows.length ? "## 模板/占位行明细" : "",
    ...placeholderRows.map((item) => `- ${item}`),
    sampleIssues.length ? "" : "",
    sampleIssues.length ? "## 错误 / 警告明细" : "",
    ...sampleIssues.map((item) => `- ${item}`)
  ].filter((line, index, arr) => line || arr[index - 1]).join("\n");
}

async function loadLastImportDiagnostic() {
  try {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return null;
    const stored = await chrome.storage.local.get({ [IMPORT_DIAGNOSTIC_KEY]: null });
    const diagnostic = sanitizeImportDiagnosticForStorage(stored[IMPORT_DIAGNOSTIC_KEY] || null);
    lastImportDiagnostic = diagnostic;
    return diagnostic;
  } catch (_error) {
    lastImportDiagnostic = null;
    return null;
  }
}

async function persistLastImportDiagnostic(diagnostic) {
  try {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;
    const value = sanitizeImportDiagnosticForStorage(diagnostic);
    await chrome.storage.local.set({ [IMPORT_DIAGNOSTIC_KEY]: value });
  } catch (_error) {
    // Import diagnostics are convenience state; storage failure must not block audits or imports.
  }
}

function sanitizeImportDiagnosticForStorage(diagnostic) {
  if (!diagnostic || typeof diagnostic !== "object") return null;
  const safe = {
    kind: safeDiagnosticText(diagnostic.kind).slice(0, 80),
    capturedAt: safeDiagnosticText(diagnostic.capturedAt).slice(0, 40),
    totalRows: Number(diagnostic.totalRows || 0),
    acceptedRows: Number(diagnostic.acceptedRows || 0),
    placeholderRows: safeDiagnosticList(diagnostic.placeholderRows, 100, 120),
    missingColumns: safeDiagnosticList(diagnostic.missingColumns, 16, 60),
    sampleIssues: safeDiagnosticList(diagnostic.sampleIssues, 100, 180),
    nextSteps: safeDiagnosticList(diagnostic.nextSteps, 8, 180),
    lines: safeDiagnosticList(diagnostic.lines, 24, 220)
  };
  safe.integrity = [
    "Persisted import diagnostics store row counts, missing columns, placeholder row descriptions and next steps only.",
    "They do not store the uploaded CSV text, OAuth tokens, private keys, cookies, API tokens or browser authorization headers.",
    "A stored diagnostic is troubleshooting context, not imported SEO evidence."
  ];
  return safe;
}

function safeDiagnosticList(value, limit, maxLength) {
  return (Array.isArray(value) ? value : [])
    .map((item) => safeDiagnosticText(item).slice(0, maxLength))
    .filter(Boolean)
    .slice(0, limit);
}

function safeDiagnosticText(value) {
  return String(value == null ? "" : value)
    .replace(/-----BEGIN[\s\S]*?KEY-----/gi, "[redacted key]")
    .replace(/private[\s_-]?key[\s_-]?id\s*[:=]\s*[^\s,;]+/gi, "private key id=[redacted]")
    .replace(/private[\s_-]?key\s*[:=]\s*[^\s,;]+/gi, "private key=[redacted]")
    .replace(/ya29\.[A-Za-z0-9._-]+/g, "[redacted access token]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/(refresh[_-]?token|access[_-]?token|client[_-]?secret|authorization|cookie)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]");
}

function defaultImportNextSteps(kind) {
  if (/GSC/i.test(kind)) return ["从 Google Search Console 导出 Search Analytics，必须包含 query、page、clicks、impressions、ctr、position", "不要直接导入复制出来的空模板"];
  if (/估算|Estimate/i.test(kind)) return ["从 Similarweb / Semrush / Ahrefs 或手动估算表填入至少一个真实指标", "第三方估算只能作为 estimate，不会当成 GSC clicks"];
  if (/AI/i.test(kind)) return ["填入真实 prompt、模型回答、是否提到品牌、竞品或 citation URL", "没有 answer/citation/competitor evidence 时不要导入"];
  if (/Site Audit/i.test(kind)) return ["从爬虫或 Site Audit 工具导出 URL、status、title、canonical、robots、H1 等字段", "不要导入 example.com 空模板"];
  return ["换成真实导出的 CSV", "保留空值为未知，不要手填假 0"];
}

function csvRowNumber(index) {
  return index + 2;
}

function readCsvCell(row, names = []) {
  for (const name of names) {
    if (row[name] != null && row[name] !== "") return row[name];
    const normalized = String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const found = Object.keys(row).find((key) => key.toLowerCase().replace(/[^a-z0-9]+/g, "") === normalized);
    if (found && row[found] !== "") return row[found];
  }
  return "";
}

async function sendGeoScoreToWorkbench(audit) {
  await runAction("保存可提取性观察", async () => {
    audit.raw.geo = buildGeoAudit(audit.raw);
    const res = await fetchWithTimeout(`${workbenchApiBase()}/geo-page-scores`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        siteId: ALPHANE_GEO_PROFILE.siteId,
        host: safeHostname(audit.url),
        url: audit.url,
        score: audit.raw.geo
      })
    }, 5000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await refreshJobsPanel(audit, false);
  }, "已保存逐项可提取性观察到本地工作台；它不是 AI readiness、排名或 citation 分数。");
}

function parseCsv(text) {
  const rows = [];
  let current = [];
  let value = "";
  let quoted = false;
  const pushValue = () => {
    current.push(value);
    value = "";
  };
  const pushRow = () => {
    pushValue();
    if (current.some((cell) => cell !== "")) rows.push(current);
    current = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      pushValue();
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      pushRow();
    } else {
      value += char;
    }
  }
  if (value || current.length) pushRow();
  if (!rows.length) return [];
  const headers = rows.shift().map((cell) => cell.trim());
  return rows.map((row) => {
    const item = {};
    headers.forEach((header, index) => {
      item[header] = row[index] == null ? "" : row[index].trim();
    });
    return item;
  });
}

function numericCell(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text) return 0;
  if (text.endsWith("%")) return (Number(text.slice(0, -1)) || 0) / 100;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numericCellOrBlank(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text) return "";
  if (text.endsWith("%")) {
    const parsedPercent = Number(text.slice(0, -1));
    return Number.isFinite(parsedPercent) ? parsedPercent / 100 : "";
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : "";
}

function parseBoolCell(value, fallback = false) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (!text) return Boolean(fallback);
  if (["true", "yes", "y", "1", "是", "有", "提到"].includes(text)) return true;
  if (["false", "no", "n", "0", "否", "无", "没提到"].includes(text)) return false;
  return Boolean(fallback);
}

function parseTriStateCell(value) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (["true", "yes", "y", "1", "mentioned", "present", "是", "有", "提到"].includes(text)) return true;
  if (["false", "no", "n", "0", "missing", "absent", "not mentioned", "否", "无", "没提到"].includes(text)) return false;
  return "unknown";
}

function aiMentionLabel(value) {
  if (value === true) return "mentioned";
  if (value === false) return "missing";
  return "needs data";
}

function splitListCell(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value == null ? "" : value)
    .split(/[;|,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function inferTargetUrlFromPrompt(prompt, lang = "") {
  const text = String(prompt || "").toLowerCase();
  const zh = /^zh/i.test(lang || "") || /[\u4e00-\u9fff]/.test(prompt || "");
  if (/character\.?ai|替代/.test(text)) return zh ? "/zh/character-ai-alternative" : "/en/character-ai-alternative";
  if (/slow burn|慢热|长线/.test(text)) return zh ? "/zh/slow-burn-ai-roleplay" : "/en/slow-burn-ai-roleplay";
  if (/create|创建|原创|oc/.test(text)) return zh ? "/zh/create-ai-character" : "/en/create-ai-character";
  if (/语c/.test(text)) return "/zh/ai-yuc";
  if (/character chat|角色聊天/.test(text)) return zh ? "/zh/ai-character-chat" : "/en/ai-character-chat";
  return zh ? "/zh/roleplay" : "/en/ai-roleplay-app";
}

function parseEstimateKeywords(value) {
  return String(value || "")
    .split(/[|;]/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [keyword, traffic, volume, cpc] = chunk.split(":");
      return { keyword: keyword || "", traffic: numericCell(traffic), volume: numericCell(volume), cpc: numericCell(cpc) };
    })
    .filter((row) => row.keyword);
}

function parseEstimateTrend(value) {
  return String(value || "")
    .split(/[|;]/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [date, visits] = chunk.split(":");
      return { date: date || "", visits: numericCell(visits) };
    })
    .filter((row) => row.date);
}

async function captureVisibleScreenshot() {
  if (typeof chrome === "undefined") {
    throw new Error("预览模式不能调用 Chrome 截图 API");
  }
  if (!chrome.tabs || !chrome.tabs.captureVisibleTab) {
    throw new Error("当前浏览器不支持截图 API");
  }
  const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: "png" });
  const blob = await (await fetch(dataUrl)).blob();
  await sendScreenshotToWorkbench(dataUrl);
  if (!navigator.clipboard || !window.ClipboardItem) {
    throw new Error("当前浏览器不支持复制图片到剪贴板");
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}

async function sendScreenshotToWorkbench(dataUrl) {
  if (!currentAudit || !currentAudit.raw.external.workbench.ok) return;
  const res = await fetchWithTimeout(`${workbenchApiBase()}/page-audits/${encodeURIComponent(currentAudit.evidenceId)}/screenshot`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      evidenceId: currentAudit.evidenceId,
      url: currentAudit.url,
      capturedAt: new Date().toISOString(),
      format: "png",
      dataUrl
    })
  }, 5000);
  if (!res.ok) throw new Error(`截图入库失败 HTTP ${res.status}`);
}

function toWorkbenchPayload(audit) {
  return {
    evidenceId: audit.evidenceId,
    checkedAt: new Date().toISOString(),
    url: audit.url,
    origin: audit.origin,
    score: audit.score,
    summary: audit.summary,
    impact: audit.impact,
    fixes: audit.fixes,
    evidence: audit.evidence,
    checklist: buildClosureChecklist(audit),
    raw: audit.raw
  };
}

function toTaskPayload(audit) {
  return {
    evidenceId: audit.evidenceId,
    checkedAt: new Date().toISOString(),
    url: audit.url,
    origin: audit.origin,
    host: audit.raw.host || safeHostname(audit.url),
    score: audit.score,
    summary: audit.summary,
    impact: audit.impact,
    fixes: audit.fixes,
    evidence: audit.evidence,
    verification: buildClosureChecklist(audit),
    source: "seo_copilot_extension"
  };
}

function defaultWorkbenchSettings() {
  return {
    apiBase: DEFAULT_WORKBENCH_API,
    token: DEFAULT_WORKBENCH_TOKEN,
    tokenSource: "default"
  };
}

function normalizeWorkbenchSettings(input = {}) {
  const fallback = defaultWorkbenchSettings();
  const apiBase = typeof input.apiBase === "string" && input.apiBase.trim() ? input.apiBase.trim().replace(/\/+$/, "") : fallback.apiBase;
  const token = typeof input.token === "string" && input.token.trim() ? input.token.trim() : fallback.token;
  const tokenSource = token === DEFAULT_WORKBENCH_TOKEN ? "default" : "custom";
  return { apiBase, token, tokenSource };
}

function validateWorkbenchApiBase(apiBase) {
  const value = String(apiBase || "").trim().replace(/\/+$/, "");
  if (!value) return { ok: false, value, reason: "API 地址不能为空。" };
  let parsed;
  try {
    parsed = new URL(value);
  } catch (_error) {
    return { ok: false, value, reason: "API 地址不是有效 URL。" };
  }
  const localHosts = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
  if (!["http:"].includes(parsed.protocol)) {
    return { ok: false, value, reason: "本地 Workbench 只允许 http localhost，不允许 https 或其他协议。" };
  }
  if (!localHosts.has(parsed.hostname)) {
    return { ok: false, value, reason: "为了避免把页面数据发到远程服务器，API 只允许 127.0.0.1、localhost 或 [::1]。" };
  }
  if (!parsed.pathname.replace(/\/+$/, "").endsWith("/api")) {
    return { ok: false, value, reason: "API 地址必须以 /api 结尾，例如 http://127.0.0.1:4312/api。" };
  }
  return { ok: true, value };
}

function validateWorkbenchToken(token) {
  const value = String(token || "").trim();
  if (!value) return { ok: false, value, reason: "API token 不能为空。写入任务、导入 CSV、生成报告都需要 token。" };
  if (/[\r\n]/.test(value)) return { ok: false, value, reason: "API token 不能包含换行。" };
  return { ok: true, value };
}

async function loadWorkbenchSettings() {
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
    workbenchSettings = normalizeWorkbenchSettings(workbenchSettings);
    return workbenchSettings;
  }
  try {
    const stored = await chrome.storage.local.get({ [WORKBENCH_SETTINGS_KEY]: null });
    workbenchSettings = normalizeWorkbenchSettings(stored[WORKBENCH_SETTINGS_KEY] || {});
  } catch (_error) {
    workbenchSettings = normalizeWorkbenchSettings(workbenchSettings);
  }
  return workbenchSettings;
}

async function saveWorkbenchSettings(settings) {
  const normalized = normalizeWorkbenchSettings(settings);
  const apiCheck = validateWorkbenchApiBase(normalized.apiBase);
  if (!apiCheck.ok) throw new Error(apiCheck.reason);
  const tokenCheck = validateWorkbenchToken(normalized.token);
  if (!tokenCheck.ok) throw new Error(tokenCheck.reason);
  workbenchSettings = normalizeWorkbenchSettings({ apiBase: apiCheck.value, token: tokenCheck.value });
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    await chrome.storage.local.set({ [WORKBENCH_SETTINGS_KEY]: workbenchSettings });
  }
  return workbenchSettings;
}

async function resetStoredWorkbenchSettings() {
  workbenchSettings = defaultWorkbenchSettings();
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    await chrome.storage.local.set({ [WORKBENCH_SETTINGS_KEY]: workbenchSettings });
  }
  return workbenchSettings;
}

function workbenchApiBase() {
  return normalizeWorkbenchSettings(workbenchSettings).apiBase;
}

function workbenchToken() {
  return normalizeWorkbenchSettings(workbenchSettings).token;
}

function workbenchAuthHeaders() {
  return {
    "x-seo-copilot-token": workbenchToken()
  };
}

function workbenchHeaders() {
  return {
    "content-type": "application/json",
    ...workbenchAuthHeaders()
  };
}

async function collectExternalSignals(raw) {
  const fallback = {
    rawHtml: { checked: true, ok: false, status: "不可用", statusCode: 0, xRobotsTag: "", xRobotsNoindex: false, bytes: 0, textLength: 0, bodyTextLength: 0, headingCount: 0, linkCount: 0, error: "" },
    robots: { checked: true, ok: false, status: "不可用", blocksCurrent: false, blocksNext: false, sitemapUrls: [], error: "" },
    sitemap: { checked: true, ok: false, status: "不可用", containsCurrent: false, checkedRoots: 0, checkedChildren: 0, error: "" },
    canonical: { checked: Boolean(raw.canonical), ok: false, status: raw.canonical ? "未检查" : "无 canonical", statusCode: 0, finalUrl: "", redirected: false, error: "" },
    workbench: { checked: true, ok: false, status: "未连接", error: "" },
    security: emptySecurityState(),
    dataSource: emptyDataSourceState(raw),
    gscSetupGuide: emptyGscSetupGuide(raw),
    gscServiceAccountReadiness: emptyGscServiceAccountReadiness(raw),
    gscNetworkCheck: emptyGscNetworkCheck(),
    traffic: emptyTrafficState(),
    trafficInsights: emptyTrafficInsightsState(),
    trafficEstimate: emptyEstimateState(),
    dataReadiness: null,
    aiVisibility: emptyAiVisibilityState()
  };
  const [rawHtml, robots, canonical, workbench, security, dataSource, gscSetupGuide, gscServiceAccountReadiness, traffic, trafficInsights, trafficEstimate, dataReadiness, aiVisibility] = await Promise.all([
    fetchRawHtml(raw.url),
    fetchRobots(raw.origin, raw.pathWithSearch || raw.path || "/"),
    raw.canonical ? fetchUrlStatus(raw.canonical) : Promise.resolve(fallback.canonical),
    fetchWorkbenchHealth(),
    fetchSecurityStatus(),
    fetchDataSourceStatus(raw),
    fetchGscSetupGuide(raw),
    fetchGscServiceAccountReadiness(raw),
    fetchTrafficSnapshot(raw),
    fetchTrafficInsights(raw),
    fetchTrafficEstimate(raw),
    fetchDataReadiness(raw),
    fetchAiVisibility(raw)
  ]);
  const sitemap = await fetchSitemap(raw.origin, raw.url, raw.canonical || raw.url, robots.sitemapUrls || []);
  return { rawHtml, robots, sitemap, canonical, workbench, security, dataSource, gscSetupGuide, gscServiceAccountReadiness, traffic, trafficInsights, trafficEstimate, dataReadiness, aiVisibility };
}

async function fetchRawHtml(url) {
  try {
    const res = await fetchWithTimeout(url, { cache: "no-store", credentials: "omit" }, 4500);
    const text = await res.text();
    const bodyHtml = extractBodyHtml(text);
    const xRobotsTag = res.headers.get("x-robots-tag") || "";
    return {
      checked: true,
      ok: res.ok,
      status: `HTTP ${res.status}`,
      statusCode: res.status,
      xRobotsTag,
      xRobotsNoindex: /noindex/i.test(xRobotsTag),
      bytes: new Blob([text]).size,
      textLength: stripHtml(text).length,
      bodyTextLength: stripHtml(bodyHtml).length,
      headingCount: countMatches(bodyHtml, /<h[1-6]\b/gi),
      linkCount: countMatches(bodyHtml, /<a\b[^>]*href=/gi),
      error: res.ok ? "" : res.statusText
    };
  } catch (error) {
    return { checked: true, ok: false, status: error.name === "AbortError" ? "超时" : "抓取失败", statusCode: 0, xRobotsTag: "", xRobotsNoindex: false, bytes: 0, textLength: 0, bodyTextLength: 0, headingCount: 0, linkCount: 0, error: error.message };
  }
}

async function fetchRobots(origin, path = "/") {
  try {
    const res = await fetchWithTimeout(`${origin}/robots.txt`, { cache: "no-store", credentials: "omit" }, 3500);
    const text = await res.text();
    const blocksNext = /disallow:\s*\/_next\/?/i.test(text);
    const verdict = res.ok ? robotsAccessVerdict(text, path, "googlebot") : emptyRobotsVerdict(path);
    const blocksCurrent = verdict.blocked;
    const sitemapUrls = Array.from(text.matchAll(/^sitemap:\s*(\S+)/gim)).map((match) => match[1].trim()).filter(Boolean).slice(0, 10);
    return {
      checked: true,
      ok: res.ok,
      status: res.ok ? `HTTP ${res.status}${blocksCurrent ? ` / blocks current URL by ${verdict.rule}` : ""}${blocksNext ? " / blocks /_next" : ""}${sitemapUrls.length ? ` / ${sitemapUrls.length} sitemap` : ""}` : `HTTP ${res.status}`,
      blocksCurrent,
      blocksNext,
      matchedRule: verdict.rule,
      matchedRuleType: verdict.type,
      checkedPath: verdict.target,
      sitemapUrls,
      error: res.ok ? "" : res.statusText
    };
  } catch (error) {
    return { checked: true, ok: false, status: error.name === "AbortError" ? "超时" : "抓取失败", blocksCurrent: false, blocksNext: false, matchedRule: "", matchedRuleType: "", checkedPath: path, sitemapUrls: [], error: error.message };
  }
}

async function fetchSitemap(origin, url, canonical, robotsSitemaps = []) {
  try {
    const sitemapUrls = Array.from(new Set([...robotsSitemaps, `${origin}/sitemap.xml`])).slice(0, 8);
    const candidates = new Set([url, canonical, removeTrailingSlash(url), removeTrailingSlash(canonical)]);
    let ok = false;
    let statusCode = 0;
    let containsCurrent = false;
    let checkedChildren = 0;
    let checkedRoots = 0;
    for (const sitemapUrl of sitemapUrls) {
      const res = await fetchWithTimeout(sitemapUrl, { cache: "no-store", credentials: "omit" }, 3500);
      checkedRoots += 1;
      ok = ok || res.ok;
      statusCode = res.status;
      if (!res.ok) continue;
      const text = await res.text();
      containsCurrent = Array.from(candidates).some((candidate) => candidate && normalizedUrlTextIncludes(text, candidate));
      if (!containsCurrent && /<sitemapindex[\s>]/i.test(text)) {
        const locs = Array.from(text.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)).map((m) => m[1]).slice(0, 10);
        const childTexts = await Promise.all(locs.map(async (loc) => {
          try {
            const child = await fetchWithTimeout(loc, { cache: "no-store", credentials: "omit" }, 3000);
            checkedChildren += 1;
            return child.ok ? child.text() : "";
          } catch (_error) {
            return "";
          }
        }));
        containsCurrent = childTexts.some((childText) => Array.from(candidates).some((candidate) => candidate && normalizedUrlTextIncludes(childText, candidate)));
      }
      if (containsCurrent) break;
    }
    return {
      checked: true,
      ok,
      status: ok ? `已检查 ${checkedRoots} 个 sitemap${containsCurrent ? " / 包含当前页" : " / 未找到当前页"}${checkedChildren ? ` / 子 sitemap ${checkedChildren}` : ""}` : `HTTP ${statusCode || "不可用"}`,
      containsCurrent,
      checkedRoots,
      checkedChildren,
      error: ok ? "" : "sitemap 不可访问或不存在"
    };
  } catch (error) {
    return { checked: true, ok: false, status: error.name === "AbortError" ? "超时" : "抓取失败", containsCurrent: false, checkedRoots: 0, checkedChildren: 0, error: error.message };
  }
}

async function fetchWorkbenchHealth() {
  try {
    const health = await fetchWithTimeout(`${workbenchApiBase()}/health`, { cache: "no-store", headers: workbenchAuthHeaders() }, 1200);
    if (!health.ok) {
      return { checked: true, ok: false, status: `health HTTP ${health.status}`, capabilities: [], supportsSiteCrawl: false, supportsJavascriptRenderSnapshots: false, javascriptRendering: null, javascriptRenderingCurrentPass: false, error: health.statusText };
    }
    const capabilities = await fetchWithTimeout(`${workbenchApiBase()}/capabilities`, { cache: "no-store", headers: workbenchAuthHeaders() }, 1200);
    if (!capabilities.ok) {
      return { checked: true, ok: false, status: `capabilities HTTP ${capabilities.status}`, capabilities: [], supportsSiteCrawl: false, supportsJavascriptRenderSnapshots: false, javascriptRendering: null, javascriptRenderingCurrentPass: false, error: capabilities.statusText };
    }
    const data = await capabilities.json();
    const endpoints = Array.isArray(data.endpoints) ? data.endpoints : [];
    const javascriptRendering = data.runtimeCapabilities && data.runtimeCapabilities.targetPageJavaScriptRendering || null;
    const javascriptRenderingCurrentPass = Boolean(javascriptRendering
      && javascriptRendering.candidatePass === true
      && javascriptRendering.currentAttempt
      && javascriptRendering.currentAttempt.candidatePass === true
      && javascriptRendering.currentAttempt.status === "available");
    const supportsPageAudits = endpoints.includes("/api/page-audits");
    const supportsSiteCrawl = endpoints.includes("/api/site-crawl");
    const supportsJavascriptRenderSnapshots = endpoints.includes("/api/javascript-render-snapshots");
    const supportsScreenshots = endpoints.includes("/api/page-audits/:id/screenshot");
    const supportsTraffic = endpoints.includes("/api/traffic");
    const supportsTrafficEstimates = endpoints.includes("/api/traffic-estimates");
    const supportsKeywordMatrix = endpoints.includes("/api/keyword-matrix/build");
    const supportsSerpEvidence = endpoints.includes("/api/serp-evidence/import");
    const supportsConversions = endpoints.includes("/api/conversions/import");
    const supportsLogAnalysis = endpoints.includes("/api/log-analysis/import");
    const supportsInternalLinks = endpoints.includes("/api/internal-link-graph/build");
    const supportsPageSpeed = endpoints.includes("/api/pagespeed/import");
    const supportsPositionTracking = endpoints.includes("/api/position-tracking/build");
    const supportsOnPageIdeas = endpoints.includes("/api/on-page-ideas/build");
    const supportsUrlInventory = endpoints.includes("/api/url-inventory/build");
    const supportsSitemapDiagnostics = endpoints.includes("/api/sitemap-diagnostics/build");
    const supportsBusinessImpact = endpoints.includes("/api/business-impact/build");
    const supportsOutcomeValidation = endpoints.includes("/api/outcome-validation/build");
    const supportsImpactEffort = endpoints.includes("/api/impact-effort/build");
    const supportsEntityBrand = endpoints.includes("/api/entity-brand/build");
    const supportsLocalSeo = endpoints.includes("/api/local-seo/build");
    const supportsInternationalSeo = endpoints.includes("/api/international-seo/build");
    const supportsVerifierRuns = endpoints.includes("/api/verifiers/run");
    const enabledModules = [
      supportsPageAudits ? "Page Audit" : "",
      supportsSiteCrawl ? "Site Crawl" : "",
      supportsJavascriptRenderSnapshots ? "JS Render Receipts" : "",
      supportsTraffic ? "GSC Traffic" : "",
      supportsKeywordMatrix ? "Keyword Matrix" : "",
      supportsPositionTracking ? "Position Tracking" : "",
      supportsOnPageIdeas ? "On Page Ideas" : "",
      supportsUrlInventory ? "URL Inventory" : "",
      supportsSitemapDiagnostics ? "Sitemap Diagnostics" : "",
      supportsBusinessImpact ? "Business Impact" : "",
      supportsOutcomeValidation ? "Outcome Validation" : "",
      supportsImpactEffort ? "Impact/Effort" : "",
      supportsEntityBrand ? "Entity/Brand" : "",
      supportsLocalSeo ? "Local SEO" : "",
      supportsInternationalSeo ? "International SEO" : "",
      supportsVerifierRuns ? "Verifier Center" : "",
      supportsPageSpeed ? "CWV" : ""
    ].filter(Boolean);
    return {
      checked: true,
      ok: supportsPageAudits,
      status: supportsPageAudits ? `HTTP 200 / ${enabledModules.join(" / ").toLowerCase()}${supportsScreenshots ? " / screenshots" : ""}${supportsTrafficEstimates ? " / estimates" : ""}${supportsSerpEvidence ? " / serp" : ""}${supportsConversions ? " / conversions" : ""}${supportsLogAnalysis ? " / logs" : ""}${supportsInternalLinks ? " / links" : ""}` : "缺 page-audits 能力",
      capabilities: endpoints,
      enabledModules,
      supportsScreenshots,
      supportsSiteCrawl,
      supportsJavascriptRenderSnapshots,
      supportsTraffic,
      supportsTrafficEstimates,
      supportsKeywordMatrix,
      supportsSerpEvidence,
      supportsConversions,
      supportsLogAnalysis,
      supportsInternalLinks,
      supportsPageSpeed,
      supportsPositionTracking,
      supportsOnPageIdeas,
      supportsUrlInventory,
      supportsSitemapDiagnostics,
      supportsBusinessImpact,
      supportsOutcomeValidation,
      supportsImpactEffort,
      supportsEntityBrand,
      supportsLocalSeo,
      supportsInternationalSeo,
      supportsVerifierRuns,
      javascriptRendering,
      javascriptRenderingCurrentPass,
      error: supportsPageAudits ? "" : "capabilities missing /api/page-audits"
    };
  } catch (error) {
    return {
      checked: true,
      ok: false,
      status: error.name === "AbortError" ? "超时" : "未连接",
      capabilities: [],
      enabledModules: [],
      supportsScreenshots: false,
      supportsSiteCrawl: false,
      supportsJavascriptRenderSnapshots: false,
      javascriptRendering: null,
      javascriptRenderingCurrentPass: false,
      error: error.message
    };
  }
}

async function fetchTrafficEstimate(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/traffic-estimates?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return { ...emptyEstimateState(), status: `HTTP ${res.status}` };
    const data = await res.json();
    const estimate = data.estimate || null;
    if (!estimate) return { ...emptyEstimateState(), ok: true, status: "no traffic estimate" };
    return normalizeClientEstimate(estimate);
  } catch (error) {
    return { ...emptyEstimateState(), status: error.name === "AbortError" ? "超时" : "未连接", error: error.message };
  }
}

async function fetchDataReadiness(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/data-readiness?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return null;
    return normalizeClientDataReadiness(await res.json());
  } catch (_error) {
    return null;
  }
}

async function fetchTrafficInsights(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/traffic-insights?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return { ...emptyTrafficInsightsState(), status: `HTTP ${res.status}` };
    const data = await res.json();
    return normalizeClientTrafficInsights(data);
  } catch (error) {
    return { ...emptyTrafficInsightsState(), status: error.name === "AbortError" ? "超时" : "未连接", error: error.message };
  }
}

async function fetchSecurityStatus() {
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/security/status`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1200);
    if (!res.ok) return { ...emptySecurityState(), status: `HTTP ${res.status}` };
    return normalizeClientSecurity(await res.json());
  } catch (error) {
    return { ...emptySecurityState(), status: error.name === "AbortError" ? "超时" : "未连接", reason: error.message || String(error) };
  }
}

async function fetchDataSourceStatus(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/data-sources?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return { ...emptyDataSourceState(raw), status: `HTTP ${res.status}` };
    const data = await res.json();
    return normalizeClientDataSource(data.matched || null, data);
  } catch (error) {
    return { ...emptyDataSourceState(raw), status: error.name === "AbortError" ? "超时" : "未连接", reason: error.name === "AbortError" ? "数据源体检请求超时" : "本地 workbench API 未启动或无法访问" };
  }
}

async function fetchGscSetupGuide(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/setup-guide?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    const host = raw.host || (raw.url ? safeHostname(raw.url) : "");
    return {
      ok: false,
      host,
      checks: [{ id: "workbench_api", label: "Workbench API reachable", ok: false, evidence: error.message || String(error) }],
      nextActions: ["Start the local SEO Copilot workbench API, then click Connect Local GSC again."],
      recommendedConfig: {
        host,
        property: `sc-domain:${host || "example.com"}`,
        db: `./data/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`,
        sourceLabel: "GSC Search Analytics · local SQLite"
      },
      integrity: [
        "This fallback does not perform Google OAuth.",
        "It does not fabricate clicks, impressions, CTR, or average position."
      ]
    };
  }
}

async function fetchGscOAuthReadiness(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/oauth-readiness?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (error) {
    const host = raw.host || (raw.url ? safeHostname(raw.url) : "");
    return {
      ok: false,
      mode: "readiness_only",
      status: "未连接",
      host,
      property: `sc-domain:${host || "example.com"}`,
      requiredScopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
      checks: [{ id: "workbench_api", label: "Workbench API reachable", ok: false, evidence: error.message || String(error) }],
      implementationChecklist: ["Start local workbench API, then retry OAuth readiness."],
      nextActions: ["Start the local SEO Copilot workbench API."],
      boundary: { noOAuthFlowStarted: true, noRefreshTokenStored: true, noGoogleApiCalled: true, noTrafficFabricated: true },
      integrity: ["Fallback readiness does not perform OAuth and does not fabricate GSC data."]
    };
  }
}

async function fetchGscServiceAccountReadiness(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/service-account-readiness?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (error) {
    return emptyGscServiceAccountReadiness(raw, error);
  }
}

async function fetchGscNetworkCheck(raw = {}) {
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/gsc/network-check`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({
        url: raw.url || "",
        origin: raw.origin || "",
        host: raw.host || safeHostname(raw.url || ""),
        timeoutMs: 8000
      })
    }, 12000);
    const data = await res.json().catch(() => ({}));
    if (!data || !data.mode) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (error) {
    return {
      ok: false,
      mode: "gsc_google_api_network_check",
      status: "workbench_unreachable",
      diagnosis: error.message || String(error),
      probes: [],
      nextActions: ["Start the local Workbench API, then run Google API network check again."],
      boundary: {
        noServiceAccountKeyUsed: true,
        noAccessTokenReturned: true,
        noRefreshTokenReturned: true,
        noSearchAnalyticsCalled: true,
        noTrafficFabricated: true
      }
    };
  }
}

async function fetchTrafficSnapshot(raw) {
  try {
    const params = new URLSearchParams({
      url: raw.url,
      origin: raw.origin,
      host: raw.host || safeHostname(raw.url)
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/traffic?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return { ...emptyTrafficState(), status: `HTTP ${res.status}` };
    const data = await res.json();
    const traffic = data.traffic || data.bridge || null;
    if (!traffic) {
      return {
        ...emptyTrafficState(),
        ok: true,
        status: data.bridge && data.bridge.status ? data.bridge.status : "no traffic snapshot",
        reason: data.bridge && data.bridge.reason ? data.bridge.reason : "No verified GSC source returned traffic for this host.",
        sourceStatus: data.dataSource || data.bridge && data.bridge.sourceStatus || null
      };
    }
    const normalized = normalizeClientTraffic(traffic);
    normalized.sourceStatus = normalized.sourceStatus || data.dataSource || null;
    return normalized;
  } catch (error) {
    return { ...emptyTrafficState(), status: error.name === "AbortError" ? "超时" : "未连接", error: error.name === "AbortError" ? "Workbench 请求超时" : "本地 workbench API 未启动或无法访问" };
  }
}

async function fetchAiVisibility(raw) {
  try {
    const params = new URLSearchParams({
      siteId: ALPHANE_GEO_PROFILE.siteId,
      host: raw.host || safeHostname(raw.url),
      url: raw.url
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/ai-visibility?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1500);
    if (!res.ok) return { ...emptyAiVisibilityState(), status: `HTTP ${res.status}` };
    const data = await res.json();
    return normalizeClientAiVisibility(data);
  } catch (error) {
    return { ...emptyAiVisibilityState(), status: error.name === "AbortError" ? "超时" : "未连接", error: error.message };
  }
}

async function fetchKeywordMatrix(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-matrix/latest?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, matrix: null };
    const data = await res.json();
    return { ok: true, status: data.matrix ? "available" : "empty", matrix: data.matrix || null };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", matrix: null, error: error.message };
  }
}

async function fetchKeywordStructureMap(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-structure-map/latest?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshot: null };
    const data = await res.json();
    return { ok: true, status: data.snapshot ? "available" : "empty", snapshot: data.snapshot || null };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshot: null, error: error.message };
  }
}

async function fetchUrlInventory(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/url-inventory/latest?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshot: null };
    const data = await res.json();
    return { ok: true, status: data.snapshot ? "available" : "empty", snapshot: data.snapshot || null };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshot: null, error: error.message };
  }
}

async function fetchSitemapDiagnostics(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/sitemap-diagnostics/latest?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshot: null };
    const data = await res.json();
    return { ok: true, status: data.snapshot ? "available" : "empty", snapshot: data.snapshot || null };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshot: null, error: error.message };
  }
}

async function fetchSemrushImports(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/semrush/imports?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, imports: [] };
    const data = await res.json();
    return { ok: true, status: "available", imports: Array.isArray(data.imports) ? data.imports : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", imports: [], error: error.message };
  }
}

async function fetchSiteProfiles(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || "" });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/sites?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, sites: [] };
    const data = await res.json();
    return { ok: true, status: "available", sites: Array.isArray(data.sites) ? data.sites : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", sites: [], error: error.message };
  }
}

async function fetchWorkbenchAlerts(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/alerts?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, alerts: [], summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", alerts: Array.isArray(data.alerts) ? data.alerts : [], collection: data.collection || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", alerts: [], summary: {}, error: error.message };
  }
}

async function fetchJobs(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/jobs?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, jobs: [], summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", jobs: Array.isArray(data.jobs) ? data.jobs : [], summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", jobs: [], summary: {}, error: error.message };
  }
}

async function fetchChangeLog(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || ""), limit: "200" });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/change-log?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, events: [], summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", events: Array.isArray(data.events) ? data.events : [], summary: data.summary || {}, integrity: Array.isArray(data.integrity) ? data.integrity : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", events: [], summary: {}, error: error.message };
  }
}

async function fetchSchedules(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/schedules?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, schedules: [], summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", schedules: Array.isArray(data.schedules) ? data.schedules : [], summary: data.summary || {}, integrity: Array.isArray(data.integrity) ? data.integrity : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", schedules: [], summary: {}, error: error.message };
  }
}

async function fetchAgentReview(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/agent-review?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", reviews: Array.isArray(data.reviews) ? data.reviews : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchPositionTracking(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/position-tracking?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchKeywordIntelligence(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/keyword-intelligence?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchOnPageIdeas(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/on-page-ideas?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchBacklinkIntelligence(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/backlink-intelligence?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchAiVisibilityIntelligence(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/ai-visibility-intelligence?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchDecayFreshness(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/decay-freshness?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchFrameworkTemplates(raw) {
  try {
    const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-templates?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return { ok: true, status: "available", snapshots: Array.isArray(data.snapshots) ? data.snapshots : [], latest: data.latest || null, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchFrameworkTemplate(raw, taskId) {
  const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || ""), taskId });
  const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-template?${params.toString()}`, {
    cache: "no-store",
    headers: workbenchAuthHeaders()
  }, 2500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchFrameworkPatchPackage(raw) {
  const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
  const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-patch-plan/package?${params.toString()}`, {
    cache: "no-store",
    headers: workbenchAuthHeaders()
  }, 2500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchFrameworkPatchHandoff(raw) {
  const params = new URLSearchParams({ host: raw && raw.host || safeHostname(raw && raw.url || "") });
  const res = await fetchWithTimeout(`${workbenchApiBase()}/framework-patch-plan/handoff?${params.toString()}`, {
    cache: "no-store",
    headers: workbenchAuthHeaders()
  }, 2500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchPrdCoverage(_raw) {
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/prd-coverage`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, summary: null };
    const data = await res.json();
    return data;
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", summary: null, error: error.message };
  }
}

async function fetchVerifierRuns() {
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/verifiers`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, runs: [], latest: null, suites: [] };
    const data = await res.json();
    return data && data.ok ? data : { ok: false, status: "empty", runs: [], latest: null, suites: [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", runs: [], latest: null, suites: [], error: error.message };
  }
}

async function postVerifierRun(payload) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/verifiers/run`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify(payload || { suite: "quick" })
  }, 60000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postWorkbenchPairing() {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/pair`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({
      client: "seo-copilot-extension",
      requestedAt: new Date().toISOString()
    })
  }, 2500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.paired) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postGenerateAlerts(raw) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/alerts/generate`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({ host: raw.host || safeHostname(raw.url || "") })
  }, 2500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { ok: true, status: "available", alerts: Array.isArray(data.alerts) ? data.alerts : [], collection: data.collection || null, summary: data.summary || {} };
}

async function matchSiteProfile(raw) {
  try {
    const res = await fetchWithTimeout(`${workbenchApiBase()}/sites/match`, {
      method: "POST",
      cache: "no-store",
      headers: workbenchHeaders(),
      body: JSON.stringify({ url: raw.url || "", origin: raw.origin || "", host: raw.host || safeHostname(raw.url || "") })
    }, 1800);
    if (!res.ok) return { ok: false, matched: false, site: null, status: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, matched: Boolean(data.matched), site: data.site || null };
  } catch (error) {
    return { ok: false, matched: false, site: null, status: error.name === "AbortError" ? "超时" : "未连接", error: error.message };
  }
}

async function postSiteProfile(payload) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/sites`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify(payload)
  }, 2200);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postSiteDataDeletePlan(host) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/privacy/site-data/delete-plan`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({ host })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postSiteDataDelete(host) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/privacy/site-data/delete`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({ host, confirm: true, confirmHost: host })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchDbBackup() {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/db/backup`, {
    method: "GET",
    cache: "no-store",
    headers: workbenchAuthHeaders()
  }, 8000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postDbRestorePlan(payload) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/db/restore-plan`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify(payload || {})
  }, 8000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function postDbRestore(payload) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/db/restore`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify(payload || {})
  }, 10000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchSiteAudits(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/site-audits?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, audits: [] };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      audits: Array.isArray(data.audits)
        ? data.audits.map((audit) => ({ ...audit, issuesObserved: Array.isArray(audit && audit.issues) }))
        : []
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", audits: [], error: error.message };
  }
}

async function fetchJavascriptRenderSnapshots(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/javascript-render-snapshots?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshots: [] };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      boundary: data.boundary || "Local browser receipts only; no Google/search outcome proof."
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshots: [], error: error.message };
  }
}

async function fetchUrlInspections(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/url-inspections?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, inspections: [] };
    const data = await res.json();
    return { ok: true, status: "available", inspections: Array.isArray(data.inspections) ? data.inspections : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", inspections: [], error: error.message };
  }
}

async function fetchContentBriefs(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/content-briefs?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, briefs: [] };
    const data = await res.json();
    return { ok: true, status: "available", briefs: Array.isArray(data.briefs) ? data.briefs : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", briefs: [], error: error.message };
  }
}

async function fetchSerpEvidence(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/serp-evidence?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshots: [], latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshots: [], latest: null, summary: {}, error: error.message };
  }
}

async function fetchConversions(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/conversions?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshots: [], latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshots: [], latest: null, summary: {}, error: error.message };
  }
}

async function fetchLogAnalysis(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/log-analysis?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, snapshots: [], latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", snapshots: [], latest: null, summary: {}, error: error.message };
  }
}

async function fetchInternalLinkGraph(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/internal-link-graph?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      graphs: Array.isArray(data.graphs) ? data.graphs : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchPageSpeed(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/pagespeed?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchImpactEffort(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/impact-effort?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchBusinessImpact(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/business-impact?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchOutcomeValidation(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/outcome-validation?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchEntityBrand(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/entity-brand?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchLocalSeo(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/local-seo?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchInternationalSeo(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/international-seo?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, latest: null, summary: {} };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      summary: data.summary || {}
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", latest: null, summary: {}, error: error.message };
  }
}

async function fetchAuthorityVisibility(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/authority-visibility?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}` };
    const data = await res.json();
    return {
      ok: true,
      status: "available",
      backlink: data.backlink || null,
      ai: data.ai || null,
      integrity: Array.isArray(data.integrity) ? data.integrity : []
    };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", backlink: null, ai: null, error: error.message };
  }
}

async function fetchCompetitorStrategy(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/competitor-strategy?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}` };
    const data = await res.json();
    return data && data.ok ? data : { ok: false, status: "empty" };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", error: error.message };
  }
}

async function fetchVerificationCenter(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/verification-center?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, taskRows: [], actionItems: [], summary: {} };
    const data = await res.json();
    return data && data.ok ? data : { ok: false, status: "empty", taskRows: [], actionItems: [], summary: {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", taskRows: [], actionItems: [], summary: {}, error: error.message };
  }
}

async function fetchContentQuality(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/content-quality?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, rows: [], summary: {} };
    const data = await res.json();
    return data && data.ok ? data : { ok: false, status: "empty", rows: [], summary: {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", rows: [], summary: {}, error: error.message };
  }
}

async function postContentQuality(raw) {
  const res = await fetchWithTimeout(`${workbenchApiBase()}/content-quality`, {
    method: "POST",
    cache: "no-store",
    headers: workbenchHeaders(),
    body: JSON.stringify({ host: raw.host || safeHostname(raw.url), site: raw.host || safeHostname(raw.url) })
  }, 5000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchWorkbenchTasks(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/tasks?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 1800);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, tasks: [] };
    const data = await res.json();
    return { ok: true, status: "available", tasks: Array.isArray(data.tasks) ? data.tasks : [] };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", tasks: [], error: error.message };
  }
}

async function fetchExternalIssueReadiness(raw, provider) {
  try {
    const params = new URLSearchParams({
      host: raw.host || safeHostname(raw.url),
      provider: provider || selectedExternalIssueProvider(),
      limit: "3"
    });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/external-issues/readiness?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (error) {
    return {
      ok: false,
      mode: "readiness_only",
      provider: provider || selectedExternalIssueProvider(),
      canCreateLive: false,
      configErrors: [error.message || String(error)],
      checks: [{ id: "workbench_api", label: "Workbench API reachable", ok: false, evidence: error.message || String(error) }],
      payloads: [],
      curlPreviews: [],
      boundary: { noExternalApiCalled: true, noIssueCreated: true, noSecretReturned: true },
      nextStep: "Start local workbench API and retry readiness."
    };
  }
}

async function fetchWorkbenchReport(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/reports/workbench?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, markdown: "" };
    const data = await res.json();
    return { ok: true, status: "available", markdown: data.markdown || "", summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", markdown: "", error: error.message };
  }
}

async function fetchWorkbenchReportExports(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/reports/workbench/export?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 3000);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, files: {} };
    const data = await res.json();
    return { ok: true, status: "available", files: data.files || {}, summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", files: {}, error: error.message };
  }
}

async function fetchTaskReport(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/reports/tasks?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, markdown: "", csv: "" };
    const data = await res.json();
    return { ok: true, status: "available", markdown: data.markdown || "", csv: data.csv || "", summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", markdown: "", csv: "", error: error.message };
  }
}

async function fetchBriefReport(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/reports/content-briefs?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, markdown: "" };
    const data = await res.json();
    return { ok: true, status: "available", markdown: data.markdown || "", summary: data.summary || {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", markdown: "", error: error.message };
  }
}

async function fetchVerificationReport(raw) {
  try {
    const params = new URLSearchParams({ host: raw.host || safeHostname(raw.url) });
    const res = await fetchWithTimeout(`${workbenchApiBase()}/reports/verification?${params.toString()}`, {
      cache: "no-store",
      headers: workbenchAuthHeaders()
    }, 2500);
    if (!res.ok) return { ok: false, status: `HTTP ${res.status}`, taskRows: [], actionItems: [], summary: {} };
    const data = await res.json();
    return data && data.ok ? data : { ok: false, status: "empty", taskRows: [], actionItems: [], summary: {} };
  } catch (error) {
    return { ok: false, status: error.name === "AbortError" ? "超时" : "未连接", taskRows: [], actionItems: [], summary: {}, error: error.message };
  }
}

function normalizeClientAiVisibility(data) {
  const ownedHost = normalizeHost(data.host || data.site || "");
  const observations = Array.isArray(data.observations) ? data.observations.map((row) => {
    const mentionedBrand = parseTriStateCell(row.mentionedBrand ?? row.mentioned_brand);
    const model = row.model || row.model_name || "";
    const modelVersion = row.modelVersion || row.model_version || "";
    const locale = row.locale || "";
    const capturedAt = row.capturedAt || row.captured_at || "";
    const sampleId = row.sampleId || row.sample_id || row.observationId || "";
    const answerText = row.answerText || row.answer_text || "";
    const answerComplete = parseTriStateCell(row.answerComplete ?? row.answer_complete ?? row.fullAnswer ?? row.full_answer) === true;
    const metadataComplete = row.metadataComplete === true || (mentionedBrand !== "unknown" && Boolean(model && modelVersion && locale && capturedAt && sampleId && answerText && answerComplete));
    const rawPosition = row.brandPosition ?? row.brand_position;
    const parsedPosition = rawPosition == null || String(rawPosition).trim() === "" ? null : Number(rawPosition);
    const citationUrls = Array.isArray(row.citationUrls) ? row.citationUrls : splitListCell(row.citation_urls || row.citations || "");
    return {
      ...row,
      prompt: row.prompt || row.promptText || "",
      platform: row.platform || "",
      model,
      modelVersion,
      locale,
      region: row.region || "",
      capturedAt,
      sampleId,
      importId: row.importId || row.import_id || "",
      answerText,
      answerComplete,
      mentionedBrand,
      metadataComplete,
      observationStatus: row.observationStatus || row.observation_status || (metadataComplete ? "complete" : "needs_data"),
      evidenceStatus: row.evidenceStatus || row.evidence_status || (metadataComplete ? "available" : "needs_data"),
      missingFields: Array.isArray(row.missingFields) ? row.missingFields : Array.isArray(row.missing_fields) ? row.missing_fields : [],
      evidenceEnvelope: row.evidenceEnvelope || row.evidence_envelope || null,
      brandPosition: Number.isFinite(parsedPosition) ? parsedPosition : null,
      competitorsMentioned: Array.isArray(row.competitorsMentioned) ? row.competitorsMentioned : splitListCell(row.competitors_mentioned || row.competitors || ""),
      citationUrls,
      ownedCitations: Array.isArray(row.ownedCitations)
        ? row.ownedCitations
        : ownedHost
          ? citationUrls.filter((url) => normalizeHost(safeHostname(url)) === ownedHost)
          : [],
      answerAccuracy: row.answerAccuracy || row.answer_accuracy || "unknown",
      notes: row.notes || ""
    };
  }) : [];
  const total = observations.length;
  const observedMentions = observations.filter((row) => row.metadataComplete === true && row.observationStatus === "complete" && row.evidenceStatus === "available" && (row.mentionedBrand === true || row.mentionedBrand === false));
  const mentions = observedMentions.filter((row) => row.mentionedBrand === true).length;
  const citationCount = ownedHost ? observations.reduce((sum, row) => sum + (row.ownedCitations || []).length, 0) : null;
  return {
    checked: true,
    ok: true,
    status: "available",
    observations,
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    collection: data.collection || null,
    summary: {
      ...(data.summary || {}),
      total,
      mentions,
      observedMentions: observedMentions.length,
      unknownMentions: total - observedMentions.length,
      mentionRate: observedMentions.length ? mentions / observedMentions.length : null,
      citationCount
    }
  };
}

function inferFrameworkFromPage(raw) {
  const html = `${raw && raw.html || ""} ${raw && raw.external && raw.external.rawHtml && raw.external.rawHtml.bodySnippet || ""}`.toLowerCase();
  const url = raw && raw.url || "";
  if (html.includes("__next") || /\/_next\//.test(html) || /\/_next\//.test(url)) return "nextjs";
  if (html.includes("nuxt")) return "nuxt";
  if (html.includes("wp-content")) return "wordpress";
  if (html.includes("shopify")) return "shopify";
  return "unknown";
}

function emptyAiVisibilityState() {
  return {
    checked: true,
    ok: false,
    status: "no ai visibility data",
    observations: [],
    tasks: [],
    summary: { total: 0, observedMentions: 0, unknownMentions: 0, mentions: 0, mentionRate: null, citationCount: 0 },
    error: ""
  };
}

function normalizeClientTraffic(input) {
  const totals = input.totals || {};
  const scope = normalizeTrafficScope(input.scope || {}, {
    clicks: Number(totals.clicks || 0),
    impressions: Number(totals.impressions || 0),
    ctr: Number(totals.ctr || 0),
    avgPosition: Number(totals.avgPosition || totals.avg_position || totals.position || 0)
  });
  return {
    checked: true,
    ok: true,
    available: input.status === "available" || Number(totals.clicks || 0) > 0 || Number(totals.impressions || 0) > 0,
    status: input.status || "available",
    source: input.source || "workbench",
    sourceLabel: input.sourceLabel || input.source || "workbench",
    dateRange: input.dateRange || null,
    totals: {
      clicks: Number(totals.clicks || 0),
      impressions: Number(totals.impressions || 0),
      ctr: Number(totals.ctr || 0),
      avgPosition: Number(totals.avgPosition || totals.avg_position || totals.position || 0)
    },
    topQueries: Array.isArray(input.topQueries) ? input.topQueries : [],
    topPages: Array.isArray(input.topPages) ? input.topPages : [],
    trend: Array.isArray(input.trend) ? input.trend : [],
    scope,
    sourceStatus: input.sourceStatus || null,
    reason: input.reason || "",
    verified: input.verified === true
  };
}

function normalizeTrafficScope(scope, fallbackTotals) {
  const page = scope.page || {};
  const site = scope.site || {};
  return {
    page: {
      available: Boolean(page.available),
      url: page.url || "",
      totals: normalizeClientTotals(page.totals || {}),
      rows: Array.isArray(page.rows) ? page.rows : [],
      topQueries: Array.isArray(page.topQueries) ? page.topQueries : [],
      trend: Array.isArray(page.trend) ? page.trend : []
    },
    site: {
      available: site.available !== false && Boolean(fallbackTotals.clicks || fallbackTotals.impressions || site.available),
      host: site.host || "",
      totals: normalizeClientTotals(site.totals || fallbackTotals || {}),
      topQueries: Array.isArray(site.topQueries) ? site.topQueries : [],
      topPages: Array.isArray(site.topPages) ? site.topPages : [],
      trend: Array.isArray(site.trend) ? site.trend : []
    }
  };
}

function normalizeClientTrafficInsights(input) {
  const summary = input && input.summary || {};
  return {
    ok: Boolean(input && input.ok !== false),
    source: input && input.source || "verified_gsc",
    status: input && input.status || "available",
    host: input && input.host || "",
    rowCount: Number(input && input.rowCount || 0),
    insightCount: Number(input && input.insightCount || 0),
    summary: {
      total: Number(summary.total || 0),
      priorityCounts: summary.priorityCounts || {},
      typeCounts: summary.typeCounts || {},
      estimatedLostClicks: summary.estimatedLostClicks == null ? null : Number(summary.estimatedLostClicks),
      estimatedLostClicksStatus: summary.estimatedLostClicksStatus || "not_estimated"
    },
    insights: Array.isArray(input && input.insights) ? input.insights : []
  };
}

function normalizeClientDataReadiness(input) {
  const items = Array.isArray(input && input.items) ? input.items : [];
  return {
    ok: Boolean(input && input.ok !== false),
    host: input && input.host || "",
    generatedAt: input && input.generatedAt || "",
    source: input && input.source || "workbench_db",
    summary: input && input.summary || {
      ready: items.filter((item) => item.status === "ready").length,
      needsData: items.filter((item) => item.status === "needs-data").length,
      blocked: items.filter((item) => item.status === "blocked").length,
      total: items.length
    },
    items: items.map((item) => ({
      key: item.key || "",
      name: item.name || "",
      status: ["ready", "needs-data", "blocked"].includes(item.status) ? item.status : "needs-data",
      count: Number(item.count || 0),
      rowCount: Number(item.rowCount || 0),
      latestId: item.latestId || "",
      latestAt: item.latestAt || "",
      proof: item.proof || "",
      action: item.action || "",
      tab: item.tab || "workbench",
      focusTarget: item.focusTarget || "",
      source: item.source || input && input.source || "workbench_db"
    })),
    integrity: Array.isArray(input && input.integrity) ? input.integrity : []
  };
}

function normalizeClientTotals(totals) {
  return {
    clicks: Number(totals.clicks || 0),
    impressions: Number(totals.impressions || 0),
    ctr: Number(totals.ctr || 0),
    avgPosition: Number(totals.avgPosition || totals.avg_position || totals.position || 0)
  };
}

function emptyTrafficState() {
  return {
    checked: true,
    ok: false,
    available: false,
    status: "no traffic data",
    source: "",
    sourceLabel: "GSC/SEMrush/Similarweb not imported",
    dateRange: null,
    totals: { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 },
    topQueries: [],
    topPages: [],
    trend: [],
    scope: {
      page: { available: false, url: "", totals: { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 }, rows: [], topQueries: [], trend: [] },
      site: { available: false, host: "", totals: { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 }, topQueries: [], topPages: [], trend: [] }
    },
    sourceStatus: null,
    error: "",
    reason: "",
    verified: false
  };
}

function emptyTrafficInsightsState() {
  return {
    ok: true,
    source: "verified_gsc",
    status: "no traffic insights",
    host: "",
    rowCount: 0,
    insightCount: 0,
    summary: { total: 0, priorityCounts: {}, typeCounts: {}, estimatedLostClicks: null, estimatedLostClicksStatus: "not_estimated" },
    insights: []
  };
}

function normalizeClientDataSource(input, envelope = {}) {
  const host = input && input.host || "";
  return {
    checked: true,
    ok: Boolean(input),
    configured: Boolean(input && input.configured),
    exists: Boolean(input && input.exists),
    active: input && input.status === "active",
    status: input && input.status || "no_verified_gsc_source",
    type: input && input.type || "gsc_sqlite",
    host,
    property: input && input.property || "",
    db: input && input.db || "",
    sourceLabel: input && input.sourceLabel || "",
    latestCapturedAt: input && input.latestCapturedAt || "",
    searchDateRange: input && input.searchDateRange || null,
    rows: Number(input && input.rows || 0),
    dataTier: input && input.dataTier || "",
    dimensions: Array.isArray(input && input.dimensions) ? input.dimensions : [],
    reason: input && input.reason || "",
    sourcesCount: Number(envelope.count || 0),
    gscSourcesPath: envelope.gscSourcesPath || ""
  };
}

function emptyGscSetupGuide(raw = {}) {
  const host = raw.host || (raw.url ? safeHostname(raw.url) : "");
  return {
    ok: false,
    host,
    checks: [{ id: "gsc_source", label: "Verified GSC source", ok: false, evidence: "No Search Analytics source has been confirmed yet." }],
    nextActions: [
      "Start the local SEO Copilot workbench API if it is offline.",
      "Sync Search Console Search Analytics to a local SQLite file for this host.",
      "Add host, property and db path to data/gsc-sources.json, then click Connect Local GSC again."
    ],
    recommendedConfig: {
      host,
      property: `sc-domain:${host || "example.com"}`,
      db: `./data/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`,
      sourceLabel: "GSC Search Analytics · local SQLite"
    },
    integrity: [
      "This guide does not perform Google OAuth.",
      "It does not fabricate clicks, impressions, CTR, average position, rankings, or revenue."
    ]
  };
}

function emptyGscServiceAccountReadiness(raw = {}, error = null) {
  const host = raw.host || (raw.url ? safeHostname(raw.url) : "");
  const property = `sc-domain:${host || "example.com"}`;
  const recommendedDb = `./data/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`;
  return {
    ok: false,
    mode: "service_account_readiness",
    host,
    property,
    serviceAccount: {
      status: "not_configured",
      configured: false,
      clientEmail: "",
      projectId: "",
      property,
      host,
      recommendedDb,
      evidence: error ? error.message || String(error) : "No service account readiness has been fetched yet.",
      listSitesCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000",
      syncCommand: `node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property ${property} --db ${recommendedDb} --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000`
    },
    networkCheck: emptyGscNetworkCheck(),
    lastLiveProofRun: null,
    sqliteContract: {
      requiredDimensions: ["query", "page"],
      recommendedConfig: { host, property, db: recommendedDb, sourceLabel: "GSC Search Analytics · local SQLite" }
    },
    checks: [{ id: "workbench_api", label: "Workbench API reachable", ok: false, evidence: error ? error.message || String(error) : "Start Workbench API to inspect service account readiness." }],
    nextActions: [
      "Configure SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS outside the extension.",
      "Add the service account email to the target Search Console property.",
      "Run the sync script only after Google OAuth/Search Console network access works."
    ],
    boundary: {
      noAccessTokenReturned: true,
      noPrivateKeyReturned: true,
      noGoogleApiCalled: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    }
  };
}

function emptyGscNetworkCheck() {
  return {
    ok: false,
    mode: "gsc_google_api_network_check",
    status: "not_run",
    probes: [],
    diagnosis: "Google API 网络尚未检查。",
    nextActions: ["点击“检查 Google API 网络”，先确认 oauth2.googleapis.com 和 searchconsole.googleapis.com 是否可达。"],
    boundary: {
      noServiceAccountKeyUsed: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noSearchAnalyticsCalled: true,
      noTrafficFabricated: true
    }
  };
}

function normalizeClientSecurity(input = {}) {
  return {
    checked: true,
    ok: Boolean(input.ok),
    status: input.status || "unknown",
    localhostOnly: Boolean(input.localhostOnly),
    tokenRequired: Boolean(input.tokenRequired),
    tokenConfiguredFromEnv: Boolean(input.tokenConfiguredFromEnv),
    usingDefaultToken: Boolean(input.usingDefaultToken),
    tokenPreview: input.tokenPreview || "",
    checks: Array.isArray(input.checks) ? input.checks : [],
    recommendations: Array.isArray(input.recommendations) ? input.recommendations : [],
    integrity: Array.isArray(input.integrity) ? input.integrity : [],
    secretVault: input.secretVault && typeof input.secretVault === "object" ? input.secretVault : { status: "unknown", count: 0, secrets: [] }
  };
}

function emptySecurityState() {
  return {
    checked: true,
    ok: false,
    status: "unavailable",
    localhostOnly: false,
    tokenRequired: false,
    tokenConfiguredFromEnv: false,
    usingDefaultToken: true,
    tokenPreview: "",
    checks: [],
    recommendations: ["Start the local workbench API, then refresh SEO Copilot."],
    integrity: ["No security status was read."],
    secretVault: { status: "unknown", count: 0, secrets: [] }
  };
}

function emptyDataSourceState(raw = {}) {
  return {
    checked: true,
    ok: false,
    configured: false,
    exists: false,
    active: false,
    status: "no_verified_gsc_source",
    type: "gsc_sqlite",
    host: raw.host || (raw.url ? safeHostname(raw.url) : ""),
    property: "",
    db: "",
    sourceLabel: "",
    latestCapturedAt: "",
    searchDateRange: null,
    rows: 0,
    dataTier: "",
    dimensions: [],
    reason: "No Search Console property or local GSC SQLite source is configured for this host.",
    sourcesCount: 0,
    gscSourcesPath: ""
  };
}

function normalizeClientEstimate(input) {
  const metrics = input.metrics || {};
  return {
    checked: true,
    ok: true,
    available: input.status === "available" || Number(metrics.monthlyVisits || 0) > 0,
    status: input.status || "available",
    source: input.source || "workbench",
    sourceLabel: input.sourceLabel || input.source || "workbench estimate",
    confidence: input.confidence || "estimate",
    metrics: {
      monthlyVisits: Number(metrics.monthlyVisits || 0),
      bounceRate: Number(metrics.bounceRate || 0),
      pagesPerVisit: Number(metrics.pagesPerVisit || 0),
      visitDurationSeconds: Number(metrics.visitDurationSeconds || 0),
      globalRank: Number(metrics.globalRank || 0),
      countryRank: Number(metrics.countryRank || 0),
      country: metrics.country || "",
      domainCreatedAt: metrics.domainCreatedAt || "",
      domainExpiresAt: metrics.domainExpiresAt || "",
      domainAgeYears: Number(metrics.domainAgeYears || 0)
    },
    trafficSources: Array.isArray(input.trafficSources) ? input.trafficSources : [],
    topKeywords: Array.isArray(input.topKeywords) ? input.topKeywords : [],
    trend: Array.isArray(input.trend) ? input.trend : [],
    error: ""
  };
}

function emptyEstimateState() {
  return {
    checked: true,
    ok: false,
    available: false,
    status: "no traffic estimate",
    source: "",
    sourceLabel: "Similarweb/Semrush/Ahrefs not imported",
    confidence: "missing",
    metrics: {
      monthlyVisits: 0,
      bounceRate: 0,
      pagesPerVisit: 0,
      visitDurationSeconds: 0,
      globalRank: 0,
      countryRank: 0,
      country: "",
      domainCreatedAt: "",
      domainExpiresAt: "",
      domainAgeYears: 0
    },
    trafficSources: [],
    topKeywords: [],
    trend: [],
    error: ""
  };
}

async function fetchUrlStatus(url) {
  try {
    const res = await fetchWithTimeout(url, { method: "GET", cache: "no-store", credentials: "omit", redirect: "follow" }, 4500);
    const finalUrl = res.url || url;
    const redirected = normalizeCompareUrl(finalUrl) !== normalizeCompareUrl(url);
    return { checked: true, ok: res.ok, status: `HTTP ${res.status}${redirected ? " / redirected" : ""}`, statusCode: res.status, finalUrl, redirected, error: res.ok ? "" : res.statusText };
  } catch (error) {
    return { checked: true, ok: false, status: error.name === "AbortError" ? "超时" : "抓取失败", statusCode: 0, finalUrl: "", redirected: false, error: error.message };
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function extractBodyHtml(html) {
  const match = String(html || "").match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  return match ? match[1] : "";
}

function countMatches(text, regex) {
  return (String(text || "").match(regex) || []).length;
}

function normalizedUrlTextIncludes(text, url) {
  const variants = new Set([
    url,
    removeTrailingSlash(url),
    encodeURI(url),
    removeTrailingSlash(encodeURI(url))
  ]);
  return Array.from(variants).some((candidate) => candidate && text.includes(candidate));
}

function normalizeCompareUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return removeTrailingSlash(parsed.href);
  } catch (_error) {
    return removeTrailingSlash(url);
  }
}

function robotsDisallowsPath(text, path) {
  return robotsAccessVerdict(text, path, "googlebot").blocked;
}

function robotsAccessVerdict(text, path, userAgent = "googlebot") {
  const target = normalizeRobotsTarget(path || "/");
  const groups = parseRobotsGroups(text);
  const applicable = selectRobotsGroups(groups, userAgent);
  let best = null;
  applicable.forEach((group) => {
    group.rules.forEach((rule) => {
      if (!rule.path) return;
      if (!robotsPathMatches(target, rule.path)) return;
      const normalizedRule = normalizeRobotsPattern(rule.path);
      const matchLength = robotsRuleMatchLength(target, normalizedRule);
      const candidate = { ...rule, normalizedRule, matchLength };
      if (!best || candidate.matchLength > best.matchLength || (candidate.matchLength === best.matchLength && candidate.type === "allow")) {
        best = candidate;
      }
    });
  });
  return {
    blocked: best ? best.type === "disallow" : false,
    allowed: best ? best.type === "allow" : true,
    type: best ? best.type : "",
    rule: best ? `${best.type}: ${best.path}` : "",
    target,
    userAgent,
    groupsChecked: applicable.length
  };
}

function emptyRobotsVerdict(path) {
  return {
    blocked: false,
    allowed: true,
    type: "",
    rule: "",
    target: normalizeRobotsTarget(path || "/"),
    userAgent: "googlebot",
    groupsChecked: 0
  };
}

function selectRobotsGroups(groups, userAgent) {
  const normalizedAgent = String(userAgent || "").toLowerCase();
  const exact = groups.filter((group) => group.agents.some((agent) => normalizedAgent.includes(agent) && agent !== "*"));
  if (exact.length) return exact;
  return groups.filter((group) => group.agents.includes("*"));
}

function parseRobotsGroups(text) {
  const groups = [];
  let current = null;
  String(text || "").split(/\r?\n/).forEach((line) => {
    const cleanLine = line.replace(/#.*/, "").trim();
    if (!cleanLine) return;
    const match = cleanLine.match(/^([^:]+):\s*(.*)$/);
    if (!match) return;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      return;
    }
    if (!current) return;
    if (key === "allow" || key === "disallow") {
      current.rules.push({ type: key, path: value });
    }
  });
  return groups;
}

function robotsPathMatches(path, rulePath) {
  if (rulePath === "") return false;
  const pattern = normalizeRobotsPattern(rulePath);
  const anchored = pattern.endsWith("$");
  const normalizedRule = anchored ? pattern.slice(0, -1) : pattern;
  const target = normalizeRobotsTarget(path);
  if (!normalizedRule.includes("*")) return anchored ? target === normalizedRule : target.startsWith(normalizedRule);

  // Reserve the suffix for a terminal $, then match literal chunks left to right.
  // This avoids backtracking through a site-supplied regular expression.
  const parts = normalizedRule.split("*");
  const prefix = parts.shift();
  if (!target.startsWith(prefix)) return false;
  let cursor = prefix.length;
  const suffix = anchored ? parts.pop() : "";
  if (suffix && !target.endsWith(suffix)) return false;
  const end = target.length - suffix.length;
  for (const part of parts) {
    if (!part) continue;
    const at = target.indexOf(part, cursor);
    if (at < 0) return false;
    cursor = at + part.length;
  }
  return cursor <= end;
}

function robotsRuleMatchLength(path, rulePath) {
  const target = normalizeRobotsTarget(path);
  const normalizedRule = normalizeRobotsPattern(rulePath).replace(/\$$/, "");
  if (!robotsPathMatches(target, rulePath)) return -1;
  if (!normalizedRule.includes("*")) return normalizedRule.length;
  const prefix = normalizedRule.split("*")[0] || "";
  return Math.max(prefix.length, normalizedRule.replace(/\*/g, "").length);
}

function normalizePath(path) {
  try {
    const parsed = new URL(path, "https://example.com");
    return parsed.pathname || "/";
  } catch (_error) {
    return path && path.startsWith("/") ? path : `/${path || ""}`;
  }
}

function normalizeRobotsTarget(path) {
  try {
    const parsed = new URL(path, "https://example.com");
    return `${parsed.pathname || "/"}${parsed.search || ""}`;
  } catch (_error) {
    return path && path.startsWith("/") ? path : `/${path || ""}`;
  }
}

function normalizeRobotsPattern(rulePath) {
  const text = String(rulePath || "").trim();
  if (!text) return "";
  return text.startsWith("/") ? text : `/${text}`;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function removeTrailingSlash(url) {
  return url && url.length > 1 ? url.replace(/\/$/, "") : url;
}

function safeHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (_error) {
    return "当前页面";
  }
}

function normalizeHost(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) return "";
  try {
    return new URL(text.includes("://") ? text : `https://${text}`).hostname.replace(/^www\./, "");
  } catch (_error) {
    return text.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  }
}

function formatNumber(value) {
  if (value === "" || value == null) return "—";
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(n));
}

function displayMetric(value) {
  if (value === "" || value == null) return "—";
  return String(value);
}

function formatAuthorityMetricGroupsForUi(groups = []) {
  return Array.isArray(groups) && groups.length
    ? groups.map((group) => `${group.provider || "unknown"}/${group.metricName || "unknown"}=${displayMetric(group.average)} (${formatNumber(group.observedRows)} row(s))`).join("; ")
    : "needs data";
}

function authorityMetricLabelForUi(row = {}) {
  const metric = row.authorityMetric || {};
  return `${metric.provider || row.metricProvider || "unknown"}/${metric.metricName || row.metricName || "authority_unspecified"}=${displayMetric(metric.value ?? row.authority)}`;
}

function formatPct(value) {
  if (value === "" || value == null) return "—";
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0%";
  return `${(n * 100).toFixed(n > 0 && n < 0.01 ? 2 : 1)}%`;
}

function formatDecimal(value) {
  if (value === "" || value == null) return "—";
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n === 0) return "0";
  return n.toFixed(n >= 10 ? 1 : 2);
}

function formatCurrency(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n === 0) return "$0";
  return `$${n.toFixed(n >= 10 ? 0 : 2)}`;
}

function formatDuration(seconds) {
  const n = Math.max(0, Math.round(Number(seconds || 0)));
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function shortDate(value) {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(5, 10);
  if (/^\d{4}-\d{2}/.test(text)) return text.slice(2, 7);
  return text.slice(0, 10);
}

function formatDateRange(range) {
  if (!range) return "";
  if (typeof range === "string") return range;
  const start = range.start || range.from || "";
  const end = range.end || range.to || "";
  if (start && end) return `${start}..${end}`;
  return start || end || "";
}

function shortUrl(value) {
  const text = String(value || "");
  try {
    const parsed = new URL(text);
    return parsed.pathname === "/" ? parsed.hostname : parsed.pathname;
  } catch (_error) {
    return text.length > 70 ? `${text.slice(0, 67)}...` : text;
  }
}

function shortPath(value) {
  const text = String(value || "");
  const parts = text.split("/");
  if (parts.length <= 4) return text;
  return `${parts.slice(0, 3).join("/")}/.../${parts.slice(-2).join("/")}`;
}

function shortDateTime(value) {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return `${text.slice(0, 10)} ${text.slice(11, 16)}`;
  return text.slice(0, 16);
}

function createPreviewRaw() {
  const url = "https://example.com/ai-community-events";
  const origin = "https://example.com";
  return {
    url,
    origin,
    host: "example.com",
    title: "AI Community Events and Chapters | Example Brand",
    description: "Find local AI community events, chapters, meetups, and practical learning sessions for builders, founders, researchers, and operators.",
    keywords: "",
    robots: "index, follow",
    googlebot: "",
    hasNoindex: false,
    viewport: "width=device-width, initial-scale=1",
    lang: "en",
    canonical: url,
    path: "/ai-community-events",
    canonicalHostMismatch: false,
    h1Count: 1,
    headings: [
      { tag: "H1", text: "AI Community Events and Chapters" },
      { tag: "H2", text: "Upcoming AI Events" },
      { tag: "H2", text: "Chapter Programs" }
    ],
    links: {
      total: 6,
      internal: 4,
      external: 2,
      nofollow: 1,
      blankNoNoopener: 0,
      sample: [
        { href: "https://example.com/", text: "Home", internal: true, nofollow: false, noopener: false, target: "" },
        { href: "https://example.com/chapters", text: "Chapters", internal: true, nofollow: false, noopener: false, target: "" },
        { href: "https://partner.example.org", text: "Partner", internal: false, nofollow: false, noopener: true, target: "_blank" }
      ]
    },
    images: {
      total: 2,
      missingAlt: 0,
      missingSize: 1,
      sample: [
        { src: "https://example.com/event.jpg", alt: "AI community event with builders and founders", width: 0, height: 0 },
        { src: "https://example.com/og.jpg", alt: "Example Brand social preview", width: 1200, height: 630 }
      ]
    },
    hreflang: {
      total: 2,
      missingLang: 0,
      missingHref: 0,
      items: [
        { lang: "en", href: "https://example.com/en/ai-community-events" },
        { lang: "zh-CN", href: "https://example.com/zh/ai-community-events" }
      ]
    },
    schema: {
      total: 1,
      invalid: 0,
      types: ["WebPage"]
    },
    social: {
      ogTitle: "AI Community Events and Chapters",
      ogDescription: "Find local AI community events and chapters.",
      ogImage: "https://example.com/og.jpg",
      twitterCard: ""
    },
    performance: {
      lcp: 1860,
      fcp: 720,
      domContentLoaded: 410,
      load: 1200
    },
    topTerms: [
      { term: "ai", count: 6, density: 8.57 },
      { term: "events", count: 5, density: 7.14 },
      { term: "community", count: 4, density: 5.71 },
      { term: "chapters", count: 3, density: 4.29 },
      { term: "builders", count: 2, density: 2.86 }
    ],
    wordCount: 70,
    visibleTextLength: 420,
    htmlBytes: 1524,
    external: {
      rawHtml: { checked: true, ok: true, status: "HTTP 200", statusCode: 200, xRobotsTag: "", xRobotsNoindex: false, bytes: 1524, textLength: 420, bodyTextLength: 260, headingCount: 3, linkCount: 6, error: "" },
      robots: { checked: true, ok: true, status: "HTTP 200 / 1 sitemap", blocksCurrent: false, blocksNext: false, sitemapUrls: [`${origin}/sitemap.xml`], error: "" },
      sitemap: { checked: true, ok: true, status: "已检查 1 个 sitemap / 包含当前页", containsCurrent: true, checkedRoots: 1, checkedChildren: 0, error: "" },
      canonical: { checked: true, ok: true, status: "HTTP 200", statusCode: 200, finalUrl: url, redirected: false, error: "" },
      workbench: { checked: true, ok: false, status: "预览模式", capabilities: [], enabledModules: [], supportsScreenshots: false, supportsSiteCrawl: false, supportsJavascriptRenderSnapshots: false, javascriptRendering: null, javascriptRenderingCurrentPass: false, supportsTraffic: false, error: "不是扩展运行环境" },
      traffic: {
        checked: true,
        ok: true,
        available: false,
        verified: false,
        status: "preview_no_verified_gsc",
        source: "preview_empty",
        sourceLabel: "Preview mode · no verified GSC source",
        dateRange: {},
        totals: { clicks: "", impressions: "", ctr: "", avgPosition: "" },
        topQueries: [],
        topPages: [],
        trend: [],
        error: "Preview mode does not include fabricated Search Analytics rows."
      },
      trafficEstimate: {
        checked: true,
        ok: true,
        available: false,
        status: "preview_no_estimate_source",
        source: "preview_empty",
        sourceLabel: "Preview mode · no third-party estimate source",
        confidence: "estimate",
        metrics: {
          monthlyVisits: "",
          bounceRate: "",
          pagesPerVisit: "",
          visitDurationSeconds: "",
          globalRank: "",
          countryRank: "",
          country: "",
          domainCreatedAt: "",
          domainExpiresAt: "",
          domainAgeYears: ""
        },
        trafficSources: [],
        topKeywords: [],
        trend: [],
        error: "Preview mode keeps third-party Monthly Visits blank until a sourced CSV is imported."
      }
    }
  };
}

async function sendToPage(type) {
  if (typeof chrome === "undefined") {
    throw new Error("预览模式不能操作真实页面");
  }
  if (!activeTabId) return;
  try {
    await chrome.tabs.sendMessage(activeTabId, { type });
  } catch (_error) {
    await chrome.scripting.executeScript({
      target: { tabId: activeTabId },
      files: ["content.js"]
    });
    await chrome.tabs.sendMessage(activeTabId, { type });
  }
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

function collectSeoSignals() {
  const q = (selector) => Array.from(document.querySelectorAll(selector));
  const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
  const meta = (name) => {
    const el = document.querySelector(`meta[name="${name}" i]`);
    return el ? clean(el.getAttribute("content")) : "";
  };
  const prop = (name) => {
    const el = document.querySelector(`meta[property="${name}" i]`);
    return el ? clean(el.getAttribute("content")) : "";
  };
  const absolutize = (url) => {
    try {
      return new URL(url, location.href).href;
    } catch (_error) {
      return "";
    }
  };
  const sameHost = (url) => {
    try {
      return new URL(url, location.href).hostname === location.hostname;
    } catch (_error) {
      return false;
    }
  };
  const byteSize = (text) => {
    try {
      return new Blob([text || ""]).size;
    } catch (_error) {
      return (text || "").length;
    }
  };
  const collectPerformanceSignals = () => {
    const paint = {};
    try {
      performance.getEntriesByType("paint").forEach((entry) => {
        paint[entry.name] = entry.startTime;
      });
      const lcpEntries = performance.getEntriesByType("largest-contentful-paint");
      const lcp = lcpEntries.length ? lcpEntries[lcpEntries.length - 1].startTime : 0;
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        lcp,
        fcp: paint["first-contentful-paint"] || 0,
        domContentLoaded: nav ? nav.domContentLoadedEventEnd : 0,
        load: nav ? nav.loadEventEnd : 0
      };
    } catch (_error) {
      return { lcp: 0, fcp: 0, domContentLoaded: 0, load: 0 };
    }
  };

  const title = clean(document.title);
  const description = meta("description");
  const robots = meta("robots");
  const googlebot = meta("googlebot");
  const canonicalEl = document.querySelector('link[rel~="canonical" i]');
  const canonical = canonicalEl ? absolutize(canonicalEl.getAttribute("href")) : "";
  const headings = q("h1,h2,h3,h4,h5,h6").map((h) => ({
    tag: h.tagName.toUpperCase(),
    text: clean(h.textContent).slice(0, 180)
  }));
  const links = q("a[href]").map((a) => {
    const href = a.getAttribute("href") || "";
    const full = absolutize(href);
    const rel = clean(a.getAttribute("rel")).toLowerCase();
    const target = a.getAttribute("target") || "";
    return {
      href: full || href,
      text: clean(a.textContent || a.getAttribute("aria-label") || a.getAttribute("title")).slice(0, 120),
      internal: sameHost(full),
      nofollow: /\bnofollow\b/.test(rel),
      noopener: /\bnoopener\b/.test(rel),
      target
    };
  });
  const images = q("img").map((img) => ({
    src: img.currentSrc || img.src || img.getAttribute("src") || "",
    alt: img.getAttribute("alt") || "",
    width: img.getAttribute("width") || img.naturalWidth || "",
    height: img.getAttribute("height") || img.naturalHeight || ""
  }));
  const hreflangItems = q('link[rel~="alternate" i][hreflang]').map((link) => ({
    lang: clean(link.getAttribute("hreflang")),
    href: absolutize(link.getAttribute("href"))
  }));
  const jsonLd = q('script[type="application/ld+json"]').map((script) => {
    const text = script.textContent || "";
    const types = [];
    let valid = true;
    try {
      const parsed = JSON.parse(text);
      const visit = (node) => {
        if (!node || typeof node !== "object") return;
        if (node["@type"]) {
          if (Array.isArray(node["@type"])) types.push(...node["@type"]);
          else types.push(node["@type"]);
        }
        if (Array.isArray(node["@graph"])) node["@graph"].forEach(visit);
      };
      if (Array.isArray(parsed)) parsed.forEach(visit);
      else visit(parsed);
    } catch (_error) {
      valid = false;
    }
    return { valid, types };
  });
  const schemaTypes = jsonLd.flatMap((item) => item.types);
  const visibleText = clean(document.body ? document.body.innerText : "");
  const words = visibleText.match(/[A-Za-z0-9\u4e00-\u9fff]+/g) || [];
  const stopWords = new Set([
    "the", "and", "for", "with", "this", "that", "you", "your", "are", "from", "have", "has", "not", "can", "our", "all", "more", "into", "about",
    "一个", "这个", "那个", "我们", "你们", "他们", "可以", "不是", "没有", "以及", "或者", "因为", "所以", "页面", "网站"
  ]);
  const termCounts = new Map();
  words.forEach((word) => {
    const normalized = word.toLowerCase();
    if (normalized.length < 2 || stopWords.has(normalized)) return;
    termCounts.set(normalized, (termCounts.get(normalized) || 0) + 1);
  });
  const topTerms = Array.from(termCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([term, count]) => ({
      term,
      count,
      density: words.length ? Number(((count / words.length) * 100).toFixed(2)) : 0
    }));

  return {
    url: location.href,
    origin: location.origin,
    host: location.hostname,
    title,
    description,
    keywords: meta("keywords"),
    robots,
    googlebot,
    hasNoindex: /noindex/i.test(`${robots} ${googlebot}`),
    viewport: meta("viewport"),
    lang: document.documentElement.getAttribute("lang") || "",
    canonical,
    path: location.pathname || "/",
    pathWithSearch: `${location.pathname || "/"}${location.search || ""}`,
    canonicalHostMismatch: Boolean(canonical && !sameHost(canonical)),
    h1Count: headings.filter((h) => h.tag === "H1").length,
    headings,
    links: {
      total: links.length,
      internal: links.filter((l) => l.internal).length,
      external: links.filter((l) => !l.internal).length,
      nofollow: links.filter((l) => l.nofollow).length,
      blankNoNoopener: links.filter((l) => l.target === "_blank" && !l.noopener).length,
      sample: links.slice(0, 80)
    },
    images: {
      total: images.length,
      missingAlt: images.filter((img) => !clean(img.alt)).length,
      missingSize: images.filter((img) => !img.width || !img.height).length,
      sample: images.slice(0, 80)
    },
    hreflang: {
      total: hreflangItems.length,
      missingLang: hreflangItems.filter((item) => !item.lang).length,
      missingHref: hreflangItems.filter((item) => !item.href).length,
      items: hreflangItems.slice(0, 80)
    },
    schema: {
      total: jsonLd.length,
      invalid: jsonLd.filter((item) => !item.valid).length,
      types: schemaTypes
    },
    social: {
      ogTitle: prop("og:title"),
      ogDescription: prop("og:description"),
      ogImage: prop("og:image"),
      twitterCard: meta("twitter:card")
    },
    performance: collectPerformanceSignals(),
    topTerms,
    wordCount: words.length,
    visibleTextLength: visibleText.length,
    htmlBytes: byteSize(document.documentElement.outerHTML)
  };
}

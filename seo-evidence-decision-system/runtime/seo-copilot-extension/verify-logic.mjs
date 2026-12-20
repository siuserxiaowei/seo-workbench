import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const popupJs = readFileSync(resolve(root, "popup.js"), "utf8");
const workbenchApi = readFileSync(resolve(root, "workbench-api.mjs"), "utf8");

function extractFunction(sourceText, name) {
  let start = sourceText.indexOf(`function ${name}(`);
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

const popupNames = [
  "calculateScore",
  "buildAudit",
  "createPreviewRaw",
  "makeEvidenceId",
  "buildEvidence",
  "buildImpact",
  "summarize",
  "renderSnippetIdeas",
  "numericCellOrBlank",
  "formatNumber",
  "formatPct",
  "formatDecimal",
  "renderMetric",
  "renderConversionPanel",
  "normalizeSimplePageFilter",
  "renderPanelPaginationControls",
  "normalizeImportDiagnosticFilter",
  "renderImportDiagnosticPanel",
  "formatImportDiagnosticText",
  "sanitizeImportDiagnosticForStorage",
  "safeDiagnosticList",
  "safeDiagnosticText",
  "renderSemrushImportPanel",
  "normalizeSiteAuditFilter",
  "siteAuditPriorityRank",
  "siteAuditCategoryLabel",
  "filterSiteAuditIssues",
  "summarizeSiteAuditIssuesForUi",
  "renderSiteAuditFilterOptions",
  "renderSiteAuditCategoryChips",
  "buildSiteAuditUserView",
  "summarizeAssessmentDimensions",
  "renderSiteAuditUserSummary",
  "siteAuditToneLabel",
  "renderJavascriptRenderReceipts",
  "renderSiteAuditPanel",
  "summarizeSiteCrawlCompletion",
  "renderExecutiveGrid",
  "buildScreenReaderSummary",
  "buildGeoAudit",
  "buildEntityAudit",
  "buildPromptOpportunities",
  "normalizeKeywordMatrixFilter",
  "filterKeywordMatrixRows",
  "sortKeywordMatrixRows",
  "matrixSortValue",
  "paginateRows",
  "summarizeKeywordMatrixRows",
  "renderKeywordMatrixFilterOptions",
  "keywordMatrixColumns",
  "renderMatrixPanel",
  "normalizeBriefFilter",
  "renderBriefPanel",
  "normalizeTaskFilter",
  "isTaskOpen",
  "taskProofStatus",
  "taskProofKind",
  "taskProofSummary",
  "filterWorkbenchTasks",
  "summarizeWorkbenchTasksForUi",
  "renderTaskFilterOptions",
  "renderTaskPanel",
  "statusLabel",
  "actionStatusLabel",
  "buildDataReadiness",
  "renderDataReadinessPanel",
  "buildWorkbenchCommandIndex",
  "commandsFromToolbar",
  "commandFromControl",
  "renderWorkbenchCommandResults",
  "focusWorkbenchCommandTarget",
  "openAncestorDetails",
  "normalizeSearchText",
  "cleanText",
  "safeHostname",
  "normalizeHost",
  "normalizeSiteAuditCsvRow",
  "escapeHtml",
  "escapeAttr",
  "shortUrl",
  "shortDateTime",
  "normalizeClientTraffic",
  "normalizeTrafficScope",
  "normalizeClientTotals",
  "emptyTrafficState",
  "emptyDataSourceState",
  "emptyAiVisibilityState",
  "robotsDisallowsPath",
  "robotsAccessVerdict",
  "emptyRobotsVerdict",
  "selectRobotsGroups",
  "parseRobotsGroups",
  "robotsPathMatches",
  "robotsRuleMatchLength",
  "normalizePath",
  "normalizeRobotsTarget",
  "normalizeRobotsPattern",
  "escapeRegExp"
];

const workbenchNames = [
  "normalizeTrafficRow",
  "numberValue",
  "numberValueOrBlank",
  "normalizeCtr",
  "safeCtr"
];

const popupPrelude = `
let semrushImportFilter = { page: 1, pageSize: 12 };
let siteAuditFilter = { priority: "all", category: "all", page: 1, pageSize: 12 };
let keywordMatrixFilter = { action: "all", intent: "all", minVolume: "", maxKd: "", include: "", exclude: "", sortBy: "priorityScore", sortDir: "desc", page: 1, pageSize: 25, columns: ["keyword", "action", "intent", "volume", "kd", "currentRank", "competitorRank", "myLandingPage", "competitorLandingPage", "evidence"] };
let briefFilter = { page: 1, pageSize: 5 };
let taskFilter = { status: "open", priority: "all", source: "all", proof: "all", query: "", page: 1, pageSize: 12 };
let workbenchCommandFilter = { query: "", page: 1, pageSize: 8 };
let importDiagnosticFilter = { placeholderPage: 1, placeholderPageSize: 12, issuePage: 1, issuePageSize: 12 };
let conversionFilter = { page: 1, pageSize: 12 };
let latestSiteAuditState = null;
let latestJavascriptRenderSnapshotState = null;
const ALPHANE_GEO_PROFILE = { brandTerms: ["alphane", "alphane.ai"], host: "alphane.ai" };
globalThis.__setWorkbenchCommandPage = (page) => { workbenchCommandFilter.page = page; };
globalThis.__setImportDiagnosticFilter = (filter) => { importDiagnosticFilter = { ...importDiagnosticFilter, ...filter }; };
`;
const popupSource = popupNames.map((name) => extractFunction(popupJs, name)).join("\n");
const fns = Function(`${popupPrelude}\n${popupSource}; return { ${popupNames.join(", ")} };`)();
const workbenchSource = workbenchNames.map((name) => extractFunction(workbenchApi, name)).join("\n");
const apiFns = Function(`${workbenchSource}; return { ${workbenchNames.join(", ")} };`)();

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

check("p0 blocker caps score", fns.calculateScore([
  { status: "good", category: "snippet" },
  { status: "good", category: "structure" },
  { status: "bad", category: "indexability" }
]) <= 45);

check("non blocker bad caps score", fns.calculateScore([
  { status: "good", category: "indexability" },
  { status: "good", category: "canonical" },
  { status: "bad", category: "enhancement" }
]) <= 70);

check("robots disallow root blocks page", fns.robotsDisallowsPath("User-agent: *\nDisallow: /", "/anything"));
check("robots allow specific overrides disallow", !fns.robotsDisallowsPath("User-agent: *\nDisallow: /private/\nAllow: /private/open", "/private/open/page"));
check("robots wildcard blocks matching path", fns.robotsDisallowsPath("User-agent: *\nDisallow: /tmp/*/draft", "/tmp/a/draft"));
check("robots dollar only exact", !fns.robotsDisallowsPath("User-agent: *\nDisallow: /exact$", "/exact/page"));
const pdfPolicies = "User-agent: *\nDisallow: /*.pdf$\nAllow: /public/*.pdf$";
check("robots wildcard + end matches nested PDF", fns.robotsDisallowsPath(pdfPolicies, "/docs/demo.pdf"));
check("robots wildcard + end respects query suffix", !fns.robotsDisallowsPath(pdfPolicies, "/docs/demo.pdf?q=1"));
check("robots wildcard + end literal dot", !fns.robotsDisallowsPath(pdfPolicies, "/docs/otherpdf"));
check("robots specific wildcard + end override", !fns.robotsDisallowsPath(pdfPolicies, "/public/a.pdf"));
check("robots wildcard + end on normalized absolute URL", fns.robotsDisallowsPath(pdfPolicies, "https://example.com/docs/demo.pdf#page=2"));
check("robots literal end with nested query", fns.robotsDisallowsPath("User-agent: *\nDisallow: /book?print=1$", "/book?print=1"));
check("robots wildcard with repeated segments", fns.robotsDisallowsPath("User-agent: *\nDisallow: /*demo*demo$", "/demo-demo"));
check("robots wildcard segments cannot overlap", !fns.robotsDisallowsPath("User-agent: *\nDisallow: /*demo*demo$", "/demo"));
const baselineAudit = fns.buildAudit(fns.createPreviewRaw());
const excluded = fns.createPreviewRaw();
excluded.hasNoindex = true;
excluded.robots = "noindex";
excluded.external.rawHtml.xRobotsNoindex = true;
excluded.external.rawHtml.xRobotsTag = "noindex";
Object.assign(excluded.external.robots, { blocksCurrent: true, matchedRule: "Disallow: /" });
const excludedAudit = fns.buildAudit(excluded);
check("exclusion intent must be reviewed before assigning severity or removing directives", !excludedAudit.fixes.some(f => /^P[01]$/.test(f.priority) || /移除|放开/.test(f.title)) && excludedAudit.fixes.filter(f => /robots|noindex/i.test(f.title)).length >= 2);
check("observed exclusions do not silently cap a score", excludedAudit.impact.p0 === 0 && excludedAudit.score === baselineAudit.score);
check("robots-only observation distinguishes crawl from noindex", fns.renderExecutiveGrid(excludedAudit).includes("Noindex") && fns.buildScreenReaderSummary(excludedAudit).lines.some(x => x.includes("抓取") && x.includes("noindex")));
const crawl = fns.createPreviewRaw();
crawl.external.robots.blocksCurrent = true;
const crawlAudit = fns.buildAudit(crawl);
check("crawl restriction does not establish exclusion", fns.renderExecutiveGrid(crawlAudit).includes("Crawl restricted") && !fns.renderExecutiveGrid(crawlAudit).includes("Blocked"));
for (const link of ["https://example.com/other","https://other.example/page"]) {
  const duplicate = fns.createPreviewRaw();
  duplicate.canonical = link;
  duplicate.canonicalHostMismatch = !link.includes("example.com");
  duplicate.external.canonical.ok = false;
  duplicate.external.sitemap.containsCurrent = false;
  const review = fns.buildAudit(duplicate);
  check("review canonical ownership without forcing self-reference " + link, review.fixes.some(x => x.priority === "P2" && x.title.includes("canonical") && x.why.includes("主版本")) && !review.fixes.some(x => /^P[01]$/.test(x.priority) || /<link rel="canonical"/.test(x.how)));
}
const content = fns.createPreviewRaw();
content.title = "X".repeat(150);
content.h1Count = 4;
content.wordCount = 40;
check("length and heading count alone do not lower the score", fns.buildAudit(content).score === baselineAudit.score);
check("observed labels are distinct from unavailable data", fns.statusLabel("observed") === "Observed" && fns.statusLabel("unknown") === "Need data");
check("technical policy reviews stay out of automatic implementation", excludedAudit.fixes.filter(f => /robots|noindex/i.test(f.title)).every(f => f.automationPermission === "propose" && f.implementationTemplateEligible === false && f.outcomeEligible === false));
check("observed is neutral in the score", fns.calculateScore([{category:"snippet",status:"observed"},{category:"structure",status:"good"}]) === 100);
content.schema = {total: 0, invalid: 0, types: []};
check("no FAQ rich result opportunity", !fns.renderSnippetIdeas({raw: content}).includes("富结果机会") && !fns.buildGeoAudit(content).promptOpportunities.some(x => /FAQ|新建|Create or/.test(x.action)));
check("single session LCP is a review signal", !fns.buildAudit({...content, performance: {lcp: 5000}}).fixes.some(f => /^P[01]$/.test(f.priority)));
check("no developer-specific GSC home path", !/\/Users\/[^/]+\//.test(popupJs));

check("robots googlebot group applies", fns.robotsDisallowsPath("User-agent: googlebot\nDisallow: /blocked", "/blocked/page"));
check("robots googlebot group overrides wildcard", !fns.robotsDisallowsPath("User-agent: *\nDisallow: /private/\n\nUser-agent: Googlebot\nAllow: /", "/private/page"));
check("robots query rule does not block clean URL", !fns.robotsDisallowsPath("User-agent: *\nAllow: /\nDisallow: /*?*page=", "/blog/best-ai-pr-tools"));
check("robots query rule blocks matching query URL", fns.robotsDisallowsPath("User-agent: *\nAllow: /\nDisallow: /*?*page=", "/skills?page=2"));
check("robots verdict exposes blocking rule", fns.robotsAccessVerdict("User-agent: *\nAllow: /\nDisallow: /*?*page=", "/skills?page=2").rule === "disallow: /*?*page=");
check("robots verdict exposes no block for clean URL", !fns.robotsAccessVerdict("User-agent: *\nAllow: /\nDisallow: /*?*page=", "/blog/best-ai-pr-tools").blocked);
check("blank GSC clicks stay blank", fns.numericCellOrBlank("") === "");
check("blank GSC impressions stay blank", fns.numericCellOrBlank(null) === "");
check("real zero remains zero", fns.numericCellOrBlank("0") === 0);
check("percent cell parses", fns.numericCellOrBlank("1.5%") === 0.015);
check("blank number displays unknown dash", fns.formatNumber("") === "—");
check("real zero still displays zero", fns.formatNumber(0) === "0");
check("blank pct displays unknown dash", fns.formatPct("") === "—");
check("blank decimal displays unknown dash", fns.formatDecimal("") === "—");
const unknownConversionHtml = fns.renderConversionPanel({ snapshots: [{ id: "conversion_unknown", sourceLabel: "GA4 CSV", rowCount: 1, taskCount: 0, summary: { sessions: 100, conversions: "", conversionRate: "", knownConversions: 0, unknownConversions: 1, highTrafficNoConversion: 0, lowEngagement: 0, tasks: 0 }, rows: [{ landingPage: "https://example.com/unknown", sessions: 100, conversions: "", conversionRate: "", opportunityType: "monitor" }] }] });
check("conversion UI speaks unknown instead of zero", unknownConversionHtml.includes("转化值已知 0 / 未知 1") && unknownConversionHtml.includes("高流量真实零转化 0") && unknownConversionHtml.includes("<td>—</td>") && !unknownConversionHtml.includes("高流量无转化"));
const clientTraffic = fns.normalizeClientTraffic({
  status: "available",
  source: "gsc_csv",
  totals: { clicks: "", impressions: "" },
  topQueries: [{ query: "blank", clicks: "", impressions: "", ctr: "", position: "" }],
  scope: {
    page: {
      available: true,
      totals: { clicks: "", impressions: "" },
      topQueries: [{ query: "blank-page", clicks: "", impressions: "", ctr: "", position: "" }]
    }
  }
});
check("client top query blank clicks stays blank", clientTraffic.topQueries[0].clicks === "");
check("client page top query blank clicks stays blank", clientTraffic.scope.page.topQueries[0].clicks === "");
check("client totals are numeric aggregate defaults", clientTraffic.totals.clicks === 0 && clientTraffic.totals.impressions === 0);
check("client GSC source name does not imply verified", clientTraffic.verified === false);
check("client preserves explicit GSC verification", fns.normalizeClientTraffic({
  status: "available",
  source: "gsc_csv",
  verified: true,
  totals: { clicks: 0, impressions: 0 }
}).verified === true);
check("semrush import renderer shows import", fns.renderSemrushImportPanel({ imports: [{ kind: "keyword_magic", rowCount: 408, importedAt: "2026-06-17T10:00:00Z" }] }).includes("keyword_magic"));
check("semrush import empty renderer explains upload", fns.renderSemrushImportPanel({ imports: [] }).includes("导入 Semrush CSV"));
const siteAuditHtml = fns.renderSiteAuditPanel({ audits: [{ pageCount: 2, issueCount: 3, taskCount: 2, summary: { priorityCounts: { P0: 1 } }, issues: [{ priority: "P0", category: "snippet", title: "Missing title", url: "https://example.com/no-title" }] }] });
check("site audit renderer shows kpis", siteAuditHtml.includes("Pages") && siteAuditHtml.includes("Issues") && siteAuditHtml.includes("Tasks"));
check("site audit renderer shows issue", siteAuditHtml.includes("Missing title"));
check("site audit renderer has filters", siteAuditHtml.includes("siteAuditPriorityFilter") && siteAuditHtml.includes("siteAuditCategoryFilter"));
check("site audit renderer shows category", siteAuditHtml.includes("标题/描述"));
check("site audit readback failure is not rendered as an empty healthy audit", fns.renderSiteAuditPanel({ ok: false, status: "unavailable", error: "fixture readback failure", audits: [] }).includes("fixture readback failure") && !fns.renderSiteAuditPanel({ ok: false, status: "unavailable", error: "fixture readback failure", audits: [] }).includes("还没有 Site Audit"));
const unknownRenderView = fns.buildSiteAuditUserView({
  pageCount: 2,
  crawlCoverage: { evidenceStatus: "available" },
  summary: {}
}, {});
check("site audit unknown render request stays needs data", unknownRenderView.renderingStatus === "needs_data" && unknownRenderView.renderAttemptedPages === null && unknownRenderView.renderedCapturePages === null);
const unknownRenderHtml = fns.renderSiteAuditUserSummary(unknownRenderView);
check("site audit render unknown is not displayed as zero or healthy", unknownRenderHtml.includes("尝试=未知") && unknownRenderHtml.includes("取得 DOM=未知") && unknownRenderHtml.includes("失败=未知") && unknownRenderHtml.includes("未知或失败不能当作零差异、健康或搜索问题") && !unknownRenderHtml.includes(">基础健康<"));
const partialRenderView = fns.buildSiteAuditUserView({
  pageCount: 5,
  crawlCoverage: { evidenceStatus: "partial" },
  renderingCoverage: { requested: true, evidenceStatus: "partial", attemptedPages: 3, availablePages: 1, partialPages: 1, unavailablePages: 1, notAttemptedPages: 2 },
  renderingEvidenceTruth: {
    requested: true,
    evidenceStatus: "partial",
    candidatePass: false,
    counts: { attemptedPages: 3, availablePages: 1, partialPages: 1, unavailablePages: 1, notAttemptedPages: 2 },
    strongestPermittedConclusion: "Local rendered evidence is partial."
  },
  pages: [{ renderedEvidence: { failureCode: "navigation_timeout", failureReason: "Browser rendering exceeded 20000 ms." } }],
  summary: {}
}, {});
const partialRenderHtml = fns.renderSiteAuditUserSummary(partialRenderView);
check("site audit screen reader leads with real JavaScript coverage and failure", partialRenderHtml.indexOf('class="sr-only"') < partialRenderHtml.indexOf('class="site-audit-verdict"') && partialRenderHtml.includes("JavaScript 渲染请求=是") && partialRenderHtml.includes("尝试=3") && partialRenderHtml.includes("取得 DOM=2") && partialRenderHtml.includes("失败=1") && partialRenderHtml.includes("navigation_timeout") && partialRenderHtml.includes("Browser rendering exceeded 20000 ms."));
const crawlCompletion = fns.summarizeSiteCrawlCompletion({
  renderingCoverage: { requested: true, evidenceStatus: "partial", attemptedPages: 3, availablePages: 1, partialPages: 1, unavailablePages: 1, notAttemptedPages: 2 },
  renderingEvidenceTruth: {
    requested: true,
    evidenceStatus: "partial",
    candidatePass: false,
    counts: { attemptedPages: 3, availablePages: 1, partialPages: 1, unavailablePages: 1, notAttemptedPages: 2 },
    strongestPermittedConclusion: "Local rendered evidence is partial."
  }
});
check("site crawl completion reports persisted rendering coverage", crawlCompletion.tone === "" && crawlCompletion.message.includes("JavaScript 渲染请求=是") && crawlCompletion.message.includes("coverage=partial") && crawlCompletion.message.includes("尝试=3") && crawlCompletion.message.includes("失败=1") && crawlCompletion.message.includes("不证明 Google 的渲染"));
const unknownExternalAudit = {
  url: "https://example.com/page",
  score: 60,
  fixes: [],
  impact: { p0: 0, p1: 0 },
  raw: {
    url: "https://example.com/page",
    title: "Example",
    description: "Example page",
    headings: [],
    topTerms: [],
    canonical: "",
    hasNoindex: false,
    host: "example.com",
    schema: { total: 0, invalid: 0, types: [] },
    links: { external: 0 },
    external: {
      rawHtml: { checked: true, ok: false, xRobotsNoindex: false },
      robots: { checked: true, ok: false, blocksCurrent: false },
      sitemap: { ok: false, containsCurrent: false },
      canonical: { checked: false, ok: false },
      workbench: { ok: false },
      traffic: { available: false, verified: false }
    }
  }
};
const unknownIndexabilityGrid = fns.renderExecutiveGrid(unknownExternalAudit);
check("executive grid keeps unavailable external index evidence unknown", unknownIndexabilityGrid.includes(">Unknown<") && !unknownIndexabilityGrid.includes(">Indexable<"));
const unknownScreenReader = fns.buildScreenReaderSummary(unknownExternalAudit);
check("screen reader does not turn external fetch failure into no blocker", unknownScreenReader.lines.some((line) => line.includes("状态未知")) && !unknownScreenReader.lines.some((line) => line.includes("未发现 P0 抓取/索引阻挡")));
const unknownGeo = fns.buildGeoAudit(unknownExternalAudit.raw);
check("GEO crawl access stays needs_data when robots/header fetch failed", unknownGeo.signals.find((item) => item.id === "crawl_access")?.status === "needs_data");
check("site crawl explicitly requests a bounded JavaScript sample", popupJs.includes("renderJavaScript: true") && popupJs.includes("renderMaxPages: 10") && popupJs.includes("renderTimeoutMs: 20000") && popupJs.includes("renderSettleTimeMs: 3000") && popupJs.includes("}, 240000)"));
check("active-tab heuristics do not create JavaScript remediation tasks", !popupJs.includes('addFix("P1", "让重要导航和内链出现在 HTML 中"') && !popupJs.includes('addFix("P0", "放开渲染资源"') && popupJs.includes("不自动生成 JavaScript 修复任务"));
const siteAuditIssues = [
  { priority: "P0", category: "snippet", title: "Missing title", url: "https://example.com/a" },
  { priority: "P1", category: "sitemap", title: "Missing sitemap", url: "https://example.com/b" },
  { priority: "P2", category: "content", title: "Thin content", url: "https://example.com/c" }
];
check("site audit issue filter priority", fns.filterSiteAuditIssues(siteAuditIssues, { priority: "P1", category: "all" }).length === 1);
check("site audit issue filter category", fns.filterSiteAuditIssues(siteAuditIssues, { priority: "all", category: "content" })[0].title === "Thin content");
check("site audit issue ui summary counts categories", fns.summarizeSiteAuditIssuesForUi(siteAuditIssues).categoryCounts.snippet === 1);
const filteredSiteAuditHtml = fns.renderSiteAuditPanel({ audits: [{ pageCount: 3, issueCount: 3, taskCount: 2, issues: siteAuditIssues }] }, { priority: "P1", category: "sitemap" });
check("site audit renderer applies filter", filteredSiteAuditHtml.includes("Missing sitemap") && !filteredSiteAuditHtml.includes("Missing title"));
check("site audit empty renderer explains upload", fns.renderSiteAuditPanel({ audits: [] }).includes("导入 Site Audit CSV"));
const siteAuditRow = fns.normalizeSiteAuditCsvRow({ URL: "https://example.com/no-title", "Status Code": "200", Title: "", "Word Count": "120", "In Sitemap": "false" });
check("site audit csv row normalizes url", siteAuditRow.url === "https://example.com/no-title");
check("site audit csv row parses numbers", siteAuditRow.statusCode === 200 && siteAuditRow.wordCount === 120);
const richSiteAuditRow = fns.normalizeSiteAuditCsvRow({ URL: "https://example.com/rich", "H1 Count": "2", Images: "5", "Images Missing Alt": "3", "Structured Data Errors": "1", "Mixed Content Count": "2" });
check("site audit csv row parses rich audit fields", richSiteAuditRow.h1Count === 2 && richSiteAuditRow.imageCount === 5 && richSiteAuditRow.missingAlt === 3 && richSiteAuditRow.invalidSchemaCount === 1 && richSiteAuditRow.mixedContentCount === 2);
const matrixHtml = fns.renderMatrixPanel({
  matrix: {
    rowCount: 1,
    taskCount: 1,
    briefCount: 1,
    summary: { rows: 1, tasks: 1, briefs: 1, totalVolume: 1900 },
    matrix: [{ keyword: "slow burn ai roleplay", action: "page_ownership_review", volume: 1900, currentRank: "", competitorRank: 7 }]
  }
});
check("matrix renderer shows keyword", matrixHtml.includes("slow burn ai roleplay") && matrixHtml.includes("page_ownership_review"));
check("matrix renderer has filters", matrixHtml.includes("matrixActionFilter") && matrixHtml.includes("matrixIntentFilter") && matrixHtml.includes("matrixMinVolumeFilter") && matrixHtml.includes("matrixMaxKdFilter") && matrixHtml.includes("matrixIncludeFilter") && matrixHtml.includes("matrixExcludeFilter"));
const matrixRowsForFilter = [
  { keyword: "slow burn ai roleplay", action: "page_ownership_review", intent: "informational", volume: 1900, kd: 41, modifiers: ["slow", "burn"], group: "trope" },
  { keyword: "ai roleplay chat", action: "review_existing_page", intent: "commercial", volume: 36520, kd: 57, modifiers: ["chat"], group: "ai roleplay" },
  { keyword: "free ai chat", action: "keep", intent: "informational", volume: 600, kd: 70, modifiers: ["free"], group: "chat" }
];
check("matrix filter action", fns.filterKeywordMatrixRows(matrixRowsForFilter, { action: "page_ownership_review" }).length === 1);
check("matrix filter intent", fns.filterKeywordMatrixRows(matrixRowsForFilter, { intent: "commercial" })[0].keyword === "ai roleplay chat");
check("matrix filter volume and kd", fns.filterKeywordMatrixRows(matrixRowsForFilter, { minVolume: "1000", maxKd: "50" })[0].keyword === "slow burn ai roleplay");
check("matrix filter include exclude", fns.filterKeywordMatrixRows(matrixRowsForFilter, { include: "ai", exclude: "free" }).length === 2);
check("matrix summary filtered volume", fns.summarizeKeywordMatrixRows(matrixRowsForFilter).totalVolume === 39020);
const filteredMatrixHtml = fns.renderMatrixPanel({ matrix: { rowCount: 3, taskCount: 1, briefCount: 1, summary: { rows: 3, tasks: 1, briefs: 1, totalVolume: 39020 }, matrix: matrixRowsForFilter } }, { action: "page_ownership_review" });
check("matrix renderer applies filter", filteredMatrixHtml.includes("slow burn ai roleplay") && !filteredMatrixHtml.includes("free ai chat"));
check("matrix empty renderer explains import", fns.renderMatrixPanel({ status: "empty" }).includes("先导入 Semrush"));
check("brief renderer shows title", fns.renderBriefPanel({ briefs: [{ keyword: "slow burn ai roleplay", title: "Slow Burn AI Roleplay", targetUrl: "/en/slow-burn-ai-roleplay", pageType: "landing", schema: ["WebPage"] }] }).includes("Slow Burn AI Roleplay"));
const taskHtml = fns.renderTaskPanel({ tasks: [{ id: "task_1", priority: "P1", status: "todo", title: "Create landing page", keyword: "slow burn ai roleplay", owner: "Omar", dueDate: "2026-06-30", proof: { required: true, status: "missing" } }] });
check("task renderer shows task", taskHtml.includes("Create landing page"));
check("task renderer has status buttons", taskHtml.includes('data-task-status="doing"') && taskHtml.includes('data-task-status="verified"'));
check("task renderer explains missing proof", taskHtml.includes("Proof：missing") && taskHtml.includes("未提供"));
check("task renderer shows owner due date", taskHtml.includes("Owner：Omar") && taskHtml.includes("Due：2026-06-30"));
check("task renderer has assign button", taskHtml.includes('data-task-assign="true"') && taskHtml.includes("Assign"));
check("task renderer has filters", taskHtml.includes("taskStatusFilter") && taskHtml.includes("taskPriorityFilter") && taskHtml.includes("taskSourceFilter") && taskHtml.includes("taskProofFilter"));
check("task renderer shows proof summary", taskHtml.includes("Missing Proof"));
const taskRows = [
  { id: "a", source: "site_audit", priority: "P0", status: "todo", proof: { required: true, status: "missing" } },
  { id: "b", source: "keyword_matrix", priority: "P1", status: "verified", proof: { required: true, status: "provided", note: "audit ev" } },
  { id: "c", source: "ai_visibility", priority: "P2", status: "blocked", proof: { required: true, status: "missing" } }
];
check("task filter open excludes verified", fns.filterWorkbenchTasks(taskRows, { status: "open", priority: "all", source: "all", proof: "all" }).length === 2);
check("task filter priority works", fns.filterWorkbenchTasks(taskRows, { status: "all", priority: "P0", source: "all", proof: "all" })[0].id === "a");
check("task filter source works", fns.filterWorkbenchTasks(taskRows, { status: "all", priority: "all", source: "ai_visibility", proof: "all" })[0].id === "c");
check("task filter proof works", fns.filterWorkbenchTasks(taskRows, { status: "all", priority: "all", source: "all", proof: "provided" })[0].id === "b");
check("task summary counts missing proof", fns.summarizeWorkbenchTasksForUi(taskRows).proofCounts.missing === 2);
const filteredTaskHtml = fns.renderTaskPanel({ tasks: taskRows }, { status: "all", priority: "P0", source: "all", proof: "all" });
check("task renderer applies filter", filteredTaskHtml.includes('data-task-id="a"') && !filteredTaskHtml.includes('data-task-id="b"'));

const readinessOffline = fns.buildDataReadiness({
  raw: {
    url: "https://example.com",
    host: "example.com",
    external: {
      workbench: { ok: false },
      traffic: fns.emptyTrafficState(),
      dataSource: fns.emptyDataSourceState({ host: "example.com" }),
      aiVisibility: fns.emptyAiVisibilityState()
    }
  }
});
check("data readiness offline blocks workbench inputs", readinessOffline.items.every((item) => item.status === "blocked" || item.key === "ai-visibility"));
check("data readiness does not mark missing GSC ready", readinessOffline.items.find((item) => item.key === "gsc").status === "blocked");
const readinessConfiguredNoTraffic = fns.buildDataReadiness({
  raw: {
    url: "https://example.com",
    host: "example.com",
    external: {
      workbench: { ok: true },
      traffic: { ...fns.emptyTrafficState(), available: false, verified: false },
      dataSource: { ...fns.emptyDataSourceState({ host: "example.com" }), active: true, rows: 42 },
      aiVisibility: fns.emptyAiVisibilityState()
    }
  }
});
check("data readiness does not mark configured GSC source as clicks ready", readinessConfiguredNoTraffic.items.find((item) => item.key === "gsc").status === "needs-data");
const readinessReady = fns.buildDataReadiness({
  raw: {
    url: "https://example.com",
    host: "example.com",
    external: {
      workbench: { ok: true },
      traffic: { ...fns.emptyTrafficState(), available: true, verified: true, totals: { clicks: 12, impressions: 800, ctr: 0.015, avgPosition: 8.4 } },
      dataSource: { ...fns.emptyDataSourceState({ host: "example.com" }), active: true, rows: 42 },
      aiVisibility: { ...fns.emptyAiVisibilityState(), observations: [{ prompt: "best ai roleplay" }] }
    }
  }
});
check("data readiness marks verified GSC ready", readinessReady.items.find((item) => item.key === "gsc").status === "ready");
check("data readiness marks AI observations ready", readinessReady.items.find((item) => item.key === "ai-visibility").status === "ready");
check("data readiness keeps Semrush needs data", readinessReady.items.find((item) => item.key === "semrush").status === "needs-data");
const readinessHtml = fns.renderDataReadinessPanel(readinessReady);
check("data readiness renderer shows sources", readinessHtml.includes("真实数据就绪度") && readinessHtml.includes("GSC Search Analytics") && readinessHtml.includes("Semrush / Ahrefs CSV"));
check("data readiness renderer has focus buttons", readinessHtml.includes('data-focus-target="connectGscBtn"') || readinessHtml.includes('data-focus-target="refreshTrafficBtn"'));

let focusedTarget = "";
let scrolledTarget = "";
let switchedTab = "";
let announcedText = "";
function fakeControl({ id, text, ariaLabel = "", tagName = "BUTTON", disabled = false, options = [] }) {
  return {
    id,
    textContent: text,
    tagName,
    disabled,
    options,
    getAttribute(name) {
      if (name === "aria-label") return ariaLabel;
      return "";
    },
    focus() {
      focusedTarget = id;
    },
    scrollIntoView() {
      scrolledTarget = id;
    },
    closest(selector) {
      if (selector !== ".panel") return null;
      return this.panelId ? { id: this.panelId } : null;
    }
  };
}
function fakeGroup({ title, hint, controls }) {
  return {
    querySelector(selector) {
      if (selector === "h3") return { textContent: title };
      if (selector === "p") return { textContent: hint };
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "button[id], select[id]") return controls;
      return [];
    }
  };
}
function fakeResultsContainer() {
  return {
    innerHTML: "",
    querySelector(selector) {
      if (selector !== "[data-command-target]") return null;
      const match = this.innerHTML.match(/data-command-target="([^"]+)"/);
      return match ? { dataset: { commandTarget: match[1] } } : null;
    }
  };
}
const commandControls = [
  fakeControl({ id: "connectGscBtn", text: "连接本机 GSC" }),
  fakeControl({ id: "importTrafficBtn", text: "导入 GSC CSV" }),
  fakeControl({ id: "importSemrushBtn", text: "导入 Semrush CSV" }),
  fakeControl({ id: "refreshTasksBtn", text: "刷新任务" }),
  fakeControl({ id: "copyWorkbenchReportBtn", text: "复制工作台报告" }),
  fakeControl({ id: "semrushKindSelect", text: "", ariaLabel: "选择 Semrush CSV 类型", tagName: "SELECT", options: [{ textContent: "Keyword Magic" }, { textContent: "Position Tracking" }] })
];
commandControls[0].panelId = "traffic";
commandControls[1].panelId = "traffic";
commandControls.slice(2).forEach((control) => { control.panelId = "workbench"; });
globalThis.document = {
  querySelectorAll(selector) {
    if (selector === ".workbench-control-group") {
      return [
        fakeGroup({ title: "导入真实数据", hint: "先预检 CSV 字段，再确认入库。", controls: [commandControls[2], commandControls[5]] }),
        fakeGroup({ title: "任务、验证与影响评估", hint: "生成任务、补 proof。", controls: [commandControls[3]] }),
        fakeGroup({ title: "报告、历史与备份", hint: "导出前会提示敏感数据。", controls: [commandControls[4]] })
      ];
    }
    return [];
  },
  getElementById(id) {
    const found = commandControls.find((control) => control.id === id);
    if (found) return found;
    if (id === "traffic") {
      return {
        id: "traffic",
        querySelectorAll(selector) {
          if (selector === ".toolbar button[id], .toolbar select[id]") return [commandControls[0], commandControls[1]];
          return [];
        }
      };
    }
    if (id === "issues") {
      return {
        id: "issues",
        querySelectorAll() {
          return [];
        }
      };
    }
    return null;
  }
};
globalThis.switchTab = (tab) => {
  switchedTab = tab;
};
globalThis.setScreenReaderAnnouncement = (message) => {
  announcedText = message;
};
const commandIndex = fns.buildWorkbenchCommandIndex();
check("command finder indexes existing controls", commandIndex.length === 7 && commandIndex.some((item) => item.id === "importSemrushBtn") && commandIndex.some((item) => item.id === "importDiagnosticPanel"));
const semrushResults = fakeResultsContainer();
fns.renderWorkbenchCommandResults("Semrush", commandIndex, semrushResults);
check("command finder searches Semrush actions", semrushResults.innerHTML.includes("importSemrushBtn") && semrushResults.innerHTML.includes("导入 Semrush CSV"));
const diagnosticResults = fakeResultsContainer();
fns.renderWorkbenchCommandResults("诊断", commandIndex, diagnosticResults);
check("command finder searches import diagnostics", diagnosticResults.innerHTML.includes("importDiagnosticPanel") && diagnosticResults.innerHTML.includes("最近导入诊断"));
const taskResults = fakeResultsContainer();
fns.renderWorkbenchCommandResults("任务", commandIndex, taskResults);
check("command finder searches Chinese task actions", taskResults.innerHTML.includes("refreshTasksBtn") && taskResults.innerHTML.includes("刷新任务"));
const gscResults = fakeResultsContainer();
fns.renderWorkbenchCommandResults("GSC", commandIndex, gscResults);
check("command finder searches cross-tab GSC actions", gscResults.innerHTML.includes("connectGscBtn") && gscResults.innerHTML.includes("连接本机 GSC"));
const manyCommandResults = fakeResultsContainer();
const manyCommands = Array.from({ length: 10 }, (_, index) => ({
  id: `cmd${index + 1}`,
  label: `GSC 操作 ${index + 1}`,
  group: "Traffic / GSC",
  hint: "真实 GSC 点击、Search Analytics、估算流量和 Traffic 任务。",
  tab: "traffic",
  disabled: false,
  searchText: "gsc traffic search analytics"
}));
fns.renderWorkbenchCommandResults("GSC", manyCommands, manyCommandResults);
check("command finder pagination shows first page count", manyCommandResults.innerHTML.includes("找到 10 个匹配操作") && manyCommandResults.innerHTML.includes("当前第 1/2 页") && manyCommandResults.innerHTML.includes("cmd8") && !manyCommandResults.innerHTML.includes("cmd9"));
globalThis.__setWorkbenchCommandPage(2);
fns.renderWorkbenchCommandResults("GSC", manyCommands, manyCommandResults);
check("command finder pagination exposes hidden tail", manyCommandResults.innerHTML.includes("当前第 2/2 页") && manyCommandResults.innerHTML.includes("cmd9") && manyCommandResults.innerHTML.includes("cmd10") && manyCommandResults.innerHTML.includes("页面内可用分页读完全部操作搜索结果"));
fns.focusWorkbenchCommandTarget("importSemrushBtn");
check("command finder focuses target without click", focusedTarget === "importSemrushBtn" && scrolledTarget === "importSemrushBtn" && switchedTab === "workbench" && announcedText.includes("导入 Semrush CSV"));
fns.focusWorkbenchCommandTarget("connectGscBtn");
check("command finder focuses cross-tab traffic action", focusedTarget === "connectGscBtn" && scrolledTarget === "connectGscBtn" && switchedTab === "traffic" && announcedText.includes("连接本机 GSC"));
check("command finder normalizes bilingual tokens", fns.normalizeSearchText("  Semrush / 任务!  ") === "semrush 任务");
const manyDiagnostic = {
  kind: "GSC Search Analytics CSV",
  capturedAt: "2026-06-18T00:00:00.000Z",
  totalRows: 30,
  acceptedRows: 0,
  placeholderRows: Array.from({ length: 30 }, (_, index) => `第 ${index + 2} 行 search query/example.com 模板`),
  missingColumns: ["Clicks"],
  sampleIssues: Array.from({ length: 30 }, (_, index) => `第 ${index + 2} 行缺少真实 clicks private key id=sample-${index}`),
  nextSteps: ["导出真实 Search Analytics"],
  lines: ["GSC Search Analytics CSV 导入诊断：没有可入库的真实数据行。"]
};
globalThis.__setImportDiagnosticFilter({ placeholderPage: 1, placeholderPageSize: 12, issuePage: 1, issuePageSize: 12 });
const diagnosticPage1 = fns.renderImportDiagnosticPanel(manyDiagnostic);
check("import diagnostic first page hides tail", diagnosticPage1.includes("importDiagnosticPlaceholderPageSize") && diagnosticPage1.includes("data-import-diagnostic-placeholder-page-next") && diagnosticPage1.includes("第 2 行 search query/example.com 模板") && !diagnosticPage1.includes("第 14 行 search query/example.com 模板"));
globalThis.__setImportDiagnosticFilter({ placeholderPage: 2, issuePage: 2 });
const diagnosticPage2 = fns.renderImportDiagnosticPanel(manyDiagnostic);
check("import diagnostic second page exposes tail", diagnosticPage2.includes("第 14 行 search query/example.com 模板") && diagnosticPage2.includes("第 14 行缺少真实 clicks private key id=sample-12") && !diagnosticPage2.includes("第 2 行 search query/example.com 模板"));
const sanitizedDiagnostic = fns.sanitizeImportDiagnosticForStorage(manyDiagnostic);
check("import diagnostic storage keeps full safe summaries", sanitizedDiagnostic.placeholderRows.length === 30 && sanitizedDiagnostic.sampleIssues.length === 30 && sanitizedDiagnostic.sampleIssues.every((item) => !item.includes("sample-") && item.includes("private key id=[redacted]")));
const diagnosticText = fns.formatImportDiagnosticText(sanitizedDiagnostic);
check("import diagnostic copy includes full details", diagnosticText.includes("## 模板/占位行明细") && diagnosticText.includes("第 31 行 search query/example.com 模板") && diagnosticText.includes("## 错误 / 警告明细") && diagnosticText.includes("private key id=[redacted]") && !diagnosticText.includes("sample-"));
const dimensionsFor = (...scores) => fns.summarizeAssessmentDimensions(scores.map(score=>({dimensions:[{id:"snippet", score}]})))[0];
check("partial dimensions remain unknown", dimensionsFor(90,null).score === null);
check("observed zero is meaningful", dimensionsFor(0,60).score === 30);
const blankTrafficRow = apiFns.normalizeTrafficRow({ query: "x", page: "https://example.com", clicks: "", impressions: "", position: "" });
check("workbench blank row clicks stay blank", blankTrafficRow.clicks === "");
check("workbench blank row impressions stay blank", blankTrafficRow.impressions === "");
check("workbench blank row position stays blank", blankTrafficRow.position === "");
check("workbench real zero row clicks stay zero", apiFns.normalizeTrafficRow({ query: "x", clicks: "0" }).clicks === 0);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

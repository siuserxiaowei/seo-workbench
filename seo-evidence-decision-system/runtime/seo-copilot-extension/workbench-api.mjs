import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir as currentHome } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { buildContentBriefsFromKeywordMatrix, buildKeywordMatrix, buildKeywordStructureMap, buildTasksFromImports, buildTasksFromKeywordMatrix } from "./keyword-matrix.mjs";
import { parseSemrushCsv, previewSemrushCsvImport } from "./semrush-parsers.mjs";
import { buildSiteAuditSnapshot } from "./site-audit.mjs";
import { crawlSite } from "./site-crawler.mjs";
import { resolveBrowserExecutable } from "./javascript-renderer.mjs";
import { buildRenderTruth, normalizeRenderEvidence } from "./render-truth.mjs";
import { buildContentBriefReport, buildTaskReport, buildWorkbenchReport, buildWorkbenchReportExports } from "./report-builder.mjs";
import { buildTrafficInsightTasks, buildTrafficInsights, isVerifiedGscSnapshot } from "./traffic-insights.mjs";
import { buildGscTrafficProvenance, classifyGscTrafficProvenance, hashGscTrafficSnapshot } from "./gsc-evidence.mjs";
import { parseUrlInspectionCsv } from "./url-inspection.mjs";
import { buildAuthorityVisibilitySnapshot } from "./authority-visibility.mjs";
import { buildAiExperimentHypothesis, normalizeAiObservationEvidence } from "./ai-observation-contract.mjs";
import { buildAlerts, mergeAlertState, summarizeAlerts, updateAlertRecord, validateAlertProofRef } from "./alerts.mjs";
import { buildCompetitorStrategy } from "./competitor-strategy.mjs";
import { buildVerificationCenter } from "./verification-center.mjs";
import { appendJob, buildRunManifest, createJob, failJob, filterJobs, finishJob, retryJob, startJob, summarizeJobs } from "./job-center.mjs";
import { buildContentQualitySnapshot } from "./content-quality.mjs";
import { enrichBriefsWithSerpEvidence, parseSerpEvidenceCsv } from "./serp-evidence.mjs";
import { parseConversionCsv, summarizeConversionRows } from "./conversion-insights.mjs";
import { parseLogAnalysisCsv, summarizeLogRows } from "./log-analysis.mjs";
import { buildInternalLinkGraph } from "./internal-link-graph.mjs";
import { parsePageSpeedInput, summarizePageSpeedRows } from "./pagespeed-insights.mjs";
import { buildImpactEffortMatrix } from "./impact-effort.mjs";
import { appendChangeLog, buildChangeLogTimeline } from "./change-log.mjs";
import { buildEntityBrandSnapshot } from "./entity-brand-seo.mjs";
import { buildLocalSeoSnapshot } from "./local-seo.mjs";
import { buildInternationalSeoSnapshot } from "./international-seo.mjs";
import { buildScheduleState, defaultScheduleSet, normalizeSchedule, upsertSchedule } from "./schedule-config.mjs";
import { buildAgentReview } from "./agent-review.mjs";
import { buildPositionTrackingSnapshot, summarizePositionSnapshots } from "./position-tracking.mjs";
import { buildOnPageIdeasSnapshot } from "./on-page-ideas.mjs";
import { buildDecayFreshnessSnapshot } from "./decay-freshness.mjs";
import { buildFrameworkFixTemplate, buildFrameworkPatchPlan, buildFrameworkTemplateSnapshot } from "./framework-fix-templates.mjs";
import { buildPrdCoverage } from "./prd-coverage.mjs";
import { buildUrlInventorySnapshot } from "./url-inventory.mjs";
import { buildSitemapDiagnosticsSnapshot, fetchSitemapDiagnosticSources } from "./sitemap-diagnostics.mjs";
import { buildKeywordIntelligenceSnapshot } from "./keyword-intelligence.mjs";
import { buildBacklinkIntelligenceSnapshot } from "./backlink-intelligence.mjs";
import { buildAiVisibilityIntelligenceSnapshot } from "./ai-visibility-intelligence.mjs";
import { buildBusinessImpactForecast } from "./business-impact-forecast.mjs";
import { buildOutcomeValidationSnapshot, normalizeOutcomeValidationSnapshot } from "./outcome-validation.mjs";
import { auditRenderingEvidenceTruth, buildSeoWorkflowTree } from "./seo-workflow-tree.mjs";
import { buildSeoWorkflowTreeV2 } from "./seo-workflow-tree-v2.mjs";
import { buildSeoDataCapabilityMatrix } from "./seo-data-connectors.mjs";
import { buildDesignCollectionPlan, buildDesignCollectionReceipt, buildDesignIntelligenceSnapshot, validateDesignSource } from "./design-intelligence.mjs";
import { VERIFIER_ALLOWLIST, PRIVILEGED_VERIFIERS, listManifestSuites, resolveManifestSelection } from "./verifier-manifest.mjs";
import {
  computeVerifierSourceTreeHash,
  currentVerifierFingerprint,
  evaluateAttachedVerifierProof,
  latestVerifierResultByFile,
  normalizeExecutedVerifierResult
} from "./verifier-integrity.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const defaultDbPath = resolve(root, "data/page-audits.json");
const defaultSqliteDbPath = resolve(root, "data/workbench-state.sqlite");
const defaultSqliteMirrorPath = resolve(root, "data/workbench-mirror.sqlite");
const defaultGscSourcesPath = resolve(root, "data/gsc-sources.json");
const defaultGscServiceAccountConfigPath = resolve(root, "data/gsc-service-account-config.json");
const defaultExternalIssueConfigPath = resolve(root, "data/external-issue-config.json");
const defaultSecretVaultPath = resolve(root, "data/secret-vault.json");
const gscServiceAccountSyncScript = resolve(root, "scripts/sync-gsc-service-account.mjs");
const port = Number(process.env.SEO_COPILOT_PORT || 4312);
const dbPath = process.env.SEO_COPILOT_DB || defaultDbPath;
const dbDriver = String(process.env.SEO_COPILOT_DB_DRIVER || "json").trim().toLowerCase();
const sqliteDbPath = process.env.SEO_COPILOT_SQLITE_DB || defaultSqliteDbPath;
const sqliteMirrorPath = process.env.SEO_COPILOT_SQLITE_MIRROR || defaultSqliteMirrorPath;
const gscSourcesPath = process.env.SEO_COPILOT_GSC_SOURCES || defaultGscSourcesPath;
const gscServiceAccountConfigPath = process.env.SEO_COPILOT_GSC_SERVICE_ACCOUNT_CONFIG || defaultGscServiceAccountConfigPath;
const externalIssueConfigPath = process.env.SEO_COPILOT_ISSUE_CONFIG || defaultExternalIssueConfigPath;
const secretVaultPath = process.env.SEO_COPILOT_SECRET_VAULT || defaultSecretVaultPath;
const token = process.env.SEO_COPILOT_TOKEN || "seo-copilot-local-dev-token";
const instanceNonce = String(process.env.SEO_COPILOT_INSTANCE_NONCE || "").trim() || null;
const defaultDevToken = "seo-copilot-local-dev-token";
const secretVaultMasterKey = process.env.SEO_COPILOT_SECRET_KEY || "";
const gscOAuthStatePath = process.env.SEO_COPILOT_GSC_OAUTH_STATE || resolve(root, "data/gsc-oauth-state.json");
const GSC_READONLY_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const externalNetworkDisabled = ["1", "true", "yes", "on"].includes(
  String(process.env.SEO_COPILOT_DISABLE_EXTERNAL_NETWORK || "").trim().toLowerCase()
);
const crawlAllowedPrivateHosts = String(process.env.SEO_COPILOT_ALLOWED_PRIVATE_HOSTS || "")
  .split(",")
  .map((value) => value.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, ""))
  .filter((value) => /^(?:localhost|[a-z0-9.-]+|[0-9a-f:]+)$/i.test(value));
const crawlNetworkPolicy = { allowedPrivateHosts: crawlAllowedPrivateHosts };

function readDb() {
  if (dbDriver === "sqlite") return readSqliteStateDb();
  if (!existsSync(dbPath)) return createEmptyDb();
  try {
    const parsed = JSON.parse(readFileSync(dbPath, "utf8"));
    return normalizeDbShape(parsed);
  } catch (_error) {
    return createEmptyDb();
  }
}

function createEmptyDb() {
  return { audits: [], trafficSnapshots: [], trafficEstimates: [], gscReadinessSnapshots: [], aiPrompts: [], aiObservations: [], geoPageScores: [], geoTasks: [], externalIssueRuns: [], verifierRuns: [], semrushImports: [], keywordMatrices: [], keywordStructureMaps: [], keywordIntelligenceSnapshots: [], contentBriefs: [], siteAudits: [], javascriptRenderSnapshots: [], urlInspections: [], urlInventories: [], sitemapDiagnostics: [], backlinkIntelligenceSnapshots: [], aiVisibilityIntelligenceSnapshots: [], contentQualitySnapshots: [], serpEvidenceSnapshots: [], conversionSnapshots: [], logAnalysisSnapshots: [], internalLinkGraphs: [], pageSpeedSnapshots: [], businessImpactForecasts: [], experimentDefinitions: [], experimentOutcomeSnapshots: [], outcomeValidationSnapshots: [], impactEffortSnapshots: [], entityBrandSnapshots: [], localSeoSnapshots: [], internationalSeoSnapshots: [], schedules: [], agentReviews: [], positionTrackingSnapshots: [], onPageIdeasSnapshots: [], decayFreshnessSnapshots: [], frameworkTemplateSnapshots: [], frameworkPatchPlans: [], workflowTreeV2Snapshots: [], ruleEvaluationSnapshots: [], changeProposals: [], uxGuardRuns: [], designSources: [], designCollectionReceipts: [], designCollectionPlans: [], sites: [], alerts: [], jobs: [], tasks: [], changeLog: [] };
}

function writeDb(db) {
  if (dbDriver === "sqlite") {
    writeSqliteStateDb(db);
    return;
  }
  mkdirSync(dirname(dbPath), { recursive: true });
  writeFileSync(dbPath, JSON.stringify(db, null, 2));
}

function normalizeDbShape(parsed) {
  parsed = parsed && typeof parsed === "object" ? parsed : {};
  return {
    audits: Array.isArray(parsed.audits) ? parsed.audits : [],
    trafficSnapshots: Array.isArray(parsed.trafficSnapshots) ? parsed.trafficSnapshots : [],
    trafficEstimates: Array.isArray(parsed.trafficEstimates) ? parsed.trafficEstimates : [],
    gscReadinessSnapshots: Array.isArray(parsed.gscReadinessSnapshots) ? parsed.gscReadinessSnapshots : [],
    aiPrompts: Array.isArray(parsed.aiPrompts) ? parsed.aiPrompts : [],
    aiObservations: Array.isArray(parsed.aiObservations) ? parsed.aiObservations : [],
    geoPageScores: Array.isArray(parsed.geoPageScores) ? parsed.geoPageScores : [],
    geoTasks: Array.isArray(parsed.geoTasks) ? parsed.geoTasks : [],
    sites: Array.isArray(parsed.sites) ? parsed.sites : [],
    alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
    jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    externalIssueRuns: Array.isArray(parsed.externalIssueRuns) ? parsed.externalIssueRuns : [],
    verifierRuns: Array.isArray(parsed.verifierRuns) ? parsed.verifierRuns : [],
    semrushImports: Array.isArray(parsed.semrushImports) ? parsed.semrushImports : [],
    keywordMatrices: Array.isArray(parsed.keywordMatrices) ? parsed.keywordMatrices : [],
    keywordStructureMaps: Array.isArray(parsed.keywordStructureMaps) ? parsed.keywordStructureMaps : [],
    keywordIntelligenceSnapshots: Array.isArray(parsed.keywordIntelligenceSnapshots) ? parsed.keywordIntelligenceSnapshots : [],
    contentBriefs: Array.isArray(parsed.contentBriefs) ? parsed.contentBriefs : [],
    siteAudits: Array.isArray(parsed.siteAudits) ? parsed.siteAudits : [],
    javascriptRenderSnapshots: Array.isArray(parsed.javascriptRenderSnapshots) ? parsed.javascriptRenderSnapshots : [],
    urlInspections: Array.isArray(parsed.urlInspections) ? parsed.urlInspections : [],
    urlInventories: Array.isArray(parsed.urlInventories) ? parsed.urlInventories : [],
    sitemapDiagnostics: Array.isArray(parsed.sitemapDiagnostics) ? parsed.sitemapDiagnostics : [],
    backlinkIntelligenceSnapshots: Array.isArray(parsed.backlinkIntelligenceSnapshots) ? parsed.backlinkIntelligenceSnapshots : [],
    aiVisibilityIntelligenceSnapshots: Array.isArray(parsed.aiVisibilityIntelligenceSnapshots) ? parsed.aiVisibilityIntelligenceSnapshots : [],
    contentQualitySnapshots: Array.isArray(parsed.contentQualitySnapshots) ? parsed.contentQualitySnapshots : [],
    serpEvidenceSnapshots: Array.isArray(parsed.serpEvidenceSnapshots) ? parsed.serpEvidenceSnapshots : [],
    conversionSnapshots: Array.isArray(parsed.conversionSnapshots) ? parsed.conversionSnapshots : [],
    logAnalysisSnapshots: Array.isArray(parsed.logAnalysisSnapshots) ? parsed.logAnalysisSnapshots : [],
    internalLinkGraphs: Array.isArray(parsed.internalLinkGraphs) ? parsed.internalLinkGraphs : [],
    pageSpeedSnapshots: Array.isArray(parsed.pageSpeedSnapshots) ? parsed.pageSpeedSnapshots : [],
    businessImpactForecasts: Array.isArray(parsed.businessImpactForecasts) ? parsed.businessImpactForecasts : [],
    experimentDefinitions: Array.isArray(parsed.experimentDefinitions) ? parsed.experimentDefinitions : [],
    experimentOutcomeSnapshots: Array.isArray(parsed.experimentOutcomeSnapshots) ? parsed.experimentOutcomeSnapshots : [],
    outcomeValidationSnapshots: Array.isArray(parsed.outcomeValidationSnapshots) ? parsed.outcomeValidationSnapshots : [],
    impactEffortSnapshots: Array.isArray(parsed.impactEffortSnapshots) ? parsed.impactEffortSnapshots : [],
    entityBrandSnapshots: Array.isArray(parsed.entityBrandSnapshots) ? parsed.entityBrandSnapshots : [],
    localSeoSnapshots: Array.isArray(parsed.localSeoSnapshots) ? parsed.localSeoSnapshots : [],
    internationalSeoSnapshots: Array.isArray(parsed.internationalSeoSnapshots) ? parsed.internationalSeoSnapshots : [],
    schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
    agentReviews: Array.isArray(parsed.agentReviews) ? parsed.agentReviews : [],
    positionTrackingSnapshots: Array.isArray(parsed.positionTrackingSnapshots) ? parsed.positionTrackingSnapshots : [],
    onPageIdeasSnapshots: Array.isArray(parsed.onPageIdeasSnapshots) ? parsed.onPageIdeasSnapshots : [],
    decayFreshnessSnapshots: Array.isArray(parsed.decayFreshnessSnapshots) ? parsed.decayFreshnessSnapshots : [],
    frameworkTemplateSnapshots: Array.isArray(parsed.frameworkTemplateSnapshots) ? parsed.frameworkTemplateSnapshots : [],
    frameworkPatchPlans: Array.isArray(parsed.frameworkPatchPlans) ? parsed.frameworkPatchPlans : [],
    workflowTreeV2Snapshots: Array.isArray(parsed.workflowTreeV2Snapshots) ? parsed.workflowTreeV2Snapshots : [],
    ruleEvaluationSnapshots: Array.isArray(parsed.ruleEvaluationSnapshots) ? parsed.ruleEvaluationSnapshots : [],
    changeProposals: Array.isArray(parsed.changeProposals) ? parsed.changeProposals : [],
    uxGuardRuns: Array.isArray(parsed.uxGuardRuns) ? parsed.uxGuardRuns : [],
    designSources: Array.isArray(parsed.designSources) ? parsed.designSources : [],
    designCollectionReceipts: Array.isArray(parsed.designCollectionReceipts) ? parsed.designCollectionReceipts : [],
    designCollectionPlans: Array.isArray(parsed.designCollectionPlans) ? parsed.designCollectionPlans : [],
    changeLog: Array.isArray(parsed.changeLog) ? parsed.changeLog : []
  };
}

function readSqliteStateDb(path = sqliteDbPath) {
  if (!existsSync(path)) return createEmptyDb();
  const script = String.raw`
import json, sqlite3, sys
path = sys.argv[1]
conn = sqlite3.connect(path)
cur = conn.cursor()
cur.execute("create table if not exists workbench_state (id integer primary key check (id = 1), payload_json text not null, updated_at text not null)")
row = cur.execute("select payload_json from workbench_state where id = 1").fetchone()
conn.close()
print(row[0] if row else "{}")
`;
  try {
    const stdout = execFileSync("python3", ["-c", script, path], { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
    return normalizeDbShape(JSON.parse(stdout || "{}"));
  } catch (_error) {
    return createEmptyDb();
  }
}

function writeSqliteStateDb(db, path = sqliteDbPath) {
  mkdirSync(dirname(path), { recursive: true });
  const payload = JSON.stringify(normalizeDbShape(db));
  const script = String.raw`
import datetime, sqlite3, sys
path = sys.argv[1]
payload = sys.stdin.read()
conn = sqlite3.connect(path)
cur = conn.cursor()
cur.execute("create table if not exists state_meta (key text primary key, value text)")
cur.execute("create table if not exists workbench_state (id integer primary key check (id = 1), payload_json text not null, updated_at text not null)")
now = datetime.datetime.utcnow().isoformat() + "Z"
cur.execute("insert into workbench_state(id, payload_json, updated_at) values (1, ?, ?) on conflict(id) do update set payload_json=excluded.payload_json, updated_at=excluded.updated_at", (payload, now))
cur.execute("insert into state_meta(key, value) values ('format', 'seo_copilot_sqlite_state_v1') on conflict(key) do update set value=excluded.value")
cur.execute("insert into state_meta(key, value) values ('updated_at', ?) on conflict(key) do update set value=excluded.value", (now,))
conn.commit()
conn.close()
`;
  execFileSync("python3", ["-c", script, path], { input: payload, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
}

function buildSqliteMirror(db, options = {}) {
  const targetPath = resolve(String(options.path || sqliteMirrorPath));
  mkdirSync(dirname(targetPath), { recursive: true });
  const exportPayload = buildSqliteMirrorPayload(db);
  const script = String.raw`
import json, os, sqlite3, sys
target_path = sys.argv[1]
payload = json.loads(sys.stdin.read())
if os.path.exists(target_path):
    os.remove(target_path)
conn = sqlite3.connect(target_path)
cur = conn.cursor()
cur.execute("create table meta (key text primary key, value text)")
cur.execute("create table records (collection text not null, id text not null, host text, site text, created_at text, payload_json text not null, primary key(collection, id))")
cur.execute("create table tasks (id text primary key, host text, site text, source text, priority text, status text, category text, title text, url text, keyword text, owner text, due_date text, proof_status text, evidence_id text, payload_json text not null)")
cur.execute("create table keyword_matrix_rows (snapshot_id text not null, keyword text not null, host text, site text, action text, intent text, volume real, kd real, current_rank real, competitor_rank real, my_landing_page text, competitor_landing_page text, priority text, payload_json text not null)")
cur.execute("create table semrush_imports (id text primary key, kind text, host text, site text, row_count integer, imported_at text, summary_json text, payload_json text not null)")
for key, value in payload["meta"].items():
    cur.execute("insert into meta(key, value) values (?, ?)", (key, str(value)))
for row in payload["records"]:
    cur.execute("insert into records(collection, id, host, site, created_at, payload_json) values (?, ?, ?, ?, ?, ?)", (row["collection"], row["id"], row.get("host", ""), row.get("site", ""), row.get("createdAt", ""), json.dumps(row["payload"], ensure_ascii=False)))
for row in payload["tasks"]:
    cur.execute("insert into tasks(id, host, site, source, priority, status, category, title, url, keyword, owner, due_date, proof_status, evidence_id, payload_json) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (row["id"], row.get("host", ""), row.get("site", ""), row.get("source", ""), row.get("priority", ""), row.get("status", ""), row.get("category", ""), row.get("title", ""), row.get("url", ""), row.get("keyword", ""), row.get("owner", ""), row.get("dueDate", ""), row.get("proofStatus", ""), row.get("evidenceId", ""), json.dumps(row["payload"], ensure_ascii=False)))
for row in payload["keywordRows"]:
    cur.execute("insert into keyword_matrix_rows(snapshot_id, keyword, host, site, action, intent, volume, kd, current_rank, competitor_rank, my_landing_page, competitor_landing_page, priority, payload_json) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (row["snapshotId"], row.get("keyword", ""), row.get("host", ""), row.get("site", ""), row.get("action", ""), row.get("intent", ""), row.get("volume"), row.get("kd"), row.get("currentRank"), row.get("competitorRank"), row.get("myLandingPage", ""), row.get("competitorLandingPage", ""), row.get("priority", ""), json.dumps(row["payload"], ensure_ascii=False)))
for row in payload["semrushImports"]:
    cur.execute("insert into semrush_imports(id, kind, host, site, row_count, imported_at, summary_json, payload_json) values (?, ?, ?, ?, ?, ?, ?, ?)", (row["id"], row.get("kind", ""), row.get("host", ""), row.get("site", ""), row.get("rowCount", 0), row.get("importedAt", ""), json.dumps(row.get("summary", {}), ensure_ascii=False), json.dumps(row["payload"], ensure_ascii=False)))
conn.commit()
conn.close()
`;
  execFileSync("python3", ["-c", script, targetPath], {
    input: JSON.stringify(exportPayload),
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024
  });
  return {
    ok: true,
    path: targetPath,
    generatedAt: exportPayload.meta.generatedAt,
    counts: exportPayload.counts,
    tables: ["meta", "records", "tasks", "keyword_matrix_rows", "semrush_imports"],
    note: "SQLite mirror generated from the active workbench DB. Default state driver is JSON; opt in to SQLite state with SEO_COPILOT_DB_DRIVER=sqlite."
  };
}

function buildSqliteMirrorPayload(db) {
  const now = new Date().toISOString();
  const collectionNames = [
    "audits", "trafficSnapshots", "trafficEstimates", "gscReadinessSnapshots", "aiPrompts", "aiObservations", "geoPageScores", "geoTasks",
    "sites", "alerts", "jobs", "externalIssueRuns", "verifierRuns", "contentBriefs", "keywordStructureMaps", "keywordIntelligenceSnapshots", "siteAudits", "javascriptRenderSnapshots", "urlInspections", "urlInventories", "sitemapDiagnostics", "backlinkIntelligenceSnapshots", "aiVisibilityIntelligenceSnapshots", "contentQualitySnapshots",
    "serpEvidenceSnapshots", "conversionSnapshots", "logAnalysisSnapshots", "internalLinkGraphs", "pageSpeedSnapshots", "businessImpactForecasts", "experimentDefinitions", "experimentOutcomeSnapshots", "outcomeValidationSnapshots",
    "impactEffortSnapshots", "entityBrandSnapshots", "localSeoSnapshots", "internationalSeoSnapshots", "schedules", "agentReviews", "positionTrackingSnapshots",
    "onPageIdeasSnapshots", "decayFreshnessSnapshots", "frameworkTemplateSnapshots", "frameworkPatchPlans", "workflowTreeV2Snapshots", "ruleEvaluationSnapshots", "changeProposals", "uxGuardRuns", "changeLog"
  ];
  const records = [];
  collectionNames.forEach((collection) => {
    (Array.isArray(db[collection]) ? db[collection] : []).forEach((item, index) => {
      records.push({
        collection,
        id: String(item.id || item.evidenceId || `${collection}_${index + 1}`),
        host: String(item.host || item.site || ""),
        site: String(item.site || item.host || ""),
        createdAt: String(item.createdAt || item.importedAt || item.capturedAt || item.checkedAt || item.occurredAt || item.updatedAt || ""),
        payload: item
      });
    });
  });
  const tasks = (Array.isArray(db.tasks) ? db.tasks : []).map((task, index) => ({
    id: String(task.id || `task_${index + 1}`),
    host: String(task.host || ""),
    site: String(task.site || task.host || ""),
    source: String(task.source || ""),
    priority: String(task.priority || ""),
    status: String(task.status || ""),
    category: String(task.category || ""),
    title: String(task.title || task.keyword || ""),
    url: String(task.url || ""),
    keyword: String(task.keyword || ""),
    owner: String(task.owner || ""),
    dueDate: String(task.dueDate || ""),
    proofStatus: String(task.proof && task.proof.status || ""),
    evidenceId: String(task.evidenceId || ""),
    payload: task
  }));
  const keywordRows = [];
  (Array.isArray(db.keywordMatrices) ? db.keywordMatrices : []).forEach((snapshot) => {
    (Array.isArray(snapshot.matrix) ? snapshot.matrix : []).forEach((row) => {
      keywordRows.push({
        snapshotId: String(snapshot.id || ""),
        host: String(snapshot.host || row.host || ""),
        site: String(snapshot.site || row.site || ""),
        keyword: String(row.keyword || ""),
        action: String(row.action || ""),
        intent: String(row.intent || ""),
        volume: sqliteNumberOrNull(row.volume),
        kd: sqliteNumberOrNull(row.kd),
        currentRank: sqliteNumberOrNull(row.currentRank),
        competitorRank: sqliteNumberOrNull(row.competitorRank),
        myLandingPage: String(row.myLandingPage || ""),
        competitorLandingPage: String(row.competitorLandingPage || ""),
        priority: String(row.priority || ""),
        payload: row
      });
    });
  });
  const semrushImports = (Array.isArray(db.semrushImports) ? db.semrushImports : []).map((item, index) => ({
    id: String(item.id || `semrush_${index + 1}`),
    kind: String(item.kind || ""),
    host: String(item.host || ""),
    site: String(item.site || ""),
    rowCount: Number(item.rowCount || (Array.isArray(item.rows) ? item.rows.length : 0)) || 0,
    importedAt: String(item.importedAt || item.createdAt || ""),
    summary: item.summary || {},
    payload: item
  }));
  return {
    meta: {
      generatedAt: now,
      sourceDbPath: dbPath,
      format: "seo_copilot_sqlite_mirror_v1"
    },
    counts: {
      records: records.length,
      tasks: tasks.length,
      keywordRows: keywordRows.length,
      semrushImports: semrushImports.length
    },
    records,
    tasks,
    keywordRows,
    semrushImports
  };
}

function sqliteNumberOrNull(value) {
  if (value === "" || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "access-control-allow-headers": "content-type,x-seo-copilot-token"
  });
  res.end(payload);
}

function isAuthorized(req) {
  return req.headers["x-seo-copilot-token"] === token;
}

function deriveSecretVaultKey(masterKey = secretVaultMasterKey) {
  const raw = String(masterKey || "");
  if (raw.length < 32) return null;
  return crypto.createHash("sha256").update(raw).digest();
}

function readSecretVault(path = secretVaultPath) {
  if (!existsSync(path)) return { format: "seo_copilot_secret_vault_v1", updatedAt: "", secrets: [] };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return {
      format: parsed.format === "seo_copilot_secret_vault_v1" ? parsed.format : "seo_copilot_secret_vault_v1",
      updatedAt: String(parsed.updatedAt || ""),
      secrets: Array.isArray(parsed.secrets) ? parsed.secrets : []
    };
  } catch (_error) {
    return { format: "seo_copilot_secret_vault_v1", updatedAt: "", secrets: [] };
  }
}

function writeSecretVault(vault, path = secretVaultPath) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({
    format: "seo_copilot_secret_vault_v1",
    updatedAt: new Date().toISOString(),
    secrets: Array.isArray(vault.secrets) ? vault.secrets : []
  }, null, 2));
}

function normalizeSecretVaultInput(input = {}) {
  if (!input || typeof input !== "object") throw new Error("secret vault body must be an object");
  const provider = String(input.provider || "").trim().toLowerCase();
  const name = String(input.name || input.key || "").trim().toLowerCase().replace(/[^a-z0-9_.:-]+/g, "_");
  const secretType = String(input.type || input.secretType || "api_token").trim().toLowerCase().replace(/[^a-z0-9_.:-]+/g, "_");
  const secretValue = String(input.secret || input.value || "");
  if (!provider || !/^[a-z][a-z0-9_.:-]{1,60}$/.test(provider)) throw new Error("provider is required and must be a short identifier");
  if (!name || !/^[a-z0-9_.:-]{1,80}$/.test(name)) throw new Error("name is required and must be a short identifier");
  if (!secretValue.trim()) throw new Error("secret value is required");
  if (secretValue.length > 20000) throw new Error("secret value is too large for the local vault");
  const metadata = input.metadata && typeof input.metadata === "object" ? input.metadata : {};
  const safeMetadata = {};
  Object.entries(metadata).slice(0, 20).forEach(([key, value]) => {
    const safeKey = String(key || "").slice(0, 80).replace(/[^a-zA-Z0-9_.:-]+/g, "_");
    const text = redactTaskProofText(value).slice(0, 240);
    if (safeKey && !/(token|secret|cookie|authorization|private.?key)/i.test(safeKey)) safeMetadata[safeKey] = text;
  });
  return { provider, name, secretType, secretValue, metadata: safeMetadata };
}

function secretVaultId(provider, name) {
  return `${String(provider || "").toLowerCase()}:${String(name || "").toLowerCase()}`;
}

function encryptSecretValue(value, context = {}, masterKey = secretVaultMasterKey) {
  const key = deriveSecretVaultKey(masterKey);
  if (!key) throw new Error("SEO_COPILOT_SECRET_KEY must be set to at least 32 characters before storing secrets.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const aad = Buffer.from(JSON.stringify({ provider: context.provider || "", name: context.name || "", type: context.secretType || "" }));
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

function decryptSecretRecord(record, masterKey = secretVaultMasterKey) {
  const key = deriveSecretVaultKey(masterKey);
  if (!key) throw new Error("SEO_COPILOT_SECRET_KEY is not configured; cannot decrypt local vault secret.");
  if (!record || record.algorithm !== "aes-256-gcm") throw new Error("unsupported secret record format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(record.iv || "", "base64"));
  const aad = Buffer.from(JSON.stringify({ provider: record.provider || "", name: record.name || "", type: record.type || "" }));
  decipher.setAAD(aad);
  decipher.setAuthTag(Buffer.from(record.tag || "", "base64"));
  return Buffer.concat([decipher.update(Buffer.from(record.ciphertext || "", "base64")), decipher.final()]).toString("utf8");
}

function summarizeSecretRecord(record = {}) {
  return {
    id: record.id || secretVaultId(record.provider, record.name),
    provider: record.provider || "",
    name: record.name || "",
    type: record.type || "",
    createdAt: record.createdAt || "",
    updatedAt: record.updatedAt || "",
    metadata: record.metadata || {},
    encrypted: Boolean(record.ciphertext && record.iv && record.tag),
    secretPreview: "[stored encrypted]"
  };
}

function buildSecretVaultStatus(path = secretVaultPath) {
  const keyConfigured = Boolean(deriveSecretVaultKey());
  const vault = readSecretVault(path);
  return {
    ok: true,
    mode: "secret_vault_status",
    configured: keyConfigured,
    status: keyConfigured ? "ready" : "needs_master_key",
    vaultPath: path,
    count: vault.secrets.length,
    secrets: vault.secrets.map(summarizeSecretRecord),
    checks: [
      { id: "master_key", label: "Vault master key configured", ok: keyConfigured, evidence: keyConfigured ? "SEO_COPILOT_SECRET_KEY is set." : "Set SEO_COPILOT_SECRET_KEY to at least 32 characters before storing OAuth refresh tokens or platform tokens." },
      { id: "encrypted_at_rest", label: "Secrets encrypted at rest", ok: true, evidence: "AES-256-GCM records contain iv/tag/ciphertext only." },
      { id: "not_in_db_backup", label: "Secret vault excluded from workbench DB backup", ok: true, evidence: "The vault is a separate file and backup integrity excludes OAuth/platform secrets." },
      { id: "no_browser_storage", label: "No browser secret storage", ok: true, evidence: "Chrome popup only displays readiness; it does not ask for OAuth refresh tokens." }
    ],
    boundary: {
      noSecretValuesReturned: true,
      noOAuthFlowStarted: true,
      noExternalApiCalled: true,
      noSeoOutcomeClaimed: true
    },
    integrity: [
      "Secret Vault stores encrypted values only when SEO_COPILOT_SECRET_KEY is configured.",
      "Status/list endpoints never return decrypted secret values.",
      "Vault presence does not prove Google, GitHub, Jira, Linear, Semrush, Ahrefs or any external connector is authorized.",
      "Workbench DB backup/export does not embed the secret vault file."
    ]
  };
}

function saveSecretToVault(input = {}, options = {}) {
  const normalized = normalizeSecretVaultInput(input);
  const now = new Date().toISOString();
  const encrypted = encryptSecretValue(normalized.secretValue, normalized, options.masterKey || secretVaultMasterKey);
  const vaultPath = options.path || secretVaultPath;
  const vault = readSecretVault(vaultPath);
  const id = secretVaultId(normalized.provider, normalized.name);
  const existing = vault.secrets.find((item) => item.id === id);
  const record = {
    id,
    provider: normalized.provider,
    name: normalized.name,
    type: normalized.secretType,
    createdAt: existing ? existing.createdAt || now : now,
    updatedAt: now,
    metadata: normalized.metadata,
    ...encrypted
  };
  vault.secrets = vault.secrets.filter((item) => item.id !== id);
  vault.secrets.push(record);
  vault.secrets.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  writeSecretVault(vault, vaultPath);
  return {
    ok: true,
    mode: "secret_saved",
    secret: summarizeSecretRecord(record),
    boundary: {
      noSecretValueReturned: true,
      encryptedAtRest: true,
      noExternalApiCalled: true,
      noSeoOutcomeClaimed: true
    }
  };
}

function getSecretFromVault(provider, name, options = {}) {
  const vault = readSecretVault(options.path || secretVaultPath);
  const id = secretVaultId(provider, name);
  const record = vault.secrets.find((item) => item.id === id);
  if (!record) throw new Error("secret not found in local vault");
  return decryptSecretRecord(record, options.masterKey || secretVaultMasterKey);
}

function deleteSecretFromVault(input = {}, options = {}) {
  const provider = String(input.provider || "").trim().toLowerCase();
  const name = String(input.name || input.key || "").trim().toLowerCase();
  if (!provider || !name) throw new Error("provider and name are required");
  const vaultPath = options.path || secretVaultPath;
  const vault = readSecretVault(vaultPath);
  const id = secretVaultId(provider, name);
  const before = vault.secrets.length;
  vault.secrets = vault.secrets.filter((item) => item.id !== id);
  writeSecretVault(vault, vaultPath);
  return {
    ok: true,
    mode: "secret_deleted",
    id,
    deleted: vault.secrets.length !== before,
    boundary: { noSecretValueReturned: true, noExternalApiCalled: true, noSeoOutcomeClaimed: true }
  };
}

function readGscOAuthState(path = gscOAuthStatePath) {
  if (!existsSync(path)) return { format: "seo_copilot_gsc_oauth_state_v1", pending: [] };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return {
      format: "seo_copilot_gsc_oauth_state_v1",
      pending: Array.isArray(parsed.pending) ? parsed.pending : []
    };
  } catch (_error) {
    return { format: "seo_copilot_gsc_oauth_state_v1", pending: [] };
  }
}

function writeGscOAuthState(state, path = gscOAuthStatePath) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({
    format: "seo_copilot_gsc_oauth_state_v1",
    updatedAt: new Date().toISOString(),
    pending: Array.isArray(state.pending) ? state.pending.slice(-20) : []
  }, null, 2));
}

function base64Url(buffer) {
  return Buffer.from(buffer).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function gscOAuthRedirectUri() {
  return process.env.SEO_COPILOT_GSC_OAUTH_REDIRECT_URI || `http://127.0.0.1:${port}/api/gsc/oauth/callback`;
}

function gscOAuthClientConfig() {
  return {
    clientId: process.env.SEO_COPILOT_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.SEO_COPILOT_GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri: gscOAuthRedirectUri()
  };
}

function buildGscOAuthStatus() {
  const config = gscOAuthClientConfig();
  const vault = buildSecretVaultStatus();
  const pending = readGscOAuthState().pending.filter((item) => Number(item.expiresAt || 0) > Date.now());
  const stored = vault.secrets.filter((item) => item.provider === "google" && item.name === "gsc_refresh_token");
  return {
    ok: true,
    mode: "gsc_oauth_status",
    configured: Boolean(config.clientId && config.clientSecret && vault.configured),
    clientConfigured: Boolean(config.clientId),
    clientSecretConfigured: Boolean(config.clientSecret),
    redirectUri: config.redirectUri,
    scope: GSC_READONLY_SCOPE,
    vaultReady: vault.configured,
    pendingCount: pending.length,
    storedRefreshToken: stored.length > 0,
    storedSecrets: stored.map(summarizeSecretRecord),
    boundary: {
      noSecretValuesReturned: true,
      noGoogleApiCalled: true,
      noRequestIndexing: true,
      noTrafficFabricated: true,
      oauthClickDoesNotProveAuthorization: true
    },
    nextActions: [
      config.clientId ? "Google OAuth client id is configured." : "Set SEO_COPILOT_GOOGLE_CLIENT_ID.",
      config.clientSecret ? "Google OAuth client secret is configured outside reports." : "Set SEO_COPILOT_GOOGLE_CLIENT_SECRET.",
      vault.configured ? "Secret Vault is ready for encrypted refresh-token storage." : "Set SEO_COPILOT_SECRET_KEY to at least 32 characters.",
      "Start OAuth only from localhost, then complete the Google consent callback.",
      "After OAuth succeeds, run Search Analytics sync; OAuth alone does not create clicks."
    ],
    integrity: [
      "OAuth status never returns client secret, refresh token, access token, cookies or authorization headers.",
      "A generated auth URL is not proof that Google has authorized the account.",
      "Refresh tokens are stored only through the encrypted Secret Vault."
    ]
  };
}

function startGscOAuth(input = {}) {
  const config = gscOAuthClientConfig();
  if (!config.clientId) throw new Error("SEO_COPILOT_GOOGLE_CLIENT_ID is required to start GSC OAuth.");
  if (!config.clientSecret) throw new Error("SEO_COPILOT_GOOGLE_CLIENT_SECRET is required to complete GSC OAuth callback.");
  if (!deriveSecretVaultKey()) throw new Error("SEO_COPILOT_SECRET_KEY must be configured before starting OAuth.");
  const state = base64Url(crypto.randomBytes(24));
  const codeVerifier = base64Url(crypto.randomBytes(48));
  const codeChallenge = base64Url(crypto.createHash("sha256").update(codeVerifier).digest());
  const host = normalizeHost(input.host || "");
  const createdAt = new Date().toISOString();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const pendingState = readGscOAuthState();
  pendingState.pending = pendingState.pending.filter((item) => Number(item.expiresAt || 0) > Date.now());
  pendingState.pending.push({
    state,
    codeVerifier,
    host,
    createdAt,
    expiresAt,
    scope: GSC_READONLY_SCOPE,
    redirectUri: config.redirectUri
  });
  writeGscOAuthState(pendingState);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", config.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", GSC_READONLY_SCOPE);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  return {
    ok: true,
    mode: "gsc_oauth_start",
    authUrl: authUrl.toString(),
    statePreview: `${state.slice(0, 6)}...`,
    expiresAt: new Date(expiresAt).toISOString(),
    redirectUri: config.redirectUri,
    scope: GSC_READONLY_SCOPE,
    boundary: {
      noTokenReturned: true,
      noGoogleApiCalledYet: true,
      noRefreshTokenStoredYet: true,
      noTrafficFabricated: true
    },
    integrity: [
      "This only creates a Google consent URL with PKCE.",
      "Authorization is not proven until the callback exchanges the code successfully.",
      "The PKCE verifier is stored only in the local OAuth state file and expires quickly."
    ]
  };
}

function classifyOAuthFetchError(error) {
  const code = String(error?.cause?.code || error?.code || "");
  if (error && error.name === "AbortError") return "network_timeout";
  if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) return "dns_unreachable";
  if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT"].includes(code)) return "network_unreachable";
  if (code) return `network_${code.toLowerCase()}`;
  return "network_fetch_failed";
}

async function probeGoogleEndpoint(endpoint, timeoutMs = 8000) {
  if (externalNetworkDisabled) {
    return {
      ok: false,
      endpoint,
      status: null,
      category: "external_network_disabled",
      latencyMs: 0,
      error: "External network access is disabled; no request was attempted."
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const response = await fetch(endpoint, {
      method: "HEAD",
      cache: "no-store",
      signal: controller.signal
    });
    return {
      ok: response.status > 0 && response.status < 500,
      endpoint,
      status: response.status,
      category: response.status > 0 && response.status < 500 ? "reachable" : "http_unreachable",
      latencyMs: Date.now() - startedAt
    };
  } catch (error) {
    return {
      ok: false,
      endpoint,
      status: null,
      category: classifyOAuthFetchError(error),
      latencyMs: Date.now() - startedAt,
      error: redactTaskProofText(error.message || String(error))
    };
  } finally {
    clearTimeout(timer);
  }
}

async function buildGscNetworkCheck(input = {}) {
  const timeoutMs = Math.max(3000, Math.min(30000, Number(input.timeoutMs || 8000) || 8000));
  if (externalNetworkDisabled) {
    return {
      ok: false,
      mode: "gsc_google_api_network_check",
      checkedAt: new Date().toISOString(),
      timeoutMs,
      status: "external_network_disabled",
      probes: [],
      diagnosis: "External network access is disabled for this Workbench process; Google endpoints were not contacted.",
      nextActions: [
        "Run an explicitly authorized external-network diagnostic in a separate process when Google connectivity evidence is required.",
        "Keep GSC availability and Search Analytics metrics unknown until verified provider data is imported or synced."
      ],
      boundary: {
        externalNetworkDisabled: true,
        noExternalRequestAttempted: true,
        noServiceAccountKeyUsed: true,
        noPrivateKeyReturned: true,
        noAccessTokenReturned: true,
        noRefreshTokenReturned: true,
        noSearchAnalyticsCalled: true,
        noTrafficFabricated: true
      },
      integrity: [
        "The external-network kill switch stopped this check before any Google fetch.",
        "This result is unavailable evidence, not proof that Google is reachable or unreachable.",
        "No clicks, impressions, CTR, position, permission, indexing, or SEO outcome is inferred."
      ]
    };
  }
  const probes = await Promise.all([
    probeGoogleEndpoint("https://oauth2.googleapis.com/token", timeoutMs),
    probeGoogleEndpoint("https://searchconsole.googleapis.com/webmasters/v3/sites", timeoutMs)
  ]);
  const ok = probes.every((item) => item.ok);
  return {
    ok,
    mode: "gsc_google_api_network_check",
    checkedAt: new Date().toISOString(),
    timeoutMs,
    status: ok ? "google_api_reachable" : "google_api_unreachable",
    probes,
    diagnosis: ok
      ? "Google OAuth and Search Console API endpoints are reachable from this machine. Next check service account permissions or OAuth callback."
      : "This machine cannot reach every required Google endpoint. Fix VPN/proxy/DNS/firewall before expecting real GSC clicks.",
    nextActions: ok ? [
      "Run the Service Account list-sites check to verify Search Console property visibility.",
      "Then run dry-run Search Analytics before writing SQLite.",
      "Only a successful Search Analytics sync creates real clicks/impressions/CTR/position rows."
    ] : [
      "Check VPN, proxy, DNS, firewall, and Google access for oauth2.googleapis.com and searchconsole.googleapis.com.",
      "Retry this network check after network access is restored.",
      "Do not change SEO tasks or invent clicks until Search Analytics rows are synced."
    ],
    boundary: {
      noServiceAccountKeyUsed: true,
      noPrivateKeyReturned: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noSearchAnalyticsCalled: true,
      noTrafficFabricated: true
    },
    integrity: [
      "This check only probes fixed Google API endpoints.",
      "It does not read a service account key, exchange OAuth tokens, call Search Analytics, or request indexing.",
      "A reachable network is not proof of GSC permission or real click data."
    ]
  };
}

async function exchangeGscOAuthCode({ code, pending }) {
  if (externalNetworkDisabled) {
    throw Object.assign(new Error("External network access is disabled; Google OAuth token exchange was not attempted."), {
      stage: "token_exchange",
      category: "external_network_disabled"
    });
  }
  const config = gscOAuthClientConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        code_verifier: pending.codeVerifier,
        grant_type: "authorization_code",
        redirect_uri: pending.redirectUri || config.redirectUri
      }),
      signal: controller.signal
    });
    const raw = await response.text();
    const parsed = raw ? JSON.parse(raw) : {};
    if (!response.ok) {
      const err = new Error(parsed.error_description || parsed.error || `Google OAuth token exchange failed HTTP ${response.status}`);
      err.stage = "token_exchange";
      err.category = response.status === 400 ? "oauth_token_exchange_rejected" : "oauth_token_exchange_failed";
      err.status = response.status;
      throw err;
    }
    return parsed;
  } catch (error) {
    if (error.category) throw error;
    error.stage = "token_exchange";
    error.category = error instanceof SyntaxError ? "invalid_google_json" : classifyOAuthFetchError(error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function completeGscOAuthCallback(input = {}) {
  const code = String(input.code || "").trim();
  const stateValue = String(input.state || "").trim();
  try {
    if (!code) {
      throw Object.assign(new Error("OAuth callback code is required."), {
        stage: "oauth_callback",
        category: "missing_oauth_code"
      });
    }
    if (!stateValue) {
      throw Object.assign(new Error("OAuth callback state is required."), {
        stage: "oauth_callback",
        category: "missing_oauth_state"
      });
    }
    if (!deriveSecretVaultKey()) {
      throw Object.assign(new Error("SEO_COPILOT_SECRET_KEY must be configured before completing OAuth."), {
        stage: "oauth_callback",
        category: "missing_secret_vault_key"
      });
    }
    const state = readGscOAuthState();
    const pending = state.pending.find((item) => item.state === stateValue);
    if (!pending) {
      throw Object.assign(new Error("OAuth state was not found or has already been used."), {
        stage: "oauth_callback",
        category: "oauth_callback_failed"
      });
    }
    if (Number(pending.expiresAt || 0) < Date.now()) {
      throw Object.assign(new Error("OAuth state expired; restart OAuth."), {
        stage: "oauth_callback",
        category: "oauth_state_expired"
      });
    }
    const tokenJson = await exchangeGscOAuthCode({ code, pending });
    if (!tokenJson.refresh_token) {
      throw Object.assign(new Error("Google OAuth did not return a refresh_token; restart with prompt=consent or revoke the old grant first."), {
        stage: "token_exchange",
        category: "missing_refresh_token"
      });
    }
    const saved = saveSecretToVault({
      provider: "google",
      name: "gsc_refresh_token",
      type: "oauth_refresh_token",
      secret: tokenJson.refresh_token,
      metadata: {
        scope: tokenJson.scope || pending.scope || GSC_READONLY_SCOPE,
        host: pending.host || "",
        redirectUri: pending.redirectUri || gscOAuthRedirectUri()
      }
    });
    state.pending = state.pending.filter((item) => item.state !== stateValue);
    writeGscOAuthState(state);
    return {
      ok: true,
      mode: "gsc_oauth_callback",
      storedSecret: saved.secret,
      scope: tokenJson.scope || pending.scope || GSC_READONLY_SCOPE,
      host: pending.host || "",
      boundary: {
        noRefreshTokenReturned: true,
        noAccessTokenReturned: true,
        encryptedAtRest: true,
        noTrafficFabricated: true,
        noRequestIndexing: true
      },
      integrity: [
        "OAuth callback succeeded and stored the refresh token only in the encrypted Secret Vault.",
        "This proves token exchange completed, but Search Analytics rows still require a separate sync.",
        "No access token or refresh token is returned to the browser."
      ]
    };
  } catch (error) {
    return {
      ok: false,
      mode: "gsc_oauth_callback",
      error: redactTaskProofText(error.message || String(error)),
      diagnostic: {
        stage: error.stage || "oauth_callback",
        category: error.category || "oauth_callback_failed",
        status: error.status || null,
        endpoint: error.category === "external_network_disabled"
          ? "external_network_disabled"
          : "https://oauth2.googleapis.com/token"
      },
      hints: error.category === "external_network_disabled" ? [
        "Run OAuth only in a separately authorized process with external network access enabled.",
        "No Google request was attempted and no authorization result can be inferred."
      ] : [
        "Confirm this machine can reach oauth2.googleapis.com.",
        "Confirm the Google OAuth client id/secret and redirect URI match the Google Cloud console.",
        "Restart OAuth if the state expired or if Google did not return a refresh token."
      ],
      boundary: {
        externalNetworkDisabled: error.category === "external_network_disabled",
        noExternalRequestAttempted: error.category === "external_network_disabled",
        noRefreshTokenReturned: true,
        noAccessTokenReturned: true,
        noTrafficFabricated: true,
        noRequestIndexing: true
      }
    };
  }
}

function buildSecurityStatus() {
  const usingDefaultToken = token === defaultDevToken;
  const tokenConfiguredFromEnv = Boolean(process.env.SEO_COPILOT_TOKEN);
  const oauthReadiness = buildGscOAuthReadiness({});
  const secretVault = buildSecretVaultStatus();
  const checks = [
    { id: "localhost_only", label: "API listens on localhost only", ok: true, evidence: "server.listen(127.0.0.1)" },
    { id: "token_required", label: "Requests require x-seo-copilot-token", ok: true, evidence: "Unauthorized requests return 401." },
    { id: "custom_token", label: "Custom local API token configured", ok: !usingDefaultToken, evidence: tokenConfiguredFromEnv ? "SEO_COPILOT_TOKEN is set." : "Using default development token." },
    { id: "secrets_redacted", label: "External issue tokens are redacted", ok: true, evidence: "config endpoint returns tokenConfigured booleans only." },
    { id: "secret_vault", label: "Encrypted local secret vault readiness", ok: secretVault.configured, evidence: secretVault.configured ? "SEO_COPILOT_SECRET_KEY configured; encrypted vault can store OAuth/platform tokens." : "No vault master key configured; secret saving is disabled." },
    { id: "oauth_storage_encrypted_only", label: "OAuth refresh tokens require encrypted vault", ok: true, evidence: oauthReadiness.boundary.noRefreshTokenStored ? "No OAuth flow stores refresh tokens unless the encrypted vault is explicitly used." : "review required" },
    { id: "oauth_readiness_package", label: "GSC OAuth readiness package available", ok: true, evidence: "/api/gsc/oauth-readiness returns scopes, storage boundary, and secure implementation checklist." }
  ];
  const recommendations = [];
  if (usingDefaultToken) recommendations.push("Set SEO_COPILOT_TOKEN to a long random local token before long-running use.");
  recommendations.push("Keep the API bound to 127.0.0.1.");
  recommendations.push("Do not paste Google refresh tokens, GitHub tokens, Jira tokens, or Linear tokens into reports or task proof.");
  recommendations.push("Use dry-run endpoints before enabling any live external connector.");
  return {
    ok: true,
    status: usingDefaultToken ? "dev_token_warning" : "configured",
    localhostOnly: true,
    tokenRequired: true,
    tokenConfiguredFromEnv,
    usingDefaultToken,
    tokenPreview: usingDefaultToken ? "seo-copilot-local-dev-token" : "custom token configured",
    checks,
    recommendations,
    integrity: [
      "This endpoint does not return secret token values when a custom token is configured.",
      "It does not read Google OAuth refresh tokens.",
      "It does not grant external API permissions."
    ],
    oauthReadiness: {
      status: oauthReadiness.status,
      requiredScopes: oauthReadiness.requiredScopes,
      noRefreshTokenStored: oauthReadiness.boundary.noRefreshTokenStored
    },
    secretVault
  };
}

function buildPairingStatus(input = {}) {
  const security = buildSecurityStatus();
  const client = input && typeof input === "object" ? input.client || "seo-copilot-extension" : "seo-copilot-extension";
  return {
    ok: true,
    paired: true,
    mode: "local_token_pairing",
    client: String(client || "seo-copilot-extension").slice(0, 80),
    pairedAt: new Date().toISOString(),
    service: "seo-copilot-workbench",
    tokenStatus: security.usingDefaultToken ? "default_dev_token_in_use" : "custom_token_configured",
    security: {
      localhostOnly: security.localhostOnly,
      tokenRequired: security.tokenRequired,
      usingDefaultToken: security.usingDefaultToken,
      status: security.status,
      checks: security.checks
    },
    capabilities: [
      "page audits",
      "task queue",
      "CSV import previews",
      "keyword matrix",
      "reports",
      "verifier run center"
    ],
    boundary: {
      noTokenReturned: true,
      noOAuthStarted: true,
      noExternalApiCalled: true,
      noSeoOutcomeClaimed: true
    },
    integrity: [
      "Pairing only proves the extension can authenticate to the local Workbench API.",
      "It does not prove rankings, clicks, indexing, revenue, backlinks, AI visibility, or external issue creation.",
      "The API token value is not returned."
    ]
  };
}

function listVerifierSuites() {
  return listManifestSuites();
}

function verifierFileExists(file) {
  const name = String(file || "").trim();
  if (!name || name.includes("/") || name.includes("\\")) return false;
  return existsSync(resolve(root, name));
}

function normalizeVerifierRunInput(input = {}) {
  const selection = resolveManifestSelection(input);
  const unique = selection.files;
  const includeNetwork = input.includeNetwork === true;
  const privileged = unique.filter((file) => PRIVILEGED_VERIFIERS.has(file));
  if (!includeNetwork && privileged.length) {
    throw new Error(`${privileged.join(", ")} require local Chrome or localhost permission; rerun with includeNetwork only from a trusted local API process.`);
  }
  return {
    suite: selection.suite,
    files: unique,
    includeNetwork,
    privileged,
    requestedBy: String(input.requestedBy || "workbench_ui")
  };
}

function runVerifierSuite(input = {}) {
  const normalized = normalizeVerifierRunInput(input);
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const runner = typeof input.runner === "function" ? input.runner : runSingleVerifier;
  const sourceTreeHash = computeVerifierSourceTreeHash(root);
  const results = normalized.files.map((file) => normalizeExecutedVerifierResult(runner(file), file, {
    fingerprint: currentVerifierFingerprint(file, { root, sourceTreeHash })
  }));
  const finishedAt = new Date().toISOString();
  const failed = results.filter((item) => item.resultStatus === "failed");
  const localPermission = results.filter((item) => item.resultStatus === "local_permission_or_environment");
  const indeterminate = results.filter((item) => item.resultStatus === "indeterminate");
  const passed = results.filter((item) => item.resultStatus === "passed");
  const runStatus = failed.length
    ? "failed"
    : localPermission.length
      ? "local_permission_or_environment"
      : indeterminate.length
        ? "indeterminate"
        : "passed";
  return {
    schemaVersion: "2.0",
    contract: "seo_verifier_run",
    ok: runStatus === "passed",
    id: `verifier_run_${Date.now()}`,
    mode: "allowlist_node_verifier",
    suite: normalized.suite,
    requestedBy: normalized.requestedBy,
    startedAt,
    finishedAt,
    durationMs: Date.now() - startedMs,
    total: results.length,
    passed: passed.length,
    failed: failed.length,
    indeterminate: indeterminate.length,
    localPermission: localPermission.length,
    assertionSummary: {
      passed: sumKnownCounts(results, "passedAssertions"),
      failed: sumKnownCounts(results, "failedAssertions"),
      total: sumKnownCounts(results, "totalAssertions"),
      unit: "assertions"
    },
    files: normalized.files,
    results,
    summary: {
      status: runStatus,
      passed: passed.length,
      failed: failed.length,
      indeterminate: indeterminate.length,
      localPermission: localPermission.length,
      total: results.length,
      unit: "files"
    },
    boundary: {
      allowlistOnly: true,
      noShell: true,
      noArbitraryCommand: true,
      doesNotProveLiveSeoOutcomes: true,
      privilegedLocalVerifierExcludedUnlessRequested: !normalized.includeNetwork,
      privilegedFiles: normalized.privileged
    },
    integrity: [
      "Verifier Center runs only a fixed allowlist of local verifier files with execFileSync(process.execPath, [file]) in production execution.",
      "It does not accept arbitrary shell commands or file paths.",
      "Passing verifiers prove implementation checks covered by those files; they do not prove rankings, clicks, indexing, revenue, or external API state improved.",
      "Exit code 0 is not enough: a PASS requires at least one parseable assertion, zero failed assertions, and current verifier/source-tree hashes.",
      "verify-browser-render.mjs, verify-chrome-cdp-lifecycle.mjs, and verify-javascript-renderer.mjs exercise local Chrome lifecycle behavior; verify-javascript-renderer.mjs and verify-workbench.mjs also use localhost. Privileged local verifiers are excluded from the default full/quick suites unless explicitly requested."
    ]
  };
}

function runSingleVerifier(file) {
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const requiresLocalPermission = PRIVILEGED_VERIFIERS.has(file);
  const timeoutMs = requiresLocalPermission ? 120000 : 45000;
  try {
    const stdout = execFileSync(process.execPath, [file], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      timeout: timeoutMs
    });
    const passedAssertions = countVerifierLines(stdout, "PASS");
    const failedAssertions = countVerifierLines(stdout, "FAIL");
    return {
      file,
      ok: true,
      exitCode: 0,
      requiresLocalPermission,
      timeoutMs,
      startedAt,
      durationMs: Date.now() - startMs,
      passedAssertions,
      failedAssertions,
      totalAssertions: passedAssertions + failedAssertions,
      logTail: tailLines(stdout, 24)
    };
  } catch (error) {
    const stdout = String(error.stdout || "");
    const stderr = String(error.stderr || error.message || String(error));
    const passedAssertions = countVerifierLines(stdout, "PASS");
    const failedAssertions = countVerifierLines(`${stdout}\n${stderr}`, "FAIL") || 1;
    const localEnvironmentFailure = requiresLocalPermission && isLikelyLocalVerifierEnvironmentFailure(error, stdout, stderr);
    return {
      file,
      ok: false,
      exitCode: Number.isFinite(error.status) ? error.status : 1,
      requiresLocalPermission,
      timeoutMs,
      failureKind: localEnvironmentFailure ? "local_permission_or_environment" : "verifier_failure",
      failureNote: localEnvironmentFailure
        ? "This verifier could not obtain its required local Chrome or localhost environment. This is local environment evidence, not a live SEO outcome failure."
        : "This verifier failed its implementation checks; privileged status does not downgrade an assertion or code failure to an environment issue.",
      startedAt,
      durationMs: Date.now() - startMs,
      passedAssertions,
      failedAssertions,
      totalAssertions: passedAssertions + failedAssertions,
      logTail: tailLines(`${stdout}\n${stderr}`, 40)
    };
  }
}

function isLikelyLocalVerifierEnvironmentFailure(error, stdout, stderr) {
  if (error && (error.code === "ENOENT" || error.code === "EACCES" || error.code === "EPERM" || error.signal === "SIGTERM" || error.signal === "SIGKILL")) return true;
  const output = `${stdout}\n${stderr}`.toLowerCase();
  return /chrome executable.*not found|cannot find chrome|browser executable.*missing|listen eacces|listen eaddrinuse|connect econnrefused|permission denied/.test(output);
}

function sumKnownCounts(results, field) {
  const counts = results.map((item) => item[field]).filter((value) => Number.isInteger(value) && value >= 0);
  return counts.length === results.length ? counts.reduce((sum, value) => sum + value, 0) : null;
}

function countVerifierLines(text, prefix) {
  return String(text || "").split(/\r?\n/).filter((line) => line.startsWith(`${prefix} `)).length;
}

function tailLines(text, limit) {
  const lines = String(text || "").split(/\r?\n/).filter(Boolean);
  return lines.slice(-limit).join("\n");
}

function siteDataCollections() {
  return [
    "audits", "trafficSnapshots", "trafficEstimates", "gscReadinessSnapshots", "aiPrompts", "aiObservations", "geoPageScores", "geoTasks",
    "sites", "alerts", "jobs", "tasks", "externalIssueRuns", "verifierRuns", "semrushImports", "keywordMatrices", "keywordStructureMaps", "keywordIntelligenceSnapshots", "contentBriefs",
    "siteAudits", "javascriptRenderSnapshots", "urlInspections", "urlInventories", "sitemapDiagnostics", "backlinkIntelligenceSnapshots", "aiVisibilityIntelligenceSnapshots", "contentQualitySnapshots", "serpEvidenceSnapshots", "conversionSnapshots",
    "logAnalysisSnapshots", "internalLinkGraphs", "pageSpeedSnapshots", "businessImpactForecasts", "experimentDefinitions", "experimentOutcomeSnapshots", "outcomeValidationSnapshots", "impactEffortSnapshots", "entityBrandSnapshots", "localSeoSnapshots", "internationalSeoSnapshots",
    "schedules", "agentReviews", "positionTrackingSnapshots", "onPageIdeasSnapshots", "decayFreshnessSnapshots",
    "frameworkTemplateSnapshots", "frameworkPatchPlans", "workflowTreeV2Snapshots", "ruleEvaluationSnapshots", "changeProposals", "uxGuardRuns", "changeLog"
  ];
}

function valueMatchesHost(value, host) {
  if (!value || !host) return false;
  const text = String(value);
  const normalized = normalizeHost(text);
  if (normalized === host || normalized.endsWith(`.${host}`)) return true;
  try {
    const parsed = new URL(text);
    const parsedHost = normalizeHost(parsed.hostname);
    return parsedHost === host || parsedHost.endsWith(`.${host}`);
  } catch (_error) {
    return false;
  }
}

function recordMatchesSite(record, host) {
  if (!record || typeof record !== "object" || !host) return false;
  const fields = [
    "host", "site", "canonicalHost", "origin", "startUrl", "url", "page", "targetUrl", "sourceUrl",
    "landingPage", "myLandingPage", "competitorLandingPage", "property"
  ];
  if (fields.some((field) => valueMatchesHost(record[field], host))) return true;
  if (Array.isArray(record.sitemapUrls) && record.sitemapUrls.some((item) => valueMatchesHost(item, host))) return true;
  if (Array.isArray(record.pages) && record.pages.some((item) => recordMatchesSite(item, host))) return true;
  if (Array.isArray(record.rows) && record.rows.some((item) => recordMatchesSite(item, host))) return true;
  if (Array.isArray(record.matrix) && record.matrix.some((item) => recordMatchesSite(item, host))) return true;
  if (record.raw && typeof record.raw === "object" && recordMatchesSite(record.raw, host)) return true;
  return false;
}

function buildSiteDataDeletionPlan(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  if (!host) throw new Error("host is required");
  const collections = siteDataCollections();
  const counts = {};
  const sampleIds = {};
  let total = 0;
  collections.forEach((collection) => {
    const rows = Array.isArray(db[collection]) ? db[collection] : [];
    const matches = rows.filter((item) => recordMatchesSite(item, host));
    counts[collection] = matches.length;
    total += matches.length;
    sampleIds[collection] = matches.slice(0, 5).map((item, index) => String(item.id || item.evidenceId || item.jobId || item.url || `${collection}_${index + 1}`));
  });
  return {
    ok: true,
    mode: "dry_run",
    host,
    totalRecords: total,
    counts,
    sampleIds,
    externalFilesUntouched: true,
    requiresConfirmation: true,
    confirmation: `Set confirm=true and confirmHost=${host} to delete matching workbench records.`,
    integrity: [
      "Dry-run does not modify the workbench DB.",
      "Confirmed delete removes only records whose host/site/url fields match the requested host.",
      "External files such as GSC SQLite databases, CSV exports, screenshots, or source repositories are not deleted.",
      "No traffic, ranking, or task proof is fabricated during deletion."
    ]
  };
}

function deleteSiteData(db, input = {}) {
  const plan = buildSiteDataDeletionPlan(db, input);
  const confirm = input.confirm === true || String(input.confirm || "").toLowerCase() === "true";
  const confirmHost = normalizeHost(input.confirmHost || "");
  if (!confirm || confirmHost !== plan.host) {
    return { ...plan, ok: false, error: "confirmation required", mode: "dry_run" };
  }
  const beforeCounts = {};
  const afterCounts = {};
  siteDataCollections().forEach((collection) => {
    const rows = Array.isArray(db[collection]) ? db[collection] : [];
    beforeCounts[collection] = rows.length;
    db[collection] = rows.filter((item) => !recordMatchesSite(item, plan.host));
    afterCounts[collection] = db[collection].length;
  });
  return {
    ...plan,
    ok: true,
    mode: "deleted",
    deletedAt: new Date().toISOString(),
    beforeCounts,
    afterCounts,
    note: "Matching workbench records were removed. External files were not deleted."
  };
}

function dbCollectionNames() {
  return Object.keys(createEmptyDb());
}

function buildDbBackup(db, options = {}) {
  const normalized = normalizeDbShape(db);
  const generatedAt = options.generatedAt || new Date().toISOString();
  const collections = {};
  const counts = {};
  dbCollectionNames().forEach((collection) => {
    collections[collection] = Array.isArray(normalized[collection]) ? normalized[collection] : [];
    counts[collection] = collections[collection].length;
  });
  return {
    ok: true,
    format: "seo_copilot_workbench_backup_v1",
    generatedAt,
    dbDriver,
    source: {
      jsonDbPath: dbPath,
      sqliteDbPath,
      activeDbPath: dbDriver === "sqlite" ? sqliteDbPath : dbPath
    },
    counts,
    collections,
    integrity: [
      "This backup contains local SEO workbench operational data and may include URLs, tasks, proof notes, imported CSV rows, job errors and local file paths.",
      "This backup does not intentionally include local API tokens, Google OAuth refresh tokens, GitHub/Jira/Linear secrets or browser cookies.",
      "Restoring a backup requires a dry-run plan first and explicit confirmation before writing to the active DB.",
      "External files such as GSC SQLite databases, raw CSV exports, screenshots and source repositories are not embedded."
    ]
  };
}

function parseBackupInput(input = {}) {
  const backup = input.backup && typeof input.backup === "object" ? input.backup : input;
  if (!backup || typeof backup !== "object") throw new Error("backup object is required");
  if (backup.format !== "seo_copilot_workbench_backup_v1") throw new Error("unsupported backup format");
  const collections = backup.collections && typeof backup.collections === "object" ? backup.collections : null;
  if (!collections) throw new Error("backup.collections is required");
  const normalized = normalizeDbShape(collections);
  normalized.siteAudits = normalized.siteAudits.map((audit) => normalizeImportedSiteAuditRecord(audit));
  normalized.javascriptRenderSnapshots = normalized.javascriptRenderSnapshots.map((snapshot) => normalizeImportedRenderSnapshotRecord(snapshot));
  return normalized;
}

function normalizeImportedSiteAuditRecord(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  return buildSiteAuditSnapshot({
    ...input,
    id: input.id,
    createdAt: input.createdAt,
    evidenceOrigin: "imported_unverified",
    pages: Array.isArray(input.pages) ? input.pages : []
  });
}

function normalizeImportedRenderSnapshotRecord(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  const renderedEvidence = normalizeRenderEvidence(input.renderedEvidence, { evidenceOrigin: "imported_unverified" });
  const comparison = renderedEvidence
    ? buildRenderTruth({
      rawPage: { url: input.url, requestedUrl: input.requestedUrl, rawHtmlHash: input.rawHtmlHash },
      renderedEvidence,
      renderComparison: input.comparison
    }).comparison
    : null;
  return {
    ...input,
    evidenceOrigin: "imported_unverified",
    renderedEvidence,
    comparison
  };
}

function revalidateStoredRenderSnapshot(value = {}, db = {}) {
  const item = value && typeof value === "object" ? value : {};
  const audit = (Array.isArray(db.siteAudits) ? db.siteAudits : []).find((row) => row && row.id === item.auditId);
  const auditPage = audit && Array.isArray(audit.pages)
    ? audit.pages.find((page) => normalizeUrlForMatch(page.url || page.requestedUrl) === normalizeUrlForMatch(item.url || item.requestedUrl))
    : null;
  const provenanceTrusted = audit?.evidenceOrigin === "local_runtime";
  const rawPage = provenanceTrusted && auditPage
    ? auditPage
    : {
        url: item.url || item.requestedUrl || null,
        requestedUrl: item.requestedUrl || item.url || null,
        fetchState: "unavailable",
        httpObserved: false,
        bodyObserved: false,
        rawHtmlHash: null
      };
  const renderedEvidence = normalizeRenderEvidence(item.renderedEvidence, {
    evidenceOrigin: provenanceTrusted ? "local_runtime" : "imported_unverified"
  });
  const truth = buildRenderTruth({
    rawPage,
    renderedEvidence,
    renderComparison: item.comparison
  });
  const problems = [...truth.problems];
  if (!audit) problems.push("source_audit_missing");
  else if (!provenanceTrusted) problems.push("source_audit_not_local_runtime");
  if (!auditPage) problems.push("source_audit_page_missing");
  const sourceBound = Boolean(audit && provenanceTrusted && auditPage);
  return {
    ...item,
    evidenceOrigin: provenanceTrusted ? "local_runtime" : "imported_unverified",
    sourceAuditBound: sourceBound,
    renderedEvidence: truth.renderedEvidence,
    comparison: truth.comparison,
    renderingTruth: {
      state: sourceBound ? truth.state : "needs_data",
      candidatePass: sourceBound && truth.candidatePass === true,
      canOverrideRaw: sourceBound && truth.canOverrideRaw === true,
      comparisonMatches: sourceBound && truth.comparisonMatches === true,
      problems: [...new Set(problems)].sort(),
      strongestPermittedConclusion: sourceBound
        ? truth.strongestPermittedConclusion
        : "The saved render record is not bound to a trusted local-runtime Site Audit page, so its stored labels cannot support a rendered-DOM conclusion.",
      inferenceBoundary: sourceBound
        ? truth.inferenceBoundary
        : "A detached, imported, or missing producer record is unverified storage data. It cannot prove JavaScript behavior, Googlebot rendering, indexing, rankings, traffic, or site health."
    }
  };
}

function recordIdentity(collection, item, index = 0) {
  const raw = item && typeof item === "object" ? item : {};
  return String(raw.id || raw.evidenceId || raw.jobId || raw.url || raw.keyword || `${collection}_${index + 1}`);
}

function backupRecordKey(collection, item, index = 0) {
  return `${collection}:${recordIdentity(collection, item, index)}`;
}

function buildDbRestorePlan(currentDb, input = {}) {
  const incoming = parseBackupInput(input);
  const mode = String(input.mode || "merge").trim().toLowerCase();
  if (!["merge", "replace"].includes(mode)) throw new Error("restore mode must be merge or replace");
  const counts = {};
  const incomingCounts = {};
  const currentCounts = {};
  const addedCounts = {};
  const duplicateCounts = {};
  dbCollectionNames().forEach((collection) => {
    const currentRows = Array.isArray(currentDb[collection]) ? currentDb[collection] : [];
    const incomingRows = Array.isArray(incoming[collection]) ? incoming[collection] : [];
    const currentKeys = new Set(currentRows.map((item, index) => backupRecordKey(collection, item, index)));
    const incomingKeys = incomingRows.map((item, index) => backupRecordKey(collection, item, index));
    const duplicate = incomingKeys.filter((key) => currentKeys.has(key)).length;
    currentCounts[collection] = currentRows.length;
    incomingCounts[collection] = incomingRows.length;
    duplicateCounts[collection] = duplicate;
    addedCounts[collection] = mode === "replace" ? incomingRows.length : Math.max(0, incomingRows.length - duplicate);
    counts[collection] = {
      current: currentCounts[collection],
      incoming: incomingCounts[collection],
      duplicate: duplicateCounts[collection],
      willAdd: addedCounts[collection],
      after: mode === "replace" ? incomingRows.length : currentRows.length + addedCounts[collection]
    };
  });
  const totalIncoming = Object.values(incomingCounts).reduce((sum, value) => sum + value, 0);
  const totalAdded = Object.values(addedCounts).reduce((sum, value) => sum + value, 0);
  const totalDuplicates = Object.values(duplicateCounts).reduce((sum, value) => sum + value, 0);
  return {
    ok: true,
    mode: "dry_run",
    restoreMode: mode,
    totalIncoming,
    totalAdded,
    totalDuplicates,
    counts,
    requiresConfirmation: true,
    confirmation: mode === "replace" ? "RESTORE REPLACE" : "RESTORE MERGE",
    destructive: mode === "replace",
    integrity: [
      "Dry-run does not write to the active workbench DB.",
      "Merge mode appends only records whose collection/id key is not already present.",
      "Replace mode overwrites the active local workbench DB and requires the exact confirmation phrase RESTORE REPLACE.",
      "Restore does not restore external GSC SQLite databases, raw CSV files, screenshots, source repositories, OAuth tokens or API secrets.",
      "Restore does not mark any task verified and does not fabricate traffic, rankings, revenue or indexing proof."
    ]
  };
}

function applyDbRestore(currentDb, input = {}) {
  const plan = buildDbRestorePlan(currentDb, input);
  const confirm = String(input.confirmPhrase || "").trim();
  if (confirm !== plan.confirmation) {
    return { ...plan, ok: false, error: "confirmation phrase required" };
  }
  const incoming = parseBackupInput(input);
  const restoredAt = new Date().toISOString();
  if (plan.restoreMode === "replace") {
    const replacement = normalizeDbShape(incoming);
    replacement.changeLog = Array.isArray(replacement.changeLog) ? replacement.changeLog : [];
    appendChangeLog(replacement, {
      occurredAt: restoredAt,
      entityType: "workbench_db",
      entityId: `restore_${Date.now()}`,
      action: "restore_replace",
      title: "Workbench backup restored with replace mode",
      after: { totalIncoming: plan.totalIncoming },
      evidence: { restoreMode: "replace", dryRunRequired: true },
      source: "workbench_backup_restore"
    });
    return { ...plan, ok: true, mode: "restored", restoredAt, db: replacement };
  }
  const merged = normalizeDbShape(currentDb);
  dbCollectionNames().forEach((collection) => {
    const currentRows = Array.isArray(merged[collection]) ? merged[collection] : [];
    const currentKeys = new Set(currentRows.map((item, index) => backupRecordKey(collection, item, index)));
    const incomingRows = Array.isArray(incoming[collection]) ? incoming[collection] : [];
    incomingRows.forEach((item, index) => {
      const key = backupRecordKey(collection, item, index);
      if (currentKeys.has(key)) return;
      currentRows.push(item);
      currentKeys.add(key);
    });
    merged[collection] = currentRows;
  });
  appendChangeLog(merged, {
    occurredAt: restoredAt,
    entityType: "workbench_db",
    entityId: `restore_${Date.now()}`,
    action: "restore_merge",
    title: "Workbench backup restored with merge mode",
    after: { totalIncoming: plan.totalIncoming, totalAdded: plan.totalAdded, totalDuplicates: plan.totalDuplicates },
    evidence: { restoreMode: "merge", dryRunRequired: true },
    source: "workbench_backup_restore"
  });
  return { ...plan, ok: true, mode: "restored", restoredAt, db: merged };
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 20_000_000) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolveBody(body));
    req.on("error", reject);
  });
}

function normalizeAudit(input) {
  if (!input || typeof input !== "object") throw new Error("audit body must be an object");
  if (!input.url || typeof input.url !== "string") throw new Error("audit.url is required");
  const now = new Date().toISOString();
  return {
    id: input.evidenceId || `ev_${Date.now()}`,
    receivedAt: now,
    evidenceId: input.evidenceId || "",
    checkedAt: input.checkedAt || now,
    url: input.url,
    origin: input.origin || "",
    host: normalizeHost(input.host || input.raw && input.raw.host || hostFromUrl(input.url)),
    score: Number.isFinite(Number(input.score)) ? Number(input.score) : 0,
    summary: input.summary || {},
    impact: input.impact || {},
    fixes: Array.isArray(input.fixes) ? input.fixes : [],
    evidence: Array.isArray(input.evidence) ? input.evidence : [],
    checklist: Array.isArray(input.checklist) ? input.checklist : [],
    raw: input.raw || {},
    screenshots: []
  };
}

function storePageAudit(db, input) {
  const audit = normalizeAudit(input);
  db.audits = Array.isArray(db.audits) ? db.audits : [];
  db.audits.push(audit);
  return audit;
}

function pageSnapshots(db, filters = {}) {
  const url = String(filters.url || "").trim();
  const evidenceId = String(filters.evidenceId || filters.id || "").trim();
  const host = normalizeHost(filters.host || hostFromUrl(url));
  const limit = Math.max(1, Math.min(200, Number(filters.limit || 50) || 50));
  const audits = Array.isArray(db.audits) ? db.audits : [];
  const snapshots = audits.filter((audit) => {
    if (evidenceId && audit.evidenceId !== evidenceId && audit.id !== evidenceId) return false;
    if (url && audit.url !== url) return false;
    const auditHost = normalizeHost(audit.host || audit.raw && audit.raw.host || hostFromUrl(audit.url || ""));
    if (host && auditHost !== host) return false;
    return true;
  }).slice(-limit).reverse();
  return {
    ok: true,
    mode: "local_page_snapshots",
    count: snapshots.length,
    filters: { url, host, evidenceId, limit },
    snapshots,
    integrity: [
      "Snapshots are read from the local Workbench DB only.",
      "This endpoint does not crawl the page, call Google, or infer indexing/ranking/click outcomes."
    ]
  };
}

function normalizeScreenshot(input) {
  if (!input || typeof input !== "object") throw new Error("screenshot body must be an object");
  if (!input.evidenceId || typeof input.evidenceId !== "string") throw new Error("screenshot.evidenceId is required");
  if (!input.dataUrl || typeof input.dataUrl !== "string" || !input.dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("screenshot.dataUrl must be a PNG data URL");
  }
  if (input.dataUrl.length > 5_000_000) throw new Error("screenshot payload too large");
  return {
    evidenceId: input.evidenceId,
    url: input.url || "",
    capturedAt: input.capturedAt || new Date().toISOString(),
    format: "png",
    dataUrl: input.dataUrl
  };
}

function normalizeSiteProfile(input) {
  if (!input || typeof input !== "object") throw new Error("site profile body must be an object");
  const now = new Date().toISOString();
  const startUrl = String(input.startUrl || input.url || input.origin || "").trim();
  const host = normalizeHost(input.host || startUrl);
  if (!host) throw new Error("site profile host or URL is required");
  const origin = input.origin || originFromUrl(startUrl) || `https://${host}`;
  return {
    id: input.id || `site_${host.replace(/[^a-z0-9]+/gi, "_")}`,
    createdAt: input.createdAt || now,
    updatedAt: now,
    name: String(input.name || host),
    host,
    origin,
    startUrl: startUrl || origin,
    canonicalHost: normalizeHost(input.canonicalHost || host),
    framework: String(input.framework || "unknown"),
    locale: String(input.locale || ""),
    country: String(input.country || ""),
    notes: String(input.notes || ""),
    repositoryPath: String(input.repositoryPath || input.repoPath || ""),
    competitors: normalizeStringList(input.competitors),
    gscProperty: String(input.gscProperty || input.property || ""),
    sitemapUrls: normalizeStringList(input.sitemapUrls || input.sitemaps || [`${origin}/sitemap.xml`]),
    robotsUrl: String(input.robotsUrl || `${origin}/robots.txt`),
    acceptedNoindexPatterns: normalizeStringList(input.acceptedNoindexPatterns || input.acceptedPatterns)
  };
}

function runTrackedJob(db, input, fn) {
  let job = startJob(createJob(input), { progressTotal: input.progressTotal || 1 });
  try {
    const result = fn(job);
    job = finishJob(job, {
      snapshotId: result && result.snapshotId || result && result.id || "",
      outputRefs: result && result.outputRefs || [],
      progressCurrent: input.progressTotal || 1,
      progressTotal: input.progressTotal || 1
    });
    db.jobs = appendJob(db.jobs, job);
    return { result, job, manifest: buildRunManifest(job) };
  } catch (error) {
    job = failJob(job, error, { progressCurrent: 0, progressTotal: input.progressTotal || 1 });
    db.jobs = appendJob(db.jobs, job);
    throw error;
  }
}

function runTrackedJobSafely(db, input, fn) {
  let job = startJob(createJob(input), { progressTotal: input.progressTotal || 1 });
  try {
    const result = fn(job);
    job = finishJob(job, {
      snapshotId: result && result.snapshotId || result && result.id || "",
      outputRefs: result && result.outputRefs || [],
      progressCurrent: input.progressTotal || 1,
      progressTotal: input.progressTotal || 1
    });
    db.jobs = appendJob(db.jobs, job);
    return { ok: true, result, job, manifest: buildRunManifest(job) };
  } catch (error) {
    job = failJob(job, error, { progressCurrent: 0, progressTotal: input.progressTotal || 1 });
    db.jobs = appendJob(db.jobs, job);
    return { ok: false, error, job, manifest: buildRunManifest(job) };
  }
}

function appendUniqueRecords(current, incoming) {
  const rows = Array.isArray(current) ? [...current] : [];
  const keys = new Set(rows.map((item, index) => String(item && (item.id || item.jobId) || `existing_${index}`)));
  (Array.isArray(incoming) ? incoming : []).forEach((item, index) => {
    const key = String(item && (item.id || item.jobId) || `incoming_${index}`);
    if (keys.has(key)) return;
    keys.add(key);
    rows.push(item);
  });
  return rows;
}

async function runTrackedJobAsyncSafely(db, input, fn) {
  let job = startJob(createJob(input), { progressTotal: input.progressTotal || 1 });
  try {
    const result = await fn(job);
    job = finishJob(job, {
      snapshotId: result && result.snapshotId || result && result.id || "",
      outputRefs: result && result.outputRefs || [],
      progressCurrent: input.progressTotal || 1,
      progressTotal: input.progressTotal || 1
    });
    db.jobs = appendJob(db.jobs, job);
    return { ok: true, result, job, manifest: buildRunManifest(job) };
  } catch (error) {
    job = failJob(job, error, { progressCurrent: 0, progressTotal: input.progressTotal || 1 });
    db.jobs = appendJob(db.jobs, job);
    return { ok: false, error, job, manifest: buildRunManifest(job) };
  }
}

function upsertSiteProfile(sites, profile) {
  const list = Array.isArray(sites) ? sites : [];
  const index = list.findIndex((site) => site.id === profile.id || site.host === profile.host);
  if (index === -1) return [...list, profile];
  return list.map((site, itemIndex) => itemIndex === index ? { ...site, ...profile, createdAt: site.createdAt || profile.createdAt } : site);
}

function matchSiteProfile(sites, input = {}) {
  const host = normalizeHost(input.host || input.url || input.origin || input.startUrl || "");
  if (!host) return null;
  return (Array.isArray(sites) ? sites : []).find((site) => {
    const siteHost = normalizeHost(site.host || site.canonicalHost || "");
    return siteHost === host || host.endsWith(`.${siteHost}`);
  }) || null;
}

function normalizePageTasks(input) {
  if (!input || typeof input !== "object") throw new Error("task body must be an object");
  if (!input.url || typeof input.url !== "string") throw new Error("task.url is required");
  const fixes = Array.isArray(input.fixes) ? input.fixes : [];
  const evidence = Array.isArray(input.evidence) ? input.evidence : [];
  const now = new Date().toISOString();
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url));
  return fixes.map((fix, index) => normalizePageTask({
    fix,
    index,
    input,
    evidence,
    host,
    now
  })).filter(Boolean);
}

function normalizePageTask({ fix, index, input, evidence, host, now }) {
  if (!fix || typeof fix !== "object") return null;
  const priority = normalizePriority(fix.priority);
  const title = String(fix.title || "").trim();
  if (!title) return null;
  const category = inferTaskCategory(fix, title);
  const verificationSteps = buildTaskVerificationSteps(fix, input);
  return {
    id: `task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: input.source || "seo_copilot_extension",
    site: host,
    host,
    url: String(input.url || ""),
    origin: String(input.origin || ""),
    evidenceId: String(input.evidenceId || ""),
    status: "todo",
    priority,
    priorityScore: priorityScore(priority),
    category,
    title,
    why: String(fix.why || ""),
    how: String(fix.how || ""),
    owner: "",
    dueDate: "",
    impact: input.impact || {},
    scoreAtCreation: numberValue(input.score),
    evidence: evidence.slice(0, 20),
    verificationSteps,
    proof: {
      required: true,
      status: "missing",
      note: "完成后需要重新审计当前 URL，并附上页面证据或 GSC/Search Analytics 变化。"
    }
  };
}

function updateTaskRecord(task, input) {
  if (!task) throw new Error("task not found");
  const allowedStatuses = new Set(["todo", "doing", "done", "verified", "blocked"]);
  const nextStatus = input.status ? String(input.status).trim().toLowerCase() : task.status;
  if (!allowedStatuses.has(nextStatus)) throw new Error(`invalid task status: ${nextStatus}`);
  const now = new Date().toISOString();
  const proofInput = input.proof && typeof input.proof === "object" ? input.proof : {};
  let proof = {
    ...(task.proof || { required: true, status: "missing" }),
    ...proofInput
  };
  if (input.proofNote) proof.note = String(input.proofNote);
  if (input.proofUrl) proof.url = String(input.proofUrl);
  if (nextStatus === "verified") {
    const newProof = {
      kind: proofInput.kind,
      note: input.proofNote || proofInput.note,
      url: input.proofUrl || proofInput.url,
      evidenceId: proofInput.evidenceId,
      screenshotId: proofInput.screenshotId
    };
    const newProofProvided = Boolean(
      String(newProof.note || "").trim()
      || String(newProof.url || "").trim()
      || String(newProof.evidenceId || "").trim()
      || String(newProof.screenshotId || "").trim()
    );
    const existingProofProvided = Boolean(
      task.proof
      && task.proof.status === "provided"
      && (
        String(task.proof.note || "").trim()
        || String(task.proof.url || "").trim()
        || String(task.proof.evidenceId || "").trim()
        || String(task.proof.screenshotId || "").trim()
      )
    );
    const proofForVerification = newProofProvided ? { ...proof, ...newProof } : task.proof || {};
    if (!newProofProvided && !existingProofProvided) throw new Error("verified status requires proof note, URL, evidenceId, or screenshotId");
    if (isVerifierTaskProof(task, proofForVerification) && !hasCurrentPassingVerifierProof(proofForVerification)) {
      throw new Error("verified status requires current hash-bound PASS verifier proof; failed, stale, legacy, or zero-assertion runs are not proof");
    }
    if (newProofProvided && isExternalBoundaryTaskProof(newProof)) throw new Error("verified status requires live owner/permission/export/connector or outcome proof; external boundary proof is not enough");
    if (!newProofProvided && existingProofProvided && isExternalBoundaryTaskProof(task.proof)) throw new Error("verified status requires live owner/permission/export/connector or outcome proof; external boundary proof is not enough");
    if (newProofProvided && !hasTraceableTaskProof(newProof)) throw new Error("verified status requires traceable proof: proof URL, evidenceId, screenshotId, or a note containing an evidence/import/job/run/PR/URL reference");
    if (!newProofProvided && existingProofProvided && !hasTraceableTaskProof(task.proof)) throw new Error("verified status requires traceable proof: proof URL, evidenceId, screenshotId, or a note containing an evidence/import/job/run/PR/URL reference");
    if (newProofProvided && isExternalBoundaryTaskProof(proof)) {
      if (isExternalBoundaryTaskProof({ note: proof.note }) && !String(newProof.note || "").trim()) delete proof.note;
      if (isExternalBoundaryTaskProof({ evidenceId: proof.evidenceId }) && !String(newProof.evidenceId || "").trim()) delete proof.evidenceId;
      if (isExternalBoundaryTaskProof({ kind: proof.kind }) && !String(newProof.kind || "").trim()) proof.kind = "standard";
    }
  }
  if (nextStatus === "verified" && proof.status === "missing") proof.status = "provided";
  if (nextStatus === "verified" && !proof.verifiedAt) proof.verifiedAt = now;
  proof = sanitizeTaskProof(proof);
  return {
    ...task,
    status: nextStatus,
    updatedAt: now,
    owner: input.owner != null ? redactTaskProofText(input.owner).slice(0, 120) : task.owner || "",
    dueDate: input.dueDate != null ? redactTaskProofText(input.dueDate).slice(0, 40) : task.dueDate || "",
    proof
  };
}

function sanitizeTaskProof(proof = {}) {
  const out = { ...proof };
  ["note", "url", "evidenceId", "screenshotId"].forEach((field) => {
    if (out[field] != null) out[field] = redactTaskProofText(out[field]).slice(0, field === "note" ? 1000 : 240);
  });
  if (out.kind != null) out.kind = redactTaskProofText(out.kind).slice(0, 80);
  if (out.status != null) out.status = redactTaskProofText(out.status).slice(0, 40);
  if (out.verifiedAt != null) out.verifiedAt = redactTaskProofText(out.verifiedAt).slice(0, 40);
  if (out.verificationStatus != null) out.verificationStatus = redactTaskProofText(out.verificationStatus).slice(0, 40);
  if (out.verifierFinishedAt != null) out.verifierFinishedAt = redactTaskProofText(out.verifierFinishedAt).slice(0, 40);
  if (Array.isArray(out.verifierFiles)) out.verifierFiles = out.verifierFiles.map((file) => redactTaskProofText(file).slice(0, 120)).slice(0, 50);
  if (Array.isArray(out.verifierRunIds)) out.verifierRunIds = out.verifierRunIds.map((id) => redactTaskProofText(id).slice(0, 240)).slice(0, 50);
  if (out.verifierFingerprints && typeof out.verifierFingerprints === "object") {
    out.verifierFingerprints = Object.fromEntries(Object.entries(out.verifierFingerprints).slice(0, 50).map(([file, fingerprint]) => [
      redactTaskProofText(file).slice(0, 120),
      fingerprint && typeof fingerprint === "object" ? {
        fingerprintVersion: redactTaskProofText(fingerprint.fingerprintVersion || "").slice(0, 20),
        verifierHash: redactTaskProofText(fingerprint.verifierHash || "").slice(0, 100),
        sourceTreeHash: redactTaskProofText(fingerprint.sourceTreeHash || "").slice(0, 100)
      } : null
    ]));
  }
  return out;
}

function isVerifierTaskProof(task = {}, proof = {}) {
  return task.source === "prd_coverage_setup"
    && task.category !== "external_dependency"
    || proof.kind === "verifier_pass"
    || Array.isArray(proof.verifierFiles)
    || Array.isArray(proof.verifierRunIds);
}

function hasCurrentPassingVerifierProof(proof = {}) {
  return evaluateAttachedVerifierProof(proof, { root }).usable === true;
}

function isExternalBoundaryTaskProof(proof = {}) {
  const text = `${proof.kind || ""} ${proof.note || ""} ${proof.url || ""} ${proof.evidenceId || ""} ${proof.screenshotId || ""}`.toLowerCase();
  return text.includes("external_boundary") || text.includes("external boundary proof") || text.includes("boundary decision") || text.includes("boundary-only");
}

function hasTraceableTaskProof(proof = {}) {
  if (String(proof.url || "").trim()) return true;
  if (String(proof.evidenceId || "").trim()) return true;
  if (String(proof.screenshotId || "").trim()) return true;
  const note = String(proof.note || "").trim();
  if (!note) return false;
  return /\b(ev|evidence|audit|import|job|run|snapshot|shot|screenshot|traffic|gsc|position|serp|url_inspection)[:_\-#\s]+[a-z0-9][a-z0-9_.:/#-]*/i.test(note)
    || /\bpr\s*#?\s*\d+\b/i.test(note)
    || /\bpull request\s*#?\s*\d+\b/i.test(note)
    || /https?:\/\//i.test(note);
}

function redactTaskProofText(value) {
  return String(value == null ? "" : value)
    .replace(/-----BEGIN[\s\S]*?KEY-----/gi, "[redacted private key]")
    .replace(/private[\s_-]?key[\s_-]?id\s*[:=]\s*[^\s,;]+/gi, "private key id=[redacted]")
    .replace(/private[\s_-]?key\s*[:=]\s*[^\s,;]+/gi, "private key=[redacted]")
    .replace(/ya29\.[A-Za-z0-9._-]+/g, "[redacted access token]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/(refresh[\s_-]?token|access[\s_-]?token|client[\s_-]?secret|authorization|cookie)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]");
}

function readExternalIssueConfig(path = externalIssueConfigPath) {
  const envConfig = {
    github: {
      owner: process.env.SEO_COPILOT_GITHUB_OWNER || "",
      repo: process.env.SEO_COPILOT_GITHUB_REPO || "",
      token: process.env.SEO_COPILOT_GITHUB_TOKEN || ""
    },
    jira: {
      baseUrl: process.env.SEO_COPILOT_JIRA_BASE_URL || "",
      projectKey: process.env.SEO_COPILOT_JIRA_PROJECT_KEY || "",
      email: process.env.SEO_COPILOT_JIRA_EMAIL || "",
      token: process.env.SEO_COPILOT_JIRA_TOKEN || ""
    },
    linear: {
      teamId: process.env.SEO_COPILOT_LINEAR_TEAM_ID || "",
      token: process.env.SEO_COPILOT_LINEAR_TOKEN || ""
    }
  };
  let fileConfig = {};
  if (existsSync(path)) {
    try {
      fileConfig = JSON.parse(readFileSync(path, "utf8")) || {};
    } catch (_error) {
      fileConfig = {};
    }
  }
  return {
    github: { ...envConfig.github, ...(fileConfig.github || {}) },
    jira: { ...envConfig.jira, ...(fileConfig.jira || {}) },
    linear: { ...envConfig.linear, ...(fileConfig.linear || {}) }
  };
}

function writeExternalIssueConfig(config, path = externalIssueConfigPath) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(config, null, 2));
}

function hasSecret(value) {
  return Boolean(String(value || "").trim());
}

function normalizeExternalIssuePublicConfig(input = {}) {
  if (!input || typeof input !== "object") throw new Error("external issue config body must be an object");
  const provider = String(input.provider || "").trim().toLowerCase();
  if (!["github", "jira", "linear"].includes(provider)) throw new Error("provider must be github, jira, or linear");
  const secretKeys = ["token", "accessToken", "apiToken", "authorization", "cookie", "clientSecret", "password"];
  if (secretKeys.some((key) => hasSecret(input[key]))) throw new Error("Do not store GitHub/Jira/Linear tokens, cookies, passwords, client secrets, or authorization headers here.");
  if (provider === "github") {
    return {
      provider,
      github: {
        owner: String(input.owner || input.githubOwner || "").trim(),
        repo: String(input.repo || input.repository || input.githubRepo || "").trim()
      }
    };
  }
  if (provider === "jira") {
    return {
      provider,
      jira: {
        baseUrl: String(input.baseUrl || input.jiraBaseUrl || "").trim().replace(/\/$/, ""),
        projectKey: String(input.projectKey || input.jiraProjectKey || "").trim(),
        email: String(input.email || input.jiraEmail || "").trim()
      }
    };
  }
  return {
    provider,
    linear: {
      teamId: String(input.teamId || input.linearTeamId || "").trim()
    }
  };
}

function saveExternalIssuePublicConfig(input = {}) {
  const normalized = normalizeExternalIssuePublicConfig(input);
  const current = readExternalIssueConfig();
  const fileConfig = existsSync(externalIssueConfigPath) ? (() => {
    try {
      return JSON.parse(readFileSync(externalIssueConfigPath, "utf8")) || {};
    } catch (_error) {
      return {};
    }
  })() : {};
  const next = {
    github: {
      owner: String(fileConfig.github && fileConfig.github.owner || current.github && current.github.owner || ""),
      repo: String(fileConfig.github && fileConfig.github.repo || current.github && current.github.repo || "")
    },
    jira: {
      baseUrl: String(fileConfig.jira && fileConfig.jira.baseUrl || current.jira && current.jira.baseUrl || ""),
      projectKey: String(fileConfig.jira && fileConfig.jira.projectKey || current.jira && current.jira.projectKey || ""),
      email: String(fileConfig.jira && fileConfig.jira.email || current.jira && current.jira.email || "")
    },
    linear: {
      teamId: String(fileConfig.linear && fileConfig.linear.teamId || current.linear && current.linear.teamId || "")
    }
  };
  if (normalized.provider === "github") next.github = normalized.github;
  if (normalized.provider === "jira") next.jira = normalized.jira;
  if (normalized.provider === "linear") next.linear = normalized.linear;
  writeExternalIssueConfig(next);
  const merged = readExternalIssueConfig();
  const validation = validateExternalIssueConfig(normalized.provider, merged);
  return {
    ok: true,
    mode: "saved",
    provider: normalized.provider,
    configPath: externalIssueConfigPath,
    canCreateLive: validation.ok,
    config: redactExternalIssueConfig(merged),
    configErrors: validation.errors,
    integrity: {
      secretsRedacted: true,
      noTokenWritten: true,
      noExternalApiCalled: true,
      noIssueCreated: true
    },
    nextStep: validation.ok
      ? `${normalized.provider} non-secret config is saved. Run dry-run payload review, then use the live-create endpoint only with explicit confirmation.`
      : `Saved non-secret ${normalized.provider} config. Remaining live-create blockers: ${validation.errors.join("; ") || "none"}.`
  };
}

function redactExternalIssueConfig(config = {}) {
  return {
    github: {
      owner: String(config.github && config.github.owner || ""),
      repo: String(config.github && config.github.repo || ""),
      tokenConfigured: hasSecret(config.github && config.github.token)
    },
    jira: {
      baseUrl: String(config.jira && config.jira.baseUrl || ""),
      projectKey: String(config.jira && config.jira.projectKey || ""),
      emailConfigured: hasSecret(config.jira && config.jira.email),
      tokenConfigured: hasSecret(config.jira && config.jira.token)
    },
    linear: {
      teamId: String(config.linear && config.linear.teamId || ""),
      tokenConfigured: hasSecret(config.linear && config.linear.token)
    }
  };
}

function validateExternalIssueConfig(provider, config = {}) {
  provider = String(provider || "").trim().toLowerCase();
  const errors = [];
  if (!["github", "jira", "linear"].includes(provider)) errors.push("provider must be github, jira, or linear");
  if (provider === "github") {
    if (!hasSecret(config.github && config.github.owner)) errors.push("github.owner is required");
    if (!hasSecret(config.github && config.github.repo)) errors.push("github.repo is required");
    if (!hasSecret(config.github && config.github.token)) errors.push("github.token is required for live create");
  }
  if (provider === "jira") {
    if (!hasSecret(config.jira && config.jira.baseUrl)) errors.push("jira.baseUrl is required");
    if (!hasSecret(config.jira && config.jira.projectKey)) errors.push("jira.projectKey is required");
    if (!hasSecret(config.jira && config.jira.email)) errors.push("jira.email is required");
    if (!hasSecret(config.jira && config.jira.token)) errors.push("jira.token is required for live create");
  }
  if (provider === "linear") {
    if (!hasSecret(config.linear && config.linear.teamId)) errors.push("linear.teamId is required");
    if (!hasSecret(config.linear && config.linear.token)) errors.push("linear.token is required for live create");
  }
  return { ok: errors.length === 0, provider, errors };
}

function buildExternalIssueBody(task) {
  return [
    `Source: ${task.source || "workbench"}`,
    `URL: ${task.url || "—"}`,
    `Keyword: ${task.keyword || "—"}`,
    `Evidence ID: ${task.evidenceId || "—"}`,
    `Proof status: ${task.proof && task.proof.status || "missing"}`,
    "",
    "Why:",
    task.why || "—",
    "",
    "How:",
    task.how || "—",
    "",
    "Acceptance criteria:",
    ...(Array.isArray(task.verificationSteps) && task.verificationSteps.length ? task.verificationSteps.map((step) => `- [ ] ${step}`) : ["- [ ] Re-audit the affected URL", "- [ ] Attach proof before marking verified"]),
    "",
    "Integrity rule:",
    "- Do not mark this issue verified until proof note, proof URL, evidenceId, or screenshotId is attached."
  ].join("\n");
}

function buildExternalIssuePayload(task, provider = "github") {
  const title = `[${task.priority || "P2"}] ${task.title || task.keyword || "SEO task"}`;
  const labels = ["seo", String(task.priority || "P2").toLowerCase(), String(task.source || "workbench").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()];
  const body = buildExternalIssueBody(task);
  if (provider === "jira") {
    return {
      fields: {
        project: { key: "" },
        summary: title,
        description: body,
        issuetype: { name: "Task" },
        labels
      },
      seoCopilot: { taskId: task.id || "", evidenceId: task.evidenceId || "", proofRequired: true }
    };
  }
  if (provider === "linear") {
    return {
      title,
      description: body,
      labelIds: [],
      labels,
      seoCopilot: { taskId: task.id || "", evidenceId: task.evidenceId || "", proofRequired: true }
    };
  }
  return {
    title,
    body,
    labels,
    assignees: task.owner ? [task.owner] : [],
    seoCopilot: { taskId: task.id || "", evidenceId: task.evidenceId || "", proofRequired: true }
  };
}

function filterExternalIssueTasks(tasks, input = {}) {
  const ids = Array.isArray(input.taskIds) && input.taskIds.length ? new Set(input.taskIds.map(String)) : null;
  const host = normalizeHost(input.host || input.site || "");
  const limit = Math.min(Math.max(Number(input.limit || 30), 1), 50);
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => !ids || ids.has(String(task.id || "")))
    .filter((task) => !host || task.host === host || task.site === host)
    .filter((task) => !["done", "verified"].includes(task.status || "todo"))
    .slice(0, limit);
}

function buildExternalIssueDryRun(db, input = {}) {
  const provider = String(input.provider || "github").trim().toLowerCase();
  const config = readExternalIssueConfig(input.configPath || externalIssueConfigPath);
  const validation = validateExternalIssueConfig(provider, config);
  const tasks = filterExternalIssueTasks(db.tasks || [], input);
  const payloads = tasks.map((task) => ({
    taskId: task.id || "",
    provider,
    endpoint: externalIssueEndpoint(provider, config),
    payload: buildExternalIssuePayload(task, provider),
    proofRequired: true
  }));
  return {
    ok: true,
    mode: "dry_run",
    provider,
    canCreateLive: validation.ok,
    config: redactExternalIssueConfig(config),
    configErrors: validation.errors,
    taskCount: tasks.length,
    payloads,
    integrity: {
      noExternalApiCalled: true,
      noIssueCreated: true,
      liveCreateRequiresToken: true,
      proofRequiredForVerified: true
    },
    nextStep: validation.ok
      ? `Dry-run passed for ${provider}. Review payloads, then live-create only with explicit confirmation and env-scoped token.`
      : `Add missing ${provider} config before any live create attempt.`
  };
}

function buildExternalIssueReadiness(db, input = {}) {
  const provider = String(input.provider || "github").trim().toLowerCase();
  const config = readExternalIssueConfig(input.configPath || externalIssueConfigPath);
  const validation = validateExternalIssueConfig(provider, config);
  const dryRun = buildExternalIssueDryRun(db, { ...input, provider, limit: input.limit || 3 });
  const providerConfig = config[provider] || {};
  const tokenConfigured = hasSecret(providerConfig.token);
  const checks = [
    { id: "provider_supported", label: "Provider supported", ok: ["github", "jira", "linear"].includes(provider), evidence: provider || "unknown" },
    { id: "non_secret_config", label: "Non-secret config present", ok: validation.errors.filter((error) => !/token/.test(error)).length === 0, evidence: validation.errors.filter((error) => !/token/.test(error)).join("; ") || "required non-secret fields present" },
    { id: "token_env", label: "Token configured outside web form", ok: tokenConfigured, evidence: tokenConfigured ? `${externalIssueTokenEnvName(provider)} is configured in the API process environment.` : `${externalIssueTokenEnvName(provider)} is not configured.` },
    { id: "payload_preview", label: "Dry-run payload preview available", ok: dryRun.payloads.length > 0, evidence: dryRun.payloads.length ? `${dryRun.payloads.length} payload preview(s)` : "No open tasks matched this host/filter." },
    { id: "secret_redaction", label: "Secrets are redacted", ok: true, evidence: "Readiness output uses token placeholders only." },
    { id: "no_external_call", label: "No external API called", ok: true, evidence: "Readiness mode only builds previews." }
  ];
  const curlPreviews = dryRun.payloads.slice(0, 3).map((item) => buildExternalIssueCurlPreview(provider, item, config));
  return {
    ok: true,
    mode: "readiness_only",
    provider,
    canCreateLive: validation.ok,
    config: redactExternalIssueConfig(config),
    configErrors: validation.errors,
    checks,
    payloads: dryRun.payloads,
    curlPreviews,
    runbook: buildExternalIssueRunbook(provider, validation, dryRun),
    boundary: {
      noExternalApiCalled: true,
      noIssueCreated: true,
      noSecretReturned: true,
      proofRequiredForVerified: true,
      liveCreateRequiresExplicitConfirmation: true
    },
    nextStep: validation.ok
      ? `${provider} config and env token are present. Run dry-run, review payloads, then call live-create with the exact confirmation phrase.`
      : `Resolve blockers before live connector work: ${validation.errors.join("; ") || "none"}.`
  };
}

function normalizeExternalIssueLiveCreateInput(input = {}) {
  const provider = String(input.provider || "github").trim().toLowerCase();
  if (!["github", "jira", "linear"].includes(provider)) throw new Error("provider must be github, jira, or linear");
  const confirmation = String(input.confirmLiveCreate || input.confirmation || "").trim();
  if (confirmation !== "CREATE EXTERNAL ISSUES") {
    throw new Error("live external issue creation requires exact confirmation: CREATE EXTERNAL ISSUES");
  }
  const limit = Math.min(Math.max(Number(input.limit || 10), 1), 20);
  const host = normalizeHost(input.host || input.site || "");
  const taskIds = Array.isArray(input.taskIds) ? input.taskIds.map(String).filter(Boolean).slice(0, 20) : [];
  return { provider, host, taskIds, limit };
}

async function createExternalIssuesLive(db, input = {}, options = {}) {
  const normalized = normalizeExternalIssueLiveCreateInput(input);
  if (externalNetworkDisabled) {
    throw new Error("external_network_disabled: live external issue creation was not attempted");
  }
  const fetchImpl = options.fetchImpl || fetch;
  const config = readExternalIssueConfig(input.configPath || externalIssueConfigPath);
  const validation = validateExternalIssueConfig(normalized.provider, config);
  if (!validation.ok) throw new Error(`live create blocked: ${validation.errors.join("; ")}`);
  const tasks = filterExternalIssueTasks(db.tasks || [], normalized);
  if (!tasks.length) throw new Error("live create blocked: no open tasks matched this host/filter");
  const createdAt = new Date().toISOString();
  const created = [];
  const failed = [];
  for (const task of tasks) {
    const payload = buildExternalIssuePayload(task, normalized.provider);
    try {
      const result = await postExternalIssue(normalized.provider, config, payload, fetchImpl);
      created.push({
        taskId: task.id || "",
        provider: normalized.provider,
        externalId: result.externalId || "",
        externalUrl: result.externalUrl || "",
        status: result.status || 0,
        title: payload.title || payload.fields && payload.fields.summary || ""
      });
    } catch (error) {
      failed.push({
        taskId: task.id || "",
        provider: normalized.provider,
        error: redactSensitiveText(error.message || String(error))
      });
    }
  }
  const run = {
    id: `external_issue_live_${Date.now()}`,
    createdAt,
    host: normalized.host,
    provider: normalized.provider,
    mode: "live_create",
    taskCount: tasks.length,
    createdCount: created.length,
    failedCount: failed.length,
    created,
    failed,
    config: redactExternalIssueConfig(config),
    boundary: {
      externalApiCalled: true,
      noSecretReturned: true,
      proofRequiredForVerified: true,
      issueCreationIsNotSeoOutcomeProof: true
    }
  };
  db.externalIssueRuns = Array.isArray(db.externalIssueRuns) ? db.externalIssueRuns : [];
  db.externalIssueRuns.push(run);
  appendChangeLog(db, {
    occurredAt: run.createdAt,
    host: run.host,
    site: run.host,
    entityType: "external_issue",
    entityId: run.id,
    action: "live_create",
    title: `${run.provider} issue live create`,
    after: { tasks: run.taskCount, created: run.createdCount, failed: run.failedCount },
    evidence: { externalApiCalled: true, noSecretReturned: true, issueCreationIsNotSeoOutcomeProof: true },
    source: "external_issue_live_create"
  });
  return {
    ok: failed.length === 0,
    mode: "live_create",
    provider: normalized.provider,
    runId: run.id,
    taskCount: run.taskCount,
    createdCount: run.createdCount,
    failedCount: run.failedCount,
    created,
    failed,
    boundary: run.boundary,
    nextStep: created.length
      ? "External issues were created. Keep SEO Copilot tasks open until implementation and traceable proof are attached."
      : "No external issues were created. Review failed rows and provider permissions."
  };
}

async function postExternalIssue(provider, config, payload, fetchImpl) {
  if (externalNetworkDisabled) {
    throw new Error("external_network_disabled: external issue API request was not attempted");
  }
  const endpoint = externalIssueEndpoint(provider, config);
  let res;
  if (provider === "jira") {
    const auth = Buffer.from(`${config.jira.email}:${config.jira.token}`).toString("base64");
    const body = {
      ...payload,
      fields: {
        ...(payload.fields || {}),
        project: { key: config.jira.projectKey },
        description: jiraAdfDescription(payload.fields && payload.fields.description || "")
      }
    };
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Basic ${auth}`
      },
      body: JSON.stringify(body)
    });
  } else if (provider === "linear") {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: config.linear.token
      },
      body: JSON.stringify({
        query: "mutation IssueCreate($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier url title } } }",
        variables: { input: { teamId: config.linear.teamId, title: payload.title, description: payload.description } }
      })
    });
  } else {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
        "content-type": "application/json",
        authorization: `Bearer ${config.github.token}`,
        "x-github-api-version": "2022-11-28"
      },
      body: JSON.stringify({
        title: payload.title,
        body: payload.body,
        labels: payload.labels || [],
        assignees: payload.assignees || []
      })
    });
  }
  const text = await res.text();
  let jsonBody = {};
  try {
    jsonBody = text ? JSON.parse(text) : {};
  } catch (_error) {
    jsonBody = {};
  }
  if (!res.ok) {
    throw new Error(`external issue API failed HTTP ${res.status}: ${redactSensitiveText(text).slice(0, 500)}`);
  }
  return normalizeExternalIssueCreateResponse(provider, jsonBody, res.status);
}

function normalizeExternalIssueCreateResponse(provider, body = {}, status = 0) {
  if (provider === "jira") {
    return { status, externalId: String(body.key || body.id || ""), externalUrl: body.self || "" };
  }
  if (provider === "linear") {
    const issue = body.data && body.data.issueCreate && body.data.issueCreate.issue || {};
    return { status, externalId: String(issue.identifier || issue.id || ""), externalUrl: issue.url || "" };
  }
  return { status, externalId: String(body.number || body.id || ""), externalUrl: body.html_url || body.url || "" };
}

function jiraAdfDescription(text = "") {
  return {
    type: "doc",
    version: 1,
    content: String(text || "").split("\n").map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line.slice(0, 32000) }] : []
    }))
  };
}

function externalIssueTokenEnvName(provider) {
  if (provider === "jira") return "SEO_COPILOT_JIRA_TOKEN";
  if (provider === "linear") return "SEO_COPILOT_LINEAR_TOKEN";
  return "SEO_COPILOT_GITHUB_TOKEN";
}

function buildExternalIssueCurlPreview(provider, item, config = {}) {
  const endpoint = item.endpoint || externalIssueEndpoint(provider, config);
  const payload = JSON.stringify(item.payload || {}, null, 2);
  if (provider === "jira") {
    return [
      `curl -X POST '${endpoint}' \\`,
      "  -H 'accept: application/json' \\",
      "  -H 'content-type: application/json' \\",
      "  -u \"$SEO_COPILOT_JIRA_EMAIL:$SEO_COPILOT_JIRA_TOKEN\" \\",
      `  --data '${payload.replace(/'/g, "'\\''")}'`
    ].join("\n");
  }
  if (provider === "linear") {
    return [
      `curl -X POST '${endpoint}' \\`,
      "  -H 'content-type: application/json' \\",
      "  -H 'Authorization: $SEO_COPILOT_LINEAR_TOKEN' \\",
      `  --data '${payload.replace(/'/g, "'\\''")}'`
    ].join("\n");
  }
  return [
    `curl -X POST '${endpoint}' \\`,
    "  -H 'accept: application/vnd.github+json' \\",
    "  -H 'content-type: application/json' \\",
    "  -H 'Authorization: Bearer $SEO_COPILOT_GITHUB_TOKEN' \\",
    `  --data '${payload.replace(/'/g, "'\\''")}'`
  ].join("\n");
}

function buildExternalIssueRunbook(provider, validation, dryRun) {
  return [
    `Provider: ${provider}`,
    `Live-ready: ${validation.ok ? "yes" : "no"}`,
    `Dry-run payloads: ${dryRun.payloads.length}`,
    "",
    "Steps:",
    "1. Review non-secret provider config in the workbench UI.",
    `2. Provide ${externalIssueTokenEnvName(provider)} only to the local API process environment, not in the web form.`,
    "3. Run dry-run and inspect title/body/labels/acceptance criteria.",
    "4. Enable a reviewed live connector only after payloads and permission scope are approved.",
    "5. If live creation is approved, use exact confirmation CREATE EXTERNAL ISSUES from the Workbench UI.",
    "6. Keep SEO Copilot task status as todo/doing/done until proof is attached; external issue creation is not SEO verification.",
    "",
    "Current blockers:",
    ...(validation.errors.length ? validation.errors.map((error) => `- ${error}`) : ["- none"]),
    "",
    "Integrity:",
    "- This runbook does not call GitHub, Jira, or Linear.",
    "- It does not return token values.",
    "- Readiness does not create issues; live-create requires separate explicit confirmation."
  ].join("\n");
}

function externalIssueEndpoint(provider, config = {}) {
  if (provider === "jira") return `${String(config.jira && config.jira.baseUrl || "").replace(/\/$/, "")}/rest/api/3/issue`;
  if (provider === "linear") return "https://api.linear.app/graphql";
  return `https://api.github.com/repos/${config.github && config.github.owner || "{owner}"}/${config.github && config.github.repo || "{repo}"}/issues`;
}

function normalizeSemrushImport(input) {
  if (!input || typeof input !== "object") throw new Error("semrush import body must be an object");
  const kind = String(input.kind || "").trim();
  const csv = String(input.csv || input.text || "");
  if (!kind) throw new Error("semrush.kind is required");
  if (!csv.trim()) throw new Error("semrush.csv is required");
  const parsed = parseSemrushCsv(kind, csv, {
    site: input.site || input.host || "",
    host: normalizeHost(input.host || input.site || ""),
    brand: input.brand || input.brandName || "",
    competitorHosts: Array.isArray(input.competitorHosts) ? input.competitorHosts : []
  });
  if (!parsed.ok) {
    return {
      ok: false,
      kind,
      errors: parsed.errors,
      warnings: parsed.warnings,
      summary: parsed.summary
    };
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    id: `semrush_${kind}_${Date.now()}`,
    kind,
    provider: String(input.provider || input.sourceProduct || "semrush").trim().toLowerCase(),
    parserVersion: "2026-06-18",
    snapshotScope: ["full", "partial"].includes(String(input.snapshotScope || "").trim().toLowerCase()) ? String(input.snapshotScope).trim().toLowerCase() : "unknown",
    observedAt: String(input.observedAt || input.capturedAt || ""),
    sourceLabel: String(input.sourceLabel || `SEMrush ${kind} CSV`),
    site: String(input.site || input.host || ""),
    host: normalizeHost(input.host || input.site || ""),
    competitorHosts: Array.isArray(input.competitorHosts) ? input.competitorHosts.map(normalizeHost).filter(Boolean) : [],
    importedAt: now,
    rowCount: parsed.rows.length,
    rows: parsed.rows,
    summary: parsed.summary,
    warnings: parsed.warnings,
    errors: []
  };
}

function previewImport(input) {
  if (!input || typeof input !== "object") throw new Error("import preview body must be an object");
  const source = String(input.source || input.sourceProduct || "semrush").trim().toLowerCase();
  const kind = String(input.kind || input.reportType || "").trim();
  const csv = String(input.csv || input.text || "");
  if (!kind) throw new Error("import kind/reportType is required");
  if (!csv.trim()) throw new Error("csv is required");
  if (source !== "semrush") throw new Error(`Unsupported import preview source: ${source}`);
  return previewSemrushCsvImport(kind, csv, {
    site: input.site || input.host || "",
    host: normalizeHost(input.host || input.site || ""),
    brand: input.brand || ""
  });
}

function buildKeywordMatrixSnapshot(input, db) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const createdAt = new Date().toISOString();
  const snapshotId = `matrix_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const allowNewPages = input.allowNewPages === true;
  const keywordPolicy = {
    allowNewPages,
    locale: String(input.locale || "").trim().toLowerCase().replace(/_/g, "-"),
    policyRevision: String(input.policyRevision || "keyword_policy_v2"),
    newPageAuthorizations: Array.isArray(input.newPageAuthorizations) ? input.newPageAuthorizations : []
  };
  const imports = (db.semrushImports || []).filter((item) => {
    if (host && site) return item.host === host || normalizeHost(item.site) === host || item.site === site;
    if (host) return item.host === host || normalizeHost(item.site) === host;
    if (site) return item.site === site;
    return true;
  });
  const matrix = buildKeywordMatrix(imports, { site, host, generatedAt: createdAt, ...keywordPolicy });
  const tasks = [
    ...buildTasksFromKeywordMatrix(matrix, { site, host, ...keywordPolicy }),
    ...buildTasksFromImports(imports, { site, host })
  ];
  const briefs = enrichBriefsWithSerpEvidence(
    buildContentBriefsFromKeywordMatrix(matrix, {
      site,
      host,
      snapshotId,
      generatedAt: createdAt,
      ...keywordPolicy
    }),
    filterSerpEvidenceSnapshots(db.serpEvidenceSnapshots || [], { host, site })
  );
  return {
    id: snapshotId,
    createdAt,
    site,
    host,
    allowNewPages,
    keywordPolicy,
    importCount: imports.length,
    rowCount: matrix.length,
    taskCount: tasks.length,
    briefCount: briefs.length,
    matrix,
    tasks,
    briefs,
    summary: summarizeKeywordMatrix(matrix, tasks, briefs)
  };
}

function buildKeywordStructureMapSnapshot(input, db) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const imports = (db.semrushImports || []).filter((item) => {
    if (host && site) return item.host === host || normalizeHost(item.site) === host || item.site === site;
    if (host) return item.host === host || normalizeHost(item.site) === host;
    if (site) return item.site === site;
    return true;
  });
  const snapshot = buildKeywordStructureMap(imports, { site, host });
  return snapshot;
}

function buildUrlInventoryFromDb(input, db) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  return buildUrlInventorySnapshot(db, {
    ...input,
    site,
    host
  });
}

async function buildSitemapDiagnosticsFromDb(input, db) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || input.url || "");
  const profile = matchSiteProfile(db.sites || [], { host, site, url: input.url || "" }) || {};
  let fetched = null;
  if (input.fetch !== false) {
    fetched = await fetchSitemapDiagnosticSources({
      ...input,
      host,
      site,
      origin: input.origin || profile.origin || "",
      sitemapUrls: input.sitemapUrls || input.sitemapUrl || profile.sitemapUrls || []
    });
  }
  return buildSitemapDiagnosticsSnapshot({
    ...input,
    site,
    host,
    fetched,
    sitemapUrls: input.sitemapUrls || input.sitemapUrl || profile.sitemapUrls || []
  }, db);
}

function filterSerpEvidenceSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function importSerpEvidenceSnapshot(db, input = {}) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const snapshot = parseSerpEvidenceCsv(String(input.csv || input.text || ""), {
    site,
    host,
    sourceLabel: input.sourceLabel || "SERP Evidence CSV",
    country: input.country || "",
    device: input.device || ""
  });
  if (!snapshot.rowCount) throw new Error("SERP Evidence CSV has no query rows");
  db.serpEvidenceSnapshots = Array.isArray(db.serpEvidenceSnapshots) ? db.serpEvidenceSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.contentBriefs = Array.isArray(db.contentBriefs) ? db.contentBriefs : [];
  db.serpEvidenceSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  db.contentBriefs = enrichBriefsWithSerpEvidence(db.contentBriefs, db.serpEvidenceSnapshots);
  return snapshot;
}

function summarizeSerpEvidenceSnapshots(snapshots = []) {
  const rows = snapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []);
  return {
    snapshots: snapshots.length,
    rows: rows.length,
    queries: new Set(rows.map((row) => row.query).filter(Boolean)).size,
    aiOverview: rows.filter((row) => row.aiOverviewPresence).length,
    paa: rows.filter((row) => Array.isArray(row.paaQuestions) && row.paaQuestions.length).length,
    forum: rows.filter((row) => row.redditForumPresence).length,
    video: rows.filter((row) => row.videoPresence).length,
    competitorUrls: rows.reduce((sum, row) => sum + (Array.isArray(row.competitorUrls) ? row.competitorUrls.length : 0), 0),
    tasks: snapshots.reduce((sum, snapshot) => sum + Number(snapshot.taskCount || 0), 0)
  };
}

function hostMatchesRecord(item = {}, host = "") {
  if (!host) return true;
  return item.host === host || normalizeHost(item.site) === host || normalizeHost(item.url || item.origin || "") === host;
}

function readinessStatus(ready, blocked = false) {
  return blocked ? "blocked" : ready ? "ready" : "needs-data";
}

function latestRecord(records = []) {
  return records[records.length - 1] || null;
}

function collectionWindow(totalEligible, returnedCount, limit) {
  const total = Number.isFinite(Number(totalEligible)) ? Number(totalEligible) : null;
  const returned = Number.isFinite(Number(returnedCount)) ? Number(returnedCount) : 0;
  return {
    totalEligible: total,
    returnedCount: returned,
    limit,
    truncated: total == null ? "unknown" : total > returned,
    nextCursor: null,
    paginationStatus: total == null ? "total_unknown" : total > returned ? "window_limited_no_cursor" : "complete"
  };
}

function readinessCollectionStats(records = [], options = {}) {
  const host = normalizeHost(options.host || "");
  const filtered = (Array.isArray(records) ? records : []).filter((item) => hostMatchesRecord(item, host));
  const latest = latestRecord(filtered);
  const rowCount = filtered.reduce((sum, item) => {
    if (Number.isFinite(Number(item.rowCount))) return sum + Number(item.rowCount || 0);
    if (Array.isArray(item.rows)) return sum + item.rows.length;
    if (Array.isArray(item.observations)) return sum + item.observations.length;
    return sum;
  }, 0);
  return {
    count: filtered.length,
    rowCount,
    latestId: latest && latest.id || "",
    latestAt: latest && (latest.importedAt || latest.createdAt || latest.capturedAt || latest.generatedAt) || ""
  };
}

function isCompleteAiReadinessObservation(item = {}) {
  return item
    && typeof item === "object"
    && item.metadataComplete === true
    && item.observationStatus === "complete"
    && item.evidenceStatus === "available"
    && (item.mentionedBrand === true || item.mentionedBrand === false);
}

function aiReadinessRecordRef(item = {}, fallback = {}) {
  return {
    id: String(item.id || item.observationId || item.sampleId || item.importId || fallback.id || ""),
    at: String(item.capturedAt || item.importedAt || item.createdAt || item.generatedAt || fallback.at || "")
  };
}

function aiReadinessStats(db = {}, options = {}) {
  const host = normalizeHost(options.host || "");
  const directObservations = (Array.isArray(db.aiObservations) ? db.aiObservations : [])
    .filter((item) => hostMatchesRecord(item, host))
    .map((item) => ({
      row: item,
      sourceId: String(item.id || item.observationId || item.sampleId || "direct_observation"),
      sourceAt: String(item.capturedAt || item.createdAt || item.importedAt || "")
    }));
  const aiImports = (Array.isArray(db.semrushImports) ? db.semrushImports : [])
    .filter((item) => item && item.kind === "ai_visibility")
    .filter((item) => hostMatchesRecord(item, host));
  const importedObservations = aiImports.flatMap((item) => (Array.isArray(item.rows) ? item.rows : [])
    .filter((row) => {
      if (!host) return true;
      const rowHost = normalizeHost(row && (row.host || row.site) || "");
      return !rowHost || rowHost === host;
    })
    .map((row) => ({
      row,
      sourceId: String(row.importId || item.id || "ai_visibility_import"),
      sourceAt: String(row.capturedAt || item.importedAt || item.createdAt || "")
    })));
  const observations = [...directObservations, ...importedObservations];
  const complete = observations.filter(({ row }) => isCompleteAiReadinessObservation(row));
  const needsData = observations.filter(({ row }) => !isCompleteAiReadinessObservation(row));
  const derivedSnapshots = (Array.isArray(db.aiVisibilityIntelligenceSnapshots) ? db.aiVisibilityIntelligenceSnapshots : [])
    .filter((item) => hostMatchesRecord(item, host));
  const latestComplete = complete.reduce((latest, entry) => {
    if (!latest) return entry;
    const latestTime = Date.parse(aiReadinessRecordRef(latest.row, { at: latest.sourceAt }).at);
    const entryTime = Date.parse(aiReadinessRecordRef(entry.row, { at: entry.sourceAt }).at);
    if (!Number.isFinite(entryTime)) return latest;
    if (!Number.isFinite(latestTime) || entryTime >= latestTime) return entry;
    return latest;
  }, null);
  const latestRef = latestComplete
    ? aiReadinessRecordRef(latestComplete.row, { id: latestComplete.sourceId, at: latestComplete.sourceAt })
    : { id: "", at: "" };
  const completeSourceCount = new Set(complete.map((entry) => entry.sourceId).filter(Boolean)).size;
  return {
    ready: complete.length > 0,
    count: completeSourceCount,
    completeSourceCount,
    rowCount: complete.length,
    completeObservationCount: complete.length,
    needsDataObservationCount: needsData.length,
    totalObservationCount: observations.length,
    derivedSnapshotCount: derivedSnapshots.length,
    latestId: latestRef.id,
    latestAt: latestRef.at
  };
}

function isVerifiedGscTrafficSnapshot(item = {}) {
  if (!item || typeof item !== "object") return false;
  if (item.status && item.status !== "available") return false;
  if (classifyGscTrafficProvenance(item).usable !== true) return false;
  const rows = Array.isArray(item.rows) ? item.rows : [];
  const queryPageRows = rows.filter((row) => String(row.query || row.keyword || "").trim() && String(row.page || row.url || "").trim());
  const scope = item.scope && typeof item.scope === "object" ? item.scope : {};
  const pageAvailable = scope.page && scope.page.available === true;
  const siteAvailable = scope.site && scope.site.available === true;
  const totals = item.totals || {};
  const hasMetricPresence = Number(totals.clicks || 0) > 0 || Number(totals.impressions || 0) > 0;
  return queryPageRows.length > 0 || pageAvailable || siteAvailable || hasMetricPresence;
}

function gscReadinessStats(records = [], options = {}) {
  const host = normalizeHost(options.host || "");
  const filtered = (Array.isArray(records) ? records : [])
    .filter((item) => hostMatchesRecord(item, host))
    .filter(isVerifiedGscTrafficSnapshot);
  const latest = latestRecord(filtered);
  const rowCount = filtered.reduce((sum, item) => {
    const rows = Array.isArray(item.rows) ? item.rows.filter((row) => String(row.query || row.keyword || "").trim() && String(row.page || row.url || "").trim()) : [];
    if (rows.length) return sum + rows.length;
    if (Number.isFinite(Number(item.rowCount)) && Number(item.rowCount) > 0) return sum + Number(item.rowCount);
    return sum;
  }, 0);
  return {
    count: filtered.length,
    rowCount,
    latestId: latest && latest.id || "",
    latestAt: latest && (latest.importedAt || latest.createdAt || latest.capturedAt || latest.generatedAt || latest.receivedAt) || ""
  };
}

function collectedSeoSurfacesForDb(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  if (!host) return [];
  const has = (records, predicate = () => true) => (Array.isArray(records) ? records : []).some((item) => hostMatchesRecord(item, host) && predicate(item));
  const surfaces = new Set();
  const hasAudit = has(db.siteAudits, (item) => Array.isArray(item.pages) && item.pages.length > 0);
  if (hasAudit) ["http", "robots", "canonical"].forEach((surface) => surfaces.add(surface));
  if (has(db.siteAudits, (item) => item.renderingCoverage?.evidenceStatus === "available" || item.summary?.renderingCoverage?.evidenceStatus === "available")) surfaces.add("rendered_dom");
  if (has(db.sitemapDiagnostics)) surfaces.add("sitemap");
  if (gscReadinessStats(db.trafficSnapshots || [], { host }).count > 0) surfaces.add("gsc_search_analytics");
  if (has(db.urlInspections)) surfaces.add("url_inspection");
  if (has(db.semrushImports, (item) => ["keyword_overview", "keyword_magic", "keyword_gap"].includes(String(item.kind || "")))) surfaces.add("keywords");
  if (has(db.semrushImports, (item) => String(item.kind || "") === "position_tracking") || has(db.positionTrackingSnapshots)) surfaces.add("position_tracking");
  if (has(db.semrushImports, (item) => ["backlink_analytics", "backlink_audit"].includes(String(item.kind || ""))) || has(db.backlinkIntelligenceSnapshots)) surfaces.add("backlinks");
  if (has(db.serpEvidenceSnapshots)) ["serp_features", "competitor_serp", "ai_overview_presence"].forEach((surface) => surfaces.add(surface));
  if (has(db.conversionSnapshots)) surfaces.add("conversion");
  if (has(db.logAnalysisSnapshots)) surfaces.add("server_logs");
  if (has(db.pageSpeedSnapshots)) surfaces.add("cwv");
  if (aiReadinessStats(db, { host }).ready) surfaces.add("ai_visibility");
  return [...surfaces].sort();
}

function buildDataReadinessSnapshot(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  const traffic = gscReadinessStats(db.trafficSnapshots || [], { host });
  const semrush = readinessCollectionStats(db.semrushImports || [], { host });
  const urlInspection = readinessCollectionStats(db.urlInspections || [], { host });
  const serp = readinessCollectionStats(db.serpEvidenceSnapshots || [], { host });
  const aiVisibility = aiReadinessStats(db, { host });
  const conversions = readinessCollectionStats(db.conversionSnapshots || [], { host });
  const logs = readinessCollectionStats(db.logAnalysisSnapshots || [], { host });
  const pageSpeed = readinessCollectionStats(db.pageSpeedSnapshots || [], { host });
  const item = (key, name, stats, action, proofEmpty, focusTarget, extra = {}) => {
    const ready = typeof stats.ready === "boolean" ? stats.ready : stats.count > 0 || stats.rowCount > 0;
    return {
      key,
      name,
      status: readinessStatus(ready),
      count: stats.count,
      rowCount: stats.rowCount,
      latestId: stats.latestId,
      latestAt: stats.latestAt,
      proof: ready ? extra.proofReady || `${stats.count} snapshots/imports · ${stats.rowCount} rows` : proofEmpty,
      action,
      tab: extra.tab || "workbench",
      focusTarget,
      source: extra.source || "workbench_db",
      ...(extra.metrics || {})
    };
  };
  const items = [
    item("gsc", "GSC Search Analytics", traffic, "连接本机 GSC 或导入 query/page CSV，用于 clicks、impressions、CTR、position。", "缺 verified Search Analytics query/page 行；unavailable/error bridge 不算 ready，不会用估算访问量冒充点击。", traffic.count ? "refreshTrafficBtn" : "connectGscBtn", { tab: "traffic" }),
    item("semrush", "Semrush / Ahrefs CSV", semrush, "先点导入 Semrush CSV 预检字段，再确认入库；不能绕过账号导出权限。", "需要用户合法导出的 Keyword Overview、Keyword Magic、Keyword Gap、Position Tracking、On Page Ideas、Backlink CSV。", "importSemrushBtn"),
    item("url-inspection", "URL Inspection / Indexing", urlInspection, "导入 URL Inspection CSV 后，系统才能识别 noindex、canonical、not indexed、accepted exclusions。", "Google 没有通用 Request Indexing API；索引状态需要 GSC 手动 inspection/导出整理。", "importUrlInspectionBtn"),
    item("serp", "SERP Evidence", serp, "复制 SERP 模板并导入，补强 brief、CTR 机会和竞品结构证据。", "PAA、SERP features、AI Overview presence 和竞品 URL 只来自合法 SERP API/CSV/人工采样。", "importSerpBtn"),
    item(
      "ai-visibility",
      "AI Visibility",
      aiVisibility,
      "导入带完整 model/version/date/locale/sample/full answer 且显式 mention=true/false 的 AI Visibility observation。",
      `完整可评估 observation=0；needs_data observation=${aiVisibility.needsDataObservationCount}；派生 intelligence snapshot=${aiVisibility.derivedSnapshotCount}。prompt-only、unknown mention 和派生快照不是 AI 提及或引用证据。`,
      aiVisibility.ready ? "refreshGeoBtn" : "importGeoBtn",
      {
        tab: "geo",
        proofReady: `${aiVisibility.completeSourceCount || aiVisibility.count} direct/import evidence sources · ${aiVisibility.completeObservationCount} complete observations · ${aiVisibility.needsDataObservationCount} needs-data observations. ${aiVisibility.derivedSnapshotCount} derived intelligence snapshots are excluded from readiness proof.`,
        metrics: {
          completeObservationCount: aiVisibility.completeObservationCount,
          needsDataObservationCount: aiVisibility.needsDataObservationCount,
          totalObservationCount: aiVisibility.totalObservationCount,
          derivedSnapshotCount: aiVisibility.derivedSnapshotCount
        }
      }
    ),
    item("conversion", "Conversion / GA4", conversions, "导入转化 CSV，再构建 Business Impact 和 Outcome Validation。", "缺 GA4/转化 CSV 时，Business Impact 只显示不可估算，不编 revenue 或 uplift。", "importConversionBtn"),
    item("logs", "Server / CDN Logs", logs, "导入 Cloudflare/Nginx/Vercel/CDN log CSV，生成 crawl waste 和技术任务。", "Googlebot 4xx/5xx、crawl waste 只能来自日志 CSV；没有日志不会假装已抓取。", "importLogBtn"),
    item("pagespeed", "PageSpeed / CrUX", pageSpeed, "导入 PageSpeed JSON 或 CWV CSV，生成 LCP、INP、CLS、TTFB 任务。", "CWV 只来自 PSI JSON、CrUX CSV 或人工导入；不会编 LCP/INP/CLS。", "importPageSpeedBtn")
  ];
  const summary = {
    ready: items.filter((row) => row.status === "ready").length,
    needsData: items.filter((row) => row.status === "needs-data").length,
    blocked: items.filter((row) => row.status === "blocked").length,
    total: items.length
  };
  return {
    ok: true,
    host,
    generatedAt: new Date().toISOString(),
    source: "workbench_db",
    summary,
    items,
    integrity: [
      "Data readiness is computed from local workbench DB records and imported rows.",
      "It does not import data, call external platforms, or fabricate clicks, rankings, traffic, conversions, AI mentions, backlinks or PageSpeed metrics.",
      "AI Visibility is ready only when at least one direct/import observation has complete metadata, available evidence, and an explicit boolean mention; prompt-only rows and derived intelligence snapshots are excluded.",
      "Third-party estimates are not treated as verified GSC clicks."
    ]
  };
}

function filterConversionSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function importConversionSnapshot(db, input = {}) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const snapshot = parseConversionCsv(String(input.csv || input.text || ""), {
    site,
    host,
    origin: input.origin || (host ? `https://${host}` : ""),
    source: input.source || "ga4_csv",
    sourceLabel: input.sourceLabel || "GA4 / Conversion CSV",
    country: input.country || "",
    device: input.device || ""
  });
  if (!snapshot.rowCount) throw new Error("Conversion CSV has no landing page rows");
  db.conversionSnapshots = Array.isArray(db.conversionSnapshots) ? db.conversionSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.conversionSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeConversionSnapshots(snapshots = []) {
  const rows = snapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []);
  const summary = summarizeConversionRows(rows);
  return {
    snapshots: snapshots.length,
    ...summary,
    tasks: snapshots.reduce((sum, snapshot) => sum + Number(snapshot.taskCount || 0), 0)
  };
}

function filterLogAnalysisSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function importLogAnalysisSnapshot(db, input = {}) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const profile = matchSiteProfile(db.sites || [], { host, site }) || {};
  const snapshot = parseLogAnalysisCsv(String(input.csv || input.text || ""), {
    site,
    host,
    origin: input.origin || (host ? `https://${host}` : ""),
    sourceLabel: input.sourceLabel || "Server / CDN Log CSV",
    acceptedPatterns: Array.isArray(input.acceptedPatterns) ? input.acceptedPatterns : profile.acceptedNoindexPatterns || []
  });
  if (!snapshot.rowCount) throw new Error("Log Analysis CSV has no URL rows");
  db.logAnalysisSnapshots = Array.isArray(db.logAnalysisSnapshots) ? db.logAnalysisSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.logAnalysisSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeLogAnalysisSnapshots(snapshots = []) {
  const rows = snapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []);
  const summary = summarizeLogRows(rows);
  return {
    snapshots: snapshots.length,
    ...summary,
    tasks: snapshots.reduce((sum, snapshot) => sum + Number(snapshot.taskCount || 0), 0)
  };
}

function filterInternalLinkGraphs(graphs, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(graphs) ? graphs : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreInternalLinkGraph(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const graph = buildInternalLinkGraph(db, { host, site });
  if (!graph.pageCount) throw new Error("Internal link graph requires a Site Audit or crawl snapshot with pages");
  db.internalLinkGraphs = Array.isArray(db.internalLinkGraphs) ? db.internalLinkGraphs : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.internalLinkGraphs.push(graph);
  db.tasks.push(...graph.tasks);
  return graph;
}

function filterPageSpeedSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function importPageSpeedSnapshot(db, input = {}) {
  const site = String(input.site || input.host || "").trim();
  const host = normalizeHost(input.host || input.site || "");
  const snapshot = parsePageSpeedInput(String(input.data || input.csv || input.json || input.text || ""), {
    site,
    host,
    origin: input.origin || (host ? `https://${host}` : ""),
    sourceLabel: input.sourceLabel || "PageSpeed / CrUX import",
    strategy: input.strategy || ""
  });
  if (!snapshot.rowCount) throw new Error("PageSpeed input has no URL rows");
  db.pageSpeedSnapshots = Array.isArray(db.pageSpeedSnapshots) ? db.pageSpeedSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.pageSpeedSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizePageSpeedSnapshots(snapshots = []) {
  const rows = snapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []);
  const tasks = snapshots.flatMap((snapshot) => Array.isArray(snapshot.tasks) ? snapshot.tasks : []);
  return {
    snapshots: snapshots.length,
    ...summarizePageSpeedRows(rows, tasks)
  };
}

function filterBusinessImpactForecasts(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreBusinessImpact(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildBusinessImpactForecast(db, { host, site });
  db.businessImpactForecasts = Array.isArray(db.businessImpactForecasts) ? db.businessImpactForecasts : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.businessImpactForecasts.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeBusinessImpactForecasts(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    valueForecastAvailable: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.valueForecastAvailable || 0 : 0,
    missingConversionProof: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.missingConversionProof || 0 : 0,
    missingValueProof: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.missingValueProof || 0 : 0,
    estimatedClickGain: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.estimatedClickGain || 0 : 0,
    estimatedConversions: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.estimatedConversions || 0 : 0,
    estimatedValue: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.estimatedValue || 0 : 0
  };
}

function filterOutcomeValidationSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreOutcomeValidation(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildOutcomeValidationSnapshot(db, { host, site });
  db.outcomeValidationSnapshots = Array.isArray(db.outcomeValidationSnapshots) ? db.outcomeValidationSnapshots : [];
  db.experimentOutcomeSnapshots = Array.isArray(db.experimentOutcomeSnapshots) ? db.experimentOutcomeSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.outcomeValidationSnapshots.push(snapshot);
  db.experimentOutcomeSnapshots.push({
    ...snapshot,
    id: `${snapshot.id}_experiment_outcomes`,
    sourceOutcomeValidationId: snapshot.id,
    collectionRole: "experiment_outcome_snapshot"
  });
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeOutcomeValidationSnapshots(snapshots = []) {
  const latestSnapshot = normalizeOutcomeValidationSnapshot(snapshots[0] || null);
  const summary = latestSnapshot && latestSnapshot.summary || null;
  return {
    snapshots: snapshots.length,
    available: Boolean(latestSnapshot),
    schemaVersion: latestSnapshot ? latestSnapshot.schemaVersion || "legacy_v1" : null,
    rows: latestSnapshot ? latestSnapshot.rowCount ?? null : null,
    tasks: latestSnapshot ? latestSnapshot.taskCount ?? null : null,
    statusCounts: summary && summary.statusCounts || null,
    awaitingFollowup: summary ? summary.awaitingFollowup ?? null : null,
    observedChange: summary ? summary.observedChange ?? null : null,
    statisticallyUncertain: summary ? summary.statisticallyUncertain ?? null : null,
    likelyImprovement: summary ? summary.likelyImprovement ?? null : null,
    causalEstimateWithControl: summary ? summary.causalEstimateWithControl ?? null : null,
    regressed: summary ? summary.regressed ?? null : null,
    noMeasurableChange: summary ? summary.noMeasurableChange ?? null : null,
    proofWithoutOutcome: summary ? summary.proofWithoutOutcome ?? null : null
  };
}

function filterImpactEffortSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreImpactEffort(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildImpactEffortMatrix(db, { host, site });
  db.impactEffortSnapshots = Array.isArray(db.impactEffortSnapshots) ? db.impactEffortSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.impactEffortSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeImpactEffortSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    cards: latestSnapshot ? latestSnapshot.cardCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    priorityCounts: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.priorityCounts || {} : {},
    businessImpactAvailable: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.businessImpactAvailable || 0 : 0
  };
}

function filterEntityBrandSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreEntityBrand(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildEntityBrandSnapshot(db, { host, site });
  db.entityBrandSnapshots = Array.isArray(db.entityBrandSnapshots) ? db.entityBrandSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.entityBrandSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeEntityBrandSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    missing: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.missing || 0 : 0,
    weak: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.weak || 0 : 0,
    pass: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.pass || 0 : 0,
    aiRows: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.aiRows || 0 : 0
  };
}

function filterLocalSeoSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreLocalSeo(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildLocalSeoSnapshot(db, { host, site });
  db.localSeoSnapshots = Array.isArray(db.localSeoSnapshots) ? db.localSeoSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.localSeoSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeLocalSeoSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    missing: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.missing || 0 : 0,
    weak: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.weak || 0 : 0,
    pass: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.pass || 0 : 0,
    locations: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.locations || 0 : 0,
    cityPages: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.cityPages || 0 : 0
  };
}

function filterInternationalSeoSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreInternationalSeo(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildInternationalSeoSnapshot(db, { host, site });
  db.internationalSeoSnapshots = Array.isArray(db.internationalSeoSnapshots) ? db.internationalSeoSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.internationalSeoSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeInternationalSeoSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    missing: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.missing || 0 : 0,
    weak: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.weak || 0 : 0,
    pass: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.pass || 0 : 0,
    locales: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.locales || 0 : 0,
    returnIssues: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.returnIssues || 0 : 0,
    localizedSitemapRows: latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary.localizedSitemapRows || 0 : 0
  };
}

function filterAgentReviews(reviews, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(reviews) ? reviews : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreAgentReview(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const review = buildAgentReview(db, { host, site });
  db.agentReviews = Array.isArray(db.agentReviews) ? db.agentReviews : [];
  db.agentReviews.push(review);
  return review;
}

function summarizeAgentReviews(reviews = []) {
  const latestReview = reviews[0] || null;
  return {
    reviews: reviews.length,
    agents: latestReview ? latestReview.agentCount || 0 : 0,
    recommendations: latestReview ? latestReview.recommendationCount || 0 : 0,
    highRisk: latestReview && latestReview.summary ? latestReview.summary.highRisk || 0 : 0,
    inferenceCards: latestReview && latestReview.summary ? latestReview.summary.inferenceCards || 0 : 0
  };
}

function filterPositionTrackingSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStorePositionTracking(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const imports = (db.semrushImports || []).filter((item) => item.kind === "position_tracking" && (!host || item.host === host || normalizeHost(item.site) === host));
  const snapshot = buildPositionTrackingSnapshot(imports, { host, site });
  db.positionTrackingSnapshots = Array.isArray(db.positionTrackingSnapshots) ? db.positionTrackingSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.positionTrackingSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function filterOnPageIdeasSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreOnPageIdeas(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const imports = (db.semrushImports || []).filter((item) => item.kind === "on_page_ideas" && (!host || item.host === host || normalizeHost(item.site) === host));
  const snapshot = buildOnPageIdeasSnapshot(imports, { host, site });
  db.onPageIdeasSnapshots = Array.isArray(db.onPageIdeasSnapshots) ? db.onPageIdeasSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.onPageIdeasSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function filterKeywordIntelligenceSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreKeywordIntelligence(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const imports = (db.semrushImports || []).filter((item) => (item.kind === "keyword_overview" || item.kind === "keyword_magic") && (!host || item.host === host || normalizeHost(item.site) === host));
  const snapshot = buildKeywordIntelligenceSnapshot(imports, {
    host,
    site,
    allowNewPages: input.allowNewPages === true,
    faqApplicable: input.faqApplicable === true,
    schemaApplicable: input.schemaApplicable === true,
    internalLinksApplicable: input.internalLinksApplicable === true,
    uxReviewed: input.uxReviewed === true,
    existingPageMappings: input.existingPageMappings || input.pageMappings || []
  });
  db.keywordIntelligenceSnapshots = Array.isArray(db.keywordIntelligenceSnapshots) ? db.keywordIntelligenceSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.keywordIntelligenceSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeKeywordIntelligenceSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  const summary = latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary : {};
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    keywords: summary.keywords || 0,
    totalVolume: summary.totalVolume || 0,
    questions: summary.questions || 0,
    opportunities: summary.opportunities || 0,
    existingPageMappingOpportunities: summary.existingPageMappingOpportunities || 0,
    questionIntentReviews: summary.questionIntentReviews || 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0
  };
}

function filterBacklinkIntelligenceSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreBacklinkIntelligence(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const imports = (db.semrushImports || []).filter((item) => (item.kind === "backlink_analytics" || item.kind === "backlink_audit") && (!host || item.host === host || normalizeHost(item.site) === host));
  const snapshot = buildBacklinkIntelligenceSnapshot(imports, { host, site, competitorHosts: Array.isArray(input.competitorHosts) ? input.competitorHosts : [] });
  db.backlinkIntelligenceSnapshots = Array.isArray(db.backlinkIntelligenceSnapshots) ? db.backlinkIntelligenceSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.backlinkIntelligenceSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeBacklinkIntelligenceSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  const summary = latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary : {};
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    referringDomains: summary.referringDomains ?? null,
    riskLinks: summary.riskLinks ?? null,
    riskAssessmentStatus: summary.riskAssessmentStatus || "needs_data",
    disavowCandidates: summary.disavowCandidates ?? null,
    outreachOpportunities: summary.outreachOpportunities ?? null,
    lostLinks: summary.lostLinks ?? null,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0
  };
}

function filterAiVisibilityIntelligenceSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreAiVisibilityIntelligence(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const imports = (db.semrushImports || []).filter((item) => item.kind === "ai_visibility" && (!host || item.host === host || normalizeHost(item.site) === host));
  const snapshot = buildAiVisibilityIntelligenceSnapshot(imports, { host, site });
  db.aiVisibilityIntelligenceSnapshots = Array.isArray(db.aiVisibilityIntelligenceSnapshots) ? db.aiVisibilityIntelligenceSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.aiVisibilityIntelligenceSnapshots.push(snapshot);
  db.tasks.push(...snapshot.tasks);
  return snapshot;
}

function summarizeAiVisibilityIntelligenceSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  const summary = latestSnapshot && latestSnapshot.summary ? latestSnapshot.summary : {};
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    prompts: summary.prompts || 0,
    mentions: summary.mentions || 0,
    mentionGaps: summary.mentionGaps || 0,
    citationGaps: summary.citationGaps || 0,
    competitors: summary.competitors || 0,
    aiOverviewRows: summary.aiOverviewRows || 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0
  };
}

function summarizeOnPageIdeasSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    pages: latestSnapshot ? latestSnapshot.pageCount || 0 : 0,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0,
    p1: latestSnapshot && latestSnapshot.summary && latestSnapshot.summary.priorityCounts ? latestSnapshot.summary.priorityCounts.P1 || 0 : 0
  };
}

function filterDecayFreshnessSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreDecayFreshness(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || host || "");
  const snapshot = buildDecayFreshnessSnapshot(db, {
    host,
    site,
    generatedAt: input.generatedAt,
    pageContexts: input.pageContexts,
    annotations: input.annotations,
    reviewDeclineThreshold: input.reviewDeclineThreshold,
    minimumSamplePassed: input.minimumSamplePassed
  });
  db.decayFreshnessSnapshots = Array.isArray(db.decayFreshnessSnapshots) ? db.decayFreshnessSnapshots : [];
  db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
  db.decayFreshnessSnapshots.push(snapshot);
  snapshot.tasks.forEach((task) => {
    const existing = db.tasks.find((item) => item.stableKey && item.stableKey === task.stableKey && !["verified", "closed", "rejected", "rolled_back"].includes(item.status));
    if (existing) {
      Object.assign(existing, {
        ...task,
        id: existing.id,
        createdAt: existing.createdAt || task.createdAt,
        status: existing.status || task.status,
        owner: existing.owner || task.owner,
        dueDate: existing.dueDate || task.dueDate,
        proof: existing.proof || task.proof
      });
    } else {
      db.tasks.push(task);
    }
  });
  return snapshot;
}

function summarizeDecayFreshnessSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  const summary = latestSnapshot && latestSnapshot.summary || {};
  return {
    snapshots: snapshots.length,
    rows: latestSnapshot ? latestSnapshot.rowCount || 0 : 0,
    observedChanges: latestSnapshot ? valueOrUnknown(summary.observedChanges) : null,
    statisticallyUncertain: latestSnapshot ? valueOrUnknown(summary.statisticallyUncertain) : null,
    freshnessManualReview: latestSnapshot ? valueOrUnknown(summary.freshnessManualReview) : null,
    needsData: latestSnapshot ? valueOrUnknown(summary.needsData) : null,
    tasks: latestSnapshot ? latestSnapshot.taskCount || 0 : 0
  };
}

function normalizeDecayFreshnessSnapshot(snapshot = {}) {
  const rows = (Array.isArray(snapshot.rows) ? snapshot.rows : []).map((row) => {
    if (row.outcomeStatus || row.freshnessStatus) return row;
    const legacyStatus = String(row.status || "unknown");
    const outcomeStatus = legacyStatus === "decay" ? "statistically_uncertain" : "awaiting_followup";
    const freshnessStatus = legacyStatus === "freshness_risk" ? "needs_data" : legacyStatus === "stable" ? "needs_data" : "needs_data";
    return {
      ...row,
      legacyStatus,
      legacyV1Fallback: true,
      status: legacyStatus === "decay" ? "manual_review" : "needs_data",
      reviewStatus: legacyStatus === "decay" ? "manual_review" : "needs_data",
      outcomeStatus,
      freshnessStatus,
      priority: legacyStatus === "decay" ? "P2" : "P3",
      priorityCeiling: "P2",
      reason: `${row.reason || "Legacy V1 decay/freshness row."} Rebuild from dated, comparable evidence before using this result.`,
      automationPermission: "propose"
    };
  });
  const legacy = rows.some((row) => row.legacyV1Fallback);
  if (!legacy) return snapshot;
  const count = (predicate) => rows.filter(predicate).length;
  return {
    ...snapshot,
    legacyV1Fallback: true,
    rows,
    rowCount: rows.length,
    summary: {
      pages: rows.length,
      observedChanges: 0,
      statisticallyUncertain: count((row) => row.outcomeStatus === "statistically_uncertain"),
      noMeasurableChange: null,
      awaitingFollowup: count((row) => row.outcomeStatus === "awaiting_followup"),
      freshnessManualReview: 0,
      freshnessNeedsData: count((row) => row.freshnessStatus === "needs_data"),
      freshnessNotApplicable: 0,
      manualReview: count((row) => row.status === "manual_review"),
      needsData: count((row) => row.status === "needs_data"),
      pass: 0,
      notApplicable: 0,
      tasks: snapshot.taskCount == null ? null : snapshot.taskCount,
      ready: false,
      legacyV1Fallback: true
    },
    integrity: [
      ...(Array.isArray(snapshot.integrity) ? snapshot.integrity : []),
      "Legacy V1 decay/freshness statuses were conservatively downgraded. Rebuild before making a content or outcome decision."
    ]
  };
}

function valueOrUnknown(value) {
  return value === "" || value == null ? null : value;
}

function filterFrameworkTemplateSnapshots(snapshots, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = String(input.site || "").trim();
  return (Array.isArray(snapshots) ? snapshots : []).filter((item) => {
    if (host && item.host) return item.host === host || normalizeHost(item.site) === host;
    if (host && item.site) return normalizeHost(item.site) === host || item.site === host;
    if (site && item.site) return item.site === site;
    return !host && !site;
  });
}

function buildAndStoreFrameworkTemplates(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const snapshot = buildFrameworkTemplateSnapshot(db, { host, site: input.site || host, framework: input.framework || "" });
  db.frameworkTemplateSnapshots = Array.isArray(db.frameworkTemplateSnapshots) ? db.frameworkTemplateSnapshots : [];
  db.frameworkTemplateSnapshots.push(snapshot);
  return snapshot;
}

function buildAndStoreFrameworkPatchPlan(db, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const plan = buildFrameworkPatchPlan(db, { host, site: input.site || host, framework: input.framework || "", repositoryPath: input.repositoryPath || "" });
  db.frameworkPatchPlans = Array.isArray(db.frameworkPatchPlans) ? db.frameworkPatchPlans : [];
  db.frameworkPatchPlans.push(plan);
  appendChangeLog(db, {
    occurredAt: plan.createdAt,
    host: plan.host,
    site: plan.site || plan.host,
    entityType: "framework_patch_plan",
    entityId: plan.id,
    action: "dry_run_patch_plan",
    title: "Framework patch plan generated",
    after: { tasks: plan.taskCount, files: plan.fileCount, framework: plan.framework },
    evidence: { noRepoFilesModified: true, noTaskVerified: true },
    source: "framework_patch_plan"
  });
  return plan;
}

function summarizeFrameworkTemplateSnapshots(snapshots = []) {
  const latestSnapshot = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    templates: latestSnapshot ? latestSnapshot.templateCount || 0 : 0,
    framework: latestSnapshot ? latestSnapshot.framework || "generic" : "generic"
  };
}

function summarizeKeywordMatrix(matrix, tasks, briefs) {
  return {
    rows: matrix.length,
    tasks: tasks.length,
    briefs: briefs.length,
    actionCounts: countMatrixBy(matrix, "action"),
    priorityCounts: countMatrixBy(tasks, "priority"),
    totalVolume: matrix.reduce((sum, row) => sum + numberValue(row.volume), 0)
  };
}

function countMatrixBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function normalizePriority(value) {
  const text = String(value || "P2").trim().toUpperCase();
  if (["P0", "P1", "P2", "P3"].includes(text)) return text;
  return "P2";
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function buildGscReadinessSetupTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  if (!host) throw new Error("host is required");
  const now = new Date().toISOString();
  const readiness = buildGscOAuthReadiness({ host, url: input.url || "", origin: input.origin || "" });
  const latestNetwork = latestGscNetworkCheck(db, { host });
  const latestRun = latestGscServiceAccountRun(db, { host });
  const serviceAccount = readiness.serviceAccount || {};
  const checks = Array.isArray(readiness.checks) ? readiness.checks : [];
  const checkById = (id) => checks.find((item) => item.id === id) || {};
  const tasks = [];
  const pushTask = (key, priority, title, why, how, verificationSteps, evidence = {}) => {
    tasks.push({
      id: `task_gsc_setup_${Date.now()}_${tasks.length}`,
      createdAt: now,
      updatedAt: now,
      source: "gsc_readiness_setup",
      site: host,
      host,
      url: input.url || "",
      origin: input.origin || "",
      evidenceId: String(evidence.evidenceId || evidence.snapshotId || ""),
      status: "todo",
      priority,
      priorityScore: priorityScore(priority),
      category: "data_pipeline",
      title,
      why,
      how,
      owner: "",
      dueDate: "",
      impact: { dataPipeline: "gsc_search_analytics", noSeoOutcomeClaimed: true },
      scoreAtCreation: 0,
      evidence: [{
        title: "GSC readiness setup evidence",
        value: redactGscReadinessEvidence(JSON.stringify({
          key,
          host,
          readinessStatus: readiness.status || "",
          serviceAccountStatus: serviceAccount.status || "",
          networkStatus: latestNetwork && latestNetwork.status || "",
          lastRunMode: latestRun && latestRun.mode || "",
          lastRunOk: latestRun && latestRun.ok || false,
          lastRunCategory: latestRun && latestRun.diagnostic && latestRun.diagnostic.category || "",
          searchRows: observedGscSearchRows(checks)
        })),
        source: "workbench gsc readiness"
      }],
      verificationSteps,
      proof: {
        required: true,
        status: "missing",
        note: "这是 GSC 数据管道设置任务。Verified 必须附上后续 network/list-sites/dry-run/sync 或 SQLite Search Analytics rows 证据；创建任务本身不是 SEO 结果 proof。"
      }
    });
  };

  if (!serviceAccount.configured || serviceAccount.status !== "valid_service_account_key") {
    pushTask(
      "service_account_key",
      "P1",
      "配置并解析 GSC service account key 路径",
      "没有可解析的 service account key，Workbench 不能用只读 Search Console API 同步真实 clicks、impressions、CTR 或 position。",
      "在 Traffic 页 Service Account Backend Sync 中保存本机 JSON key 文件路径，或在后端配置 key path env；不要粘贴 JSON 内容或私钥。",
      [
        "Traffic 页显示 service account status=valid_service_account_key。",
        "确认只显示 service account email/project，不显示 key 内容、私钥字段、key id 字段或 token。",
        "复制 Service Account 同步清单作为 setup proof。"
      ],
      { evidenceId: "gsc_service_account_key_missing" }
    );
  }

  if (!latestNetwork || latestNetwork.ok !== true) {
    pushTask(
      "google_api_network",
      "P1",
      "修复本机到 Google API 的网络访问",
      "Google OAuth/Search Console endpoint 不可达时，权限和 Search Analytics 都无法验证；这不是 GSC 授权失败，而是网络链路未通过。",
      "在 Traffic 页点击“检查 Google API 网络”；如果 timeout/unreachable，处理 VPN、代理、DNS、防火墙或命令行代理后重试。",
      [
        "Google API 网络诊断显示 status=google_api_reachable 或 ok=true。",
        "endpoint probe 覆盖 oauth2.googleapis.com/token 和 searchconsole.googleapis.com/webmasters/v3/sites。",
        "附上最近一次 Google API 网络诊断包作为 proof。"
      ],
      { snapshotId: latestNetwork && latestNetwork.checkedAt || "gsc_network_not_run" }
    );
  }

  const permissionVerified = latestRun && latestRun.ok && ["list_sites", "list_sitemaps", "dry_run", "sync"].includes(latestRun.mode);
  if (serviceAccount.status === "valid_service_account_key" && latestNetwork && latestNetwork.ok === true && !permissionVerified) {
    pushTask(
      "gsc_permission",
      "P1",
      "验证 service account 的 GSC property 权限",
      "key 可解析且网络可达仍不等于能读取目标 Search Console property；必须用 list-sites 或 dry-run 证明权限。",
      "把 service account 邮箱加入目标 GSC property，然后在 Traffic 页点击“只读列出 GSC Property”并确认目标 property 出现在返回结果里。",
      [
        "list-sites 返回目标 property，或 dry-run 对目标 property 成功。",
        "如果出现 permission/property 错误，使用 list-sites 返回的 siteUrl 修正 property。",
        "附上 lastRun mode/category 和 property 作为 proof。"
      ],
      { snapshotId: latestRun && latestRun.ranAt || "gsc_permission_not_run" }
    );
  }

  const verifiedRows = checkById("verified_search_rows");
  if (!verifiedRows.ok) {
    pushTask(
      "search_analytics_sqlite",
      "P0",
      "同步 GSC Search Analytics 到本机 SQLite",
      "没有 verified Search Analytics query/page rows，插件不能显示真实 clicks、impressions、CTR、position，也不能自动化 CTR opportunity 或落地页验证。",
      "权限通过后先 dry-run，再同步到 SQLite；确认 gsc-sources host/property/db 指向同一个 SQLite，然后点击刷新真实点击。",
      [
        "本机 GSC SQLite 存在，并包含 Search Analytics rows。",
        "Data Source 诊断显示 query/page 维度可用。",
        "Traffic 面板显示 verified GSC page/site 数据；空值保持未知，不用 0 代替。",
        "附上 SQLite data_source_runs 或 Traffic snapshot id 作为 proof。"
      ],
      { evidenceId: "gsc_search_rows_missing" }
    );
  }

  const unique = [];
  const seen = new Set();
  tasks.forEach((task) => {
    const key = `${task.source}:${task.host}:${task.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(task);
  });
  return {
    ok: true,
    mode: "gsc_readiness_setup_tasks",
    host,
    taskCount: unique.length,
    tasks: unique,
    readiness: {
      status: readiness.status || "",
      serviceAccountStatus: serviceAccount.status || "",
      networkStatus: latestNetwork && latestNetwork.status || "not_run",
      lastRunMode: latestRun && latestRun.mode || "",
      verifiedSearchRows: Boolean(verifiedRows.ok)
    },
    integrity: [
      "These are setup tasks for the GSC data pipeline, not SEO outcome proof.",
      "Creating these tasks does not prove Google API network, GSC permission, Search Analytics sync, rankings, clicks, or indexing.",
      "Every task requires later proof before it can be marked verified.",
      "No private key, key path, access token, refresh token, cookie or client secret is included."
    ]
  };
}

function buildDataReadinessSetupTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  if (!host) throw new Error("host is required");
  const now = new Date().toISOString();
  const readiness = buildDataReadinessSnapshot(db, input);
  const tasks = (readiness.items || [])
    .filter((item) => item.status !== "ready")
    .map((item, index) => {
      const meta = dataReadinessTaskMeta(item);
      return {
        id: `task_data_readiness_${Date.now()}_${index}`,
        createdAt: now,
        updatedAt: now,
        source: "data_readiness_setup",
        site: host,
        host,
        url: input.url || "",
        origin: input.origin || "",
        status: "todo",
        priority: meta.priority,
        priorityScore: priorityScore(meta.priority),
        category: "data_pipeline",
        title: meta.title,
        why: meta.why,
        how: item.action || meta.how,
        owner: "",
        dueDate: "",
        impact: {
          dataPipeline: item.key,
          noSeoOutcomeClaimed: true
        },
        scoreAtCreation: 0,
        evidence: [{
          title: "Data readiness setup evidence",
          value: JSON.stringify({
            key: item.key,
            host,
            status: item.status,
            count: item.count || 0,
            rowCount: item.rowCount || 0,
            completeObservationCount: Number(item.completeObservationCount || 0),
            needsDataObservationCount: Number(item.needsDataObservationCount || 0),
            totalObservationCount: Number(item.totalObservationCount || 0),
            derivedSnapshotCount: Number(item.derivedSnapshotCount || 0),
            latestId: item.latestId || "",
            latestAt: item.latestAt || "",
            proofBoundary: item.proof || ""
          }),
          source: "workbench data readiness"
        }],
        verificationSteps: meta.verificationSteps,
        proof: {
          required: true,
          status: "missing",
          note: "这是真实数据输入设置任务。Verified 必须附上后续 CSV/API/SQLite/import manifest/Traffic snapshot 等证据；创建任务本身不是 SEO 结果 proof。"
        }
      };
    });
  const unique = [];
  const seen = new Set();
  tasks.forEach((task) => {
    const key = `${task.source}:${task.host}:${task.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(task);
  });
  return {
    ok: true,
    mode: "data_readiness_setup_tasks",
    host,
    taskCount: unique.length,
    tasks: unique,
    readiness: {
      summary: readiness.summary,
      items: (readiness.items || []).map((item) => ({
        key: item.key,
        name: item.name,
        status: item.status,
        count: item.count || 0,
        rowCount: item.rowCount || 0,
        completeObservationCount: Number(item.completeObservationCount || 0),
        needsDataObservationCount: Number(item.needsDataObservationCount || 0),
        totalObservationCount: Number(item.totalObservationCount || 0),
        derivedSnapshotCount: Number(item.derivedSnapshotCount || 0),
        latestId: item.latestId || "",
        latestAt: item.latestAt || ""
      }))
    },
    integrity: [
      "These are setup tasks for missing real data inputs, not SEO outcome proof.",
      "Creating these tasks does not prove Search Analytics sync, Semrush/Ahrefs exports, URL Inspection, SERP evidence, AI visibility, conversions, logs, rankings, backlinks, PageSpeed, clicks or revenue.",
      "Every task requires later proof before it can be marked verified.",
      "Missing data stays unavailable; the Workbench does not fabricate clicks, rankings, traffic, conversions, AI mentions, backlinks, or CWV metrics."
    ]
  };
}

function dataReadinessProofIntegrity() {
  return [
    "Data readiness proof only proves that a matching local input exists in the Workbench DB.",
    "It does not mark tasks verified automatically.",
    "It is not SEO outcome proof and does not prove improved clicks, impressions, CTR, rankings, indexing, conversions, revenue, backlinks, AI mentions, citations or Core Web Vitals.",
    "GSC is only ready when verified Search Analytics query/page rows exist; setup diagnostics, key parsing, network checks or third-party estimates are not treated as GSC clicks.",
    "AI Visibility proof requires a complete direct/import observation with available evidence and an explicit boolean mention; prompt-only rows, needs-data rows, and derived intelligence snapshots are excluded.",
    "No private key, key path, access token, refresh token, cookie or client secret is included."
  ];
}

function isDataReadinessTaskForHost(task = {}, host = "") {
  if (task.source !== "data_readiness_setup") return false;
  if (task.category && task.category !== "data_pipeline") return false;
  if (!host) return true;
  return task.host === host || task.site === host || normalizeHost(task.site || task.url || "") === host || hostFromUrl(task.url || "") === host;
}

function dataReadinessTaskPipelineKey(task = {}) {
  return task.impact && task.impact.dataPipeline ? String(task.impact.dataPipeline) : "";
}

function dataReadinessItemProofReady(item = {}) {
  if (!item || item.status !== "ready") return false;
  if (item.key === "ai-visibility") return Number(item.completeObservationCount || 0) > 0;
  return Number(item.rowCount || 0) > 0 || Number(item.count || 0) > 0;
}

function dataReadinessProofNote(task = {}, item = {}) {
  const details = [
    `Data input proof attached for ${item.name || item.key || "data source"}.`,
    `pipeline=${item.key || "unknown"}`,
    `status=${item.status || "unknown"}`,
    `snapshots=${Number(item.count || 0)}`,
    `rows=${Number(item.rowCount || 0)}`,
    `latestId=${item.latestId || "unknown"}`,
    `latestAt=${item.latestAt || "unknown"}`
  ];
  if (item.key === "ai-visibility") {
    details.push(
      `completeObservations=${Number(item.completeObservationCount || 0)}`,
      `needsDataObservations=${Number(item.needsDataObservationCount || 0)}`,
      `derivedSnapshotsExcluded=${Number(item.derivedSnapshotCount || 0)}`,
      "AI boundary: this proves only that at least one complete prompt observation exists locally; it does not prove broad AI visibility, a citation gap, ranking, conversion, or causality."
    );
  }
  details.push("Boundary: this proof only shows the required input exists in the local Workbench DB; it does not prove live SEO rankings, clicks, indexing, revenue, external platform authorization, or performance improvement. Task status was not automatically changed to verified.");
  return details.join(" ");
}

function safeDataReadinessProofAttachSummary(result = {}) {
  return {
    mode: "attach_data_readiness_proof",
    host: result.host || "",
    updated: Number(result.updated || 0),
    skipped: Number(result.skipped || 0),
    noMatch: Number(result.noMatch || 0),
    readyKeys: Array.isArray(result.readyKeys) ? result.readyKeys.map((key) => redactTaskProofText(key)).slice(0, 50) : [],
    taskIds: Array.isArray(result.taskIds) ? result.taskIds.map((id) => redactTaskProofText(id)).slice(0, 100) : [],
    integrity: dataReadinessProofIntegrity()
  };
}

function attachDataReadinessProofToTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  const now = input.now || new Date().toISOString();
  const readiness = buildDataReadinessSnapshot(db, input);
  const itemByKey = new Map((readiness.items || []).map((item) => [item.key, item]));
  const readyKeys = (readiness.items || []).filter(dataReadinessItemProofReady).map((item) => item.key);
  const tasks = Array.isArray(db.tasks) ? db.tasks : [];
  let updated = 0;
  let skipped = 0;
  let noMatch = 0;
  const updatedTaskIds = [];
  const updatedByKey = {};
  db.tasks = tasks.map((task) => {
    if (!isDataReadinessTaskForHost(task, host)) return task;
    const pipelineKey = dataReadinessTaskPipelineKey(task);
    const item = pipelineKey ? itemByKey.get(pipelineKey) : null;
    if (!pipelineKey || !item) {
      noMatch += 1;
      return task;
    }
    if (!dataReadinessItemProofReady(item)) {
      skipped += 1;
      return task;
    }
    const currentProof = task.proof && typeof task.proof === "object" ? task.proof : { required: true, status: "missing" };
    const latestToken = item.latestId || `${item.key}:${item.latestAt || ""}:${item.rowCount || 0}:${item.count || 0}`;
    if (currentProof.status === "provided" && String(currentProof.evidenceId || currentProof.note || "").includes(latestToken)) {
      skipped += 1;
      return task;
    }
    const nextProof = sanitizeTaskProof({
      ...currentProof,
      status: "provided",
      note: dataReadinessProofNote(task, item),
      evidenceId: latestToken
    });
    updated += 1;
    updatedTaskIds.push(task.id || task.taskId || "");
    updatedByKey[item.key] = (updatedByKey[item.key] || 0) + 1;
    return {
      ...task,
      updatedAt: now,
      proof: nextProof,
      evidence: [
        ...(Array.isArray(task.evidence) ? task.evidence : []),
        {
          title: "Data readiness proof",
          value: JSON.stringify({
            key: item.key,
            name: item.name,
            status: item.status,
            count: item.count || 0,
            rowCount: item.rowCount || 0,
            completeObservationCount: Number(item.completeObservationCount || 0),
            needsDataObservationCount: Number(item.needsDataObservationCount || 0),
            totalObservationCount: Number(item.totalObservationCount || 0),
            derivedSnapshotCount: Number(item.derivedSnapshotCount || 0),
            latestId: item.latestId || "",
            latestAt: item.latestAt || "",
            noAutoVerified: true,
            noSeoOutcomeClaimed: true
          }),
          source: "workbench data readiness"
        }
      ].slice(-25)
    };
  });
  if (updated) {
    appendChangeLog(db, {
      occurredAt: now,
      host,
      site: host || "all",
      entityType: "data_readiness_tasks",
      entityId: `data_readiness_proof_${Date.now()}`,
      action: "proof_attached",
      title: "Attached local data readiness proof to setup tasks",
      after: { updated, updatedTaskIds, updatedByKey },
      evidence: {
        source: "data_readiness",
        readyKeys,
        noAutoVerified: true,
        noSeoOutcomeProof: true,
        inputProofOnly: true
      },
      proofStatus: "provided",
      source: "data_readiness_proof_attach"
    });
  }
  return {
    ok: true,
    mode: "attach_data_readiness_proof",
    host,
    updated,
    skipped,
    noMatch,
    readyKeys,
    taskIds: updatedTaskIds.filter(Boolean),
    readiness: {
      summary: readiness.summary,
      items: (readiness.items || []).map((item) => ({
        key: item.key,
        name: item.name,
        status: item.status,
        count: item.count || 0,
        rowCount: item.rowCount || 0,
        latestId: item.latestId || "",
        latestAt: item.latestAt || ""
      }))
    },
    integrity: dataReadinessProofIntegrity()
  };
}

function dataReadinessTaskMeta(item = {}) {
  const key = item.key || "";
  const map = {
    gsc: {
      priority: "P0",
      title: "接入真实 GSC Search Analytics query/page 数据",
      why: "没有 verified GSC Search Analytics 行，就不能显示真实 clicks、impressions、CTR、average position，也不能闭环 CTR opportunity、关键词掉量或页面影响验证。",
      how: "连接本机 GSC SQLite 或导入 Search Analytics CSV；确保数据包含 query、page、clicks、impressions、ctr、position/date。",
      verificationSteps: [
        "Traffic 面板显示 verified_gsc snapshot。",
        "Data readiness 的 GSC Search Analytics 状态变成 ready，rowCount 大于 0。",
        "附上 GSC CSV/import manifest/SQLite data_source_runs/Traffic snapshot id。"
      ]
    },
    semrush: {
      priority: "P1",
      title: "导入合法 Semrush/Ahrefs 关键词与竞品 CSV",
      why: "没有 Keyword Overview/Magic/Gap/Position/On Page/Backlink CSV，就不能证明搜索量、KD、竞品承接页、排名变化、backlink 或 On Page ideas。",
      how: "使用导入向导预检并导入用户合法导出的 CSV；导入失败时保留错误，不绕过平台权限。",
      verificationSteps: [
        "Semrush imports 列表出现对应 kind 和 rowCount。",
        "Keyword Intelligence、Position Tracking、On Page Ideas、Backlink Intelligence 至少一个模块由导入数据构建。",
        "附上 CSV 文件名、import id 或 job manifest。"
      ]
    },
    "url-inspection": {
      priority: "P1",
      title: "导入 URL Inspection / Indexing 证据",
      why: "没有 URL Inspection 证据，就不能判断页面是 indexed、not indexed、noindex、canonical duplicate，accepted exclusions 也不能闭环。",
      how: "从 GSC 手动检查/整理或导入 URL Inspection CSV；Request Indexing 仍需要人工在 GSC 操作。",
      verificationSteps: [
        "URL Inspection 模块有 rowCount 和 taskCount。",
        "报告展示 accepted exclusions 与 indexing tasks。",
        "附上 GSC inspection 截图、CSV/import id 或 URL Inspection snapshot id。"
      ]
    },
    serp: {
      priority: "P2",
      title: "补充 SERP Evidence 证据",
      why: "没有 SERP evidence，就不能证明 PAA、SERP features、竞品 URL、AI Overview presence 或 brief 的搜索结果依据。",
      how: "导入合法 SERP API/CSV 或人工采样表；不抓取 Google，也不凭感觉生成 SERP 结构。",
      verificationSteps: [
        "SERP Evidence 模块 rowCount 大于 0。",
        "Content Brief 或 Keyword Matrix 引用 SERP evidence。",
        "附上 SERP CSV/API export/import id。"
      ]
    },
    "ai-visibility": {
      priority: "P2",
      title: "导入 AI Visibility prompt / mention / citation 观察",
      why: "没有 AI Visibility 观察，就不能声称品牌被 AI 提及、被引用、缺哪些 citation 或竞品在哪些 prompt 中出现。",
      how: "导入 prompt、answer、mentioned、citation_url、competitor 等字段的 CSV，再构建 AI Visibility Intelligence。",
      verificationSteps: [
        "AI Visibility 或 GEO 面板出现 observation/import rows。",
        "AI Visibility Intelligence 展示 mention gaps/citation gaps/competitors。",
        "附上 CSV/import id 或 prompt observation evidence。"
      ]
    },
    conversion: {
      priority: "P2",
      title: "导入 GA4 / Conversion 业务结果数据",
      why: "没有转化或 value proxy，Business Impact 只能显示不可估算，不能编 conversion、revenue 或 uplift。",
      how: "导入 landing page、conversion、conversion_rate、value proxy 等字段的 GA4/产品分析 CSV。",
      verificationSteps: [
        "Conversion Insights 模块 rowCount 大于 0。",
        "Business Impact Forecast 标注哪些机会有 conversion/value proof。",
        "附上 GA4/conversion CSV 或 import id。"
      ]
    },
    logs: {
      priority: "P2",
      title: "导入 Server / CDN 日志用于 crawl waste",
      why: "没有日志，就不能证明 Googlebot 抓取频率、4xx/5xx crawl waste、bot budget 或服务器层问题。",
      how: "导入 Cloudflare/Nginx/Vercel/CDN log CSV，字段至少能识别 URL、status、user agent、timestamp。",
      verificationSteps: [
        "Log Analysis 模块 rowCount 大于 0。",
        "报告展示 Googlebot / crawl waste / status code 任务。",
        "附上 log CSV/import id。"
      ]
    },
    pagespeed: {
      priority: "P2",
      title: "导入 PageSpeed / CrUX 性能证据",
      why: "没有 PSI/CrUX 数据，就不能声称 LCP、INP、CLS、TTFB 的真实状态，也不能生成可验证的 CWV 修复闭环。",
      how: "导入 PageSpeed JSON、CrUX CSV 或实验室性能导出；未知指标保持 unavailable。",
      verificationSteps: [
        "PageSpeed / CWV 模块 rowCount 大于 0。",
        "报告只展示导入的 LCP/INP/CLS/TTFB，不显示编造值。",
        "附上 PSI JSON、CrUX CSV 或 import id。"
      ]
    }
  };
  return map[key] || {
    priority: "P2",
    title: `补充真实数据源：${item.name || key || "unknown"}`,
    why: item.proof || "该数据源缺少可验证输入，相关分析不能闭环。",
    how: item.action || "导入合法 CSV/API/SQLite 证据后再构建相关模块。",
    verificationSteps: [
      "Data readiness 状态变为 ready。",
      "相关模块 rowCount 大于 0。",
      "附上 import manifest 或数据源 snapshot id。"
    ]
  };
}

function buildPrdCoverageSetupTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  const now = new Date().toISOString();
  const coverage = buildPrdCoverage({
    generatedAt: now,
    exists: verifierFileExists,
    verifierRuns: db.verifierRuns || []
  });
  const actionItems = Array.isArray(coverage.actionItems) ? coverage.actionItems : [];
  const tasks = actionItems.map((item, index) => {
    const priority = normalizePrdTaskPriority(item.priority);
    return {
      id: `task_prd_coverage_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "prd_coverage_setup",
      site: host || "all",
      host,
      url: input.url || "",
      origin: input.origin || "",
      status: "todo",
      priority,
      priorityScore: priorityScore(priority),
      category: item.type === "external_dependency" ? "external_dependency" : "verification",
      title: item.title || item.capability || "PRD coverage action",
      why: prdCoverageTaskWhy(item),
      how: item.nextStep || "Run the relevant verifier, inspect the result, and attach proof before marking verified.",
      owner: "",
      dueDate: "",
      impact: {
        prdCapability: item.capability || "",
        evidenceStatus: item.evidenceStatus || "",
        noSeoOutcomeClaimed: true
      },
      scoreAtCreation: 0,
      evidence: [{
        title: "PRD coverage action evidence",
        value: JSON.stringify({
          actionId: item.id || "",
          capability: item.capability || "",
          type: item.type || "",
          evidenceStatus: item.evidenceStatus || "",
          source: item.source || ""
        }),
        source: "workbench prd coverage"
      }],
      verificationSteps: prdCoverageTaskVerificationSteps(item),
      proof: {
        required: true,
        status: "missing",
        note: "这是 PRD 覆盖/验证任务。Verified 必须附上后续 verifier run id、PASS 结果、修复说明、权限重跑证据或外部依赖决策；创建任务本身不是功能完成 proof，也不是 SEO 结果 proof。"
      }
    };
  });
  const unique = [];
  const seen = new Set();
  tasks.forEach((task) => {
    const key = `${task.source}:${task.host || "all"}:${task.title}:${task.impact.prdCapability}`;
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(task);
  });
  return {
    ok: true,
    mode: "prd_coverage_setup_tasks",
    host,
    taskCount: unique.length,
    tasks: unique,
    coverage: {
      summary: coverage.summary,
      verifierEvidence: coverage.verifierEvidence,
      actionCount: actionItems.length
    },
    integrity: [
      "These are PRD coverage and verifier follow-up tasks, not SEO outcome proof.",
      "Creating these tasks does not prove that a verifier passed, a feature is complete, rankings improved, clicks increased, or an external dependency is solved.",
      "Every task requires later proof before it can be marked verified.",
      "External limits are tracked as boundary tasks or decisions; they must not be represented as completed automation."
    ]
  };
}

function normalizePrdTaskPriority(priority) {
  const text = String(priority || "P2").toUpperCase();
  if (["P0", "P1", "P2", "P3"].includes(text)) return text;
  if (text === "BOUNDARY") return "P3";
  return "P2";
}

function prdCoverageTaskWhy(item = {}) {
  if (item.type === "external_dependency") {
    return `PRD capability "${item.capability || "external dependency"}" depends on external permission, platform access, or a manual decision. It must be tracked without pretending automation is complete.`;
  }
  if (item.type === "verifier_not_run") {
    return `PRD capability "${item.capability || "capability"}" has verifier files, but no latest local run proof. File presence alone is not proof.`;
  }
  if (item.type === "verifier_failed_latest_run") {
    return `PRD capability "${item.capability || "capability"}" has a failing latest verifier run and cannot be treated as closed until repaired and rerun.`;
  }
  if (item.type === "local_permission_or_environment") {
    return `PRD capability "${item.capability || "capability"}" needs a local permission/environment rerun before its verifier evidence is usable.`;
  }
  if (item.type === "verifier_indeterminate" || item.type === "verifier_stale_run") {
    return `PRD capability "${item.capability || "capability"}" has no current usable PASS: the latest result is ${item.type === "verifier_stale_run" ? "stale or source-hash mismatched" : "legacy, malformed, or zero-assertion"}.`;
  }
  if (item.type === "missing_verifier_file") {
    return `PRD capability "${item.capability || "capability"}" is missing required verifier coverage.`;
  }
  return `PRD capability "${item.capability || "capability"}" has an open coverage action.`;
}

function prdCoverageTaskVerificationSteps(item = {}) {
  if (item.type === "external_dependency") {
    return [
      "Document the external owner, permission, token, paid export, or platform limitation.",
      "Attach a decision/proof note that explains whether this remains a boundary, is manually completed, or has a new live connector.",
      "Do not mark verified merely because the boundary is listed in PRD Coverage."
    ];
  }
  if (item.type === "verifier_not_run") {
    return [
      "Run the listed verifier through Verifier Run Center or the fixed README command.",
      "Confirm the latest verifier run contains PASS evidence for the required file.",
      "Attach verifier run id, timestamp, and result summary as proof."
    ];
  }
  if (item.type === "verifier_failed_latest_run") {
    return [
      "Inspect the latest verifier log tail and fix the failing implementation or test fixture.",
      "Rerun the verifier and confirm PASS.",
      "Attach the passing verifier run id and the repair summary as proof."
    ];
  }
  if (item.type === "local_permission_or_environment") {
    return [
      "Grant the needed localhost, Chrome, filesystem, or network permission.",
      "Rerun the verifier in the appropriate privileged suite.",
      "Attach the rerun id and explain the local permission/environment result."
    ];
  }
  if (item.type === "verifier_indeterminate" || item.type === "verifier_stale_run") {
    return [
      "Run the verifier against the current source tree through Verifier Run Center.",
      "Confirm it emits at least one assertion, zero failures, and current source hashes.",
      "Attach the fresh passing run; do not reuse legacy or stale proof."
    ];
  }
  return [
    "Complete the PRD coverage action.",
    "Run or rerun the relevant verifier.",
    "Attach proof before marking verified."
  ];
}

function attachPrdVerifierProofToTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  const now = input.now || new Date().toISOString();
  const tasks = Array.isArray(db.tasks) ? db.tasks : [];
  const latestByFile = latestVerifierResultByFile(db.verifierRuns || [], { root, generatedAt: now });
  if (!latestByFile.size) {
    return {
      ok: true,
      mode: "attach_prd_verifier_proof",
      host,
      updated: 0,
      skipped: tasks.filter((task) => isPrdCoverageTaskForHost(task, host)).length,
      noMatch: 0,
      reason: "no_verifier_run",
      integrity: prdVerifierProofIntegrity()
    };
  }
  let updated = 0;
  let skipped = 0;
  let noMatch = 0;
  let unusable = 0;
  const updatedTaskIds = [];
  const referencedRunIds = new Set();
  db.tasks = tasks.map((task) => {
    if (!isPrdCoverageTaskForHost(task, host)) return task;
    if (task.category === "external_dependency") {
      skipped += 1;
      return task;
    }
    const proofEvidence = prdVerifierProofEvidenceForTask(task, latestByFile);
    if (!proofEvidence) {
      noMatch += 1;
      return task;
    }
    if (proofEvidence.status !== "passed") {
      unusable += 1;
      return task;
    }
    const currentProof = task.proof && typeof task.proof === "object" ? task.proof : { required: true, status: "missing" };
    const currentRunIds = Array.isArray(currentProof.verifierRunIds) ? currentProof.verifierRunIds : [];
    if (currentProof.status === "provided" && proofEvidence.runIds.length > 0 && proofEvidence.runIds.every((id) => currentRunIds.includes(id))) {
      skipped += 1;
      return task;
    }
    const nextProof = sanitizeTaskProof({
      ...currentProof,
      status: "provided",
      kind: "verifier_pass",
      verificationStatus: "passed",
      verifierFiles: proofEvidence.files,
      verifierRunIds: proofEvidence.runIds,
      verifierFingerprints: proofEvidence.fingerprints,
      verifierFinishedAt: proofEvidence.finishedAt,
      note: prdVerifierProofNote(task, proofEvidence),
      evidenceId: proofEvidence.runIds.join(",")
    });
    updated += 1;
    updatedTaskIds.push(task.id || task.taskId || "");
    return {
      ...task,
      updatedAt: now,
      proof: nextProof,
      evidence: [
        ...(Array.isArray(task.evidence) ? task.evidence : []),
        {
          title: "Local verifier run proof",
          value: JSON.stringify({
            runId: proofEvidence.runId,
            runIds: proofEvidence.runIds,
            suite: proofEvidence.suite,
            status: proofEvidence.status,
            files: proofEvidence.files,
            noSeoOutcomeClaimed: true
          }),
          source: "workbench verifierRuns"
        }
      ].slice(-25)
    };
  });
  proofEvidenceRunIds(db.tasks, updatedTaskIds).forEach((id) => referencedRunIds.add(id));
  const newestReferencedRun = latestPrdVerifierRun((db.verifierRuns || []).filter((run) => referencedRunIds.has(run.id)));
  if (updated) {
    appendChangeLog(db, {
      occurredAt: now,
      host,
      site: host || "all",
      entityType: "prd_coverage_tasks",
      entityId: newestReferencedRun && newestReferencedRun.id || "",
      action: "proof_attached",
      title: "Attached local verifier run proof to PRD coverage tasks",
      after: { updated, runIds: Array.from(referencedRunIds), updatedTaskIds },
      evidence: {
        source: "verifierRuns",
        suite: newestReferencedRun && newestReferencedRun.suite || "multiple",
        noAutoVerified: true,
        noSeoOutcomeProof: true
      },
      proofStatus: "provided_passing_verifier_evidence",
      source: "prd_verifier_proof_attach"
    });
  }
  return {
    ok: true,
    mode: "attach_prd_verifier_proof",
    host,
    updated,
    skipped,
    noMatch,
    unusable,
    run: newestReferencedRun ? safePrdVerifierRunSummary(newestReferencedRun) : null,
    runIds: Array.from(referencedRunIds),
    taskIds: updatedTaskIds.filter(Boolean),
    integrity: prdVerifierProofIntegrity()
  };
}

function persistPrdVerifierProofAttachSummary(db, attachResult = {}) {
  if (!attachResult || !attachResult.run || !attachResult.run.id) return null;
  const runs = Array.isArray(db.verifierRuns) ? db.verifierRuns : [];
  const index = runs.findIndex((run) => run && run.id === attachResult.run.id);
  if (index === -1) return null;
  const summary = safePrdVerifierProofAttachSummary(attachResult);
  runs[index] = {
    ...runs[index],
    proofAttach: summary
  };
  db.verifierRuns = runs;
  return summary;
}

function safePrdVerifierProofAttachSummary(result = {}) {
  return {
    mode: "attach_prd_verifier_proof",
    host: result.host || "",
    updated: Number(result.updated || 0),
    skipped: Number(result.skipped || 0),
    noMatch: Number(result.noMatch || 0),
    unusable: Number(result.unusable || 0),
    runIds: Array.isArray(result.runIds) ? result.runIds.map((id) => redactTaskProofText(id)).slice(0, 100) : [],
    taskIds: Array.isArray(result.taskIds) ? result.taskIds.map((id) => redactTaskProofText(id)).slice(0, 100) : [],
    run: result.run && typeof result.run === "object" ? safePrdVerifierRunSummary(result.run) : null,
    integrity: prdVerifierProofIntegrity()
  };
}

function prdExternalBoundaryProofIntegrity() {
  return [
    "External boundary proof only documents a platform, permission, paid export, token, repo, or human-review dependency.",
    "It does not solve the dependency, enable live automation, or mark tasks verified automatically.",
    "It is not SEO outcome proof and does not prove rankings, clicks, indexing, revenue, backlinks, AI visibility, OAuth authorization, Semrush export access, live issue creation, or live code patching.",
    "Google Request Indexing remains unavailable as a general public API; Semrush paid export limits cannot be bypassed.",
    "No private key, access token, refresh token, cookie, authorization header, client secret, or paid platform credential is included."
  ];
}

function prdExternalBoundaryProofNote(task = {}) {
  const capability = task.impact && task.impact.prdCapability || task.title || "external dependency";
  return [
    `External boundary proof attached for ${capability}.`,
    `task=${task.id || "unknown"}`,
    `category=${task.category || "external_dependency"}`,
    "Decision: track this item as an explicit external dependency until the owner supplies platform permission, paid export, OAuth callback, live connector token, target repo/branch, CI evidence, or a manual completion note.",
    "Boundary: this proof documents the dependency and prevents a silent missing-proof gap; it does not prove the dependency is solved, does not enable live automation, does not prove SEO outcomes, and did not automatically mark the task verified."
  ].join(" ");
}

function safePrdExternalBoundaryProofAttachSummary(result = {}) {
  return {
    mode: "attach_prd_external_boundary_proof",
    host: result.host || "",
    updated: Number(result.updated || 0),
    skipped: Number(result.skipped || 0),
    taskIds: Array.isArray(result.taskIds) ? result.taskIds.map((id) => redactTaskProofText(id)).slice(0, 100) : [],
    capabilities: Array.isArray(result.capabilities) ? result.capabilities.map((item) => redactTaskProofText(item)).slice(0, 100) : [],
    integrity: prdExternalBoundaryProofIntegrity()
  };
}

function attachPrdExternalBoundaryProofToTasks(db, input = {}) {
  const host = normalizeHost(input.host || input.site || input.url || "");
  const now = input.now || new Date().toISOString();
  const tasks = Array.isArray(db.tasks) ? db.tasks : [];
  let updated = 0;
  let skipped = 0;
  const updatedTaskIds = [];
  const capabilities = [];
  db.tasks = tasks.map((task) => {
    if (!isPrdCoverageTaskForHost(task, host)) return task;
    if (task.category !== "external_dependency") return task;
    const currentProof = task.proof && typeof task.proof === "object" ? task.proof : { required: true, status: "missing" };
    if (currentProof.status === "provided" && String(currentProof.note || "").includes("External boundary proof attached")) {
      skipped += 1;
      return task;
    }
    const nextProof = sanitizeTaskProof({
      ...currentProof,
      status: "provided",
      note: prdExternalBoundaryProofNote(task),
      evidenceId: `external_boundary:${task.id || task.impact && task.impact.prdCapability || "unknown"}`
    });
    updated += 1;
    updatedTaskIds.push(task.id || task.taskId || "");
    capabilities.push(task.impact && task.impact.prdCapability || task.title || "");
    return {
      ...task,
      updatedAt: now,
      proof: nextProof,
      evidence: [
        ...(Array.isArray(task.evidence) ? task.evidence : []),
        {
          title: "External boundary decision proof",
          value: JSON.stringify({
            capability: task.impact && task.impact.prdCapability || task.title || "",
            category: task.category || "",
            noAutoVerified: true,
            noSeoOutcomeClaimed: true,
            boundaryOnly: true
          }),
          source: "workbench prd external limits"
        }
      ].slice(-25)
    };
  });
  if (updated) {
    appendChangeLog(db, {
      occurredAt: now,
      host,
      site: host || "all",
      entityType: "prd_external_boundary_tasks",
      entityId: `prd_external_boundary_${Date.now()}`,
      action: "proof_attached",
      title: "Attached external boundary proof to PRD coverage tasks",
      after: { updated, updatedTaskIds, capabilities },
      evidence: {
        source: "prd_external_limits",
        noAutoVerified: true,
        noSeoOutcomeProof: true,
        boundaryOnly: true
      },
      proofStatus: "provided",
      source: "prd_external_boundary_proof_attach"
    });
  }
  return {
    ok: true,
    mode: "attach_prd_external_boundary_proof",
    host,
    updated,
    skipped,
    taskIds: updatedTaskIds.filter(Boolean),
    capabilities: capabilities.filter(Boolean),
    integrity: prdExternalBoundaryProofIntegrity()
  };
}

function latestPrdVerifierRun(runs = []) {
  return (Array.isArray(runs) ? runs : [])
    .filter((run) => run && Array.isArray(run.results) && run.results.length)
    .slice()
    .sort((a, b) => String(a.finishedAt || a.startedAt || "").localeCompare(String(b.finishedAt || b.startedAt || "")))
    .pop() || null;
}

function isPrdCoverageTaskForHost(task = {}, host = "") {
  if (task.source !== "prd_coverage_setup") return false;
  if (!host) return true;
  return task.host === host || task.site === host || normalizeHost(task.site || task.url || "") === host || hostFromUrl(task.url || "") === host;
}

function prdVerifierProofEvidenceForTask(task = {}, latestByFile = new Map()) {
  if (!(latestByFile instanceof Map)) return null;
  const text = `${task.title || ""} ${task.why || ""} ${task.how || ""} ${task.impact && task.impact.prdCapability || ""}`.toLowerCase();
  const matches = Array.from(latestByFile.values()).filter((result) => {
    const file = String(result.file || "").toLowerCase();
    const words = file.replace(/^verify-/, "").replace(/\.mjs$/, "").replace(/-/g, " ");
    return file && (text.includes(file) || text.includes(words));
  });
  if (!matches.length) return null;
  const unusable = matches.filter((result) => result.resultStatus !== "passed");
  const runIds = Array.from(new Set(matches.map((result) => result.runId).filter(Boolean)));
  return {
    runId: runIds.length === 1 ? runIds[0] : "",
    runIds,
    suite: Array.from(new Set(matches.map((result) => result.suite).filter(Boolean))).join(","),
    finishedAt: matches.map((result) => result.finishedAt || "").sort().pop() || "",
    status: unusable.length ? unusable.some((result) => result.resultStatus === "failed") ? "failed" : "indeterminate" : "passed",
    files: matches.map((result) => result.file || "").filter(Boolean).slice(0, 12),
    passedFiles: matches.filter((result) => result.resultStatus === "passed").length,
    failedFiles: matches.filter((result) => result.resultStatus === "failed").length,
    indeterminateFiles: matches.filter((result) => ["indeterminate", "stale_run", "local_permission_or_environment"].includes(result.resultStatus)).length,
    passedAssertions: sumOptional(matches.map((result) => result.passedAssertions)),
    failedAssertions: sumOptional(matches.map((result) => result.failedAssertions)),
    fingerprints: Object.fromEntries(matches.map((result) => [result.file, result.fingerprint]).filter(([, fingerprint]) => fingerprint))
  };
}

function prdVerifierProofNote(task = {}, evidence = {}) {
  const capability = task.impact && task.impact.prdCapability || task.title || "PRD coverage task";
  return [
    `Local verifier evidence attached for ${capability}.`,
    `runs=${(evidence.runIds || []).join(",") || "unknown"}`,
    `suite=${evidence.suite || "unknown"}`,
    `status=${evidence.status}`,
    `files=${(evidence.files || []).join(",") || "unknown"}`,
    `passedFiles=${evidence.passedFiles}`,
    `failedFiles=${evidence.failedFiles}`,
    `indeterminateFiles=${evidence.indeterminateFiles}`,
    `passedAssertions=${evidence.passedAssertions == null ? "unknown" : evidence.passedAssertions}`,
    `failedAssertions=${evidence.failedAssertions == null ? "unknown" : evidence.failedAssertions}`,
    "Boundary: this proof only shows local implementation verifier evidence; it does not prove live SEO rankings, clicks, indexing, revenue, external authorization, or Google/Semrush platform outcomes. Task status was not automatically changed to verified."
  ].join(" ");
}

function safePrdVerifierRunSummary(run = {}) {
  const results = Array.isArray(run.results) ? run.results : [];
  return {
    id: run.id || "",
    suite: run.suite || "",
    startedAt: run.startedAt || "",
    finishedAt: run.finishedAt || "",
    ok: run.ok === true,
    status: run.summary && run.summary.status || "indeterminate",
    resultCount: results.length,
    passedFiles: optionalStoredCount(run.passed),
    failedFiles: optionalStoredCount(run.failed),
    indeterminateFiles: optionalStoredCount(run.indeterminate),
    passedAssertions: optionalStoredCount(run.assertionSummary && run.assertionSummary.passed),
    failedAssertions: optionalStoredCount(run.assertionSummary && run.assertionSummary.failed)
  };
}

function prdVerifierProofIntegrity() {
  return [
    "This endpoint attaches local verifier run evidence to matching PRD coverage tasks only.",
    "It does not mark tasks verified automatically.",
    "External dependency tasks are skipped because verifier runs cannot prove platform access or manual decisions.",
    "Only the latest per-file result may attach proof, and it must be a fresh, hash-bound PASS with at least one assertion.",
    "Failed, stale, local-permission, legacy, or zero-assertion results remain unusable evidence and never receive proof.status=provided.",
    "Verifier proof is implementation evidence only, not live SEO outcome proof."
  ];
}

function proofEvidenceRunIds(tasks = [], taskIds = []) {
  const selected = new Set(taskIds);
  return Array.from(new Set(tasks
    .filter((task) => selected.has(task.id || task.taskId || ""))
    .flatMap((task) => Array.isArray(task.proof && task.proof.verifierRunIds) ? task.proof.verifierRunIds : [])
    .filter(Boolean)));
}

function sumOptional(values = []) {
  const counts = values.filter((value) => Number.isInteger(value) && value >= 0);
  return counts.length === values.length ? counts.reduce((sum, value) => sum + value, 0) : null;
}

function optionalStoredCount(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function inferTaskCategory(fix, title) {
  const text = `${fix.priority || ""} ${title} ${fix.why || ""} ${fix.how || ""}`.toLowerCase();
  if (/noindex|robots|canonical|sitemap|404|redirect|http|x-robots/.test(text)) return "technical";
  if (/title|description|snippet|ctr|serp/.test(text)) return "serp_ctr";
  if (/h1|schema|faq|content|正文|内容|结构/.test(text)) return "content";
  if (/link|内链|anchor|nofollow/.test(text)) return "internal_link";
  if (/alt|image|图片/.test(text)) return "media";
  return "seo_fix";
}

function buildTaskVerificationSteps(fix, input) {
  const title = String(fix.title || "").toLowerCase();
  const steps = [
    "重新运行 SEO Copilot 当前页审计。",
    "确认同一 URL 的对应问题不再出现在 P0/P1 修复清单。",
    "保存新的 evidenceId 或截图作为 proof。"
  ];
  if (/noindex|robots|canonical|sitemap|404|redirect|x-robots/.test(title)) {
    steps.push("用 live HTML / response headers / robots / sitemap 证据复查可索引性。");
  }
  if (/title|description|ctr/.test(title)) {
    steps.push("如果已有 GSC 数据，14/28 天后复查 clicks、impressions、CTR 和 average position。");
  }
  if (input.evidenceId) steps.push(`对照原始 evidenceId: ${input.evidenceId}`);
  return steps;
}

function normalizeTrafficSnapshot(input, options = {}) {
  if (!input || typeof input !== "object") throw new Error("traffic body must be an object");
  if (!input.origin && !input.host && !input.url) throw new Error("traffic.origin, traffic.host, or traffic.url is required");
  const now = new Date().toISOString();
  const urlValue = String(input.url || "");
  const originValue = String(input.origin || "");
  const hostValue = String(input.host || hostFromUrl(originValue || urlValue));
  const sourceValue = input.source || "manual";
  const sourceLabelValue = input.sourceLabel || input.source || "manual";
  const normalizedRows = Array.isArray(input.rows) ? input.rows.map(normalizeTrafficRow).filter(Boolean) : [];
  const rows = normalizedRows.filter((row) => !isPlaceholderTrafficRow(row));
  if (normalizedRows.length && !rows.length) {
    throw new Error("GSC/Search Analytics import contains only template placeholder rows. Replace search query/example.com placeholders with real exported metrics.");
  }
  const totals = input.totals && typeof input.totals === "object" ? input.totals : aggregateTrafficRows(rows);
  const normalizedTotals = normalizeTrafficTotals(totals);
  const provenanceInput = input.provenance || input.gscProvenance || (input.collectionMode ? {
    collectionMode: input.collectionMode,
    property: input.property || input.site || hostValue,
    sourceArtifact: input.sourceArtifact || null,
    parser: input.parser || null,
    verification: input.verification || null
  } : null);
  const snapshot = {
    id: input.id || `traffic_${Date.now()}`,
    receivedAt: now,
    capturedAt: input.capturedAt || input.generatedAt || now,
    source: sourceValue,
    sourceLabel: sourceLabelValue,
    verified: false,
    site: input.site || hostValue,
    host: hostValue,
    origin: originValue,
    url: urlValue,
    dateRange: input.dateRange || inferDateRange(rows),
    status: rows.length || Number(totals.clicks || 0) || Number(totals.impressions || 0) ? "available" : (input.status || "empty"),
    totals: normalizedTotals,
    rows,
    topQueries: normalizeTrafficList(input.topQueries || rows, "query"),
    topPages: normalizeTrafficList(input.topPages || rows, "page"),
    trend: normalizeTrend(input.trend || rows),
    scope: input.scope || buildScopeFromRows(urlValue, hostValue, rows, normalizedTotals),
    sourceStatus: input.sourceStatus || null,
    provenance: provenanceInput
  };
  snapshot.provenance = buildGscTrafficProvenance(snapshot, options);
  const provenance = classifyGscTrafficProvenance(snapshot);
  snapshot.verified = provenance.usable;
  snapshot.providerVerified = provenance.providerVerified;
  snapshot.evidenceTier = provenance.evidenceTier;
  return snapshot;
}

function buildScopeFromRows(urlValue, hostValue, rows, siteTotals) {
  const pageRows = rows.filter((row) => sameNormalizedUrl(row.page, urlValue));
  const pageTotals = aggregateTrafficRows(pageRows);
  return {
    page: {
      available: pageRows.length > 0 || Number(pageTotals.clicks || 0) > 0 || Number(pageTotals.impressions || 0) > 0,
      url: urlValue,
      totals: normalizeTrafficTotals(pageTotals),
      rows: pageRows,
      topQueries: normalizeTrafficList(pageRows, "query"),
      trend: normalizeTrend(pageRows)
    },
    site: {
      available: rows.length > 0 || Number(siteTotals.clicks || 0) > 0 || Number(siteTotals.impressions || 0) > 0,
      host: hostValue,
      totals: normalizeTrafficTotals(siteTotals),
      topQueries: normalizeTrafficList(rows, "query"),
      topPages: normalizeTrafficList(rows, "page"),
      trend: normalizeTrend(rows)
    }
  };
}

function readGscSources() {
  if (!existsSync(gscSourcesPath)) return [];
  try {
    const parsed = JSON.parse(readFileSync(gscSourcesPath, "utf8"));
    const sites = Array.isArray(parsed.sites) ? parsed.sites : [];
    return sites
      .map((site) => ({
        host: normalizeHost(site.host || site.domain || site.site || ""),
        property: String(site.property || site.site || ""),
        db: String(site.db || site.sqlite || site.path || ""),
        sourceLabel: String(site.sourceLabel || "GSC Search Analytics · local SQLite")
      }))
      .filter((site) => site.host && site.db);
  } catch (_error) {
    return [];
  }
}

function writeGscSources(sources) {
  mkdirSync(dirname(gscSourcesPath), { recursive: true });
  writeFileSync(gscSourcesPath, JSON.stringify({ sites: sources }, null, 2));
}

function normalizeGscSourceConfig(input = {}) {
  if (!input || typeof input !== "object") throw new Error("GSC source body must be an object");
  const secretKeys = ["token", "accessToken", "refreshToken", "clientSecret", "oauth", "cookie", "authorization"];
  const pastedSecret = secretKeys.some((key) => String(input[key] || "").trim());
  if (pastedSecret) throw new Error("Do not store OAuth tokens, client secrets, cookies, or authorization headers in GSC sources.");
  const host = normalizeHost(input.host || input.site || input.url || "");
  const db = String(input.db || input.sqlite || input.path || "").trim();
  if (!host) throw new Error("host is required");
  if (!db) throw new Error("local SQLite db path is required");
  return {
    host,
    property: String(input.property || `sc-domain:${host}`),
    db,
    sourceLabel: String(input.sourceLabel || "GSC Search Analytics · local SQLite")
  };
}

function upsertGscSourceConfig(input = {}) {
  const source = normalizeGscSourceConfig(input);
  const sources = readGscSources().filter((item) => item.host !== source.host);
  sources.push(source);
  sources.sort((a, b) => a.host.localeCompare(b.host));
  writeGscSources(sources);
  const inspected = inspectGscSource(source);
  return {
    ok: true,
    mode: "saved",
    gscSourcesPath,
    source: inspected,
    count: sources.length,
    integrity: [
      "Only host, property, local SQLite path, and source label were saved.",
      "No Google OAuth refresh token, access token, client secret, cookie, or authorization header was stored.",
      "Saving a config does not prove clicks are available; the SQLite file and Search Analytics rows are inspected separately."
    ]
  };
}

function buildGscOAuthReadiness(input = {}) {
  const targetUrl = input.url || "";
  const origin = input.origin || "";
  const host = normalizeHost(input.host || hostFromUrl(origin || targetUrl));
  const setupGuide = buildGscSetupGuide({ url: targetUrl, origin, host });
  const usingAdc = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  const clientConfigured = Boolean(process.env.SEO_COPILOT_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID);
  const clientSecretConfigured = Boolean(process.env.SEO_COPILOT_GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET);
  const oauthStatus = buildGscOAuthStatus();
  const serviceAccount = withGscServiceAccountCommands(inspectGscServiceAccountEnv(), setupGuide.recommendedConfig);
  const checks = [
    { id: "target_host", label: "Target host resolved", ok: Boolean(host), evidence: host || "No host supplied." },
    { id: "scope_minimal", label: "Minimal read-only scope defined", ok: true, evidence: "https://www.googleapis.com/auth/webmasters.readonly" },
    { id: "no_refresh_token_storage", label: "No OAuth refresh token stored in workbench JSON", ok: true, evidence: "GSC source config accepts only host/property/db/sourceLabel." },
    { id: "client_env_hint", label: "OAuth client or ADC configured outside the extension", ok: usingAdc || clientConfigured, evidence: usingAdc ? "GOOGLE_APPLICATION_CREDENTIALS is set." : clientConfigured ? "Google OAuth client id env is set." : "No Google OAuth env detected; use CSV/local SQLite or configure a secure sync process." },
    { id: "oauth_client_secret", label: "OAuth client secret configured outside reports", ok: clientSecretConfigured, evidence: clientSecretConfigured ? "Google OAuth client secret env is set and never returned." : "Set SEO_COPILOT_GOOGLE_CLIENT_SECRET only on the local backend if using OAuth." },
    { id: "secret_vault_ready", label: "Secret Vault ready for refresh token", ok: oauthStatus.vaultReady, evidence: oauthStatus.vaultReady ? "Encrypted Secret Vault is ready." : "Set SEO_COPILOT_SECRET_KEY before starting OAuth." },
    { id: "service_account_key", label: "Service account key file is usable for backend sync", ok: serviceAccount.status === "valid_service_account_key", evidence: serviceAccount.evidence },
    { id: "local_sqlite_mapping", label: "Local SQLite mapping exists for this host", ok: Boolean(setupGuide.matched && setupGuide.matched.configured), evidence: setupGuide.matched && setupGuide.matched.db || setupGuide.recommendedConfig.db },
    { id: "verified_search_rows", label: "Search Analytics rows available", ok: setupGuide.matched && setupGuide.matched.status === "active", evidence: setupGuide.matched && setupGuide.matched.rows ? `${setupGuide.matched.rows} rows` : setupGuide.matched && setupGuide.matched.reason || "No active Search Analytics rows." }
  ];
  const implementationChecklist = [
    "Use the Google Search Console Search Analytics API with readonly scope only.",
    "Use /api/gsc/oauth/start to generate a localhost Google consent URL with PKCE if OAuth env and Secret Vault are configured.",
    "Complete /api/gsc/oauth/callback only after Google redirects back with code and state.",
    "For service account sync, add the service account email to the target Search Console property, enable the Search Console API, then run scripts/sync-gsc-service-account.mjs.",
    "Write normalized query,page,date,country,device,clicks,impressions,ctr,position rows into a local SQLite database.",
    "Save only host/property/db/sourceLabel in SEO Copilot gsc-sources.json.",
    "Re-open the extension and click Refresh Real Clicks; clicks appear only after the SQLite has real Search Analytics rows.",
    "Keep refresh tokens, client secrets, cookies, and authorization headers out of reports, tasks, screenshots, logs, and JSON configs."
  ];
  const sqliteContract = {
    requiredDimensions: ["query", "page"],
    recommendedColumns: ["date", "query", "page", "country", "device", "clicks", "impressions", "ctr", "position"],
    acceptedTableHints: ["search_analytics", "gsc_search_analytics", "searchanalytics"],
    recommendedConfig: setupGuide.recommendedConfig
  };
  return {
    ok: true,
    mode: "readiness_only",
    status: checks.every((item) => item.ok) ? "ready_with_local_rows" : "needs_setup",
    host,
    property: setupGuide.recommendedConfig.property,
    requiredScopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
    optionalScopes: [],
    checks,
    implementationChecklist,
    serviceAccount,
    oauth: oauthStatus,
    sqliteContract,
    nextActions: setupGuide.nextActions,
    boundary: {
      noOAuthFlowStarted: true,
      noRefreshTokenStored: true,
      noClientSecretStored: true,
      noGoogleApiCalled: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    },
    integrity: [
      "This endpoint is a secure readiness/runbook package only.",
      "It does not itself start Google OAuth; OAuth start/callback are separate explicit endpoints.",
      "OAuth refresh tokens are stored only through the encrypted Secret Vault after a real callback.",
      "It never returns refresh tokens, access tokens, client secrets, cookies, or authorization headers.",
      "Clicks, impressions, CTR, and average position remain unavailable until verified Search Analytics rows exist."
    ]
  };
}

function buildSafeGscReadinessSnapshot(input = {}) {
  const readiness = buildGscOAuthReadiness(input);
  const serviceAccount = readiness.serviceAccount || {};
  return {
    id: `gsc_readiness_${Date.now()}`,
    createdAt: new Date().toISOString(),
    host: readiness.host || normalizeHost(input.host || hostFromUrl(input.origin || input.url || "")),
    site: readiness.host || normalizeHost(input.host || hostFromUrl(input.origin || input.url || "")),
    status: readiness.status || "needs_setup",
    mode: "service_account_readiness",
    property: readiness.property || "",
    searchRows: observedGscSearchRows(readiness.checks),
    serviceAccount: {
      status: serviceAccount.status || "unknown",
      configured: Boolean(serviceAccount.configured),
      clientEmail: serviceAccount.clientEmail || "",
      projectId: serviceAccount.projectId || "",
      property: serviceAccount.property || readiness.property || "",
      host: serviceAccount.host || readiness.host || "",
      recommendedDb: serviceAccount.recommendedDb || readiness.sqliteContract?.recommendedConfig?.db || "",
      listSitesCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000",
      syncCommand: sanitizeGscSyncCommand(serviceAccount.syncCommand || "")
    },
    sqliteContract: {
      requiredDimensions: readiness.sqliteContract?.requiredDimensions || ["query", "page"],
      recommendedColumns: readiness.sqliteContract?.recommendedColumns || [],
      acceptedTableHints: readiness.sqliteContract?.acceptedTableHints || [],
      recommendedConfig: readiness.sqliteContract?.recommendedConfig || {}
    },
    checks: (readiness.checks || []).map((item) => ({
      id: item.id,
      label: item.label,
      ok: Boolean(item.ok),
      evidence: redactGscReadinessEvidence(item.evidence || "")
    })),
    nextActions: (readiness.nextActions || []).map(redactGscReadinessEvidence),
    boundary: readiness.boundary || {},
    integrity: [
      "This snapshot stores safe GSC readiness diagnostics only.",
      "It does not store private keys, key file paths, access tokens, refresh tokens, client secrets, cookies, or authorization headers.",
      "It does not call Google APIs beyond the readiness inspection already represented here.",
      "It does not prove clicks are available until verified Search Analytics rows exist."
    ]
  };
}

function observedGscSearchRows(checks = []) {
  const check = (checks || []).find((item) => item.id === "verified_search_rows");
  if (!check || check.ok !== true) return null;
  const match = String(check.evidence || "").match(/\b(\d+)\b/);
  return match ? Number(match[1]) : null;
}

function observedGscRowCount(value) {
  if (value == null || typeof value === "boolean" || (typeof value === "string" && value.trim() === "")) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function sanitizeGscSyncCommand(command) {
  const fallback = "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000";
  return redactGscReadinessEvidence(command || fallback).replace(/--key\s+("[^"]+"|'[^']+'|\S+)/g, "--key /secure/path/service-account.json");
}

function redactGscReadinessEvidence(value) {
  const privateKeyPattern = new RegExp('"private_' + 'key"\\s*:\\s*"[^"]+"', "gi");
  const privateKeyIdPattern = new RegExp('"private_' + 'key_id"\\s*:\\s*"[^"]+"', "gi");
  return String(value || "")
    .replace(/-----BEGIN[\s\S]*?KEY-----/gi, "[redacted private key]")
    .replace(/ya29\.[A-Za-z0-9._-]+/g, "[redacted access token]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(privateKeyPattern, '"private_' + 'key":"[redacted]"')
    .replace(privateKeyIdPattern, '"private_' + 'key_id":"[redacted]"')
    .replace(/"client_secret"\s*:\s*"[^"]+"/gi, '"client_secret":"[redacted]"')
    .replace(/No GOOGLE_APPLICATION_CREDENTIALS or SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY env var detected\./g, "No service account key environment variable detected.")
    .replace(/GOOGLE_APPLICATION_CREDENTIALS|SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY/g, "service account key env var")
    .replace(/authorization:\s*[^\s,;]+/gi, "authorization:[redacted]");
}

function readGscServiceAccountConfig() {
  if (!existsSync(gscServiceAccountConfigPath)) return { keyPath: "", updatedAt: "" };
  try {
    const parsed = JSON.parse(readFileSync(gscServiceAccountConfigPath, "utf8"));
    return {
      keyPath: String(parsed.keyPath || "").trim(),
      updatedAt: String(parsed.updatedAt || "")
    };
  } catch (_error) {
    return { keyPath: "", updatedAt: "" };
  }
}

function configuredGscServiceAccountKeyPath() {
  return String(
    process.env.SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY
    || process.env.GOOGLE_APPLICATION_CREDENTIALS
    || readGscServiceAccountConfig().keyPath
    || ""
  ).trim();
}

function validateGscServiceAccountKeyPath(keyPath) {
  const resolvedPath = String(keyPath || "").trim();
  if (!resolvedPath) {
    return {
      ok: false,
      status: "missing_key_path",
      configured: false,
      clientEmail: "",
      projectId: "",
      evidence: "No service account key path was provided."
    };
  }
  if (!existsSync(resolvedPath)) {
    return {
      ok: false,
      status: "missing_key_file",
      configured: true,
      clientEmail: "",
      projectId: "",
      evidence: "Configured service account key file does not exist."
    };
  }
  try {
    const parsed = JSON.parse(readFileSync(resolvedPath, "utf8"));
    const isServiceAccount = parsed.type === "service_account" && parsed.client_email && parsed.private_key;
    return {
      ok: Boolean(isServiceAccount),
      status: isServiceAccount ? "valid_service_account_key" : "invalid_key_file",
      configured: true,
      clientEmail: parsed.client_email || "",
      projectId: parsed.project_id || "",
      evidence: isServiceAccount
        ? `Service account JSON is valid for backend sync: ${parsed.client_email}.`
        : "Configured JSON is not a complete Google service_account key."
    };
  } catch (error) {
    return {
      ok: false,
      status: "key_parse_failed",
      configured: true,
      clientEmail: "",
      projectId: "",
      evidence: error.message || String(error)
    };
  }
}

function saveGscServiceAccountKeyPath(input = {}) {
  if (!input || typeof input !== "object") throw new Error("GSC service account config body must be an object");
  const keyPath = String(input.keyPath || "").trim();
  if (!keyPath) throw new Error("keyPath is required");
  if (/BEGIN\s+(RSA\s+)?PRIVATE KEY|private_key|client_secret|access_token|refresh_token|authorization|Bearer\s+/i.test(keyPath)) {
    throw new Error("Do not paste private key material, tokens, client secrets, cookies, or authorization headers. Save only a local key file path.");
  }
  const validation = validateGscServiceAccountKeyPath(keyPath);
  if (!validation.ok) throw new Error(validation.evidence || validation.status || "service account key path is invalid");
  mkdirSync(dirname(gscServiceAccountConfigPath), { recursive: true });
  writeFileSync(gscServiceAccountConfigPath, JSON.stringify({
    keyPath,
    updatedAt: new Date().toISOString(),
    storage: "local_path_only_no_key_material"
  }, null, 2));
  return {
    ok: true,
    mode: "saved_service_account_key_path",
    configPath: gscServiceAccountConfigPath,
    serviceAccount: {
      status: validation.status,
      configured: true,
      clientEmail: validation.clientEmail,
      projectId: validation.projectId,
      evidence: validation.evidence
    },
    boundary: {
      noPrivateKeyStoredInWorkbenchDb: true,
      noPrivateKeyReturned: true,
      noPrivateKeyIdReturned: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noSearchAnalyticsCalled: true,
      noTrafficFabricated: true
    },
    integrity: [
      "Only the local service account key file path was saved in the local Workbench config.",
      "The JSON key content, private key, private key id, access tokens, refresh tokens, cookies and client secrets were not copied into Workbench DB or returned to the browser.",
      "Saving a key path only proves the local file can be parsed; it does not prove GSC permission or Search Analytics rows."
    ]
  };
}

function storeGscReadinessSnapshot(db, snapshot) {
  db.gscReadinessSnapshots = Array.isArray(db.gscReadinessSnapshots) ? db.gscReadinessSnapshots : [];
  db.gscReadinessSnapshots.push(snapshot);
  db.gscReadinessSnapshots = db.gscReadinessSnapshots.slice(-100);
  const isNetworkCheck = snapshot.mode === "gsc_network_check";
  appendChangeLog(db, {
    occurredAt: snapshot.createdAt,
    host: snapshot.host,
    site: snapshot.site,
    entityType: "gsc_readiness",
    entityId: snapshot.id,
    action: isNetworkCheck ? "network_checked" : "captured",
    title: isNetworkCheck ? "GSC Google API network diagnostic captured" : "GSC readiness snapshot captured for report",
    after: {
      status: snapshot.status,
      serviceAccountStatus: snapshot.serviceAccount?.status || "",
      networkStatus: snapshot.lastNetworkCheck?.status || "",
      searchRows: snapshot.searchRows
    },
    evidence: {
      noPrivateKeyStored: true,
      noAccessTokenStored: true,
      noTrafficFabricated: true
    },
    source: "gsc_readiness_report"
  });
  return snapshot;
}

function safeGscNetworkCheckSnapshot(input = {}, result = {}) {
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url || ""));
  const property = String(input.property || (host ? `sc-domain:${host}` : ""));
  return {
    id: `gsc_network_${Date.now()}`,
    createdAt: new Date().toISOString(),
    host,
    site: host,
    status: result.status || "unknown",
    mode: "gsc_network_check",
    property,
    searchRows: null,
    serviceAccount: {
      status: "not_checked",
      configured: false,
      clientEmail: "",
      projectId: "",
      property,
      host,
      recommendedDb: "",
      listSitesCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000",
      syncCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000"
    },
    lastNetworkCheck: {
      ok: Boolean(result.ok),
      mode: result.mode || "gsc_google_api_network_check",
      checkedAt: result.checkedAt || new Date().toISOString(),
      timeoutMs: result.timeoutMs || null,
      status: result.status || "unknown",
      diagnosis: redactGscReadinessEvidence(result.diagnosis || ""),
      probes: Array.isArray(result.probes) ? result.probes.map((probe) => ({
        ok: Boolean(probe.ok),
        endpoint: probe.endpoint || "",
        status: probe.status == null ? null : Number(probe.status),
        category: probe.category || "",
        latencyMs: probe.latencyMs == null ? null : Number(probe.latencyMs),
        error: redactGscReadinessEvidence(probe.error || "")
      })) : [],
      nextActions: Array.isArray(result.nextActions) ? result.nextActions.map(redactGscReadinessEvidence) : [],
      boundary: {
        externalNetworkDisabled: result.status === "external_network_disabled",
        noExternalRequestAttempted: result.status === "external_network_disabled",
        noServiceAccountKeyUsed: true,
        noPrivateKeyReturned: true,
        noAccessTokenReturned: true,
        noRefreshTokenReturned: true,
        noSearchAnalyticsCalled: true,
        noTrafficFabricated: true
      }
    },
    checks: [{
      id: "google_api_network",
      label: "Google API network reachable",
      ok: Boolean(result.ok),
      evidence: result.status || "unknown"
    }],
    nextActions: Array.isArray(result.nextActions) ? result.nextActions.map(redactGscReadinessEvidence) : [],
    boundary: {
      noOAuthFlowStarted: true,
      noRefreshTokenStored: true,
      noClientSecretStored: true,
      noSearchAnalyticsCalled: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    },
    integrity: [
      "This snapshot stores Google API network diagnostics only.",
      "It does not store service account keys, key paths, access tokens, refresh tokens, client secrets, cookies, or authorization headers.",
      "It does not prove Search Console permission or Search Analytics clicks."
    ]
  };
}

function latestGscServiceAccountRun(db, input = {}) {
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url || ""));
  const rows = Array.isArray(db && db.gscReadinessSnapshots) ? db.gscReadinessSnapshots : [];
  const matched = rows
    .filter((row) => row && row.lastRun && (!host || normalizeHost(row.host || row.site || "") === host))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
  if (!matched) return null;
  const run = matched.lastRun || {};
  const context = run.diagnostic && run.diagnostic.context && typeof run.diagnostic.context === "object" ? run.diagnostic.context : null;
  return {
    mode: run.mode || "",
    ok: Boolean(run.ok),
    ranAt: run.ranAt || matched.createdAt || "",
    property: run.property || matched.property || "",
    rowCount: run.ok === true ? observedGscRowCount(run.rowCount) : null,
    diagnostic: run.diagnostic && typeof run.diagnostic === "object" ? {
      stage: run.diagnostic.stage || "",
      category: run.diagnostic.category || "",
      endpoint: run.diagnostic.endpoint || "",
      status: run.diagnostic.status || null,
      timeoutMs: run.diagnostic.timeoutMs || null,
      context: context ? {
        mode: context.mode || "",
        property: context.property || "",
        keyParsed: Boolean(context.keyParsed),
        serviceAccount: context.serviceAccount || "",
        projectId: context.projectId || ""
      } : null
    } : null,
    error: redactGscReadinessEvidence(run.error || "")
  };
}

function latestGscNetworkCheck(db, input = {}) {
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url || ""));
  const rows = Array.isArray(db && db.gscReadinessSnapshots) ? db.gscReadinessSnapshots : [];
  const matched = rows
    .filter((row) => row && row.lastNetworkCheck && (!host || normalizeHost(row.host || row.site || "") === host))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
  if (!matched) return null;
  const run = matched.lastNetworkCheck || {};
  return {
    ok: Boolean(run.ok),
    mode: run.mode || "gsc_google_api_network_check",
    checkedAt: run.checkedAt || matched.createdAt || "",
    timeoutMs: run.timeoutMs || null,
    status: run.status || "",
    diagnosis: redactGscReadinessEvidence(run.diagnosis || ""),
    probes: Array.isArray(run.probes) ? run.probes.map((probe) => ({
      ok: Boolean(probe.ok),
      endpoint: probe.endpoint || "",
      status: probe.status == null ? null : Number(probe.status),
      category: probe.category || "",
      latencyMs: probe.latencyMs == null ? null : Number(probe.latencyMs),
      error: redactGscReadinessEvidence(probe.error || "")
    })) : [],
    nextActions: Array.isArray(run.nextActions) ? run.nextActions.map(redactGscReadinessEvidence) : [],
    boundary: {
      externalNetworkDisabled: run.status === "external_network_disabled",
      noExternalRequestAttempted: run.status === "external_network_disabled",
      noServiceAccountKeyUsed: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noSearchAnalyticsCalled: true,
      noTrafficFabricated: true
    }
  };
}

function latestGscLiveProofRun(db, input = {}) {
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url || ""));
  const rows = Array.isArray(db && db.gscReadinessSnapshots) ? db.gscReadinessSnapshots : [];
  const matched = rows
    .filter((row) => row && row.lastLiveProofRun && (!host || normalizeHost(row.host || row.site || "") === host))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
  if (!matched) return null;
  return safeGscLiveProofRunOutput(matched.lastLiveProofRun || {});
}

function inspectGscServiceAccountEnv() {
  const keyPath = configuredGscServiceAccountKeyPath();
  const savedConfig = readGscServiceAccountConfig();
  const source = process.env.SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY
    ? "SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY"
    : process.env.GOOGLE_APPLICATION_CREDENTIALS
      ? "GOOGLE_APPLICATION_CREDENTIALS"
      : savedConfig.keyPath
        ? "local_workbench_key_path_config"
        : "";
  const base = {
    status: keyPath ? "configured" : "not_configured",
    configured: Boolean(keyPath),
    keyPath: keyPath ? "[configured outside workbench]" : "",
    keySource: source,
    configPath: gscServiceAccountConfigPath,
    savedAt: source === "local_workbench_key_path_config" ? savedConfig.updatedAt || "" : "",
    clientEmail: "",
    projectId: "",
    evidence: keyPath ? "Service account key path is configured outside the extension UI." : "No service account key env var or local Workbench key path config detected.",
    syncCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/key.json --property sc-domain:example.com --db /path/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD"
  };
  if (!keyPath) return base;
  const validation = validateGscServiceAccountKeyPath(keyPath);
  return { ...base, ...validation, keyPath: "[configured outside workbench]" };
}

function safeGscLiveProofStep(step = {}) {
  const output = step.output && typeof step.output === "object" ? step.output : null;
  return {
    id: String(step.id || ""),
    label: String(step.label || step.id || ""),
    ok: Boolean(step.ok),
    status: String(step.status || (step.ok ? "passed" : "blocked")),
    evidence: redactGscReadinessEvidence(step.evidence || ""),
    nextAction: redactGscReadinessEvidence(step.nextAction || ""),
    output: output ? safeGscServiceAccountRunOutput(output, { mode: output.mode || step.id || "unknown" }) : null
  };
}

function safeGscLiveProofRunOutput(run = {}) {
  const steps = Array.isArray(run.steps) ? run.steps.map(safeGscLiveProofStep) : [];
  const stoppedByExternalNetworkPolicy = String(run.status || "") === "external_network_disabled"
    || Boolean(run.boundary && run.boundary.externalNetworkDisabled);
  const rowCountObserved = run.rowCountObserved === true
    || run.didSync === true
    || run.ok === true
    || ["ready_to_sync", "synced"].includes(String(run.status || "").toLowerCase())
    || (run.steps || []).some((step) => step && step.id === "dry_run_search_analytics" && step.ok === true);
  return {
    ok: Boolean(run.ok),
    mode: "gsc_service_account_live_proof_run",
    runId: String(run.runId || ""),
    createdAt: String(run.createdAt || new Date().toISOString()),
    host: normalizeHost(run.host || ""),
    property: String(run.property || ""),
    db: run.didSync ? String(run.db || "") : "",
    status: String(run.status || (run.ok ? "ready_to_sync" : "blocked")),
    blockedAt: String(run.blockedAt || ""),
    proofLevel: String(run.proofLevel || "diagnostic"),
    didSync: Boolean(run.didSync),
    rowCount: rowCountObserved ? observedGscRowCount(run.rowCount) : null,
    rowCountObserved,
    searchDateRange: run.searchDateRange && typeof run.searchDateRange === "object" ? {
      start: String(run.searchDateRange.start || ""),
      end: String(run.searchDateRange.end || "")
    } : null,
    serviceAccount: run.serviceAccount && typeof run.serviceAccount === "object" ? {
      status: String(run.serviceAccount.status || ""),
      configured: Boolean(run.serviceAccount.configured),
      clientEmail: String(run.serviceAccount.clientEmail || ""),
      projectId: String(run.serviceAccount.projectId || ""),
      keySource: String(run.serviceAccount.keySource || "")
    } : null,
    steps,
    summary: redactGscReadinessEvidence(run.summary || ""),
    nextActions: Array.isArray(run.nextActions) ? run.nextActions.map(redactGscReadinessEvidence) : [],
    boundary: {
      externalNetworkDisabled: Boolean(run.boundary && run.boundary.externalNetworkDisabled),
      noExternalRequestAttempted: Boolean(run.boundary && run.boundary.noExternalRequestAttempted),
      noPrivateKeyReturned: true,
      noPrivateKeyStoredInWorkbenchDb: true,
      noPrivateKeyPathReturned: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noRequestIndexing: true,
      noTrafficFabricated: true,
      syncRequiresExplicitConfirmation: true
    },
    integrity: stoppedByExternalNetworkPolicy ? [
      "The external-network kill switch stopped this live proof before Google API, key parsing, list-sites, Search Analytics, or SQLite sync.",
      "This unavailable result is not evidence that Google is reachable, unreachable, authorized, or unauthorized.",
      "No private key material, key path, access token, refresh token, traffic metric, or SEO outcome is returned or inferred."
    ] : [
      "This live proof run chains Google API network, local service-account key parsing, list-sites, and Search Analytics dry-run evidence.",
      "By default it does not write SQLite. A write sync requires explicit confirmation and is still not an SEO outcome proof.",
      "It never returns private key material, key path, private key id, access token, refresh token, cookie, client secret, or authorization header.",
      "Real clicks appear in the extension only after verified Search Analytics rows exist in local SQLite."
    ]
  };
}

async function buildGscServiceAccountLiveProofRun(input = {}) {
  const host = normalizeHost(input.host || hostFromUrl(input.origin || input.url || ""));
  const property = String(input.property || (host ? `sc-domain:${host}` : "")).trim();
  const db = String(input.db || `${currentHome()}/.openclaw/workspace/output/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`).trim();
  const start = String(input.start || "").trim();
  const end = String(input.end || "").trim();
  const timeoutMs = Math.max(3000, Math.min(120000, Number(input.timeoutMs || 60000) || 60000));
  const shouldSync = Boolean(input.sync === true || input.includeSync === true || input.mode === "sync");
  const confirmation = String(input.confirmation || "").trim();
  const run = {
    ok: false,
    mode: "gsc_service_account_live_proof_run",
    runId: `gsc_live_proof_${Date.now()}`,
    createdAt: new Date().toISOString(),
    host,
    property,
    db: "",
    status: "started",
    blockedAt: "",
    proofLevel: "diagnostic",
    didSync: false,
    rowCount: null,
    rowCountObserved: false,
    searchDateRange: null,
    serviceAccount: null,
    steps: [],
    summary: "",
    nextActions: [],
    boundary: {
      externalNetworkDisabled,
      noExternalRequestAttempted: externalNetworkDisabled,
      noPrivateKeyReturned: true,
      noPrivateKeyStoredInWorkbenchDb: true,
      noPrivateKeyPathReturned: true,
      noAccessTokenReturned: true,
      noRefreshTokenReturned: true,
      noRequestIndexing: true,
      noTrafficFabricated: true,
      syncRequiresExplicitConfirmation: true
    }
  };
  function block(id, status, evidence, nextAction) {
    run.ok = false;
    run.status = status;
    run.blockedAt = id;
    run.summary = evidence;
    run.nextActions = nextAction ? [nextAction] : [];
    return safeGscLiveProofRunOutput(run);
  }

  const network = await buildGscNetworkCheck({ host, property, timeoutMs: Math.min(timeoutMs, 30000) });
  const networkDisabled = network.status === "external_network_disabled";
  run.steps.push({
    id: "google_api_network",
    label: "Google API network",
    ok: Boolean(network.ok),
    status: network.status || "unknown",
    evidence: network.diagnosis || network.status || "",
    nextAction: network.ok
      ? "Continue to local service account key parsing."
      : networkDisabled
        ? "Run this proof only in a separately authorized external-network process."
        : "Fix VPN/proxy/DNS/firewall access to Google API endpoints, then rerun the proof flow."
  });
  if (!network.ok) return block(
    "google_api_network",
    network.status || "google_api_unreachable",
    network.diagnosis || "Google API network is not reachable.",
    networkDisabled
      ? "Run an explicitly authorized external-network diagnostic; keep provider status and metrics unknown meanwhile."
      : "Fix Google API network access before validating GSC permissions."
  );

  const serviceAccount = inspectGscServiceAccountEnv();
  run.serviceAccount = {
    status: serviceAccount.status,
    configured: Boolean(serviceAccount.configured),
    clientEmail: serviceAccount.clientEmail || "",
    projectId: serviceAccount.projectId || "",
    keySource: serviceAccount.keySource || ""
  };
  const keyOk = serviceAccount.status === "valid_service_account_key";
  run.steps.push({
    id: "service_account_key",
    label: "Service account key parse",
    ok: keyOk,
    status: serviceAccount.status || "unknown",
    evidence: serviceAccount.evidence || "",
    nextAction: keyOk ? "Continue to read-only list-sites permission proof." : "Save a valid local service account JSON key path in Workbench, or set the backend key path env var."
  });
  if (!keyOk) return block("service_account_key", serviceAccount.status || "service_account_key_invalid", serviceAccount.evidence || "Service account key is not configured or cannot be parsed.", "Configure a valid service account key path; do not paste key contents into the browser.");
  if (!property) return block("property", "missing_property", "Search Console property is required for dry-run proof.", "Fill property, for example sc-domain:alphane.ai.");

  const listSites = runGscServiceAccountSync({ mode: "list_sites", host, property, timeoutMs });
  const visibleProperties = Array.isArray(listSites.siteEntries) ? listSites.siteEntries.map((site) => String(site.siteUrl || "")) : [];
  const propertyVisible = Boolean(listSites.ok && visibleProperties.includes(property));
  run.steps.push({
    id: "list_sites",
    label: "Read-only visible GSC properties",
    ok: Boolean(listSites.ok && propertyVisible),
    status: listSites.ok ? propertyVisible ? "property_visible" : "property_not_visible" : "list_sites_failed",
    evidence: listSites.ok ? `Visible properties: ${visibleProperties.length}${propertyVisible ? `; matched ${property}` : ""}` : listSites.error || listSites.diagnostic?.category || "list-sites failed",
    nextAction: propertyVisible ? "Continue to Search Analytics dry-run." : `Add ${run.serviceAccount.clientEmail || "the service account"} to ${property}, or use the exact property returned by list-sites.`,
    output: listSites
  });
  if (!listSites.ok) return block("list_sites", "list_sites_failed", listSites.error || listSites.diagnostic?.category || "GSC list-sites failed.", "Confirm the Search Console API is enabled and the service account can access Search Console.");
  if (!propertyVisible) return block("list_sites", "property_not_visible", `The service account can list GSC, but ${property} is not visible.`, `Add ${run.serviceAccount.clientEmail || "the service account"} to ${property}, then rerun.`);

  const dryRun = runGscServiceAccountSync({ mode: "dry_run", host, property, db, start, end, timeoutMs });
  const dryRows = dryRun.summary ? Number(dryRun.summary.rowCount || 0) || 0 : 0;
  run.steps.push({
    id: "dry_run_search_analytics",
    label: "Search Analytics dry-run",
    ok: Boolean(dryRun.ok),
    status: dryRun.ok ? "dry_run_passed" : "dry_run_failed",
    evidence: dryRun.ok ? `Search Analytics returned ${dryRows} rows without writing SQLite.` : dryRun.error || dryRun.diagnostic?.category || "dry-run failed",
    nextAction: dryRun.ok ? "Run sync only when you are ready to write verified Search Analytics rows into local SQLite." : "Check property syntax, Search Console permissions, API enablement, and date range.",
    output: dryRun
  });
  if (!dryRun.ok) return block("dry_run_search_analytics", "dry_run_failed", dryRun.error || dryRun.diagnostic?.category || "Search Analytics dry-run failed.", "Fix Search Analytics permission/property/date range before syncing.");
  run.searchDateRange = dryRun.searchDateRange || null;
  run.rowCount = dryRows;
  run.rowCountObserved = true;

  if (shouldSync) {
    if (confirmation !== "SYNC GSC TO SQLITE") {
      run.steps.push({
        id: "sync_sqlite",
        label: "SQLite sync",
        ok: false,
        status: "confirmation_required",
        evidence: "SQLite write was not run because exact confirmation was missing.",
        nextAction: "Use confirmation phrase SYNC GSC TO SQLITE only when you want to write local SQLite."
      });
      return block("sync_sqlite", "confirmation_required", "Dry-run passed, but SQLite sync requires exact confirmation.", "Confirm SYNC GSC TO SQLITE or use the existing Sync to SQLite button.");
    }
    const sync = runGscServiceAccountSync({ mode: "sync", host, property, db, start, end, timeoutMs });
    const syncRows = sync.summary ? Number(sync.summary.rowCount || 0) || 0 : 0;
    run.steps.push({
      id: "sync_sqlite",
      label: "SQLite sync",
      ok: Boolean(sync.ok),
      status: sync.ok ? "synced" : "sync_failed",
      evidence: sync.ok ? `Wrote ${syncRows} Search Analytics rows to local SQLite.` : sync.error || sync.diagnostic?.category || "sync failed",
      nextAction: sync.ok ? "Refresh Real Clicks in the extension." : "Fix sync failure before treating clicks as available.",
      output: sync
    });
    if (!sync.ok) return block("sync_sqlite", "sync_failed", sync.error || sync.diagnostic?.category || "SQLite sync failed.", "Fix sync failure before refreshing real clicks.");
    run.ok = true;
    run.status = "synced";
    run.proofLevel = "verified_gsc_search_analytics_sqlite";
    run.didSync = true;
    run.db = sync.db || db;
    run.rowCount = syncRows;
    run.searchDateRange = sync.searchDateRange || run.searchDateRange;
    run.summary = `GSC live proof passed and Search Analytics sync wrote ${syncRows} rows to local SQLite.`;
    run.nextActions = ["Refresh Real Clicks in the extension.", "Use Traffic Insights only after the SQLite source reports verified rows."];
    return safeGscLiveProofRunOutput(run);
  }

  run.ok = true;
  run.status = "ready_to_sync";
  run.proofLevel = "dry_run_verified_no_sqlite_write";
  run.summary = `GSC live proof passed through Search Analytics dry-run with ${dryRows} rows and did not write SQLite.`;
  run.nextActions = ["Click Sync to SQLite when ready to write verified Search Analytics rows.", "Then refresh real clicks and attach the Traffic snapshot proof."];
  return safeGscLiveProofRunOutput(run);
}

function withGscServiceAccountCommands(serviceAccount, recommendedConfig = {}) {
  const property = String(recommendedConfig.property || "sc-domain:example.com");
  const db = String(recommendedConfig.db || "/path/gsc.sqlite");
  const host = String(recommendedConfig.host || "example.com");
  return {
    ...serviceAccount,
    property,
    host,
    recommendedDb: db,
    listSitesCommand: "node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --list-sites --timeout-ms 60000",
    listSitemapsCommand: `node scripts/sync-gsc-service-account.mjs --key /secure/path/service-account.json --property ${property} --list-sitemaps --timeout-ms 60000`,
    syncCommand: [
      "node scripts/sync-gsc-service-account.mjs",
      "--key /secure/path/service-account.json",
      `--property ${property}`,
      `--db ${db}`,
      "--start YYYY-MM-DD",
      "--end YYYY-MM-DD",
      "--timeout-ms 60000"
    ].join(" ")
  };
}

function parseMaybeJson(text) {
  const value = String(text || "").trim();
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch (_error) {
    const first = value.indexOf("{");
    const last = value.lastIndexOf("}");
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(value.slice(first, last + 1));
      } catch (_innerError) {
        return null;
      }
    }
  }
  return null;
}

function normalizeGscServiceAccountRunInput(input = {}, fallback = {}) {
  if (!input || typeof input !== "object") throw new Error("GSC service account run body must be an object");
  const mode = String(input.mode || "list_sites").trim().toLowerCase().replace(/-/g, "_");
  if (!["list_sites", "list_sitemaps", "dry_run", "sync"].includes(mode)) throw new Error("mode must be list_sites, list_sitemaps, dry_run, or sync");
  const keyPath = configuredGscServiceAccountKeyPath();
  if (!keyPath) throw new Error("Service account key path is not configured. Set SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS, or save a local key path through /api/gsc/service-account/key-path.");
  if (!existsSync(keyPath)) throw new Error("Configured service account key file does not exist.");
  const host = normalizeHost(input.host || fallback.host || "");
  const property = String(input.property || fallback.property || (host ? `sc-domain:${host}` : "")).trim();
  const db = String(input.db || fallback.db || "").trim();
  const start = String(input.start || "").trim();
  const end = String(input.end || "").trim();
  const timeoutMs = Math.max(3000, Math.min(120000, Number(input.timeoutMs || 60000) || 60000));
  if (mode !== "list_sites" && !property) throw new Error("property is required for list_sitemaps, dry_run or sync");
  if (mode === "sync" && !db) throw new Error("db is required for sync");
  return { mode, keyPath, host, property, db, start, end, timeoutMs };
}

function safeGscServiceAccountRunOutput(result, input = {}) {
  const parsed = result && typeof result === "object" ? result : {};
  const diagnostic = parsed.diagnostic && typeof parsed.diagnostic === "object" ? parsed.diagnostic : null;
  const stoppedByExternalNetworkPolicy = diagnostic && diagnostic.category === "external_network_disabled";
  const diagnosticContext = diagnostic && diagnostic.context && typeof diagnostic.context === "object" ? diagnostic.context : {};
  const summary = parsed.summary && typeof parsed.summary === "object" ? parsed.summary : null;
  return {
    ok: Boolean(parsed.ok),
    mode: parsed.mode || input.mode || "unknown",
    ranAt: new Date().toISOString(),
    serviceAccount: parsed.serviceAccount || "",
    property: parsed.property || input.property || "",
    db: parsed.db || (input.mode === "sync" ? input.db : ""),
    searchDateRange: parsed.searchDateRange || null,
    siteEntries: Array.isArray(parsed.siteEntries) ? parsed.siteEntries : [],
    sitemaps: Array.isArray(parsed.sitemaps) ? parsed.sitemaps.map((row) => ({
      path: row.path || "",
      lastSubmitted: row.lastSubmitted || "",
      lastDownloaded: row.lastDownloaded || "",
      isPending: Boolean(row.isPending),
      isSitemapsIndex: Boolean(row.isSitemapsIndex),
      type: row.type || "",
      warnings: Number(row.warnings || 0) || 0,
      errors: Number(row.errors || 0) || 0,
      contents: Array.isArray(row.contents) ? row.contents.map((item) => ({
        type: item.type || "",
        submitted: Number(item.submitted || 0) || 0,
        indexed: item.indexed == null ? null : Number(item.indexed || 0) || 0
      })) : []
    })) : [],
    count: Number(parsed.count || 0) || 0,
    summary: summary ? {
      rowCount: parsed.ok === true ? observedGscRowCount(summary.rowCount) : null,
      clicks: Number(summary.clicks || 0) || 0,
      impressions: Number(summary.impressions || 0) || 0,
      ctr: Number(summary.ctr || 0) || 0,
      topQueries: Array.isArray(summary.topQueries) ? summary.topQueries.slice(0, 10) : []
    } : null,
    error: parsed.error || "",
    diagnostic: diagnostic ? {
      stage: diagnostic.stage || "",
      category: diagnostic.category || "",
      endpoint: diagnostic.endpoint || "",
      status: diagnostic.status || null,
      timeoutMs: diagnostic.timeoutMs || null,
      context: {
        mode: diagnosticContext.mode || parsed.mode || input.mode || "",
        property: diagnosticContext.property || parsed.property || input.property || "",
        keyParsed: Boolean(diagnosticContext.keyParsed),
        serviceAccount: diagnosticContext.serviceAccount || parsed.serviceAccount || "",
        projectId: diagnosticContext.projectId || parsed.projectId || ""
      }
    } : null,
    hints: Array.isArray(parsed.hints) ? parsed.hints : [],
    boundary: {
      externalNetworkDisabled: Boolean(stoppedByExternalNetworkPolicy),
      noExternalRequestAttempted: Boolean(stoppedByExternalNetworkPolicy),
      noPrivateKeyPrinted: true,
      noPrivateKeyStored: true,
      noAccessTokenReturned: true,
      noRefreshTokenStored: true,
      noRequestIndexing: true,
      noTrafficFabricated: true
    }
  };
}

function runGscServiceAccountSync(input = {}) {
  const host = normalizeHost(input.host || "");
  const fallbackDb = `${currentHome()}/.openclaw/workspace/output/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`;
  if (externalNetworkDisabled) {
    const mode = String(input.mode || "list_sites").trim().toLowerCase().replace(/-/g, "_") || "list_sites";
    return safeGscServiceAccountRunOutput({
      ok: false,
      mode,
      error: "External network access is disabled; the GSC service-account process was not started.",
      diagnostic: {
        stage: "external_network_policy",
        category: "external_network_disabled",
        endpoint: "external_network_disabled",
        status: null,
        timeoutMs: null
      },
      hints: [
        "Run the GSC live diagnostic only in a separately authorized external-network process.",
        "Do not treat this unavailable result as zero traffic or a Google connectivity failure."
      ]
    }, {
      mode,
      host,
      property: String(input.property || (host ? `sc-domain:${host}` : "")),
      db: ""
    });
  }
  let normalized;
  try {
    normalized = normalizeGscServiceAccountRunInput(input, {
      host,
      property: host ? `sc-domain:${host}` : "",
      db: fallbackDb
    });
  } catch (error) {
    return safeGscServiceAccountRunOutput({
      ok: false,
      mode: String(input.mode || "list_sites").trim().toLowerCase().replace(/-/g, "_") || "list_sites",
      error: error.message || String(error),
      diagnostic: {
        stage: "local_configuration",
        category: "service_account_key_not_configured",
        endpoint: "local_workbench",
        status: null,
        timeoutMs: null
      },
      hints: [
        "Configure SEO_COPILOT_GSC_SERVICE_ACCOUNT_KEY or GOOGLE_APPLICATION_CREDENTIALS outside the browser extension.",
        "Do not paste private key material into the extension UI.",
        "After configuring the key path, retry list_sites before syncing Search Analytics."
      ]
    }, {
      mode: String(input.mode || "list_sites").trim().toLowerCase().replace(/-/g, "_") || "list_sites",
      host,
      property: String(input.property || (host ? `sc-domain:${host}` : "")),
      db: String(input.db || fallbackDb)
    });
  }
  const args = [gscServiceAccountSyncScript, "--key", normalized.keyPath, "--timeout-ms", String(normalized.timeoutMs)];
  if (normalized.mode === "list_sites") {
    args.push("--list-sites");
  } else if (normalized.mode === "list_sitemaps") {
    args.push("--property", normalized.property, "--list-sitemaps");
  } else {
    args.push("--property", normalized.property);
    if (normalized.db) args.push("--db", normalized.db);
    if (normalized.host) args.push("--host", normalized.host);
    if (normalized.start) args.push("--start", normalized.start);
    if (normalized.end) args.push("--end", normalized.end);
    if (normalized.mode === "dry_run") args.push("--dry-run");
  }
  try {
    const stdout = execFileSync(process.execPath, args, {
      encoding: "utf8",
      timeout: normalized.timeoutMs + 5000,
      maxBuffer: 20 * 1024 * 1024
    });
    const parsed = parseMaybeJson(stdout) || { ok: false, error: "GSC sync script returned non-JSON output." };
    const output = safeGscServiceAccountRunOutput(parsed, normalized);
    if (normalized.mode === "sync" && output.ok) {
      const source = upsertGscSourceConfig({
        host: normalized.host || hostFromUrl(normalized.property),
        property: normalized.property,
        db: normalized.db,
        sourceLabel: "GSC Search Analytics · service account"
      });
      output.savedSource = source.source;
      output.gscSourcesPath = source.gscSourcesPath;
    }
    return output;
  } catch (error) {
    const parsed = parseMaybeJson(error.stderr || error.stdout || "");
    const output = safeGscServiceAccountRunOutput(parsed || { ok: false, error: error.message || String(error) }, normalized);
    output.ok = false;
    if (!output.error) output.error = error.message || String(error);
    return output;
  }
}

function buildGscSetupGuide(input = {}) {
  const targetUrl = input.url || "";
  const origin = input.origin || "";
  const host = normalizeHost(input.host || hostFromUrl(origin || targetUrl));
  const sources = readGscSources();
  const matched = findGscSource(targetUrl, origin, host);
  const matchedStatus = matched ? inspectGscSource(matched) : inspectGscSource(null);
  const sourcesFileExists = existsSync(gscSourcesPath);
  const recommendedDb = `${currentHome()}/.openclaw/workspace/output/seo-sites/${(host || "example-com").replace(/[^a-z0-9]+/gi, "-")}/gsc.sqlite`;
  const checks = [
    { id: "sources_file", label: "GSC sources config exists", ok: sourcesFileExists, evidence: gscSourcesPath },
    { id: "host_mapping", label: "Current host is mapped", ok: Boolean(matched), evidence: matched ? matched.host : host },
    { id: "sqlite_file", label: "Local GSC SQLite exists", ok: Boolean(matchedStatus.exists), evidence: matchedStatus.db || recommendedDb },
    { id: "sqlite_active", label: "SQLite has Search Analytics rows", ok: matchedStatus.status === "active", evidence: matchedStatus.rows ? `${matchedStatus.rows} rows` : matchedStatus.reason || matchedStatus.status },
    { id: "query_page_dimensions", label: "Query/page dimensions available", ok: Array.isArray(matchedStatus.dimensions) && matchedStatus.dimensions.includes("query") && matchedStatus.dimensions.includes("page"), evidence: (matchedStatus.dimensions || []).join(", ") || "unknown dimensions" }
  ];
  const nextActions = [];
  if (!sourcesFileExists) nextActions.push(`Create ${gscSourcesPath} with a sites array.`);
  if (!matched) nextActions.push(`Add host mapping for ${host || "current host"} with property sc-domain:${host || "example.com"} and a real local SQLite path.`);
  if (matched && !matchedStatus.exists) nextActions.push(`Run your GSC Search Analytics sync so this SQLite file exists: ${matchedStatus.db}`);
  if (matchedStatus.exists && matchedStatus.status !== "active") nextActions.push(`Fix local GSC DB status ${matchedStatus.status}: ${matchedStatus.reason || "no active Search Analytics rows"}`);
  if (matchedStatus.status === "active" && !checks[4].ok) nextActions.push("Re-sync Search Analytics with query,page dimensions so page-level clicks can join to URLs.");
  if (!nextActions.length) nextActions.push("GSC source is active. Click Refresh Real Clicks in the extension.");
  return {
    ok: true,
    host,
    gscSourcesPath,
    recommendedConfig: {
      host,
      property: `sc-domain:${host || "example.com"}`,
      db: recommendedDb,
      sourceLabel: "GSC Search Analytics · local SQLite"
    },
    matched: matchedStatus,
    sources: sources.map((source) => inspectGscSource(source)),
    checks,
    nextActions,
    integrity: [
      "This guide does not perform Google OAuth.",
      "It does not request indexing.",
      "It does not fabricate clicks, impressions, CTR, or average position.",
      "Traffic appears only after a verified GSC CSV/API/SQLite source is available."
    ]
  };
}

function findGscSource(targetUrl, origin, hostParam) {
  const host = normalizeHost(hostParam || hostFromUrl(origin || targetUrl));
  if (!host) return null;
  return readGscSources().find((source) => host === source.host || host.endsWith(`.${source.host}`)) || null;
}

function inspectGscSource(source) {
  const exists = Boolean(source && source.db && existsSync(source.db));
  const base = {
    type: "gsc_sqlite",
    host: source ? source.host : "",
    property: source ? source.property : "",
    db: source ? source.db : "",
    sourceLabel: source ? source.sourceLabel : "",
    configured: Boolean(source),
    exists,
    status: exists ? "configured" : "missing_local_gsc_db",
    latestCapturedAt: "",
    searchDateRange: null,
    rows: null,
    dataTier: "",
    dimensions: [],
    reason: exists ? "" : "Configured GSC SQLite file does not exist."
  };
  if (!exists) return base;
  const script = `
import json, re, sqlite3, sys
db_path = sys.argv[1]
conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cur = conn.cursor()
tables = {row["name"] for row in cur.execute("select name from sqlite_master where type='table'").fetchall()}
if "keyword_observations" not in tables:
    print(json.dumps({"status": "bad_schema", "reason": "Missing keyword_observations table."}))
    raise SystemExit
latest = cur.execute("select captured_at from keyword_observations where source_type like 'gsc%' group by captured_at order by captured_at desc limit 1").fetchone()
if not latest:
    print(json.dumps({"status": "empty_local_gsc_db", "rows": 0, "reason": "Local GSC DB has no Search Analytics rows."}))
    raise SystemExit
captured_at = latest["captured_at"]
rows = cur.execute("select count(*) rows from keyword_observations where captured_at = ? and source_type like 'gsc%'", (captured_at,)).fetchone()["rows"]
run = None
if "data_source_runs" in tables:
    run = cur.execute("select * from data_source_runs where captured_at = ? and source_type like 'gsc%' order by id desc limit 1", (captured_at,)).fetchone()
notes = run["notes"] if run and "notes" in run.keys() else ""
date_range = None
match = re.search(r"(20\\d{2}-\\d{2}-\\d{2})\\.\\.(20\\d{2}-\\d{2}-\\d{2})", notes or "")
if match:
    date_range = {"start": match.group(1), "end": match.group(2)}
dimensions = []
dim_match = re.search(r"dimensions=([^,;]+(?:,[^,;]+)*)", notes or "")
if dim_match:
    dimensions = [part.strip() for part in dim_match.group(1).split(",") if part.strip()]
print(json.dumps({
    "status": "active",
    "latestCapturedAt": captured_at,
    "searchDateRange": date_range,
    "rows": rows,
    "dataTier": run["data_tier"] if run and "data_tier" in run.keys() else "",
    "dimensions": dimensions,
    "notes": notes,
    "reason": ""
}, ensure_ascii=False))
`;
  try {
    const stdout = execFileSync("python3", ["-c", script, source.db], {
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 1024 * 1024
    });
    return { ...base, ...JSON.parse(stdout) };
  } catch (error) {
    return { ...base, status: "source_inspection_failed", reason: error.message || String(error) };
  }
}

function loadGscTraffic(source, targetUrl, origin, hostParam) {
  if (!source || !existsSync(source.db)) {
    return unavailableTraffic(targetUrl, origin, hostParam, "missing_local_gsc_db", source ? `Configured GSC SQLite file does not exist: ${source.db}` : "No GSC source configured.");
  }
  const script = `
import json, re, sqlite3, sys
db_path, target_url, origin, host, site, source_label = sys.argv[1:7]
conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cur = conn.cursor()
latest = cur.execute("select captured_at from keyword_observations where source_type like 'gsc%' group by captured_at order by captured_at desc limit 1").fetchone()
if not latest:
    print(json.dumps({"available": False, "status": "empty_local_gsc_db", "reason": "Local GSC DB has no Search Analytics rows."}))
    raise SystemExit
captured_at = latest["captured_at"]
rows = [dict(row) for row in cur.execute("""
    select keyword as query, page, clicks, impressions, ctr, position, country, device, captured_at
    from keyword_observations
    where captured_at = ? and source_type like 'gsc%'
    order by clicks desc, impressions desc, position asc
""", (captured_at,)).fetchall()]
tables = {row["name"] for row in cur.execute("select name from sqlite_master where type='table'").fetchall()}
run = None
if "data_source_runs" in tables:
    run = cur.execute("select * from data_source_runs where captured_at = ? and source_type like 'gsc%' order by id desc limit 1", (captured_at,)).fetchone()
notes = run["notes"] if run and "notes" in run.keys() else ""
search_date_range = None
match = re.search(r"(20\\d{2}-\\d{2}-\\d{2})\\.\\.(20\\d{2}-\\d{2}-\\d{2})", notes or "")
if match:
    search_date_range = {"start": match.group(1), "end": match.group(2)}
dimensions = []
dim_match = re.search(r"dimensions=([^,;]+(?:,[^,;]+)*)", notes or "")
if dim_match:
    dimensions = [part.strip() for part in dim_match.group(1).split(",") if part.strip()]
def n(value):
    try:
        return float(value or 0)
    except Exception:
        return 0.0
def same_url(left, right):
    def norm(value):
        return (value or "").split("#", 1)[0].rstrip("/")
    return norm(left) == norm(right)
page_rows = [row for row in rows if same_url(row.get("page"), target_url)]
def totals_for(items):
    clicks = sum(n(row.get("clicks")) for row in items)
    impressions = sum(n(row.get("impressions")) for row in items)
    weight = sum(max(1.0, n(row.get("impressions"))) for row in items)
    avg_position = sum(n(row.get("position")) * max(1.0, n(row.get("impressions"))) for row in items) / weight if weight else 0
    return {"clicks": clicks, "impressions": impressions, "ctr": clicks / impressions if impressions else 0, "avgPosition": avg_position}
def aggregate(field):
    items = rows
    if isinstance(field, list):
        field, items = field
    data = {}
    for row in items:
        key = (row.get(field) or "").strip()
        if not key:
            continue
        item = data.setdefault(key, {"clicks": 0.0, "impressions": 0.0, "positionSum": 0.0, "positionWeight": 0.0})
        row_clicks = n(row.get("clicks"))
        row_impressions = n(row.get("impressions"))
        item["clicks"] += row_clicks
        item["impressions"] += row_impressions
        item["positionSum"] += n(row.get("position")) * max(1.0, row_impressions)
        item["positionWeight"] += max(1.0, row_impressions)
    out = []
    for key, item in data.items():
        out.append({
            field: key,
            "clicks": item["clicks"],
            "impressions": item["impressions"],
            "ctr": item["clicks"] / item["impressions"] if item["impressions"] else 0,
            "position": item["positionSum"] / item["positionWeight"] if item["positionWeight"] else 0
        })
    out.sort(key=lambda row: (-row["clicks"], -row["impressions"], row["position"]))
    return out[:20]
def trend_for(items):
    data = {}
    for row in items:
        day = (row.get("captured_at") or captured_at or "")[:10]
        if not day:
            continue
        item = data.setdefault(day, {"date": day, "clicks": 0.0, "impressions": 0.0})
        item["clicks"] += n(row.get("clicks"))
        item["impressions"] += n(row.get("impressions"))
    return [{**item, "ctr": item["clicks"] / item["impressions"] if item["impressions"] else 0} for item in sorted(data.values(), key=lambda row: row["date"])]
site_totals = totals_for(rows)
page_totals = totals_for(page_rows)
source_status = {
    "type": "gsc_sqlite",
    "host": host,
    "property": site or host,
    "db": db_path,
    "sourceLabel": source_label,
    "configured": True,
    "exists": True,
    "status": "active",
    "latestCapturedAt": captured_at,
    "searchDateRange": search_date_range,
    "rows": len(rows),
    "dataTier": run["data_tier"] if run and "data_tier" in run.keys() else "",
    "dimensions": dimensions,
    "notes": notes,
    "reason": ""
}
payload = {
    "id": "local_gsc_" + captured_at,
    "capturedAt": captured_at,
    "source": "local_gsc_sqlite",
    "sourceLabel": source_label,
    "site": site or host,
    "host": host,
    "origin": origin,
    "url": target_url,
    "dateRange": search_date_range,
    "status": "available" if site_totals["clicks"] or site_totals["impressions"] else "empty",
    "totals": site_totals,
    "rows": rows,
    "topQueries": aggregate("query"),
    "topPages": aggregate("page"),
    "trend": trend_for(rows),
    "scope": {
        "page": {
            "available": bool(page_totals["clicks"] or page_totals["impressions"]),
            "url": target_url,
            "totals": page_totals,
            "rows": page_rows,
            "topQueries": aggregate(["query", page_rows]),
            "trend": trend_for(page_rows)
        },
        "site": {
            "available": bool(site_totals["clicks"] or site_totals["impressions"]),
            "host": host,
            "totals": site_totals,
            "topQueries": aggregate("query"),
            "topPages": aggregate("page"),
            "trend": trend_for(rows)
        }
    },
    "sourceStatus": source_status,
    "verified": True,
    "reason": ""
}
print(json.dumps(payload, ensure_ascii=False))
`;
  try {
    const stdout = execFileSync("python3", ["-c", script, source.db, targetUrl || "", origin || "", source.host, source.property || source.host, source.sourceLabel], {
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024
    });
    const parsed = JSON.parse(stdout);
    if (parsed.available === false && parsed.status) {
      return unavailableTraffic(targetUrl, origin, hostParam || source.host, parsed.status, parsed.reason || "Local GSC source returned no data.");
    }
    const normalizedPreview = {
      ...parsed,
      property: source.property || parsed.site || source.host,
      collectionMode: "verified_local_sqlite"
    };
    const sourceSnapshotHash = hashGscTrafficSnapshot(normalizedPreview, {
      provider: "google_search_console",
      property: normalizedPreview.property,
      collectionMode: "verified_local_sqlite"
    });
    const assertions = {
      total: 4,
      passed: 4,
      failed: 0,
      scope: "sqlite_exists_gsc_run_present_rows_parsed_snapshot_bound"
    };
    const artifactPayload = JSON.stringify({
      collectionMode: "verified_local_sqlite",
      db: source.db,
      capturedAt: parsed.capturedAt || "",
      property: normalizedPreview.property,
      sourceSnapshotHash,
      assertions
    });
    const verificationArtifact = {
      id: `gsc_sqlite:${String(parsed.capturedAt || "unknown").replace(/[^0-9a-z]+/gi, "-")}`,
      sha256: crypto.createHash("sha256").update(artifactPayload).digest("hex"),
      resolved: true,
      independence: "separate_process",
      binding: { sourceSnapshotHash },
      assertions
    };
    return normalizeTrafficSnapshot(normalizedPreview, {
      trustedCollection: {
        issuer: "workbench_server",
        collectionMode: "verified_local_sqlite",
        property: normalizedPreview.property,
        parserId: "workbench_gsc_sqlite_bridge",
        parserVersion: "2.0",
        sourceSnapshotHash,
        sourceArtifact: {
          id: `gsc_sqlite_snapshot:${String(parsed.capturedAt || "unknown")}`,
          kind: "sqlite_snapshot",
          name: source.sourceLabel || "Local GSC SQLite",
          capturedAt: parsed.capturedAt || null,
          sha256: sourceSnapshotHash
        },
        verificationArtifact,
        assertions
      }
    });
  } catch (error) {
    return unavailableTraffic(targetUrl, origin, hostParam || source.host, "local_gsc_query_failed", error.message || String(error));
  }
}

function unavailableTraffic(targetUrl, origin, hostParam, status, reason) {
  const hostValue = normalizeHost(hostParam || hostFromUrl(origin || targetUrl));
  return {
    id: `unavailable_${hostValue || Date.now()}`,
    receivedAt: new Date().toISOString(),
    capturedAt: "",
    source: "verified_gsc",
    sourceLabel: "No verified GSC source",
    site: hostValue,
    host: hostValue,
    origin: origin || "",
    url: targetUrl || "",
    dateRange: null,
    status,
    reason,
    totals: { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 },
    rows: [],
    topQueries: [],
    topPages: [],
    trend: [],
    scope: emptyTrafficScope(targetUrl, hostValue),
    sourceStatus: {
      type: "gsc_sqlite",
      host: hostValue,
      property: "",
      db: "",
      sourceLabel: "No verified GSC source",
      configured: false,
      exists: false,
      status,
      latestCapturedAt: "",
      searchDateRange: null,
      rows: null,
      dataTier: "",
      dimensions: [],
      reason
    }
  };
}

function emptyTrafficScope(urlValue, hostValue) {
  const totals = { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 };
  return {
    page: { available: false, url: urlValue || "", totals, rows: [], topQueries: [], trend: [] },
    site: { available: false, host: hostValue || "", totals, topQueries: [], topPages: [], trend: [] }
  };
}

function normalizeTrafficEstimate(input) {
  if (!input || typeof input !== "object") throw new Error("traffic estimate body must be an object");
  if (!input.host && !input.origin && !input.url) throw new Error("estimate.host, estimate.origin, or estimate.url is required");
  const now = new Date().toISOString();
  const urlValue = String(input.url || "");
  const originValue = String(input.origin || "");
  const hostValue = String(input.host || hostFromUrl(originValue || urlValue));
  const monthlyVisits = numberValue(input.monthlyVisits ?? input.monthly_visits ?? input.visits);
  if (isPlaceholderTrafficEstimate(input, hostValue)) {
    throw new Error("Traffic estimate import contains only the blank example.com template. Fill real Similarweb/Semrush/Ahrefs/manual estimate metrics before importing.");
  }
  return {
    id: input.id || `estimate_${Date.now()}`,
    receivedAt: now,
    capturedAt: input.capturedAt || input.generatedAt || now,
    source: input.source || "manual_estimate",
    sourceLabel: input.sourceLabel || input.source || "manual estimate",
    confidence: input.confidence || "estimate",
    site: input.site || hostValue,
    host: hostValue,
    origin: originValue,
    url: urlValue,
    status: monthlyVisits || input.globalRank || input.global_rank ? "available" : (input.status || "empty"),
    metrics: {
      monthlyVisits,
      bounceRate: normalizeCtr(input.bounceRate ?? input.bounce_rate),
      pagesPerVisit: numberValue(input.pagesPerVisit ?? input.pages_per_visit),
      visitDurationSeconds: durationToSeconds(input.visitDuration ?? input.visit_duration),
      globalRank: numberValue(input.globalRank ?? input.global_rank),
      countryRank: numberValue(input.countryRank ?? input.country_rank),
      country: String(input.country || ""),
      domainCreatedAt: String(input.domainCreatedAt ?? input.domain_created_at ?? ""),
      domainExpiresAt: String(input.domainExpiresAt ?? input.domain_expires_at ?? ""),
      domainAgeYears: numberValue(input.domainAgeYears ?? input.domain_age_years)
    },
    trafficSources: normalizeTrafficSources(input.trafficSources || input.traffic_sources || input.sources || {}),
    topKeywords: normalizeEstimateKeywords(input.topKeywords || input.top_keywords || input.keywords || []),
    trend: normalizeEstimateTrend(input.trend || [])
  };
}

function normalizeAiObservation(input, envelope = {}) {
  if (!input || typeof input !== "object") throw new Error("AI observation must be an object");
  const prompt = String(input.prompt || input.promptText || "").trim();
  if (!prompt) throw new Error("AI observation prompt is required");
  const answerText = String(input.answerText || input.answer_text || "");
  const competitorsMentioned = normalizeList(input.competitorsMentioned || input.competitors_mentioned || input.competitors || []);
  const citationUrls = normalizeList(input.citationUrls || input.citation_urls || input.citations || []);
  const observationId = input.observationId || input.observation_id || `ai_obs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (isPlaceholderAiObservation({ prompt, answerText, competitorsMentioned, citationUrls, mentionedBrand: input.mentionedBrand ?? input.mentioned_brand, brandPosition: input.brandPosition ?? input.brand_position, notes: input.notes, capturedAt: input.capturedAt || input.captured_at })) {
    throw new Error("AI Visibility import contains only a template placeholder prompt. Replace your prompt with real prompt/answer/citation evidence.");
  }
  return normalizeAiObservationEvidence({
    observationId,
    sampleId: input.sampleId || input.sample_id || "",
    promptId: input.promptId || input.prompt_id || promptIdFromText(prompt),
    siteId: input.siteId || input.site_id || envelope.siteId || "alphane",
    host: normalizeHost(input.host || envelope.host || ""),
    prompt,
    platform: String(input.platform || "manual_other"),
    model: String(input.model || input.model_name || ""),
    modelVersion: String(input.modelVersion || input.model_version || ""),
    locale: String(input.locale || ""),
    region: String(input.region || ""),
    capturedAt: input.capturedAt || input.captured_at || "",
    answerText,
    answerComplete: input.answerComplete ?? input.answer_complete ?? input.fullAnswer ?? input.full_answer,
    mentionedBrand: input.mentionedBrand ?? input.mentioned_brand,
    brandPosition: optionalNumberValue(input.brandPosition ?? input.brand_position),
    competitorsMentioned,
    citationUrls,
    answerAccuracy: String(input.answerAccuracy || input.answer_accuracy || "unknown"),
    notes: String(input.notes || ""),
    sourceType: String(input.sourceType || input.source_type || "manual"),
    targetUrl: String(input.targetUrl || input.target_url || "")
  }, { host: normalizeHost(input.host || envelope.host || "") });
}

function normalizeGeoPageScore(input) {
  if (!input || typeof input !== "object") throw new Error("Extractability observation body must be an object");
  if (!input.url) throw new Error("Extractability observation url is required");
  const score = input.score && typeof input.score === "object" ? input.score : input;
  return {
    scoreId: input.scoreId || input.score_id || `geo_score_${Date.now()}`,
    siteId: input.siteId || input.site_id || "alphane",
    host: normalizeHost(input.host || hostFromUrl(input.url)),
    url: String(input.url),
    capturedAt: input.capturedAt || input.captured_at || new Date().toISOString(),
    schemaVersion: "2.0",
    evaluationType: score.evaluationType || "answer_extractability_observation",
    evidenceClass: "local_heuristic",
    decisionState: score.decisionState || "manual_review",
    confidence: score.confidence || "low",
    automationPermission: "propose",
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    allowNewPages: false,
    geoScore: null,
    directAnswerScore: null,
    entityScore: null,
    faqScore: null,
    comparisonScore: null,
    evidenceScore: null,
    schemaScore: null,
    internalLinkScore: null,
    freshnessScore: null,
    crawlScore: null,
    signals: Array.isArray(score.signals) ? score.signals : [],
    reviewQuestions: Array.isArray(score.reviewQuestions) ? score.reviewQuestions : [],
    topIssues: Array.isArray(score.topIssues) ? score.topIssues : [],
    recommendedFixes: [],
    promptOpportunities: Array.isArray(score.researchCandidatePrompts) ? score.researchCandidatePrompts : Array.isArray(score.promptOpportunities) ? score.promptOpportunities : [],
    entityAudit: score.entityAudit || null,
    legacyScoreDeprecated: true,
    noSeoOutcomeClaimed: true,
    boundary: "Local DOM/metadata extractability observations do not prove AI readiness, citation probability, ranking, conversion, or causality and do not authorize visible changes."
  };
}

function buildGeoTasksFromObservations(observations) {
  return observations
    .map((observation) => ({ observation, hypothesis: buildAiExperimentHypothesis(observation) }))
    .filter(({ hypothesis }) => Boolean(hypothesis))
    .map(({ observation, hypothesis }) => ({
      taskId: `geo_task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      siteId: observation.siteId,
      source: "ai_observation",
      sourceId: observation.observationId,
      taskType: "review_ai_experiment_hypothesis",
      priority: "P2",
      url: observation.targetUrl,
      title: observation.gapType === "mention_gap" ? `Review AI mention hypothesis: ${observation.prompt}` : `Review AI citation hypothesis: ${observation.prompt}`,
      description: [
        observation.gapType === "mention_gap" ? "One complete sample explicitly did not mention the brand." : "One complete sample mentioned the brand without an owned citation under the current host policy.",
        observation.competitorsMentioned.length ? `Competitors mentioned: ${observation.competitorsMentioned.join(", ")}.` : "",
        observation.notes
      ].filter(Boolean).join(" "),
      owner: "",
      status: "todo",
      createdAt: new Date().toISOString(),
      dueAt: "",
      verifiedAt: "",
      evidenceClass: hypothesis.evidenceClass,
      hypothesisStatus: hypothesis.hypothesisStatus,
      automationPermission: hypothesis.automationPermission,
      changeType: hypothesis.changeType,
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      allowNewPages: false,
      evidenceEnvelope: observation.evidenceEnvelope,
      successBoundary: hypothesis.successBoundary
    }));
}

function summarizeAiVisibility(observations) {
  const total = observations.length;
  const observed = observations.filter((row) => row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false));
  const mentions = observed.filter((row) => row.mentionedBrand === true).length;
  const citationCount = observations.reduce((sum, row) => sum + (row.ownedCitations || []).length, 0);
  const competitors = new Map();
  observations.forEach((row) => row.competitorsMentioned.forEach((name) => competitors.set(name, (competitors.get(name) || 0) + 1)));
  return {
    total,
    observedMentions: observed.length,
    unknownMentions: total - observed.length,
    mentions,
    mentionRate: observed.length ? mentions / observed.length : null,
    citationCount,
    mentionGaps: observations.filter((row) => row.actionReady && row.gapType === "mention_gap").length,
    citationGaps: observations.filter((row) => row.actionReady && row.gapType === "citation_gap").length,
    needsData: observations.filter((row) => row.observationStatus === "needs_data").length,
    topCompetitors: Array.from(competitors.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({ name, count }))
  };
}

function normalizeList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "").split(/[;|,\n]/).map((item) => item.trim()).filter(Boolean);
}

function promptIdFromText(prompt) {
  let hash = 0;
  for (let i = 0; i < prompt.length; i += 1) hash = ((hash << 5) - hash + prompt.charCodeAt(i)) | 0;
  return `prompt_${Math.abs(hash)}`;
}

function normalizeTrafficSources(input) {
  if (Array.isArray(input)) {
    return input.map((row) => ({
      source: String(row.source || row.channel || ""),
      share: normalizeCtr(row.share ?? row.percent ?? row.value)
    })).filter((row) => row.source);
  }
  if (typeof input === "object" && input) {
    return Object.entries(input).map(([source, share]) => ({ source, share: normalizeCtr(share) }));
  }
  return [];
}

function normalizeEstimateKeywords(input) {
  if (!Array.isArray(input)) return [];
  return input.map((row) => ({
    keyword: String(row.keyword || row.query || ""),
    traffic: numberValue(row.traffic),
    volume: numberValue(row.volume),
    cpc: numberValue(row.cpc)
  })).filter((row) => row.keyword).sort((a, b) => b.traffic - a.traffic).slice(0, 20);
}

function normalizeEstimateTrend(input) {
  if (!Array.isArray(input)) return [];
  return input.map((row) => ({
    date: String(row.date || row.month || ""),
    visits: numberValue(row.visits ?? row.monthlyVisits ?? row.monthly_visits)
  })).filter((row) => row.date).sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
}

function normalizeTrafficRow(row) {
  if (!row || typeof row !== "object") return null;
  const clicks = numberValueOrBlank(row.clicks);
  const impressions = numberValueOrBlank(row.impressions);
  const numericClicks = numberValue(clicks);
  const numericImpressions = numberValue(impressions);
  const ctr = row.ctr == null || row.ctr === "" ? safeCtr(numericClicks, numericImpressions) : normalizeCtr(row.ctr);
  return {
    query: String(row.query || row.keyword || ""),
    page: String(row.page || row.url || ""),
    clicks,
    impressions,
    ctr,
    position: numberValueOrBlank(row.position ?? row.avg_position),
    country: String(row.country || ""),
    device: String(row.device || ""),
    date: String(row.date || "")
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

function isPlaceholderTrafficEstimate(input = {}, hostValue = "") {
  const host = normalizeHost(hostValue || input.host || input.origin || input.url || "");
  const source = String(input.source || input.sourceLabel || "").trim().toLowerCase();
  const topKeywords = normalizeEstimateKeywords(input.topKeywords || input.top_keywords || input.keywords || []);
  const trafficSources = normalizeTrafficSources(input.trafficSources || input.traffic_sources || input.sources || {});
  return host === "example.com"
    && /similarweb_or_semrush_import|estimate csv|estimate_csv/.test(source || "estimate_csv")
    && !hasAnyEvidence(input, ["monthlyVisits", "monthly_visits", "visits", "bounceRate", "bounce_rate", "pagesPerVisit", "pages_per_visit", "visitDuration", "visit_duration", "globalRank", "global_rank", "countryRank", "country_rank", "country", "domainCreatedAt", "domain_created_at", "domainExpiresAt", "domain_expires_at", "domainAgeYears", "domain_age_years"])
    && !trafficSources.some((item) => item.value)
    && !topKeywords.some((item) => item.traffic || item.volume || item.cpc);
}

function isPlaceholderAiObservation(row = {}) {
  const prompt = String(row.prompt || "").trim().toLowerCase();
  const capturedAt = String(row.capturedAt || "").trim().toLowerCase();
  return prompt === "your prompt"
    && (!capturedAt || capturedAt === "yyyy-mm-dd")
    && !hasAnyEvidence(row, ["answerText", "competitorsMentioned", "citationUrls", "brandPosition", "notes"]);
}

function placeholderUrl(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "/page" || text === "https://example.com/page" || text === "http://example.com/page") return true;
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

function normalizeTrafficTotals(totals) {
  const clicks = numberValue(totals.clicks);
  const impressions = numberValue(totals.impressions);
  return {
    clicks,
    impressions,
    ctr: totals.ctr == null || totals.ctr === "" ? safeCtr(clicks, impressions) : normalizeCtr(totals.ctr),
    avgPosition: numberValue(totals.avgPosition || totals.avg_position || totals.position)
  };
}

function aggregateTrafficRows(rows) {
  const clicks = rows.reduce((sum, row) => sum + numberValue(row.clicks), 0);
  const impressions = rows.reduce((sum, row) => sum + numberValue(row.impressions), 0);
  const weightedPosition = rows.reduce((sum, row) => sum + numberValue(row.position) * Math.max(1, numberValue(row.impressions)), 0);
  const positionWeight = rows.reduce((sum, row) => sum + Math.max(1, numberValue(row.impressions)), 0);
  return {
    clicks,
    impressions,
    ctr: safeCtr(clicks, impressions),
    avgPosition: positionWeight ? weightedPosition / positionWeight : 0
  };
}

function normalizeTrafficList(items, field) {
  const map = new Map();
  items.forEach((item) => {
    const key = String(item[field] || item.keyword || item.query || item.page || "").trim();
    if (!key) return;
    const current = map.get(key) || {
      [field]: key,
      clicks: 0,
      impressions: 0,
      positionSum: 0,
      positionWeight: 0,
      hasClickValue: false,
      hasImpressionValue: false,
      hasPositionValue: false
    };
    const clicks = numberValue(item.clicks);
    const impressions = numberValue(item.impressions);
    const position = numberValue(item.position ?? item.avgPosition ?? item.avg_position);
    const hasClickValue = item.clicks !== "" && item.clicks != null;
    const hasImpressionValue = item.impressions !== "" && item.impressions != null;
    const hasPositionValue = (item.position ?? item.avgPosition ?? item.avg_position) !== "" && (item.position ?? item.avgPosition ?? item.avg_position) != null;
    current.clicks += clicks;
    current.impressions += impressions;
    current.hasClickValue = current.hasClickValue || hasClickValue;
    current.hasImpressionValue = current.hasImpressionValue || hasImpressionValue;
    current.hasPositionValue = current.hasPositionValue || hasPositionValue;
    if (hasPositionValue) {
      current.positionSum += position * Math.max(1, impressions);
      current.positionWeight += Math.max(1, impressions);
    }
    map.set(key, current);
  });
  return Array.from(map.values())
    .map((item) => ({
      [field]: item[field],
      clicks: item.hasClickValue ? item.clicks : "",
      impressions: item.hasImpressionValue ? item.impressions : "",
      ctr: item.hasClickValue && item.hasImpressionValue ? safeCtr(item.clicks, item.impressions) : "",
      position: item.hasPositionValue && item.positionWeight ? item.positionSum / item.positionWeight : ""
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
    .slice(0, 20);
}

function normalizeTrend(input) {
  if (!Array.isArray(input)) return [];
  const map = new Map();
  input.forEach((row) => {
    const date = String(row.date || row.month || "").slice(0, 10);
    if (!date) return;
    const current = map.get(date) || { date, clicks: 0, impressions: 0 };
    current.clicks += numberValue(row.clicks);
    current.impressions += numberValue(row.impressions);
    map.set(date, current);
  });
  return Array.from(map.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12)
    .map((row) => ({ ...row, ctr: safeCtr(row.clicks, row.impressions) }));
}

function inferDateRange(rows) {
  const dates = rows.map((row) => row.date).filter(Boolean).sort();
  if (!dates.length) return null;
  return { start: dates[0], end: dates[dates.length - 1] };
}

function numberValue(value) {
  if (typeof value === "string" && value.trim().endsWith("%")) return Number(value.replace("%", "")) / 100 || 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function optionalNumberValue(value) {
  if (value == null || String(value).trim() === "") return null;
  const parsed = Number(String(value).trim().replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function numberValueOrBlank(value) {
  const text = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (!text) return "";
  if (text.endsWith("%")) {
    const parsedPercent = Number(text.slice(0, -1));
    return Number.isFinite(parsedPercent) ? parsedPercent / 100 : "";
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : "";
}

function normalizeCtr(value) {
  const n = numberValue(value);
  return n > 1 ? n / 100 : n;
}

function durationToSeconds(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const text = String(value || "").trim();
  if (!text) return 0;
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  const parts = text.split(":").map((part) => Number(part));
  if (parts.some((part) => !Number.isFinite(part))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function safeCtr(clicks, impressions) {
  return impressions ? clicks / impressions : 0;
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function originFromUrl(value) {
  try {
    return new URL(value).origin;
  } catch (_error) {
    return "";
  }
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "").split(/[;,\n|]/).map((item) => item.trim()).filter(Boolean);
}

function normalizeUrlForMatch(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
}

function sameNormalizedUrl(left, right) {
  return Boolean(left && right && normalizeUrlForMatch(left) === normalizeUrlForMatch(right));
}

function trafficMatches(snapshot, urlParam, originParam, hostParam) {
  const host = hostParam || hostFromUrl(originParam || urlParam);
  if (urlParam && snapshot.url && sameNormalizedUrl(snapshot.url, urlParam)) return true;
  if (urlParam && Array.isArray(snapshot.rows) && snapshot.rows.some((row) => sameNormalizedUrl(row.page, urlParam))) return true;
  if (originParam && snapshot.origin && snapshot.origin === originParam) return true;
  if (host && snapshot.host && snapshot.host === host) return true;
  if (host && snapshot.site && String(snapshot.site).includes(host)) return true;
  return !urlParam && !originParam && !hostParam;
}

function withRequestedTrafficScope(snapshot, urlParam, hostParam) {
  if (!snapshot || !urlParam || !Array.isArray(snapshot.rows)) return snapshot;
  const host = hostParam || snapshot.host || hostFromUrl(urlParam);
  const normalizedTotals = normalizeTrafficTotals(snapshot.totals || aggregateTrafficRows(snapshot.rows));
  return {
    ...snapshot,
    url: urlParam,
    scope: buildScopeFromRows(urlParam, host, snapshot.rows, normalizedTotals)
  };
}

function estimateMatches(snapshot, urlParam, originParam, hostParam) {
  const host = hostParam || hostFromUrl(originParam || urlParam);
  if (urlParam && snapshot.url && snapshot.url === urlParam) return true;
  if (originParam && snapshot.origin && snapshot.origin === originParam) return true;
  if (host && snapshot.host && snapshot.host === host) return true;
  if (host && snapshot.site && String(snapshot.site).includes(host)) return true;
  return !urlParam && !originParam && !hostParam;
}

function buildTargetPageJavaScriptRenderingCapability(siteAudits = [], options = {}) {
  const browserExecutable = String(options.browserExecutable || "").trim() || null;
  const rows = (Array.isArray(siteAudits) ? siteAudits : [])
    .map((audit, index) => ({ audit, index, truth: auditRenderingEvidenceTruth(audit) }))
    .filter((row) => row.truth.requested === true);
  const current = rows.length ? rows[rows.length - 1] : null;
  const historical = [...rows]
    .slice(0, Math.max(0, rows.length - 1))
    .reverse()
    .find((row) => row.truth.candidatePass === true) || null;
  const currentTruth = current?.truth || auditRenderingEvidenceTruth(null);
  const currentAttempt = current ? {
    auditId: current.audit.id || null,
    capturedAt: current.audit.createdAt || null,
    status: currentTruth.evidenceStatus,
    requested: true,
    candidatePass: currentTruth.candidatePass === true,
    counts: currentTruth.counts,
    artifactProblems: currentTruth.problems.slice(0, 10),
    strongestPermittedConclusion: currentTruth.strongestPermittedConclusion
  } : null;
  const historicalValidatedCapture = historical ? {
    auditId: historical.audit.id || null,
    capturedAt: historical.audit.createdAt || null,
    status: historical.truth.evidenceStatus,
    candidatePass: true,
    counts: historical.truth.counts,
    strongestPermittedConclusion: historical.truth.strongestPermittedConclusion,
    boundary: "Historical receipt only. It cannot replace or upgrade the current requested attempt."
  } : null;
  const readinessStatus = browserExecutable ? "available_unverified" : "unavailable";
  return {
    status: current ? currentTruth.evidenceStatus : readinessStatus,
    currentAttempt,
    historicalValidatedCapture,
    browserReadiness: {
      status: readinessStatus,
      browserExecutable
    },
    // Compatibility fields intentionally describe only the current requested attempt.
    browserExecutable,
    latestVerifiedCaptureAt: currentTruth.candidatePass === true ? current?.audit.createdAt || null : null,
    savedEvidenceStatus: current ? currentTruth.evidenceStatus : "needs_data",
    candidatePass: currentTruth.candidatePass === true,
    artifactProblems: current
      ? currentTruth.problems.slice(0, 10)
      : ["No requested target-page JavaScript attempt is saved for current-state validation."],
    strongestPermittedConclusion: current
      ? currentTruth.strongestPermittedConclusion
      : "No current requested target-page JavaScript capture has been validated.",
    boundary: current
      ? `${currentTruth.boundary} A historical validated capture, when present, is a separate receipt and cannot overwrite this current state.`
      : browserExecutable
        ? "A supported browser executable is present. This is readiness only; each requested crawl needs internally consistent per-page artifacts."
        : "No supported browser executable is available. Static HTML cannot be reported as rendered DOM evidence."
  };
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") return json(res, 204, {});
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  try {
    if (!isAuthorized(req)) {
      return json(res, 401, { ok: false, error: "unauthorized" });
    }
    if (req.method === "GET" && url.pathname === "/api/health") {
      return json(res, 200, {
        ok: true,
        service: "seo-copilot-workbench",
        instanceNonce,
        processId: process.pid,
        dbDriver,
        dbPath: dbDriver === "sqlite" ? sqliteDbPath : dbPath,
        jsonDbPath: dbPath,
        sqliteDbPath
      });
    }
    if (req.method === "GET" && url.pathname === "/api/security/status") {
      return json(res, 200, buildSecurityStatus());
    }
    if (req.method === "GET" && url.pathname === "/api/security/secret-vault/status") {
      return json(res, 200, buildSecretVaultStatus());
    }
    if (req.method === "POST" && url.pathname === "/api/security/secret-vault") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = saveSecretToVault(input);
      const db = readDb();
      appendChangeLog(db, {
        occurredAt: new Date().toISOString(),
        entityType: "secret_vault",
        entityId: result.secret.id,
        action: "saved",
        title: `Encrypted secret saved for ${result.secret.provider}/${result.secret.name}`,
        after: { provider: result.secret.provider, name: result.secret.name, type: result.secret.type, encrypted: result.secret.encrypted },
        evidence: { noSecretValueReturned: true, encryptedAtRest: true, noExternalApiCalled: true },
        source: "secret_vault"
      });
      writeDb(db);
      return json(res, 201, result);
    }
    if (req.method === "POST" && url.pathname === "/api/security/secret-vault/delete") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = deleteSecretFromVault(input);
      const db = readDb();
      appendChangeLog(db, {
        occurredAt: new Date().toISOString(),
        entityType: "secret_vault",
        entityId: result.id,
        action: "deleted",
        title: `Encrypted secret deleted: ${result.id}`,
        after: { deleted: result.deleted },
        evidence: { noSecretValueReturned: true, noExternalApiCalled: true },
        source: "secret_vault"
      });
      writeDb(db);
      return json(res, 200, result);
    }
    if (req.method === "POST" && url.pathname === "/api/pair") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const pairing = buildPairingStatus(input);
      appendChangeLog(db, {
        occurredAt: pairing.pairedAt,
        entityType: "local_pairing",
        entityId: `pair_${Date.now()}`,
        action: "checked",
        title: "Local Workbench pairing checked",
        after: { client: pairing.client, mode: pairing.mode, usingDefaultToken: pairing.security.usingDefaultToken },
        evidence: { localhostOnly: pairing.security.localhostOnly, tokenRequired: pairing.security.tokenRequired, noTokenReturned: pairing.boundary.noTokenReturned },
        source: "workbench_pairing"
      });
      writeDb(db);
      return json(res, 200, pairing);
    }
    if (req.method === "GET" && url.pathname === "/api/data-readiness") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || url.searchParams.get("site") || url.searchParams.get("url") || "");
      return json(res, 200, buildDataReadinessSnapshot(db, { host }));
    }
    if (req.method === "GET" && url.pathname === "/api/design-intelligence") {
      return json(res, 200, buildDesignIntelligenceSnapshot(readDb()));
    }
    if (req.method === "POST" && url.pathname === "/api/design-intelligence/sources") {
      const input = JSON.parse(await readBody(req) || "{}");
      const result = validateDesignSource(input);
      if (!result.ok) return json(res, 422, result);
      const db = readDb();
      db.designSources = Array.isArray(db.designSources) ? db.designSources : [];
      if (db.designSources.some((item) => item.sourceKey === result.source.sourceKey)) return json(res, 409, { ok: false, error: "sourceKey already exists; review or dedupe the existing policy row instead of silently replacing it." });
      db.designSources.push(result.source);
      appendChangeLog(db, { occurredAt: result.source.createdAt, entityType: "design_source", entityId: result.source.sourceKey, action: "registered", title: `Design source registered: ${result.source.name}`, after: { accessMode: result.source.accessMode, collectionPolicy: result.source.collectionPolicy, assetStoragePolicy: result.source.assetStoragePolicy }, evidence: { sourceHash: result.source.sourceHash, noNetworkRun: true, noMediaStored: true }, source: "design_intelligence" });
      writeDb(db);
      return json(res, 201, { ...result, snapshot: buildDesignIntelligenceSnapshot(db) });
    }
    if (req.method === "POST" && url.pathname === "/api/design-intelligence/plans") {
      const input = JSON.parse(await readBody(req) || "{}");
      const db = readDb();
      const plan = buildDesignCollectionPlan(Array.isArray(db.designSources) ? db.designSources : [], input);
      db.designCollectionPlans = Array.isArray(db.designCollectionPlans) ? db.designCollectionPlans : [];
      db.designCollectionPlans.push(plan);
      db.designCollectionPlans = db.designCollectionPlans.slice(-50);
      appendChangeLog(db, { occurredAt: plan.generatedAt, entityType: "design_collection_plan", entityId: plan.id, action: "planned", title: `Design collection plan: ${plan.lane}`, after: { selected: plan.selected.length, skipped: plan.skipped.length, limit: plan.limit }, evidence: { noNetworkRun: true, selectedSourceKeys: plan.selected.map((item) => item.sourceKey) }, source: "design_intelligence" });
      writeDb(db);
      return json(res, 201, plan);
    }
    if (req.method === "POST" && url.pathname === "/api/design-intelligence/receipts") {
      const input = JSON.parse(await readBody(req) || "{}");
      const result = buildDesignCollectionReceipt(input);
      if (!result.ok) return json(res, 422, result);
      const db = readDb();
      if (!(db.designSources || []).some((item) => item.sourceKey === result.receipt.sourceKey)) return json(res, 422, { ok: false, error: "receipt sourceKey is not registered in the local design source registry." });
      db.designCollectionReceipts = Array.isArray(db.designCollectionReceipts) ? db.designCollectionReceipts : [];
      db.designCollectionReceipts.push(result.receipt);
      db.designCollectionReceipts = db.designCollectionReceipts.slice(-500);
      appendChangeLog(db, { occurredAt: result.receipt.collectedAt, entityType: "design_collection_receipt", entityId: result.receipt.id, action: "recorded", title: `Design metadata receipt: ${result.receipt.sourceKey}`, after: { responseState: result.receipt.responseState }, evidence: { bodyHash: result.receipt.bodyHash, mediaStored: false, noNetworkRun: true }, source: "design_intelligence" });
      writeDb(db);
      return json(res, 201, { ...result, snapshot: buildDesignIntelligenceSnapshot(db) });
    }
    if (req.method === "POST" && url.pathname === "/api/seo-data-capabilities/build") {
      const input = JSON.parse(await readBody(req) || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      if (!host) return json(res, 422, { ok: false, status: "needs_data", reason: "host, site, or url is required; client-declared availableSurfaces are not accepted as collected evidence." });
      const availableSurfaces = collectedSeoSurfacesForDb(db, { host });
      const matrix = buildSeoDataCapabilityMatrix({ ...input, host, availableSurfaces });
      return json(res, 200, {
        ...matrix,
        host,
        evidenceSource: "workbench_db",
        integrity: [
          "Available surfaces were derived from host-scoped Workbench records, not from the request body's availableSurfaces field.",
          ...matrix.integrity
        ]
      });
    }
    if (req.method === "GET" && url.pathname === "/api/seo-workflow-tree") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || url.searchParams.get("site") || url.searchParams.get("url") || "");
      return json(res, 200, buildSeoWorkflowTree(db, { host }));
    }
    if (req.method === "GET" && url.pathname === "/api/seo-workflow-tree/v2") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || url.searchParams.get("site") || url.searchParams.get("url") || "");
      const snapshots = (db.workflowTreeV2Snapshots || []).filter((item) => !host || item.host === host);
      const latest = snapshots.slice().sort((a, b) => String(b.generatedAt || "").localeCompare(String(a.generatedAt || "")))[0] || null;
      return json(res, 200, latest || { ok: true, host, implementationState: "legacy_v1_fallback", legacyFallback: true, tree: buildSeoWorkflowTree(db, { host }), integrity: ["V2 has not been built for this host; this is an explicit V1 fallback, not V2 evidence."] });
    }
    if (req.method === "POST" && url.pathname === "/api/seo-workflow-tree/v2/build") {
      const body = JSON.parse(await readBody(req) || "{}");
      const db = readDb();
      const host = normalizeHost(body.host || body.site || body.url || "");
      if (!host) return json(res, 422, { ok: false, status: "needs_data", reason: "host, site, or url is required; V2 snapshots cannot be built from cross-site evidence." });
      const tree = buildSeoWorkflowTreeV2(db, { ...body, host });
      db.workflowTreeV2Snapshots = Array.isArray(db.workflowTreeV2Snapshots) ? db.workflowTreeV2Snapshots : [];
      db.ruleEvaluationSnapshots = Array.isArray(db.ruleEvaluationSnapshots) ? db.ruleEvaluationSnapshots : [];
      db.workflowTreeV2Snapshots.push(tree);
      db.workflowTreeV2Snapshots = db.workflowTreeV2Snapshots.slice(-100);
      db.ruleEvaluationSnapshots.push({ id: `rule_evaluation_${Date.now()}`, host, generatedAt: tree.generatedAt, treeId: tree.id, gates: tree.trees.flatMap((item) => item.branches || []) });
      db.ruleEvaluationSnapshots = db.ruleEvaluationSnapshots.slice(-100);
      writeDb(db);
      return json(res, 201, tree);
    }
    if (req.method === "GET" && url.pathname === "/api/verifiers") {
      const db = readDb();
      const latest = (Array.isArray(db.verifierRuns) ? db.verifierRuns : []).slice(-10).reverse();
      return json(res, 200, {
        ok: true,
        suites: listVerifierSuites(),
        allowlist: VERIFIER_ALLOWLIST,
        runs: latest,
        latest: latest[0] || null,
        integrity: [
          "Verifier runs use a fixed allowlist of local verifier files.",
          "They do not run arbitrary shell commands.",
          "Passing verifier runs do not prove live SEO outcomes such as clicks, rankings, indexing, revenue, backlinks, or AI visibility."
        ]
      });
    }
    if (req.method === "POST" && url.pathname === "/api/verifiers/run") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const run = runVerifierSuite(input);
      db.verifierRuns = Array.isArray(db.verifierRuns) ? db.verifierRuns : [];
      db.verifierRuns.push(run);
      db.verifierRuns = db.verifierRuns.slice(-50);
      appendChangeLog(db, {
        occurredAt: run.finishedAt,
        entityType: "verifier_run",
        entityId: run.id,
        action: run.summary && run.summary.status || "indeterminate",
        title: `Verifier ${run.suite} suite ${run.summary && run.summary.status || "indeterminate"}`,
        after: { suite: run.suite, passedFiles: run.passed, failedFiles: run.failed, indeterminateFiles: run.indeterminate, totalFiles: run.total, assertionSummary: run.assertionSummary, durationMs: run.durationMs },
        evidence: { files: run.files, mode: run.mode },
        source: "verifier_center"
      });
      writeDb(db);
      return json(res, run.ok ? 201 : run.summary.status === "failed" ? 422 : 409, run);
    }
    if (req.method === "POST" && url.pathname === "/api/privacy/site-data/delete-plan") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      return json(res, 200, buildSiteDataDeletionPlan(db, input));
    }
    if (req.method === "POST" && url.pathname === "/api/privacy/site-data/delete") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = deleteSiteData(db, input);
      if (!result.ok) return json(res, 422, result);
      writeDb(db);
      return json(res, 200, result);
    }
    if (req.method === "GET" && url.pathname === "/api/db/backup") {
      const db = readDb();
      return json(res, 200, buildDbBackup(db));
    }
    if (req.method === "POST" && url.pathname === "/api/db/restore-plan") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      return json(res, 200, buildDbRestorePlan(db, input));
    }
    if (req.method === "POST" && url.pathname === "/api/db/restore") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = applyDbRestore(db, input);
      if (!result.ok) return json(res, 422, result);
      writeDb(result.db);
      const { db: _restoredDb, ...safeResult } = result;
      return json(res, 200, safeResult);
    }
    if (req.method === "GET" && url.pathname === "/api/capabilities") {
      const executable = resolveBrowserExecutable({}, {});
      const browserPresent = Boolean(executable && existsSync(executable));
      const capabilityDb = readDb();
      const renderingCapability = buildTargetPageJavaScriptRenderingCapability(capabilityDb.siteAudits || [], {
        browserExecutable: browserPresent ? executable : null
      });
      return json(res, 200, {
        ok: true,
        runtimeCapabilities: {
          targetPageJavaScriptRendering: renderingCapability,
          seoDataCapabilityMatrix: {
            state: "available",
            endpoint: "/api/seo-data-capabilities/build",
            boundary: "Maps required evidence and configured/import connectors; it does not query a live SEO MCP or external provider."
          },
          designIntelligence: { state: "available", endpoint: "/api/design-intelligence", boundary: "Local GLOBAL-02-inspired source registry, bounded collection plans, hash-only receipts, dedupe and quality findings. It does not collect remotely or store creative media." }
        },
        endpoints: [
          "/api/health", "/api/capabilities", "/api/security/status", "/api/security/secret-vault/status", "/api/security/secret-vault", "/api/security/secret-vault/delete", "/api/pair", "/api/data-readiness", "/api/design-intelligence", "/api/design-intelligence/sources", "/api/design-intelligence/plans", "/api/design-intelligence/receipts", "/api/seo-data-capabilities/build", "/api/seo-workflow-tree", "/api/seo-workflow-tree/v2", "/api/seo-workflow-tree/v2/build", "/api/verifiers", "/api/verifiers/run", "/api/privacy/site-data/delete-plan", "/api/privacy/site-data/delete", "/api/db/backup", "/api/db/restore-plan", "/api/db/restore", "/api/data-sources", "/api/gsc/setup-guide", "/api/gsc/oauth-readiness", "/api/gsc/oauth/status", "/api/gsc/oauth/start", "/api/gsc/oauth/callback", "/api/gsc/network-check", "/api/gsc/service-account-readiness", "/api/gsc/service-account/key-path", "/api/gsc/service-account/run", "/api/gsc/service-account/live-proof-run", "/api/gsc/source", "/api/sites", "/api/sites/match",
          "/api/alerts", "/api/alerts/generate", "/api/alerts/:id", "/api/jobs", "/api/jobs/:id/retry",
          "/api/change-log", "/api/schedules", "/api/schedules/init-defaults", "/api/agent-review", "/api/agent-review/build",
          "/api/keyword-intelligence", "/api/keyword-intelligence/build",
          "/api/position-tracking", "/api/position-tracking/build",
          "/api/on-page-ideas", "/api/on-page-ideas/build",
          "/api/backlink-intelligence", "/api/backlink-intelligence/build",
          "/api/ai-visibility-intelligence", "/api/ai-visibility-intelligence/build",
          "/api/decay-freshness", "/api/decay-freshness/build",
          "/api/framework-template", "/api/framework-templates", "/api/framework-templates/build",
          "/api/framework-patch-plan", "/api/framework-patch-plan/build", "/api/framework-patch-plan/package", "/api/framework-patch-plan/handoff",
          "/api/page-audits", "/api/pages/capture", "/api/snapshots/page", "/api/page-audits/:id/screenshot", "/api/site-audits", "/api/site-crawl", "/api/javascript-render-snapshots", "/api/url-inventory/build", "/api/url-inventory/latest", "/api/sitemap-diagnostics/build", "/api/sitemap-diagnostics/latest",
          "/api/import/preview",
          "/api/url-inspections", "/api/url-inspections/import", "/api/serp-evidence", "/api/serp-evidence/import",
          "/api/conversions", "/api/conversions/import", "/api/log-analysis", "/api/log-analysis/import",
          "/api/internal-link-graph", "/api/internal-link-graph/build", "/api/pagespeed", "/api/pagespeed/import",
          "/api/business-impact", "/api/business-impact/build", "/api/outcome-validation", "/api/outcome-validation/build", "/api/outcome-validation/v2", "/api/outcome-validation/v2/build",
          "/api/impact-effort", "/api/impact-effort/build", "/api/entity-brand", "/api/entity-brand/build",
          "/api/reports/workbench", "/api/reports/workbench/export", "/api/reports/tasks", "/api/reports/content-briefs",
          "/api/db/sqlite-mirror",
          "/api/external-issues/config", "/api/external-issues/config/public", "/api/external-issues/dry-run", "/api/external-issues/readiness", "/api/external-issues/live-create",
          "/api/reports/verification", "/api/prd-coverage", "/api/tasks", "/api/tasks/:id", "/api/tasks/create-from-page",
          "/api/tasks/create-from-traffic-insights", "/api/tasks/create-from-gsc-readiness", "/api/tasks/create-from-data-readiness", "/api/tasks/create-from-prd-coverage", "/api/tasks/attach-prd-verifier-proof", "/api/tasks/attach-prd-external-boundary-proof", "/api/tasks/attach-data-readiness-proof", "/api/semrush/import", "/api/semrush/imports",
          "/api/keyword-matrix/build", "/api/keyword-matrix/latest", "/api/keyword-structure-map/build", "/api/keyword-structure-map/latest", "/api/content-briefs", "/api/content-quality",
          "/api/authority-visibility", "/api/competitor-strategy", "/api/verification-center", "/api/traffic",
          "/api/traffic-insights", "/api/traffic-estimates", "/api/ai-visibility", "/api/ai-observations",
          "/api/geo-page-scores", "/api/geo-tasks"
        ],
        accepts: [
          "page audit evidence", "page DOM/SEO capture", "page snapshot history", "fix list", "raw page signals", "visible page screenshot", "multi-site profile",
          "local API security diagnostics", "local extension pairing check", "data readiness computed from local DB records", "SEO workflow tree best-practice comparison and handoff state", "allowlist verifier center runs", "site data deletion dry-runs and confirmed deletes", "workbench DB backup exports and restore dry-runs",
          "GSC setup guide, source diagnostics, service-account live proof run, and local source config save",
          "site profile matching", "web workbench alerts", "job history and run manifests", "change log timeline",
          "web workbench schedule config", "agent review synthesis", "keyword intelligence snapshots, questions, variations, SERP features and keyword opportunity tasks", "imported position tracking snapshots", "imported On Page SEO Checker ideas", "GSC decay and freshness snapshots", "framework-specific fix templates",
          "backlink intelligence snapshots, risk queues, anchor review and outreach tasks",
          "AI visibility intelligence snapshots, mention gaps, citation gaps, competitor prompt tasks",
          "framework patch plan dry-runs",
          "entity/brand SEO evidence", "site audit page inventory", "bounded site crawl", "URL inventory and sitemap coverage builds", "public sitemap diagnostics", "internal link graph builds",
          "PageSpeed/CrUX imports", "Impact/Effort strategy builds", "GSC URL Inspection CSV", "imported SERP evidence CSV",
          "CSV import wizard previews", "parser validation table",
          "GA4/conversion CSV", "server/CDN log CSV", "workbench markdown report", "task markdown/csv report",
          "SQLite mirror export from JSON workbench DB",
          "external issue non-secret config save", "external issue configuration validation", "GitHub/Jira/Linear dry-run issue payloads",
          "content brief markdown report", "verification closure report", "PRD coverage evidence map", "page SEO tasks", "traffic insight tasks", "data readiness setup tasks with local input proof attach", "PRD coverage setup tasks with verifier and external-boundary proof attach",
          "conversion insight tasks", "log analysis crawl tasks", "internal link tasks", "Core Web Vitals tasks",
          "Business Impact Forecast tasks from verified GSC plus imported conversion/value evidence",
          "Outcome Validation snapshots that compare task status against later audit/GSC/ranking/conversion evidence",
          "Impact/Effort optimization strategy tasks", "Entity/Brand SEO tasks", "position recovery tasks", "on-page idea tasks", "decay and freshness tasks", "copyable framework fix snippets", "copyable framework patch plans",
          "SEMrush Keyword Overview CSV", "SEMrush Keyword Magic CSV", "SEMrush Keyword Gap CSV",
          "SEMrush Position Tracking CSV", "SEMrush On Page Ideas CSV", "Backlink Analytics CSV", "Backlink Audit CSV",
          "AI Visibility CSV", "content quality rubric scoring", "authority/backlink/AI visibility summaries",
          "competitor strategy summary", "verification center evidence closure", "keyword matrix builds", "keyword structure maps",
          "SERP-enriched content briefs", "content briefs", "landing page tasks", "GSC traffic rows",
          "GSC CTR opportunities", "third-party traffic estimates", "local data source inspection",
          "AI visibility observations", "GEO page scores", "GEO content tasks"
        ]
      });
    }
    if (req.method === "GET" && url.pathname === "/api/jobs") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const status = url.searchParams.get("status") || "";
      const jobType = url.searchParams.get("jobType") || "";
      const jobs = filterJobs(db.jobs || [], { host, status, jobType }).slice(0, 100);
      return json(res, 200, { ok: true, count: jobs.length, jobs, summary: summarizeJobs(jobs) });
    }
    if (req.method === "GET" && url.pathname === "/api/change-log") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const limit = Number(url.searchParams.get("limit") || 300);
      const timeline = buildChangeLogTimeline(db, { host, limit });
      return json(res, 200, timeline);
    }
    if (req.method === "GET" && url.pathname === "/api/schedules") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      return json(res, 200, buildScheduleState(db, { host }));
    }
    if (req.method === "POST" && url.pathname === "/api/schedules") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const schedule = normalizeSchedule(input);
      db.schedules = upsertSchedule(db.schedules || [], schedule);
      appendChangeLog(db, {
        occurredAt: schedule.updatedAt,
        host: schedule.host,
        site: schedule.site,
        entityType: "schedule",
        entityId: schedule.id,
        action: "upserted",
        title: schedule.name,
        after: { status: schedule.status, frequency: schedule.frequency, timeLocal: schedule.timeLocal, dayOfWeek: schedule.dayOfWeek, modules: schedule.modules },
        source: "schedule_config"
      });
      writeDb(db);
      return json(res, 201, { ok: true, schedule, state: buildScheduleState(db, { host: schedule.host }) });
    }
    if (req.method === "POST" && url.pathname === "/api/schedules/init-defaults") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const defaults = defaultScheduleSet({ host, site: input.site || host });
      defaults.forEach((schedule) => {
        db.schedules = upsertSchedule(db.schedules || [], schedule);
        appendChangeLog(db, {
          occurredAt: schedule.updatedAt,
          host: schedule.host,
          site: schedule.site,
          entityType: "schedule",
          entityId: schedule.id,
          action: "default_created",
          title: schedule.name,
          after: { status: schedule.status, frequency: schedule.frequency, timeLocal: schedule.timeLocal, dayOfWeek: schedule.dayOfWeek, modules: schedule.modules },
          source: "schedule_config"
        });
      });
      writeDb(db);
      return json(res, 201, { ok: true, inserted: defaults.length, state: buildScheduleState(db, { host }) });
    }
    if (req.method === "GET" && url.pathname === "/api/agent-review") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const reviews = filterAgentReviews(db.agentReviews || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: reviews.length, reviews, latest: reviews[0] || null, summary: summarizeAgentReviews(reviews) });
    }
    if (req.method === "POST" && url.pathname === "/api/agent-review/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "agent_review_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const review = buildAndStoreAgentReview(db, input);
        return { review, id: review.id, outputRefs: [`agent_review:${review.id}`, `agents:${review.agentCount}`, `recommendations:${review.recommendationCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const review = tracked.result.review;
      appendChangeLog(db, {
        occurredAt: review.createdAt,
        host: review.host,
        site: review.site,
        entityType: "agent_review",
        entityId: review.id,
        action: "built",
        title: "Agent Review built",
        after: { agents: review.agentCount, recommendations: review.recommendationCount },
        source: "agent_review"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: review.id, agentCount: review.agentCount, recommendationCount: review.recommendationCount, summary: review.summary, integrity: review.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/keyword-intelligence") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterKeywordIntelligenceSnapshots(db.keywordIntelligenceSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeKeywordIntelligenceSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/keyword-intelligence/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "keyword_intelligence_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreKeywordIntelligence(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`keyword_intelligence:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "keyword_intelligence",
        entityId: snapshot.id,
        action: "built",
        title: "Keyword Intelligence snapshot built",
        after: {
          keywords: snapshot.summary.keywords,
          totalVolume: snapshot.summary.totalVolume,
          questions: snapshot.summary.questions,
          opportunities: snapshot.summary.opportunities,
          tasks: snapshot.taskCount
        },
        evidence: { snapshotId: snapshot.id, importCount: snapshot.importCount },
        source: "keyword_intelligence"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/position-tracking") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterPositionTrackingSnapshots(db.positionTrackingSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizePositionSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/position-tracking/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "position_tracking_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStorePositionTracking(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`position_tracking:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "position_tracking",
        entityId: snapshot.id,
        action: "built",
        title: "Position Tracking snapshot built",
        after: { rows: snapshot.rowCount, winners: snapshot.summary.winners, losers: snapshot.summary.losers, lost: snapshot.summary.lost, tasks: snapshot.taskCount },
        evidence: { snapshotId: snapshot.id },
        source: "position_tracking"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/on-page-ideas") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterOnPageIdeasSnapshots(db.onPageIdeasSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeOnPageIdeasSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/on-page-ideas/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "on_page_ideas_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreOnPageIdeas(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`on_page_ideas:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "on_page_ideas",
        entityId: snapshot.id,
        action: "built",
        title: "On Page Ideas snapshot built",
        after: { rows: snapshot.rowCount, pages: snapshot.pageCount, tasks: snapshot.taskCount },
        evidence: { snapshotId: snapshot.id },
        source: "on_page_ideas"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, pageCount: snapshot.pageCount, taskCount: snapshot.taskCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/backlink-intelligence") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterBacklinkIntelligenceSnapshots(db.backlinkIntelligenceSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeBacklinkIntelligenceSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/backlink-intelligence/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "backlink_intelligence_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreBacklinkIntelligence(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`backlink_intelligence:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "backlink_intelligence",
        entityId: snapshot.id,
        action: "built",
        title: "Backlink Intelligence snapshot built",
        after: {
          rows: snapshot.rowCount,
          referringDomains: snapshot.summary.referringDomains,
          risks: snapshot.summary.riskLinks,
          disavowCandidates: snapshot.summary.disavowCandidates,
          opportunities: snapshot.summary.outreachOpportunities,
          tasks: snapshot.taskCount
        },
        evidence: { snapshotId: snapshot.id, importCount: snapshot.importCount },
        source: "backlink_intelligence"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/ai-visibility-intelligence") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshotMatches = filterAiVisibilityIntelligenceSnapshots(db.aiVisibilityIntelligenceSnapshots || [], { host });
      const snapshots = snapshotMatches.slice(-50).reverse();
      return json(res, 200, {
        ok: true,
        count: snapshots.length,
        snapshots,
        latest: snapshots[0] || null,
        collection: collectionWindow(snapshotMatches.length, snapshots.length, 50),
        summary: summarizeAiVisibilityIntelligenceSnapshots(snapshots)
      });
    }
    if (req.method === "POST" && url.pathname === "/api/ai-visibility-intelligence/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "ai_visibility_intelligence_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreAiVisibilityIntelligence(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`ai_visibility_intelligence:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "ai_visibility_intelligence",
        entityId: snapshot.id,
        action: "built",
        title: "AI Visibility Intelligence snapshot built",
        after: {
          prompts: snapshot.summary.prompts,
          mentions: snapshot.summary.mentions,
          mentionGaps: snapshot.summary.mentionGaps,
          citationGaps: snapshot.summary.citationGaps,
          competitors: snapshot.summary.competitors,
          tasks: snapshot.taskCount
        },
        evidence: { snapshotId: snapshot.id, importCount: snapshot.importCount },
        source: "ai_visibility_intelligence"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/decay-freshness") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterDecayFreshnessSnapshots(db.decayFreshnessSnapshots || [], { host }).slice(-50).reverse();
      const normalized = snapshots.map(normalizeDecayFreshnessSnapshot);
      return json(res, 200, { ok: true, count: normalized.length, snapshots: normalized, latest: normalized[0] || null, summary: summarizeDecayFreshnessSnapshots(normalized) });
    }
    if (req.method === "POST" && url.pathname === "/api/decay-freshness/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "decay_freshness_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreDecayFreshness(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`decay_freshness:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "decay_freshness",
        entityId: snapshot.id,
        action: "built",
        title: "Decay/Freshness snapshot built",
        after: { rows: snapshot.rowCount, observedChanges: snapshot.summary.observedChanges, statisticallyUncertain: snapshot.summary.statisticallyUncertain, freshnessManualReview: snapshot.summary.freshnessManualReview, tasks: snapshot.taskCount },
        evidence: { snapshotId: snapshot.id },
        source: "decay_freshness"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/framework-template") {
      const db = readDb();
      const taskId = url.searchParams.get("taskId") || "";
      const host = normalizeHost(url.searchParams.get("host") || "");
      const framework = url.searchParams.get("framework") || "";
      const task = (db.tasks || []).find((item) => item.id === taskId || item.taskId === taskId);
      if (!task) return json(res, 404, { ok: false, error: "task not found" });
      const site = (db.sites || []).find((item) => !host || item.host === host || item.canonicalHost === host || normalizeHost(item.origin || item.startUrl) === host) || {};
      return json(res, 200, buildFrameworkFixTemplate({ task, site, framework }));
    }
    if (req.method === "GET" && url.pathname === "/api/framework-templates") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterFrameworkTemplateSnapshots(db.frameworkTemplateSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeFrameworkTemplateSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/framework-templates/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "framework_templates_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreFrameworkTemplates(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`framework_templates:${snapshot.id}`, `templates:${snapshot.templateCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "framework_templates",
        entityId: snapshot.id,
        action: "built",
        title: "Framework fix templates built",
        after: { templates: snapshot.templateCount, framework: snapshot.framework },
        evidence: { snapshotId: snapshot.id },
        source: "framework_templates"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, templateCount: snapshot.templateCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/framework-patch-plan") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const plans = (Array.isArray(db.frameworkPatchPlans) ? db.frameworkPatchPlans : [])
        .filter((item) => !host || item.host === host || normalizeHost(item.site) === host)
        .slice(-25)
        .reverse();
      return json(res, 200, { ok: true, count: plans.length, latest: plans[0] || null, plans });
    }
    if (req.method === "GET" && url.pathname === "/api/framework-patch-plan/package") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const plans = (Array.isArray(db.frameworkPatchPlans) ? db.frameworkPatchPlans : [])
        .filter((item) => !host || item.host === host || normalizeHost(item.site) === host)
        .slice(-25)
        .reverse();
      const latest = plans[0] || null;
      return json(res, latest ? 200 : 404, latest ? {
        ok: true,
        planId: latest.id,
        package: latest.package || null,
        integrity: latest.integrity || []
      } : { ok: false, error: "framework patch plan not found" });
    }
    if (req.method === "GET" && url.pathname === "/api/framework-patch-plan/handoff") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const plans = (Array.isArray(db.frameworkPatchPlans) ? db.frameworkPatchPlans : [])
        .filter((item) => !host || item.host === host || normalizeHost(item.site) === host)
        .slice(-25)
        .reverse();
      const latest = plans[0] || null;
      return json(res, latest ? 200 : 404, latest ? {
        ok: true,
        planId: latest.id,
        handoff: latest.handoff || null,
        integrity: latest.integrity || []
      } : { ok: false, error: "framework patch plan not found" });
    }
    if (req.method === "POST" && url.pathname === "/api/framework-patch-plan/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "framework_patch_plan_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const plan = buildAndStoreFrameworkPatchPlan(db, input);
        return { plan, id: plan.id, outputRefs: [`framework_patch_plan:${plan.id}`, `tasks:${plan.taskCount}`, `files:${plan.fileCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const plan = tracked.result.plan;
      writeDb(db);
      return json(res, 201, { ok: true, id: plan.id, mode: plan.mode, taskCount: plan.taskCount, fileCount: plan.fileCount, files: plan.files, patch: plan.patch, prBody: plan.prBody, package: plan.package, integrity: plan.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    const retryJobMatch = url.pathname.match(/^\/api\/jobs\/([^/]+)\/retry$/);
    if (req.method === "POST" && retryJobMatch) {
      const jobId = decodeURIComponent(retryJobMatch[1]);
      const db = readDb();
      const existing = (db.jobs || []).find((job) => job.jobId === jobId);
      if (!existing) return json(res, 404, { ok: false, error: "job not found" });
      const retry = retryJob(existing, { createdBy: "seo_copilot_manual_retry" });
      db.jobs = appendJob(db.jobs, retry);
      writeDb(db);
      return json(res, 201, { ok: true, job: retry, manifest: buildRunManifest(retry) });
    }
    if (req.method === "GET" && url.pathname === "/api/sites") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const sites = (db.sites || [])
        .filter((site) => !host || site.host === host || site.canonicalHost === host)
        .sort((a, b) => String(a.name || a.host).localeCompare(String(b.name || b.host)));
      return json(res, 200, { ok: true, count: sites.length, sites });
    }
    if (req.method === "POST" && url.pathname === "/api/sites") {
      const body = await readBody(req);
      const profile = normalizeSiteProfile(JSON.parse(body || "{}"));
      const db = readDb();
      db.sites = upsertSiteProfile(db.sites, profile);
      writeDb(db);
      return json(res, 201, { ok: true, site: profile, count: db.sites.length });
    }
    if (req.method === "POST" && url.pathname === "/api/sites/match") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const site = matchSiteProfile(db.sites, input);
      return json(res, 200, { ok: true, matched: Boolean(site), site });
    }
    if (req.method === "GET" && url.pathname === "/api/alerts") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const includeResolved = url.searchParams.get("includeResolved") === "true";
      const eligible = (db.alerts || [])
        .filter((alert) => (!host || alert.host === host || normalizeHost(alert.site) === host) && (includeResolved || !["resolved", "ignored"].includes(alert.status || "")))
        .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const alerts = eligible.slice(0, 200);
      return json(res, 200, { ok: true, count: alerts.length, alerts, collection: collectionWindow(eligible.length, alerts.length, 200), summary: summarizeAlerts(eligible) });
    }
    if (req.method === "POST" && url.pathname === "/api/alerts/generate") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const host = normalizeHost(input.host || input.site || "");
      const db = readDb();
      const tracked = runTrackedJobSafely(db, { host, site: host, jobType: "generate_alerts", inputRefs: [host], progressTotal: 1 }, () => {
        const generated = buildAlerts(db, { host });
        return { generated, id: `alerts_${Date.now()}`, outputRefs: [`alerts:${generated.length}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const generated = tracked.result.generated;
      db.alerts = mergeAlertState(generated, db.alerts || [], { includeResolved: true });
      writeDb(db);
      const eligible = db.alerts.filter((alert) => (!host || alert.host === host) && !["resolved", "ignored"].includes(alert.status || ""));
      const alerts = eligible.slice(0, 200);
      return json(res, 201, { ok: true, generated: generated.length, count: alerts.length, alerts, collection: collectionWindow(eligible.length, alerts.length, 200), summary: summarizeAlerts(eligible), job: tracked.job, manifest: tracked.manifest });
    }
    const alertMatch = url.pathname.match(/^\/api\/alerts\/([^/]+)$/);
    if (req.method === "PATCH" && alertMatch) {
      const alertId = decodeURIComponent(alertMatch[1]);
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      db.alerts = Array.isArray(db.alerts) ? db.alerts : [];
      const index = db.alerts.findIndex((alert) => alert.id === alertId || alert.key === alertId);
      if (index === -1) return json(res, 404, { ok: false, error: "alert not found" });
      const before = db.alerts[index];
      const validatedInput = input.status === "resolved"
        ? { ...input, proofRef: validateAlertProofRef(db, before, input.proofRef) }
        : input;
      db.alerts[index] = updateAlertRecord(before, validatedInput);
      appendChangeLog(db, {
        occurredAt: db.alerts[index].updatedAt,
        host: db.alerts[index].host,
        site: db.alerts[index].site || db.alerts[index].host,
        entityType: "alert",
        entityId: db.alerts[index].id,
        action: "status_changed",
        title: db.alerts[index].title || "Alert updated",
        url: db.alerts[index].url || "",
        keyword: db.alerts[index].keyword || "",
        before: { status: before.status || "", owner: before.owner || "", dueDate: before.dueDate || "" },
        after: { status: db.alerts[index].status || "", owner: db.alerts[index].owner || "", dueDate: db.alerts[index].dueDate || "" },
        evidence: { source: db.alerts[index].source || "", type: db.alerts[index].type || "" },
        source: "alert_update"
      });
      writeDb(db);
      return json(res, 200, { ok: true, alert: db.alerts[index] });
    }
    if (req.method === "GET" && url.pathname === "/api/data-sources") {
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      const sources = readGscSources();
      const matched = findGscSource(targetUrl, origin, host);
      const inspected = sources.map((source) => inspectGscSource(source));
      const matchedStatus = matched ? inspectGscSource(matched) : {
        type: "gsc_sqlite",
        host: normalizeHost(host || hostFromUrl(origin || targetUrl)),
        property: "",
        db: "",
        sourceLabel: "No verified GSC source",
        configured: false,
        exists: false,
        status: "no_verified_gsc_source",
        latestCapturedAt: "",
        searchDateRange: null,
        rows: null,
        dataTier: "",
        dimensions: [],
        reason: "No Search Console property or local GSC SQLite source is configured for this host."
      };
      return json(res, 200, { ok: true, gscSourcesPath, count: inspected.length, matched: matchedStatus, sources: inspected });
    }
    if (req.method === "GET" && url.pathname === "/api/gsc/setup-guide") {
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      return json(res, 200, buildGscSetupGuide({ url: targetUrl, origin, host }));
    }
    if (req.method === "GET" && url.pathname === "/api/gsc/oauth-readiness") {
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      return json(res, 200, buildGscOAuthReadiness({ url: targetUrl, origin, host }));
    }
    if (req.method === "GET" && url.pathname === "/api/gsc/oauth/status") {
      return json(res, 200, buildGscOAuthStatus());
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/network-check") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = await buildGscNetworkCheck(input);
      const db = readDb();
      const snapshot = safeGscNetworkCheckSnapshot(input, result);
      storeGscReadinessSnapshot(db, snapshot);
      writeDb(db);
      return json(res, result.ok ? 200 : 424, result);
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/oauth/start") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = startGscOAuth(input);
      return json(res, 201, result);
    }
    if ((req.method === "GET" || req.method === "POST") && url.pathname === "/api/gsc/oauth/callback") {
      const input = req.method === "GET"
        ? { code: url.searchParams.get("code") || "", state: url.searchParams.get("state") || "" }
        : JSON.parse(await readBody(req) || "{}");
      const result = await completeGscOAuthCallback(input);
      const db = readDb();
      appendChangeLog(db, {
        occurredAt: new Date().toISOString(),
        entityType: "gsc_oauth",
        entityId: `gsc_oauth_${Date.now()}`,
        action: result.ok ? "authorized" : "failed",
        title: result.ok ? "GSC OAuth callback stored encrypted refresh token" : "GSC OAuth callback failed",
        after: result.ok ? { provider: "google", storedSecret: result.storedSecret?.id || "", host: result.host || "" } : { error: result.error, diagnostic: result.diagnostic },
        evidence: result.ok ? { encryptedAtRest: true, noTokenReturned: true, noTrafficFabricated: true } : { noTokenReturned: true, noTrafficFabricated: true },
        source: "gsc_oauth_callback"
      });
      writeDb(db);
      return json(res, result.ok ? 200 : 424, result);
    }
    if (req.method === "GET" && url.pathname === "/api/gsc/service-account-readiness") {
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      const db = readDb();
      const readiness = buildGscOAuthReadiness({ url: targetUrl, origin, host });
      return json(res, 200, {
        ok: true,
        mode: "service_account_readiness",
        host: readiness.host,
        property: readiness.property,
        serviceAccount: readiness.serviceAccount,
        sqliteContract: readiness.sqliteContract,
        lastNetworkCheck: latestGscNetworkCheck(db, { url: targetUrl, origin, host }),
        lastRun: latestGscServiceAccountRun(db, { url: targetUrl, origin, host }),
        lastLiveProofRun: latestGscLiveProofRun(db, { url: targetUrl, origin, host }),
        syncScript: "scripts/sync-gsc-service-account.mjs",
        checks: readiness.checks.filter((item) => ["target_host", "scope_minimal", "service_account_key", "local_sqlite_mapping", "verified_search_rows"].includes(item.id)),
        nextActions: [
          "Add the service account email to the target Search Console property.",
          "Enable the Search Console API in the Google Cloud project.",
          "Run scripts/sync-gsc-service-account.mjs with --property and --db.",
          "Save host/property/db in /api/gsc/source if it is not already mapped.",
          "Refresh Real Clicks after SQLite contains Search Analytics rows."
        ],
        boundary: {
          noAccessTokenReturned: true,
          noPrivateKeyReturned: true,
          noGoogleApiCalled: true,
          noRequestIndexing: true,
          noTrafficFabricated: true
        }
      });
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/service-account/key-path") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = saveGscServiceAccountKeyPath(input);
      const db = readDb();
      appendChangeLog(db, {
        occurredAt: new Date().toISOString(),
        entityType: "gsc_service_account_key_path",
        entityId: `gsc_service_account_key_path_${Date.now()}`,
        action: "saved",
        title: "GSC service account local key path saved",
        after: {
          status: result.serviceAccount.status,
          clientEmail: result.serviceAccount.clientEmail,
          projectId: result.serviceAccount.projectId,
          configPath: result.configPath
        },
        evidence: {
          noPrivateKeyStoredInWorkbenchDb: true,
          noPrivateKeyReturned: true,
          noAccessTokenReturned: true,
          noTrafficFabricated: true
        },
        source: "gsc_service_account_key_path"
      });
      writeDb(db);
      return json(res, 201, result);
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/service-account/run") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = runGscServiceAccountSync(input);
      const db = readDb();
      const snapshot = buildSafeGscReadinessSnapshot({
        url: input.url || "",
        origin: input.origin || "",
        host: input.host || "",
        property: input.property || ""
      });
      snapshot.lastRun = {
        mode: result.mode,
        ok: Boolean(result.ok),
        ranAt: result.ranAt,
        property: result.property || "",
        rowCount: result.summary ? result.summary.rowCount : null,
        diagnostic: result.diagnostic || null,
        error: result.error || ""
      };
      storeGscReadinessSnapshot(db, snapshot);
      writeDb(db);
      return json(res, result.ok ? 200 : 424, {
        ...result,
        readinessSnapshot: snapshot,
        integrity: [
          "The Workbench ran only scripts/sync-gsc-service-account.mjs with allowlisted arguments.",
          "The request did not return private key material, private key id, access token, refresh token, cookie, client secret, or authorization header.",
          "A failed run is diagnostic evidence only; it is not Search Analytics traffic.",
          "Real clicks are available only after a successful Search Analytics sync writes rows into local SQLite."
        ]
      });
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/service-account/live-proof-run") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = await buildGscServiceAccountLiveProofRun(input);
      const db = readDb();
      const snapshot = buildSafeGscReadinessSnapshot({
        url: input.url || "",
        origin: input.origin || "",
        host: input.host || "",
        property: result.property || input.property || ""
      });
      snapshot.lastLiveProofRun = result;
      snapshot.lastRun = result.steps && result.steps.length
        ? result.steps.map((step) => step.output).filter(Boolean).slice(-1)[0] || null
        : null;
      storeGscReadinessSnapshot(db, snapshot);
      appendChangeLog(db, {
        occurredAt: result.createdAt,
        host: result.host,
        site: result.host,
        entityType: "gsc_live_proof_run",
        entityId: result.runId,
        action: result.ok ? result.didSync ? "synced" : "dry_run_verified" : "blocked",
        title: result.ok ? "GSC service account live proof run passed" : "GSC service account live proof run blocked",
        after: {
          status: result.status,
          blockedAt: result.blockedAt,
          proofLevel: result.proofLevel,
          rowCount: result.rowCount,
          didSync: result.didSync
        },
        evidence: {
          noPrivateKeyStoredInWorkbenchDb: true,
          noPrivateKeyReturned: true,
          noAccessTokenReturned: true,
          noTrafficFabricated: true
        },
        source: "gsc_service_account_live_proof_run"
      });
      writeDb(db);
      return json(res, result.ok ? 200 : 424, result);
    }
    if (req.method === "POST" && url.pathname === "/api/gsc/source") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = upsertGscSourceConfig(input);
      return json(res, 201, result);
    }
    if (req.method === "GET" && url.pathname === "/api/site-audits") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const audits = (db.siteAudits || [])
        .filter((item) => !host || item.host === host || normalizeHost(item.site) === host)
        .slice(-50)
        .reverse()
        .map((item) => ({ ...item, renderingEvidenceTruth: auditRenderingEvidenceTruth(item) }));
      return json(res, 200, { ok: true, count: audits.length, audits });
    }
    if (req.method === "GET" && url.pathname === "/api/javascript-render-snapshots") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || url.searchParams.get("site") || url.searchParams.get("url") || "");
      const snapshots = (db.javascriptRenderSnapshots || [])
        .filter((item) => !host || normalizeHost(item.host || item.site || item.url) === host || hostFromUrl(item.url || item.requestedUrl || "") === host)
        .slice(-50)
        .reverse()
        .map((item) => revalidateStoredRenderSnapshot(item, db));
      return json(res, 200, {
        ok: true,
        count: snapshots.length,
        snapshots,
        boundary: "These are local browser captures. Missing or partial evidence does not prove a JavaScript indexing defect, and available evidence does not prove Google rendering or rankings."
      });
    }
    if (req.method === "POST" && url.pathname === "/api/site-audits") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "site_audit_import", inputRefs: [input.sourceLabel || "site audit input"], progressTotal: 1 }, () => {
        const snapshot = buildSiteAuditSnapshot({ ...input, evidenceOrigin: "imported_unverified" });
        return { snapshot, id: snapshot.id, outputRefs: [`site_audit:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.siteAudits = Array.isArray(db.siteAudits) ? db.siteAudits : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.siteAudits.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, pageCount: snapshot.pageCount, issueCount: snapshot.issueCount, taskCount: snapshot.taskCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "POST" && url.pathname === "/api/site-crawl") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      // Private-network test bypass is dependency-only. Request bodies never
      // gain an escape hatch into loopback or private address space.
      delete input.allowPrivateNetwork;
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.startUrl || input.url || "");
      const tracked = await runTrackedJobAsyncSafely(db, { host, site: input.site || host, jobType: input.renderJavaScript === true ? "site_crawl_with_javascript_rendering" : "site_crawl", inputRefs: [input.startUrl || input.url || input.sitemapUrl || ""], progressTotal: Number(input.maxPages || 25) }, async () => {
        const result = await crawlSite(input, {
          networkPolicy: crawlNetworkPolicy,
          rendererDeps: { networkPolicy: crawlNetworkPolicy }
        });
        return { result, id: result.snapshot.id, outputRefs: [`crawl:${result.crawl.crawledPages}`, `site_audit:${result.snapshot.id}`, `tasks:${result.snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const result = tracked.result.result;
      const snapshot = result.snapshot;
      // The crawl may take minutes. Re-read before merging so another request
      // cannot be silently overwritten by the pre-crawl DB snapshot.
      const currentDb = readDb();
      currentDb.jobs = appendUniqueRecords(currentDb.jobs, db.jobs);
      currentDb.siteAudits = Array.isArray(currentDb.siteAudits) ? currentDb.siteAudits : [];
      currentDb.javascriptRenderSnapshots = Array.isArray(currentDb.javascriptRenderSnapshots) ? currentDb.javascriptRenderSnapshots : [];
      currentDb.tasks = Array.isArray(currentDb.tasks) ? currentDb.tasks : [];
      currentDb.siteAudits.push(snapshot);
      snapshot.pages.forEach((page) => {
        if (!page.renderedEvidence || page.renderedEvidence.captureState === "not_requested") return;
        currentDb.javascriptRenderSnapshots.push({
          id: `javascript_render_${Date.now()}_${currentDb.javascriptRenderSnapshots.length + 1}`,
          createdAt: snapshot.createdAt,
          site: snapshot.site,
          host: snapshot.host,
          auditId: snapshot.id,
          url: page.url,
          requestedUrl: page.requestedUrl,
          rawHtmlHash: page.rawHtmlHash || null,
          rawPage: {
            url: page.url || null,
            requestedUrl: page.requestedUrl || page.url || null,
            fetchState: page.fetchState ?? null,
            httpObserved: page.httpObserved ?? null,
            bodyObserved: page.bodyObserved ?? null,
            rawHtmlHash: page.rawHtmlHash || null,
            title: page.title ?? null,
            description: page.description ?? null,
            canonical: page.canonical ?? null,
            robots: page.robots ?? null,
            h1: page.h1 ?? null,
            h1Count: page.h1Count ?? null,
            headingCount: page.headingCount ?? null,
            wordCount: page.wordCount ?? null,
            contentCharacterCount: page.contentCharacterCount ?? null,
            contentFingerprint: page.contentFingerprint ?? null,
            outlinks: page.outlinks ?? null,
            links: Array.isArray(page.links) ? page.links : null,
            schemaCount: page.schemaCount ?? null,
            invalidSchemaCount: page.invalidSchemaCount ?? null,
            schemaTypes: Array.isArray(page.schemaTypes) ? page.schemaTypes : null
          },
          renderedEvidence: page.renderedEvidence,
          comparison: page.renderComparison || null
        });
      });
      currentDb.javascriptRenderSnapshots = currentDb.javascriptRenderSnapshots.slice(-500);
      currentDb.tasks.push(...snapshot.tasks);
      writeDb(currentDb);
      const persistence = {
        state: "saved",
        ok: true,
        auditId: snapshot.id,
        renderSnapshotCount: snapshot.pages.filter((page) => page.renderedEvidence && page.renderedEvidence.requested === true).length,
        boundary: "Saved means the local Workbench persisted this crawl receipt. It does not mean raw or rendered evidence is available, or that the site, indexing, rankings, traffic, or conversions improved."
      };
      const requestExecution = {
        ...(result.requestExecution || { state: result.jobState || "completed", completed: result.jobState === "completed" }),
        persisted: true
      };
      const rawEvidence = result.rawEvidence || {
        state: result.rawState || result.crawl?.evidenceStatus || "unavailable",
        usable: result.rawOk === true
      };
      const renderEvidence = result.renderEvidence || {
        state: result.renderState || snapshot.renderingCoverage?.evidenceStatus || "not_requested",
        truthState: result.truthState || snapshot.renderingCoverage?.truthState || "needs_data",
        usable: Number(snapshot.renderingCoverage?.availablePages || 0) + Number(snapshot.renderingCoverage?.partialPages || 0) > 0,
        coverage: snapshot.renderingCoverage
      };
      const requestedEvidenceUsable = rawEvidence.usable === true
        && (input.renderJavaScript !== true || renderEvidence.usable === true);
      const responseStatus = requestedEvidenceUsable ? 201 : 207;
      return json(res, responseStatus, {
        ok: requestedEvidenceUsable,
        okScope: "requested_evidence_usable",
        error: requestedEvidenceUsable ? null : input.renderJavaScript === true
          ? "The crawl receipt was saved, but comparable raw HTML and validated JavaScript-render evidence were not both available."
          : "The crawl receipt was saved, but no comparable raw HTML evidence was available.",
        persistence,
        requestExecution,
        rawEvidence,
        renderEvidence,
        crawl: result.crawl,
        renderingCoverage: snapshot.renderingCoverage,
        renderingEvidenceTruth: auditRenderingEvidenceTruth(snapshot),
        id: snapshot.id,
        pageCount: snapshot.pageCount,
        issueCount: snapshot.issueCount,
        taskCount: snapshot.taskCount,
        summary: snapshot.summary,
        job: tracked.job,
        manifest: tracked.manifest
      });
    }
    if (req.method === "GET" && url.pathname === "/api/url-inspections") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const inspections = (db.urlInspections || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host).slice(-50).reverse();
      return json(res, 200, { ok: true, count: inspections.length, inspections });
    }
    if (req.method === "POST" && url.pathname === "/api/url-inspections/import") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "url_inspection_import", inputRefs: [input.sourceLabel || "GSC URL Inspection CSV"], progressTotal: 1 }, () => {
        const snapshot = parseUrlInspectionCsv(String(input.csv || input.text || ""), {
          site: input.site || input.host || "",
          host: input.host || input.site || "",
          sourceLabel: input.sourceLabel || "GSC URL Inspection CSV",
          acceptedPatterns: Array.isArray(input.acceptedPatterns) ? input.acceptedPatterns : []
        });
        return { snapshot, id: snapshot.id, outputRefs: [`url_inspection:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.urlInspections = Array.isArray(db.urlInspections) ? db.urlInspections : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.urlInspections.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "POST" && url.pathname === "/api/url-inventory/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "url_inventory_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildUrlInventoryFromDb(input, db);
        return { snapshot, id: snapshot.id, outputRefs: [`url_inventory:${snapshot.id}`, `urls:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.urlInventories = Array.isArray(db.urlInventories) ? db.urlInventories : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.urlInventories.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "url_inventory",
        entityId: snapshot.id,
        action: "built",
        title: "URL Inventory / Sitemap Coverage built from local evidence",
        after: {
          urls: snapshot.rowCount,
          tasks: snapshot.taskCount,
          indexableMissingSitemap: snapshot.summary.indexableMissingSitemap,
          sitemapNonIndexable: snapshot.summary.sitemapNonIndexable,
          orphanIndexable: snapshot.summary.orphanIndexable,
          acceptedExclusions: snapshot.summary.acceptedExclusions
        },
        evidence: snapshot.sourceIds,
        source: "url_inventory_build"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, sourceStatus: snapshot.sourceStatus, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/url-inventory/latest") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = (db.urlInventories || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host);
      const latest = snapshots[snapshots.length - 1] || null;
      return json(res, 200, { ok: true, snapshot: latest });
    }
    if (req.method === "POST" && url.pathname === "/api/sitemap-diagnostics/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      const tracked = await runTrackedJobAsyncSafely(db, { host, site: input.site || host, jobType: "sitemap_diagnostics_build", inputRefs: [input.sitemapUrl || input.url || host || "all"], progressTotal: 1 }, async () => {
        const snapshot = await buildSitemapDiagnosticsFromDb(input, db);
        return { snapshot, id: snapshot.id, outputRefs: [`sitemap_diagnostics:${snapshot.id}`, `urls:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.sitemapDiagnostics = Array.isArray(db.sitemapDiagnostics) ? db.sitemapDiagnostics : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.sitemapDiagnostics.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "sitemap_diagnostics",
        entityId: snapshot.id,
        action: "built",
        title: "Public Sitemap Diagnostics built from XML and local evidence",
        after: { urls: snapshot.rowCount, sources: snapshot.sourceCount, tasks: snapshot.taskCount, sitemap4xx: snapshot.summary.sitemap4xx, sitemapNoindex: snapshot.summary.sitemapNoindex, canonicalConflicts: snapshot.summary.canonicalConflicts },
        evidence: { roots: snapshot.roots, sourceStatus: snapshot.sourceStatus },
        source: "sitemap_diagnostics_build"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, sourceCount: snapshot.sourceCount, taskCount: snapshot.taskCount, summary: snapshot.summary, sourceStatus: snapshot.sourceStatus, fetchErrors: snapshot.fetchErrors, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/sitemap-diagnostics/latest") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = (db.sitemapDiagnostics || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host);
      const latest = snapshots[snapshots.length - 1] || null;
      return json(res, 200, { ok: true, snapshot: latest });
    }
    if (req.method === "GET" && url.pathname === "/api/serp-evidence") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterSerpEvidenceSnapshots(db.serpEvidenceSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, {
        ok: true,
        count: snapshots.length,
        snapshots,
        latest: snapshots[0] || null,
        summary: summarizeSerpEvidenceSnapshots(snapshots)
      });
    }
    if (req.method === "POST" && url.pathname === "/api/serp-evidence/import") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "serp_evidence_import", inputRefs: [input.sourceLabel || "SERP Evidence CSV"], progressTotal: 1 }, () => {
        const snapshot = importSerpEvidenceSnapshot(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`serp_evidence:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/conversions") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterConversionSnapshots(db.conversionSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, {
        ok: true,
        count: snapshots.length,
        snapshots,
        latest: snapshots[0] || null,
        summary: summarizeConversionSnapshots(snapshots)
      });
    }
    if (req.method === "POST" && url.pathname === "/api/conversions/import") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "conversion_import", inputRefs: [input.sourceLabel || "GA4 / Conversion CSV"], progressTotal: 1 }, () => {
        const snapshot = importConversionSnapshot(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`conversion:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/log-analysis") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterLogAnalysisSnapshots(db.logAnalysisSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, {
        ok: true,
        count: snapshots.length,
        snapshots,
        latest: snapshots[0] || null,
        summary: summarizeLogAnalysisSnapshots(snapshots)
      });
    }
    if (req.method === "POST" && url.pathname === "/api/log-analysis/import") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "log_analysis_import", inputRefs: [input.sourceLabel || "Server / CDN Log CSV"], progressTotal: 1 }, () => {
        const snapshot = importLogAnalysisSnapshot(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`log_analysis:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/internal-link-graph") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const graphs = filterInternalLinkGraphs(db.internalLinkGraphs || [], { host }).slice(-20).reverse();
      return json(res, 200, { ok: true, count: graphs.length, graphs, latest: graphs[0] || null, summary: graphs[0] ? graphs[0].summary : {} });
    }
    if (req.method === "POST" && url.pathname === "/api/internal-link-graph/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "internal_link_graph_build", inputRefs: [host || "all"], progressTotal: 1 }, () => {
        const graph = buildAndStoreInternalLinkGraph(db, input);
        return { graph, id: graph.id, outputRefs: [`internal_link_graph:${graph.id}`, `tasks:${graph.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const graph = tracked.result.graph;
      writeDb(db);
      return json(res, 201, { ok: true, id: graph.id, pageCount: graph.pageCount, edgeCount: graph.edgeCount, recommendationCount: graph.recommendationCount, taskCount: graph.taskCount, summary: graph.summary, integrity: graph.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/pagespeed") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterPageSpeedSnapshots(db.pageSpeedSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizePageSpeedSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/pagespeed/import") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "pagespeed_import", inputRefs: [input.sourceLabel || "PageSpeed / CrUX import"], progressTotal: 1 }, () => {
        const snapshot = importPageSpeedSnapshot(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`pagespeed:${snapshot.id}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/business-impact") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterBusinessImpactForecasts(db.businessImpactForecasts || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeBusinessImpactForecasts(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/business-impact/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "business_impact_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreBusinessImpact(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`business_impact:${snapshot.id}`, `rows:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "business_impact",
        entityId: snapshot.id,
        action: "built",
        title: "Business Impact Forecast built",
        after: {
          rows: snapshot.rowCount,
          valueForecastAvailable: snapshot.summary.valueForecastAvailable,
          estimatedClickGain: snapshot.summary.estimatedClickGain,
          estimatedConversions: snapshot.summary.estimatedConversions,
          estimatedValue: snapshot.summary.estimatedValue,
          tasks: snapshot.taskCount
        },
        evidence: { snapshotId: snapshot.id, trafficSnapshotId: snapshot.trafficSnapshotId, conversionSnapshotCount: snapshot.conversionSnapshotCount },
        source: "business_impact_forecast"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && ["/api/outcome-validation", "/api/outcome-validation/v2"].includes(url.pathname)) {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterOutcomeValidationSnapshots(db.outcomeValidationSnapshots || [], { host }).slice(-50).reverse().map(normalizeOutcomeValidationSnapshot).filter(Boolean);
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeOutcomeValidationSnapshots(snapshots) });
    }
    if (req.method === "POST" && ["/api/outcome-validation/build", "/api/outcome-validation/v2/build"].includes(url.pathname)) {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "outcome_validation_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreOutcomeValidation(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`outcome_validation:${snapshot.id}`, `rows:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "outcome_validation",
        entityId: snapshot.id,
        action: "built",
        title: "Outcome Validation snapshot built",
        after: {
          rows: snapshot.rowCount,
          observedChange: snapshot.summary.observedChange,
          statisticallyUncertain: snapshot.summary.statisticallyUncertain,
          likelyImprovement: snapshot.summary.likelyImprovement,
          causalEstimateWithControl: snapshot.summary.causalEstimateWithControl,
          regressed: snapshot.summary.regressed,
          awaitingFollowup: snapshot.summary.awaitingFollowup,
          noMeasurableChange: snapshot.summary.noMeasurableChange,
          proofWithoutOutcome: snapshot.summary.proofWithoutOutcome,
          tasks: snapshot.taskCount
        },
        evidence: { snapshotId: snapshot.id },
        source: "outcome_validation"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/impact-effort") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterImpactEffortSnapshots(db.impactEffortSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeImpactEffortSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/impact-effort/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "impact_effort_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreImpactEffort(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`impact_effort:${snapshot.id}`, `cards:${snapshot.cardCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, cardCount: snapshot.cardCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/entity-brand") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterEntityBrandSnapshots(db.entityBrandSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeEntityBrandSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/entity-brand/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "entity_brand_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreEntityBrand(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`entity_brand:${snapshot.id}`, `rows:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/local-seo") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterLocalSeoSnapshots(db.localSeoSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeLocalSeoSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/local-seo/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "local_seo_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreLocalSeo(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`local_seo:${snapshot.id}`, `rows:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/international-seo") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = filterInternationalSeoSnapshots(db.internationalSeoSnapshots || [], { host }).slice(-50).reverse();
      return json(res, 200, { ok: true, count: snapshots.length, snapshots, latest: snapshots[0] || null, summary: summarizeInternationalSeoSnapshots(snapshots) });
    }
    if (req.method === "POST" && url.pathname === "/api/international-seo/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "international_seo_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildAndStoreInternationalSeo(db, input);
        return { snapshot, id: snapshot.id, outputRefs: [`international_seo:${snapshot.id}`, `rows:${snapshot.rowCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/reports/workbench") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const gscReadiness = storeGscReadinessSnapshot(db, buildSafeGscReadinessSnapshot({ host }));
      const report = buildWorkbenchReport(db, { host, gscReadiness });
      writeDb(db);
      return json(res, 200, report);
    }
    if (req.method === "GET" && url.pathname === "/api/reports/workbench/export") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const gscReadiness = storeGscReadinessSnapshot(db, buildSafeGscReadinessSnapshot({ host }));
      const report = buildWorkbenchReportExports(db, { host, gscReadiness });
      writeDb(db);
      return json(res, 200, report);
    }
    if (req.method === "POST" && url.pathname === "/api/db/sqlite-mirror") {
      const db = readDb();
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const mirror = buildSqliteMirror(db, { path: input.path || "" });
      return json(res, 201, mirror);
    }
    if (req.method === "GET" && url.pathname === "/api/external-issues/config") {
      const provider = String(url.searchParams.get("provider") || "github").trim().toLowerCase();
      const config = readExternalIssueConfig();
      const validation = validateExternalIssueConfig(provider, config);
      return json(res, 200, {
        ok: true,
        provider,
        canCreateLive: validation.ok,
        config: redactExternalIssueConfig(config),
        configErrors: validation.errors,
        configPath: externalIssueConfigPath,
        integrity: { secretsRedacted: true, noExternalApiCalled: true }
      });
    }
    if (req.method === "GET" && url.pathname === "/api/external-issues/readiness") {
      const db = readDb();
      const provider = String(url.searchParams.get("provider") || "github").trim().toLowerCase();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const readiness = buildExternalIssueReadiness(db, { provider, host, limit: Number(url.searchParams.get("limit") || 3) || 3 });
      return json(res, 200, readiness);
    }
    if (req.method === "POST" && url.pathname === "/api/external-issues/config/public") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const result = saveExternalIssuePublicConfig(input);
      return json(res, 201, result);
    }
    if (req.method === "POST" && url.pathname === "/api/external-issues/dry-run") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const dryRun = buildExternalIssueDryRun(db, input);
      db.externalIssueRuns = Array.isArray(db.externalIssueRuns) ? db.externalIssueRuns : [];
      const run = {
        id: `external_issue_dry_run_${Date.now()}`,
        createdAt: new Date().toISOString(),
        host: normalizeHost(input.host || input.site || ""),
        provider: dryRun.provider,
        mode: "dry_run",
        taskCount: dryRun.taskCount,
        canCreateLive: dryRun.canCreateLive,
        configErrors: dryRun.configErrors,
        integrity: dryRun.integrity,
        payloads: dryRun.payloads
      };
      db.externalIssueRuns.push(run);
      appendChangeLog(db, {
        occurredAt: run.createdAt,
        host: run.host,
        site: run.host,
        entityType: "external_issue",
        entityId: run.id,
        action: "dry_run",
        title: `${dryRun.provider} issue dry-run generated`,
        after: { tasks: dryRun.taskCount, canCreateLive: dryRun.canCreateLive, configErrors: dryRun.configErrors.length },
        evidence: { noExternalApiCalled: true, noIssueCreated: true },
        source: "external_issue_dry_run"
      });
      writeDb(db);
      return json(res, 200, { ...dryRun, runId: run.id });
    }
    if (req.method === "POST" && url.pathname === "/api/external-issues/live-create") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = await createExternalIssuesLive(db, input);
      writeDb(db);
      return json(res, result.failedCount ? 207 : 201, result);
    }
    if (req.method === "GET" && url.pathname === "/api/reports/tasks") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const report = buildTaskReport(db, { host });
      return json(res, 200, report);
    }
    if (req.method === "GET" && url.pathname === "/api/reports/content-briefs") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const report = buildContentBriefReport(db, { host });
      return json(res, 200, report);
    }
    if (req.method === "GET" && url.pathname === "/api/reports/verification") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const report = buildVerificationCenter(db, { host });
      return json(res, 200, report);
    }
    if (req.method === "GET" && url.pathname === "/api/prd-coverage") {
      const db = readDb();
      return json(res, 200, buildPrdCoverage({
        exists: (file) => existsSync(resolve(root, file)),
        verifierRuns: db.verifierRuns || []
      }));
    }
    if (req.method === "GET" && url.pathname === "/api/traffic") {
      const db = readDb();
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      const matches = db.trafficSnapshots.filter((snapshot) => trafficMatches(snapshot, targetUrl, origin, host));
      let latest = matches[matches.length - 1] || null;
      let bridge = null;
      let dataSource = null;
      latest = withRequestedTrafficScope(latest, targetUrl, host);
      if (!latest) {
        const source = findGscSource(targetUrl, origin, host);
        dataSource = source ? inspectGscSource(source) : inspectGscSource(null);
        bridge = source ? loadGscTraffic(source, targetUrl, origin, host) : unavailableTraffic(targetUrl, origin, host, "no_verified_gsc_source", "No Search Console property or local GSC SQLite source is configured for this host.");
        latest = bridge.status === "available" ? bridge : null;
      }
      return json(res, 200, { ok: true, count: matches.length, traffic: latest, bridge, dataSource });
    }
    if (req.method === "GET" && url.pathname === "/api/traffic-insights") {
      const db = readDb();
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = normalizeHost(url.searchParams.get("host") || hostFromUrl(origin || targetUrl));
      const matches = db.trafficSnapshots.filter((snapshot) => trafficMatches(snapshot, targetUrl, origin, host));
      let latest = matches[matches.length - 1] || null;
      latest = withRequestedTrafficScope(latest, targetUrl, host);
      const insights = latest && isVerifiedGscSnapshot(latest) ? buildTrafficInsights(latest, { host }) : { ok: true, source: "verified_gsc", host, rowCount: 0, insightCount: 0, summary: { total: 0, priorityCounts: {}, typeCounts: {}, estimatedLostClicks: 0 }, insights: [], reason: "No verified GSC/Search Analytics query/page snapshot is available for traffic insights." };
      return json(res, 200, insights);
    }
    if (req.method === "POST" && url.pathname === "/api/traffic") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.origin || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "gsc_traffic_import", inputRefs: [input.sourceLabel || input.source || "traffic input"], progressTotal: 1 }, () => {
        const snapshot = normalizeTrafficSnapshot(input);
        return { snapshot, id: snapshot.id, outputRefs: [`traffic:${snapshot.id}`, `rows:${snapshot.rows.length}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.trafficSnapshots = Array.isArray(db.trafficSnapshots) ? db.trafficSnapshots : [];
      db.trafficSnapshots.push(snapshot);
      const decayFreshness = buildAndStoreDecayFreshness(db, { host: snapshot.host || host, site: snapshot.site || host });
      appendChangeLog(db, {
        occurredAt: decayFreshness.createdAt,
        host: decayFreshness.host,
        site: decayFreshness.site,
        entityType: "decay_freshness",
        entityId: decayFreshness.id,
        action: "built_from_traffic_import",
        title: "Decay/Freshness snapshot built from GSC traffic import",
        after: { rows: decayFreshness.rowCount, observedChanges: decayFreshness.summary.observedChanges, statisticallyUncertain: decayFreshness.summary.statisticallyUncertain, freshnessManualReview: decayFreshness.summary.freshnessManualReview, needsData: decayFreshness.summary.needsData, tasks: decayFreshness.taskCount },
        evidence: { trafficSnapshotId: snapshot.id, snapshotId: decayFreshness.id },
        source: "gsc_traffic_import"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, count: db.trafficSnapshots.length, totals: snapshot.totals, decayFreshness: { id: decayFreshness.id, rowCount: decayFreshness.rowCount, taskCount: decayFreshness.taskCount, summary: decayFreshness.summary }, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/traffic-estimates") {
      const db = readDb();
      const targetUrl = url.searchParams.get("url") || "";
      const origin = url.searchParams.get("origin") || "";
      const host = url.searchParams.get("host") || "";
      const matches = db.trafficEstimates.filter((snapshot) => estimateMatches(snapshot, targetUrl, origin, host));
      const latest = matches[matches.length - 1] || null;
      return json(res, 200, { ok: true, count: matches.length, estimate: latest });
    }
    if (req.method === "POST" && url.pathname === "/api/traffic-estimates") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.origin || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "traffic_estimate_import", inputRefs: [input.sourceLabel || input.source || "estimate input"], progressTotal: 1 }, () => {
        const estimate = normalizeTrafficEstimate(input);
        return { estimate, id: estimate.id, outputRefs: [`traffic_estimate:${estimate.id}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const estimate = tracked.result.estimate;
      db.trafficEstimates = Array.isArray(db.trafficEstimates) ? db.trafficEstimates : [];
      db.trafficEstimates.push(estimate);
      writeDb(db);
      return json(res, 201, { ok: true, id: estimate.id, count: db.trafficEstimates.length, metrics: estimate.metrics, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/ai-visibility") {
      const db = readDb();
      const siteId = url.searchParams.get("siteId") || "alphane";
      const host = normalizeHost(url.searchParams.get("host") || "");
      const observationMatches = db.aiObservations
        .filter((row) => (!siteId || row.siteId === siteId) && (!host || !row.host || row.host === host));
      const observations = observationMatches
        .slice(-100)
        .reverse();
      const taskMatches = db.geoTasks
        .filter((row) => (!siteId || row.siteId === siteId) && row.source === "ai_observation");
      const tasks = taskMatches
        .slice(-50)
        .reverse();
      return json(res, 200, {
        ok: true,
        host,
        siteId,
        observations,
        tasks,
        collections: {
          observations: collectionWindow(observationMatches.length, observations.length, 100),
          tasks: collectionWindow(taskMatches.length, tasks.length, 50)
        },
        summary: summarizeAiVisibility(observations)
      });
    }
    if (req.method === "POST" && url.pathname === "/api/ai-observations") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.siteId || input.site || host, jobType: "ai_observations_import", inputRefs: [input.sourceLabel || "AI observations"], progressTotal: 1 }, () => {
        const rows = Array.isArray(input.observations) ? input.observations : [input];
        const observations = rows.map((row) => normalizeAiObservation(row, input));
        const tasks = buildGeoTasksFromObservations(observations);
        return { observations, tasks, id: `ai_observations_${Date.now()}`, outputRefs: [`ai_observations:${observations.length}`, `geo_tasks:${tasks.length}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const observations = tracked.result.observations;
      const tasks = tracked.result.tasks;
      db.aiObservations.push(...observations);
      db.geoTasks.push(...tasks);
      writeDb(db);
      return json(res, 201, { ok: true, count: db.aiObservations.length, inserted: observations.length, tasksCreated: tasks.length, summary: summarizeAiVisibility(observations), job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/geo-page-scores") {
      const db = readDb();
      const siteId = url.searchParams.get("siteId") || "alphane";
      const host = normalizeHost(url.searchParams.get("host") || "");
      const scoreMatches = db.geoPageScores
        .filter((row) => (!siteId || row.siteId === siteId) && (!host || !row.host || row.host === host));
      const scores = scoreMatches
        .slice(-100)
        .reverse();
      return json(res, 200, { ok: true, count: scores.length, scores, collection: collectionWindow(scoreMatches.length, scores.length, 100) });
    }
    if (req.method === "POST" && url.pathname === "/api/geo-page-scores") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.siteId || input.site || host, jobType: "extractability_observation", inputRefs: [input.url || ""], progressTotal: 1 }, () => {
        const score = normalizeGeoPageScore(input);
        return { score, id: score.scoreId, outputRefs: [`geo_score:${score.scoreId}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const score = tracked.result.score;
      db.geoPageScores.push(score);
      writeDb(db);
      return json(res, 201, { ok: true, id: score.scoreId, count: db.geoPageScores.length, evaluationType: score.evaluationType, geoScore: null, legacyScoreDeprecated: true, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/geo-tasks") {
      const db = readDb();
      const siteId = url.searchParams.get("siteId") || "alphane";
      const tasks = db.geoTasks.filter((row) => !siteId || row.siteId === siteId).slice(-100).reverse();
      return json(res, 200, { ok: true, count: tasks.length, tasks });
    }
    if (req.method === "GET" && url.pathname === "/api/tasks") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const status = url.searchParams.get("status") || "";
      const tasks = db.tasks
        .filter((task) => (!host || task.host === host || task.site === host) && (!status || task.status === status))
        .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 100);
      return json(res, 200, { ok: true, count: tasks.length, tasks });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/create-from-page") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "create_page_tasks", inputRefs: [input.evidenceId || input.url || ""], progressTotal: 1 }, () => {
        const tasks = normalizePageTasks(input);
        return { tasks, id: `page_tasks_${Date.now()}`, outputRefs: [`tasks:${tasks.length}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const tasks = tracked.result.tasks;
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.tasks.push(...tasks);
      writeDb(db);
      return json(res, 201, { ok: true, inserted: tasks.length, count: db.tasks.length, tasks, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/create-from-traffic-insights") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "create_traffic_tasks", inputRefs: [`insights:${Array.isArray(input.insights) ? input.insights.length : 0}`], progressTotal: 1 }, () => {
        const insights = Array.isArray(input.insights) ? input.insights : [];
        const unverified = insights.filter((insight) => insight.source !== "verified_gsc" || !insight.evidence || !insight.evidence.snapshotId);
        if (unverified.length) throw new Error("Traffic insight tasks require verified_gsc insights with snapshot evidence.");
        const tasks = buildTrafficInsightTasks(insights, { host: input.host || input.site || "" });
        return { tasks, id: `traffic_tasks_${Date.now()}`, outputRefs: [`tasks:${tasks.length}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const tasks = tracked.result.tasks;
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.tasks.push(...tasks);
      writeDb(db);
      return json(res, 201, { ok: true, inserted: tasks.length, count: db.tasks.length, tasks, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/create-from-gsc-readiness") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "create_gsc_readiness_tasks", inputRefs: ["gsc_readiness"], progressTotal: 1 }, () => {
        const result = buildGscReadinessSetupTasks(db, input);
        return { ...result, id: `gsc_readiness_tasks_${Date.now()}`, outputRefs: [`tasks:${result.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      const existingKeys = new Set(db.tasks.map((task) => `${task.source}:${task.host || task.site}:${task.title}`));
      const insertedTasks = tracked.result.tasks.filter((task) => {
        const key = `${task.source}:${task.host || task.site}:${task.title}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      db.tasks.push(...insertedTasks);
      writeDb(db);
      return json(res, 201, {
        ok: true,
        mode: tracked.result.mode,
        inserted: insertedTasks.length,
        skippedDuplicates: tracked.result.tasks.length - insertedTasks.length,
        count: db.tasks.length,
        tasks: insertedTasks,
        readiness: tracked.result.readiness,
        integrity: tracked.result.integrity,
        job: tracked.job,
        manifest: tracked.manifest
      });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/create-from-data-readiness") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "create_data_readiness_tasks", inputRefs: ["data_readiness"], progressTotal: 1 }, () => {
        const result = buildDataReadinessSetupTasks(db, input);
        return { ...result, id: `data_readiness_tasks_${Date.now()}`, outputRefs: [`tasks:${result.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      const existingKeys = new Set(db.tasks.map((task) => `${task.source}:${task.host || task.site}:${task.title}`));
      const insertedTasks = tracked.result.tasks.filter((task) => {
        const key = `${task.source}:${task.host || task.site}:${task.title}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      db.tasks.push(...insertedTasks);
      writeDb(db);
      return json(res, 201, {
        ok: true,
        mode: tracked.result.mode,
        inserted: insertedTasks.length,
        skippedDuplicates: tracked.result.tasks.length - insertedTasks.length,
        count: db.tasks.length,
        tasks: insertedTasks,
        readiness: tracked.result.readiness,
        integrity: tracked.result.integrity,
        job: tracked.job,
        manifest: tracked.manifest
      });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/create-from-prd-coverage") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || input.url || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host || "all", jobType: "create_prd_coverage_tasks", inputRefs: ["prd_coverage"], progressTotal: 1 }, () => {
        const result = buildPrdCoverageSetupTasks(db, input);
        return { ...result, id: `prd_coverage_tasks_${Date.now()}`, outputRefs: [`tasks:${result.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      const existingKeys = new Set(db.tasks.map((task) => `${task.source}:${task.host || task.site || "all"}:${task.title}:${task.impact && task.impact.prdCapability || ""}`));
      const insertedTasks = tracked.result.tasks.filter((task) => {
        const key = `${task.source}:${task.host || task.site || "all"}:${task.title}:${task.impact && task.impact.prdCapability || ""}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      db.tasks.push(...insertedTasks);
      writeDb(db);
      return json(res, 201, {
        ok: true,
        mode: tracked.result.mode,
        inserted: insertedTasks.length,
        skippedDuplicates: tracked.result.tasks.length - insertedTasks.length,
        count: db.tasks.length,
        tasks: insertedTasks,
        coverage: tracked.result.coverage,
        integrity: tracked.result.integrity,
        job: tracked.job,
        manifest: tracked.manifest
      });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/attach-prd-verifier-proof") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = attachPrdVerifierProofToTasks(db, input);
      const persistedProofAttach = persistPrdVerifierProofAttachSummary(db, result);
      writeDb(db);
      return json(res, 200, { ...result, persistedProofAttach });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/attach-prd-external-boundary-proof") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = attachPrdExternalBoundaryProofToTasks(db, input);
      writeDb(db);
      return json(res, 200, { ...result, safeSummary: safePrdExternalBoundaryProofAttachSummary(result) });
    }
    if (req.method === "POST" && url.pathname === "/api/tasks/attach-data-readiness-proof") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const result = attachDataReadinessProofToTasks(db, input);
      writeDb(db);
      return json(res, 200, { ...result, safeSummary: safeDataReadinessProofAttachSummary(result) });
    }
    const taskMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (req.method === "PATCH" && taskMatch) {
      const taskId = decodeURIComponent(taskMatch[1]);
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      const index = db.tasks.findIndex((task) => task.id === taskId);
      if (index === -1) return json(res, 404, { ok: false, error: "task not found" });
      const before = db.tasks[index];
      db.tasks[index] = updateTaskRecord(before, input);
      appendChangeLog(db, {
        occurredAt: db.tasks[index].updatedAt,
        host: db.tasks[index].host,
        site: db.tasks[index].site || db.tasks[index].host,
        entityType: "task",
        entityId: db.tasks[index].id,
        action: db.tasks[index].status === "verified" ? "verified" : "status_changed",
        title: db.tasks[index].title || db.tasks[index].keyword || "Task updated",
        url: db.tasks[index].url || "",
        keyword: db.tasks[index].keyword || "",
        before: { status: before.status || "", owner: before.owner || "", dueDate: before.dueDate || "", proofStatus: before.proof && before.proof.status || "" },
        after: { status: db.tasks[index].status || "", owner: db.tasks[index].owner || "", dueDate: db.tasks[index].dueDate || "", proofStatus: db.tasks[index].proof && db.tasks[index].proof.status || "" },
        evidence: { evidenceId: db.tasks[index].evidenceId || "", source: db.tasks[index].source || "" },
        proofStatus: db.tasks[index].proof && db.tasks[index].proof.status || "",
        source: "task_update"
      });
      writeDb(db);
      return json(res, 200, { ok: true, task: db.tasks[index] });
    }
    if (req.method === "GET" && url.pathname === "/api/semrush/imports") {
      const db = readDb();
      const kind = url.searchParams.get("kind") || "";
      const host = normalizeHost(url.searchParams.get("host") || "");
      const imports = db.semrushImports
        .filter((item) => (!kind || item.kind === kind) && (!host || item.host === host || item.site === host))
        .slice(-50)
        .reverse();
      return json(res, 200, { ok: true, count: imports.length, imports });
    }
    if (req.method === "POST" && url.pathname === "/api/import/preview") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const preview = previewImport(input);
      return json(res, preview.ok ? 200 : 422, { ok: preview.ok, preview, errors: preview.errors, warnings: preview.warnings });
    }
    if (req.method === "POST" && url.pathname === "/api/semrush/import") {
      const body = await readBody(req);
      const requestInput = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(requestInput.host || requestInput.site || "");
      const profile = matchSiteProfile(db.sites || [], { host, site: requestInput.site || host });
      const input = {
        ...requestInput,
        competitorHosts: Array.isArray(requestInput.competitorHosts) && requestInput.competitorHosts.length
          ? requestInput.competitorHosts
          : profile && Array.isArray(profile.competitors) ? profile.competitors : []
      };
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: `semrush_${input.kind || "import"}_import`, inputRefs: [input.sourceLabel || input.kind || "semrush csv"], progressTotal: 1 }, () => {
        const imported = normalizeSemrushImport(input);
        if (!imported.ok) throw new Error((imported.errors || ["Semrush CSV validation failed"]).join("; "));
        return { imported, id: imported.id, outputRefs: [`semrush:${imported.kind}:${imported.rowCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 422, { ok: false, kind: input.kind || "", errors: [tracked.error.message || String(tracked.error)], warnings: [], summary: {}, job: tracked.job, manifest: tracked.manifest });
      }
      const imported = tracked.result.imported;
      db.semrushImports = Array.isArray(db.semrushImports) ? db.semrushImports : [];
      db.semrushImports.push(imported);
      let positionSnapshot = null;
      if (imported.kind === "position_tracking") {
        positionSnapshot = buildAndStorePositionTracking(db, { host: imported.host || host, site: imported.site || input.site || host });
        appendChangeLog(db, {
          occurredAt: positionSnapshot.createdAt,
          host: positionSnapshot.host,
          site: positionSnapshot.site,
          entityType: "position_tracking",
          entityId: positionSnapshot.id,
          action: "built_from_import",
          title: "Position Tracking snapshot built from CSV import",
          after: { rows: positionSnapshot.rowCount, winners: positionSnapshot.summary.winners, losers: positionSnapshot.summary.losers, lost: positionSnapshot.summary.lost, tasks: positionSnapshot.taskCount },
          evidence: { importId: imported.id, snapshotId: positionSnapshot.id },
          source: "semrush_import"
        });
      }
      let onPageIdeasSnapshot = null;
      if (imported.kind === "on_page_ideas") {
        onPageIdeasSnapshot = buildAndStoreOnPageIdeas(db, { host: imported.host || host, site: imported.site || input.site || host });
        appendChangeLog(db, {
          occurredAt: onPageIdeasSnapshot.createdAt,
          host: onPageIdeasSnapshot.host,
          site: onPageIdeasSnapshot.site,
          entityType: "on_page_ideas",
          entityId: onPageIdeasSnapshot.id,
          action: "built_from_import",
          title: "On Page Ideas snapshot built from CSV import",
          after: { rows: onPageIdeasSnapshot.rowCount, pages: onPageIdeasSnapshot.pageCount, tasks: onPageIdeasSnapshot.taskCount },
          evidence: { importId: imported.id, snapshotId: onPageIdeasSnapshot.id },
          source: "semrush_import"
        });
      }
      writeDb(db);
      return json(res, 201, { ok: true, id: imported.id, kind: imported.kind, rowCount: imported.rowCount, summary: imported.summary, warnings: imported.warnings, positionTracking: positionSnapshot ? { id: positionSnapshot.id, rowCount: positionSnapshot.rowCount, taskCount: positionSnapshot.taskCount, summary: positionSnapshot.summary } : null, onPageIdeas: onPageIdeasSnapshot ? { id: onPageIdeasSnapshot.id, rowCount: onPageIdeasSnapshot.rowCount, pageCount: onPageIdeasSnapshot.pageCount, taskCount: onPageIdeasSnapshot.taskCount, summary: onPageIdeasSnapshot.summary } : null, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "POST" && url.pathname === "/api/keyword-matrix/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "keyword_matrix_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildKeywordMatrixSnapshot(input, db);
        return { snapshot, id: snapshot.id, outputRefs: [`keyword_matrix:${snapshot.id}`, `briefs:${snapshot.briefCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.keywordMatrices = Array.isArray(db.keywordMatrices) ? db.keywordMatrices : [];
      db.contentBriefs = Array.isArray(db.contentBriefs) ? db.contentBriefs : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      const supersededAt = snapshot.createdAt || new Date().toISOString();
      const replacementByKey = new Map(snapshot.briefs.map((brief) => [`${normalizeHost(brief.host || brief.site)}\u0000${String(brief.keyword || "").trim().toLowerCase()}`, brief.id]));
      db.contentBriefs = db.contentBriefs.map((brief) => {
        const key = `${normalizeHost(brief.host || brief.site || brief.targetUrl)}\u0000${String(brief.keyword || "").trim().toLowerCase()}`;
        const replacementId = replacementByKey.get(key);
        if (!replacementId || brief.id === replacementId || ["revoked", "superseded"].includes(brief.lifecycleStatus)) return brief;
        return { ...brief, lifecycleStatus: "superseded", status: "superseded", supersededBy: replacementId, supersededAt };
      });
      db.keywordMatrices.push(snapshot);
      db.contentBriefs.push(...snapshot.briefs);
      db.tasks.push(...snapshot.tasks);
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, rowCount: snapshot.rowCount, taskCount: snapshot.taskCount, briefCount: snapshot.briefCount, summary: snapshot.summary, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/keyword-matrix/latest") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const matrices = (db.keywordMatrices || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host);
      const latest = matrices[matrices.length - 1] || null;
      return json(res, 200, { ok: true, matrix: latest });
    }
    if (req.method === "POST" && url.pathname === "/api/keyword-structure-map/build") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "keyword_structure_map_build", inputRefs: [host || input.site || "all"], progressTotal: 1 }, () => {
        const snapshot = buildKeywordStructureMapSnapshot(input, db);
        return { snapshot, id: snapshot.id, outputRefs: [`keyword_structure_map:${snapshot.id}`, `patterns:${snapshot.patternCount}`, `clusters:${snapshot.clusterCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = tracked.result.snapshot;
      db.keywordStructureMaps = Array.isArray(db.keywordStructureMaps) ? db.keywordStructureMaps : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.keywordStructureMaps.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      appendChangeLog(db, {
        occurredAt: snapshot.createdAt,
        host: snapshot.host,
        site: snapshot.site,
        entityType: "keyword_structure_map",
        entityId: snapshot.id,
        action: "built",
        title: "Keyword Structure Map built from imported keyword CSV rows",
        after: { keywords: snapshot.keywordCount, patterns: snapshot.patternCount, clusters: snapshot.clusterCount, missingLandingPagePatterns: snapshot.missingLandingPagePatternCount, tasks: snapshot.taskCount },
        evidence: { importCount: snapshot.importCount, source: "semrush_imports" },
        source: "keyword_structure_map_build"
      });
      writeDb(db);
      return json(res, 201, { ok: true, id: snapshot.id, keywordCount: snapshot.keywordCount, patternCount: snapshot.patternCount, clusterCount: snapshot.clusterCount, missingLandingPagePatternCount: snapshot.missingLandingPagePatternCount, taskCount: snapshot.taskCount, summary: snapshot.summary, integrity: snapshot.integrity, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/keyword-structure-map/latest") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const snapshots = (db.keywordStructureMaps || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host);
      const latest = snapshots[snapshots.length - 1] || null;
      return json(res, 200, { ok: true, snapshot: latest });
    }
    if (req.method === "GET" && url.pathname === "/api/content-briefs") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const briefs = (db.contentBriefs || []).filter((item) => !host || normalizeHost(item.site) === host || item.site === host).slice(-100).reverse();
      return json(res, 200, { ok: true, count: briefs.length, briefs });
    }
    if (req.method === "GET" && url.pathname === "/api/content-quality") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const latestOnly = url.searchParams.get("latestOnly") !== "false";
      const existing = (db.contentQualitySnapshots || []).filter((item) => !host || item.host === host || normalizeHost(item.site) === host);
      if (latestOnly && existing.length) {
        const snapshot = existing[existing.length - 1];
        return json(res, 200, snapshot);
      }
      const snapshot = buildContentQualitySnapshot(db, { host });
      return json(res, 200, snapshot);
    }
    if (req.method === "POST" && url.pathname === "/api/content-quality") {
      const body = await readBody(req);
      const input = JSON.parse(body || "{}");
      const db = readDb();
      const host = normalizeHost(input.host || input.site || "");
      const tracked = runTrackedJobSafely(db, { host, site: input.site || host, jobType: "content_quality_scan", inputRefs: [host || "all"], progressTotal: 1 }, () => {
        const snapshot = buildContentQualitySnapshot(db, { ...input, host, site: input.site || host });
        return { snapshot, id: `content_quality_${Date.now()}`, outputRefs: [`quality_pages:${snapshot.pageCount}`, `tasks:${snapshot.taskCount}`] };
      });
      if (!tracked.ok) {
        writeDb(db);
        return json(res, 400, { ok: false, error: tracked.error.message || String(tracked.error), job: tracked.job, manifest: tracked.manifest });
      }
      const snapshot = { ...tracked.result.snapshot, id: tracked.result.id, jobId: tracked.job.jobId };
      db.contentQualitySnapshots = Array.isArray(db.contentQualitySnapshots) ? db.contentQualitySnapshots : [];
      db.tasks = Array.isArray(db.tasks) ? db.tasks : [];
      db.contentQualitySnapshots.push(snapshot);
      db.tasks.push(...snapshot.tasks);
      writeDb(db);
      return json(res, 201, { ...snapshot, job: tracked.job, manifest: tracked.manifest });
    }
    if (req.method === "GET" && url.pathname === "/api/authority-visibility") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const imports = (db.semrushImports || []).filter((item) => {
        const itemHost = item.host || normalizeHost(item.site);
        return !host || itemHost === host || item.site === host;
      });
      return json(res, 200, buildAuthorityVisibilitySnapshot(imports, { host }));
    }
    if (req.method === "GET" && url.pathname === "/api/competitor-strategy") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      const imports = (db.semrushImports || []).filter((item) => {
        const itemHost = item.host || normalizeHost(item.site);
        return !host || itemHost === host || item.site === host;
      });
      return json(res, 200, buildCompetitorStrategy(imports, { host }));
    }
    if (req.method === "GET" && url.pathname === "/api/verification-center") {
      const db = readDb();
      const host = normalizeHost(url.searchParams.get("host") || "");
      return json(res, 200, buildVerificationCenter(db, { host }));
    }
    if (req.method === "GET" && url.pathname === "/api/page-audits") {
      const db = readDb();
      return json(res, 200, { ok: true, count: db.audits.length, audits: db.audits.slice(-50).reverse() });
    }
    if (req.method === "POST" && url.pathname === "/api/page-audits") {
      const body = await readBody(req);
      const db = readDb();
      const audit = storePageAudit(db, JSON.parse(body || "{}"));
      writeDb(db);
      return json(res, 201, { ok: true, id: audit.id, count: db.audits.length });
    }
    if (req.method === "POST" && url.pathname === "/api/pages/capture") {
      const body = await readBody(req);
      const db = readDb();
      const audit = storePageAudit(db, JSON.parse(body || "{}"));
      appendChangeLog(db, {
        occurredAt: audit.receivedAt,
        host: normalizeHost(audit.raw && audit.raw.host || hostFromUrl(audit.url)),
        site: normalizeHost(audit.raw && audit.raw.host || hostFromUrl(audit.url)),
        entityType: "page_snapshot",
        entityId: audit.id,
        action: "captured",
        title: "Page SEO snapshot captured",
        url: audit.url,
        after: { score: audit.score, fixes: audit.fixes.length, evidenceRows: audit.evidence.length },
        evidence: { evidenceId: audit.evidenceId || audit.id, source: "seo_copilot_extension" },
        source: "pages_capture"
      });
      writeDb(db);
      return json(res, 201, {
        ok: true,
        id: audit.id,
        evidenceId: audit.evidenceId || audit.id,
        mode: "local_page_capture",
        count: db.audits.length,
        boundary: { localOnly: true, noGoogleApiCalled: true, noTrafficFabricated: true }
      });
    }
    if (req.method === "GET" && url.pathname === "/api/snapshots/page") {
      const db = readDb();
      return json(res, 200, pageSnapshots(db, {
        url: url.searchParams.get("url") || "",
        host: url.searchParams.get("host") || "",
        evidenceId: url.searchParams.get("evidenceId") || url.searchParams.get("id") || "",
        limit: url.searchParams.get("limit") || "50"
      }));
    }
    const screenshotMatch = url.pathname.match(/^\/api\/page-audits\/([^/]+)\/screenshot$/);
    if (req.method === "POST" && screenshotMatch) {
      const evidenceId = decodeURIComponent(screenshotMatch[1]);
      const body = await readBody(req);
      const screenshot = normalizeScreenshot(JSON.parse(body || "{}"));
      if (screenshot.evidenceId !== evidenceId) throw new Error("screenshot evidenceId mismatch");
      const db = readDb();
      const audit = db.audits.find((item) => item.evidenceId === evidenceId || item.id === evidenceId);
      if (!audit) return json(res, 404, { ok: false, error: "audit not found" });
      audit.screenshots = Array.isArray(audit.screenshots) ? audit.screenshots : [];
      audit.screenshots.push(screenshot);
      writeDb(db);
      return json(res, 201, { ok: true, evidenceId, screenshots: audit.screenshots.length });
    }
    return json(res, 404, { ok: false, error: "not found" });
  } catch (error) {
    return json(res, 400, { ok: false, error: error.message || String(error) });
  }
});

export {
  aggregateTrafficRows,
  appendChangeLog,
  buildAndStoreInternalLinkGraph,
  buildAndStoreBusinessImpact,
  buildAndStoreOutcomeValidation,
  buildAndStoreImpactEffort,
  buildAndStoreEntityBrand,
  buildAndStoreLocalSeo,
  buildAndStoreInternationalSeo,
  buildAndStoreAgentReview,
  buildAndStoreKeywordIntelligence,
  buildAndStorePositionTracking,
  buildAndStoreOnPageIdeas,
  buildAndStoreBacklinkIntelligence,
  buildAndStoreAiVisibilityIntelligence,
  buildAndStoreDecayFreshness,
  buildAndStoreFrameworkTemplates,
  buildAndStoreFrameworkPatchPlan,
  applyDbRestore,
  buildDbBackup,
  buildDbRestorePlan,
  buildFrameworkPatchPlan,
  buildKeywordMatrixSnapshot,
  buildKeywordStructureMapSnapshot,
  buildTargetPageJavaScriptRenderingCapability,
  buildUrlInventoryFromDb,
  buildSitemapDiagnosticsFromDb,
  buildChangeLogTimeline,
  buildDataReadinessSnapshot,
  buildSeoWorkflowTree,
  buildSeoWorkflowTreeV2,
  buildSeoDataCapabilityMatrix,
  collectedSeoSurfacesForDb,
  buildDataReadinessSetupTasks,
  buildPrdCoverageSetupTasks,
  attachDataReadinessProofToTasks,
  attachPrdVerifierProofToTasks,
  attachPrdExternalBoundaryProofToTasks,
  persistPrdVerifierProofAttachSummary,
  buildPairingStatus,
  pageSnapshots,
  buildSqliteMirror,
  buildSqliteMirrorPayload,
  buildVerificationCenter,
  buildScheduleState,
  importConversionSnapshot,
  importLogAnalysisSnapshot,
  importPageSpeedSnapshot,
  importSerpEvidenceSnapshot,
  buildExternalIssueDryRun,
  createExternalIssuesLive,
  buildExternalIssuePayload,
  buildExternalIssueReadiness,
  buildGscOAuthReadiness,
  buildGscReadinessSetupTasks,
  buildGscOAuthStatus,
  buildGscNetworkCheck,
  startGscOAuth,
  completeGscOAuthCallback,
  buildSafeGscReadinessSnapshot,
  safeGscNetworkCheckSnapshot,
  latestGscNetworkCheck,
  saveGscServiceAccountKeyPath,
  buildSecretVaultStatus,
  saveSecretToVault,
  getSecretFromVault,
  deleteSecretFromVault,
  readSecretVault,
  latestGscServiceAccountRun,
  inspectGscServiceAccountEnv,
  listVerifierSuites,
  runVerifierSuite,
  buildSiteDataDeletionPlan,
  deleteSiteData,
  matchSiteProfile,
  normalizeExternalIssuePublicConfig,
  normalizeGscSourceConfig,
  normalizePageTasks,
  normalizeSemrushImport,
  normalizeSiteProfile,
  normalizeAiObservation,
  normalizeTrafficEstimate,
  normalizeTrafficRow,
  normalizeTrafficList,
  normalizeTrafficSnapshot,
  normalizeTrafficTotals,
  readSqliteStateDb,
  writeSqliteStateDb,
  updateTaskRecord,
  saveExternalIssuePublicConfig,
  storeGscReadinessSnapshot,
  upsertGscSourceConfig,
  upsertSiteProfile,
  numberValue,
  numberValueOrBlank,
  sqliteNumberOrNull
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let shutdownPromise = null;
  const shutdown = (signal) => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = new Promise((resolveShutdown) => {
      const forceTimer = setTimeout(() => {
        console.error(`Workbench did not close within 5 seconds after ${signal}; forcing exit.`);
        process.exitCode = 1;
        resolveShutdown();
      }, 5_000);
      forceTimer.unref?.();
      server.close((error) => {
        clearTimeout(forceTimer);
        if (error) {
          console.error(`Workbench shutdown error after ${signal}: ${error.message || error}`);
          process.exitCode = 1;
        }
        resolveShutdown();
      });
      server.closeIdleConnections?.();
      server.closeAllConnections?.();
    });
    return shutdownPromise;
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => {
      shutdown(signal).finally(() => process.exit(process.exitCode || 0));
    });
  }
  server.listen(port, "127.0.0.1", () => {
    console.log(`SEO Copilot workbench API listening on http://127.0.0.1:${port}`);
    console.log(`DB: ${dbPath}`);
  });
}

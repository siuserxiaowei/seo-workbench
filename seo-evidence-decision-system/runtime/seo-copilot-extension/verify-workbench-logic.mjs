import {
  aggregateTrafficRows,
  applyDbRestore,
  buildDbBackup,
  buildDbRestorePlan,
  buildDataReadinessSnapshot,
  collectedSeoSurfacesForDb,
  buildDataReadinessSetupTasks,
  buildPrdCoverageSetupTasks,
  attachDataReadinessProofToTasks,
  attachPrdVerifierProofToTasks,
  attachPrdExternalBoundaryProofToTasks,
  persistPrdVerifierProofAttachSummary,
  buildKeywordMatrixSnapshot,
  buildKeywordStructureMapSnapshot,
  buildExternalIssueDryRun,
  buildExternalIssuePayload,
  buildExternalIssueReadiness,
  createExternalIssuesLive,
  buildGscOAuthReadiness,
  buildGscReadinessSetupTasks,
  buildSafeGscReadinessSnapshot,
  safeGscNetworkCheckSnapshot,
  latestGscServiceAccountRun,
  latestGscNetworkCheck,
  buildPairingStatus,
  pageSnapshots,
  listVerifierSuites,
  runVerifierSuite,
  buildSiteDataDeletionPlan,
  buildSqliteMirror,
  buildSqliteMirrorPayload,
  buildVerificationCenter,
  deleteSiteData,
  normalizePageTasks,
  normalizeExternalIssuePublicConfig,
  normalizeGscSourceConfig,
  normalizeAiObservation,
  normalizeSemrushImport,
  normalizeTrafficEstimate,
  normalizeTrafficList,
  normalizeTrafficRow,
  normalizeTrafficSnapshot,
  normalizeTrafficTotals,
  readSqliteStateDb,
  writeSqliteStateDb,
  storeGscReadinessSnapshot,
  updateTaskRecord,
  numberValue,
  numberValueOrBlank
} from "./workbench-api.mjs";
import { buildPrdCoverage } from "./prd-coverage.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";
import { currentVerifierFingerprint, normalizeExecutedVerifierResult } from "./verifier-integrity.mjs";
import { VERIFIER_MANIFEST } from "./verifier-manifest.mjs";
import { buildRunManifest, createJob, failJob, finishJob, startJob, summarizeJobs } from "./job-center.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const checks = [];
const verifierRoot = dirname(fileURLToPath(import.meta.url));
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function tmpdirSafe() {
  return tmpdir();
}

const verifierTempDirectories = new Set();
function makeVerifierTempDirectory(prefix) {
  const directory = mkdtempSync(join(tmpdirSafe(), prefix));
  verifierTempDirectories.add(directory);
  return directory;
}

function cleanupVerifierTempDirectories() {
  let clean = true;
  for (const directory of verifierTempDirectories) {
    try {
      rmSync(directory, { recursive: true, force: true });
    } catch (_error) {
      clean = false;
    }
    if (existsSync(directory)) clean = false;
  }
  return clean;
}

process.once("exit", cleanupVerifierTempDirectories);

check("numberValue keeps aggregate blank as zero", numberValue("") === 0);
check("numberValueOrBlank keeps blank unknown", numberValueOrBlank("") === "");
check("numberValueOrBlank keeps null unknown", numberValueOrBlank(null) === "");
check("numberValueOrBlank parses commas", numberValueOrBlank("1,234") === 1234);
check("numberValueOrBlank parses percent", numberValueOrBlank("1.5%") === 0.015);
check("numberValueOrBlank keeps real zero", numberValueOrBlank("0") === 0);

const blankRow = normalizeTrafficRow({
  query: "blank metric keyword",
  page: "https://example.com/blank",
  clicks: "",
  impressions: "",
  ctr: "",
  position: "",
  date: "2026-06-01"
});
check("normalizeTrafficRow blank clicks stays blank", blankRow.clicks === "");
check("normalizeTrafficRow blank impressions stays blank", blankRow.impressions === "");
check("normalizeTrafficRow blank position stays blank", blankRow.position === "");
check("normalizeTrafficRow blank ctr can calculate aggregate zero", blankRow.ctr === 0);

const zeroRow = normalizeTrafficRow({
  query: "zero click keyword",
  page: "https://example.com/zero",
  clicks: "0",
  impressions: "10",
  ctr: "",
  position: "8.2"
});
check("normalizeTrafficRow real zero clicks stays zero", zeroRow.clicks === 0);
check("normalizeTrafficRow real impressions parses", zeroRow.impressions === 10);
check("normalizeTrafficRow real position parses", zeroRow.position === 8.2);
check("normalizeTrafficRow derives zero CTR from zero clicks", zeroRow.ctr === 0);

const aggregate = aggregateTrafficRows([blankRow, zeroRow]);
check("aggregate sums blank clicks as zero internally", aggregate.clicks === 0);
check("aggregate sums numeric impressions", aggregate.impressions === 10);

const blankTopQueries = normalizeTrafficList([blankRow], "query");
check("top query blank clicks stays unknown", blankTopQueries[0].clicks === "");
check("top query blank impressions stays unknown", blankTopQueries[0].impressions === "");
check("top query blank position stays unknown", blankTopQueries[0].position === "");

const mixedTopQueries = normalizeTrafficList([blankRow, zeroRow], "query");
check("top query real zero still displays zero", mixedTopQueries.some((row) => row.query === "zero click keyword" && row.clicks === 0 && row.impressions === 10));

const totals = normalizeTrafficTotals({ clicks: "", impressions: "", ctr: "", avgPosition: "" });
check("totals keep aggregate clicks numeric", totals.clicks === 0);
check("totals keep aggregate impressions numeric", totals.impressions === 0);

const snapshot = normalizeTrafficSnapshot({
  source: "gsc_csv",
  sourceLabel: "verify blank rows",
  collectionMode: "user_imported_gsc_export",
  host: "example.com",
  rows: [blankRow, zeroRow]
});
check("snapshot available because rows exist", snapshot.status === "available");
check("GSC csv snapshot is usable but not provider verified", snapshot.verified === true && snapshot.providerVerified === false && snapshot.evidenceTier === "imported_export");
const selfDeclaredVerified = normalizeTrafficSnapshot({
  source: "gsc_csv",
  sourceLabel: "self declared verified",
  verified: true,
  host: "example.com",
  rows: [zeroRow]
});
check("client verified true cannot manufacture GSC provenance", selfDeclaredVerified.verified === false && selfDeclaredVerified.providerVerified === false && selfDeclaredVerified.evidenceTier === "unverified");
check("snapshot preserves blank row clicks", snapshot.rows[0].clicks === "");
check("snapshot preserves blank row impressions", snapshot.rows[0].impressions === "");
check("snapshot preserves blank row position", snapshot.rows[0].position === "");
check("snapshot preserves real zero row clicks", snapshot.rows[1].clicks === 0);
check("snapshot aggregates without fake row value", snapshot.totals.clicks === 0 && snapshot.totals.impressions === 10);

let placeholderGscRejected = false;
try {
  normalizeTrafficSnapshot({
    source: "gsc_csv",
    sourceLabel: "blank template",
    host: "example.com",
    rows: [{ query: "search query", page: "https://example.com/page", clicks: "", impressions: "", ctr: "", position: "", country: "", device: "", date: "YYYY-MM-DD" }]
  });
} catch (error) {
  placeholderGscRejected = /template placeholder/.test(error.message || String(error));
}
check("GSC placeholder template rejected", placeholderGscRejected);

let placeholderEstimateRejected = false;
try {
  normalizeTrafficEstimate({
    host: "example.com",
    source: "similarweb_or_semrush_import",
    monthlyVisits: "",
    bounceRate: "",
    pagesPerVisit: "",
    visitDuration: "",
    globalRank: "",
    countryRank: "",
    topKeywords: [{ keyword: "keyword", traffic: "", volume: "", cpc: "" }]
  });
} catch (error) {
  placeholderEstimateRejected = /blank example.com template/.test(error.message || String(error));
}
check("traffic estimate placeholder template rejected", placeholderEstimateRejected);

let placeholderAiRejected = false;
try {
  normalizeAiObservation({ prompt: "your prompt", capturedAt: "YYYY-MM-DD", answerText: "", competitorsMentioned: [], citationUrls: [], notes: "" }, { host: "example.com" });
} catch (error) {
  placeholderAiRejected = /template placeholder prompt/.test(error.message || String(error));
}
check("AI visibility placeholder template rejected", placeholderAiRejected);

const unknownAiObservation = normalizeAiObservation({ prompt: "best tools", answerText: "Captured answer", mentionedBrand: "unknown" }, { host: "example.com" });
check("Workbench AI unknown stays unknown and needs data", unknownAiObservation.mentionedBrand === "unknown" && unknownAiObservation.observationStatus === "needs_data" && unknownAiObservation.actionReady === false);
const completeAiObservation = normalizeAiObservation({ prompt: "best tools", platform: "chatgpt", model: "gpt-5", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: "workbench-ai-1", answerText: "Competitor only", answerComplete: true, mentionedBrand: "false" }, { host: "example.com" });
check("Workbench strict false AI observation becomes complete prompt hypothesis input", completeAiObservation.mentionedBrand === false && completeAiObservation.observationStatus === "complete" && completeAiObservation.gapType === "mention_gap" && completeAiObservation.evidenceEnvelope.provenance.sampleId === "workbench-ai-1");

const gscConfig = normalizeGscSourceConfig({
  host: "https://Example.com/path",
  property: "sc-domain:example.com",
  db: "/tmp/example-gsc.sqlite",
  sourceLabel: "GSC Search Analytics · local SQLite"
});
check("GSC source config normalizes host", gscConfig.host === "example.com" && gscConfig.db === "/tmp/example-gsc.sqlite");
let gscSecretRejected = false;
try {
  normalizeGscSourceConfig({ host: "example.com", db: "/tmp/example.sqlite", refreshToken: "secret" });
} catch (error) {
  gscSecretRejected = /OAuth tokens|client secrets|cookies/.test(error.message || String(error));
}
check("GSC source config rejects secrets", gscSecretRejected);

const tasks = normalizePageTasks({
  source: "seo_copilot_extension",
  evidenceId: "ev_verify_tasks",
  url: "https://example.com/no-title",
  origin: "https://example.com",
  host: "example.com",
  score: 45,
  impact: { p0: 1 },
  fixes: [
    { priority: "P0", title: "补 title", why: "没有标题会严重影响搜索结果展示。", how: "<title>核心关键词 | 品牌名</title>" },
    { priority: "P1", title: "优化 description", why: "摘要太短。", how: "写清楚适合谁、解决什么、为什么值得点。" }
  ],
  evidence: [{ title: "Title", value: "缺失", source: "DOM document.title" }]
});
check("page fixes create tasks", tasks.length === 2);
check("task keeps todo status", tasks[0].status === "todo");
check("task keeps evidence id", tasks[0].evidenceId === "ev_verify_tasks");
check("task keeps proof missing", tasks[0].proof.required === true && tasks[0].proof.status === "missing");
check("task has verification steps", tasks[0].verificationSteps.length >= 3);
check("task priority scoring", tasks[0].priorityScore > tasks[1].priorityScore);
check("task category inferred", tasks[0].category === "serp_ctr");
const doingTask = updateTaskRecord(tasks[0], { status: "doing" });
check("task status can move to doing", doingTask.status === "doing" && doingTask.proof.status === "missing");
const assignedTask = updateTaskRecord(tasks[0], { owner: "Content Team", dueDate: "2026-06-30" });
check("task assignment saves owner due date", assignedTask.owner === "Content Team" && assignedTask.dueDate === "2026-06-30");
let verifiedWithoutProofRejected = false;
try {
  updateTaskRecord(tasks[0], { status: "verified" });
} catch (error) {
  verifiedWithoutProofRejected = error.message.includes("requires proof");
}
check("task verified rejects missing proof", verifiedWithoutProofRejected);
let weakProofNoteRejected = false;
try {
  updateTaskRecord(tasks[0], { status: "verified", proofNote: "Fixed manually." });
} catch (error) {
  weakProofNoteRejected = /requires traceable proof/.test(error.message || String(error));
}
check("task verified rejects weak note-only proof", weakProofNoteRejected);
const verifiedTask = updateTaskRecord(tasks[0], { status: "verified", proofNote: "Re-audit ev_verify_tasks_after shows canonical fixed." });
check("task verified accepts traceable proof note", verifiedTask.status === "verified" && verifiedTask.proof.status === "provided" && Boolean(verifiedTask.proof.verifiedAt));
const boundaryOnlyTask = {
  ...tasks[0],
  proof: {
    required: true,
    status: "provided",
    kind: "external_boundary",
    note: "External boundary proof attached for Semrush paid export boundary. Boundary: this proof documents the dependency and does not prove the dependency is solved.",
    evidenceId: "external_boundary:semrush_paid_export"
  }
};
let boundaryOnlyVerifiedRejected = false;
try {
  updateTaskRecord(boundaryOnlyTask, { status: "verified" });
} catch (error) {
  boundaryOnlyVerifiedRejected = /external boundary proof is not enough/.test(error.message || String(error));
}
check("task verified rejects existing external boundary proof", boundaryOnlyVerifiedRejected);
let newBoundaryProofRejected = false;
try {
  updateTaskRecord(tasks[0], { status: "verified", proof: { kind: "external_boundary", note: "External boundary proof attached for OAuth callback boundary." } });
} catch (error) {
  newBoundaryProofRejected = /external boundary proof is not enough/.test(error.message || String(error));
}
check("task verified rejects new external boundary proof", newBoundaryProofRejected);
const boundaryWithLiveProof = updateTaskRecord(boundaryOnlyTask, { status: "verified", proofNote: "Owner granted Semrush export permission and CSV import manifest import_semrush_123 is attached." });
check("task verified accepts live proof after boundary proof", boundaryWithLiveProof.status === "verified" && boundaryWithLiveProof.proof.status === "provided" && boundaryWithLiveProof.proof.kind === "standard" && !JSON.stringify(boundaryWithLiveProof.proof).includes("external_boundary"));
const sensitiveProofTask = updateTaskRecord(tasks[0], {
  status: "verified",
  proofNote: "Re-audit passed. private key id=sample-123 access token=sample-access Bearer sampleBearer cookie=session",
  proof: {
    evidenceId: "ev_sample authorization=sample-auth",
    screenshotId: "shot_1 client secret=sample-client-secret"
  },
  owner: "owner cookie=sample-owner-cookie",
  dueDate: "2026-06-30"
});
const sensitiveProofJson = JSON.stringify(sensitiveProofTask);
check("task proof redacts sensitive fields", sensitiveProofTask.status === "verified" && sensitiveProofTask.proof.status === "provided" && sensitiveProofTask.proof.note.includes("private key id=[redacted]") && sensitiveProofTask.proof.note.includes("access token=[redacted]") && sensitiveProofTask.proof.note.includes("Bearer [redacted]") && sensitiveProofTask.proof.note.includes("cookie=[redacted]") && sensitiveProofTask.proof.evidenceId.includes("authorization=[redacted]") && sensitiveProofTask.proof.screenshotId.includes("client secret=[redacted]") && sensitiveProofTask.owner.includes("cookie=[redacted]") && !/sample-(123|access|auth|client-secret|owner-cookie)|sampleBearer/.test(sensitiveProofJson));
let invalidStatusRejected = false;
try {
  updateTaskRecord(tasks[0], { status: "finished" });
} catch (error) {
  invalidStatusRejected = error.message.includes("invalid task status");
}
check("task invalid status rejected", invalidStatusRejected);
const issuePayload = buildExternalIssuePayload(tasks[0], "github");
check("external issue payload has proof rule", issuePayload.body.includes("Integrity rule") && issuePayload.seoCopilot.proofRequired === true);
const githubPublicConfig = normalizeExternalIssuePublicConfig({ provider: "github", owner: "openai", repo: "seo-copilot" });
check("external issue public config normalizes github", githubPublicConfig.provider === "github" && githubPublicConfig.github.owner === "openai" && githubPublicConfig.github.repo === "seo-copilot");
let issueSecretRejected = false;
try {
  normalizeExternalIssuePublicConfig({ provider: "github", owner: "openai", repo: "seo-copilot", token: "secret" });
} catch (error) {
  issueSecretRejected = /tokens|cookies|authorization/.test(error.message || String(error));
}
check("external issue public config rejects secrets", issueSecretRejected);
const issueDryRun = buildExternalIssueDryRun({ tasks }, { provider: "github", host: "example.com" });
check("external issue dry run creates payloads", issueDryRun.ok && issueDryRun.mode === "dry_run" && issueDryRun.taskCount === tasks.length && issueDryRun.payloads.length === tasks.length);
check("external issue dry run does not call APIs", issueDryRun.integrity.noExternalApiCalled === true && issueDryRun.integrity.noIssueCreated === true);
check("external issue dry run reports missing config", issueDryRun.canCreateLive === false && issueDryRun.configErrors.some((error) => error.includes("github.token")));
const issueReadiness = buildExternalIssueReadiness({ tasks }, { provider: "github", host: "example.com" });
check("external issue readiness stays non-live", issueReadiness.mode === "readiness_only" && issueReadiness.boundary.noExternalApiCalled === true && issueReadiness.boundary.noIssueCreated === true && issueReadiness.boundary.noSecretReturned === true);
check("external issue readiness has curl preview without secret value", issueReadiness.curlPreviews.length > 0 && issueReadiness.curlPreviews[0].includes("$SEO_COPILOT_GITHUB_TOKEN") && !issueReadiness.curlPreviews[0].includes("secret"));
check("external issue readiness keeps proof boundary", issueReadiness.runbook.includes("external issue creation is not SEO verification") && issueReadiness.boundary.proofRequiredForVerified === true);
let issueLiveNoConfirmRejected = false;
try {
  await createExternalIssuesLive({ tasks }, { provider: "github", host: "example.com" }, { fetchImpl: async () => { throw new Error("should not call"); } });
} catch (error) {
  issueLiveNoConfirmRejected = /CREATE EXTERNAL ISSUES/.test(error.message || String(error));
}
check("external issue live create requires explicit confirmation", issueLiveNoConfirmRejected);
const tempIssueConfigDir = makeVerifierTempDirectory("seo-issue-live-");
const tempIssueConfigPath = join(tempIssueConfigDir, "issues.json");
writeFileSync(tempIssueConfigPath, JSON.stringify({ github: { owner: "openai", repo: "seo-copilot" } }));
const issueChildEnv = { ...process.env };
for (const key of Object.keys(issueChildEnv)) {
  if (/(?:^|_)(?:GOOGLE|GSC|OAUTH|GITHUB|GH|ATLASSIAN|JIRA|LINEAR)(?:_|$)/i.test(key)) delete issueChildEnv[key];
}
delete issueChildEnv.SEO_COPILOT_DISABLE_EXTERNAL_NETWORK;
delete issueChildEnv.NODE_OPTIONS;
delete issueChildEnv.NODE_PATH;
issueChildEnv.SEO_COPILOT_GITHUB_TOKEN = "live-secret-token";
const issueLiveFixtureOutput = execFileSync(process.execPath, ["--input-type=module", "-e", `
  globalThis.fetch = async () => { throw new Error("unexpected non-injected fetch"); };
  const { createExternalIssuesLive } = await import(${JSON.stringify(resolve(verifierRoot, "workbench-api.mjs"))});
  let liveFetchCall = null;
  const issueLive = await createExternalIssuesLive({ tasks: ${JSON.stringify(tasks)} }, {
    provider: "github",
    host: "example.com",
    configPath: ${JSON.stringify(tempIssueConfigPath)},
    confirmLiveCreate: "CREATE EXTERNAL ISSUES",
    limit: 1
  }, {
    fetchImpl: async (endpoint, options = {}) => {
      liveFetchCall = {
        endpoint,
        authorizationMatched: String(options.headers?.authorization || "").includes("live-secret-token")
      };
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ number: 42, html_url: "https://github.example/issues/42" })
      };
    }
  });
  console.log(JSON.stringify({ issueLive, liveFetchCall }));
`], {
  cwd: verifierRoot,
  encoding: "utf8",
  timeout: 15_000,
  env: issueChildEnv
});
const issueLiveFixture = JSON.parse(issueLiveFixtureOutput);
const issueLive = issueLiveFixture.issueLive;
const liveFetchCall = issueLiveFixture.liveFetchCall;
check("external issue live create uses only the injected offline fixture transport", issueLive.ok && issueLive.createdCount === 1 && issueLive.created[0].externalUrl.includes("issues/42") && liveFetchCall.endpoint.includes("/repos/openai/seo-copilot/issues") && liveFetchCall.authorizationMatched === true);
check("external issue live create response redacts token", !JSON.stringify(issueLive).includes("live-secret-token") && issueLive.boundary.issueCreationIsNotSeoOutcomeProof === true);
const oauthReadiness = buildGscOAuthReadiness({ host: "example.com" });
check("GSC OAuth readiness is runbook only", oauthReadiness.mode === "readiness_only" && oauthReadiness.boundary.noOAuthFlowStarted === true && oauthReadiness.boundary.noRefreshTokenStored === true && oauthReadiness.boundary.noGoogleApiCalled === true);
check("GSC OAuth readiness uses readonly scope", oauthReadiness.requiredScopes.includes("https://www.googleapis.com/auth/webmasters.readonly") && oauthReadiness.sqliteContract.requiredDimensions.includes("query") && oauthReadiness.sqliteContract.requiredDimensions.includes("page"));
const safeGscReadiness = buildSafeGscReadinessSnapshot({ host: "example.com" });
check("GSC readiness report snapshot is safe", safeGscReadiness.mode === "service_account_readiness" && safeGscReadiness.serviceAccount.listSitesCommand.includes("/secure/path/service-account.json") && safeGscReadiness.boundary.noTrafficFabricated === true);
check("GSC readiness snapshot avoids key path and tokens", !JSON.stringify(safeGscReadiness).includes("GOOGLE_APPLICATION_CREDENTIALS") && !JSON.stringify(safeGscReadiness).includes("Bearer ") && !JSON.stringify(safeGscReadiness).includes("private_" + "key"));
check("GSC readiness snapshot is diagnostic not traffic proof", safeGscReadiness.status !== "available" && safeGscReadiness.serviceAccount.syncCommand.includes("--key /secure/path/service-account.json"));
check("GSC readiness keeps unobserved Search Analytics rows unknown", safeGscReadiness.searchRows === null);
const gscReadinessDb = { gscReadinessSnapshots: [], changeLog: [] };
storeGscReadinessSnapshot(gscReadinessDb, safeGscReadiness);
check("GSC readiness snapshot stores report evidence", gscReadinessDb.gscReadinessSnapshots.length === 1 && gscReadinessDb.changeLog.some((event) => event.entityType === "gsc_readiness" && event.action === "captured"));
const lastRunDb = {
  gscReadinessSnapshots: [
    { id: "old_run", host: "example.com", createdAt: "2026-06-01T00:00:00.000Z", property: "sc-domain:example.com", lastRun: { mode: "list_sites", ok: false, ranAt: "2026-06-01T00:00:00.000Z", error: "old", diagnostic: { category: "network_timeout", endpoint: "https://oauth2.googleapis.com/token" } } },
    { id: "new_run", host: "example.com", createdAt: "2026-06-02T00:00:00.000Z", property: "sc-domain:example.com", lastRun: { mode: "dry_run", ok: false, ranAt: "2026-06-02T00:00:00.000Z", rowCount: 0, error: "Bearer ya29.secret token", diagnostic: { stage: "token_exchange", category: "network_unreachable", endpoint: "https://oauth2.googleapis.com/token", timeoutMs: 60000, context: { mode: "dry_run_search_analytics", property: "sc-domain:example.com", keyParsed: true, serviceAccount: "gsc-test@example.iam.gserviceaccount.com", projectId: "safe-project" } } } },
    { id: "other_run", host: "other.com", createdAt: "2026-06-03T00:00:00.000Z", property: "sc-domain:other.com", lastRun: { mode: "sync", ok: true, ranAt: "2026-06-03T00:00:00.000Z", rowCount: 10 } }
  ]
};
const latestRun = latestGscServiceAccountRun(lastRunDb, { host: "example.com" });
check("GSC latest service account run is returned by host", latestRun && latestRun.mode === "dry_run" && latestRun.diagnostic.category === "network_unreachable" && latestRun.property === "sc-domain:example.com");
check("GSC failed legacy zero keeps unobserved Search Analytics rows unknown", latestRun && latestRun.rowCount === null);
check("GSC latest service account run keeps safe diagnostic context", latestRun && latestRun.diagnostic.context.keyParsed === true && latestRun.diagnostic.context.serviceAccount === "gsc-test@example.iam.gserviceaccount.com" && latestRun.diagnostic.context.projectId === "safe-project" && !JSON.stringify(latestRun).includes("service-account.json"));
check("GSC latest service account run redacts tokens", latestRun && !latestRun.error.includes("ya29.secret") && latestRun.error.includes("[redacted access token]"));
const explicitZeroRun = latestGscServiceAccountRun({
  gscReadinessSnapshots: [{ id: "zero_run", host: "zero.example", createdAt: "2026-06-02T00:00:00.000Z", lastRun: { mode: "dry_run", ok: true, rowCount: 0 } }]
}, { host: "zero.example" });
check("GSC successful query preserves explicitly observed zero rows", explicitZeroRun && explicitZeroRun.rowCount === 0);
const networkSnapshot = safeGscNetworkCheckSnapshot({ host: "example.com" }, {
  ok: false,
  mode: "gsc_google_api_network_check",
  checkedAt: "2026-06-04T00:00:00.000Z",
  timeoutMs: 5000,
  status: "google_api_unreachable",
  diagnosis: "Bearer ya29.secret could not reach Google.",
  probes: [{ ok: false, endpoint: "https://oauth2.googleapis.com/token", status: null, category: "network_timeout", latencyMs: 5000, error: "authorization: Bearer ya29.secret" }],
  nextActions: ["Retry after network works."],
  boundary: { noTrafficFabricated: true }
});
const networkDb = { gscReadinessSnapshots: [], changeLog: [] };
storeGscReadinessSnapshot(networkDb, networkSnapshot);
const latestNetwork = latestGscNetworkCheck(networkDb, { host: "example.com" });
check("GSC network check snapshot is diagnostic only", networkSnapshot.mode === "gsc_network_check" && networkSnapshot.boundary.noSearchAnalyticsCalled === true && networkSnapshot.boundary.noTrafficFabricated === true && networkSnapshot.searchRows === null);
check("GSC latest network check is returned by host", latestNetwork && latestNetwork.status === "google_api_unreachable" && latestNetwork.probes[0].category === "network_timeout");
check("GSC latest network check redacts tokens", latestNetwork && !JSON.stringify(latestNetwork).includes("ya29.secret") && JSON.stringify(latestNetwork).includes("[redacted access token]"));
check("GSC network check stores change log without traffic proof", networkDb.changeLog.some((event) => event.action === "network_checked" && event.evidence.noTrafficFabricated === true));
const gscSetupTaskState = buildGscReadinessSetupTasks({
  gscReadinessSnapshots: [networkSnapshot],
  tasks: [],
  changeLog: []
}, { host: "example.com" });
check("GSC readiness setup tasks are generated", gscSetupTaskState.ok && gscSetupTaskState.mode === "gsc_readiness_setup_tasks" && gscSetupTaskState.taskCount >= 2);
check("GSC readiness setup tasks require proof", gscSetupTaskState.tasks.every((task) => task.source === "gsc_readiness_setup" && task.category === "data_pipeline" && task.proof.required === true && task.proof.status === "missing"));
check("GSC readiness setup tasks do not claim traffic proof", gscSetupTaskState.integrity.join(" ").includes("not SEO outcome proof") && gscSetupTaskState.tasks.some((task) => task.title.includes("Search Analytics")) && !JSON.stringify(gscSetupTaskState).includes("private_" + "key"));
let gscSetupVerifiedRejected = false;
try {
  updateTaskRecord(gscSetupTaskState.tasks[0], { status: "verified" });
} catch (error) {
  gscSetupVerifiedRejected = /requires proof/.test(error.message || String(error));
}
check("GSC readiness setup task cannot verify without proof", gscSetupVerifiedRejected);
const tempGscKeyConfigDir = makeVerifierTempDirectory("seo-gsc-key-path-");
try {
  const tempKeyPath = join(tempGscKeyConfigDir, "service-account.json");
  const tempConfigPath = join(tempGscKeyConfigDir, "gsc-service-account-config.json");
  const fakeKey = [
    "-----BEGIN " + "PRIVATE KEY-----",
    "MIIBVwIBADANBgkqhkiG9w0BAQEFAASCAT8wggE7AgEAAkEAverify",
    "-----END " + "PRIVATE KEY-----"
  ].join("\\n");
  writeFileSync(tempKeyPath, JSON.stringify({
    type: "service_account",
    project_id: "verify-project",
    ["private_" + "key_id"]: "should-redact",
    ["private_" + "key"]: fakeKey,
    client_email: "gsc-verify@verify-project.iam.gserviceaccount.com",
    token_uri: "https://oauth2.googleapis.com/token"
  }));
  const keyPathResultText = execFileSync(process.execPath, ["--input-type=module", "-e", `
    process.env.SEO_COPILOT_GSC_SERVICE_ACCOUNT_CONFIG = ${JSON.stringify(tempConfigPath)};
    const { saveGscServiceAccountKeyPath, inspectGscServiceAccountEnv } = await import(${JSON.stringify(resolve(verifierRoot, "workbench-api.mjs"))});
    const saved = saveGscServiceAccountKeyPath({ keyPath: ${JSON.stringify(tempKeyPath)} });
    const readiness = inspectGscServiceAccountEnv();
    console.log(JSON.stringify({ saved, readiness }));
  `], { encoding: "utf8", timeout: 15_000 });
  const keyPathResult = JSON.parse(keyPathResultText);
  const savedConfigText = readFileSync(tempConfigPath, "utf8");
  check("GSC key path config accepts local path only", keyPathResult.saved.ok === true && keyPathResult.saved.serviceAccount.clientEmail === "gsc-verify@verify-project.iam.gserviceaccount.com" && keyPathResult.readiness.status === "valid_service_account_key");
  check("GSC key path config file stores path not key JSON", savedConfigText.includes(tempKeyPath) && savedConfigText.includes("local_path_only_no_key_material") && !savedConfigText.includes("should-redact") && !savedConfigText.includes("BEGIN " + "PRIVATE KEY") && !savedConfigText.includes("gsc-verify@verify-project"));
  check("GSC key path config result omits private key fields", !JSON.stringify(keyPathResult).includes("should-redact") && !JSON.stringify(keyPathResult).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(keyPathResult).includes("private_" + "key"));
} finally {
  rmSync(tempGscKeyConfigDir, { recursive: true, force: true });
}
const pairingStatus = buildPairingStatus({ client: "verify-extension" });
check("local pairing status succeeds without returning token", pairingStatus.ok && pairingStatus.paired === true && pairingStatus.boundary.noTokenReturned === true && !JSON.stringify(pairingStatus).includes("seo-copilot-local-dev-token"));
check("local pairing keeps outcome boundary", pairingStatus.integrity.join(" ").includes("does not prove rankings") && pairingStatus.boundary.noSeoOutcomeClaimed === true && pairingStatus.boundary.noExternalApiCalled === true);
const pageSnapshotState = pageSnapshots({
  audits: [
    { id: "audit_old", evidenceId: "ev_old", url: "https://example.com/a", raw: { host: "example.com" }, score: 70 },
    { id: "audit_new", evidenceId: "ev_new", url: "https://example.com/a", raw: { host: "example.com" }, score: 88 },
    { id: "audit_other", evidenceId: "ev_other", url: "https://other.com/a", raw: { host: "other.com" }, score: 55 }
  ]
}, { url: "https://example.com/a", limit: 5 });
check("page snapshots filter local history", pageSnapshotState.ok && pageSnapshotState.mode === "local_page_snapshots" && pageSnapshotState.count === 2 && pageSnapshotState.snapshots[0].id === "audit_new");
check("page snapshots keep external boundary", pageSnapshotState.integrity.join(" ").includes("does not crawl") && pageSnapshotState.integrity.join(" ").includes("indexing/ranking/click"));
const verifierSuites = listVerifierSuites();
const allVerifierFiles = readdirSync(verifierRoot).filter((file) => /^verify-.*\.mjs$/.test(file)).sort();
const documentationOnlyVerifierFiles = VERIFIER_MANIFEST.cliOnly;
const runtimeVerifierFiles = VERIFIER_MANIFEST.runtime;
const allSuiteFiles = Array.from(new Set(verifierSuites.flatMap((suite) => suite.files))).sort();
const suiteSummary = verifierSuites.map((suite) => ({
  name: suite.name,
  count: suite.count,
  includesPrivilegedLocalVerifier: suite.includesPrivilegedLocalVerifier
}));
check("verifier manifest covers runtime verifier files", runtimeVerifierFiles.every((file) => allSuiteFiles.includes(file)) && allVerifierFiles.every((file) => [...runtimeVerifierFiles, ...documentationOnlyVerifierFiles].includes(file)));
check("verifier manifest exposes CLI-only verifier via all suite", documentationOnlyVerifierFiles.every((file) => VERIFIER_MANIFEST.suites.all.includes(file)) && !VERIFIER_MANIFEST.suites.full.some((file) => documentationOnlyVerifierFiles.includes(file)));
check("verifier frontend has no stale fallback suite list", readFileSync(resolve(verifierRoot, "popup.js"), "utf8").includes("DEFAULT_VERIFIER_SUITES = []"));
check("verifier suites expose quick suite", verifierSuites.some((suite) => suite.name === "quick" && suite.files.includes("verify-static.mjs")));
check("verifier suites expose UI browser suite", verifierSuites.some((suite) => suite.name === "ui" && suite.files.includes("verify-browser-render.mjs") && suite.includesPrivilegedLocalVerifier === true));
check("evidence suite includes evidence trust verifier", verifierSuites.some((suite) => suite.name === "evidence" && suite.files.includes("verify-evidence-trust.mjs")));
check("verifier default full excludes privileged local verifiers", verifierSuites.some((suite) => suite.name === "full" && !suite.files.includes("verify-browser-render.mjs") && !suite.files.includes("verify-workbench.mjs")));
const verifierRun = runVerifierSuite({ files: ["verify-prd-coverage.mjs"], requestedBy: "logic_verifier" });
check("verifier run executes allowlist file", verifierRun.ok && verifierRun.mode === "allowlist_node_verifier" && verifierRun.total === 1 && verifierRun.results[0].file === "verify-prd-coverage.mjs");
check("verifier run keeps integrity boundary", verifierRun.boundary.allowlistOnly === true && verifierRun.boundary.noShell === true && verifierRun.integrity.join(" ").includes("does not accept arbitrary shell commands"));
let verifierRejectsPrivileged = false;
try {
  runVerifierSuite({ files: ["verify-browser-render.mjs"] });
} catch (error) {
  verifierRejectsPrivileged = /local Chrome or localhost permission/.test(error.message || String(error));
}
check("verifier run guards privileged local verifiers", verifierRejectsPrivileged);
const privilegedRun = runVerifierSuite({
  files: ["verify-browser-render.mjs"],
  includeNetwork: true,
  requestedBy: "logic_privileged_probe",
  runner: (file) => ({
    file,
    ok: false,
    exitCode: 1,
    requiresLocalPermission: file === "verify-browser-render.mjs",
    failureKind: file === "verify-browser-render.mjs" ? "local_permission_or_environment" : "verifier_failure",
    failureNote: "Simulated local permission failure for logic verification.",
    startedAt: "2026-06-18T00:00:00.000Z",
    durationMs: 1,
    passCount: 0,
    failCount: 1,
    logTail: "simulated local Chrome permission failure"
  })
});
check("verifier run labels privileged local verifier", privilegedRun.results[0].requiresLocalPermission === true && (privilegedRun.results[0].ok || privilegedRun.results[0].failureKind === "local_permission_or_environment"));
const zeroAssertionRun = runVerifierSuite({
  files: ["verify-static.mjs"],
  runner: (file) => ({ file, ok: true, exitCode: 0, passedAssertions: 0, failedAssertions: 0, totalAssertions: 0 })
});
check("exit zero with no assertions is indeterminate", zeroAssertionRun.ok === false && zeroAssertionRun.summary.status === "indeterminate" && zeroAssertionRun.results[0].failureKind === "zero_assertions");
let verifierRejectsPath = false;
try {
  runVerifierSuite({ files: ["../package.json"] });
} catch (error) {
  verifierRejectsPath = /Unsupported verifier/.test(error.message || String(error));
}
check("verifier run rejects arbitrary paths", verifierRejectsPath);
const prdCoverageNoRuns = buildPrdCoverage({ exists: () => true, verifierRuns: [] });
check("PRD coverage does not treat file presence as pass", prdCoverageNoRuns.verifierEvidence.notRunFiles > 0 && prdCoverageNoRuns.closed.some((item) => item.evidenceStatus === "verifier_files_present_run_missing"));
const currentTime = new Date().toISOString();
const staticPassingResult = normalizeExecutedVerifierResult({ file: "verify-static.mjs", ok: true, exitCode: 0, passedAssertions: 100, failedAssertions: 0, totalAssertions: 100 }, "verify-static.mjs", {
  fingerprint: currentVerifierFingerprint("verify-static.mjs")
});
const prdCoverageWithRuns = buildPrdCoverage({
  generatedAt: currentTime,
  exists: () => true,
  verifierRuns: [{
    id: "verifier_run_logic",
    suite: "quick",
    finishedAt: currentTime,
    results: [
      staticPassingResult,
      { file: "verify-workbench.mjs", ok: false, requiresLocalPermission: true, failureKind: "local_permission_or_environment", failureNote: "localhost unavailable", passCount: 0, failCount: 1 }
    ]
  }]
});
check("PRD coverage maps latest run pass evidence", prdCoverageWithRuns.verifierEvidence.latestPassedFiles >= 1 && prdCoverageWithRuns.closed.some((item) => item.evidence.some((row) => row.file === "verify-static.mjs" && row.runStatus === "passed")));
check("PRD coverage maps local permission evidence", prdCoverageWithRuns.verifierEvidence.latestLocalPermissionFiles >= 1 && prdCoverageWithRuns.closed.some((item) => item.evidence.some((row) => row.file === "verify-workbench.mjs" && row.runStatus === "local_permission_or_environment")));
const verifierCliDir = makeVerifierTempDirectory("seo-verifier-cli-");
const verifierCliDbPath = join(verifierCliDir, "workbench.json");
try {
  const verifierCliOutput = execFileSync(process.execPath, ["scripts/record-verifier-run.mjs", "--file", "verify-evidence-trust.mjs", "--db", verifierCliDbPath], { cwd: verifierRoot, encoding: "utf8", timeout: 30_000 });
  const verifierCliJson = JSON.parse(verifierCliOutput);
  const verifierCliDb = JSON.parse(readFileSync(verifierCliDbPath, "utf8"));
  const verifierCliCoverage = buildPrdCoverage({ exists: () => true, verifierRuns: verifierCliDb.verifierRuns });
  check("verifier CLI records allowlist run into DB", verifierCliJson.ok === true && verifierCliDb.verifierRuns.length === 1 && verifierCliDb.verifierRuns[0].results.some((row) => row.file === "verify-evidence-trust.mjs" && row.ok === true));
  check("verifier CLI reduces PRD not-run evidence", verifierCliCoverage.closed.some((item) => item.evidence.some((row) => row.file === "verify-evidence-trust.mjs" && row.runStatus === "passed")));
  check("verifier CLI writes safe changelog boundary", verifierCliDb.changeLog.some((event) => event.source === "cli_verifier_center" && event.evidence.noSeoOutcomeProof === true));
} finally {
  rmSync(verifierCliDir, { recursive: true, force: true });
}
const deleteDb = {
  sites: [{ host: "example.com" }, { host: "other.com" }],
  tasks: [{ id: "del_task", host: "example.com" }, { id: "keep_task", host: "other.com" }],
  trafficSnapshots: [{ id: "del_traffic", url: "https://example.com/page" }, { id: "keep_traffic", url: "https://other.com/page" }],
  gscReadinessSnapshots: [{ id: "del_gsc_readiness", host: "example.com" }, { id: "keep_gsc_readiness", host: "other.com" }],
  semrushImports: [{ id: "del_import", site: "example.com" }, { id: "keep_import", site: "other.com" }],
  changeLog: [{ id: "del_log", host: "example.com" }, { id: "keep_log", host: "other.com" }]
};
const deletePlan = buildSiteDataDeletionPlan(deleteDb, { host: "example.com" });
check("site data delete dry run counts target only", deletePlan.mode === "dry_run" && deletePlan.totalRecords === 6 && deleteDb.tasks.length === 2);
check("site data delete dry run includes GSC readiness", deletePlan.counts.gscReadinessSnapshots === 1 && deletePlan.sampleIds.gscReadinessSnapshots.includes("del_gsc_readiness"));
const deleteRejected = deleteSiteData(JSON.parse(JSON.stringify(deleteDb)), { host: "example.com", confirm: true, confirmHost: "wrong.com" });
check("site data delete rejects wrong confirmation", deleteRejected.ok === false && deleteRejected.error === "confirmation required");
const deleteWorkDb = JSON.parse(JSON.stringify(deleteDb));
const deletedSite = deleteSiteData(deleteWorkDb, { host: "example.com", confirm: true, confirmHost: "example.com" });
check("site data delete removes only target host", deletedSite.ok && deletedSite.mode === "deleted" && deleteWorkDb.tasks.length === 1 && deleteWorkDb.tasks[0].host === "other.com" && deleteWorkDb.sites.length === 1 && deleteWorkDb.sites[0].host === "other.com");
check("site data delete removes target GSC readiness only", deleteWorkDb.gscReadinessSnapshots.length === 1 && deleteWorkDb.gscReadinessSnapshots[0].host === "other.com");
check("site data delete does not delete external files", deletedSite.externalFilesUntouched === true && deletedSite.integrity.join(" ").includes("External files"));

const backupSourceDb = {
  sites: [{ id: "site_example", host: "example.com" }],
  tasks: [
    { id: "task_existing", host: "example.com", status: "done", proof: { required: true, status: "missing" } },
    { id: "task_verified", host: "example.com", status: "verified", proof: { required: true, status: "provided", note: "Manual re-audit evidence." } }
  ],
  gscReadinessSnapshots: [{ ...safeGscReadiness, id: "gsc_ready_backup", host: "example.com" }],
  semrushImports: [{ id: "import_1", host: "example.com", kind: "keyword_magic", rows: [{ keyword: "seo backup", volume: 10 }] }],
  experimentDefinitions: [{ id: "experiment_backup", host: "example.com", primaryMetric: "ctr" }],
  experimentOutcomeSnapshots: [{ id: "experiment_outcome_backup", host: "example.com", experimentId: "experiment_backup", interval: { lower: -0.01, upper: 0.02 } }],
  siteAudits: [{
    id: "site_audit_render_backup",
    host: "example.com",
    renderingCoverage: { requested: true, evidenceStatus: "partial", attemptedPages: 1, availablePages: 1, partialPages: 0, unavailablePages: 0, notAttemptedPages: 1 },
    pages: [{ url: "https://example.com/", renderedEvidence: { requested: true, captureState: "available", finalUrl: "https://example.com/", renderedDomHash: "render-hash", snapshot: { h1Count: 1 } }, renderComparison: { state: "observed", classification: "observed_render_delta", additions: ["h1Count"] } }]
  }],
  javascriptRenderSnapshots: [{ id: "render_backup", host: "example.com", url: "https://example.com/", renderedEvidence: { requested: true, captureState: "available", finalUrl: "https://example.com/", renderedDomHash: "render-hash", snapshot: { h1Count: 1 } }, comparison: { state: "observed", classification: "observed_render_delta" } }],
  changeLog: [{ id: "log_existing", host: "example.com", action: "created" }]
};
const dbBackup = buildDbBackup(backupSourceDb, { generatedAt: "2026-06-18T00:00:00Z" });
check("db backup has stable format", dbBackup.ok && dbBackup.format === "seo_copilot_workbench_backup_v1" && dbBackup.generatedAt === "2026-06-18T00:00:00Z");
check("db backup counts collections", dbBackup.counts.tasks === 2 && dbBackup.counts.sites === 1 && dbBackup.counts.semrushImports === 1);
check("db backup includes GSC readiness collection", dbBackup.counts.gscReadinessSnapshots === 1 && dbBackup.collections.gscReadinessSnapshots[0].boundary.noTrafficFabricated === true);
check("db backup preserves V2 experiment collections", dbBackup.counts.experimentDefinitions === 1 && dbBackup.counts.experimentOutcomeSnapshots === 1);
check("db backup preserves nested JavaScript render evidence", dbBackup.counts.javascriptRenderSnapshots === 1
  && dbBackup.collections.siteAudits[0].pages[0].renderedEvidence.snapshot.h1Count === 1
  && dbBackup.collections.javascriptRenderSnapshots[0].comparison.classification === "observed_render_delta");
check("db backup excludes secret classes", dbBackup.integrity.join(" ").includes("does not intentionally include local API tokens") && dbBackup.integrity.join(" ").includes("External files such as GSC SQLite databases"));
const restoreCurrentDb = {
  sites: [{ id: "site_example", host: "example.com" }],
  tasks: [{ id: "task_existing", host: "example.com", status: "todo", proof: { required: true, status: "missing" } }],
  semrushImports: [],
  changeLog: []
};
const mergePlan = buildDbRestorePlan(restoreCurrentDb, { backup: dbBackup, mode: "merge" });
check("db restore dry-run merge counts duplicates", mergePlan.ok && mergePlan.mode === "dry_run" && mergePlan.restoreMode === "merge" && mergePlan.confirmation === "RESTORE MERGE" && mergePlan.counts.tasks.duplicate === 1 && mergePlan.counts.tasks.willAdd === 1);
check("db restore dry-run says external files untouched", mergePlan.integrity.join(" ").includes("raw CSV files") && mergePlan.integrity.join(" ").includes("OAuth tokens"));
const rejectedRestore = applyDbRestore(restoreCurrentDb, { backup: dbBackup, mode: "merge", confirmPhrase: "WRONG" });
check("db restore rejects wrong phrase", rejectedRestore.ok === false && rejectedRestore.error === "confirmation phrase required");
const mergedRestore = applyDbRestore(restoreCurrentDb, { backup: dbBackup, mode: "merge", confirmPhrase: "RESTORE MERGE" });
check("db restore merge appends non-duplicates only", mergedRestore.ok && mergedRestore.mode === "restored" && mergedRestore.db.tasks.length === 2 && mergedRestore.db.sites.length === 1);
check("db restore merge appends GSC readiness", mergedRestore.db.gscReadinessSnapshots.length === 1 && mergedRestore.db.gscReadinessSnapshots[0].id === "gsc_ready_backup");
check("db restore merge preserves V2 experiment collections", mergedRestore.db.experimentDefinitions.length === 1 && mergedRestore.db.experimentOutcomeSnapshots.length === 1);
check("db restore merge preserves artifacts but reclassifies imported JavaScript claims", mergedRestore.db.siteAudits[0].evidenceOrigin === "imported_unverified"
  && mergedRestore.db.siteAudits[0].pages[0].renderedEvidence.renderedDomHash === "render-hash"
  && mergedRestore.db.siteAudits[0].pages[0].renderTruth.candidatePass === false
  && mergedRestore.db.siteAudits[0].pages[0].renderedEvidence.captureState === "needs_data"
  && mergedRestore.db.javascriptRenderSnapshots[0].evidenceOrigin === "imported_unverified"
  && mergedRestore.db.javascriptRenderSnapshots[0].comparison.state === "needs_data");
check("db restore does not auto-verify tasks", mergedRestore.db.tasks.find((task) => task.id === "task_existing").status === "todo" && mergedRestore.db.tasks.find((task) => task.id === "task_existing").proof.status === "missing");
check("db restore merge appends change log", mergedRestore.db.changeLog.some((event) => event.action === "restore_merge" && event.source === "workbench_backup_restore"));
const replacePlan = buildDbRestorePlan(restoreCurrentDb, { backup: dbBackup, mode: "replace" });
check("db restore replace is destructive and exact phrase", replacePlan.destructive === true && replacePlan.confirmation === "RESTORE REPLACE" && replacePlan.counts.tasks.after === 2);
const replaceWrongPhrase = applyDbRestore(restoreCurrentDb, { backup: dbBackup, mode: "replace", confirmPhrase: "RESTORE MERGE" });
check("db restore replace rejects merge phrase", replaceWrongPhrase.ok === false && replaceWrongPhrase.error === "confirmation phrase required");
const replacedRestore = applyDbRestore(restoreCurrentDb, { backup: dbBackup, mode: "replace", confirmPhrase: "RESTORE REPLACE" });
check("db restore replace writes backup shape plus log", replacedRestore.ok && replacedRestore.db.tasks.length === 2 && replacedRestore.db.sites.length === 1 && replacedRestore.db.changeLog.some((event) => event.action === "restore_replace"));
check("db restore replace keeps GSC readiness", replacedRestore.db.gscReadinessSnapshots.length === 1 && replacedRestore.db.gscReadinessSnapshots[0].id === "gsc_ready_backup");
check("db restore replace keeps artifacts without restoring local-capture trust", replacedRestore.db.javascriptRenderSnapshots.length === 1
  && replacedRestore.db.javascriptRenderSnapshots[0].evidenceOrigin === "imported_unverified"
  && replacedRestore.db.javascriptRenderSnapshots[0].renderedEvidence.captureState === "needs_data"
  && replacedRestore.db.siteAudits[0].pages[0].renderTruth.candidatePass === false);

const semrushImport = normalizeSemrushImport({
  kind: "keyword_magic",
  site: "alphane",
  csv: "Keyword,Volume,KD,Intent,CPC\nai roleplay chat,36520,57,Commercial,1.20\nslow burn ai roleplay,1900,41,Informational,0.88\n"
});
check("semrush import succeeds", semrushImport.ok === true);
check("semrush import stores rows", semrushImport.rowCount === 2 && semrushImport.rows.length === 2);
check("semrush import summarizes volume", semrushImport.summary.totalVolume === 38420);

const badSemrushImport = normalizeSemrushImport({
  kind: "keyword_magic",
  site: "alphane",
  csv: "Volume,KD\n100,20\n"
});
check("bad semrush import returns validation error", badSemrushImport.ok === false && badSemrushImport.errors.some((error) => error.includes("keyword")));

const gapImport = normalizeSemrushImport({
  kind: "keyword_gap",
  site: "alphane",
  host: "alphane.ai",
  csv: "Keyword,Volume,KD,Intent,My Position,My URL,Competitor,Competitor Position,Competitor URL\nslow burn ai roleplay,1900,41,Informational,,,competitor.example,7,https://competitor.example/slow-burn-roleplay\n"
});
const positionImport = normalizeSemrushImport({
  kind: "position_tracking",
  site: "alphane",
  host: "alphane.ai",
  csv: "Keyword,Position,Previous,Difference,URL\nstory driven ai roleplay,,22,,https://alphane.ai/en/story-driven-ai-roleplay\n"
});
const matrixSnapshot = buildKeywordMatrixSnapshot({ site: "alphane", host: "alphane.ai" }, {
  semrushImports: [semrushImport, gapImport, positionImport]
});
check("keyword matrix snapshot builds", matrixSnapshot.rowCount >= 3);
check("keyword matrix creates tasks", matrixSnapshot.taskCount >= 2);
check("keyword matrix creates briefs", matrixSnapshot.briefCount >= 1);
check("keyword matrix defaults missing coverage to page ownership review", matrixSnapshot.allowNewPages === false && matrixSnapshot.summary.actionCounts.page_ownership_review >= 1);
check("keyword matrix never escalates vendor rows above P2", matrixSnapshot.matrix.every((row) => row.priority !== "P0" && row.priority !== "P1") && matrixSnapshot.tasks.filter((task) => task.source === "keyword_matrix").every((task) => task.priority === "P2" && task.automationPermission === "propose"));
check("keyword briefs default FAQ and schema to not applicable or needs review", matrixSnapshot.briefs.every((brief) => brief.faq.length === 0 && brief.schema.length === 0));
check("keyword matrix tasks require proof", matrixSnapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing"));
const structureSnapshot = buildKeywordStructureMapSnapshot({ site: "alphane", host: "alphane.ai" }, {
  semrushImports: [semrushImport, gapImport, positionImport]
});
check("keyword structure snapshot builds", structureSnapshot.keywordCount >= 3 && structureSnapshot.patternCount > 0 && structureSnapshot.clusterCount > 0);
check("keyword structure snapshot finds missing page patterns", structureSnapshot.missingLandingPagePatternCount >= 1 && structureSnapshot.missingLandingPagePatterns.some((row) => row.competitorLandingPages > 0));
check("keyword structure tasks require proof", structureSnapshot.tasks.length >= 1 && structureSnapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing"));
check("keyword structure no fake data integrity", structureSnapshot.integrity.join(" ").includes("does not scrape Google") && structureSnapshot.integrity.join(" ").includes("does not invent volume"));

const job = createJob({ host: "alphane.ai", jobType: "semrush_keyword_magic_import", inputRefs: ["keyword_magic.csv"] });
const succeededJob = finishJob(startJob(job), { snapshotId: "semrush_1", outputRefs: ["semrush:keyword_magic:408"] });
const failedJob = failJob(startJob(createJob({ host: "alphane.ai", jobType: "semrush_keyword_gap_import" })), new Error("Missing required column: Keyword"), { errorCode: "validation_error" });
const jobSummary = summarizeJobs([succeededJob, failedJob]);
const manifest = buildRunManifest(failedJob);
check("job center records succeeded and failed", jobSummary.succeeded === 1 && jobSummary.failed === 1);
check("failed job keeps error for UI", failedJob.status === "failed" && failedJob.errorMessage.includes("Missing required column"));
check("run manifest carries failure", manifest.status === "failed" && manifest.errorCode === "validation_error");

const verification = buildVerificationCenter({
  tasks,
  audits: [],
  siteAudits: [],
  urlInspections: [],
  trafficSnapshots: [],
  semrushImports: [],
  jobs: [succeededJob, failedJob]
}, { host: "example.com" });
check("verification center remains independent of jobs", verification.ok === true && verification.summary.tasks === tasks.length);

const readinessEmpty = buildDataReadinessSnapshot({ trafficSnapshots: [], semrushImports: [], urlInspections: [], serpEvidenceSnapshots: [], aiObservations: [], aiVisibilityIntelligenceSnapshots: [], conversionSnapshots: [], logAnalysisSnapshots: [], pageSpeedSnapshots: [] }, { host: "example.com" });
check("data readiness empty has no fake ready", readinessEmpty.ok && readinessEmpty.summary.ready === 0 && readinessEmpty.items.every((item) => item.status === "needs-data"));
const readinessUnavailableGsc = buildDataReadinessSnapshot({
  trafficSnapshots: [{
    id: "unavailable_example",
    host: "example.com",
    source: "verified_gsc",
    sourceLabel: "No verified GSC source",
    status: "no_verified_gsc_source",
    verified: false,
    rows: [],
    totals: { clicks: 0, impressions: 0, ctr: 0, avgPosition: 0 },
    sourceStatus: { status: "no_verified_gsc_source", rows: 0, dataTier: "" }
  }]
}, { host: "example.com" });
check("data readiness rejects unavailable GSC bridge", readinessUnavailableGsc.items.find((item) => item.key === "gsc").status === "needs-data" && readinessUnavailableGsc.items.find((item) => item.key === "gsc").rowCount === 0);
const readinessManualTraffic = buildDataReadinessSnapshot({
  trafficSnapshots: [normalizeTrafficSnapshot({
    source: "manual",
    sourceLabel: "manual traffic",
    host: "example.com",
    rows: [{ query: "manual keyword", page: "https://example.com/page", clicks: 5, impressions: 50 }]
  })]
}, { host: "example.com" });
check("data readiness rejects non-GSC manual traffic as GSC ready", readinessManualTraffic.items.find((item) => item.key === "gsc").status === "needs-data");
const readinessPromptOnlyAi = buildDataReadinessSnapshot({
  aiObservations: [{ id: "ai_prompt_only", host: "example.com", prompt: "best ai roleplay" }],
  aiVisibilityIntelligenceSnapshots: [{ id: "ai_derived_only", host: "example.com", rowCount: 999, createdAt: "2026-07-30T10:00:00Z" }]
}, { host: "example.com" });
const promptOnlyAiItem = readinessPromptOnlyAi.items.find((item) => item.key === "ai-visibility");
check("AI readiness rejects prompt-only observation and derived snapshot", promptOnlyAiItem.status === "needs-data" && promptOnlyAiItem.completeObservationCount === 0 && promptOnlyAiItem.needsDataObservationCount === 1 && promptOnlyAiItem.derivedSnapshotCount === 1 && promptOnlyAiItem.count === 0 && promptOnlyAiItem.rowCount === 0 && promptOnlyAiItem.latestId === "");
check("AI readiness explains excluded evidence for screen readers", promptOnlyAiItem.proof.includes("needs_data observation=1") && promptOnlyAiItem.proof.includes("派生 intelligence snapshot=1") && promptOnlyAiItem.proof.includes("prompt-only"));
const readinessAdversarialAi = buildDataReadinessSnapshot({
  aiObservations: [
    { ...completeAiObservation, id: "ai_complete", host: "example.com" },
    { ...completeAiObservation, id: "ai_metadata_false", host: "example.com", metadataComplete: false },
    { ...completeAiObservation, id: "ai_status_needs_data", host: "example.com", observationStatus: "needs_data" },
    { ...completeAiObservation, id: "ai_evidence_needs_data", host: "example.com", evidenceStatus: "needs_data" },
    { ...completeAiObservation, id: "ai_string_false", host: "example.com", mentionedBrand: "false" }
  ],
  aiVisibilityIntelligenceSnapshots: [{ id: "ai_derived_with_rows", host: "example.com", rowCount: 500 }]
}, { host: "example.com" });
const adversarialAiItem = readinessAdversarialAi.items.find((item) => item.key === "ai-visibility");
check("AI readiness requires every evidence-contract field and boolean mention", adversarialAiItem.status === "ready" && adversarialAiItem.completeObservationCount === 1 && adversarialAiItem.needsDataObservationCount === 4 && adversarialAiItem.totalObservationCount === 5 && adversarialAiItem.derivedSnapshotCount === 1 && adversarialAiItem.rowCount === 1);
check("AI readiness proof counts complete and incomplete observations separately", adversarialAiItem.proof.includes("1 complete observations") && adversarialAiItem.proof.includes("4 needs-data observations") && adversarialAiItem.proof.includes("1 derived intelligence snapshots are excluded"));
const readinessSemrushImport = normalizeSemrushImport({
  kind: "keyword_magic",
  site: "example.com",
  host: "example.com",
  csv: "Keyword,Volume,KD,Intent\nseo dashboard,100,22,Commercial\n"
});
const readinessDb = {
  trafficSnapshots: [snapshot],
  semrushImports: [readinessSemrushImport],
  urlInspections: [{ id: "url_inspection_1", host: "example.com", rowCount: 3, createdAt: "2026-06-18T00:00:00Z" }],
  serpEvidenceSnapshots: [{ id: "serp_1", host: "example.com", rowCount: 2, createdAt: "2026-06-18T00:00:00Z" }],
  aiObservations: [{ id: "ai_1", host: "example.com", prompt: "best ai roleplay", platform: "chatgpt", model: "gpt-5", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-06-18T00:00:00Z", sampleId: "readiness-ai-1", answerText: "Competitor only", answerComplete: true, mentionedBrand: false, metadataComplete: true, observationStatus: "complete", evidenceStatus: "available" }],
  aiVisibilityIntelligenceSnapshots: [],
  conversionSnapshots: [{ id: "conversion_1", host: "example.com", rowCount: 4, createdAt: "2026-06-18T00:00:00Z" }],
  logAnalysisSnapshots: [{ id: "log_1", host: "example.com", rowCount: 5, createdAt: "2026-06-18T00:00:00Z" }],
  pageSpeedSnapshots: [{ id: "psi_1", host: "example.com", rowCount: 6, createdAt: "2026-06-18T00:00:00Z" }]
};
const readiness = buildDataReadinessSnapshot(readinessDb, { host: "example.com" });
check("data readiness uses db records", readiness.summary.ready === 8 && readiness.items.find((item) => item.key === "semrush").rowCount === readinessSemrushImport.rowCount);
check("AI readiness requires complete direct observation rather than prompt-only row", readiness.items.find((item) => item.key === "ai-visibility").status === "ready" && readiness.items.find((item) => item.key === "ai-visibility").completeObservationCount === 1);
check("data readiness keeps integrity boundary", readiness.integrity.join(" ").includes("does not import data") && readiness.integrity.join(" ").includes("fabricate clicks"));
const readinessWithDiagnosticOnly = buildDataReadinessSnapshot({
  gscReadinessSnapshots: [{ ...safeGscReadiness, id: "diagnostic_only", host: "example.com" }],
  trafficSnapshots: []
}, { host: "example.com" });
check("data readiness does not treat GSC readiness diagnostic as GSC data", readinessWithDiagnosticOnly.items.find((item) => item.key === "gsc").status === "needs-data" && readinessWithDiagnosticOnly.items.find((item) => item.key === "gsc").rowCount === 0);
const dataReadinessSetupEmpty = buildDataReadinessSetupTasks({ trafficSnapshots: [], semrushImports: [], urlInspections: [], serpEvidenceSnapshots: [], aiObservations: [], aiVisibilityIntelligenceSnapshots: [], conversionSnapshots: [], logAnalysisSnapshots: [], pageSpeedSnapshots: [] }, { host: "example.com", url: "https://example.com/page" });
check("data readiness setup tasks build from missing sources", dataReadinessSetupEmpty.ok && dataReadinessSetupEmpty.taskCount === 8 && dataReadinessSetupEmpty.tasks.some((task) => task.title.includes("GSC Search Analytics")) && dataReadinessSetupEmpty.tasks.some((task) => task.title.includes("Semrush/Ahrefs")));
check("data readiness setup tasks require proof", dataReadinessSetupEmpty.tasks.every((task) => task.source === "data_readiness_setup" && task.category === "data_pipeline" && task.proof.required === true && task.proof.status === "missing"));
check("data readiness setup tasks do not claim outcomes", dataReadinessSetupEmpty.integrity.join(" ").includes("not SEO outcome proof") && dataReadinessSetupEmpty.integrity.join(" ").includes("does not fabricate clicks"));
const dataReadinessSetupPartial = buildDataReadinessSetupTasks(readinessDb, { host: "example.com", url: "https://example.com/page" });
check("data readiness setup tasks skip ready sources", dataReadinessSetupPartial.taskCount === 0 && dataReadinessSetupPartial.tasks.length === 0);
const dataReadinessProofDb = {
  tasks: [
    ...buildDataReadinessSetupTasks({ trafficSnapshots: [], semrushImports: [], urlInspections: [], serpEvidenceSnapshots: [], aiObservations: [], aiVisibilityIntelligenceSnapshots: [], conversionSnapshots: [], logAnalysisSnapshots: [], pageSpeedSnapshots: [] }, { host: "proof.example", url: "https://proof.example/page" }).tasks
  ],
  trafficSnapshots: [],
  semrushImports: [normalizeSemrushImport({
    kind: "keyword_magic",
    site: "proof.example",
    host: "proof.example",
    csv: "Keyword,Volume,KD,Intent\nseo proof,100,22,Commercial\n"
  })],
  urlInspections: [],
  serpEvidenceSnapshots: [],
  aiObservations: [],
  aiVisibilityIntelligenceSnapshots: [],
  conversionSnapshots: [],
  logAnalysisSnapshots: [],
  pageSpeedSnapshots: [],
  gscReadinessSnapshots: [{ ...safeGscReadiness, id: "proof_diagnostic_only", host: "proof.example" }],
  changeLog: []
};
const dataReadinessProofAttach = attachDataReadinessProofToTasks(dataReadinessProofDb, { host: "proof.example", now: "2026-06-17T10:03:00.000Z" });
const proofedDataTask = dataReadinessProofDb.tasks.find((task) => task.impact && task.impact.dataPipeline === "semrush");
const unproofedGscTask = dataReadinessProofDb.tasks.find((task) => task.impact && task.impact.dataPipeline === "gsc");
check("data readiness proof attaches to ready imported source", dataReadinessProofAttach.updated === 1 && proofedDataTask.proof.status === "provided" && proofedDataTask.proof.note.includes("pipeline=semrush") && proofedDataTask.proof.note.includes("local Workbench DB"));
check("data readiness proof does not auto verify task", proofedDataTask.status === "todo" && dataReadinessProofAttach.integrity.join(" ").includes("does not mark tasks verified automatically"));
check("data readiness proof rejects diagnostic-only GSC", unproofedGscTask.proof.status === "missing" && dataReadinessProofAttach.readyKeys.includes("semrush") && !dataReadinessProofAttach.readyKeys.includes("gsc"));
check("data readiness proof records input-only boundary", dataReadinessProofDb.changeLog.some((event) => event.entityType === "data_readiness_tasks" && event.action === "proof_attached" && event.evidence.noAutoVerified === true && event.evidence.noSeoOutcomeProof === true && event.evidence.inputProofOnly === true));
check("data readiness proof stays secret-safe", !JSON.stringify(dataReadinessProofDb.tasks).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(dataReadinessProofAttach).includes("should-redact"));
const aiReadinessProofDb = {
  tasks: buildDataReadinessSetupTasks({}, { host: "ai-proof.example", url: "https://ai-proof.example/page" }).tasks
    .filter((task) => task.impact && task.impact.dataPipeline === "ai-visibility"),
  aiObservations: [{ id: "ai_proof_prompt_only", host: "ai-proof.example", prompt: "best tools" }],
  aiVisibilityIntelligenceSnapshots: [{ id: "ai_proof_derived", host: "ai-proof.example", rowCount: 250 }],
  changeLog: []
};
const incompleteAiProofAttach = attachDataReadinessProofToTasks(aiReadinessProofDb, { host: "ai-proof.example", now: "2026-07-30T10:00:00.000Z" });
check("AI readiness proof rejects prompt-only and derived-only data", incompleteAiProofAttach.updated === 0 && incompleteAiProofAttach.readyKeys.includes("ai-visibility") === false && aiReadinessProofDb.tasks[0].proof.status === "missing");
aiReadinessProofDb.aiObservations.push({ ...completeAiObservation, id: "ai_proof_complete", host: "ai-proof.example", sampleId: "ai-proof-complete-1" });
const completeAiProofAttach = attachDataReadinessProofToTasks(aiReadinessProofDb, { host: "ai-proof.example", now: "2026-07-30T10:01:00.000Z" });
const attachedAiProof = aiReadinessProofDb.tasks[0].proof;
check("AI readiness proof accepts one complete direct observation", completeAiProofAttach.updated === 1 && completeAiProofAttach.readyKeys.includes("ai-visibility") && attachedAiProof.status === "provided");
check("AI readiness proof states complete needs-data and excluded derived counts", attachedAiProof.note.includes("completeObservations=1") && attachedAiProof.note.includes("needsDataObservations=1") && attachedAiProof.note.includes("derivedSnapshotsExcluded=1") && attachedAiProof.note.includes("does not prove broad AI visibility"));
const attachedAiEvidence = aiReadinessProofDb.tasks[0].evidence.find((entry) => entry.title === "Data readiness proof");
const attachedAiEvidenceValue = attachedAiEvidence ? JSON.parse(attachedAiEvidence.value) : {};
check("AI readiness task evidence preserves observation completeness counts", attachedAiEvidenceValue.completeObservationCount === 1 && attachedAiEvidenceValue.needsDataObservationCount === 1 && attachedAiEvidenceValue.totalObservationCount === 2 && attachedAiEvidenceValue.derivedSnapshotCount === 1);
const prdCoverageSetupTasks = buildPrdCoverageSetupTasks({ verifierRuns: [] }, { host: "example.com", url: "https://example.com/page" });
check("PRD coverage setup tasks build from action items", prdCoverageSetupTasks.ok && prdCoverageSetupTasks.taskCount > 10 && prdCoverageSetupTasks.tasks.some((task) => task.source === "prd_coverage_setup" && task.title.includes("运行 verifier")));
check("PRD coverage setup tasks require proof", prdCoverageSetupTasks.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("PRD coverage setup tasks include external boundaries without overclaim", prdCoverageSetupTasks.tasks.some((task) => task.category === "external_dependency") && prdCoverageSetupTasks.integrity.join(" ").includes("not SEO outcome proof") && prdCoverageSetupTasks.integrity.join(" ").includes("External limits"));

const proofNow = new Date().toISOString();
const prdProofDb = {
  tasks: [
    {
      id: "task_prd_static",
      host: "example.com",
      source: "prd_coverage_setup",
      category: "verification",
      status: "todo",
      title: "运行 verifier 验证：verify-static.mjs",
      why: "PRD capability has verifier files but no latest local run proof.",
      how: "Run verify-static.mjs in Verifier Run Center.",
      impact: { prdCapability: "Static coverage" },
      proof: { required: true, status: "missing" },
      evidence: []
    },
    {
      id: "task_prd_external",
      host: "example.com",
      source: "prd_coverage_setup",
      category: "external_dependency",
      status: "todo",
      title: "外部依赖确认：Google Request Indexing",
      why: "Google does not expose a general Request Indexing API.",
      how: "Record the platform boundary.",
      impact: { prdCapability: "Indexing boundary" },
      proof: { required: true, status: "missing" },
      evidence: []
    }
  ],
  verifierRuns: [
    {
      id: "verifier_run_attach",
      suite: "quick",
      startedAt: proofNow,
      finishedAt: proofNow,
      ok: true,
      passed: 1,
      failed: 0,
      results: [normalizeExecutedVerifierResult({ file: "verify-static.mjs", ok: true, exitCode: 0, passedAssertions: 300, failedAssertions: 0, totalAssertions: 300 }, "verify-static.mjs", {
        fingerprint: currentVerifierFingerprint("verify-static.mjs")
      })]
    }
  ],
  changeLog: []
};
const prdProofAttach = attachPrdVerifierProofToTasks(prdProofDb, { host: "example.com", now: proofNow });
const proofedPrdTask = prdProofDb.tasks.find((task) => task.id === "task_prd_static");
const externalPrdTask = prdProofDb.tasks.find((task) => task.id === "task_prd_external");
check("PRD verifier proof attaches to matching task", prdProofAttach.updated === 1 && proofedPrdTask.proof.status === "provided" && proofedPrdTask.proof.note.includes("runs=verifier_run_attach") && proofedPrdTask.proof.note.includes("verify-static.mjs"));
check("PRD verifier proof does not auto verify task", proofedPrdTask.status === "todo" && prdProofAttach.integrity.join(" ").includes("does not mark tasks verified automatically"));
check("PRD verifier proof skips external dependency", externalPrdTask.proof.status === "missing" && prdProofAttach.skipped === 1 && prdProofAttach.integrity.join(" ").includes("External dependency tasks are skipped"));
check("PRD verifier proof records change log boundary", prdProofDb.changeLog.some((event) => event.entityType === "prd_coverage_tasks" && event.action === "proof_attached" && event.evidence.noAutoVerified === true && event.evidence.noSeoOutcomeProof === true));
const persistedPrdAttach = persistPrdVerifierProofAttachSummary(prdProofDb, prdProofAttach);
check("PRD verifier proof attach summary persists to verifier run", persistedPrdAttach && prdProofDb.verifierRuns[0].proofAttach.updated === 1 && prdProofDb.verifierRuns[0].proofAttach.integrity.join(" ").includes("does not mark tasks verified automatically"));
check("PRD verifier proof attach persisted summary stays safe", !JSON.stringify(prdProofDb.verifierRuns[0].proofAttach).includes("BEGIN " + "PRIVATE KEY") && prdProofDb.verifierRuns[0].proofAttach.run.id === "verifier_run_attach");
const failedProofDb = {
  tasks: [{ ...prdProofDb.tasks.find((task) => task.id === "task_prd_static"), id: "task_failed_prd", proof: { required: true, status: "missing" } }],
  verifierRuns: [{
    id: "verifier_run_failed_attach",
    suite: "evidence",
    finishedAt: proofNow,
    results: [{ file: "verify-static.mjs", ok: false, exitCode: 1, passedAssertions: 1, failedAssertions: 1, totalAssertions: 2, resultStatus: "failed" }]
  }],
  changeLog: []
};
const failedProofAttach = attachPrdVerifierProofToTasks(failedProofDb, { host: "example.com", now: proofNow });
check("failed verifier cannot attach provided proof", failedProofAttach.updated === 0 && failedProofAttach.unusable === 1 && failedProofDb.tasks[0].proof.status === "missing");
let failedProofCannotVerify = false;
try {
  updateTaskRecord(failedProofDb.tasks[0], { status: "verified", proofNote: "run verifier_run_failed_attach" });
} catch (error) {
  failedProofCannotVerify = /current hash-bound PASS verifier proof/.test(error.message || String(error));
}
check("failed verifier cannot verify PRD task", failedProofCannotVerify);
const prdExternalAttach = attachPrdExternalBoundaryProofToTasks(prdProofDb, { host: "example.com", now: "2026-06-17T10:04:00.000Z" });
const proofedExternalPrdTask = prdProofDb.tasks.find((task) => task.id === "task_prd_external");
check("PRD external boundary proof attaches to external dependency", prdExternalAttach.updated === 1 && proofedExternalPrdTask.proof.status === "provided" && proofedExternalPrdTask.proof.note.includes("External boundary proof attached") && proofedExternalPrdTask.proof.note.includes("does not prove the dependency is solved"));
check("PRD external boundary proof does not auto verify", proofedExternalPrdTask.status === "todo" && prdExternalAttach.integrity.join(" ").includes("does not solve the dependency") && prdExternalAttach.integrity.join(" ").includes("mark tasks verified automatically"));
check("PRD external boundary proof records change log boundary", prdProofDb.changeLog.some((event) => event.entityType === "prd_external_boundary_tasks" && event.action === "proof_attached" && event.evidence.boundaryOnly === true && event.evidence.noSeoOutcomeProof === true));
check("PRD external boundary proof stays secret-safe", !JSON.stringify(prdExternalAttach).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(proofedExternalPrdTask.proof).includes("access_token"));

const mirrorDb = {
  audits: [{ id: "audit_1", host: "example.com", checkedAt: "2026-06-18T00:00:00Z" }],
  gscReadinessSnapshots: [{ ...safeGscReadiness, id: "gsc_readiness_mirror", host: "example.com" }],
  tasks,
  externalIssueRuns: [{ id: "external_issue_dry_run_1", host: "example.com", provider: "github", mode: "dry_run", taskCount: tasks.length }],
  semrushImports: [semrushImport, gapImport],
  keywordMatrices: [matrixSnapshot],
  contentBriefs: matrixSnapshot.briefs,
  jobs: [succeededJob, failedJob],
  experimentDefinitions: [{ id: "experiment_mirror", host: "example.com" }],
  experimentOutcomeSnapshots: [{ id: "experiment_outcome_mirror", host: "example.com", experimentId: "experiment_mirror" }]
};
const mirrorPayload = buildSqliteMirrorPayload(mirrorDb);
check("sqlite mirror payload counts tasks", mirrorPayload.counts.tasks === tasks.length);
check("sqlite mirror payload counts keyword rows", mirrorPayload.counts.keywordRows === matrixSnapshot.matrix.length);
check("sqlite mirror payload includes GSC readiness records", mirrorPayload.records.some((row) => row.collection === "gscReadinessSnapshots" && row.id === "gsc_readiness_mirror"));
check("sqlite mirror payload includes V2 experiment records", mirrorPayload.records.some((row) => row.collection === "experimentDefinitions" && row.id === "experiment_mirror") && mirrorPayload.records.some((row) => row.collection === "experimentOutcomeSnapshots" && row.id === "experiment_outcome_mirror"));
const v2MirrorPayload = buildSqliteMirrorPayload({ workflowTreeV2Snapshots: [{ id: "tree_v2_mirror", host: "example.com" }], ruleEvaluationSnapshots: [{ id: "rules_v2_mirror", host: "example.com" }], changeProposals: [{ id: "proposal_v2_mirror", host: "example.com" }], uxGuardRuns: [{ id: "guard_v2_mirror", host: "example.com" }] });
check("sqlite mirror payload preserves V2 governance collections", ["workflowTreeV2Snapshots", "ruleEvaluationSnapshots", "changeProposals", "uxGuardRuns"].every((collection) => v2MirrorPayload.records.some((row) => row.collection === collection)));
const collectedSurfaces = collectedSeoSurfacesForDb({ siteAudits: [{ host: "example.com", pages: [{ url: "https://example.com/" }] }], sitemapDiagnostics: [{ host: "example.com" }], trafficSnapshots: [gscImportedSnapshot({ host: "example.com", rows: [{ query: "example query", page: "https://example.com/", clicks: 0, impressions: 10 }] })] }, { host: "example.com" });
check("data capabilities derive collected surfaces from host-scoped DB evidence", ["http", "robots", "canonical", "sitemap", "gsc_search_analytics"].every((surface) => collectedSurfaces.includes(surface)) && !collectedSurfaces.includes("url_inspection"));
const sqliteFixtureDir = makeVerifierTempDirectory("seo-workbench-sqlite-");
const mirrorPath = join(sqliteFixtureDir, "mirror.sqlite");
const mirror = buildSqliteMirror(mirrorDb, { path: mirrorPath });
const tableJson = execFileSync("python3", ["-c", "import json, sqlite3, sys\nconn=sqlite3.connect(sys.argv[1])\ncur=conn.cursor()\nresult={name: cur.execute(f'select count(*) from {name}').fetchone()[0] for name in ['records','tasks','keyword_matrix_rows','semrush_imports']}\nresult['gsc_readiness_records']=cur.execute(\"select count(*) from records where collection='gscReadinessSnapshots'\").fetchone()[0]\nconn.close()\nprint(json.dumps(result))", mirrorPath], { encoding: "utf8", timeout: 15_000 });
const tableCounts = JSON.parse(tableJson);
check("sqlite mirror file generated", mirror.ok && mirror.path === mirrorPath);
check("sqlite mirror has task rows", tableCounts.tasks === tasks.length);
check("sqlite mirror has keyword rows", tableCounts.keyword_matrix_rows === matrixSnapshot.matrix.length);
check("sqlite mirror has import rows", tableCounts.semrush_imports === 2);
check("sqlite mirror has GSC readiness records", tableCounts.gsc_readiness_records === 1);
try {
  unlinkSync(mirrorPath);
} catch (_error) {}

const statePath = join(sqliteFixtureDir, "state.sqlite");
writeSqliteStateDb(mirrorDb, statePath);
const stateReadBack = readSqliteStateDb(statePath);
const stateMetaJson = execFileSync("python3", ["-c", "import json, sqlite3, sys\nconn=sqlite3.connect(sys.argv[1])\ncur=conn.cursor()\nresult={row[0]: row[1] for row in cur.execute('select key,value from state_meta').fetchall()}\npayload=cur.execute('select payload_json from workbench_state where id=1').fetchone()[0]\nconn.close()\nprint(json.dumps({'meta': result, 'payloadLength': len(payload)}))", statePath], { encoding: "utf8", timeout: 15_000 });
const stateMeta = JSON.parse(stateMetaJson);
check("sqlite state db reads tasks", stateReadBack.tasks.length === tasks.length);
check("sqlite state db reads imports", stateReadBack.semrushImports.length === mirrorDb.semrushImports.length);
check("sqlite state db reads GSC readiness", stateReadBack.gscReadinessSnapshots.length === 1 && stateReadBack.gscReadinessSnapshots[0].id === "gsc_readiness_mirror");
check("sqlite state db preserves V2 experiment collections", stateReadBack.experimentDefinitions.length === 1 && stateReadBack.experimentOutcomeSnapshots.length === 1);
check("sqlite state db keeps format meta", stateMeta.meta.format === "seo_copilot_sqlite_state_v1" && stateMeta.payloadLength > 100);
try {
  unlinkSync(statePath);
} catch (_error) {}

check("workbench logic verifier removes its temporary directories", cleanupVerifierTempDirectories());

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { currentVerifierFingerprint, normalizeExecutedVerifierResult } from "./verifier-integrity.mjs";
import { hashRenderSnapshot } from "./render-truth.mjs";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const verifierTempDir = mkdtempSync(join(tmpdir(), "seo-workbench-api-"));
const dbPath = join(verifierTempDir, "verify-page-audits.json");
const gscSourcesPath = join(verifierTempDir, "verify-gsc-sources.json");
const gscServiceAccountConfigPath = join(verifierTempDir, "verify-gsc-service-account-config.json");
const gscServiceAccountKeyPath = join(verifierTempDir, "verify-gsc-service-account-key.json");
const gscOAuthStatePath = join(verifierTempDir, "verify-gsc-oauth-state.json");
const issueConfigPath = join(verifierTempDir, "verify-external-issue-config.json");
const secretVaultPath = join(verifierTempDir, "verify-secret-vault.json");
process.once("exit", () => {
  try { rmSync(verifierTempDir, { recursive: true, force: true }); } catch (_error) {}
});
writeFileSync(gscServiceAccountKeyPath, JSON.stringify({
  type: "service_account",
  project_id: "verify-workbench-project",
  ["private_" + "key_id"]: "should-redact",
  ["private_" + "key"]: [
    "-----BEGIN " + "PRIVATE KEY-----",
    "MIIBVwIBADANBgkqhkiG9w0BAQEFAASCAT8wggE7AgEAAkEAverify",
    "-----END " + "PRIVATE KEY-----"
  ].join("\\n"),
  client_email: "gsc-verify@verify-workbench-project.iam.gserviceaccount.com",
  token_uri: "https://oauth2.googleapis.com/token"
}));

const port = await reservePort();
const token = `verify-token-${randomUUID()}`;
const instanceNonce = randomUUID();
const providerEnvNamePattern = /(?:^|_)(?:GOOGLE|GSC|OAUTH|GITHUB|GH|ATLASSIAN|JIRA|LINEAR)(?:_|$)/i;
const credentialEnvKeys = Object.keys(process.env).filter((key) =>
  providerEnvNamePattern.test(key)
  || key === "SEO_COPILOT_SECRET_KEY"
  || key === "SEO_COPILOT_SECRET_VAULT"
);
const childEnv = { ...process.env };
for (const key of credentialEnvKeys) delete childEnv[key];
const safeProviderFixtureEnv = {
  SEO_COPILOT_GOOGLE_CLIENT_ID: "verify-offline-client-id",
  SEO_COPILOT_GOOGLE_CLIENT_SECRET: "verify-offline-client-secret",
  SEO_COPILOT_GSC_SOURCES: gscSourcesPath,
  SEO_COPILOT_GSC_SERVICE_ACCOUNT_CONFIG: gscServiceAccountConfigPath,
  SEO_COPILOT_GSC_OAUTH_STATE: gscOAuthStatePath,
  SEO_COPILOT_SECRET_KEY: "verify-offline-secret-key-32-bytes-minimum",
  SEO_COPILOT_SECRET_VAULT: secretVaultPath
};
Object.assign(childEnv, safeProviderFixtureEnv, {
  SEO_COPILOT_DISABLE_EXTERNAL_NETWORK: "1",
  SEO_COPILOT_PORT: String(port),
  SEO_COPILOT_DB: dbPath,
  SEO_COPILOT_ISSUE_CONFIG: issueConfigPath,
  SEO_COPILOT_TOKEN: token,
  SEO_COPILOT_INSTANCE_NONCE: instanceNonce
});
delete childEnv.NODE_OPTIONS;
delete childEnv.NODE_PATH;
const childFetchGuard = [
  "const nativeFetch = globalThis.fetch;",
  "globalThis.fetch = function verifierLoopbackOnlyFetch(input, options) {",
  "  const url = new URL(input instanceof Request ? input.url : String(input));",
  "  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {",
  "    throw new Error(`verify-workbench child blocks non-loopback fetch: ${url.origin}`);",
  "  }",
  "  return nativeFetch(input, options);",
  "};"
].join("\n");
const child = spawn(process.execPath, [
  "--import",
  `data:text/javascript,${encodeURIComponent(childFetchGuard)}`,
  resolve(root, "workbench-api.mjs")
], {
  env: childEnv,
  stdio: ["ignore", "pipe", "pipe"]
});
let childSpawnError = null;
child.on("error", (error) => { childSpawnError = error; });
let childOutput = "";
child.stdout.on("data", (chunk) => { childOutput += chunk.toString(); });
child.stderr.on("data", (chunk) => { childOutput += chunk.toString(); });

const nativeFetch = globalThis.fetch;
let verifierExternalFetchAttempts = 0;
globalThis.fetch = function loopbackOnlyFetch(input, options) {
  const parsed = new URL(input instanceof Request ? input.url : String(input));
  if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
    verifierExternalFetchAttempts += 1;
    throw new Error(`verify-workbench blocks non-loopback fetch: ${parsed.origin}`);
  }
  return nativeFetch(input, options);
};

function wait(ms) {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms));
}

async function fetchRetry(url, options) {
  let lastError;
  for (let i = 0; i < 20; i += 1) {
    try {
      if (childSpawnError) throw childSpawnError;
      if (child.exitCode != null || child.signalCode != null) throw new Error(`Workbench exited before responding (exit=${child.exitCode}, signal=${child.signalCode}).`);
      return await fetch(url, { ...options, signal: options?.signal || AbortSignal.timeout(2_000) });
    } catch (error) {
      lastError = error;
      await wait(100);
    }
  }
  throw lastError;
}

async function reservePort() {
  const { createServer } = await import("node:net");
  const probe = createServer();
  await new Promise((resolveListen, rejectListen) => {
    probe.once("error", rejectListen);
    probe.listen(0, "127.0.0.1", resolveListen);
  });
  const selected = probe.address().port;
  await new Promise((resolveClose) => probe.close(resolveClose));
  return selected;
}

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

try {
  check("verifier disables external network", childEnv.SEO_COPILOT_DISABLE_EXTERNAL_NETWORK === "1");
  check("verifier strips inherited provider credentials", credentialEnvKeys.every((key) =>
    key in safeProviderFixtureEnv
      ? childEnv[key] === safeProviderFixtureEnv[key]
      : !(key in childEnv)
  ));
  check("verifier exposes only safe provider fixture env", Object.keys(childEnv)
    .filter((key) => providerEnvNamePattern.test(key))
    .every((key) => key in safeProviderFixtureEnv && childEnv[key] === safeProviderFixtureEnv[key]));
  check("verifier isolates OAuth and secret-vault files", childEnv.SEO_COPILOT_GSC_OAUTH_STATE === gscOAuthStatePath && childEnv.SEO_COPILOT_SECRET_VAULT === secretVaultPath);
  check("verifier strips inherited Node preload hooks", !("NODE_OPTIONS" in childEnv) && !("NODE_PATH" in childEnv));
  const unauthorized = await fetchRetry(`http://127.0.0.1:${port}/api/health`);
  check("health requires token", unauthorized.status === 401);

  const headers = { "x-seo-copilot-token": token };
  const jsonHeaders = { ...headers, "content-type": "application/json" };

  const health = await fetchRetry(`http://127.0.0.1:${port}/api/health`, { headers });
  check("health 200", health.status === 200);
  const healthJson = await health.json();
  check("health proves this verifier owns the Workbench", healthJson.instanceNonce === instanceNonce && healthJson.processId === child.pid);
  const capabilities = await fetch(`http://127.0.0.1:${port}/api/capabilities`, { headers });
  const capabilitiesJson = await capabilities.json();
  check("capabilities include page audits", capabilitiesJson.endpoints.includes("/api/page-audits"));
  check("capabilities include pairing", capabilitiesJson.endpoints.includes("/api/pair"));
  check("capabilities include page capture", capabilitiesJson.endpoints.includes("/api/pages/capture"));
  check("capabilities include page snapshots", capabilitiesJson.endpoints.includes("/api/snapshots/page"));
  check("capabilities include screenshots", capabilitiesJson.endpoints.includes("/api/page-audits/:id/screenshot"));
  check("capabilities include traffic", capabilitiesJson.endpoints.includes("/api/traffic"));
  check("capabilities include traffic estimates", capabilitiesJson.endpoints.includes("/api/traffic-estimates"));
  check("capabilities include data sources", capabilitiesJson.endpoints.includes("/api/data-sources"));
  check("capabilities include GSC source save", capabilitiesJson.endpoints.includes("/api/gsc/source"));
  check("capabilities include GSC live proof run", capabilitiesJson.endpoints.includes("/api/gsc/service-account/live-proof-run"));
  check("capabilities include external issue public config save", capabilitiesJson.endpoints.includes("/api/external-issues/config/public"));
  check("capabilities include site audits", capabilitiesJson.endpoints.includes("/api/site-audits"));
  check("capabilities include site crawl", capabilitiesJson.endpoints.includes("/api/site-crawl"));
  check("capabilities include workbench report", capabilitiesJson.endpoints.includes("/api/reports/workbench"));
  check("capabilities include task report", capabilitiesJson.endpoints.includes("/api/reports/tasks"));
  check("capabilities include page tasks", capabilitiesJson.endpoints.includes("/api/tasks/create-from-page"));
  check("capabilities include GSC readiness setup tasks", capabilitiesJson.endpoints.includes("/api/tasks/create-from-gsc-readiness"));
  check("capabilities include data readiness setup tasks", capabilitiesJson.endpoints.includes("/api/tasks/create-from-data-readiness"));
  check("capabilities include data readiness proof attach", capabilitiesJson.endpoints.includes("/api/tasks/attach-data-readiness-proof"));
  check("capabilities disclose DB-bound data capability endpoint", capabilitiesJson.endpoints.includes("/api/seo-data-capabilities/build"));
  check("capabilities disclose V2 workflow endpoint", capabilitiesJson.endpoints.includes("/api/seo-workflow-tree/v2/build"));
  check("capabilities include PRD coverage setup tasks", capabilitiesJson.endpoints.includes("/api/tasks/create-from-prd-coverage"));
  check("capabilities include PRD external boundary proof attach", capabilitiesJson.endpoints.includes("/api/tasks/attach-prd-external-boundary-proof"));
  check("capabilities include semrush import", capabilitiesJson.endpoints.includes("/api/semrush/import"));
  check("capabilities include keyword matrix", capabilitiesJson.endpoints.includes("/api/keyword-matrix/build"));
  check("capabilities include url inventory", capabilitiesJson.endpoints.includes("/api/url-inventory/build") && capabilitiesJson.endpoints.includes("/api/url-inventory/latest"));
  check("capabilities include sitemap diagnostics", capabilitiesJson.endpoints.includes("/api/sitemap-diagnostics/build") && capabilitiesJson.endpoints.includes("/api/sitemap-diagnostics/latest"));
  check("capabilities include position tracking", capabilitiesJson.endpoints.includes("/api/position-tracking") && capabilitiesJson.endpoints.includes("/api/position-tracking/build"));
  check("capabilities include on page ideas", capabilitiesJson.endpoints.includes("/api/on-page-ideas") && capabilitiesJson.endpoints.includes("/api/on-page-ideas/build"));
  check("capabilities include business impact", capabilitiesJson.endpoints.includes("/api/business-impact") && capabilitiesJson.endpoints.includes("/api/business-impact/build"));
  check("capabilities include outcome validation", capabilitiesJson.endpoints.includes("/api/outcome-validation") && capabilitiesJson.endpoints.includes("/api/outcome-validation/build") && capabilitiesJson.endpoints.includes("/api/outcome-validation/v2") && capabilitiesJson.endpoints.includes("/api/outcome-validation/v2/build"));
  check("capabilities include impact effort", capabilitiesJson.endpoints.includes("/api/impact-effort") && capabilitiesJson.endpoints.includes("/api/impact-effort/build"));
  check("capabilities include entity brand", capabilitiesJson.endpoints.includes("/api/entity-brand") && capabilitiesJson.endpoints.includes("/api/entity-brand/build"));
  check("capabilities include framework patch handoff", capabilitiesJson.endpoints.includes("/api/framework-patch-plan/handoff"));

  const payload = {
    evidenceId: "verify_ev_1",
    checkedAt: new Date().toISOString(),
    url: "https://example.com/test",
    origin: "https://example.com",
    score: 45,
    summary: { title: "verify" },
    impact: { p0: 1 },
    fixes: [{ priority: "P0", title: "fix" }],
    evidence: [{ title: "URL", value: "https://example.com/test", source: "verify" }],
    checklist: [{ item: "verify", ok: true }],
    raw: {
      title: "Verify",
      headings: [{ tag: "H1", text: "Verify" }],
      hreflang: { total: 1 },
      social: { ogTitle: "Verify" },
      performance: { lcp: 1200 },
      path: "/test",
      googlebot: "index, follow",
      viewport: "width=device-width"
    }
  };
  const post = await fetch(`http://127.0.0.1:${port}/api/page-audits`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(payload)
  });
  const postJson = await post.json();
  check("post audit 201", post.status === 201 && postJson.ok);

  const pairPost = await fetch(`http://127.0.0.1:${port}/api/pair`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ client: "verify-workbench" })
  });
  const pairJson = await pairPost.json();
  check("post pair 200", pairPost.status === 200 && pairJson.paired === true && pairJson.boundary.noTokenReturned === true);
  check("pair does not return token value", !JSON.stringify(pairJson).includes(token));

  const capturePayload = {
    ...payload,
    evidenceId: "verify_ev_capture",
    url: "https://example.com/capture",
    raw: { ...payload.raw, host: "example.com", path: "/capture" }
  };
  const capturePost = await fetch(`http://127.0.0.1:${port}/api/pages/capture`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(capturePayload)
  });
  const captureJson = await capturePost.json();
  check("post pages capture 201", capturePost.status === 201 && captureJson.mode === "local_page_capture" && captureJson.boundary.noGoogleApiCalled === true);

  const snapshotsGet = await fetch(`http://127.0.0.1:${port}/api/snapshots/page?host=example.com&limit=10`, { headers });
  const snapshotsJson = await snapshotsGet.json();
  check("get page snapshots", snapshotsGet.status === 200 && snapshotsJson.mode === "local_page_snapshots" && snapshotsJson.count === 2 && snapshotsJson.snapshots.some((item) => item.evidenceId === "verify_ev_capture"));

  const siteAuditPost = await fetch(`http://127.0.0.1:${port}/api/site-audits`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      site: "example.com",
      host: "example.com",
      pages: [
        { url: "https://example.com/no-title", statusCode: 200, title: "", canonical: "https://example.com/no-title", h1: "", inSitemap: false, inlinks: 0 },
        { url: "https://example.com/404", statusCode: 404, title: "Missing", canonical: "https://example.com/404", h1: "Missing", inSitemap: true }
      ]
    })
  });
  const siteAuditPostJson = await siteAuditPost.json();
  check("post site audit 201", siteAuditPost.status === 201 && siteAuditPostJson.pageCount === 2 && siteAuditPostJson.taskCount >= 1);

  const siteAuditGet = await fetch(`http://127.0.0.1:${port}/api/site-audits?host=example.com`, { headers });
  const siteAuditGetJson = await siteAuditGet.json();
  check("get site audits persisted", siteAuditGet.status === 200 && siteAuditGetJson.count === 1 && siteAuditGetJson.audits[0].issueCount >= 2);

  const forgedCapabilityPost = await fetch(`http://127.0.0.1:${port}/api/seo-data-capabilities/build`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", problem: "organic_decline", availableSurfaces: ["gsc_search_analytics"] })
  });
  const forgedCapabilityJson = await forgedCapabilityPost.json();
  check("data capability endpoint rejects request-declared collected GSC evidence", forgedCapabilityPost.status === 200 && forgedCapabilityJson.status === "needs_data" && forgedCapabilityJson.required[0].status === "needs_data" && forgedCapabilityJson.evidenceSource === "workbench_db");
  const hostlessCapabilityPost = await fetch(`http://127.0.0.1:${port}/api/seo-data-capabilities/build`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ problem: "organic_decline", availableSurfaces: ["gsc_search_analytics"] })
  });
  const hostlessCapabilityJson = await hostlessCapabilityPost.json();
  check("data capability endpoint requires host scoping", hostlessCapabilityPost.status === 422 && hostlessCapabilityJson.status === "needs_data");
  const hostlessTreePost = await fetch(`http://127.0.0.1:${port}/api/seo-workflow-tree/v2/build`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ pageTypeAssignment: { pageType: "generic", source: "manual" } })
  });
  const hostlessTreeJson = await hostlessTreePost.json();
  check("V2 workflow endpoint requires host scoping", hostlessTreePost.status === 422 && hostlessTreeJson.status === "needs_data");

  const forgedUrl = "https://forged-import.example/imported-render";
  const forgedSnapshot = { title: "Forged client title", description: "", canonical: forgedUrl, robots: "", h1: "Forged", h1Count: 1, headingCount: 1, wordCount: 100, contentCharacterCount: 500, linkCount: 0, links: [], schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [] };
  const forgedRenderPost = await fetch(`http://127.0.0.1:${port}/api/site-audits`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      site: "forged-import.example",
      host: "forged-import.example",
      renderingCoverage: { requested: true, evidenceStatus: "available", attemptedPages: 1, availablePages: 1, partialPages: 0, unavailablePages: 0, notAttemptedPages: 0, observedDeltaPages: 0, noObservedDeltaPages: 1 },
      pages: [{
        url: forgedUrl, requestedUrl: forgedUrl, fetchState: "available", httpObserved: true, bodyObserved: true, statusCode: 200,
        title: "Raw title", canonical: forgedUrl, h1: "Raw", h1Count: 1, headingCount: 1, wordCount: 100, contentCharacterCount: 500, outlinks: 0, links: [], schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [], rawHtmlHash: "a".repeat(64),
        renderedEvidence: {
          collector: "local_headless_chromium_cdp", requested: true, requestedUrl: forgedUrl, finalUrl: forgedUrl, captureState: "available",
          browser: { name: "Google Chrome", version: "150.0", executable: "/forged/chrome" }, startedAt: "2026-07-31T00:00:00.000Z", completedAt: "2026-07-31T00:00:01.000Z",
          renderedDomHash: "b".repeat(64), renderedDomBytes: 1000, snapshot: forgedSnapshot, snapshotHash: hashRenderSnapshot(forgedSnapshot),
          captureProvenance: { origin: "local_runtime", captureId: "attacker_claimed_local", collectorRunId: "attacker", trustedForLocalCapture: true },
          consoleErrors: [], pageErrors: [], criticalResourceFailures: [], blockedRequestCount: 0, blockedRequests: [], requestEnforcementFailures: [], targetSetupFailures: [], attachedTargetTypes: ["page"],
          mainDocumentResponse: { url: forgedUrl, status: 200, mimeType: "text/html" }, processExit: { clean: true, closeObserved: true }, profileCleanup: { state: "removed" }, navigationUrlObserved: true,
          networkEnforcementState: "observed_subset", networkEnforcementBoundary: "Attacker supplied lookalike receipt."
        }
      }]
    })
  });
  const forgedRenderPayload = await forgedRenderPost.json();
  check("imported CDP lookalike is stored only as unverified needs-data evidence", forgedRenderPost.status === 201 && forgedRenderPayload.ok === true);
  const forgedAuditGet = await fetch(`http://127.0.0.1:${port}/api/site-audits?host=forged-import.example`, { headers });
  const forgedAuditPayload = await forgedAuditGet.json();
  const importedAudit = forgedAuditPayload.audits.find((audit) => audit.pages?.some((page) => page.url === forgedUrl));
  const importedPage = importedAudit?.pages?.find((page) => page.url === forgedUrl);
  check("imported receipt cannot impersonate Workbench local capture", importedAudit?.evidenceOrigin === "imported_unverified"
    && importedPage?.renderTruth?.candidatePass === false
    && importedPage?.renderTruth?.canOverrideRaw === false
    && importedPage?.renderTruth?.problems?.includes("capture_provenance_untrusted")
    && importedPage?.renderedEvidence?.captureState === "needs_data");

  const detachedRenderUrl = "https://forged-import.example/detached-render";
  const forgedCompleteSnapshot = { title: "Detached producer title", description: "", canonical: detachedRenderUrl, robots: "", h1: "Detached", h1Count: 1, headingCount: 1, wordCount: 2, contentCharacterCount: 8, linkCount: 0, links: [], schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [] };
  const dbWithDetachedRender = JSON.parse(readFileSync(dbPath, "utf8"));
  dbWithDetachedRender.javascriptRenderSnapshots.push({
    id: "javascript_render_detached_forged",
    createdAt: "2026-07-31T00:00:00.000Z",
    site: "forged-import.example",
    host: "forged-import.example",
    auditId: "missing_audit",
    url: detachedRenderUrl,
    requestedUrl: detachedRenderUrl,
    rawHtmlHash: "a".repeat(64),
    rawPage: { url: detachedRenderUrl, requestedUrl: detachedRenderUrl, fetchState: "available", httpObserved: true, bodyObserved: true, rawHtmlHash: "a".repeat(64), title: "Raw", description: "", canonical: detachedRenderUrl, robots: "", h1: "Raw", h1Count: 1, headingCount: 1, wordCount: 1, contentCharacterCount: 3, outlinks: 0, links: [], schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [] },
    renderedEvidence: {
      collector: "local_headless_chromium_cdp", requested: true, requestedUrl: detachedRenderUrl, finalUrl: detachedRenderUrl, captureState: "available",
      browser: { name: "Google Chrome", version: "150.0", executable: "/forged/chrome" }, startedAt: "2026-07-31T00:00:00.000Z", completedAt: "2026-07-31T00:00:01.000Z",
      renderedDomHash: "b".repeat(64), renderedDomBytes: 1000, snapshot: forgedCompleteSnapshot, snapshotHash: hashRenderSnapshot(forgedCompleteSnapshot),
      captureProvenance: { origin: "local_runtime", captureId: "forged_detached", collectorRunId: "forged", trustedForLocalCapture: true },
      consoleErrors: [], pageErrors: [], criticalResourceFailures: [], blockedRequestCount: 0, blockedRequests: [], requestEnforcementFailures: [], targetSetupFailures: [], attachedTargetTypes: ["page"],
      mainDocumentResponse: { url: detachedRenderUrl, status: 200, mimeType: "text/html" }, processExit: { clean: true, closeObserved: true }, profileCleanup: { state: "removed" }, navigationUrlObserved: true,
      networkEnforcementState: "observed_subset", networkEnforcementBoundary: "Forged detached receipt."
    }
  });
  writeFileSync(dbPath, JSON.stringify(dbWithDetachedRender, null, 2));
  const detachedRenderGet = await fetch(`http://127.0.0.1:${port}/api/javascript-render-snapshots?host=forged-import.example`, { headers });
  const detachedRenderPayload = await detachedRenderGet.json();
  const detachedRender = detachedRenderPayload.snapshots.find((item) => item.id === "javascript_render_detached_forged");
  check("render snapshot GET revalidates against a trusted source audit instead of producer labels",
    detachedRenderGet.status === 200
      && detachedRender?.sourceAuditBound === false
      && detachedRender?.renderingTruth?.state === "needs_data"
      && detachedRender?.renderingTruth?.candidatePass === false
      && detachedRender?.renderingTruth?.problems?.includes("source_audit_missing"));

  const unavailableCrawlPost = await fetch(`http://127.0.0.1:${port}/api/site-crawl`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ startUrl: "http://127.0.0.1/private", host: "127.0.0.1", maxPages: 1, renderJavaScript: true, renderMaxPages: 1, allowPrivateNetwork: true })
  });
  const unavailableCrawlPayload = await unavailableCrawlPost.json();
  check("site crawl distinguishes saved execution from unavailable raw and render evidence",
    unavailableCrawlPost.status === 207
      && unavailableCrawlPayload.ok === false
      && unavailableCrawlPayload.persistence?.state === "saved"
      && unavailableCrawlPayload.requestExecution?.state === "completed"
      && unavailableCrawlPayload.requestExecution?.persisted === true
      && unavailableCrawlPayload.rawEvidence?.usable === false
      && unavailableCrawlPayload.renderEvidence?.usable === false
      && unavailableCrawlPayload.renderingCoverage?.availablePages === 0);

  const alertsPost = await fetch(`http://127.0.0.1:${port}/api/alerts/generate`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com" })
  });
  const alertsPostJson = await alertsPost.json();
  check("post alerts generate 201", alertsPost.status === 201 && alertsPostJson.count >= 1);
  const alertId = alertsPostJson.alerts && alertsPostJson.alerts[0] && alertsPostJson.alerts[0].id;
  const alertWeakResolved = await fetch(`http://127.0.0.1:${port}/api/alerts/${encodeURIComponent(alertId)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "resolved", note: "Handled manually." })
  });
  const alertWeakResolvedJson = await alertWeakResolved.json();
  check("alert resolved weak note-only proof rejected", alertWeakResolved.status === 400 && alertWeakResolvedJson.error.includes("structured proofRef"));
  const alertResolved = await fetch(`http://127.0.0.1:${port}/api/alerts/${encodeURIComponent(alertId)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "resolved", note: "Site Audit issue rechecked.", proofRef: { type: "evidence", id: siteAuditGetJson.audits[0].id } })
  });
  const alertResolvedJson = await alertResolved.json();
  check("alert resolved accepts an existing structured proof artifact", alertResolved.status === 200 && alertResolvedJson.alert.status === "resolved" && alertResolvedJson.alert.proofRef.id === siteAuditGetJson.audits[0].id && alertResolvedJson.alert.proofRef.collection === "siteAudits");

  const taskPost = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-page`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      evidenceId: payload.evidenceId,
      url: payload.url,
      origin: payload.origin,
      host: "example.com",
      score: payload.score,
      impact: payload.impact,
      fixes: payload.fixes,
      evidence: payload.evidence,
      source: "verify"
    })
  });
  const taskPostJson = await taskPost.json();
  check("post page tasks 201", taskPost.status === 201 && taskPostJson.inserted === 1);
  check("page task requires proof", taskPostJson.tasks[0].proof.required === true && taskPostJson.tasks[0].proof.status === "missing");

  const taskGet = await fetch(`http://127.0.0.1:${port}/api/tasks?host=example.com`, { headers });
  const taskGetJson = await taskGet.json();
  check("get page tasks persisted", taskGet.status === 200 && taskGetJson.count >= 1 && taskGetJson.tasks.some((task) => task.evidenceId === payload.evidenceId));

  const taskId = taskPostJson.tasks[0].id;
  const taskVerifyNoProof = await fetch(`http://127.0.0.1:${port}/api/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "verified" })
  });
  const taskVerifyNoProofJson = await taskVerifyNoProof.json();
  check("task verified without proof rejected", taskVerifyNoProof.status === 400 && taskVerifyNoProofJson.error.includes("requires proof"));

  const taskVerifyWeakProof = await fetch(`http://127.0.0.1:${port}/api/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "verified", proofNote: "Verified by rerunning the page audit." })
  });
  const taskVerifyWeakProofJson = await taskVerifyWeakProof.json();
  check("task verified weak note-only proof rejected", taskVerifyWeakProof.status === 400 && taskVerifyWeakProofJson.error.includes("requires traceable proof"));

  const taskPatch = await fetch(`http://127.0.0.1:${port}/api/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "verified", proofNote: "Verified by rerunning page audit and checking evidence verify_ev_2." })
  });
  const taskPatchJson = await taskPatch.json();
  check("patch task status with proof", taskPatch.status === 200 && taskPatchJson.task.status === "verified" && taskPatchJson.task.proof.status === "provided");

  const semrushPost = await fetch(`http://127.0.0.1:${port}/api/semrush/import`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      kind: "keyword_magic",
      site: "example.com",
      host: "example.com",
      csv: "Keyword,Volume,KD,Intent,CPC\nai roleplay chat,36520,57,Commercial,1.20\n"
    })
  });
  const semrushPostJson = await semrushPost.json();
  check("post semrush import 201", semrushPost.status === 201 && semrushPostJson.rowCount === 1);

  const semrushGet = await fetch(`http://127.0.0.1:${port}/api/semrush/imports?kind=keyword_magic&host=example.com`, { headers });
  const semrushGetJson = await semrushGet.json();
  check("get semrush import persisted", semrushGet.status === 200 && semrushGetJson.count === 1 && semrushGetJson.imports[0].rows[0].keyword === "ai roleplay chat");

  const badSemrushPost = await fetch(`http://127.0.0.1:${port}/api/semrush/import`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ kind: "keyword_magic", site: "example.com", csv: "Volume,KD\n100,20\n" })
  });
  const badSemrushJson = await badSemrushPost.json();
  check("bad semrush import fails validation", badSemrushPost.status === 422 && badSemrushJson.errors.some((error) => error.includes("keyword")));

  const gscSourcePost = await fetch(`http://127.0.0.1:${port}/api/gsc/source`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      host: "example.com",
      property: "sc-domain:example.com",
      db: "/tmp/example-gsc.sqlite",
      sourceLabel: "GSC Search Analytics · verify local SQLite"
    })
  });
  const gscSourcePostJson = await gscSourcePost.json();
  check("post GSC source save 201", gscSourcePost.status === 201 && gscSourcePostJson.ok && gscSourcePostJson.source.host === "example.com");
  check("GSC source save does not pretend active", gscSourcePostJson.source.status === "missing_local_gsc_db");
  const gscSourceFile = JSON.parse(readFileSync(gscSourcesPath, "utf8"));
  check("GSC source save writes config file", gscSourceFile.sites[0].host === "example.com" && gscSourceFile.sites[0].db === "/tmp/example-gsc.sqlite");
  const gscNetworkPost = await fetch(`http://127.0.0.1:${port}/api/gsc/network-check`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", timeoutMs: 3000 })
  });
  const gscNetworkJson = await gscNetworkPost.json();
  check("GSC network check is fail-closed and offline", gscNetworkPost.status === 424 && gscNetworkJson.mode === "gsc_google_api_network_check" && gscNetworkJson.status === "external_network_disabled" && gscNetworkJson.probes.length === 0 && gscNetworkJson.boundary.externalNetworkDisabled === true && gscNetworkJson.boundary.noExternalRequestAttempted === true && gscNetworkJson.boundary.noSearchAnalyticsCalled === true);
  const gscReadinessGet = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account-readiness?host=example.com`, { headers });
  const gscReadinessJson = await gscReadinessGet.json();
  check("GSC readiness returns persisted offline network check", gscReadinessGet.status === 200 && gscReadinessJson.lastNetworkCheck && gscReadinessJson.lastNetworkCheck.mode === "gsc_google_api_network_check" && gscReadinessJson.lastNetworkCheck.status === "external_network_disabled" && gscReadinessJson.lastNetworkCheck.boundary.noExternalRequestAttempted === true && gscReadinessJson.lastNetworkCheck.boundary.noTrafficFabricated === true);
  const gscNetworkDb = JSON.parse(readFileSync(dbPath, "utf8"));
  check("GSC offline result persisted without fabricated metrics", gscNetworkDb.gscReadinessSnapshots.some((row) => row.mode === "gsc_network_check" && row.searchRows === null && row.lastNetworkCheck && row.lastNetworkCheck.status === "external_network_disabled" && row.lastNetworkCheck.probes.length === 0 && row.lastNetworkCheck.boundary.noSearchAnalyticsCalled === true));
  const gscOAuthStartPost = await fetch(`http://127.0.0.1:${port}/api/gsc/oauth/start`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com" })
  });
  const gscOAuthStartJson = await gscOAuthStartPost.json();
  check("GSC OAuth start only prepares isolated local state", gscOAuthStartPost.status === 201 && gscOAuthStartJson.ok === true && gscOAuthStartJson.boundary.noGoogleApiCalledYet === true && existsSync(gscOAuthStatePath));
  const gscOAuthState = JSON.parse(readFileSync(gscOAuthStatePath, "utf8"));
  const gscOAuthCallbackPost = await fetch(`http://127.0.0.1:${port}/api/gsc/oauth/callback`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ code: "verify-offline-code", state: gscOAuthState.pending[0].state })
  });
  const gscOAuthCallbackJson = await gscOAuthCallbackPost.json();
  check("GSC OAuth token exchange is fail-closed offline", gscOAuthCallbackPost.status === 424 && gscOAuthCallbackJson.ok === false && gscOAuthCallbackJson.diagnostic.category === "external_network_disabled" && gscOAuthCallbackJson.diagnostic.endpoint === "external_network_disabled" && gscOAuthCallbackJson.boundary.externalNetworkDisabled === true && gscOAuthCallbackJson.boundary.noExternalRequestAttempted === true && gscOAuthCallbackJson.boundary.noAccessTokenReturned === true && gscOAuthCallbackJson.boundary.noRefreshTokenReturned === true && !existsSync(secretVaultPath));
  const gscKeyPathPost = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account/key-path`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ keyPath: gscServiceAccountKeyPath })
  });
  const gscKeyPathJson = await gscKeyPathPost.json();
  check("post GSC service account key path 201", gscKeyPathPost.status === 201 && gscKeyPathJson.ok && gscKeyPathJson.serviceAccount.clientEmail === "gsc-verify@verify-workbench-project.iam.gserviceaccount.com");
  check("GSC service account key path response has no key material", !JSON.stringify(gscKeyPathJson).includes("should-redact") && !JSON.stringify(gscKeyPathJson).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(gscKeyPathJson).includes("private_" + "key"));
  const gscKeyPathConfig = JSON.parse(readFileSync(gscServiceAccountConfigPath, "utf8"));
  check("GSC service account key path config stores path only", gscKeyPathConfig.keyPath === gscServiceAccountKeyPath && gscKeyPathConfig.storage === "local_path_only_no_key_material" && !JSON.stringify(gscKeyPathConfig).includes("should-redact") && !JSON.stringify(gscKeyPathConfig).includes("gsc-verify@verify-workbench-project"));
  const gscReadinessAfterKey = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account-readiness?host=example.com`, { headers });
  const gscReadinessAfterKeyJson = await gscReadinessAfterKey.json();
  check("GSC readiness sees saved key path safely", gscReadinessAfterKey.status === 200 && gscReadinessAfterKeyJson.serviceAccount.status === "valid_service_account_key" && gscReadinessAfterKeyJson.serviceAccount.clientEmail === "gsc-verify@verify-workbench-project.iam.gserviceaccount.com" && gscReadinessAfterKeyJson.serviceAccount.keyPath === "[configured outside workbench]");
  check("GSC readiness after key omits private key material", !JSON.stringify(gscReadinessAfterKeyJson).includes("should-redact") && !JSON.stringify(gscReadinessAfterKeyJson).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(gscReadinessAfterKeyJson).includes(gscServiceAccountKeyPath));
  const gscServiceAccountRunPost = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account/run`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", property: "sc-domain:example.com", mode: "list_sites", timeoutMs: 3000 })
  });
  const gscServiceAccountRunJson = await gscServiceAccountRunPost.json();
  check("GSC service account subprocess is fail-closed offline", gscServiceAccountRunPost.status === 424 && gscServiceAccountRunJson.ok === false && gscServiceAccountRunJson.diagnostic.category === "external_network_disabled" && gscServiceAccountRunJson.summary === null && gscServiceAccountRunJson.boundary.externalNetworkDisabled === true && gscServiceAccountRunJson.boundary.noExternalRequestAttempted === true);
  const gscLiveProofPost = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account/live-proof-run`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", property: "sc-domain:example.com", db: "/tmp/example-gsc.sqlite", timeoutMs: 3000 })
  });
  const gscLiveProofJson = await gscLiveProofPost.json();
  check("GSC live proof run stops at offline policy", gscLiveProofPost.status === 424 && gscLiveProofJson.mode === "gsc_service_account_live_proof_run" && gscLiveProofJson.status === "external_network_disabled" && gscLiveProofJson.blockedAt === "google_api_network" && gscLiveProofJson.steps.length === 1 && gscLiveProofJson.steps[0].status === "external_network_disabled" && gscLiveProofJson.rowCount === null && gscLiveProofJson.rowCountObserved === false);
  check("GSC live proof offline result is safe diagnostic", gscLiveProofJson.boundary.externalNetworkDisabled === true && gscLiveProofJson.boundary.noExternalRequestAttempted === true && gscLiveProofJson.boundary.noPrivateKeyReturned === true && gscLiveProofJson.boundary.noTrafficFabricated === true && gscLiveProofJson.didSync === false && !JSON.stringify(gscLiveProofJson).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(gscLiveProofJson).includes(gscServiceAccountKeyPath) && !JSON.stringify(gscLiveProofJson).includes("should-redact"));
  const gscReadinessAfterProof = await fetch(`http://127.0.0.1:${port}/api/gsc/service-account-readiness?host=example.com`, { headers });
  const gscReadinessAfterProofJson = await gscReadinessAfterProof.json();
  check("GSC readiness returns latest live proof run", gscReadinessAfterProof.status === 200 && gscReadinessAfterProofJson.lastLiveProofRun && gscReadinessAfterProofJson.lastLiveProofRun.mode === "gsc_service_account_live_proof_run");
  const gscReadinessTasksPost = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-gsc-readiness`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const gscReadinessTasksJson = await gscReadinessTasksPost.json();
  check("post GSC readiness setup tasks 201", gscReadinessTasksPost.status === 201 && gscReadinessTasksJson.ok && gscReadinessTasksJson.inserted >= 1);
  check("GSC readiness setup tasks require proof", gscReadinessTasksJson.tasks.every((task) => task.source === "gsc_readiness_setup" && task.category === "data_pipeline" && task.proof.required === true && task.proof.status === "missing"));
  check("GSC readiness setup tasks do not claim traffic", gscReadinessTasksJson.integrity.join(" ").includes("not SEO outcome proof") && !JSON.stringify(gscReadinessTasksJson).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(gscReadinessTasksJson).includes(gscServiceAccountKeyPath));
  const gscReadinessTasksAgain = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-gsc-readiness`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const gscReadinessTasksAgainJson = await gscReadinessTasksAgain.json();
  check("GSC readiness setup tasks are deduped", gscReadinessTasksAgain.status === 201 && gscReadinessTasksAgainJson.skippedDuplicates >= 1);
  const dataReadinessTasksPost = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-data-readiness`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "missing-data.example", url: "https://missing-data.example/test", origin: "https://missing-data.example" })
  });
  const dataReadinessTasksJson = await dataReadinessTasksPost.json();
  check("post data readiness setup tasks 201", dataReadinessTasksPost.status === 201 && dataReadinessTasksJson.ok && dataReadinessTasksJson.inserted >= 8);
  check("data readiness setup tasks require proof", dataReadinessTasksJson.tasks.every((task) => task.source === "data_readiness_setup" && task.category === "data_pipeline" && task.proof.required === true && task.proof.status === "missing"));
  check("data readiness setup tasks do not claim metrics", dataReadinessTasksJson.integrity.join(" ").includes("not SEO outcome proof") && dataReadinessTasksJson.integrity.join(" ").includes("does not fabricate clicks"));
  const dataReadinessTasksAgain = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-data-readiness`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "missing-data.example", url: "https://missing-data.example/test", origin: "https://missing-data.example" })
  });
  const dataReadinessTasksAgainJson = await dataReadinessTasksAgain.json();
  check("data readiness setup tasks are deduped", dataReadinessTasksAgain.status === 201 && dataReadinessTasksAgainJson.skippedDuplicates >= 8);
  const dataProofDbBefore = JSON.parse(readFileSync(dbPath, "utf8"));
  dataProofDbBefore.semrushImports = [
    ...(Array.isArray(dataProofDbBefore.semrushImports) ? dataProofDbBefore.semrushImports : []),
    {
      id: "semrush_http_ready",
      kind: "keyword_magic",
      host: "missing-data.example",
      site: "missing-data.example",
      rowCount: 1,
      rows: [{ keyword: "seo proof", volume: 100, kd: 22, intent: "Commercial" }],
      importedAt: "2026-06-17T10:03:00.000Z"
    }
  ];
  dataProofDbBefore.gscReadinessSnapshots = [
    ...(Array.isArray(dataProofDbBefore.gscReadinessSnapshots) ? dataProofDbBefore.gscReadinessSnapshots : []),
    {
      id: "gsc_diagnostic_http_only",
      host: "missing-data.example",
      status: "ready",
      createdAt: "2026-06-17T10:03:00.000Z"
    }
  ];
  writeFileSync(dbPath, JSON.stringify(dataProofDbBefore, null, 2));
  const dataProofAttachPost = await fetch(`http://127.0.0.1:${port}/api/tasks/attach-data-readiness-proof`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "missing-data.example", url: "https://missing-data.example/test", origin: "https://missing-data.example" })
  });
  const dataProofAttachJson = await dataProofAttachPost.json();
  const dataProofDbAfter = JSON.parse(readFileSync(dbPath, "utf8"));
  const proofedDataTask = dataProofDbAfter.tasks.find((task) => task.source === "data_readiness_setup" && task.impact && task.impact.dataPipeline === "semrush" && task.proof && task.proof.status === "provided");
  const unproofedGscDataTask = dataProofDbAfter.tasks.find((task) => task.source === "data_readiness_setup" && task.impact && task.impact.dataPipeline === "gsc");
  check("post data readiness proof attach 200", dataProofAttachPost.status === 200 && dataProofAttachJson.ok && dataProofAttachJson.updated >= 1);
  check("data readiness proof attach keeps task unverified", proofedDataTask && proofedDataTask.status !== "verified" && proofedDataTask.proof.note.includes("pipeline=semrush"));
  check("data readiness proof attach rejects diagnostic-only GSC", unproofedGscDataTask && unproofedGscDataTask.proof.status === "missing" && !dataProofAttachJson.readyKeys.includes("gsc"));
  check("data readiness proof attach records non-outcome boundary", dataProofAttachJson.integrity.join(" ").includes("does not mark tasks verified automatically") && dataProofDbAfter.changeLog.some((event) => event.entityType === "data_readiness_tasks" && event.action === "proof_attached" && event.evidence.noSeoOutcomeProof === true && event.evidence.inputProofOnly === true));
  const prdCoverageTasksPost = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-prd-coverage`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const prdCoverageTasksJson = await prdCoverageTasksPost.json();
  check("post PRD coverage setup tasks 201", prdCoverageTasksPost.status === 201 && prdCoverageTasksJson.ok && prdCoverageTasksJson.inserted >= 1);
  check("PRD coverage setup tasks require proof", prdCoverageTasksJson.tasks.every((task) => task.source === "prd_coverage_setup" && task.proof.required === true && task.proof.status === "missing"));
  check("PRD coverage setup tasks do not claim completion", prdCoverageTasksJson.integrity.join(" ").includes("not SEO outcome proof") && prdCoverageTasksJson.integrity.join(" ").includes("does not prove that a verifier passed"));
  const prdCoverageTasksAgain = await fetch(`http://127.0.0.1:${port}/api/tasks/create-from-prd-coverage`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const prdCoverageTasksAgainJson = await prdCoverageTasksAgain.json();
  check("PRD coverage setup tasks are deduped", prdCoverageTasksAgain.status === 201 && prdCoverageTasksAgainJson.skippedDuplicates >= 1);
  const prdDbBeforeProof = JSON.parse(readFileSync(dbPath, "utf8"));
  prdDbBeforeProof.verifierRuns = [
    ...(Array.isArray(prdDbBeforeProof.verifierRuns) ? prdDbBeforeProof.verifierRuns : []),
    {
      id: "verifier_run_http_attach",
      suite: "quick",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      ok: true,
      passed: 1,
      failed: 0,
      results: [normalizeExecutedVerifierResult({ file: "verify-static.mjs", ok: true, exitCode: 0, passedAssertions: 300, failedAssertions: 0, totalAssertions: 300 }, "verify-static.mjs", {
        fingerprint: currentVerifierFingerprint("verify-static.mjs", { root })
      })]
    }
  ];
  writeFileSync(dbPath, JSON.stringify(prdDbBeforeProof, null, 2));
  const prdProofAttachPost = await fetch(`http://127.0.0.1:${port}/api/tasks/attach-prd-verifier-proof`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const prdProofAttachJson = await prdProofAttachPost.json();
  const prdDbAfterProof = JSON.parse(readFileSync(dbPath, "utf8"));
  const proofAttachedTask = prdDbAfterProof.tasks.find((task) => task.source === "prd_coverage_setup" && task.proof && task.proof.note && task.proof.note.includes("verifier_run_http_attach"));
  const proofAttachRun = prdDbAfterProof.verifierRuns.find((run) => run.id === "verifier_run_http_attach");
  check("post PRD verifier proof attach 200", prdProofAttachPost.status === 200 && prdProofAttachJson.ok && prdProofAttachJson.updated >= 1);
  check("PRD verifier proof attach keeps task unverified", proofAttachedTask && proofAttachedTask.status !== "verified" && proofAttachedTask.proof.status === "provided");
  check("PRD verifier proof attach records non-outcome boundary", prdProofAttachJson.integrity.join(" ").includes("does not mark tasks verified automatically") && prdDbAfterProof.changeLog.some((event) => event.action === "proof_attached" && event.evidence.noSeoOutcomeProof === true));
  check("PRD verifier proof attach persists on verifier run", proofAttachRun && proofAttachRun.proofAttach && proofAttachRun.proofAttach.updated >= 1 && proofAttachRun.proofAttach.integrity.join(" ").includes("implementation evidence only"));
  const prdExternalBoundaryPost = await fetch(`http://127.0.0.1:${port}/api/tasks/attach-prd-external-boundary-proof`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", url: "https://example.com/test", origin: "https://example.com" })
  });
  const prdExternalBoundaryJson = await prdExternalBoundaryPost.json();
  const prdDbAfterExternalBoundary = JSON.parse(readFileSync(dbPath, "utf8"));
  const externalBoundaryTask = prdDbAfterExternalBoundary.tasks.find((task) => task.source === "prd_coverage_setup" && task.category === "external_dependency" && task.proof && task.proof.note && task.proof.note.includes("External boundary proof attached"));
  check("post PRD external boundary proof attach 200", prdExternalBoundaryPost.status === 200 && prdExternalBoundaryJson.ok && prdExternalBoundaryJson.updated >= 1);
  check("PRD external boundary proof keeps task unverified", externalBoundaryTask && externalBoundaryTask.status !== "verified" && externalBoundaryTask.proof.status === "provided");
  check("PRD external boundary proof records boundary-only changelog", prdExternalBoundaryJson.integrity.join(" ").includes("does not solve the dependency") && prdDbAfterExternalBoundary.changeLog.some((event) => event.entityType === "prd_external_boundary_tasks" && event.evidence.boundaryOnly === true && event.evidence.noSeoOutcomeProof === true));
  const boundaryVerifyOnlyPost = await fetch(`http://127.0.0.1:${port}/api/tasks/${encodeURIComponent(externalBoundaryTask.id)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "verified" })
  });
  const boundaryVerifyOnlyJson = await boundaryVerifyOnlyPost.json();
  check("PRD external boundary proof cannot mark task verified", boundaryVerifyOnlyPost.status === 400 && boundaryVerifyOnlyJson.error.includes("external boundary proof is not enough"));
  const boundaryVerifyLivePost = await fetch(`http://127.0.0.1:${port}/api/tasks/${encodeURIComponent(externalBoundaryTask.id)}`, {
    method: "PATCH",
    headers: jsonHeaders,
    body: JSON.stringify({ status: "verified", proofNote: "Owner exported the required Semrush CSV and import manifest import_semrush_live_1 is attached." })
  });
  const boundaryVerifyLiveJson = await boundaryVerifyLivePost.json();
  check("PRD external boundary task verifies with live proof", boundaryVerifyLivePost.status === 200 && boundaryVerifyLiveJson.task.status === "verified" && boundaryVerifyLiveJson.task.proof.status === "provided" && boundaryVerifyLiveJson.task.proof.kind !== "external_boundary" && !JSON.stringify(boundaryVerifyLiveJson.task.proof).includes("external_boundary"));
  const gscSecretPost = await fetch(`http://127.0.0.1:${port}/api/gsc/source`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ host: "example.com", db: "/tmp/example.sqlite", refreshToken: "secret" })
  });
  const gscSecretJson = await gscSecretPost.json();
  check("GSC source save rejects OAuth secrets", gscSecretPost.status === 400 && /OAuth tokens|client secrets|cookies/.test(gscSecretJson.error || ""));

  const issueConfigPost = await fetch(`http://127.0.0.1:${port}/api/external-issues/config/public`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ provider: "github", owner: "example-org", repo: "example-repo" })
  });
  const issueConfigJson = await issueConfigPost.json();
  check("post external issue public config 201", issueConfigPost.status === 201 && issueConfigJson.ok && issueConfigJson.config.github.owner === "example-org");
  check("external issue public config inherits no live token", issueConfigJson.canCreateLive === false && issueConfigJson.config.github.tokenConfigured === false && issueConfigJson.integrity.noTokenWritten === true);
  const issueConfigFile = JSON.parse(readFileSync(issueConfigPath, "utf8"));
  check("external issue public config writes no token", issueConfigFile.github.owner === "example-org" && issueConfigFile.github.repo === "example-repo" && !("token" in issueConfigFile.github));
  const issueSecretPost = await fetch(`http://127.0.0.1:${port}/api/external-issues/config/public`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ provider: "github", owner: "example-org", repo: "example-repo", token: "secret" })
  });
  const issueSecretJson = await issueSecretPost.json();
  check("external issue public config rejects secrets", issueSecretPost.status === 400 && /tokens|cookies|authorization/.test(issueSecretJson.error || ""));
  const issueLiveNoConfirm = await fetch(`http://127.0.0.1:${port}/api/external-issues/live-create`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ provider: "github", host: "example.com" })
  });
  const issueLiveNoConfirmJson = await issueLiveNoConfirm.json();
  check("external issue live create requires confirmation", issueLiveNoConfirm.status === 400 && issueLiveNoConfirmJson.error.includes("CREATE EXTERNAL ISSUES"));
  const issueLiveOffline = await fetch(`http://127.0.0.1:${port}/api/external-issues/live-create`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ provider: "github", host: "example.com", confirmation: "CREATE EXTERNAL ISSUES" })
  });
  const issueLiveOfflineJson = await issueLiveOffline.json();
  check("external issue live create is fail-closed offline", issueLiveOffline.status === 400 && issueLiveOfflineJson.error.includes("external_network_disabled"));
  check("capabilities include external issue live create", capabilitiesJson.endpoints.includes("/api/external-issues/live-create"));

  const gapPost = await fetch(`http://127.0.0.1:${port}/api/semrush/import`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      kind: "keyword_gap",
      site: "example.com",
      host: "example.com",
      csv: "Keyword,Volume,KD,Intent,My Position,My URL,Competitor,Competitor Position,Competitor URL\nslow burn ai roleplay,1900,41,Informational,,,competitor.example,7,https://competitor.example/slow-burn-roleplay\n"
    })
  });
  check("post semrush gap import 201", gapPost.status === 201);

  const matrixPost = await fetch(`http://127.0.0.1:${port}/api/keyword-matrix/build`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ site: "example.com", host: "example.com" })
  });
  const matrixPostJson = await matrixPost.json();
  check("post keyword matrix 201", matrixPost.status === 201 && matrixPostJson.rowCount >= 2 && matrixPostJson.taskCount >= 1);

  const matrixGet = await fetch(`http://127.0.0.1:${port}/api/keyword-matrix/latest?host=example.com`, { headers });
  const matrixGetJson = await matrixGet.json();
  check("get latest keyword matrix", matrixGet.status === 200 && matrixGetJson.matrix.rowCount >= 2);

  const briefsGet = await fetch(`http://127.0.0.1:${port}/api/content-briefs?host=example.com`, { headers });
  const briefsGetJson = await briefsGet.json();
  check("get content briefs", briefsGet.status === 200 && briefsGetJson.count >= 1);

  const screenshot = await fetch(`http://127.0.0.1:${port}/api/page-audits/${encodeURIComponent(payload.evidenceId)}/screenshot`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      evidenceId: payload.evidenceId,
      url: payload.url,
      dataUrl: "data:image/png;base64,aGVsbG8="
    })
  });
  check("post screenshot 201", screenshot.status === 201);

  const trafficPayload = {
    source: "gsc_csv",
    sourceLabel: "verify GSC CSV",
    collectionMode: "user_imported_gsc_export",
    sourceArtifact: { kind: "normalized_import_payload", name: "verify-gsc.csv" },
    origin: "https://example.com",
    host: "example.com",
    rows: [
      { query: "ai test", page: "https://example.com/test", clicks: 10, impressions: 100, ctr: 0.1, position: 3.4, date: "2026-05-01" },
      { query: "seo test", page: "https://example.com/test", clicks: 5, impressions: 200, ctr: 0.025, position: 8.1, date: "2026-05-02" }
    ]
  };
  const trafficPost = await fetch(`http://127.0.0.1:${port}/api/traffic`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(trafficPayload)
  });
  const trafficPostJson = await trafficPost.json();
  check("post traffic 201", trafficPost.status === 201 && trafficPostJson.totals.clicks === 15);

  const trafficGet = await fetch(`http://127.0.0.1:${port}/api/traffic?host=example.com`, { headers });
  const trafficGetJson = await trafficGet.json();
  check("get traffic persisted", trafficGet.status === 200 && trafficGetJson.traffic.totals.impressions === 300);
  check("traffic top queries", trafficGetJson.traffic.topQueries.length === 2 && trafficGetJson.traffic.topQueries[0].query === "ai test");
  check("traffic has page scope", trafficGetJson.traffic.scope.page.available === false && trafficGetJson.traffic.scope.site.available === true);

  const trafficPageGet = await fetch(`http://127.0.0.1:${port}/api/traffic?url=${encodeURIComponent("https://example.com/test")}&host=example.com`, { headers });
  const trafficPageJson = await trafficPageGet.json();
  check("traffic page scope matches url", trafficPageJson.traffic.scope.page.available === true && trafficPageJson.traffic.scope.page.totals.clicks === 15);

  const blankTrafficPayload = {
    source: "gsc_csv",
    sourceLabel: "verify blank GSC CSV",
    collectionMode: "user_imported_gsc_export",
    sourceArtifact: { kind: "normalized_import_payload", name: "verify-blank-gsc.csv" },
    origin: "https://blank.example",
    host: "blank.example",
    rows: [
      { query: "unknown clicks", page: "https://blank.example/page", clicks: "", impressions: "", ctr: "", position: "", date: "2026-05-03" }
    ]
  };
  const blankTrafficPost = await fetch(`http://127.0.0.1:${port}/api/traffic`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(blankTrafficPayload)
  });
  const blankTrafficPostJson = await blankTrafficPost.json();
  check("post blank traffic 201", blankTrafficPost.status === 201 && blankTrafficPostJson.ok);

  const blankTrafficGet = await fetch(`http://127.0.0.1:${port}/api/traffic?host=blank.example`, { headers });
  const blankTrafficJson = await blankTrafficGet.json();
  const blankRow = blankTrafficJson.traffic.rows[0];
  check("blank traffic row clicks not coerced to zero", blankRow.clicks === "");
  check("blank traffic row impressions not coerced to zero", blankRow.impressions === "");
  check("blank traffic row position not coerced to zero", blankRow.position === "");

  const unavailableTrafficGet = await fetch(`http://127.0.0.1:${port}/api/traffic?host=not-configured.example`, { headers });
  const unavailableTrafficJson = await unavailableTrafficGet.json();
  check("unknown host has no fake traffic", unavailableTrafficGet.status === 200 && !unavailableTrafficJson.traffic && unavailableTrafficJson.bridge.status === "no_verified_gsc_source" && unavailableTrafficJson.bridge.sourceStatus.rows === null);

  const dataSourcesGet = await fetch(`http://127.0.0.1:${port}/api/data-sources?host=not-configured.example`, { headers });
  const dataSourcesJson = await dataSourcesGet.json();
  check("data sources endpoint explains missing host", dataSourcesGet.status === 200 && dataSourcesJson.matched.status === "no_verified_gsc_source" && dataSourcesJson.matched.rows === null);

  const estimatePayload = {
    source: "similarweb_import",
    sourceLabel: "verify Similarweb estimate",
    host: "example.com",
    monthlyVisits: 250420,
    bounceRate: 0.5097,
    pagesPerVisit: 2.82,
    visitDuration: "00:01:57",
    globalRank: 166107,
    countryRank: 8585,
    country: "US",
    domainCreatedAt: "2023-05-05",
    domainExpiresAt: "2029-05-05",
    domainAgeYears: 3.07,
    trafficSources: { Direct: 0.5913, Search: 0.3206 },
    topKeywords: [{ keyword: "waytoagi", traffic: 9000, volume: 5000, cpc: 0 }],
    trend: [{ date: "2026-05", visits: 250420 }]
  };
  const estimatePost = await fetch(`http://127.0.0.1:${port}/api/traffic-estimates`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(estimatePayload)
  });
  const estimatePostJson = await estimatePost.json();
  check("post estimate 201", estimatePost.status === 201 && estimatePostJson.metrics.monthlyVisits === 250420);

  const estimateGet = await fetch(`http://127.0.0.1:${port}/api/traffic-estimates?host=example.com`, { headers });
  const estimateGetJson = await estimateGet.json();
  check("get estimate persisted", estimateGet.status === 200 && estimateGetJson.estimate.metrics.globalRank === 166107);
  check("estimate top keywords", estimateGetJson.estimate.topKeywords[0].keyword === "waytoagi");

  const list = await fetch(`http://127.0.0.1:${port}/api/page-audits`, { headers });
  const listJson = await list.json();
  check("list audit persisted", listJson.count === 2 && listJson.audits.some((item) => item.url === payload.url));
  const originalAudit = listJson.audits.find((item) => item.evidenceId === payload.evidenceId);
  check("full raw persisted", originalAudit.raw.hreflang.total === 1 && originalAudit.raw.performance.lcp === 1200);
  check("screenshot persisted in list", originalAudit.screenshots.length === 1);

  const db = JSON.parse(readFileSync(dbPath, "utf8"));
  check("db file persisted", db.audits.length === 2 && db.audits.some((audit) => audit.evidenceId === payload.evidenceId) && db.audits.some((audit) => audit.evidenceId === "verify_ev_capture"));
  check("db screenshot persisted", db.audits.find((audit) => audit.evidenceId === payload.evidenceId).screenshots.length === 1);
  check("db tasks persisted", db.tasks.length >= 3 && db.tasks.some((task) => task.status === "verified" && task.proof.status === "provided"));
  check("db site audits persist ordinary, imported-unverified and unavailable crawl records separately", db.siteAudits.length === 3
    && db.siteAudits.some((audit) => audit.host === "example.com" && audit.pageCount === 2)
    && db.siteAudits.some((audit) => audit.host === "forged-import.example" && audit.evidenceOrigin === "imported_unverified"));
  check("db semrush import persisted", db.semrushImports.length >= 3 && db.semrushImports.some((item) => item.rowCount === 1) && db.semrushImports.some((item) => item.id === "semrush_http_ready"));
  check("db keyword matrix persisted", db.keywordMatrices.length === 1 && db.keywordMatrices[0].rowCount >= 2);
  check("db content briefs persisted", db.contentBriefs.length >= 1);
  check("db traffic persisted", db.trafficSnapshots.length === 2 && db.trafficSnapshots[0].totals.clicks === 15);
  check("browser GSC import is hash-bound but not provider verified", db.trafficSnapshots[0].verified === true && db.trafficSnapshots[0].providerVerified === false && db.trafficSnapshots[0].evidenceTier === "imported_export" && db.trafficSnapshots[0].provenance.collectionMode === "user_imported_gsc_export");
  check("db blank traffic persisted as blank", db.trafficSnapshots[1].rows[0].clicks === "" && db.trafficSnapshots[1].rows[0].impressions === "" && db.trafficSnapshots[1].rows[0].position === "");
  check("db estimate persisted", db.trafficEstimates.length === 1 && db.trafficEstimates[0].metrics.monthlyVisits === 250420);
  check("db records GSC key path save without key material", db.changeLog.some((event) => event.entityType === "gsc_service_account_key_path" && event.evidence.noPrivateKeyStoredInWorkbenchDb === true) && !JSON.stringify(db).includes("should-redact") && !JSON.stringify(db).includes("BEGIN " + "PRIVATE KEY") && !JSON.stringify(db).includes(gscServiceAccountKeyPath));
} finally {
  let stopError = null;
  try {
    await stopChild(child);
  } catch (error) {
    stopError = error;
  } finally {
    rmSync(verifierTempDir, { recursive: true, force: true });
  }
  if (stopError) throw stopError;
}

check("verifier attempted no external fetch", verifierExternalFetchAttempts === 0);

async function stopChild(target) {
  if (childSpawnError) throw childSpawnError;
  if (target.exitCode == null && target.signalCode == null) {
    if (!target.kill("SIGTERM")) throw new Error(`Failed to send SIGTERM to Workbench ${target.pid}.`);
    if (!(await waitForClose(target, 2_000))) {
      if (!target.kill("SIGKILL")) throw new Error(`Failed to send SIGKILL to Workbench ${target.pid}.`);
      if (!(await waitForClose(target, 2_000))) throw new Error(`Workbench ${target.pid} did not close after SIGKILL.`);
    }
  } else if (!(await waitForClose(target, 2_000))) {
    throw new Error(`Workbench ${target.pid} exited but its stdio did not close.`);
  }
  if (target.exitCode == null && target.signalCode == null) throw new Error(`Workbench ${target.pid} shutdown was not confirmed.`);
}

function waitForClose(target, timeoutMs) {
  if (target.closed) return Promise.resolve(true);
  return new Promise((resolveClose) => {
    const timer = setTimeout(() => {
      target.off("close", onClose);
      resolveClose(false);
    }, timeoutMs);
    function onClose() {
      clearTimeout(timer);
      resolveClose(true);
    }
    target.once("close", onClose);
  });
}

if (childOutput && checks.length === 0) console.error(childOutput);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

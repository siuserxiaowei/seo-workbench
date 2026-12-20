import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildRawRenderedComparison, parseBrowserDiagnostics, renderPageWithJavaScript } from "./javascript-renderer.mjs";
import { hashRenderSnapshot } from "./render-truth.mjs";
import { crawlSite } from "./site-crawler.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const pageRoot = join(root, "test-pages");
const checks = [];
const verifierTempDir = mkdtempSync(join(tmpdir(), "seo-javascript-renderer-"));
let blockedEndpointHits = 0;
let blockedRedirectHits = 0;

process.once("exit", () => {
  try { rmSync(verifierTempDir, { recursive: true, force: true }); } catch (_error) {}
});

function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

function debugFixture(name, value) {
  if (process.env.SEO_RENDER_DEBUG === "1") console.error(`DEBUG ${name}`, JSON.stringify(value, null, 2));
}

function contentType(path) {
  return extname(path) === ".html" ? "text/html; charset=utf-8" : "text/plain; charset=utf-8";
}

const server = createServer((req, res) => {
  if (req.url === "/blocked-endpoint") {
    blockedEndpointHits += 1;
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("unexpected private request");
    return;
  }
  if (req.url === "/browser-redirect-private") {
    res.writeHead(302, { location: `${baseForRequest(req).replace("127.0.0.1", "localhost")}/browser-redirect-private-target` });
    res.end();
    return;
  }
  if (req.url === "/browser-redirect-private-target") {
    blockedRedirectHits += 1;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<h1>unexpected private redirect target</h1>");
    return;
  }
  if (req.url === "/browser-network-policy") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    const privateTarget = `http://127.0.0.1:${req.socket.localPort}/blocked-endpoint`;
    res.end(`<!doctype html><html><head><title>Network policy fixture</title></head><body><h1>Network policy fixture</h1><iframe src="${privateTarget}"></iframe><script>fetch("${privateTarget}").catch(()=>{});</script></body></html>`);
    return;
  }
  if (req.url === "/browser-needs-data-policy") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><html><head><title>Needs data policy fixture</title></head><body><h1>Needs data policy fixture</h1><script>
      fetch("http://dns-failure.invalid/private?access_token=DNS_SECRET_42").catch(()=>{});
      fetch("http://empty-answer.invalid/private?access_token=EMPTY_SECRET_42").catch(()=>{});
      fetch("http://policy-timeout.invalid/private?access_token=TIMEOUT_SECRET_42").catch(()=>{});
    </script></body></html>`);
    return;
  }
  if (req.url === "/redirect") {
    res.writeHead(302, { location: "/render-same.html" });
    res.end();
    return;
  }
  if (req.url === "/missing-frame") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><html><head><title>Subframe Failure Parent</title></head><body><h1>Subframe Failure Parent</h1><iframe src='http://127.0.0.1:1/unreachable'></iframe></body></html>");
    return;
  }
  const name = String(req.url || "/").split("?", 1)[0].replace(/^\/+/, "") || "good.html";
  if (!/^[a-z0-9-]+\.html$/i.test(name)) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
    return;
  }
  try {
    const body = readFileSync(join(pageRoot, name));
    res.writeHead(200, { "content-type": contentType(name), "content-length": body.length });
    res.end(body);
  } catch (_error) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
});

function baseForRequest(req) {
  return `http://127.0.0.1:${req.socket.localPort}`;
}

await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});

const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

try {
  const csr = await crawlSite({
    startUrl: `${base}/csr-risk.html`,
    host: "127.0.0.1",
    maxPages: 1,
    renderJavaScript: true,
    renderMaxPages: 1,
    renderTimeoutMs: 30_000,
    renderSettleTimeMs: 1_000,
    allowPrivateNetwork: true
  }, verifierNetworkDeps());
  const csrPage = csr.snapshot.pages[0];
  check("real browser captures CSR rendered DOM", csrPage.renderedEvidence.captureState === "available" && csrPage.renderedEvidence.snapshot.wordCount > 100);
  check("raw parser excludes script string pseudo elements", csrPage.h1Count === 0 && csrPage.outlinks === 0 && csrPage.wordCount === 0);
  check("CSR comparison is bounded observed delta", csrPage.renderComparison.classification === "observed_render_delta" && csrPage.renderComparison.additions.includes("h1Count") && csrPage.renderComparison.additions.includes("linkCount"));
  check("CSR comparison includes exact hashes and browser identity", Boolean(csrPage.rawHtmlHash && csrPage.renderedEvidence.renderedDomHash && csrPage.renderedEvidence.browser.version));
  check("CSR render evidence observes final URL in same browser session", csrPage.renderedEvidence.finalUrl === `${base}/csr-risk.html` && csrPage.renderedEvidence.navigationUrlObserved === true);
  check("observed render delta stays P2 manual review", csr.snapshot.issues.some((issue) => issue.category === "rendering_evidence" && issue.priority === "P2"));
  check("observed render delta creates no automatic task", !csr.snapshot.tasks.some((task) => task.category === "rendering_evidence"));
  check("rendered-only link retains direct provenance", csrPage.linkDiscovery.some((item) => item.url.endsWith("/important") && item.observedInRaw === false && item.observedInRendered === true));

  const same = await crawlSite({
    startUrl: `${base}/render-same.html`,
    host: "127.0.0.1",
    maxPages: 1,
    renderJavaScript: true,
    renderMaxPages: 1,
    renderTimeoutMs: 30_000,
    renderSettleTimeMs: 500,
    allowPrivateNetwork: true
  }, verifierNetworkDeps());
  debugFixture("same-comparison", same.snapshot.pages[0].renderComparison);
  check("server-rendered fixture captures DOM", same.snapshot.pages[0].renderedEvidence.captureState === "available");
  check("same raw/rendered SEO fields report no observed delta", same.snapshot.pages[0].renderComparison.classification === "no_observed_render_delta");
  check("no delta creates no rendering issue", !same.snapshot.issues.some((issue) => issue.category === "rendering_evidence"));

  const hashOnlyFields = {
    title: "Same",
    description: "",
    canonical: "",
    robots: "",
    h1: "Same H1",
    h1Count: 1,
    headingCount: 1,
    wordCount: 10,
    contentCharacterCount: 40,
    contentFingerprint: "content-a",
    linkCount: 1,
    links: [`${base}/target`],
    schemaCount: 0,
    invalidSchemaCount: 0,
    schemaTypes: []
  };
  const hashOnly = buildRawRenderedComparison({ fetchState: "available", bodyObserved: true, url: `${base}/same`, rawHtmlHash: "raw-a", ...hashOnlyFields, outlinks: hashOnlyFields.linkCount }, completeFixtureRenderEvidence({
    captureState: "available",
    requestedUrl: `${base}/same`,
    finalUrl: `${base}/same`,
    renderedDomHash: "b".repeat(64),
    snapshot: hashOnlyFields
  }));
  debugFixture("hash-only-comparison", hashOnly);
  check("hash-only serialization change is not an SEO render delta", hashOnly.classification === "no_observed_render_delta" && hashOnly.changedFields.length === 0);

  const errorPage = await renderPageWithJavaScript({ url: `${base}/render-error.html`, timeoutMs: 30_000, settleTimeMs: 500, allowPrivateNetwork: true }, verifierRendererDeps());
  check("page script error is directly observed", errorPage.captureState === "partial" && errorPage.pageErrors.some((item) => item.message.includes("SEO_RENDER_FIXTURE_ERROR_7c92")));
  check("partial page error retains DOM only as partial evidence", Boolean(errorPage.snapshot && errorPage.renderedDomHash && errorPage.failureCode === "page_runtime_errors_observed"));

  const unconfirmedNetworkProfile = mkdtempSync(join(tmpdir(), "seo-render-network-unconfirmed-fixture-"));
  const unconfirmedNetwork = await renderPageWithJavaScript({ url: `${base}/good.html` }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    makeProfileDir() { return unconfirmedNetworkProfile; },
    cleanupProfile(path) { rmSync(path, { recursive: true, force: true }); },
    browserExecutable: "/fixture/chrome",
    exists() { return true; },
    browserIdentity: { name: "Fixture Chrome", version: "1.0" },
    async captureBrowser() {
      return {
        dom: "<!doctype html><html><head><title>Discard me</title></head><body><h1>Discard me</h1></body></html>",
        finalUrl: `${base}/good.html`,
        mainDocumentResponse: { url: `${base}/good.html`, status: 200, mimeType: "text/html" },
        consoleErrors: [],
        pageErrors: [],
        criticalResourceFailures: [],
        blockedRequests: [],
        requestEnforcementFailures: [{ reasonCode: "continue_request_ack_unconfirmed", enforcementState: "unknown" }],
        targetSetupFailures: [],
        attachedTargetTypes: ["page"],
        loadingFailures: [],
        subframeDocumentFailures: []
      };
    }
  });
  debugFixture("unconfirmed-network", unconfirmedNetwork);
  check("unconfirmed Chrome interception discards captured DOM as unavailable needs-data evidence",
    unconfirmedNetwork.captureState === "unavailable"
      && unconfirmedNetwork.failureCode === "browser_network_enforcement_unconfirmed"
      && unconfirmedNetwork.snapshot === null
      && unconfirmedNetwork.renderedDomHash === null
      && unconfirmedNetwork.networkEnforcementState === "needs_data"
      && !existsSync(unconfirmedNetworkProfile));

  const redirected = await crawlSite({
    startUrl: `${base}/redirect`,
    host: "127.0.0.1",
    maxPages: 1,
    renderJavaScript: true,
    renderMaxPages: 1,
    renderTimeoutMs: 30_000,
    renderSettleTimeMs: 250,
    allowPrivateNetwork: true
  }, verifierNetworkDeps());
  check("raw and rendered final URL agree after HTTP redirect", redirected.snapshot.pages[0].url === `${base}/render-same.html`
    && redirected.snapshot.pages[0].renderedEvidence.finalUrl === `${base}/render-same.html`
    && redirected.snapshot.pages[0].renderComparison.state === "observed");

  const mismatchedFinalUrl = buildRawRenderedComparison({ fetchState: "available", bodyObserved: true, url: `${base}/good.html`, title: "Same", h1Count: 1, wordCount: 1, outlinks: 0, schemaCount: 0 }, completeFixtureRenderEvidence({
    captureState: "available",
    requestedUrl: `${base}/good.html`,
    finalUrl: `${base}/render-same.html`,
    mainDocumentResponse: { url: `${base}/render-same.html`, status: 200, mimeType: "text/html" },
    snapshot: { title: "Different document", description: "", canonical: "", robots: "", h1: "Same", h1Count: 1, headingCount: 1, wordCount: 1, contentCharacterCount: 4, linkCount: 0, links: [], schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [] }
  }));
  check("different final URLs cannot become a render delta", mismatchedFinalUrl.state === "needs_data" && mismatchedFinalUrl.classification === null && /Different or unknown final URLs/.test(mismatchedFinalUrl.boundary));

  const internalErrorProfile = mkdtempSync(join(tmpdir(), "seo-render-internal-error-fixture-"));
  const internalErrorPage = await renderPageWithJavaScript({ url: `${base}/good.html` }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    makeProfileDir() { return internalErrorProfile; },
    cleanupProfile(path) { rmSync(path, { recursive: true, force: true }); },
    browserExecutable: "/fixture/chrome",
    exists() { return true; },
    browserIdentity: { name: "Fixture Chrome", version: "1.0" },
    async captureBrowser() { return fixtureCapture({ dom: "<!doctype html><html><body>error</body></html>", finalUrl: "chrome-error://chromewebdata/" }); }
  });
  debugFixture("internal-error-page", internalErrorPage);
  check("browser internal error page is unavailable and its fixture profile is removed", internalErrorPage.captureState === "unavailable"
    && internalErrorPage.failureCode === "browser_error_page"
    && internalErrorPage.snapshot === null
    && !existsSync(internalErrorProfile));

  const documentErrorProfile = mkdtempSync(join(tmpdir(), "seo-render-http-error-fixture-"));
  const documentHttpError = await renderPageWithJavaScript({ url: `${base}/good.html` }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    makeProfileDir() { return documentErrorProfile; },
    cleanupProfile(path) { rmSync(path, { recursive: true, force: true }); },
    browserExecutable: "/fixture/chrome",
    exists() { return true; },
    browserIdentity: { name: "Fixture Chrome", version: "1.0" },
    async captureBrowser() { return fixtureCapture({ dom: "<!doctype html><html><body>not found</body></html>", finalUrl: `${base}/missing.html`, mainDocumentResponse: { url: `${base}/missing.html`, status: 404, mimeType: "text/html" } }); }
  });
  debugFixture("document-http-error", documentHttpError);
  check("rendered HTTP error document is unavailable and its fixture profile is removed", documentHttpError.captureState === "unavailable"
    && documentHttpError.failureCode === "document_http_error"
    && documentHttpError.snapshot === null
    && !existsSync(documentErrorProfile));

  const subframeFailure = await renderPageWithJavaScript({ url: `${base}/missing-frame`, timeoutMs: 30_000, settleTimeMs: 250, allowPrivateNetwork: true }, verifierRendererDeps());
  check("subframe document failure does not invalidate main rendered DOM", ["available", "partial"].includes(subframeFailure.captureState)
    && subframeFailure.snapshot?.h1Count === 1
    && subframeFailure.failureCode !== "navigation_failed");

  blockedEndpointHits = 0;
  const browserNetworkPolicy = await renderPageWithJavaScript({
    url: `http://localhost:${address.port}/browser-network-policy`,
    timeoutMs: 30_000,
    settleTimeMs: 750
  }, verifierRendererDeps({
    networkPolicy: { allowedPrivateHosts: ["localhost"] }
  }));
  check("browser iframe and fetch requests are evaluated and blocked before private endpoint access",
    browserNetworkPolicy.captureState === "partial"
      && browserNetworkPolicy.failureCode === "browser_requests_blocked"
      && browserNetworkPolicy.blockedRequestCount >= 2
      && browserNetworkPolicy.blockedRequests.some((item) => item.resourceType === "Document" && item.state === "blocked")
      && browserNetworkPolicy.blockedRequests.some((item) => ["Fetch", "XHR"].includes(item.resourceType) && item.state === "blocked")
      && blockedEndpointHits === 0);
  check("browser policy evidence keeps incomplete-scope inference boundary", /incomplete capture|Only positive additions|Absence, removal, no-change/i.test(browserNetworkPolicy.inferenceBoundary));

  const browserNeedsDataPolicy = await renderPageWithJavaScript({
    url: `${base}/browser-needs-data-policy`,
    timeoutMs: 30_000,
    settleTimeMs: 750,
    allowPrivateNetwork: true
  }, verifierRendererDeps({
    networkPolicy: {
      allowedPrivateHosts: ["127.0.0.1"],
      resolver: async (hostname) => {
        if (hostname === "dns-failure.invalid") { const error = new Error("private resolver details"); error.code = "EAI_AGAIN"; throw error; }
        if (hostname === "empty-answer.invalid") return [];
        if (hostname === "policy-timeout.invalid") return new Promise(() => {});
        return [{ address: "127.0.0.1", family: 4 }];
      }
    }
  }));
  check("browser subrequest DNS failure empty answer and policy timeout stay needs_data rather than blocked",
    browserNeedsDataPolicy.captureState === "partial"
      && browserNeedsDataPolicy.failureCode === "browser_requests_needs_data"
      && browserNeedsDataPolicy.needsDataRequestCount === 3
      && browserNeedsDataPolicy.policyBlockedRequestCount === 0
      && ["dns_resolution_failed", "dns_no_addresses", "network_policy_timeout"].every((code) => browserNeedsDataPolicy.blockedRequests.some((item) => item.reasonCode === code && item.policyState === "needs_data" && item.enforcementState === "fail_acknowledged")));
  check("persistable browser request evidence strips query secrets and retains a URL hash",
    browserNeedsDataPolicy.blockedRequests.every((item) => !item.url.includes("?") && /^[a-f0-9]{64}$/.test(item.urlHash || ""))
      && !JSON.stringify(browserNeedsDataPolicy).includes("DNS_SECRET_42")
      && !JSON.stringify(browserNeedsDataPolicy).includes("EMPTY_SECRET_42")
      && !JSON.stringify(browserNeedsDataPolicy).includes("TIMEOUT_SECRET_42"));

  blockedRedirectHits = 0;
  const browserRedirectPolicy = await renderPageWithJavaScript({
    url: `${base}/browser-redirect-private`,
    timeoutMs: 30_000,
    settleTimeMs: 250,
    allowPrivateNetwork: true
  }, verifierRendererDeps({ networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] } }));
  check("browser redirect target is blocked before private destination request", browserRedirectPolicy.captureState === "unavailable"
    && browserRedirectPolicy.failureCode === "network_target_blocked"
    && browserRedirectPolicy.networkPolicy?.state === "blocked"
    && blockedRedirectHits === 0);

  for (const policyFixture of [
    {
      name: "renderer preflight DNS resolver failure",
      resolver: async () => { const error = new Error("fixture resolver detail must not escape"); error.code = "EAI_AGAIN"; throw error; },
      reasonCode: "dns_resolution_failed"
    },
    {
      name: "renderer preflight empty DNS answer",
      resolver: async () => [],
      reasonCode: "dns_no_addresses"
    },
    {
      name: "renderer preflight network policy timeout",
      resolver: async () => new Promise(() => {}),
      reasonCode: "network_policy_timeout"
    }
  ]) {
    const policyResult = await renderPageWithJavaScript({
      url: "http://policy-fixture.invalid/render",
      timeoutMs: policyFixture.reasonCode === "network_policy_timeout" ? 1_000 : 30_000,
      settleTimeMs: 0
    }, verifierRendererDeps({
      networkPolicy: { resolver: policyFixture.resolver }
    }));
    check(`${policyFixture.name} remains needs_data and captures no DOM`,
      policyResult.captureState === "unavailable"
        && policyResult.failureCode === "network_target_needs_data"
        && policyResult.networkPolicy?.state === "needs_data"
        && policyResult.networkPolicy?.reasonCode === policyFixture.reasonCode
        && policyResult.snapshot === null
        && policyResult.renderedDomHash === null);
  }

  const missingBrowser = await renderPageWithJavaScript({ url: `${base}/good.html` }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    browserExecutable: "/definitely/missing/chrome",
    exists() { return false; }
  });
  check("missing browser is unavailable", missingBrowser.captureState === "unavailable" && missingBrowser.failureCode === "browser_unavailable");
  check("missing browser fields remain null", missingBrowser.finalUrl === null && missingBrowser.renderedDomHash === null && missingBrowser.snapshot === null);

  const timeoutProfile = mkdtempSync(join(tmpdir(), "seo-render-timeout-fixture-"));
  const timeout = await renderPageWithJavaScript({ url: `${base}/good.html`, timeoutMs: 1_000 }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    browserExecutable: "/fixture/chrome",
    exists() { return true; },
    browserIdentity: { name: "Fixture Chrome", version: "1.0" },
    makeProfileDir() { return timeoutProfile; },
    cleanupProfile(path) { rmSync(path, { recursive: true, force: true }); },
    async captureBrowser() {
      const error = new Error("Browser rendering timed out");
      error.code = "ETIMEDOUT";
      error.killed = true;
      error.signal = "SIGKILL";
      throw error;
    }
  });
  check("navigation timeout is unavailable and its fixture profile is removed", timeout.captureState === "unavailable"
    && timeout.failureCode === "navigation_timeout"
    && !existsSync(timeoutProfile));
  check("navigation timeout invents no measured values", timeout.snapshot === null
    && timeout.renderedDomBytes === null
    && timeout.consoleErrors === null
    && timeout.pageErrors === null
    && timeout.blockedRequests === null
    && timeout.diagnostics === null);

  const injectedRequestExecutable = await renderPageWithJavaScript({ url: `${base}/good.html`, browserExecutable: "/bin/echo" }, {
    networkPolicy: { allowedPrivateHosts: ["127.0.0.1"] },
    skipNetworkTargetPolicy: true,
    browserExecutable: "/definitely/missing/chrome",
    exists() { return false; }
  });
  check("untrusted request cannot select a local executable", injectedRequestExecutable.failureCode === "browser_unavailable" && injectedRequestExecutable.browser.executable === "/definitely/missing/chrome");

  const rendererThrows = await crawlSite({ urls: [`${base}/good.html`], host: "127.0.0.1", maxPages: 1, renderJavaScript: true, allowPrivateNetwork: true }, {
    ...verifierNetworkDeps(),
    rendererDeps: { skipNetworkTargetPolicy: true },
    renderer: async () => { throw new Error("fixture renderer exception"); }
  });
  check("renderer exception preserves raw page and records unavailable render", rendererThrows.snapshot.pages[0].fetchState === "available" && rendererThrows.snapshot.pages[0].renderedEvidence.failureCode === "renderer_exception" && rendererThrows.snapshot.renderingCoverage.evidenceStatus === "unavailable");
  check("renderer exception creates no JavaScript remediation task", !rendererThrows.snapshot.tasks.some((task) => task.category === "rendering_evidence"));

  const rawFailsButBrowserSucceeds = await crawlSite({ urls: [`${base}/good.html`], host: "127.0.0.1", maxPages: 1, renderJavaScript: true }, {
    ...verifierNetworkDeps(),
    fetch: async () => { throw new Error("raw fixture unavailable"); },
    renderer: async ({ url }) => completeFixtureRenderEvidence({ finalUrl: url, requestedUrl: url, snapshot: { title: "Browser only", description: "", canonical: "", robots: "", h1: "Browser only", h1Count: 1, headingCount: 1, wordCount: 1, contentCharacterCount: 12, contentFingerprint: "browser-only", linkCount: 0, links: [], linkDetails: [], imageCount: 0, missingAlt: 0, canonicalCount: 0, schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [], hreflangs: [], mixedContentCount: 0 }, renderedDomHash: "b".repeat(64) })
  });
  debugFixture("raw-fails-browser-succeeds", rawFailsButBrowserSucceeds);
  check("unavailable raw document skips browser capture and remains unmeasured", rawFailsButBrowserSucceeds.snapshot.pages[0].fetchState === "unavailable"
    && rawFailsButBrowserSucceeds.snapshot.pages[0].renderedEvidence.captureState === "not_requested"
    && rawFailsButBrowserSucceeds.snapshot.pages[0].renderedEvidence.failureCode === "raw_document_not_comparable"
    && rawFailsButBrowserSucceeds.snapshot.pages[0].renderedEvidence.snapshot === null);

  const invalidLimit = await crawlSite({ urls: [`${base}/good.html`], host: "127.0.0.1", maxPages: 1, renderJavaScript: true, renderMaxPages: "not-a-number" }, {
    ...verifierNetworkDeps(),
    renderer: async () => ({ schemaVersion: "1.0", requested: true, captureState: "available", snapshot: { title: "AI Community Events and Chapters | Example Brand", canonical: "https://example.com/ai-community-events", h1Count: 1, wordCount: 32, linkCount: 3, schemaCount: 1 }, renderedDomHash: "fixture", browser: { name: "Fixture", version: "1", executable: "/fixture" } })
  });
  check("invalid renderMaxPages uses bounded fallback instead of silently skipping", invalidLimit.snapshot.renderingCoverage.attemptedPages === 1);

  const notRequested = await crawlSite({ urls: [`${base}/good.html`], host: "127.0.0.1", maxPages: 1 }, verifierNetworkDeps());
  check("not-requested rendering keeps all unmeasured counts null", notRequested.snapshot.renderingCoverage.evidenceStatus === "not_requested" && notRequested.snapshot.renderingCoverage.attemptedPages === null && notRequested.snapshot.renderingCoverage.availablePages === null);

  const oneFailure = await crawlSite({
    urls: [`${base}/good.html`, `${base}/render-same.html`],
    host: "127.0.0.1",
    maxPages: 2,
    renderJavaScript: true,
    renderMaxPages: 2,
    allowPrivateNetwork: true
  }, {
    ...verifierNetworkDeps(),
    rendererDeps: { skipNetworkTargetPolicy: true },
    renderer: async ({ url }) => url.endsWith("good.html")
      ? { schemaVersion: "1.0", captureState: "unavailable", snapshot: null, renderedDomHash: null, failureCode: "navigation_failed", failureReason: "fixture failure" }
      : completeFixtureRenderEvidence({ requestedUrl: url, finalUrl: url, snapshot: { title: "Server Rendered Fixture", description: "", canonical: `${base}/render-same.html`, robots: "", h1: "Server Rendered Fixture", h1Count: 1, headingCount: 1, wordCount: 12, contentCharacterCount: 80, contentFingerprint: "fixture-render-content", linkCount: 1, links: [`${base}/good.html`], linkDetails: [], imageCount: 0, missingAlt: 0, canonicalCount: 1, schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [], hreflangs: [], mixedContentCount: 0 }, renderedDomHash: "f".repeat(64) })
  });
  debugFixture("one-failure-coverage", { coverage: oneFailure.snapshot.renderingCoverage, pages: oneFailure.snapshot.pages.map((page) => ({ url: page.url, state: page.renderedEvidence?.captureState, truth: page.renderTruth, comparison: page.renderComparison })) });
  check("mixed render outcomes produce partial coverage", oneFailure.snapshot.renderingCoverage.evidenceStatus === "partial" && oneFailure.snapshot.renderingCoverage.availablePages === 1 && oneFailure.snapshot.renderingCoverage.unavailablePages === 1);
  check("unavailable render does not generate rendering task", !oneFailure.snapshot.tasks.some((task) => task.category === "rendering_evidence"));

  const missingComparison = buildRawRenderedComparison({ fetchState: "available", bodyObserved: true }, { captureState: "unavailable", snapshot: null });
  check("missing rendered evidence remains needs_data", missingComparison.state === "needs_data" && missingComparison.classification === null);
  check("missing rendered evidence does not become zero or healthy", missingComparison.renderedObserved === false && /cannot be treated/i.test(missingComparison.boundary));

  const parsedDiagnostics = parseBrowserDiagnostics('[1:2:INFO:CONSOLE:4] "Uncaught Error: direct fixture", source: http://example.test/x.js (4)');
  check("console parser accepts only directly observed log lines", parsedDiagnostics.pageErrors.length === 1 && parsedDiagnostics.pageErrors[0].message.includes("direct fixture"));

  const workbenchPort = await reservePort();
  const workbenchNonce = randomUUID();
  const workbenchToken = `verify-renderer-${randomUUID()}`;
  const dbPath = join(verifierTempDir, "workbench.json");
  const workbench = spawnWorkbench({
    ...process.env,
    SEO_COPILOT_PORT: String(workbenchPort),
    SEO_COPILOT_DB: dbPath,
    SEO_COPILOT_DB_DRIVER: "json",
    SEO_COPILOT_TOKEN: workbenchToken,
    SEO_COPILOT_INSTANCE_NONCE: workbenchNonce,
    SEO_COPILOT_ALLOWED_PRIVATE_HOSTS: "127.0.0.1"
  });
  try {
    await waitForHealth(workbenchPort, workbenchNonce, workbenchToken, workbench.child);
    const apiResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/site-crawl`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-seo-copilot-token": workbenchToken },
      body: JSON.stringify({ startUrl: `${base}/csr-risk.html`, host: "127.0.0.1", maxPages: 1, renderJavaScript: true, renderMaxPages: 1, renderTimeoutMs: 30_000, renderSettleTimeMs: 500 })
    });
    const apiPayload = await apiResponse.json();
    check("Workbench site-crawl API reaches real renderer", apiResponse.status === 201 && apiPayload.renderingCoverage?.availablePages === 1 && apiPayload.renderingCoverage?.observedDeltaPages === 1);
    check("Workbench API returns no automatic rendering task", Number(apiPayload.taskCount || 0) === 0);

    const apiBypassAttempt = await fetch(`http://127.0.0.1:${workbenchPort}/api/site-crawl`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-seo-copilot-token": workbenchToken },
      body: JSON.stringify({ startUrl: "http://localhost/private", host: "localhost", maxPages: 1, allowPrivateNetwork: true })
    });
    const apiBypassPayload = await apiBypassAttempt.json();
    debugFixture("api-bypass", { status: apiBypassAttempt.status, payload: apiBypassPayload });
  check("Workbench API request body cannot enable private-network test bypass", apiBypassAttempt.status === 207
      && apiBypassPayload.crawl?.availablePages === 0
      && apiBypassPayload.crawl?.unavailablePages === 1);

    const savedResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/javascript-render-snapshots?host=127.0.0.1`, { headers: { "x-seo-copilot-token": workbenchToken } });
    const savedPayload = await savedResponse.json();
    const saved = savedPayload.snapshots?.[0];
    check("Workbench persists JavaScript render snapshot", savedResponse.status === 200 && savedPayload.count === 1 && saved?.rawHtmlHash && saved?.renderedEvidence?.renderedDomHash);
    check("persisted snapshot retains evidence boundary", /does not prove/i.test(saved?.comparison?.boundary || ""));
    check("JSON persistence retains browser network enforcement evidence", saved?.renderedEvidence?.networkEnforcementState === "observed_subset"
      && typeof saved?.renderedEvidence?.networkEnforcementBoundary === "string"
      && Array.isArray(saved?.renderedEvidence?.blockedRequests)
      && Array.isArray(saved?.renderedEvidence?.attachedTargetTypes));

    const savedAuditResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/site-audits?host=127.0.0.1`, { headers: { "x-seo-copilot-token": workbenchToken } });
    const savedAuditPayload = await savedAuditResponse.json();
    check("POST crawl to GET site-audits preserves nested evidence and observed final URL", savedAuditPayload.audits?.[0]?.pages?.[0]?.renderedEvidence?.finalUrl === `${base}/csr-risk.html` && savedAuditPayload.audits?.[0]?.pages?.[0]?.renderedEvidence?.snapshot?.h1Count === 1);

    const treeResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/seo-workflow-tree?host=127.0.0.1`, { headers: { "x-seo-copilot-token": workbenchToken } });
    const treePayload = await treeResponse.json();
    const renderGate = treePayload.checks?.find((item) => item.id === "javascript_rendering_evidence_gate");
    debugFixture("workflow-render-gate", renderGate);
  check("workflow tree consumes rendered evidence gate", treeResponse.status === 200 && ["candidate_pass", "manual_review"].includes(renderGate?.result) && renderGate.evidence.some((item) => item.includes("rendered_dom:available")) && /local-browser artifacts/i.test(renderGate?.strongestPermittedConclusion || ""));

    const reportResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/reports/workbench?host=127.0.0.1`, { headers: { "x-seo-copilot-token": workbenchToken } });
    const reportPayload = await reportResponse.json();
    const reportText = String(reportPayload.markdown || reportPayload.report || reportPayload.content || "");
    check("report leads Site Audit with rendering evidence state", reportResponse.status === 200
      && reportText.includes("JavaScript rendering=available")
      && /not Google rendering, indexing, ranking, traffic, or causality evidence/i.test(reportText));

    const capabilityResponse = await fetch(`http://127.0.0.1:${workbenchPort}/api/capabilities`, { headers: { "x-seo-copilot-token": workbenchToken } });
    const capabilityPayload = await capabilityResponse.json();
    check("capability endpoint reports the latest requested validated capture", capabilityPayload.runtimeCapabilities?.targetPageJavaScriptRendering?.status === "available"
      && capabilityPayload.runtimeCapabilities?.targetPageJavaScriptRendering?.candidatePass === true
      && capabilityPayload.runtimeCapabilities?.targetPageJavaScriptRendering?.currentAttempt?.candidatePass === true
      && capabilityPayload.runtimeCapabilities?.targetPageJavaScriptRendering?.artifactProblems?.length === 0
      && capabilityPayload.endpoints.includes("/api/javascript-render-snapshots"));
  } finally {
    let stopError = null;
    try {
      await stopWorkbench(workbench.child);
    } catch (error) {
      stopError = error;
    } finally {
      rmSync(dbPath, { force: true });
    }
    if (stopError) throw stopError;
  }

  const sqlitePort = await reservePort();
  const sqliteDbPath = join(verifierTempDir, "workbench.sqlite");
  const sqliteJsonDecoyPath = `${sqliteDbPath}.json`;
  const sqliteToken = `verify-sqlite-${randomUUID()}`;
  const sqliteEnv = {
    ...process.env,
    SEO_COPILOT_PORT: String(sqlitePort),
    SEO_COPILOT_DB: sqliteJsonDecoyPath,
    SEO_COPILOT_SQLITE_DB: sqliteDbPath,
    SEO_COPILOT_DB_DRIVER: "sqlite",
    SEO_COPILOT_TOKEN: sqliteToken,
    SEO_COPILOT_INSTANCE_NONCE: randomUUID(),
    SEO_COPILOT_ALLOWED_PRIVATE_HOSTS: "127.0.0.1"
  };
  let sqliteWorkbench = spawnWorkbench(sqliteEnv);
  try {
    await waitForHealth(sqlitePort, sqliteEnv.SEO_COPILOT_INSTANCE_NONCE, sqliteToken, sqliteWorkbench.child);
    const sampledResponse = await fetch(`http://127.0.0.1:${sqlitePort}/api/site-crawl`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-seo-copilot-token": sqliteToken },
      body: JSON.stringify({
        urls: [`${base}/csr-risk.html`, `${base}/render-same.html`],
        host: "127.0.0.1",
        maxPages: 2,
        renderJavaScript: true,
        renderMaxPages: 1,
        renderTimeoutMs: 30_000,
        renderSettleTimeMs: 500
      })
    });
    const sampledPayload = await sampledResponse.json();
    check("SQLite API crawl records bounded partial rendering coverage", sampledResponse.status === 201
      && sampledPayload.renderingCoverage?.evidenceStatus === "partial"
      && sampledPayload.renderingCoverage?.attemptedPages === 1
      && sampledPayload.renderingCoverage?.availablePages === 1
      && sampledPayload.renderingCoverage?.notAttemptedPages === 1);

    const notRequestedResponse = await fetch(`http://127.0.0.1:${sqlitePort}/api/site-crawl`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-seo-copilot-token": sqliteToken },
      body: JSON.stringify({ urls: [`${base}/good.html`], host: "127.0.0.1", maxPages: 1, renderJavaScript: false })
    });
    const notRequestedPayload = await notRequestedResponse.json();
    check("SQLite API crawl keeps unrequested rendering counts unknown", notRequestedResponse.status === 201
      && notRequestedPayload.renderingCoverage?.evidenceStatus === "not_requested"
      && notRequestedPayload.renderingCoverage?.attemptedPages === null
      && notRequestedPayload.renderingCoverage?.availablePages === null
      && notRequestedPayload.renderingCoverage?.observedDeltaPages === null);

    await stopWorkbench(sqliteWorkbench.child);
    sqliteWorkbench = null;
    check("SQLite state uses an actual isolated SQLite database", readFileSync(sqliteDbPath).subarray(0, 16).toString("utf8") === "SQLite format 3\u0000");

    sqliteEnv.SEO_COPILOT_INSTANCE_NONCE = randomUUID();
    sqliteWorkbench = spawnWorkbench(sqliteEnv);
    await waitForHealth(sqlitePort, sqliteEnv.SEO_COPILOT_INSTANCE_NONCE, sqliteToken, sqliteWorkbench.child);
    const auditsResponse = await fetch(`http://127.0.0.1:${sqlitePort}/api/site-audits?host=127.0.0.1`, { headers: { "x-seo-copilot-token": sqliteToken } });
    const auditsPayload = await auditsResponse.json();
    const sampledAudit = auditsPayload.audits?.find((item) => item.id === sampledPayload.id);
    const notRequestedAudit = auditsPayload.audits?.find((item) => item.id === notRequestedPayload.id);
    const renderedPage = sampledAudit?.pages?.find((item) => item.url === `${base}/csr-risk.html`);
    const notAttemptedPage = sampledAudit?.pages?.find((item) => item.renderedEvidence?.failureCode === "render_limit_reached");
    check("SQLite restart preserves renderingCoverage without numeric coercion", auditsResponse.status === 200
      && sampledAudit?.renderingCoverage?.evidenceStatus === "partial"
      && sampledAudit?.renderingCoverage?.attemptedPages === 1
      && sampledAudit?.renderingCoverage?.availablePages === 1
      && sampledAudit?.renderingCoverage?.notAttemptedPages === 1);
    check("SQLite restart preserves nested renderedEvidence", renderedPage?.renderedEvidence?.captureState === "available"
      && renderedPage?.renderedEvidence?.snapshot?.h1Count === 1
      && Boolean(renderedPage?.renderedEvidence?.renderedDomHash));
    check("SQLite restart preserves browser network enforcement evidence", renderedPage?.renderedEvidence?.networkEnforcementState === "observed_subset"
      && typeof renderedPage?.renderedEvidence?.networkEnforcementBoundary === "string"
      && Array.isArray(renderedPage?.renderedEvidence?.blockedRequests)
      && Array.isArray(renderedPage?.renderedEvidence?.attachedTargetTypes));
    check("SQLite restart preserves nested renderComparison", renderedPage?.renderComparison?.state === "observed"
      && renderedPage?.renderComparison?.classification === "observed_render_delta"
      && renderedPage?.renderComparison?.additions?.includes("h1Count"));
    check("SQLite restart preserves null finalUrl and needs-data comparison", notAttemptedPage?.renderedEvidence?.captureState === "not_requested"
      && notAttemptedPage?.renderedEvidence?.requested === false
      && notAttemptedPage?.renderedEvidence?.finalUrl === null
      && notAttemptedPage?.renderedEvidence?.snapshot === null
      && notAttemptedPage?.renderComparison?.state === "needs_data"
      && notAttemptedPage?.renderComparison?.classification === null);
    check("SQLite restart preserves not-requested coverage as unknown", notRequestedAudit?.renderingCoverage?.evidenceStatus === "not_requested"
      && notRequestedAudit?.renderingCoverage?.requestedMaxPages === null
      && notRequestedAudit?.renderingCoverage?.attemptedPages === null
      && notRequestedAudit?.renderingCoverage?.availablePages === null
      && notRequestedAudit?.renderingCoverage?.partialPages === null
      && notRequestedAudit?.renderingCoverage?.unavailablePages === null
      && notRequestedAudit?.renderingCoverage?.notAttemptedPages === null
      && notRequestedAudit?.renderingCoverage?.observedDeltaPages === null
      && notRequestedAudit?.renderingCoverage?.noObservedDeltaPages === null);

    const renderSnapshotsResponse = await fetch(`http://127.0.0.1:${sqlitePort}/api/javascript-render-snapshots?host=127.0.0.1`, { headers: { "x-seo-copilot-token": sqliteToken } });
    const renderSnapshotsPayload = await renderSnapshotsResponse.json();
    check("SQLite restart preserves API render-snapshot projection", renderSnapshotsResponse.status === 200
      && renderSnapshotsPayload.count === 1
      && renderSnapshotsPayload.snapshots?.[0]?.renderedEvidence?.snapshot?.h1Count === 1
      && renderSnapshotsPayload.snapshots?.[0]?.comparison?.classification === "observed_render_delta");
    check("SQLite driver did not silently fall back to JSON", !existsSync(sqliteJsonDecoyPath));
  } finally {
    let stopError = null;
    try {
      if (sqliteWorkbench) await stopWorkbench(sqliteWorkbench.child);
    } catch (error) {
      stopError = error;
    } finally {
      rmSync(sqliteDbPath, { force: true });
      rmSync(`${sqliteDbPath}-shm`, { force: true });
      rmSync(`${sqliteDbPath}-wal`, { force: true });
      rmSync(sqliteJsonDecoyPath, { force: true });
    }
    if (stopError) throw stopError;
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
  cleanupVerifierResidue();
}

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
console.log(JSON.stringify({ assertions: checks.length, failures: checks.filter(([, ok]) => !ok).length, browserEvidence: "local Chrome headless plus localhost HTTP fixtures", boundary: "No assertion claims Google rendering, indexing, ranking, clicks, conversion, or causality." }, null, 2));
if (!checks.length || checks.some(([, ok]) => !ok)) process.exit(1);

async function reservePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function waitForHealth(port, expectedNonce, token, child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child?.spawnError) throw child.spawnError;
    if (child && (child.exitCode != null || child.signalCode != null)) {
      throw new Error(`Workbench exited before health ownership was verified (exit=${child.exitCode}, signal=${child.signalCode}).`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
        headers: { "x-seo-copilot-token": token },
        signal: AbortSignal.timeout(1_000)
      });
      const health = response.ok ? await response.json() : null;
      if (health?.instanceNonce === expectedNonce && health?.processId === child?.pid) return health;
    } catch (_error) {
      // The child process may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Workbench renderer fixture server did not become healthy.");
}

function spawnWorkbench(env) {
  const child = spawn(process.execPath, [join(root, "workbench-api.mjs")], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env
  });
  child.spawnError = null;
  child.on("error", (error) => { child.spawnError = error; });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr.on("data", (chunk) => { output += chunk.toString(); });
  return { child, output: () => output };
}

async function stopWorkbench(child) {
  if (!child) return;
  if (child.spawnError) throw child.spawnError;
  if (child.exitCode == null && child.signalCode == null) {
    if (!child.kill("SIGTERM")) throw new Error(`Failed to send SIGTERM to Workbench ${child.pid}.`);
    if (!(await waitForChildClose(child, 2_000))) {
      if (!child.kill("SIGKILL")) throw new Error(`Failed to send SIGKILL to Workbench ${child.pid}.`);
      if (!(await waitForChildClose(child, 2_000))) throw new Error(`Workbench ${child.pid} did not close after SIGKILL.`);
    }
  } else if (!(await waitForChildClose(child, 2_000))) {
    throw new Error(`Workbench ${child.pid} exited but its stdio did not close.`);
  }
  if (child.exitCode == null && child.signalCode == null) throw new Error(`Workbench ${child.pid} shutdown was not confirmed.`);
}

function waitForChildClose(child, timeoutMs) {
  if (child.closed) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off("close", onClose);
      resolve(false);
    }, timeoutMs);
    function onClose() {
      clearTimeout(timer);
      resolve(true);
    }
    child.once("close", onClose);
  });
}

function cleanupVerifierResidue() {
  rmSync(verifierTempDir, { recursive: true, force: true });
}

function verifierRendererDeps(extra = {}) {
  return {
    ...extra,
    networkPolicy: {
      enabled: true,
      allowedPrivateHosts: ["127.0.0.1"],
      ...(extra.networkPolicy || {})
    },
    captureBrowser: extra.captureBrowser || ((input) => import("./chrome-cdp-session.mjs").then(({ captureWithChromeCdp }) => captureWithChromeCdp({
      ...input
    })))
  };
}

function verifierNetworkDeps(extra = {}) {
  return {
    ...extra,
    networkPolicy: {
      enabled: true,
      allowedPrivateHosts: ["127.0.0.1"],
      ...(extra.networkPolicy || {})
    },
    rendererDeps: verifierRendererDeps(extra.rendererDeps || {})
  };
}

function fixtureCapture(overrides = {}) {
  return {
    dom: "<!doctype html><html><head><title>Fixture</title></head><body><h1>Fixture</h1></body></html>",
    finalUrl: `${base}/good.html`,
    mainDocumentResponse: { url: `${base}/good.html`, status: 200, mimeType: "text/html" },
    consoleErrors: [],
    pageErrors: [],
    criticalResourceFailures: [],
    blockedRequests: [],
    requestEnforcementFailures: [],
    targetSetupFailures: [],
    attachedTargetTypes: ["page"],
    loadingFailures: [],
    subframeDocumentFailures: [],
    ...overrides
  };
}

function completeFixtureRenderEvidence(overrides = {}) {
  const startedAt = "2026-07-31T00:00:00.000Z";
  const finalUrl = overrides.finalUrl || overrides.requestedUrl || null;
  const result = {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl: overrides.requestedUrl || finalUrl,
    finalUrl,
    captureState: "available",
    browser: { name: "Fixture Chrome", version: "1.0", executable: "/fixture/chrome" },
    startedAt,
    completedAt: startedAt,
    renderedDomHash: "a".repeat(64),
    renderedDomBytes: 100,
    snapshot: {},
    snapshotHash: hashRenderSnapshot({}),
    captureProvenance: { origin: "verified_fixture", captureId: `fixture_${finalUrl || "unknown"}`, collectorRunId: "verify-javascript-renderer", trustedForLocalCapture: true },
    consoleErrors: [],
    pageErrors: [],
    criticalResourceFailures: [],
    blockedRequestCount: 0,
    policyBlockedRequestCount: 0,
    needsDataRequestCount: 0,
    blockedRequests: [],
    requestEnforcementFailures: [],
    attachedTargetTypes: ["page"],
    targetSetupFailures: [],
    networkEnforcementState: "observed_subset",
    mainDocumentResponse: { url: finalUrl, status: 200, mimeType: "text/html" },
    subframeDocumentFailureCount: 0,
    processExit: { clean: true, exitCode: 0, signal: null, terminatedAfterCapture: true, closeObserved: true, terminationStage: "sigterm", sigtermSent: true, sigkillSent: false },
    profileCleanup: { state: "removed", path: "/fixture/profile", reason: null },
    navigationUrlObserved: true,
    networkEnforcementBoundary: "Fixture receipt confirms request interception for this local comparison unit test.",
    ...overrides
  };
  if (overrides.snapshot && overrides.snapshotHash === undefined) result.snapshotHash = hashRenderSnapshot(overrides.snapshot);
  return result;
}

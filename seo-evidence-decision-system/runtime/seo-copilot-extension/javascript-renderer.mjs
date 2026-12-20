import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureWithChromeCdp } from "./chrome-cdp-session.mjs";
import { evaluateNetworkTargetWithServerPolicy } from "./network-target-policy.mjs";
import {
  buildRawRenderedComparison as buildTruthComparison,
  hashRenderSnapshot,
  normalizeRenderEvidence,
  renderInferenceBoundary
} from "./render-truth.mjs";

const DEFAULT_BROWSER_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
];

async function renderPageWithJavaScript(input = {}, deps = {}) {
  const requestedUrl = normalizeAbsoluteUrl(input.url || input.requestedUrl || "");
  const startedAt = nowIso(deps);
  const timeoutMs = clampInteger(input.timeoutMs, 1_000, 60_000, 20_000);
  const settleTimeMs = clampInteger(input.settleTimeMs, 0, 15_000, 3_000);
  const executable = resolveBrowserExecutable(input, deps);
  const base = emptyRenderEvidence({ requestedUrl, startedAt, timeoutMs, settleTimeMs, executable });
  if (!requestedUrl) return finishUnavailable(base, "invalid_url", "A valid absolute http(s) URL is required.", deps);
  const runtimeNetworkPolicy = buildRendererNetworkPolicy(input, deps);
  const networkPolicy = await validateRendererTargetWithinBudget(requestedUrl, runtimeNetworkPolicy, timeoutMs);
  if (!networkPolicy.allowed) {
    return finishUnavailable(
      { ...base, networkPolicy: sanitizeNetworkPolicy(networkPolicy) },
      networkPolicy.state === "needs_data" ? "network_target_needs_data" : "network_target_blocked",
      `${networkPolicy.reasonCode}: ${networkPolicy.reason}`,
      deps
    );
  }
  if (!executable || !exists(deps, executable)) {
    return finishUnavailable(base, "browser_unavailable", "No supported local Chrome/Chromium executable was found.", deps);
  }

  const browser = readBrowserIdentity(executable, deps);
  const profileDir = makeProfileDir(deps);
  let result;
  let profileCleanup = { state: "not_attempted", path: profileDir || null, reason: null };
  try {
    result = typeof deps.captureBrowser === "function"
      ? await deps.captureBrowser({ executable, profileDir, url: requestedUrl, timeoutMs, settleTimeMs, networkPolicy: runtimeNetworkPolicy })
      : await captureWithChromeCdp({ executable, profileDir, url: requestedUrl, timeoutMs, settleTimeMs, networkPolicy: runtimeNetworkPolicy });
  } catch (error) {
    const processExit = normalizeProcessExit(error?.processExit);
    const cleanupResult = cleanupProfile(profileDir, deps);
    profileCleanup = cleanupResult;
    if (isTimeoutError(error) || /timeout/i.test(String(error.code || ""))) {
      return finishUnavailable({ ...base, browser, processExit, profileCleanup }, "navigation_timeout", `Browser rendering exceeded ${timeoutMs} ms.`, deps);
    }
    const known = ["navigation_failed", "rendered_dom_unavailable", "browser_launch_failed", "browser_launch_timeout", "browser_shutdown_unconfirmed", "devtools_target_unavailable", "devtools_websocket_failed", "devtools_http_failed", "network_target_blocked", "network_target_needs_data"];
    return finishUnavailable({
      ...base,
      browser,
      processExit,
      profileCleanup,
      networkPolicy: error && error.networkPolicy ? sanitizeNetworkPolicy(error.networkPolicy) : undefined
    }, known.includes(error.code) ? error.code : "browser_launch_failed", sanitizeError(error), deps);
  }
  profileCleanup = cleanupProfile(profileDir, deps);
  if (profileCleanup.state === "failed") {
    return finishUnavailable({
      ...base,
      browser,
      processExit: normalizeProcessExit(result?.processExit),
      profileCleanup
    }, "browser_profile_cleanup_failed", "Chrome profile cleanup could not be confirmed; rendered evidence was discarded.", deps);
  }

  const dom = String(result.dom || "");
  const diagnostics = parseBrowserDiagnostics(result.stderr || "");
  const producerReceiptFields = [
    "consoleErrors", "pageErrors", "criticalResourceFailures", "blockedRequests",
    "requestEnforcementFailures", "targetSetupFailures", "attachedTargetTypes",
    "loadingFailures", "subframeDocumentFailures"
  ];
  const missingProducerReceipts = producerReceiptFields.filter((field) => !Array.isArray(result[field]));
  const consoleErrors = Array.isArray(result.consoleErrors)
    ? uniqueObjects([...result.consoleErrors, ...diagnostics.consoleErrors])
    : null;
  const pageErrors = Array.isArray(result.pageErrors)
    ? uniqueObjects([...result.pageErrors, ...diagnostics.pageErrors])
    : null;
  const criticalResourceFailures = Array.isArray(result.criticalResourceFailures)
    ? uniqueObjects(result.criticalResourceFailures.map((item) => sanitizeBrowserNetworkRecord(item)))
    : null;
  const blockedRequests = Array.isArray(result.blockedRequests) ? uniqueObjects(result.blockedRequests) : null;
  const requestEnforcementFailures = Array.isArray(result.requestEnforcementFailures) ? uniqueObjects(result.requestEnforcementFailures) : null;
  const targetSetupFailures = Array.isArray(result.targetSetupFailures) ? uniqueObjects(result.targetSetupFailures) : null;
  const attachedTargetTypes = Array.isArray(result.attachedTargetTypes) ? [...new Set(result.attachedTargetTypes.map(String))].sort() : null;
  const subframeDocumentFailureCount = Array.isArray(result.subframeDocumentFailures) ? result.subframeDocumentFailures.length : null;
  if (missingProducerReceipts.length) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      criticalResourceFailures,
      blockedRequests,
      requestEnforcementFailures,
      targetSetupFailures,
      attachedTargetTypes,
      subframeDocumentFailureCount,
      diagnostics: diagnostics.diagnostics,
      processExit: normalizeProcessExit(result.processExit),
      profileCleanup,
      networkEnforcementState: "needs_data",
      networkEnforcementBoundary: "The capture producer omitted required observation receipts; missing arrays are unknown, not observed zero."
    }, "browser_capture_receipts_missing", `Chrome capture omitted required receipts: ${missingProducerReceipts.join(", ")}.`, deps);
  }
  const needsDataRequests = blockedRequests.filter((item) => item.policyState === "needs_data" || item.state === "needs_data");
  const policyBlockedRequests = blockedRequests.filter((item) => item.policyState === "blocked" || item.state === "blocked");
  const navigationErrors = result.loadingFailures.map((item) => item.errorText).filter(Boolean);
  if (navigationErrors.length) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      diagnostics: [...diagnostics.diagnostics, ...navigationErrors]
    }, "navigation_failed", navigationErrors[0], deps);
  }
  if (!dom.trim()) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics
    }, "rendered_dom_unavailable", diagnostics.summary || "Chrome returned no rendered DOM.", deps);
  }

  if (requestEnforcementFailures.length || targetSetupFailures.length) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      blockedRequestCount: blockedRequests.length,
      blockedRequests: blockedRequests.slice(0, 20),
      requestEnforcementFailures: requestEnforcementFailures.slice(0, 20),
      attachedTargetTypes,
      targetSetupFailures: targetSetupFailures.slice(0, 20),
      diagnostics: diagnostics.diagnostics,
      processExit: normalizeProcessExit(result.processExit),
      profileCleanup,
      networkEnforcementState: "needs_data",
      networkEnforcementBoundary: "Chrome did not acknowledge every required request-interception command, so the captured DOM was discarded."
    }, "browser_network_enforcement_unconfirmed", "Browser request interception could not be confirmed for the complete captured scope.", deps);
  }

  if (isBrowserInternalUrl(result.finalUrl)) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics
    }, "browser_error_page", "Chrome displayed an internal browser error page instead of the requested document.", deps);
  }
  const finalUrl = normalizeAbsoluteUrl(result.finalUrl) || null;
  if (!finalUrl) {
    return finishUnavailable({
      ...base,
      browser,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics
    }, "navigation_url_unavailable", "Chrome did not expose a valid final http(s) document URL.", deps);
  }
  const finalNetworkPolicy = await validateRendererTargetWithinBudget(finalUrl, runtimeNetworkPolicy, timeoutMs);
  if (!finalNetworkPolicy.allowed) {
    return finishUnavailable(
      { ...base, browser, finalUrl, networkPolicy: sanitizeNetworkPolicy(finalNetworkPolicy) },
      finalNetworkPolicy.state === "needs_data" ? "network_target_needs_data" : "network_target_blocked",
      `${finalNetworkPolicy.reasonCode}: ${finalNetworkPolicy.reason}`,
      deps
    );
  }
  const mainDocumentResponse = result.mainDocumentResponse && typeof result.mainDocumentResponse === "object"
    ? sanitizeMainDocumentResponse(result.mainDocumentResponse)
    : null;
  const mainStatus = Number.isFinite(mainDocumentResponse?.status) ? mainDocumentResponse.status : null;
  const mainResponseUrl = normalizeAbsoluteUrl(mainDocumentResponse?.url || "") || null;
  if (!browser.name || !browser.version) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse
    }, "browser_identity_unavailable", "Chrome did not expose a verifiable browser name and version; rendered evidence was discarded.", deps);
  }
  if (!mainDocumentResponse || mainStatus == null || !mainResponseUrl) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse
    }, "main_document_response_unavailable", "Chrome did not expose a complete main-document response receipt; rendered evidence was discarded.", deps);
  }
  const mainDocumentIdentityIncomplete = !mainDocumentResponse.urlHash || !mainDocumentResponse.loaderIdHash || !mainDocumentResponse.frameIdHash;
  if (!sameObservedDocumentUrl(mainResponseUrl, finalUrl)) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse
    }, "main_document_url_mismatch", "The observed main-document response URL does not match the final browser document URL; rendered evidence was discarded.", deps);
  }
  if (mainStatus < 200 || mainStatus >= 400) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse
    }, "document_http_error", `The rendered main document returned HTTP ${mainStatus}.`, deps);
  }
  if (!isAuditableHtmlMimeType(mainDocumentResponse.mimeType)) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse
    }, "main_document_not_html", `The rendered main document MIME type (${mainDocumentResponse.mimeType || "unknown"}) is not auditable HTML.`, deps);
  }
  const processExit = normalizeProcessExit(result.processExit);
  if (!processExit || processExit.closeObserved !== true) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics,
      mainDocumentResponse,
      processExit
    }, "browser_shutdown_unconfirmed", "Chrome process closure was not directly observed; rendered evidence was discarded.", deps);
  }
  if (diagnostics.navigationErrors.length && !result.mainDocumentResponse) {
    return finishUnavailable({
      ...base,
      browser,
      finalUrl,
      consoleErrors,
      pageErrors,
      diagnostics: diagnostics.diagnostics
    }, "navigation_failed", diagnostics.navigationErrors[0], deps);
  }
  const snapshot = extractDomSnapshot(dom, finalUrl || requestedUrl);
  const captureId = sha256([
    requestedUrl,
    finalUrl,
    startedAt,
    result.mainDocumentResponse?.urlHash || mainResponseUrl,
    result.mainDocumentResponse?.loaderIdHash || "",
    sha256(dom)
  ].join("\n"));
  const captureState = pageErrors.length || criticalResourceFailures.length || blockedRequests.length || subframeDocumentFailureCount > 0 || !result.readyState || mainDocumentIdentityIncomplete ? "partial" : "available";
  return normalizeRenderEvidence({
    ...base,
    captureState,
    browser,
    finalUrl,
    completedAt: nowIso(deps),
    renderedDomHash: sha256(dom),
    renderedDomBytes: byteLength(dom),
    snapshotHash: hashRenderSnapshot(snapshot),
    snapshot,
    captureProvenance: {
      origin: "local_runtime",
      captureId,
      collectorRunId: captureId,
      trustedForLocalCapture: true
    },
    consoleErrors,
    pageErrors,
    criticalResourceFailures,
    blockedRequestCount: blockedRequests.length,
    policyBlockedRequestCount: policyBlockedRequests.length,
    needsDataRequestCount: needsDataRequests.length,
    blockedRequests,
    requestEnforcementFailures: [],
    attachedTargetTypes,
    targetSetupFailures: [],
    diagnostics: diagnostics.diagnostics,
    mainDocumentResponse,
    subframeDocumentFailureCount,
    readyState: result.readyState ? String(result.readyState) : null,
    processExit,
    profileCleanup,
    failureCode: captureState === "partial"
      ? needsDataRequests.length
        ? "browser_requests_needs_data"
        : policyBlockedRequests.length
          ? "browser_requests_blocked"
        : criticalResourceFailures.length
          ? "critical_resource_failures_observed"
          : subframeDocumentFailureCount > 0
            ? "subframe_document_failures_observed"
            : !result.readyState
              ? "document_ready_state_missing"
              : mainDocumentIdentityIncomplete
                ? "main_document_identity_receipt_incomplete"
          : "page_runtime_errors_observed"
      : null,
    failureReason: captureState === "partial"
      ? needsDataRequests.length
        ? `Rendered DOM was captured, but policy could not establish whether ${needsDataRequests.length} browser request target(s) were allowed; those requests were failed by Chrome and conclusions are limited to the captured subset.`
        : policyBlockedRequests.length
          ? `Rendered DOM was captured, and Chrome confirmed failure of ${policyBlockedRequests.length} request(s) rejected by network target policy; conclusions are limited to the captured subset.`
        : criticalResourceFailures.length
          ? `Rendered DOM was captured, but ${criticalResourceFailures.length} critical Script/Stylesheet/XHR/Fetch request failure(s) were directly observed; conclusions are limited to the captured subset.`
          : subframeDocumentFailureCount > 0
            ? `Rendered DOM was captured, but ${subframeDocumentFailureCount} subframe document failure(s) were directly observed; conclusions are limited to the captured subset.`
            : !result.readyState
              ? "Rendered DOM was captured, but the document ready-state receipt is missing; conclusions are limited to the captured subset."
              : mainDocumentIdentityIncomplete
                ? "Rendered DOM was captured, but its hashed main-document loader/frame identity receipt is incomplete; conclusions are limited to the captured subset."
          : "Rendered DOM was captured, but browser diagnostics observed page/runtime errors; conclusions are limited to the captured subset."
      : null,
    navigationUrlObserved: Boolean(finalUrl),
    observedScope: "One local headless browser DevTools navigation, final location read, runtime exception stream, auto-attached target request interception, and post-JavaScript DOM capture.",
    networkEnforcementState: "observed_subset",
    networkEnforcementBoundary: "Each HTTP(S) request surfaced to the main or auto-attached CDP Fetch sessions was evaluated before continuation, with cache disabled and service workers bypassed for the capture. Chrome transport was not pinned to the evaluated DNS answer, and WebSocket, WebTransport, browser-internal traffic, or unsurfaced target coverage is not proven; this is not a complete SSRF or Googlebot boundary.",
    inferenceBoundary: renderInferenceBoundary(captureState)
  });
}

async function validateRendererTarget(url, policy = {}) {
  if (policy && policy.enabled === false) {
    return { state: "allow", allowed: true, reasonCode: "injected_or_legacy_transport_policy", reason: "Renderer target policy is owned by the caller or an injected test capture." };
  }
  return evaluateNetworkTargetWithServerPolicy({ url, allowPrivateNetwork: policy.allowPrivateNetwork === true }, {
    resolver: policy.resolver,
    testMode: policy.testMode === true,
    allowedPrivateHosts: policy.allowedPrivateHosts
  });
}

async function validateRendererTargetWithinBudget(url, policy, timeoutMs) {
  const budget = Math.max(1, Math.min(5_000, Number(timeoutMs) || 5_000));
  let timer;
  try {
    return await Promise.race([
      validateRendererTarget(url, policy),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({
          state: "needs_data",
          allowed: false,
          reasonCode: "network_policy_timeout",
          reason: `Renderer target policy did not complete within ${budget} ms.`
        }), budget);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function buildRendererNetworkPolicy(input = {}, deps = {}) {
  const policy = deps.networkPolicy && typeof deps.networkPolicy === "object" ? deps.networkPolicy : {};
  const injectedCaptureOwnsTransport = typeof deps.captureBrowser === "function"
    && deps.testMode === true
    && deps.captureTransportOwnsNetworkPolicy === true
    && !deps.networkPolicy;
  return {
    // Production is fail closed. Tests may opt out only through an injected
    // dependency; no renderer input field can disable this policy.
    enabled: policy.enabled === true || !injectedCaptureOwnsTransport,
    policyOwnershipReceipt: injectedCaptureOwnsTransport ? "test_injected_transport" : "renderer_enforced",
    resolver: policy.resolver || deps.networkResolver,
    testMode: deps.testMode === true,
    allowPrivateNetwork: deps.testMode === true && input.allowPrivateNetwork === true,
    allowedPrivateHosts: policy.allowedPrivateHosts instanceof Set
      ? [...policy.allowedPrivateHosts]
      : Array.isArray(policy.allowedPrivateHosts)
        ? [...policy.allowedPrivateHosts]
        : String(process.env.SEO_COPILOT_ALLOWED_PRIVATE_HOSTS || "").split(",").map((item) => item.trim()).filter(Boolean)
  };
}

function sanitizeNetworkPolicy(value = {}) {
  return {
    state: value.state || "needs_data",
    reasonCode: value.reasonCode || "network_target_unknown",
    reason: value.reason || "Network target evidence is unavailable.",
    normalizedUrl: value.normalizedUrl || null,
    resolvedAddresses: Array.isArray(value.resolvedAddresses)
      ? value.resolvedAddresses.map((item) => ({ address: item.address || null, family: item.family || null, classification: item.classification || null })).slice(0, 16)
      : []
  };
}

function sanitizeBrowserNetworkRecord(value = {}) {
  const record = value && typeof value === "object" ? { ...value } : {};
  delete record.identityUrl;
  if (record.url) {
    const redacted = redactEvidenceUrl(record.url);
    record.url = redacted.url;
    record.urlHash = redacted.urlHash;
  }
  return record;
}

function redactEvidenceUrl(value) {
  const source = String(value || "");
  const urlHash = sha256(source);
  try {
    const parsed = new URL(source);
    if (["http:", "https:"].includes(parsed.protocol)) {
      parsed.username = "";
      parsed.password = "";
      parsed.search = "";
      parsed.hash = "";
      return { url: parsed.href.slice(0, 2_000), urlHash };
    }
    return { url: `${parsed.protocol}[redacted]`, urlHash };
  } catch (_error) {
    return { url: "invalid:[redacted]", urlHash };
  }
}

function buildRawRenderedComparison(rawPage = {}, renderEvidence = {}) {
  return buildTruthComparison(rawPage, renderEvidence);
}

function extractDomSnapshot(dom, baseUrl) {
  const structuralDom = stripInertMarkup(dom);
  const canonical = absoluteUrl(extractLink(structuralDom, "canonical"), baseUrl);
  const links = extractLinksLocal(structuralDom, baseUrl);
  return {
    title: extractTitle(structuralDom),
    description: extractMeta(structuralDom, "description"),
    canonical,
    canonicalCount: countRelLinks(structuralDom, "canonical"),
    robots: extractMeta(structuralDom, "robots") || extractMeta(structuralDom, "googlebot"),
    h1: extractH1(structuralDom),
    h1Count: countTags(structuralDom, "h1"),
    headingCount: countHeadings(structuralDom),
    wordCount: visibleWordCount(dom),
    linkCount: links.length,
    links,
    linkDetails: extractLinkDetailsLocal(structuralDom, baseUrl),
    imageCount: countTags(structuralDom, "img"),
    missingAlt: countImagesMissingAlt(structuralDom),
    schemaCount: jsonLdEvidence(dom).total,
    invalidSchemaCount: jsonLdEvidence(dom).invalid,
    schemaTypes: jsonLdEvidence(dom).types,
    hreflangs: extractHreflangsLocal(structuralDom, baseUrl),
    mixedContentCount: countMixedContentLocal(structuralDom, baseUrl),
    contentCharacterCount: visibleText(dom).length,
    contentFingerprint: sha256(normalizeVisibleText(visibleText(dom))),
    parserContract: "shared_html_observation_v1"
  };
}

function stripInertMarkup(html) {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template>/gi, " ");
}

function emptyRenderEvidence({ requestedUrl, startedAt, timeoutMs, settleTimeMs, executable }) {
  return {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl,
    finalUrl: null,
    captureState: "unavailable",
    browser: {
      name: null,
      version: null,
      executable: executable || null
    },
    startedAt,
    completedAt: null,
    timeoutMs,
    settleTimeMs,
    renderedDomHash: null,
    renderedDomBytes: null,
    snapshot: null,
    consoleErrors: null,
    pageErrors: null,
    criticalResourceFailures: null,
    blockedRequestCount: null,
    policyBlockedRequestCount: null,
    needsDataRequestCount: null,
    blockedRequests: null,
    requestEnforcementFailures: null,
    attachedTargetTypes: null,
    targetSetupFailures: null,
    diagnostics: null,
    mainDocumentResponse: null,
    subframeDocumentFailureCount: null,
    processExit: null,
    profileCleanup: { state: "not_created", path: null, reason: null },
    navigationUrlObserved: false,
    failureCode: null,
    failureReason: null,
    observedScope: null,
    networkEnforcementState: "needs_data",
    networkEnforcementBoundary: "No browser request coverage was observed for this unavailable capture.",
    inferenceBoundary: renderInferenceBoundary("unavailable")
  };
}

function finishUnavailable(base, failureCode, failureReason, deps) {
  return {
    ...base,
    captureState: "unavailable",
    completedAt: nowIso(deps),
    failureCode,
    failureReason: String(failureReason || "Rendered evidence is unavailable."),
    inferenceBoundary: renderInferenceBoundary("unavailable")
  };
}

function isBrowserInternalUrl(value) {
  const text = String(value || "").trim().toLowerCase();
  return text.startsWith("chrome-error://") || text.startsWith("chrome://") || text.startsWith("about:") || text.startsWith("data:");
}

function sanitizeMainDocumentResponse(value = {}) {
  return {
    url: normalizeAbsoluteUrl(value.url) || null,
    urlHash: /^[a-f0-9]{64}$/i.test(String(value.urlHash || "")) ? String(value.urlHash).toLowerCase() : null,
    loaderIdHash: /^[a-f0-9]{64}$/i.test(String(value.loaderIdHash || "")) ? String(value.loaderIdHash).toLowerCase() : null,
    frameIdHash: /^[a-f0-9]{64}$/i.test(String(value.frameIdHash || "")) ? String(value.frameIdHash).toLowerCase() : null,
    status: Number.isFinite(value.status) ? value.status : null,
    mimeType: String(value.mimeType || "").slice(0, 200) || null
  };
}

function resolveBrowserExecutable(input = {}, deps = {}) {
  // The HTTP request is untrusted. Only an injected verifier dependency may
  // select a custom executable; production uses the server environment or the
  // fixed local allowlist.
  const candidates = [
    deps.browserExecutable,
    process.env.SEO_COPILOT_CHROME_PATH,
    ...DEFAULT_BROWSER_CANDIDATES
  ].map((item) => String(item || "").trim()).filter(Boolean);
  return candidates.find((candidate) => exists(deps, candidate)) || candidates[0] || "";
}

function readBrowserIdentity(executable, deps = {}) {
  if (deps.browserIdentity) return { ...deps.browserIdentity, executable };
  try {
    const output = execFileSync(executable, ["--version"], { encoding: "utf8", timeout: 5_000 }).trim();
    const match = output.match(/^(.+?)\s+(\d+(?:\.\d+)+)/);
    return { name: match ? match[1] : output || null, version: match ? match[2] : null, executable };
  } catch (_error) {
    return { name: null, version: null, executable };
  }
}

function parseBrowserDiagnostics(stderr) {
  const lines = String(stderr || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const consoleErrors = [];
  const pageErrors = [];
  const navigationErrors = [];
  lines.forEach((line) => {
    const consoleMatch = line.match(/INFO:CONSOLE:\d+\]\s+"([\s\S]*?)"(?:, source: (.*))?$/i);
    if (consoleMatch && /\b(?:Uncaught|Error|TypeError|ReferenceError|SyntaxError)\b/i.test(consoleMatch[1])) {
      const item = { message: consoleMatch[1].slice(0, 2_000), source: String(consoleMatch[2] || "").slice(0, 1_000) || null };
      consoleErrors.push(item);
      pageErrors.push(item);
    }
    if (/ERR_(?:NAME_NOT_RESOLVED|CONNECTION|TIMED_OUT|ABORTED|CERT|INVALID_URL|HTTP_RESPONSE_CODE_FAILURE)/i.test(line)) {
      navigationErrors.push(line.slice(0, 2_000));
    }
  });
  return {
    consoleErrors: uniqueObjects(consoleErrors),
    pageErrors: uniqueObjects(pageErrors),
    navigationErrors: [...new Set(navigationErrors)],
    diagnostics: [...new Set([...navigationErrors, ...pageErrors.map((item) => item.message)])].slice(0, 20),
    summary: navigationErrors[0] || pageErrors[0]?.message || ""
  };
}

function extractLink(html, rel) {
  const tags = String(html || "").match(/<link\b[^>]*>/gi) || [];
  const target = tags.find((tag) => attribute(tag, "rel").split(/\s+/).some((token) => token.toLowerCase() === String(rel).toLowerCase()));
  return target ? attribute(target, "href") : "";
}

function countRelLinks(html, rel) {
  return (String(html || "").match(/<link\b[^>]*>/gi) || []).filter((tag) => attribute(tag, "rel").split(/\s+/).some((token) => token.toLowerCase() === String(rel).toLowerCase())).length;
}

function extractH1(html) {
  const match = String(html || "").match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  return match ? cleanText(match[1]) : "";
}

function countHeadings(html) {
  return (String(html || "").match(/<h[1-6]\b/gi) || []).length;
}

function countTags(html, tag) {
  return (String(html || "").match(new RegExp(`<${escapeRegExp(tag)}\\b`, "gi")) || []).length;
}

function extractTitle(html) {
  const match = String(html || "").match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? cleanText(match[1]) : "";
}

function extractMeta(html, name) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  const target = tags.find((tag) => [attribute(tag, "name"), attribute(tag, "property")].some((value) => value.toLowerCase() === String(name).toLowerCase()));
  return target ? attribute(target, "content") : "";
}

function visibleWordCount(html) {
  return visibleText(html).match(/[A-Za-z0-9\u4e00-\u9fff]+/g)?.length || 0;
}

function extractLinksLocal(html, baseUrl) {
  return [...new Set((String(html || "").match(/<a\b[^>]*>/gi) || [])
    .map((tag) => absoluteUrl(attribute(tag, "href"), baseUrl))
    .filter(Boolean))].sort();
}

function extractLinkDetailsLocal(html, baseUrl) {
  return [...String(html || "").matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)]
    .map((match) => {
      const rel = attribute(match[1], "rel");
      const tokens = rel.toLowerCase().split(/\s+/).filter(Boolean);
      return {
        sourceUrl: baseUrl,
        targetUrl: absoluteUrl(attribute(match[1], "href"), baseUrl),
        href: attribute(match[1], "href"),
        anchor: cleanText(match[2]),
        rel,
        nofollow: tokens.includes("nofollow"),
        sponsored: tokens.includes("sponsored"),
        ugc: tokens.includes("ugc"),
        target: attribute(match[1], "target")
      };
    })
    .filter((item) => item.targetUrl);
}

function extractHreflangsLocal(html, baseUrl) {
  return (String(html || "").match(/<link\b[^>]*>/gi) || [])
    .filter((tag) => attribute(tag, "rel").toLowerCase().split(/\s+/).includes("alternate") && attribute(tag, "hreflang"))
    .map((tag) => ({ lang: attribute(tag, "hreflang"), href: absoluteUrl(attribute(tag, "href"), baseUrl) }))
    .filter((item) => item.href);
}

function jsonLdEvidence(html) {
  const blocks = [...String(html || "").matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  let invalid = 0;
  const types = [];
  blocks.forEach((match) => {
    try {
      collectJsonLdTypes(JSON.parse(match[1]), types);
    } catch (_error) {
      invalid += 1;
    }
  });
  return { total: blocks.length, invalid, types: [...new Set(types)] };
}

function collectJsonLdTypes(value, types) {
  if (Array.isArray(value)) return value.forEach((item) => collectJsonLdTypes(item, types));
  if (!value || typeof value !== "object") return;
  const type = value["@type"];
  if (Array.isArray(type)) type.forEach((item) => types.push(String(item)));
  else if (type) types.push(String(type));
  if (Array.isArray(value["@graph"])) value["@graph"].forEach((item) => collectJsonLdTypes(item, types));
}

function countImagesMissingAlt(html) {
  return (String(html || "").match(/<img\b[^>]*>/gi) || []).filter((tag) => !/\balt\s*=/i.test(tag)).length;
}

function countMixedContentLocal(html, baseUrl) {
  if (!/^https:/i.test(baseUrl)) return 0;
  return [...String(html || "").matchAll(/\b(?:src|href)=["'](http:\/\/[^"']+)["']/gi)].length;
}

function visibleText(html) {
  const source = String(html || "");
  const bodyMatch = source.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  return cleanText(String(bodyMatch ? bodyMatch[1] : source)
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " "));
}

function cleanText(value) {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
}

function attribute(tag, name) {
  const match = String(tag || "").match(new RegExp(`(?:^|\\s)${escapeRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? decodeHtml(match[1] ?? match[2] ?? match[3] ?? "") : "";
}

function absoluteUrl(value, baseUrl) {
  if (!value) return "";
  try {
    const parsed = new URL(value, baseUrl);
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function normalizeAbsoluteUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    if (!/^https?:$/i.test(parsed.protocol) || parsed.username || parsed.password) return "";
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function normalizeComparableUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    if ((parsed.protocol === "https:" && parsed.port === "443") || (parsed.protocol === "http:" && parsed.port === "80")) parsed.port = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function sameObservedDocumentUrl(left, right) {
  const normalizedLeft = normalizeComparableUrl(left);
  const normalizedRight = normalizeComparableUrl(right);
  return Boolean(normalizedLeft && normalizedRight && normalizedLeft === normalizedRight);
}

function isAuditableHtmlMimeType(value) {
  const mimeType = String(value || "").split(";", 1)[0].trim().toLowerCase();
  return mimeType === "text/html" || mimeType === "application/xhtml+xml";
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function exists(deps, path) {
  return typeof deps.exists === "function" ? deps.exists(path) : existsSync(path);
}

function makeProfileDir(deps = {}) {
  if (typeof deps.makeProfileDir === "function") return deps.makeProfileDir();
  return mkdtempSync(join(tmpdir(), "seo-copilot-render-"));
}

function cleanupProfile(path, deps = {}) {
  if (!path) return { state: "not_created", path: null, reason: null };
  try {
    const injectedCleanup = typeof deps.cleanupProfile === "function";
    if (injectedCleanup) {
      const result = deps.cleanupProfile(path);
      if (result === false) return { state: "failed", path, reason: "Injected Chrome profile cleanup reported failure." };
      // A verifier-owned virtual profile need not exist on disk. Returning
      // without an explicit false is its cleanup receipt.
      if (typeof deps.makeProfileDir === "function") return { state: "removed", path, reason: null };
    } else rmSync(path, { recursive: true, force: true });
    if (exists(deps, path)) {
      return { state: "failed", path, reason: "Chrome profile still exists after cleanup." };
    }
    return { state: "removed", path, reason: null };
  } catch (error) {
    return { state: "failed", path, reason: sanitizeError(error) };
  }
}

function isTimeoutError(error) {
  return Boolean(error && (error.killed || error.code === "ETIMEDOUT" || error.signal === "SIGKILL") && /timed out|timeout|ETIMEDOUT/i.test(`${error.message || ""} ${error.code || ""}`));
}

function sanitizeError(error) {
  return String(error && (error.stderr || error.message) || error || "Browser rendering failed.").replace(/\s+/g, " ").slice(0, 2_000);
}

function observedNumber(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function isMissing(value) {
  return value == null || value === "";
}

function normalizeVisibleText(value) {
  return String(value || "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function normalizeProcessExit(value) {
  if (!value || typeof value !== "object") {
    return {
      clean: null,
      exitCode: null,
      signal: null,
      terminatedAfterCapture: null,
      closeObserved: null,
      terminationStage: null,
      sigtermSent: null,
      sigkillSent: null
    };
  }
  return {
    clean: typeof value.clean === "boolean" ? value.clean : null,
    exitCode: Number.isInteger(value.exitCode) ? value.exitCode : null,
    signal: value.signal ? String(value.signal) : null,
    terminatedAfterCapture: typeof value.terminatedAfterCapture === "boolean" ? value.terminatedAfterCapture : null,
    closeObserved: typeof value.closeObserved === "boolean" ? value.closeObserved : null,
    terminationStage: value.terminationStage ? String(value.terminationStage) : null,
    sigtermSent: typeof value.sigtermSent === "boolean" ? value.sigtermSent : null,
    sigkillSent: typeof value.sigkillSent === "boolean" ? value.sigkillSent : null
  };
}

function byteLength(value) {
  return Buffer.byteLength(String(value || ""));
}

function uniqueObjects(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  return Number.isInteger(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function nowIso(deps = {}) {
  return typeof deps.now === "function" ? deps.now() : new Date().toISOString();
}

function display(value) {
  return value == null || value === "" ? "unknown" : String(value);
}

export {
  DEFAULT_BROWSER_CANDIDATES,
  buildRawRenderedComparison,
  extractDomSnapshot,
  parseBrowserDiagnostics,
  renderPageWithJavaScript,
  resolveBrowserExecutable
};

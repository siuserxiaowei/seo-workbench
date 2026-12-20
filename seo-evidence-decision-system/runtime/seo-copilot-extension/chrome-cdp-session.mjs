import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { evaluateNetworkTargetWithServerPolicy } from "./network-target-policy.mjs";

async function captureWithChromeCdp(input = {}) {
  const executable = String(input.executable || "").trim();
  const profileDir = String(input.profileDir || "").trim();
  const url = String(input.url || "").trim();
  const timeoutMs = Number(input.timeoutMs || 20_000);
  const settleTimeMs = Number(input.settleTimeMs || 3_000);
  const deadline = Date.now() + timeoutMs;
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-domain-reliability",
    "--disable-sync",
    "--disable-extensions",
    `--user-data-dir=${profileDir}`,
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    "about:blank"
  ];
  let child;
  try {
    child = spawn(executable, args, { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NO_PROXY: process.env.NO_PROXY || "127.0.0.1,localhost" } });
  } catch (error) {
    throw browserLaunchError(error);
  }
  const lifecycle = createChromeChildLifecycle(child);
  let stderr = "";
  child.stderr?.on("data", (chunk) => { if (stderr.length < 5 * 1024 * 1024) stderr += chunk.toString(); });
  let client = null;
  try {
    await waitForChromeSpawn(lifecycle, remainingMs(deadline));
    const debuggerInfo = await waitForDebugger(profileDir, remainingMs(deadline), lifecycle);
    const targets = await fetchJson(`http://127.0.0.1:${debuggerInfo.port}/json/list`, remainingMs(deadline));
    const target = targets.find((item) => item.type === "page" && item.url === "about:blank") || targets.find((item) => item.type === "page");
    if (!target || !target.webSocketDebuggerUrl) throw typedError("devtools_target_unavailable", "Chrome did not expose a page target.");
    client = createCdpClient(target.webSocketDebuggerUrl, () => remainingMs(deadline));
    await client.open();
    const consoleErrors = [];
    const pageErrors = [];
    const loadingFailures = [];
    const criticalResourceFailures = [];
    const documentResponses = new Map();
    const requests = new Map();
    const blockedRequests = [];
    const requestEnforcementFailures = [];
    const pausedRequests = new Set();
    const interceptionActivity = createInterceptionActivity();
    const attachedTargetTypes = new Set(["page"]);
    const sessionTargetTypes = new Map();
    const targetSetupPending = new Set();
    const targetSetupFailures = [];
    const requestClient = client;
    // Register interception before Fetch.enable so no surfaced request can
    // pause in the enable/listener gap.
    client.on("Fetch.requestPaused", async (params, envelope) => {
      const envelopeSessionId = envelope.sessionId;
      const requestKey = cdpRequestKey(envelopeSessionId, params.requestId);
      markInterceptionActivity(interceptionActivity);
      pausedRequests.add(requestKey);
      const requestUrl = String(params.request?.url || "");
      let policy;
      try {
        policy = await validateBrowserRequestWithinBudget(requestUrl, input.networkPolicy, deadline);
      } catch (_error) {
        policy = { state: "needs_data", allowed: false, reasonCode: "network_policy_error", reason: "Browser request policy could not establish an allowed target." };
      }
      try {
        if (!policy.allowed) {
          let enforcementState = "unknown";
          try {
            await requestClient.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "BlockedByClient" }, 1_000, envelopeSessionId);
            enforcementState = "fail_acknowledged";
          } catch (_error) {
            requestEnforcementFailures.push(browserRequestRecord(requestUrl, params, {
              policyState: policy.state || "needs_data",
              enforcementState: "unknown",
              reasonCode: "fail_request_ack_unconfirmed",
              reason: "Chrome did not confirm the request-failure command."
            }, envelopeSessionId));
          }
          blockedRequests.push(browserRequestRecord(requestUrl, params, {
            policyState: policy.state || "needs_data",
            enforcementState,
            reasonCode: policy.reasonCode,
            reason: policy.reason
          }, envelopeSessionId));
          return;
        }
        try {
          await requestClient.send("Fetch.continueRequest", { requestId: params.requestId }, 1_000, envelopeSessionId);
        } catch (_error) {
          requestEnforcementFailures.push(browserRequestRecord(requestUrl, params, {
            policyState: "allow",
            enforcementState: "unknown",
            reasonCode: "continue_request_ack_unconfirmed",
            reason: "Chrome did not confirm the request-continuation command."
          }, envelopeSessionId));
          await requestClient.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "BlockedByClient" }, 1_000, envelopeSessionId).catch(() => {});
        }
      } finally {
        pausedRequests.delete(requestKey);
        markInterceptionActivity(interceptionActivity);
      }
    });
    client.on("Target.attachedToTarget", (params, envelope) => {
      // `params.sessionId` is the newly attached child. The CDP message
      // envelope identifies its parent and must never overwrite the child ID.
      const childSessionId = params.sessionId || null;
      const targetType = String(params.targetInfo?.type || "unknown");
      if (!childSessionId) return;
      sessionTargetTypes.set(childSessionId, targetType);
      attachedTargetTypes.add(targetType);
      markInterceptionActivity(interceptionActivity);
      let setupPromise;
      setupPromise = setupAttachedTarget(client, { ...params, parentSessionId: envelope.sessionId })
        .then((receipt) => {
          if (!receipt.ok) targetSetupFailures.push(receipt);
        })
        .finally(() => {
          targetSetupPending.delete(setupPromise);
          markInterceptionActivity(interceptionActivity);
        });
      targetSetupPending.add(setupPromise);
      return setupPromise;
    });
    client.on("Runtime.exceptionThrown", (params, envelope) => {
      pageErrors.push(runtimeErrorRecord(params, envelope.sessionId, sessionTargetTypes));
    });
    client.on("Runtime.consoleAPICalled", (params, envelope) => {
      if (!['error', 'assert'].includes(params.type)) return;
      consoleErrors.push({
        message: params.args?.map((item) => item.value ?? item.description ?? item.type).join(" ").slice(0, 2_000) || "console error",
        source: redactDiagnosticUrl(params.stackTrace?.callFrames?.[0]?.url),
        sessionScope: envelope.sessionId ? "attached_target" : "root_target",
        targetType: envelope.sessionId ? sessionTargetTypes.get(envelope.sessionId) || "unknown" : "page"
      });
    });
    client.on("Network.loadingFailed", (params, envelope) => {
      const requestKey = cdpRequestKey(envelope.sessionId, params.requestId);
      const request = requests.get(requestKey) || null;
      const failure = {
        sessionId: envelope.sessionId,
        requestId: params.requestId || null,
        loaderId: params.loaderId || request?.loaderId || null,
        frameId: params.frameId || request?.frameId || null,
        type: params.type || request?.type || null,
        identityUrl: request?.identityUrl || null,
        url: request?.url || null,
        errorText: params.errorText || "Document loading failed",
        canceled: params.canceled === true
      };
      if (params.type === "Document") loadingFailures.push(failure);
      else if (isCriticalResourceType(params.type) && params.canceled !== true) criticalResourceFailures.push({ ...failure, failureKind: "network_failure" });
    });
    client.on("Network.requestWillBeSent", (params, envelope) => {
      const identityUrl = observedDocumentIdentityUrl(params.request?.url);
      requests.set(cdpRequestKey(envelope.sessionId, params.requestId), {
        sessionId: envelope.sessionId,
        requestId: params.requestId || null,
        loaderId: params.loaderId || null,
        identityUrl,
        url: redactDiagnosticUrl(params.request?.url),
        type: params.type || null,
        frameId: params.frameId || null
      });
    });
    client.on("Network.responseReceived", (params, envelope) => {
      const requestKey = cdpRequestKey(envelope.sessionId, params.requestId);
      const request = requests.get(requestKey) || null;
      const identityUrl = observedDocumentIdentityUrl(params.response?.url) || request?.identityUrl || null;
      const response = {
        sessionId: envelope.sessionId,
        requestId: params.requestId || null,
        loaderId: params.loaderId || request?.loaderId || null,
        frameId: params.frameId || request?.frameId || null,
        type: params.type || request?.type || null,
        identityUrl,
        // Main-document identity retains query and trailing-slash semantics.
        // Subresource diagnostics remain redacted below.
        url: (params.type || request?.type) === "Document" ? identityUrl : redactDiagnosticUrl(params.response?.url),
        status: Number.isFinite(params.response?.status) ? params.response.status : null,
        mimeType: params.response?.mimeType || null
      };
      if (params.type === "Document") documentResponses.set(requestKey, response);
      else if (isCriticalResourceType(params.type) && response.status != null && response.status >= 400) {
        criticalResourceFailures.push({ ...response, failureKind: "http_error" });
      }
    });
    // Error and network listeners must exist before auto-attach can resume a
    // child target or root navigation can emit its first event.
    await client.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    await Promise.all([
      client.send("Page.enable"),
      client.send("DOM.enable"),
      client.send("Runtime.enable"),
      client.send("Network.enable")
    ]);
    await client.send("Page.setLifecycleEventsEnabled", { enabled: true });
    await client.send("Network.setCacheDisabled", { cacheDisabled: true });
    await client.send("Network.setBypassServiceWorker", { bypass: true });
    await client.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
    const frameTree = await client.send("Page.getFrameTree");
    let mainFrameId = frameTree.frameTree?.frame?.id || null;
    const loadEvent = client.waitFor("Page.loadEventFired", undefined, null);
    const navigation = await client.send("Page.navigate", { url });
    if (navigation.errorText) {
      const blockedDocument = [...blockedRequests].reverse().find((item) => item.resourceType === "Document") || null;
      if (blockedDocument) {
        const error = typedError(
          blockedDocument.state === "needs_data" ? "network_target_needs_data" : "network_target_blocked",
          `${blockedDocument.reasonCode || "network_target_rejected"}: ${blockedDocument.reason || navigation.errorText}`
        );
        error.networkPolicy = {
          state: blockedDocument.state || "needs_data",
          allowed: false,
          reasonCode: blockedDocument.reasonCode || "network_target_rejected",
          reason: blockedDocument.reason || "The browser document target was not allowed.",
          normalizedUrl: blockedDocument.url || null
        };
        throw error;
      }
      throw typedError("navigation_failed", navigation.errorText);
    }
    mainFrameId = navigation.frameId || mainFrameId;
    await loadEvent;
    if (settleTimeMs > 0) await delayWithinBudget(settleTimeMs, deadline);
    const captured = await captureStableDomReceipt(client, {
      targetSetupPending,
      pausedRequests,
      interceptionActivity,
      deadline
    });
    mainFrameId = captured.mainFrame.frameId || mainFrameId;
    const mainDocumentResponse = selectFinalMainDocumentRecord([...documentResponses.values()], captured.mainFrame);
    const mainDocumentFailure = selectFinalMainDocumentRecord(loadingFailures, captured.mainFrame, mainDocumentResponse?.requestId || null);
    await client.close();
    client = null;
    const processExit = await terminateChromeChild(lifecycle);
    return {
      dom: captured.dom,
      finalUrl: captured.mainFrame.url || null,
      readyState: captured.readyState,
      consoleErrors: unique(consoleErrors),
      pageErrors: unique(pageErrors),
      loadingFailures: mainDocumentFailure ? unique([mainDocumentFailure]) : [],
      subframeDocumentFailures: unique(loadingFailures.filter((item) => item !== mainDocumentFailure)),
      blockedRequests: unique(blockedRequests),
      requestEnforcementFailures: unique(requestEnforcementFailures),
      attachedTargetTypes: [...attachedTargetTypes].sort(),
      targetSetupFailures: unique(targetSetupFailures),
      criticalResourceFailures: unique(criticalResourceFailures),
      mainDocumentResponse: mainDocumentResponse ? {
        url: mainDocumentResponse.identityUrl || mainDocumentResponse.url || null,
        status: mainDocumentResponse.status,
        mimeType: mainDocumentResponse.mimeType,
        urlHash: sha256(mainDocumentResponse.identityUrl || mainDocumentResponse.url || ""),
        loaderIdHash: sha256(mainDocumentResponse.loaderId || ""),
        frameIdHash: sha256(mainDocumentResponse.frameId || "")
      } : null,
      processExit,
      stderr
    };
  } finally {
    if (client) await client.close().catch(() => {});
    if (!lifecycle.closeObserved) await terminateChromeChild(lifecycle);
  }
}

function createCdpClient(url, getTimeoutMs) {
  const listeners = new Map();
  const pending = new Map();
  const waiters = new Set();
  const lifecycleByFrameLoader = new Map();
  let sequence = 0;
  let socket;
  return {
    open() {
      return new Promise((resolve, reject) => {
        let settled = false;
        let handshakeTimeout;
        const finish = (callback, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(handshakeTimeout);
          callback(value);
        };
        socket = new WebSocket(url);
        handshakeTimeout = setTimeout(() => {
          try { socket.close(); } catch (_error) {}
          finish(reject, typedError("devtools_websocket_failed", "Chrome DevTools WebSocket handshake exceeded the capture budget."));
        }, Math.max(1, getTimeoutMs()));
        socket.addEventListener("open", () => finish(resolve), { once: true });
        socket.addEventListener("error", () => finish(reject, typedError("devtools_websocket_failed", "Chrome DevTools WebSocket failed.")), { once: true });
        socket.addEventListener("close", () => {
          const error = typedError("devtools_websocket_failed", "Chrome DevTools WebSocket closed before pending commands completed.");
          finish(reject, error);
          for (const record of pending.values()) {
            clearTimeout(record.timer);
            record.reject(error);
          }
          pending.clear();
        });
        socket.addEventListener("message", (event) => {
          let message;
          try { message = JSON.parse(String(event.data || "")); } catch (_error) { return; }
          if (message.id && pending.has(message.id)) {
            const record = pending.get(message.id);
            pending.delete(message.id);
            clearTimeout(record.timer);
            if (message.error) record.reject(typedError("devtools_command_failed", `${record.method}: ${message.error.message || "unknown CDP error"}`));
            else record.resolve(message.result || {});
            return;
          }
          const envelope = Object.freeze({ method: message.method, sessionId: message.sessionId || null });
          if (message.method === "Page.lifecycleEvent" && !envelope.sessionId) {
            const frameId = message.params?.frameId || null;
            const loaderId = message.params?.loaderId || null;
            const name = message.params?.name || null;
            if (frameId && loaderId && name) {
              const key = frameLoaderKey(frameId, loaderId);
              const events = lifecycleByFrameLoader.get(key) || new Set();
              events.add(name);
              lifecycleByFrameLoader.set(key, events);
            }
          }
          dispatchCdpEvent(listeners, message, envelope);
        });
      });
    },
    on(method, listener) {
      const rows = listeners.get(method) || [];
      rows.push(listener);
      listeners.set(method, rows);
    },
    lifecycleFor(frameId, loaderId) {
      return lifecycleByFrameLoader.get(frameLoaderKey(frameId, loaderId)) || null;
    },
    send(method, params = {}, timeoutMs, sessionId = null) {
      let effectiveTimeout;
      try {
        effectiveTimeout = timeoutMs == null ? getTimeoutMs() : timeoutMs;
      } catch (error) {
        return Promise.reject(error);
      }
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(typedError("devtools_timeout", `${method} exceeded ${effectiveTimeout} ms.`));
        }, effectiveTimeout);
        pending.set(id, { resolve, reject, timer, method });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    },
    waitFor(method, timeoutMs, sessionId = null) {
      let effectiveTimeout;
      try {
        effectiveTimeout = timeoutMs == null ? getTimeoutMs() : timeoutMs;
      } catch (error) {
        return Promise.reject(error);
      }
      return new Promise((resolve, reject) => {
        let settled = false;
        const waiter = { timer: null, cancel: null };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          waiters.delete(waiter);
          reject(typedError("navigation_timeout", `${method} exceeded ${effectiveTimeout} ms.`));
        }, effectiveTimeout);
        waiter.timer = timer;
        waiter.cancel = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          waiters.delete(waiter);
          resolve(null);
        };
        waiters.add(waiter);
        this.on(method, (params, envelope) => {
          if (settled) return;
          if ((envelope.sessionId || null) !== (sessionId || null)) return;
          settled = true;
          clearTimeout(timer);
          waiters.delete(waiter);
          resolve(params);
        });
      });
    },
    close() {
      for (const waiter of [...waiters]) waiter.cancel();
      listeners.clear();
      lifecycleByFrameLoader.clear();
      for (const record of pending.values()) {
        clearTimeout(record.timer);
        // Commands triggered by asynchronous event handlers are deliberately
        // detached; clearing their timer is enough once the socket is closed.
      }
      pending.clear();
      if (!socket || socket.readyState === WebSocket.CLOSED) return Promise.resolve();
      return new Promise((resolve) => {
        const timer = setTimeout(resolve, 250);
        socket.addEventListener("close", () => { clearTimeout(timer); resolve(); }, { once: true });
        socket.close();
      });
    }
  };
}

function dispatchCdpEvent(listeners, message, preparedEnvelope = null) {
  const envelope = preparedEnvelope || Object.freeze({ method: message?.method || null, sessionId: message?.sessionId || null });
  for (const listener of listeners.get(message?.method) || []) {
    try {
      // Event parameters and the flat-session routing envelope are two
      // different protocol namespaces. In particular,
      // Target.attachedToTarget.params.sessionId identifies the new child
      // while message.sessionId identifies its parent.
      const outcome = listener(message?.params || {}, envelope);
      if (outcome && typeof outcome.catch === "function") outcome.catch(() => {});
    } catch (_error) {
      // Event handlers record bounded evidence and must not become an
      // unhandled rejection after the capture has already completed.
    }
  }
}

async function validateBrowserRequest(url, policy = {}) {
  const value = String(url || "");
  if (/^about:(?:blank|srcdoc)$/i.test(value) || /^(?:data|blob):/i.test(value)) {
    return { state: "allow", allowed: true, reasonCode: "browser_non_network_url" };
  }
  if (policy && policy.enabled === false) return { state: "allow", allowed: true, reasonCode: "injected_transport_policy" };
  return evaluateNetworkTargetWithServerPolicy({ url, allowPrivateNetwork: policy.allowPrivateNetwork === true }, {
    resolver: policy.resolver,
    testMode: policy.testMode === true,
    allowedPrivateHosts: policy.allowedPrivateHosts
  });
}

async function setupAttachedTarget(client, params = {}) {
  const sessionId = params.sessionId || null;
  const targetType = String(params.targetInfo?.type || "unknown");
  if (!sessionId) return { ok: false, targetType, sessionId: null, reasonCode: "attached_session_missing", reason: "Chrome attached a target without a session identifier." };
  try {
    await client.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, 2_000, sessionId);
    await client.send("Runtime.enable", {}, 2_000, sessionId);
    await client.send("Network.enable", {}, 2_000, sessionId);
    await client.send("Network.setCacheDisabled", { cacheDisabled: true }, 2_000, sessionId);
    await client.send("Network.setBypassServiceWorker", { bypass: true }, 2_000, sessionId);
    await client.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] }, 2_000, sessionId);
  } catch (error) {
    return {
      ok: false,
      targetType,
      sessionId,
      reasonCode: "attached_target_interception_setup_failed",
      reason: "Chrome did not confirm Runtime and request interception setup for an attached target.",
      failedCommand: cdpCommandFromError(error)
    };
  }
  try {
    await client.send("Runtime.runIfWaitingForDebugger", {}, 2_000, sessionId);
    return { ok: true, targetType, sessionId };
  } catch (_error) {
    return {
      ok: false,
      targetType,
      sessionId,
      reasonCode: "attached_target_resume_failed",
      reason: "Chrome did not confirm the attached target resumed after Runtime and interception setup."
    };
  }
}

function cdpCommandFromError(error) {
  const match = String(error?.message || "").match(/^([A-Za-z]+\.[A-Za-z]+):/);
  return match ? match[1] : null;
}

async function validateBrowserRequestWithinBudget(url, policy, deadline) {
  const budget = Math.min(5_000, remainingMs(deadline));
  let timer;
  try {
    return await Promise.race([
      validateBrowserRequest(url, policy),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({
          state: "needs_data",
          allowed: false,
          reasonCode: "network_policy_timeout",
          reason: `Browser request policy did not complete within ${budget} ms.`
        }), budget);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function createInterceptionActivity() {
  return { generation: 0, lastActivityAt: Date.now() };
}

function markInterceptionActivity(activity) {
  activity.generation += 1;
  activity.lastActivityAt = Date.now();
}

async function waitForBrowserInterception(targetSetupPending, pausedRequests, activity, deadline, quietMs = 50) {
  while (true) {
    remainingMs(deadline);
    if (targetSetupPending.size || pausedRequests.size) {
      if (targetSetupPending.size) await Promise.race([...targetSetupPending, delay(10)]);
      else await delay(10);
      continue;
    }
    const quietFor = Date.now() - activity.lastActivityAt;
    if (quietFor >= quietMs) return activity.generation;
    await delay(Math.min(10, quietMs - quietFor));
  }
}

async function captureStableDomReceipt(client, options = {}) {
  const { targetSetupPending, pausedRequests, interceptionActivity, deadline } = options;
  const quietMs = nonnegativeTimeout(options.quietMs, 50);
  while (true) {
    const generationBefore = await waitForBrowserInterception(
      targetSetupPending,
      pausedRequests,
      interceptionActivity,
      deadline,
      quietMs
    );
    const before = await readMainFrameReceipt(client);
    const document = await client.send("DOM.getDocument", { depth: 0, pierce: false });
    const nodeId = document.root?.nodeId || null;
    if (!nodeId) throw typedError("rendered_dom_unavailable", "Chrome returned no DOM document node.");
    const outer = await client.send("DOM.getOuterHTML", { nodeId });
    const dom = typeof outer.outerHTML === "string" ? outer.outerHTML : "";
    if (!dom.trim()) throw typedError("rendered_dom_unavailable", "Chrome returned an empty DOM document.");

    // A request or attached target can appear while/after DOM serialization.
    // Drain again and accept only a receipt whose event generation and final
    // committed main-frame identity remained stable across both observations.
    const generationAfter = await waitForBrowserInterception(
      targetSetupPending,
      pausedRequests,
      interceptionActivity,
      deadline,
      quietMs
    );
    const after = await readMainFrameReceipt(client);
    if (
      generationBefore !== generationAfter ||
      generationAfter !== interceptionActivity.generation ||
      targetSetupPending.size ||
      pausedRequests.size ||
      !sameMainFrameReceipt(before, after)
    ) continue;
    return {
      dom,
      mainFrame: after,
      readyState: after.loadObserved ? "complete" : after.domContentLoadedObserved ? "interactive" : "loading"
    };
  }
}

async function readMainFrameReceipt(client) {
  const tree = await client.send("Page.getFrameTree");
  const frame = tree.frameTree?.frame || null;
  const frameId = frame?.id || null;
  const loaderId = frame?.loaderId || null;
  const url = observedDocumentIdentityUrl(frame?.url);
  if (!frameId || !loaderId || !url) {
    throw typedError("navigation_identity_unavailable", "Chrome did not expose a committed main-frame ID, loader ID, and URL.");
  }
  const lifecycle = typeof client.lifecycleFor === "function" ? client.lifecycleFor(frameId, loaderId) : null;
  return {
    frameId,
    loaderId,
    url,
    loadObserved: lifecycle?.has("load") === true,
    domContentLoadedObserved: lifecycle?.has("DOMContentLoaded") === true
  };
}

function sameMainFrameReceipt(left, right) {
  return Boolean(
    left?.frameId && left.frameId === right?.frameId &&
    left.loaderId && left.loaderId === right?.loaderId &&
    left.url && left.url === right?.url
  );
}

function selectFinalMainDocumentRecord(records, mainFrame, requiredRequestId = null) {
  const finalIdentity = observedDocumentIdentityUrl(mainFrame?.url);
  if (!mainFrame?.frameId || !mainFrame?.loaderId || !finalIdentity) return null;
  return [...records].reverse().find((record) =>
    !record.sessionId &&
    record.type === "Document" &&
    record.frameId === mainFrame.frameId &&
    record.loaderId === mainFrame.loaderId &&
    record.identityUrl === finalIdentity &&
    (!requiredRequestId || record.requestId === requiredRequestId)
  ) || null;
}

function observedDocumentIdentityUrl(value) {
  try {
    const parsed = new URL(String(value || ""));
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return null;
  }
}

function runtimeErrorRecord(params = {}, envelopeSessionId = null, sessionTargetTypes = new Map()) {
  return {
    message: String(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "Runtime exception").slice(0, 2_000),
    source: redactDiagnosticUrl(params.exceptionDetails?.url),
    sessionScope: envelopeSessionId ? "attached_target" : "root_target",
    targetType: envelopeSessionId ? sessionTargetTypes.get(envelopeSessionId) || "unknown" : "page"
  };
}

function cdpRequestKey(sessionId, requestId) {
  return `${sessionId || "root"}:${requestId || "unknown"}`;
}

function frameLoaderKey(frameId, loaderId) {
  return `${frameId || "unknown"}:${loaderId || "unknown"}`;
}

function sha256(value) {
  return createHash("sha256").update(String(value || "")).digest("hex");
}

function browserRequestRecord(requestUrl, params = {}, fields = {}, envelopeSessionId = null) {
  const redacted = redactObservedRequestUrl(requestUrl);
  return {
    url: redacted.url,
    urlHash: redacted.urlHash,
    resourceType: params.resourceType || null,
    sessionScope: envelopeSessionId ? "attached_target" : "root_target",
    ...fields,
    state: fields.policyState || "needs_data"
  };
}

function redactObservedRequestUrl(value) {
  const source = String(value || "");
  const urlHash = createHash("sha256").update(source).digest("hex");
  try {
    const parsed = new URL(source);
    if (["http:", "https:"].includes(parsed.protocol)) {
      parsed.username = "";
      parsed.password = "";
      parsed.search = "";
      parsed.hash = "";
      return { url: parsed.href.slice(0, 2_000), urlHash };
    }
    if (parsed.protocol === "about:" && ["blank", "srcdoc"].includes(parsed.pathname)) return { url: `about:${parsed.pathname}`, urlHash };
    return { url: `${parsed.protocol}[redacted]`, urlHash };
  } catch (_error) {
    return { url: "invalid:[redacted]", urlHash };
  }
}

function redactDiagnosticUrl(value) {
  if (!value) return null;
  return redactObservedRequestUrl(value).url;
}

function remainingMs(deadline) {
  const remaining = Math.floor(deadline - Date.now());
  if (remaining <= 0) throw typedError("navigation_timeout", "Browser rendering exhausted its total time budget.");
  return remaining;
}

async function delayWithinBudget(ms, deadline) {
  const remaining = remainingMs(deadline);
  if (ms > remaining) throw typedError("navigation_timeout", "Browser settle time exceeded the total render budget.");
  await delay(ms);
}

function createChromeChildLifecycle(child) {
  if (!child || typeof child.on !== "function" || typeof child.once !== "function") {
    throw new TypeError("A ChildProcess-compatible object is required.");
  }
  let resolveSpawn;
  let resolveError;
  let resolveClose;
  const lifecycle = {
    child,
    spawnObserved: Number.isInteger(child.pid) && child.pid > 0,
    processError: null,
    closeObserved: child.closed === true,
    closeInfo: child.closed === true ? currentCloseInfo(child) : null,
    terminationPromise: null,
    spawnPromise: new Promise((resolve) => { resolveSpawn = resolve; }),
    errorPromise: new Promise((resolve) => { resolveError = resolve; }),
    closePromise: new Promise((resolve) => { resolveClose = resolve; })
  };
  if (lifecycle.spawnObserved) resolveSpawn(true);
  if (lifecycle.closeObserved) resolveClose(lifecycle.closeInfo);
  child.once("spawn", () => {
    lifecycle.spawnObserved = true;
    resolveSpawn(true);
  });
  // An asynchronous spawn failure emits `error`; leaving it unhandled would
  // terminate the verifier or Workbench process before cleanup can run.
  child.on("error", (error) => {
    if (!lifecycle.processError) {
      lifecycle.processError = error instanceof Error ? error : new Error(String(error || "Unknown child-process error."));
      resolveError(lifecycle.processError);
    }
  });
  // Register close observation before any signal can be sent. This receipt is
  // the only proof accepted by the capture path that the process was reaped.
  child.once("close", (exitCode, signal) => {
    lifecycle.closeObserved = true;
    lifecycle.closeInfo = {
      exitCode: Number.isInteger(exitCode) ? exitCode : Number.isInteger(child.exitCode) ? child.exitCode : null,
      signal: signal ? String(signal) : child.signalCode ? String(child.signalCode) : null
    };
    resolveClose(lifecycle.closeInfo);
  });
  return lifecycle;
}

async function waitForChromeSpawn(lifecycle, timeoutMs) {
  if (lifecycle.processError) throw browserLaunchError(lifecycle.processError);
  if (lifecycle.spawnObserved) return true;
  if (lifecycle.closeObserved) throw browserClosedBeforeReadyError(lifecycle);
  const outcome = await raceWithTimeout([
    lifecycle.spawnPromise.then(() => ({ type: "spawn" })),
    lifecycle.errorPromise.then((error) => ({ type: "error", error })),
    lifecycle.closePromise.then(() => ({ type: "close" }))
  ], timeoutMs);
  if (!outcome) throw typedError("browser_launch_timeout", `Chrome did not report a successful spawn within ${timeoutMs} ms.`);
  if (outcome.type === "error") throw browserLaunchError(outcome.error);
  if (outcome.type === "close") throw browserClosedBeforeReadyError(lifecycle);
  return true;
}

function terminateChromeChild(lifecycle, options = {}) {
  if (!lifecycle) return Promise.resolve(emptyProcessExitRecord());
  if (lifecycle.terminationPromise) return lifecycle.terminationPromise;
  lifecycle.terminationPromise = terminateChromeChildOnce(lifecycle, options);
  return lifecycle.terminationPromise;
}

async function terminateChromeChildOnce(lifecycle, options = {}) {
  const termTimeoutMs = nonnegativeTimeout(options.termTimeoutMs, 750);
  const killTimeoutMs = nonnegativeTimeout(options.killTimeoutMs, 750);
  if (lifecycle.closeObserved) return processExitRecord(lifecycle, { terminationStage: "already_closed" });

  const termSent = sendSignal(lifecycle, "SIGTERM");
  if (await waitForClose(lifecycle, termTimeoutMs)) {
    return processExitRecord(lifecycle, { terminationStage: "sigterm", termSent });
  }

  const killSent = sendSignal(lifecycle, "SIGKILL");
  if (await waitForClose(lifecycle, killTimeoutMs)) {
    return processExitRecord(lifecycle, { terminationStage: "sigkill", termSent, killSent });
  }

  const error = typedError(
    "browser_shutdown_unconfirmed",
    `Chrome process${lifecycle.child?.pid ? ` ${lifecycle.child.pid}` : ""} did not emit close within ${termTimeoutMs} ms after SIGTERM and ${killTimeoutMs} ms after SIGKILL; captured DOM evidence was discarded.`
  );
  error.processExit = processExitRecord(lifecycle, { terminationStage: "unconfirmed", termSent, killSent });
  if (lifecycle.processError) error.cause = lifecycle.processError;
  throw error;
}

function sendSignal(lifecycle, signal) {
  if (lifecycle.closeObserved) return false;
  try {
    return lifecycle.child.kill(signal) === true;
  } catch (error) {
    if (!lifecycle.processError) lifecycle.processError = error instanceof Error ? error : new Error(String(error));
    return false;
  }
}

async function waitForClose(lifecycle, timeoutMs) {
  if (lifecycle.closeObserved) return true;
  const outcome = await raceWithTimeout([lifecycle.closePromise.then(() => true)], timeoutMs);
  return outcome === true && lifecycle.closeObserved;
}

function processExitRecord(lifecycle, details = {}) {
  const info = lifecycle.closeInfo || currentCloseInfo(lifecycle.child);
  const signal = info.signal;
  const closeObserved = lifecycle.closeObserved === true;
  const forceKillObserved = details.killSent === true || signal === "SIGKILL";
  return {
    clean: closeObserved ? forceKillObserved ? false : info.exitCode === 0 || signal === "SIGTERM" : null,
    exitCode: info.exitCode,
    signal,
    terminatedAfterCapture: details.termSent === true || details.killSent === true,
    closeObserved,
    terminationStage: details.terminationStage || null,
    sigtermSent: details.termSent === true,
    sigkillSent: details.killSent === true
  };
}

function currentCloseInfo(child) {
  return {
    exitCode: child && Number.isInteger(child.exitCode) ? child.exitCode : null,
    signal: child?.signalCode ? String(child.signalCode) : null
  };
}

function emptyProcessExitRecord() {
  return {
    clean: null,
    exitCode: null,
    signal: null,
    terminatedAfterCapture: null,
    closeObserved: false,
    terminationStage: null,
    sigtermSent: false,
    sigkillSent: false
  };
}

function nonnegativeTimeout(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

async function raceWithTimeout(promises, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      ...promises,
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), nonnegativeTimeout(timeoutMs, 0)); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function browserLaunchError(error) {
  return typedError("browser_launch_failed", `Chrome process could not be started: ${String(error?.message || error || "unknown launch error")}`);
}

function browserClosedBeforeReadyError(lifecycle) {
  const info = lifecycle.closeInfo || currentCloseInfo(lifecycle.child);
  const detail = info.exitCode != null ? `exit ${info.exitCode}` : info.signal ? `signal ${info.signal}` : "unknown exit state";
  return typedError("browser_launch_failed", `Chrome closed before DevTools became ready (${detail}).`);
}

function isCriticalResourceType(type) {
  return ["Script", "Stylesheet", "XHR", "Fetch"].includes(String(type || ""));
}

async function waitForDebugger(profileDir, timeoutMs, lifecycle) {
  const file = join(profileDir, "DevToolsActivePort");
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (lifecycle.processError) throw browserLaunchError(lifecycle.processError);
    if (lifecycle.closeObserved) throw browserClosedBeforeReadyError(lifecycle);
    if (existsSync(file)) {
      const [port, browserPath] = readFileSync(file, "utf8").trim().split(/\r?\n/);
      if (/^\d+$/.test(port)) return { port, browserPath };
    }
    const activity = await raceWithTimeout([
      lifecycle.errorPromise.then((error) => ({ type: "error", error })),
      lifecycle.closePromise.then(() => ({ type: "close" }))
    ], 50);
    if (activity?.type === "error") throw browserLaunchError(activity.error);
    if (activity?.type === "close") throw browserClosedBeforeReadyError(lifecycle);
  }
  throw typedError("browser_launch_timeout", `Chrome DevTools did not become ready within ${timeoutMs} ms.`);
}

async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw typedError("devtools_http_failed", `Chrome DevTools HTTP ${response.status}.`);
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

function typedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function unique(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export {
  captureWithChromeCdp,
  createChromeChildLifecycle,
  dispatchCdpEvent,
  processExitRecord,
  runtimeErrorRecord,
  selectFinalMainDocumentRecord,
  setupAttachedTarget,
  terminateChromeChild,
  waitForChromeSpawn
};

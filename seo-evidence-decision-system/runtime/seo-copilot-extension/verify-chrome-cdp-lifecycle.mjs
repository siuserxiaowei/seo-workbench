import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  captureWithChromeCdp,
  createChromeChildLifecycle,
  dispatchCdpEvent,
  runtimeErrorRecord,
  selectFinalMainDocumentRecord,
  setupAttachedTarget,
  terminateChromeChild,
  waitForChromeSpawn
} from "./chrome-cdp-session.mjs";

const checks = [];

class FakeChild extends EventEmitter {
  constructor({ pid = 48151, onKill } = {}) {
    super();
    this.pid = pid;
    this.exitCode = null;
    this.signalCode = null;
    this.closed = false;
    this.signals = [];
    this.onKill = onKill;
  }

  kill(signal) {
    this.signals.push(signal);
    return this.onKill ? this.onKill(signal, this) : true;
  }

  close(exitCode, signal) {
    this.exitCode = Number.isInteger(exitCode) ? exitCode : null;
    this.signalCode = signal || null;
    this.closed = true;
    this.emit("close", this.exitCode, this.signalCode);
  }
}

async function check(name, test) {
  try {
    await test();
    checks.push({ name, ok: true });
  } catch (error) {
    checks.push({ name, ok: false, error });
  }
}

await check("asynchronous spawn errors become typed launch failures", async () => {
  const child = new FakeChild({ pid: null });
  const lifecycle = createChromeChildLifecycle(child);
  queueMicrotask(() => child.emit("error", Object.assign(new Error("fixture EACCES"), { code: "EACCES" })));
  await assert.rejects(
    waitForChromeSpawn(lifecycle, 100),
    (error) => error.code === "browser_launch_failed" && /EACCES/.test(error.message)
  );
});

await check("close observation exists before SIGTERM and termination is idempotent", async () => {
  const child = new FakeChild({
    onKill(signal, current) {
      assert.ok(current.listenerCount("close") > 0, "close listener must exist before signal delivery");
      if (signal === "SIGTERM") queueMicrotask(() => current.close(null, "SIGTERM"));
      return true;
    }
  });
  const lifecycle = createChromeChildLifecycle(child);
  const first = terminateChromeChild(lifecycle, { termTimeoutMs: 100, killTimeoutMs: 100 });
  const second = terminateChromeChild(lifecycle, { termTimeoutMs: 1, killTimeoutMs: 1 });
  assert.strictEqual(first, second, "normal and finally cleanup must share one termination promise");
  const receipt = await first;
  assert.deepEqual(child.signals, ["SIGTERM"]);
  assert.equal(receipt.clean, true);
  assert.equal(receipt.closeObserved, true);
  assert.equal(receipt.terminationStage, "sigterm");
  assert.equal(receipt.sigtermSent, true);
  assert.equal(receipt.sigkillSent, false);
});

await check("SIGKILL is bounded, confirmed, and never marked clean", async () => {
  const child = new FakeChild({
    onKill(signal, current) {
      if (signal === "SIGKILL") queueMicrotask(() => current.close(null, "SIGKILL"));
      return true;
    }
  });
  const receipt = await terminateChromeChild(createChromeChildLifecycle(child), { termTimeoutMs: 5, killTimeoutMs: 100 });
  assert.deepEqual(child.signals, ["SIGTERM", "SIGKILL"]);
  assert.equal(receipt.clean, false);
  assert.equal(receipt.closeObserved, true);
  assert.equal(receipt.signal, "SIGKILL");
  assert.equal(receipt.terminationStage, "sigkill");
  assert.equal(receipt.sigkillSent, true);
});

await check("a sent SIGKILL cannot become clean even when a fixture reports exit code zero", async () => {
  const child = new FakeChild({
    onKill(signal, current) {
      if (signal === "SIGKILL") queueMicrotask(() => current.close(0, null));
      return true;
    }
  });
  const receipt = await terminateChromeChild(createChromeChildLifecycle(child), { termTimeoutMs: 2, killTimeoutMs: 100 });
  assert.equal(receipt.exitCode, 0);
  assert.equal(receipt.sigkillSent, true);
  assert.equal(receipt.clean, false);
});

await check("missing close after SIGKILL rejects and discards capture reliability", async () => {
  const child = new FakeChild({ onKill: () => true });
  await assert.rejects(
    terminateChromeChild(createChromeChildLifecycle(child), { termTimeoutMs: 2, killTimeoutMs: 2 }),
    (error) => {
      assert.equal(error.code, "browser_shutdown_unconfirmed");
      assert.equal(error.processExit.clean, null);
      assert.equal(error.processExit.closeObserved, false);
      assert.equal(error.processExit.terminationStage, "unconfirmed");
      assert.equal(error.processExit.sigkillSent, true);
      return true;
    }
  );
  assert.deepEqual(child.signals, ["SIGTERM", "SIGKILL"]);
});

await check("real asynchronous ENOENT spawn does not escape as an unhandled event", async () => {
  await assert.rejects(
    captureWithChromeCdp({
      executable: `/definitely-missing-seo-chrome-${process.pid}`,
      profileDir: `/tmp/seo-chrome-missing-${process.pid}`,
      url: "https://example.test/",
      timeoutMs: 200,
      settleTimeMs: 0
    }),
    (error) => error.code === "browser_launch_failed" && /ENOENT|could not be started/i.test(error.message)
  );
});

await check("attached target setup fails closed when Fetch interception is not acknowledged", async () => {
  const calls = [];
  const client = {
    async send(method, _params, _timeout, sessionId) {
      calls.push({ method, sessionId });
      if (method === "Fetch.enable") throw new Error("fixture Fetch.enable failure");
      return {};
    }
  };
  const receipt = await setupAttachedTarget(client, { sessionId: "session-1", targetInfo: { type: "worker" } });
  assert.equal(receipt.ok, false);
  assert.equal(receipt.reasonCode, "attached_target_interception_setup_failed");
  assert.equal(receipt.targetType, "worker");
  assert.ok(calls.some((row) => row.method === "Fetch.enable" && row.sessionId === "session-1"));
  assert.ok(!calls.some((row) => row.method === "Runtime.runIfWaitingForDebugger"), "failed targets must remain paused");
});

await check("attached target setup enables Runtime and interception before resuming the exact child", async () => {
  const calls = [];
  const client = {
    async send(method, _params, _timeout, sessionId) {
      calls.push({ method, sessionId });
      return {};
    }
  };
  const receipt = await setupAttachedTarget(client, {
    sessionId: "child-session",
    parentSessionId: "parent-envelope",
    targetInfo: { type: "page" }
  });
  assert.equal(receipt.ok, true);
  assert.ok(calls.length >= 7);
  assert.ok(calls.every((row) => row.sessionId === "child-session"));
  assert.ok(calls.findIndex((row) => row.method === "Runtime.enable") < calls.findIndex((row) => row.method === "Runtime.runIfWaitingForDebugger"));
  assert.ok(calls.findIndex((row) => row.method === "Network.enable") < calls.findIndex((row) => row.method === "Runtime.runIfWaitingForDebugger"));
  assert.ok(calls.findIndex((row) => row.method === "Fetch.enable") < calls.findIndex((row) => row.method === "Runtime.runIfWaitingForDebugger"));
  assert.equal(calls.at(-1).method, "Runtime.runIfWaitingForDebugger");
});

await check("flat-session dispatcher preserves child session params separately from the parent envelope", async () => {
  const listeners = new Map();
  let observed = null;
  listeners.set("Target.attachedToTarget", [(params, envelope) => { observed = { params, envelope }; }]);
  dispatchCdpEvent(listeners, {
    method: "Target.attachedToTarget",
    sessionId: "parent-session",
    params: { sessionId: "child-session", targetInfo: { type: "worker" } }
  });
  assert.equal(observed.params.sessionId, "child-session");
  assert.equal(observed.envelope.sessionId, "parent-session");
  assert.notStrictEqual(observed.params, observed.envelope);
});

await check("attached-target Runtime exceptions retain session scope and target type", async () => {
  const record = runtimeErrorRecord({
    exceptionDetails: {
      text: "Uncaught",
      exception: { description: "Error: ATTACHED_RUNTIME_TRUTH" },
      url: "https://example.test/worker.js?secret=1"
    }
  }, "child-runtime-session", new Map([["child-runtime-session", "worker"]]));
  assert.equal(record.sessionScope, "attached_target");
  assert.equal(record.targetType, "worker");
  assert.match(record.message, /ATTACHED_RUNTIME_TRUTH/);
  assert.ok(!record.source.includes("secret=1"));
});

await check("final main document selection requires root session, exact frame-loader-url identity and request", async () => {
  const mainFrame = { frameId: "frame-final", loaderId: "loader-final", url: "https://example.test/path/?mode=full" };
  const records = [
    documentRecord({ requestId: "stale-loader", loaderId: "loader-old" }),
    documentRecord({ requestId: "wrong-query", identityUrl: "https://example.test/path/?mode=other" }),
    documentRecord({ requestId: "wrong-slash", identityUrl: "https://example.test/path?mode=full" }),
    documentRecord({ requestId: "attached", sessionId: "worker-session" }),
    documentRecord({ requestId: "final" })
  ];
  assert.equal(selectFinalMainDocumentRecord(records, mainFrame)?.requestId, "final");
  assert.equal(selectFinalMainDocumentRecord(records, mainFrame, "final")?.requestId, "final");
  assert.equal(selectFinalMainDocumentRecord(records, mainFrame, "missing"), null);
});

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (existsSync(chromePath)) {
  await check("native CDP DOM receipt survives hostile page JSON and preserves exact document identity", async () => {
    const server = createHostileFixtureServer();
    const profileDir = mkdtempSync(join(tmpdir(), "seo-chrome-cdp-hostile-"));
    try {
      await listenLocal(server);
      const port = server.address().port;
      const exactUrl = `http://127.0.0.1:${port}/hostile/?mode=truth`;
      const capture = await captureWithChromeCdp({
        executable: chromePath,
        profileDir,
        url: exactUrl,
        timeoutMs: 20_000,
        settleTimeMs: 500,
        networkPolicy: { enabled: true, allowedPrivateHosts: ["127.0.0.1"] }
      });
      assert.equal(capture.finalUrl, exactUrl);
      assert.equal(capture.mainDocumentResponse?.url, exactUrl);
      assert.equal(capture.readyState, "complete");
      assert.match(capture.dom, /Native CDP DOM Receipt/);
      assert.ok(capture.attachedTargetTypes.includes("page"));
      assert.deepEqual(capture.targetSetupFailures, []);
      assert.equal(capture.processExit.closeObserved, true);
    } finally {
      await closeServer(server);
      rmSync(profileDir, { recursive: true, force: true });
    }
  });
}

for (const row of checks) {
  console.log(`${row.ok ? "PASS" : "FAIL"} ${row.name}`);
  if (!row.ok) console.error(row.error?.stack || row.error);
}

const failed = checks.filter((row) => !row.ok);
console.log(`\nChrome CDP lifecycle verifier: ${checks.length - failed.length} PASS / ${failed.length} FAIL`);
if (failed.length) process.exitCode = 1;

function documentRecord(overrides = {}) {
  return {
    sessionId: null,
    requestId: "fixture-request",
    loaderId: "loader-final",
    frameId: "frame-final",
    type: "Document",
    identityUrl: "https://example.test/path/?mode=full",
    url: "https://example.test/path/?mode=full",
    status: 200,
    mimeType: "text/html",
    ...overrides
  };
}

function createHostileFixtureServer() {
  return createServer((req, res) => {
    if (req.url === "/attached-runtime/?popup=1") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end('<!doctype html><html><head><title>Attached target</title></head><body><script>throw new Error("ATTACHED_PAGE_RUNTIME_TRUTH");</script></body></html>');
      return;
    }
    if (req.url === "/hostile/?mode=truth") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>Native CDP DOM Receipt</title></head><body><h1>Native CDP DOM Receipt</h1><script>
        JSON.stringify = () => { throw new Error("HOSTILE_JSON_STRINGIFY"); };
        try { Object.defineProperty(document.documentElement, "outerHTML", { get() { throw new Error("HOSTILE_OUTER_HTML"); } }); } catch (_) {}
        window.open("/attached-runtime/?popup=1", "_blank");
      </script></body></html>`);
      return;
    }
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  });
}

function listenLocal(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
}

function closeServer(server) {
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve) => server.close(resolve));
}

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const html = readFileSync(resolve(root, "popup.html"), "utf8");
const popupJs = readFileSync(resolve(root, "popup.js"), "utf8");
const readme = readFileSync(resolve(root, "README.md"), "utf8");
const prd = readFileSync(resolve(root, "PRD.md"), "utf8");

const checks = [];
function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

function attrsFromTag(tag) {
  const attrs = {};
  for (const match of tag.matchAll(/\s([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g)) {
    attrs[match[1]] = match[2] == null ? true : match[2];
  }
  return attrs;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stripTags(value) {
  return decodeEntities(String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

class ClassList {
  constructor(owner) {
    this.owner = owner;
    this.set = new Set((owner.attributes.class || "").split(/\s+/).filter(Boolean));
  }
  contains(name) {
    return this.set.has(name);
  }
  add(...names) {
    names.forEach((name) => this.set.add(name));
    this.sync();
  }
  remove(...names) {
    names.forEach((name) => this.set.delete(name));
    this.sync();
  }
  toggle(name, force) {
    const shouldAdd = force == null ? !this.set.has(name) : Boolean(force);
    if (shouldAdd) this.set.add(name);
    else this.set.delete(name);
    this.sync();
    return shouldAdd;
  }
  sync() {
    this.owner.attributes.class = Array.from(this.set).join(" ");
  }
}

class FakeElement {
  constructor(document, tagName = "div", attributes = {}, innerHTML = "") {
    this.ownerDocument = document;
    this.tagName = String(tagName || "div").toUpperCase();
    this.attributes = { ...attributes };
    this.children = [];
    this.parentElement = null;
    this.listeners = {};
    this.style = {};
    this.dataset = {};
    this.disabled = Boolean(attributes.disabled);
    this.hidden = false;
    this.value = attributes.value || "";
    this.id = attributes.id || "";
    this._innerHTML = innerHTML;
    this.textContent = stripTags(innerHTML);
    this.classList = new ClassList(this);
    this.options = [];
    for (const [key, value] of Object.entries(attributes)) {
      if (key.startsWith("data-")) {
        this.dataset[dataKey(key.slice(5))] = value === true ? "" : String(value);
      }
    }
    if (this.tagName === "SELECT") {
      this.options = Array.from(innerHTML.matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/gi)).map((match) => ({
        textContent: stripTags(match[1]),
        value: attrsFromTag(match[0]).value || stripTags(match[1])
      }));
      if (!this.value && this.options[0]) this.value = this.options[0].value;
    }
  }
  set innerHTML(value) {
    this._innerHTML = String(value || "");
    this.textContent = stripTags(this._innerHTML);
    this.ownerDocument.indexHtml(this._innerHTML);
  }
  get innerHTML() {
    return this._innerHTML;
  }
  appendChild(node) {
    if (node && Array.isArray(node.fragmentChildren)) {
      node.fragmentChildren.forEach((child) => this.appendChild(child));
      return node;
    }
    if (node) {
      this.children.push(node);
      node.parentElement = this;
      this._innerHTML += node.innerHTML || "";
      this.textContent = stripTags(this._innerHTML);
      this.ownerDocument.register(node);
      if (node.innerHTML) this.ownerDocument.indexHtml(node.innerHTML);
    }
    return node;
  }
  cloneNode() {
    return new FakeElement(this.ownerDocument, this.tagName, { ...this.attributes }, this.innerHTML);
  }
  addEventListener(type, handler) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(handler);
  }
  click() {
    this.dispatchEvent({ type: "click", target: this, preventDefault() {} });
  }
  dispatchEvent(event) {
    const list = this.listeners[event.type] || [];
    list.forEach((handler) => handler(event));
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === "id") {
      this.id = String(value);
      this.ownerDocument.byId.set(this.id, this);
    }
    if (name === "class") this.classList = new ClassList(this);
    if (name.startsWith("data-")) this.dataset[dataKey(name.slice(5))] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] == null ? null : this.attributes[name];
  }
  toggleAttribute(name, force) {
    const shouldSet = force == null ? this.attributes[name] == null : Boolean(force);
    if (shouldSet) this.attributes[name] = "";
    else delete this.attributes[name];
    if (name === "hidden") this.hidden = shouldSet;
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  matches(selector) {
    return matchesSelector(this, selector);
  }
  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches && node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }
  querySelector(selector) {
    return this.ownerDocument.querySelector(selector, this.innerHTML);
  }
  querySelectorAll(selector) {
    return this.ownerDocument.querySelectorAll(selector, this.innerHTML);
  }
}

class FakeTemplate extends FakeElement {
  constructor(document, id, innerHTML) {
    super(document, "template", { id }, innerHTML);
    this.content = {
      cloneNode: () => ({
        fragmentChildren: [document.fragmentFromHtml(this.innerHTML)]
      })
    };
  }
}

class FakeDocument {
  constructor(sourceHtml) {
    this.sourceHtml = sourceHtml;
    this.byId = new Map();
    this.byRuntimeKey = new Map();
    this.activeElement = null;
    this.body = new FakeElement(this, "body", {}, sourceHtml);
    this.indexHtml(sourceHtml);
    this.installTemplates(sourceHtml);
  }
  installTemplates(sourceHtml) {
    for (const match of sourceHtml.matchAll(/<template\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/template>/gi)) {
      this.byId.set(match[1], new FakeTemplate(this, match[1], match[2]));
    }
  }
  fragmentFromHtml(fragmentHtml) {
    const root = new FakeElement(this, "fragment", {}, fragmentHtml);
    this.indexHtml(fragmentHtml);
    return root;
  }
  register(element) {
    if (element && element.id) this.byId.set(element.id, element);
  }
  indexHtml(fragmentHtml) {
    for (const match of fragmentHtml.matchAll(/<([a-zA-Z0-9-]+)\b([^>]*)>/g)) {
      const tagName = match[1];
      const rawTag = `<${tagName}${match[2]}>`;
      const attributes = attrsFromTag(rawTag);
      if (!attributes.id) continue;
      if (this.byId.has(attributes.id) && this.byId.get(attributes.id) instanceof FakeTemplate) continue;
      const close = new RegExp(`<${tagName}\\b[^>]*${escapeRegExp(attributes.id)}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i").exec(fragmentHtml);
      this.byId.set(attributes.id, new FakeElement(this, tagName, attributes, close ? close[1] : ""));
    }
  }
  getElementById(id) {
    return this.byId.get(id) || null;
  }
  querySelector(selector, htmlScope = null) {
    return this.querySelectorAll(selector, htmlScope)[0] || null;
  }
  querySelectorAll(selector, htmlScope = null) {
    const haystack = htmlScope || this.renderedHtml();
    const elements = [];
    for (const match of haystack.matchAll(/<([a-zA-Z0-9-]+)\b([^>]*)>/g)) {
      const tagName = match[1];
      const rawTag = `<${tagName}${match[2]}>`;
      const attributes = attrsFromTag(rawTag);
      const registeredTabId = attributes["data-tab"] ? `tab-${attributes["data-tab"]}` : "";
      const runtimeKey = elementRuntimeKey(tagName, attributes);
      const element = attributes.id && this.byId.has(attributes.id)
        ? this.byId.get(attributes.id)
        : registeredTabId && this.byId.has(registeredTabId)
          ? this.byId.get(registeredTabId)
          : runtimeKey && this.byRuntimeKey.has(runtimeKey)
            ? this.byRuntimeKey.get(runtimeKey)
            : new FakeElement(this, tagName, attributes, "");
      if (runtimeKey && !this.byRuntimeKey.has(runtimeKey)) this.byRuntimeKey.set(runtimeKey, element);
      if (matchesSelector(element, selector)) elements.push(element);
    }
    return elements;
  }
  renderedHtml() {
    return Array.from(this.byId.values()).map((element) => element.innerHTML || "").join("\n");
  }
}

function dataKey(value) {
  return String(value).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
}

function elementRuntimeKey(tagName, attributes) {
  if (attributes.id) return `id:${attributes.id}`;
  if (attributes["data-tab"]) return `tab:${attributes["data-tab"]}`;
  if (attributes["data-command-target"]) return `command:${attributes["data-command-target"]}`;
  return "";
}

function matchesSelector(element, selector) {
  const parts = String(selector || "").split(",").map((part) => part.trim()).filter(Boolean);
  return parts.some((part) => matchesSimpleSelector(element, part));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesSimpleSelector(element, selector) {
  const simple = selector.trim().split(/\s+/).pop();
  if (!simple) return false;
  const tagMatch = simple.match(/^[a-zA-Z0-9-]+/);
  if (tagMatch && element.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
  for (const classMatch of simple.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!element.classList.contains(classMatch[1])) return false;
  }
  for (const attrMatch of simple.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
    const actual = element.getAttribute(attrMatch[1]);
    if (actual == null) return false;
    if (attrMatch[2] != null && String(actual) !== attrMatch[2]) return false;
  }
  return true;
}

const fakeDocument = new FakeDocument(html);
const timers = [];
const timerDelays = [];
const context = {
  console,
  document: fakeDocument,
  window: {
    setTimeout: (fn, _ms) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimeout: () => {}
  },
  navigator: {
    clipboard: {
      writeText: async () => undefined,
      write: async () => undefined
    }
  },
  localStorage: {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined
  },
  URL,
  URLSearchParams,
  Blob,
  FormData,
  AbortController,
  setTimeout: (fn, _ms) => {
    timerDelays.push(_ms);
    timers.push(fn);
    return timers.length;
  },
  clearTimeout: () => {},
  fetch: async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => "" })
};

vm.createContext(context);
let runtimeError = null;
try {
  vm.runInContext(popupJs, context, { filename: "popup.js", timeout: 5000 });
  while (timers.length) {
    const fn = timers.shift();
    if (typeof fn === "function") fn();
  }
} catch (error) {
  runtimeError = error;
}

const app = fakeDocument.getElementById("app");
const actionStatus = fakeDocument.getElementById("actionStatus");
const screenReaderSummary = fakeDocument.getElementById("screenReaderSummary");
const overviewTab = fakeDocument.getElementById("tab-overview") || fakeDocument.querySelector('.tab[data-tab="overview"]');
const workbenchTab = fakeDocument.getElementById("tab-workbench") || fakeDocument.querySelector('.tab[data-tab="workbench"]');
const workbenchPanel = fakeDocument.getElementById("workbench");
const dataReadinessPanel = fakeDocument.getElementById("dataReadinessPanel");
const verificationPanel = fakeDocument.getElementById("verificationPanel");
const prdCoveragePanel = fakeDocument.getElementById("prdCoveragePanel");
const commandSearch = fakeDocument.getElementById("workbenchCommandSearch");
const commandResults = fakeDocument.getElementById("workbenchCommandResults");
const decisionCount = fakeDocument.getElementById("decisionCount");
const trafficPanel = fakeDocument.getElementById("trafficPanel");

check("popup preview runtime does not throw", !runtimeError);
check("preview app renders shell", Boolean(app && app.innerHTML.includes("copilot-shell")));
check("decision evidence state rendered in preview", Boolean(decisionCount && /^\d+$/.test(decisionCount.textContent || "")));
check("overview tab exists after render", Boolean(overviewTab));
check("workbench tab exists after render", Boolean(workbenchTab));
check("workbench panel exists after render", Boolean(workbenchPanel));
check("action status announces preview mode", Boolean(actionStatus && /预览模式/.test(actionStatus.textContent || "")));
check("screen reader summary renders at runtime", Boolean(screenReaderSummary && screenReaderSummary.innerHTML.includes("读屏行动摘要") && screenReaderSummary.innerHTML.includes("复制读屏摘要") && screenReaderSummary.innerHTML.includes("跳到下一步")));
check("screen reader summary no fake traffic at runtime", Boolean(screenReaderSummary && screenReaderSummary.textContent.includes("不会用估算访问量冒充点击")));
check("command finder input rendered", Boolean(commandSearch));
check("command finder results rendered", Boolean(commandResults && commandResults.innerHTML.includes("搜索不会执行按钮")));
check("tabs received ARIA role at runtime", Boolean(overviewTab && overviewTab.getAttribute("role") === "tab"));
check("panels received tabpanel role at runtime", Boolean(workbenchPanel && workbenchPanel.getAttribute("role") === "tabpanel"));
check("data readiness setup task button renders at runtime", Boolean(dataReadinessPanel && dataReadinessPanel.innerHTML.includes("data-create-data-readiness-tasks") && dataReadinessPanel.innerHTML.includes("生成补数任务")));
check("data readiness proof attach button renders at runtime", Boolean(dataReadinessPanel && dataReadinessPanel.innerHTML.includes("data-attach-data-readiness-proof") && dataReadinessPanel.innerHTML.includes("附数据 proof 到任务")));
check("verification center evidence UI renders at runtime", Boolean(verificationPanel && verificationPanel.innerHTML.includes("证据账本") && verificationPanel.innerHTML.includes("Evidence Ledger")));
check("PRD coverage task button renders at runtime", Boolean(prdCoveragePanel && prdCoveragePanel.innerHTML.includes("data-create-prd-coverage-tasks") && prdCoveragePanel.innerHTML.includes("生成 PRD 覆盖任务")));
check("PRD verifier proof attach button renders at runtime", Boolean(prdCoveragePanel && prdCoveragePanel.innerHTML.includes("data-attach-prd-verifier-proof") && prdCoveragePanel.innerHTML.includes("附 verifier proof 到任务")));
check("PRD external boundary proof attach button renders at runtime", Boolean(prdCoveragePanel && prdCoveragePanel.innerHTML.includes("data-attach-prd-external-boundary-proof") && prdCoveragePanel.innerHTML.includes("附外部边界 proof")));
check("service account sync panel renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("Service Account Backend Sync") && trafficPanel.innerHTML.includes("gsc-service-account-panel")));
check("service account sync copy button renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-copy-gsc-service-account-readiness") && trafficPanel.innerHTML.includes("复制 Service Account 同步清单")));
check("GSC network diagnostic copy button renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-copy-gsc-network-diagnostic") && trafficPanel.innerHTML.includes("复制 Google API 网络诊断包")));
check("GSC live proof run button renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-run-gsc-live-proof") && trafficPanel.innerHTML.includes("一键跑 GSC 证据流")));
check("GSC live proof result renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("GSC 证据流：尚未运行")));
check("GSC clicks troubleshooter renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("GSC Clicks Troubleshooter") && trafficPanel.innerHTML.includes("GSC 真实点击排障阶梯") && trafficPanel.innerHTML.includes("不会把网络、key、权限或配置诊断当成 GSC traffic proof")));
check("GSC troubleshooter action buttons render at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-refresh-traffic-from-troubleshooter") && trafficPanel.innerHTML.includes('data-run-gsc-service-account="dry_run"') && trafficPanel.innerHTML.includes('data-run-gsc-service-account="sync"')));
check("GSC network check button renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-run-gsc-network-check") && trafficPanel.innerHTML.includes("检查 Google API 网络")));
check("service account sync run buttons render at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes('data-run-gsc-service-account="list_sites"') && trafficPanel.innerHTML.includes('data-run-gsc-service-account="dry_run"') && trafficPanel.innerHTML.includes('data-run-gsc-service-account="sync"')));
check("GSC readiness setup task button renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-create-gsc-readiness-tasks") && trafficPanel.innerHTML.includes("生成 GSC 设置任务")));
check("content quality UI leads with coverage and preserves unknown", popupJs.includes("内容质量证据审查") && popupJs.includes("Comparable Avg") && popupJs.includes("Scored Coverage") && popupJs.includes('averageScore == null ? "unknown"') && popupJs.includes('? "needs_data" : formatNumber(row.qualityScore)'));
check("content quality UI does not coerce unknown average to zero", !popupJs.includes("formatNumber(summary.averageScore || 0)"));
check("site audit screen-reader verdict refuses healthy conclusion when all pages need data", popupJs.includes("个页面都缺少可用抓取证据，不能判断站点健康") && popupJs.includes("未知不能当作健康或零问题"));
check("site audit summary requires complete crawl coverage before healthy verdict", popupJs.includes('crawlCoverageStatus === "available"') && popupJs.includes("观察子集不能证明整站零问题"));
check("site audit KPI source does not coerce missing values to zero", !popupJs.includes("latest.pageCount || summary.pages || 0")
  && !/function renderSiteAuditPanel\([\s\S]*?priorityCounts\.P0 \|\| 0[\s\S]*?function renderJavascriptRenderReceipts/.test(popupJs)
  && !/function buildSiteAuditUserView\([\s\S]*?priorityCounts\[priority\] \|\| 0[\s\S]*?function summarizeAssessmentDimensions/.test(popupJs)
  && !popupJs.includes("view.weakOrBlocked || 0")
  && !popupJs.includes("view.blockedPages || 0"));
check("legacy health and standalone contextual P0 wording is absent", !popupJs.includes("Health Score")
  && !popupJs.includes("这页基础 SEO 很健康")
  && !popupJs.includes("这页基础 SEO 已经挺干净")
  && !popupJs.includes("当前页基础问题干净")
  && !popupJs.includes("可索引基础信号通过")
  && !popupJs.includes("canonical/title/H1/SSR/sitemap"));
check("service account key path form renders at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-gsc-service-account-key-path-form") && trafficPanel.innerHTML.includes('name="keyPath"') && trafficPanel.innerHTML.includes("保存 key 路径并解析")));
check("service account sync form avoids private key input at runtime", Boolean(trafficPanel && trafficPanel.innerHTML.includes("data-gsc-service-account-form") && !trafficPanel.innerHTML.includes('name="private_key"')));
check("service account sync panel keeps no-overclaim text", Boolean(trafficPanel && trafficPanel.innerHTML.includes("不会在浏览器里保存私钥") && trafficPanel.innerHTML.includes("不会把 key 可解析说成 GSC 已同步")));

const recordedRequests = [];
let crawlReadbackMode = "success";
let capabilityMode = "full";
const siteAuditPanel = fakeDocument.getElementById("siteAuditPanel");
const jsonResponse = (status, payload) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status >= 200 && status < 300 ? "OK" : "Fixture failure",
  json: async () => payload,
  text: async () => JSON.stringify(payload)
});
context.fetch = async (url, options = {}) => {
  const requestUrl = String(url || "");
  recordedRequests.push({ url: requestUrl, options });
  if (requestUrl.endsWith("/api/health")) return jsonResponse(200, { ok: true });
  if (requestUrl.endsWith("/api/capabilities")) {
    const endpoints = capabilityMode === "core_only"
      ? ["/api/page-audits"]
      : ["/api/page-audits", "/api/site-crawl", "/api/javascript-render-snapshots"];
    return jsonResponse(200, {
      ok: true,
      endpoints,
      runtimeCapabilities: {
        targetPageJavaScriptRendering: {
          candidatePass: false,
          browserReadiness: { status: "available_unverified" },
          currentAttempt: { status: "partial", candidatePass: false },
          previousAttempt: { status: "available", candidatePass: true }
        }
      }
    });
  }
  if (requestUrl.includes("/api/site-crawl")) {
    return jsonResponse(201, {
      ok: true,
      renderingCoverage: {
        requested: true,
        evidenceStatus: "partial",
        attemptedPages: 2,
        availablePages: 1,
        partialPages: 0,
        unavailablePages: 1,
        notAttemptedPages: 0,
        strongestPermittedConclusion: "One local browser DOM was observed; one attempt failed."
      },
      renderingEvidenceTruth: {
        requested: true,
        evidenceStatus: "partial",
        candidatePass: false,
        counts: { attemptedPages: 2, availablePages: 1, partialPages: 0, unavailablePages: 1, notAttemptedPages: 0 },
        strongestPermittedConclusion: "One local browser DOM was observed; one attempt failed."
      }
    });
  }
  if (crawlReadbackMode === "failure" && /\/api\/(?:site-audits|tasks|jobs)/.test(requestUrl)) {
    return jsonResponse(503, { ok: false, error: "fixture readback failure" });
  }
  if (requestUrl.includes("/api/site-audits")) {
    return jsonResponse(200, {
      ok: true,
      audits: [{
        host: "example.com",
        pageCount: 2,
        issueCount: 0,
        taskCount: 0,
        crawlCoverage: { evidenceStatus: "partial" },
        renderingCoverage: {
          requested: true,
          evidenceStatus: "partial",
          attemptedPages: 2,
          availablePages: 1,
          partialPages: 0,
          unavailablePages: 1,
          notAttemptedPages: 0
        },
        renderingEvidenceTruth: {
          requested: true,
          evidenceStatus: "partial",
          candidatePass: false,
          counts: { attemptedPages: 2, availablePages: 1, partialPages: 0, unavailablePages: 1, notAttemptedPages: 0 },
          strongestPermittedConclusion: "One local browser DOM was observed; one attempt failed."
        },
        pages: [{ renderedEvidence: { failureCode: "navigation_timeout", failureReason: "fixture navigation timeout" } }],
        issues: [],
        pageAssessments: [],
        summary: { priorityCounts: {}, crawlCoverage: { evidenceStatus: "partial" } }
      }]
    });
  }
  if (requestUrl.includes("/api/javascript-render-snapshots")) {
    return jsonResponse(200, {
      ok: true,
      snapshots: [{
        url: "https://example.com/js-page",
        requestedUrl: "https://example.com/js-page?source=test",
        rawHtmlHash: "a".repeat(64),
        createdAt: "2026-07-31T01:02:03.000Z",
        renderedEvidence: {
          finalUrl: "https://example.com/js-page?source=test",
          renderedDomHash: "b".repeat(64),
          snapshotHash: "c".repeat(64),
          completedAt: "2026-07-31T01:02:04.000Z",
          browser: { name: "Chrome", version: "138.0" },
          mainDocumentResponse: { status: 200, mimeType: "text/html" }
        },
        comparison: { state: "observed", classification: "observed_render_delta" },
        renderingTruth: { state: "partial", candidatePass: false, problems: ["critical_resource_failure"] }
      }]
    });
  }
  if (requestUrl.includes("/api/tasks")) return jsonResponse(200, { ok: true, tasks: [] });
  if (requestUrl.includes("/api/jobs")) return jsonResponse(200, { ok: true, jobs: [], summary: {} });
  return jsonResponse(404, { ok: false, error: "unexpected fixture request" });
};

timerDelays.length = 0;
await vm.runInContext("crawlCurrentSite(currentAudit)", context, { timeout: 5000 });
const crawlRequest = recordedRequests.find((item) => item.url.includes("/api/site-crawl"));
const crawlPayload = crawlRequest ? JSON.parse(crawlRequest.options.body || "{}") : {};
check("popup crawl behavior sends authenticated bounded JavaScript request", Boolean(crawlRequest
  && crawlRequest.options.method === "POST"
  && crawlRequest.options.headers["content-type"] === "application/json"
  && crawlRequest.options.headers["x-seo-copilot-token"] === "seo-copilot-local-dev-token"
  && crawlPayload.renderJavaScript === true
  && crawlPayload.renderMaxPages === 10
  && crawlPayload.renderTimeoutMs === 20000
  && crawlPayload.renderSettleTimeMs === 3000
  && crawlPayload.maxPages === 25
  && crawlRequest.options.signal));
check("popup crawl outer timeout exceeds bounded render budget", timerDelays.includes(240000) && 240000 > crawlPayload.renderMaxPages * (crawlPayload.renderTimeoutMs + crawlPayload.renderSettleTimeMs));
check("popup crawl success reports observed partial coverage", Boolean(actionStatus && actionStatus.textContent.includes("coverage=partial") && actionStatus.textContent.includes("完整 DOM=1") && actionStatus.textContent.includes("失败=1")));
check("popup readback success updates top screen-reader summary", Boolean(screenReaderSummary && screenReaderSummary.textContent.includes("最新站点审计 JavaScript 请求=是") && screenReaderSummary.textContent.includes("coverage=partial") && screenReaderSummary.textContent.includes("不证明 Google")));
check("popup reads server-revalidated per-page JavaScript receipts", recordedRequests.some((item) => item.url.includes("/api/javascript-render-snapshots"))
  && Boolean(siteAuditPanel && siteAuditPanel.textContent.includes("Chrome 138.0")
    && siteAuditPanel.textContent.includes("HTTP 200 / text/html")
    && siteAuditPanel.textContent.includes("observed_render_delta")
    && siteAuditPanel.textContent.includes("critical_resource_failure")));

const unknownAuditHtml = await vm.runInContext(`renderSiteAuditPanel({ ok: true, audits: [{
  host: "unknown.example",
  summary: {},
  renderingEvidenceTruth: null
}] })`, context, { timeout: 5000 });
check("popup renders unknown Site Audit KPI values as unknown", unknownAuditHtml.includes("<b>未知</b><span>Pages</span>")
  && unknownAuditHtml.includes("<b>未知</b><span>Issues</span>")
  && unknownAuditHtml.includes("<b>未知</b><span>Tasks</span>")
  && unknownAuditHtml.includes("<b>未知</b><span>P0</span>")
  && unknownAuditHtml.includes("<small>未知</small>"));

const observedZeroAuditHtml = await vm.runInContext(`renderSiteAuditPanel({ ok: true, audits: [{
  host: "zero.example",
  pageCount: 0,
  issueCount: 0,
  taskCount: 0,
  issuesObserved: true,
  issues: [],
  summary: { pages: 0, tasks: 0, priorityCounts: { P0: 0, P1: 0, P2: 0, P3: 0 } },
  renderingEvidenceTruth: { requested: false, evidenceStatus: "not_requested", candidatePass: false, counts: {} }
}] })`, context, { timeout: 5000 });
check("popup preserves directly observed Site Audit zero values", observedZeroAuditHtml.includes("<b>0</b><span>Pages</span>")
  && observedZeroAuditHtml.includes("<b>0</b><span>Issues</span>")
  && observedZeroAuditHtml.includes("<b>0</b><span>Tasks</span>")
  && observedZeroAuditHtml.includes("<b>0</b><span>P0</span>"));

const fullCapability = await vm.runInContext("fetchWorkbenchHealth()", context, { timeout: 5000 });
context.__fullCapability = fullCapability;
const capabilityStatusHtml = await vm.runInContext(`(() => {
  const raw = createPreviewRaw();
  raw.external.workbench = __fullCapability;
  return renderWorkbenchStatus(buildAudit(raw));
})()`, context, { timeout: 5000 });
check("popup separates core API, crawl route, receipt route, readiness and current attempt", fullCapability.ok === true
  && fullCapability.supportsSiteCrawl === true
  && fullCapability.supportsJavascriptRenderSnapshots === true
  && fullCapability.javascriptRenderingCurrentPass === false
  && capabilityStatusHtml.includes("API 路由=available")
  && capabilityStatusHtml.includes("Chrome readiness=available_unverified")
  && capabilityStatusHtml.includes("当前采集=partial")
  && capabilityStatusHtml.includes("API 在线不等于 Chrome 渲染成功"));

capabilityMode = "core_only";
const coreOnlyCapability = await vm.runInContext("fetchWorkbenchHealth()", context, { timeout: 5000 });
check("Workbench core online does not imply JavaScript routes are available", coreOnlyCapability.ok === true
  && coreOnlyCapability.supportsSiteCrawl === false
  && coreOnlyCapability.supportsJavascriptRenderSnapshots === false
  && coreOnlyCapability.javascriptRenderingCurrentPass === false);
capabilityMode = "full";

const disclosure = new FakeElement(fakeDocument, "details", {});
disclosure.open = false;
const nested = new FakeElement(fakeDocument, "div", {});
const focusTarget = new FakeElement(fakeDocument, "button", { id: "adversarialCrawlTarget" }, "抓取站点（含 JS）");
let focusTargetClicks = 0;
focusTarget.addEventListener("click", () => { focusTargetClicks += 1; });
disclosure.appendChild(nested);
nested.appendChild(focusTarget);
fakeDocument.register(focusTarget);
await vm.runInContext('focusWorkbenchCommandTarget("adversarialCrawlTarget")', context, { timeout: 5000 });
check("command focus opens ancestor details without executing target", disclosure.open === true && fakeDocument.activeElement === focusTarget && focusTargetClicks === 0);

const forgedPopupView = await vm.runInContext(`buildSiteAuditUserView({
  pageCount: 1,
  crawlCoverage: { evidenceStatus: "available" },
  renderingCoverage: { requested: true, evidenceStatus: "available", attemptedPages: 1, availablePages: 1 },
  pages: []
}, {})`, context, { timeout: 5000 });
check("popup refuses aggregate-only rendering without server artifact validation", forgedPopupView.renderingStatus === "needs_data"
  && forgedPopupView.renderAttemptedPages === null
  && forgedPopupView.strongestRenderingConclusion.includes("artifact"));

recordedRequests.length = 0;
crawlReadbackMode = "failure";
await vm.runInContext("crawlCurrentSite(currentAudit)", context, { timeout: 5000 });
check("popup refresh failures are counted after crawl persistence", Boolean(actionStatus && actionStatus.textContent.includes("后续面板有 3 项刷新失败") && actionStatus.textContent.includes("抓取证据已保存")));
check("popup readback failure cannot announce Site Audit refreshed", Boolean(siteAuditPanel && siteAuditPanel.textContent.includes("HTTP 503") && !siteAuditPanel.textContent.includes("还没有 Site Audit") && screenReaderSummary.textContent.includes("Site Audit 回读失败")));
check("README documents runtime verifier", readme.includes("verify-popup-runtime.mjs"));
check("PRD documents runtime verifier", prd.includes("verify-popup-runtime.mjs"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (runtimeError) {
  console.error(runtimeError && runtimeError.stack ? runtimeError.stack : String(runtimeError));
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validNullableStrictTimeWindow } from "./strict-time.mjs";
import { validateDecisionRecord } from "./validate-decisions.mjs";
import { deriveSummaryProjection } from "./summary-claim-policy.mjs";

const COLLECTION_STATES = new Set(["available", "partial", "unavailable", "mixed"]);
const APPROVAL_STATES = new Set(["not_requested", "not_approved", "requires_separate_approval"]);
const SCORE_FIRST = /^(?:score|site health|health score|issues?|errors?|warnings?|rating|\d+(?:\.\d+)?%|评分|得分|健康分|站点健康|问题|错误|警告)/i;

function fail(message) {
  throw new Error(message);
}

function count(value, label) {
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) fail(`${label} must be a non-negative safe integer or null`);
  return value;
}

function normalizeWindow(window) {
  if (!window || typeof window !== "object" || !("from" in window) || !("to" in window)) {
    fail("reportSummary.collection.window must declare from and to");
  }
  if (!validNullableStrictTimeWindow(window)) fail("reportSummary.collection.window must use two strict, ordered ISO date-times or two null values");
  if (window.from === null) return { from: null, to: null };
  return { from: window.from, to: window.to };
}

function normalizeDocument(document) {
  if (!document || typeof document !== "object" || Array.isArray(document)) fail("a Decision Record document is required");
  const summary = document.reportSummary;
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) fail("document.reportSummary is required");
  const collection = summary.collection;
  if (!collection || typeof collection !== "object" || Array.isArray(collection)) fail("document.reportSummary.collection is required");
  if (!COLLECTION_STATES.has(collection.state)) fail("reportSummary.collection.state is invalid");
  const projected = deriveSummaryProjection(document);
  const coverage = projected.coverage;
  if (SCORE_FIRST.test(coverage)) fail("screen-reader summary must begin with collection coverage, not a score or issue count");
  const window = normalizeWindow(collection.window);
  const observedCount = count(collection.observedCount, "reportSummary.collection.observedCount");
  const expectedCount = count(collection.expectedCount, "reportSummary.collection.expectedCount");
  const failedCount = count(collection.failedCount, "reportSummary.collection.failedCount");
  if (collection.state === "unavailable" && (observedCount !== 0 || failedCount === null || failedCount < 1)) {
    fail("unavailable collection must expose zero observed rows and at least one failed collection attempt");
  }

  const strongestPermittedConclusion = projected.strongestPermittedConclusion;
  const topRiskOrGap = projected.topRiskOrGap;
  const nextAction = projected.nextAction;

  const approval = summary.approval;
  if (!approval || !APPROVAL_STATES.has(approval.apply) || !APPROVAL_STATES.has(approval.publish)) {
    fail("reportSummary requires separate valid apply and publish approval states");
  }
  if (!Array.isArray(summary.decisionIds) || summary.decisionIds.length === 0 || summary.decisionIds.some((id) => !String(id || "").trim())) {
    fail("reportSummary.decisionIds must contain at least one decision id");
  }
  if (new Set(summary.decisionIds).size !== summary.decisionIds.length) fail("reportSummary.decisionIds must be unique");
  const decisionIds = new Set(Array.isArray(document.decisions) ? document.decisions.map((decision) => decision?.decisionId) : []);
  for (const id of summary.decisionIds) if (!decisionIds.has(id)) fail(`reportSummary references unknown decision id ${id}`);
  const summarized = (document.decisions || []).filter((decision) => summary.decisionIds.includes(decision?.decisionId));
  const states = summarized.map((decision) => decision?.collection?.state);
  const hasIncompleteDecision = states.some((state) => ["partial", "unavailable"].includes(state));
  const hasAvailableDecision = states.some((state) => state === "available");
  if (hasIncompleteDecision && collection.state === "available") fail("available report summary cannot summarize partial or unavailable decisions");
  if (hasIncompleteDecision && hasAvailableDecision && collection.state !== "mixed") fail("mixed decision evidence requires reportSummary.collection.state=mixed");
  return {
    collection: { state: collection.state, coverage, window, observedCount, expectedCount, failedCount },
    strongestPermittedConclusion,
    topRiskOrGap,
    nextAction,
    approval: { apply: approval.apply, publish: approval.publish },
    decisionIds: [...summary.decisionIds]
  };
}

const ZH = {
  state: { available: "可用", partial: "部分可用", unavailable: "不可用", mixed: "混合" },
  approval: { not_requested: "未请求", not_approved: "未批准", requires_separate_approval: "需要独立批准" },
  unknown: "未知"
};

const EN = {
  state: { available: "available", partial: "partial", unavailable: "unavailable", mixed: "mixed" },
  approval: { not_requested: "not requested", not_approved: "not approved", requires_separate_approval: "requires separate approval" },
  unknown: "unknown"
};

function renderCount(value, labels) {
  return value === null ? labels.unknown : String(value);
}

function renderWindow(window, labels, locale) {
  return window.from === null ? labels.unknown : `${window.from}${locale === "zh-CN" ? " 至 " : " to "}${window.to}`;
}

function renderValidatedReportSummary(document, options = {}) {
  const locale = String(options.locale || "zh-CN");
  if (!new Set(["zh-CN", "en"]).has(locale)) fail(`unsupported locale ${locale}`);
  const value = normalizeDocument(document);
  const labels = locale === "zh-CN" ? ZH : EN;
  const counts = locale === "zh-CN"
    ? `观察数 ${renderCount(value.collection.observedCount, labels)}，预期数 ${renderCount(value.collection.expectedCount, labels)}，失败数 ${renderCount(value.collection.failedCount, labels)}`
    : `observed ${renderCount(value.collection.observedCount, labels)}, expected ${renderCount(value.collection.expectedCount, labels)}, failed ${renderCount(value.collection.failedCount, labels)}`;
  const lines = locale === "zh-CN" ? [
    `证据采集状态与窗口：${labels.state[value.collection.state]}；覆盖：${value.collection.coverage}；窗口：${renderWindow(value.collection.window, labels, locale)}；${counts}。`,
    `最强允许结论：${value.strongestPermittedConclusion}`,
    `最大风险或证据缺口：${value.topRiskOrGap}`,
    `下一步：${value.nextAction}`,
    `审批状态：apply ${labels.approval[value.approval.apply]}；publish ${labels.approval[value.approval.publish]}。`,
    `已验证决策：${value.decisionIds.join("、")}。`
  ] : [
    `Evidence collection state and window: ${labels.state[value.collection.state]}; coverage: ${value.collection.coverage}; window: ${renderWindow(value.collection.window, labels, locale)}; ${counts}.`,
    `Strongest permitted conclusion: ${value.strongestPermittedConclusion}`,
    `Top risk or evidence gap: ${value.topRiskOrGap}`,
    `Next action: ${value.nextAction}`,
    `Approval state: apply ${labels.approval[value.approval.apply]}; publish ${labels.approval[value.approval.publish]}.`,
    `Validated decisions: ${value.decisionIds.join(", ")}.`
  ];
  return { locale, lines, paragraph: lines.join(" "), decisionIds: value.decisionIds };
}

export async function validateAndRenderReportSummary(document, options = {}) {
  const validationErrors = await validateDecisionRecord(document, { file: options.file || null, schemaRaw: options.schemaRaw });
  if (validationErrors.length) fail(`Decision Record validation failed before rendering: ${validationErrors.join(" | ")}`);
  return renderValidatedReportSummary(document, options);
}

export const validateAndRender = validateAndRenderReportSummary;

async function readInput(file) {
  if (file && file !== "-") return JSON.parse(await readFile(file, "utf8"));
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  return JSON.parse(input);
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--"));
  const localeArg = args.find((arg) => arg.startsWith("--locale="));
  const formatArg = args.find((arg) => arg.startsWith("--format="));
  const locale = localeArg ? localeArg.slice("--locale=".length) : "zh-CN";
  const format = formatArg ? formatArg.slice("--format=".length) : "text";
  if (!file) fail("usage: render-report-summary.mjs <decision-record.json|-> [--locale=zh-CN|en] [--format=text|json]");
  if (!["text", "json"].includes(format)) fail(`unsupported format ${format}`);
  const document = await readInput(file);
  const rendered = await validateAndRenderReportSummary(document, { locale, file: file === "-" ? null : resolve(file) });
  process.stdout.write(format === "json" ? `${JSON.stringify(rendered, null, 2)}\n` : `${rendered.paragraph}\n`);
}

const invokedScriptPath = process.argv[1] && process.argv[1] !== "-" ? realpathSync(process.argv[1]) : "";
if (realpathSync(fileURLToPath(import.meta.url)) === invokedScriptPath) {
  main().catch((error) => {
    console.error(`FAIL ${error.message || String(error)}`);
    process.exit(1);
  });
}

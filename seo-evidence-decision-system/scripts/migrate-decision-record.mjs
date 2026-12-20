#!/usr/bin/env node

import { access, link, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { validNullableStrictTimeWindow, validStrictTimeWindow } from "./strict-time.mjs";

const TARGET_VERSION = "2.3";
const SOURCE_VERSION = "2.2";
const MODES = new Set(["target_site", "tool_library", "research_ingestion", "outcome_review"]);
const SUMMARY_STATES = new Set(["available", "partial", "unavailable", "mixed"]);
const APPROVAL_STATES = new Set(["not_requested", "not_approved", "requires_separate_approval"]);
const SOURCE_FIELDS = new Set([
  "schemaVersion",
  "evidenceLedgerRef",
  "ruleRegistryRef",
  "attesterRegistryRef",
  "externalTrustRootRef",
  "decisions"
]);
const FACT_FIELDS = new Set(["mode", "modeContext", "reportSummary"]);

function usage() {
  return `Decision Record 2.2 -> 2.3 fail-closed migrator

Usage:
  node scripts/migrate-decision-record.mjs [input.json|-] --facts facts.json [--out output.json]
  cat input.json | node scripts/migrate-decision-record.mjs --facts facts.json
  node scripts/migrate-decision-record.mjs already-v2.3.json [--out output.json]

The facts file must contain exactly mode, modeContext, and reportSummary. The
migrator never derives those facts from decisions, never edits decisions, and
never grants apply or publish approval. Without --out it writes JSON to stdout.
On missing or contradictory facts it writes a needs_input diagnostic to stdout,
exits 2, and writes no migrated record. A 2.3 record is passed through byte for
byte, so repeated migration is idempotent.`;
}

function parseArgs(argv) {
  const result = { input: null, facts: null, out: null, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--help" || value === "-h") {
      result.help = true;
      continue;
    }
    if (value === "--facts" || value === "--out") {
      const next = argv[index + 1];
      if (!next || next.startsWith("--")) throw new Error(`${value} requires a path`);
      result[value.slice(2)] = next;
      index += 1;
      continue;
    }
    if (value.startsWith("--facts=")) {
      result.facts = value.slice("--facts=".length);
      continue;
    }
    if (value.startsWith("--out=")) {
      result.out = value.slice("--out=".length);
      continue;
    }
    if (value.startsWith("--")) throw new Error(`unknown option ${value}`);
    if (result.input !== null) throw new Error(`unexpected positional argument ${value}`);
    result.input = value;
  }
  return result;
}

async function readStdin() {
  let value = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) value += chunk;
  return value;
}

async function readInput(path) {
  if (!path || path === "-") return readStdin();
  return readFile(resolve(path), "utf8");
}

function parseJson(raw, label) {
  try {
    const riskyInteger = /(^|[\[{,])\s*(?:"(?:[^"\\]|\\.)*"\s*:\s*)?(-?\d{16,})(?=\s*[,}\]])/g;
    for (const match of raw.matchAll(riskyInteger)) {
      const token = match[2];
      if (!Number.isSafeInteger(Number(token))) throw new Error(`${label} contains an integer outside JavaScript's lossless range`);
    }
    const value = JSON.parse(raw);
    assertSafeJsonIntegers(value, label);
    return value;
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error.message}`);
  }
}

function assertSafeJsonIntegers(value, label, path = label) {
  if (typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value)) {
    throw new Error(`${path} contains an integer outside JavaScript's lossless range`);
  }
  if (Array.isArray(value)) return value.forEach((item, index) => assertSafeJsonIntegers(item, label, `${path}[${index}]`));
  if (isObject(value)) for (const [key, child] of Object.entries(value)) assertSafeJsonIntegers(child, label, `${path}.${key}`);
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(value, field) {
  return isObject(value) && Object.prototype.hasOwnProperty.call(value, field);
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function nonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(nonEmptyString) && new Set(value).size === value.length;
}

function validCount(value) {
  return value === null || (Number.isInteger(value) && value >= 0);
}

function validNullableWindow(value) {
  return validNullableStrictTimeWindow(value);
}

function validTimeWindow(value) {
  return validStrictTimeWindow(value);
}

function need(items, path, reason) {
  if (!items.some((item) => item.path === path && item.reason === reason)) items.push({ path, reason });
}

function requireFields(value, fields, prefix, needs) {
  if (!isObject(value)) {
    need(needs, prefix, "a JSON object supplied as an explicit migration fact is required");
    return;
  }
  for (const field of fields) {
    if (!hasOwn(value, field)) need(needs, `${prefix}.${field}`, "an explicit migration fact is required");
  }
}

function rejectUnknownFields(value, allowed, prefix, needs) {
  if (!isObject(value)) return;
  for (const field of Object.keys(value)) {
    if (!allowed.has(field)) need(needs, `${prefix}.${field}`, "is not a supported migration fact; remove it rather than using migration to edit records");
  }
}

function validateSource(document, needs) {
  if (!isObject(document)) {
    need(needs, "document", "the source must be a JSON object");
    return;
  }
  for (const field of Object.keys(document)) {
    if (!SOURCE_FIELDS.has(field)) need(needs, `document.${field}`, "is not a Decision Record 2.2 top-level field and cannot be silently dropped");
  }
  if (!Array.isArray(document.decisions) || document.decisions.length === 0) {
    need(needs, "document.decisions", "a non-empty 2.2 decision array is required");
    return;
  }
  const ids = new Set();
  document.decisions.forEach((decision, index) => {
    if (!isObject(decision) || !nonEmptyString(decision.decisionId)) {
      need(needs, `document.decisions[${index}].decisionId`, "a stable non-empty decision ID is required");
      return;
    }
    if (ids.has(decision.decisionId)) need(needs, `document.decisions[${index}].decisionId`, "decision IDs must be unique before migration");
    ids.add(decision.decisionId);
  });
}

function validateModeContext(mode, context, needs) {
  if (!isObject(context)) {
    need(needs, "modeContext", "the full mode-specific context must be supplied explicitly");
    return;
  }
  if (mode === "target_site") {
    const fields = ["site", "locales", "pageTemplates", "conversionPaths", "evidenceWindow", "allowNewPages", "uiFrozen", "authorizedChangeScope"];
    requireFields(context, fields, "modeContext", needs);
    if (hasOwn(context, "site") && !nonEmptyString(context.site)) need(needs, "modeContext.site", "a non-empty site identifier is required; it is not inferred from decision scope");
    for (const field of ["locales", "pageTemplates", "conversionPaths"]) {
      if (hasOwn(context, field) && !nonEmptyStringArray(context[field])) need(needs, `modeContext.${field}`, "a non-empty unique string array is required");
    }
    if (hasOwn(context, "evidenceWindow") && !validNullableWindow(context.evidenceWindow)) need(needs, "modeContext.evidenceWindow", "an explicit {from,to} window is required; null endpoints are allowed when unavailable");
    for (const field of ["allowNewPages", "uiFrozen"]) if (hasOwn(context, field) && typeof context[field] !== "boolean") need(needs, `modeContext.${field}`, "an explicit boolean is required");
    if (hasOwn(context, "authorizedChangeScope") && !new Set(["read_only", "propose", "patch_preview"]).has(context.authorizedChangeScope)) need(needs, "modeContext.authorizedChangeScope", "must be read_only, propose, or patch_preview; apply and publish require separate records");
    return;
  }
  if (mode === "tool_library") {
    const fields = ["repository", "entrypoint", "dependencyConsumerSurface", "fixtureScope", "verificationScope", "siteMutationInScope", "seoOutcomeInScope"];
    requireFields(context, fields, "modeContext", needs);
    for (const field of ["repository", "entrypoint", "fixtureScope", "verificationScope"]) if (hasOwn(context, field) && !nonEmptyString(context[field])) need(needs, `modeContext.${field}`, "a non-empty explicit value is required");
    if (hasOwn(context, "dependencyConsumerSurface") && !nonEmptyStringArray(context.dependencyConsumerSurface)) need(needs, "modeContext.dependencyConsumerSurface", "a non-empty unique string array is required");
    if (hasOwn(context, "siteMutationInScope") && context.siteMutationInScope !== false) need(needs, "modeContext.siteMutationInScope", "tool_library migration must explicitly keep target-site mutation out of scope");
    if (hasOwn(context, "seoOutcomeInScope") && context.seoOutcomeInScope !== false) need(needs, "modeContext.seoOutcomeInScope", "tool_library migration must explicitly keep SEO outcomes out of scope");
    return;
  }
  if (mode === "research_ingestion") {
    const fields = ["fixedRevision", "claimLocators", "licenseStatus", "egressState", "supportedMechanism", "forbiddenExtrapolations", "intendedEvaluator", "siteMutationInScope", "seoOutcomeInScope"];
    requireFields(context, fields, "modeContext", needs);
    for (const field of ["fixedRevision", "licenseStatus", "egressState", "supportedMechanism"]) if (hasOwn(context, field) && !nonEmptyString(context[field])) need(needs, `modeContext.${field}`, "a non-empty explicit value is required");
    for (const field of ["claimLocators", "forbiddenExtrapolations"]) if (hasOwn(context, field) && !nonEmptyStringArray(context[field])) need(needs, `modeContext.${field}`, "a non-empty unique string array is required");
    if (hasOwn(context, "intendedEvaluator") && context.intendedEvaluator !== null && !nonEmptyString(context.intendedEvaluator)) need(needs, "modeContext.intendedEvaluator", "must be null or a non-empty explicit evaluator identifier");
    if (hasOwn(context, "siteMutationInScope") && context.siteMutationInScope !== false) need(needs, "modeContext.siteMutationInScope", "research_ingestion migration must explicitly keep target-site mutation out of scope");
    if (hasOwn(context, "seoOutcomeInScope") && context.seoOutcomeInScope !== false) need(needs, "modeContext.seoOutcomeInScope", "research_ingestion migration must explicitly keep SEO outcomes out of scope");
    return;
  }
  if (mode === "outcome_review") {
    const fields = ["intervention", "primaryMetric", "baselineWindow", "followupWindow", "instrumentation", "controlOrCounterfactual", "confounders", "guardrails", "siteMutationInScope", "seoOutcomeInScope"];
    requireFields(context, fields, "modeContext", needs);
    for (const field of ["intervention", "primaryMetric", "instrumentation", "controlOrCounterfactual"]) if (hasOwn(context, field) && !nonEmptyString(context[field])) need(needs, `modeContext.${field}`, "a non-empty explicit value is required");
    for (const field of ["confounders", "guardrails"]) if (hasOwn(context, field) && !nonEmptyStringArray(context[field])) need(needs, `modeContext.${field}`, "a non-empty unique string array is required; use an explicit statement rather than an empty assumption");
    for (const field of ["baselineWindow", "followupWindow"]) if (hasOwn(context, field) && !validTimeWindow(context[field])) need(needs, `modeContext.${field}`, "a valid ordered timestamp window is required");
    if (validTimeWindow(context.baselineWindow) && validTimeWindow(context.followupWindow) && Date.parse(context.baselineWindow.to) > Date.parse(context.followupWindow.from)) need(needs, "modeContext.followupWindow", "must begin on or after the baseline window ends");
    if (hasOwn(context, "siteMutationInScope") && context.siteMutationInScope !== false) need(needs, "modeContext.siteMutationInScope", "outcome_review cannot authorize target-site mutation");
    if (hasOwn(context, "seoOutcomeInScope") && context.seoOutcomeInScope !== true) need(needs, "modeContext.seoOutcomeInScope", "outcome_review must explicitly place SEO outcome review in scope");
  }
}

function validateReportSummary(summary, document, needs) {
  const fields = ["collection", "strongestPermittedConclusion", "topRiskOrGap", "nextAction", "approval", "decisionIds"];
  requireFields(summary, fields, "reportSummary", needs);
  if (!isObject(summary)) return;
  const collection = summary.collection;
  requireFields(collection, ["state", "window", "coverage", "observedCount", "expectedCount", "failedCount"], "reportSummary.collection", needs);
  if (isObject(collection)) {
    if (hasOwn(collection, "state") && !SUMMARY_STATES.has(collection.state)) need(needs, "reportSummary.collection.state", "must be available, partial, unavailable, or mixed");
    if (hasOwn(collection, "window") && !validNullableWindow(collection.window)) need(needs, "reportSummary.collection.window", "an explicit {from,to} window is required; null endpoints are allowed when unavailable");
    if (hasOwn(collection, "coverage") && !nonEmptyString(collection.coverage)) need(needs, "reportSummary.collection.coverage", "a non-empty evidence coverage statement is required");
    for (const field of ["observedCount", "expectedCount", "failedCount"]) if (hasOwn(collection, field) && !validCount(collection[field])) need(needs, `reportSummary.collection.${field}`, "must be a non-negative integer or null");
    if (collection.state === "unavailable" && (collection.observedCount !== 0 || !Number.isInteger(collection.failedCount) || collection.failedCount < 1)) need(needs, "reportSummary.collection", "unavailable requires observedCount=0 and failedCount>=1; the migrator will not invent an attempt count");
  }
  for (const field of ["strongestPermittedConclusion", "topRiskOrGap", "nextAction"]) if (hasOwn(summary, field) && !nonEmptyString(summary[field])) need(needs, `reportSummary.${field}`, "a non-empty explicit statement is required");
  requireFields(summary.approval, ["apply", "publish"], "reportSummary.approval", needs);
  if (isObject(summary.approval)) {
    for (const field of ["apply", "publish"]) if (hasOwn(summary.approval, field) && !APPROVAL_STATES.has(summary.approval[field])) need(needs, `reportSummary.approval.${field}`, "must be not_requested, not_approved, or requires_separate_approval; migration cannot grant approval");
  }
  if (hasOwn(summary, "decisionIds")) {
    if (!nonEmptyStringArray(summary.decisionIds)) {
      need(needs, "reportSummary.decisionIds", "a non-empty unique list of existing decision IDs is required");
    } else {
      const ids = new Set((document.decisions || []).map((decision) => decision?.decisionId));
      summary.decisionIds.forEach((id, index) => {
        if (!ids.has(id)) need(needs, `reportSummary.decisionIds[${index}]`, `references unknown decision ID ${id}`);
      });
    }
  }
}

function validateFacts(facts, document) {
  const needs = [];
  if (!isObject(facts)) {
    need(needs, "facts", "a JSON object containing mode, modeContext, and reportSummary is required");
    return needs;
  }
  rejectUnknownFields(facts, FACT_FIELDS, "facts", needs);
  requireFields(facts, ["mode", "modeContext", "reportSummary"], "facts", needs);
  if (hasOwn(facts, "mode") && !MODES.has(facts.mode)) need(needs, "mode", "must be target_site, tool_library, research_ingestion, or outcome_review");
  if (MODES.has(facts.mode)) validateModeContext(facts.mode, facts.modeContext, needs);
  validateReportSummary(facts.reportSummary, document, needs);
  return needs;
}

function migrationCompatibilityNeeds(document, facts) {
  const needs = [];
  for (const [index, decision] of (document.decisions || []).entries()) {
    const id = decision?.decisionId || `index ${index}`;
    if (["tool_library", "research_ingestion"].includes(facts.mode)) {
      if (decision?.decisionDomain === "seo_site" || !["none", "P3"].includes(decision?.priorities?.seoImpactPriority)) need(needs, `document.decisions[${index}]`, `${facts.mode} cannot preserve a target-site SEO-impact decision (${id}); review the source instead of relabeling it`);
      if (decision?.change || (decision?.observationRefs || []).length || (decision?.outcomeMetricRefs || []).length) need(needs, `document.decisions[${index}]`, `${facts.mode} cannot preserve target-site observations, changes, or outcome metrics (${id})`);
      if (decision?.outcomeEvaluation?.state !== "not_measured") need(needs, `document.decisions[${index}].outcomeEvaluation.state`, `${facts.mode} requires explicit not_measured; migration will not rewrite an old outcome state`);
    }
    if (facts.mode === "outcome_review") {
      if (decision?.decisionDomain !== "outcome") need(needs, `document.decisions[${index}].decisionDomain`, `outcome_review requires outcome decisions; migration will not relabel ${id}`);
      if (decision?.change) need(needs, `document.decisions[${index}].change`, `outcome_review cannot carry a new target-site change (${id})`);
    }
    if (facts.mode === "target_site" && decision?.decisionDomain === "seo_site" && decision?.scope?.site !== facts.modeContext?.site) need(needs, `document.decisions[${index}].scope.site`, `must match the explicitly supplied target site; migration will not rewrite ${id}`);
  }
  return needs;
}

function diagnostic(needs) {
  return {
    status: "needs_input",
    sourceSchemaVersion: SOURCE_VERSION,
    targetSchemaVersion: TARGET_VERSION,
    migratedRecordWritten: false,
    needs_input: needs
  };
}

async function atomicWrite(path, raw) {
  const target = resolve(path);
  const temporary = resolve(dirname(target), `.${randomUUID()}.decision-migration.tmp`);
  try {
    await access(target).then(() => { throw new Error(`output already exists: ${target}`); }).catch((error) => {
      if (error?.code !== "ENOENT") throw error;
    });
    await writeFile(temporary, raw, { encoding: "utf8", flag: "wx" });
    await link(temporary, target);
    await unlink(temporary);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function canonicalExistingPath(path) {
  return realpath(resolve(path));
}

async function canonicalOutputPath(path) {
  const target = resolve(path);
  return resolve(await realpath(dirname(target)), basename(target));
}

async function assertDistinctOutput(input, facts, out) {
  if (!out) return;
  const outputPath = await canonicalOutputPath(out);
  for (const [label, path] of [["input", input], ["facts", facts]]) {
    if (!path || path === "-") continue;
    if (await canonicalExistingPath(path) === outputPath) throw new Error(`--out cannot overwrite or alias the ${label} file`);
  }
}

async function validateForDestination(document, out, validateDecisionRecord) {
  if (!out) return [];
  return validateDecisionRecord(document, { file: await canonicalOutputPath(out) });
}

async function emit(raw, out) {
  if (out) {
    await atomicWrite(out, raw);
    return;
  }
  process.stdout.write(raw);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }
  const sourceRaw = await readInput(args.input);
  const document = parseJson(sourceRaw, "input");
  if (document?.schemaVersion === TARGET_VERSION) {
    const { validateDecisionRecord } = await import("./validate-decisions.mjs");
    const errors = await validateDecisionRecord(document, { file: args.input && args.input !== "-" ? resolve(args.input) : null });
    if (errors.length) throw new Error(`Decision Record 2.3 validation failed: ${errors.join(" | ")}`);
    await assertDistinctOutput(args.input, args.facts, args.out);
    const destinationErrors = await validateForDestination(document, args.out, validateDecisionRecord);
    if (destinationErrors.length) throw new Error(`Decision Record 2.3 is invalid at the output location: ${destinationErrors.join(" | ")}`);
    await emit(sourceRaw, args.out);
    return;
  }
  if (document?.schemaVersion !== SOURCE_VERSION) throw new Error(`unsupported schemaVersion ${JSON.stringify(document?.schemaVersion)}; expected 2.2 or 2.3`);

  const needs = [];
  validateSource(document, needs);
  let facts = null;
  if (!args.facts) {
    for (const path of ["mode", "modeContext", "reportSummary"]) need(needs, path, "must be supplied explicitly with --facts; it is not derivable from Decision Record 2.2");
  } else {
    facts = parseJson(await readFile(resolve(args.facts), "utf8"), "facts file");
    needs.push(...validateFacts(facts, document));
    if (!needs.length) needs.push(...migrationCompatibilityNeeds(document, facts));
  }
  if (needs.length) {
    process.stdout.write(`${JSON.stringify(diagnostic(needs), null, 2)}\n`);
    process.exitCode = 2;
    return;
  }

  const { schemaVersion: _sourceVersion, ...preserved } = document;
  const migrated = {
    schemaVersion: TARGET_VERSION,
    mode: facts.mode,
    modeContext: structuredClone(facts.modeContext),
    reportSummary: structuredClone(facts.reportSummary),
    ...preserved
  };
  const { validateDecisionRecord } = await import("./validate-decisions.mjs");
  const validationErrors = await validateDecisionRecord(migrated, { file: args.input && args.input !== "-" ? resolve(args.input) : null });
  if (validationErrors.length) {
    process.stdout.write(`${JSON.stringify(diagnostic(validationErrors.map((reason) => ({ path: "candidate", reason }))), null, 2)}\n`);
    process.exitCode = 2;
    return;
  }
  await assertDistinctOutput(args.input, args.facts, args.out);
  const destinationErrors = await validateForDestination(migrated, args.out, validateDecisionRecord);
  if (destinationErrors.length) {
    process.stdout.write(`${JSON.stringify(diagnostic(destinationErrors.map((reason) => ({ path: "output_candidate", reason }))), null, 2)}\n`);
    process.exitCode = 2;
    return;
  }
  await emit(`${JSON.stringify(migrated, null, 2)}\n`, args.out);
}

main().catch((error) => {
  console.error(`FAIL ${error.message || String(error)}`);
  process.exit(1);
});

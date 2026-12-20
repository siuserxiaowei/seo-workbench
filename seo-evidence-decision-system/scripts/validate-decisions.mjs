#!/usr/bin/env node

import { readFile, realpath } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { parseStrictIsoDateTime, validNullableStrictTimeWindow, validStrictTimeWindow } from "./strict-time.mjs";
import {
  CONCLUSION_KINDS,
  NEXT_ACTION_KINDS,
  RISK_KINDS,
  deriveSummaryProjection
} from "./summary-claim-policy.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCHEMA_PATH = resolve(ROOT, "references/decision-record.schema.json");
const SCHEMA_KEYWORDS = new Set(["$schema", "$id", "$defs", "$ref", "title", "description", "type", "required", "properties", "additionalProperties", "const", "enum", "pattern", "minLength", "minItems", "uniqueItems", "minimum", "maximum", "items"]);

const STATUS = new Set(["pass", "action_required", "needs_data", "manual_review", "blocked", "not_applicable"]);
const PRIORITY = new Set(["P0", "P1", "P2", "P3", "none"]);
const CONFIDENCE = new Set(["high", "medium", "low", "unknown"]);
const COLLECTION = new Set(["available", "partial", "unavailable"]);
const VALUE_STATE = new Set(["observed", "observed_subset", "unknown", "not_applicable"]);
const PERMISSION = new Set(["read", "propose", "patch_preview"]);
const MODES = new Set(["target_site", "tool_library", "research_ingestion", "outcome_review"]);
const OUTCOMES = new Set(["not_measured", "awaiting_followup", "observed_change", "statistically_uncertain", "likely_improvement", "causal_estimate_with_control", "regressed", "no_measurable_change"]);
const IMPLEMENTATION_STATES = ["specified", "source_present", "exported", "wired_to_reachable_entrypoint", "integration_fixture_verified", "runtime_verified", "production_observed"];
const WEAK_CLASSES = new Set(["local_heuristic", "vendor_claim", "experiment_hypothesis"]);
const RULE_CLASSES = new Set(["protocol_constraint", "official_guidance", "research_supported_mechanism", "calibrated_model", ...WEAK_CLASSES]);
const VERIFIER_SOURCE_TYPES = new Set(["verifier_run", "test_run", "implementation_receipt", "deployment_receipt", "pr_receipt"]);
const OBSERVATION_SOURCE_TYPES = new Set(["direct_http", "rendered_dom", "crawl", "gsc", "ga4", "server_log", "crux", "lighthouse", "imported_export", "live_observation", "manual_observation"]);
const DECISION_DOMAINS = new Set(["seo_site", "operations", "governance", "research", "outcome"]);
const ALLOWED_DECISION_FIELDS = new Set(["decisionId", "decisionDomain", "status", "priorities", "ruleIds", "scope", "collection", "collectionProvenance", "pageContext", "observationRefs", "ruleSupportRefs", "implementationProofRefs", "technicalVerificationRefs", "outcomeMetricRefs", "reason", "nextAction", "impact", "acceptanceCriteria", "validationMethod", "confidence", "automationPermission", "technicalVerification", "outcomeEvaluation", "implementationClaim", "pageUtility", "change", "policyBlock"]);
const ALLOWED_COLLECTION_FIELDS = new Set(["state", "valueState", "value", "observedValues", "observedCount", "expectedCount", "failedCount", "scopeComplete"]);
const HASH_RE = /^sha256:[a-f0-9]{64}$/i;

function parseOption(name) {
  const prefix = `${name}=`;
  const item = process.argv.find((value) => value.startsWith(prefix));
  return item ? resolve(item.slice(prefix.length)) : null;
}

function fail(errors, id, message) {
  errors.push(`${id}: ${message}`);
}

function nonEmptyArray(value) {
  return Array.isArray(value) && value.length > 0;
}

function validCount(value) {
  return value == null || Number.isSafeInteger(value) && value >= 0;
}

function safeCountSum(values) {
  if (!values.every((value) => Number.isSafeInteger(value) && value >= 0)) return { value: null, overflow: false };
  let value = 0;
  for (const item of values) {
    if (item > Number.MAX_SAFE_INTEGER - value) return { value: null, overflow: true };
    value += item;
  }
  return { value, overflow: false };
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function schemaTypeMatches(value, type) {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return Boolean(value && typeof value === "object" && !Array.isArray(value));
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  return typeof value === type;
}

function resolveSchemaRef(rootSchema, ref) {
  if (!String(ref || "").startsWith("#/")) throw new Error(`unsupported schema reference: ${ref}`);
  return String(ref).slice(2).split("/").reduce((node, part) => node && node[part.replace(/~1/g, "/").replace(/~0/g, "~")], rootSchema);
}

function assertSupportedSchema(schema, path = "schema") {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return;
  for (const key of Object.keys(schema)) {
    if (!SCHEMA_KEYWORDS.has(key)) throw new Error(`${path} uses unsupported JSON Schema keyword ${key}`);
  }
  for (const [key, child] of Object.entries(schema.properties || {})) assertSupportedSchema(child, `${path}.properties.${key}`);
  for (const [key, child] of Object.entries(schema.$defs || {})) assertSupportedSchema(child, `${path}.$defs.${key}`);
  if (schema.items && typeof schema.items === "object") assertSupportedSchema(schema.items, `${path}.items`);
  if (schema.additionalProperties && typeof schema.additionalProperties === "object") assertSupportedSchema(schema.additionalProperties, `${path}.additionalProperties`);
}

function validateSchemaValue(value, schema, rootSchema, path, errors) {
  if (!schema || typeof schema !== "object") return;
  if (schema.$ref) {
    const target = resolveSchemaRef(rootSchema, schema.$ref);
    if (!target) return errors.push(`${path}: unresolved schema reference ${schema.$ref}`);
    return validateSchemaValue(value, target, rootSchema, path, errors);
  }
  if (Object.prototype.hasOwnProperty.call(schema, "const") && !sameJson(value, schema.const)) errors.push(`${path}: must equal ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => sameJson(value, item))) errors.push(`${path}: must be one of ${schema.enum.join(", ")}`);
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => schemaTypeMatches(value, type))) {
      errors.push(`${path}: must have type ${types.join("|")}`);
      return;
    }
  }
  if (typeof value === "string" && Number.isInteger(schema.minLength) && value.length < schema.minLength) errors.push(`${path}: must have minLength ${schema.minLength}`);
  if (typeof value === "string" && typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: must match ${schema.pattern}`);
  if (typeof value === "number" && Number.isFinite(schema.minimum) && value < schema.minimum) errors.push(`${path}: must be >= ${schema.minimum}`);
  if (typeof value === "number" && Number.isFinite(schema.maximum) && value > schema.maximum) errors.push(`${path}: must be <= ${schema.maximum}`);
  if (Array.isArray(value)) {
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems) errors.push(`${path}: must contain at least ${schema.minItems} item(s)`);
    if (schema.uniqueItems === true && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) errors.push(`${path}: items must be unique`);
    if (schema.items) value.forEach((item, index) => validateSchemaValue(item, schema.items, rootSchema, `${path}[${index}]`, errors));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const field of schema.required || []) if (!Object.prototype.hasOwnProperty.call(value, field)) errors.push(`${path}: missing required field ${field}`);
    const properties = schema.properties || {};
    for (const [field, child] of Object.entries(properties)) if (Object.prototype.hasOwnProperty.call(value, field)) validateSchemaValue(value[field], child, rootSchema, `${path}.${field}`, errors);
    const unknown = Object.keys(value).filter((field) => !Object.prototype.hasOwnProperty.call(properties, field));
    if (schema.additionalProperties === false && unknown.length) errors.push(`${path}: unsupported fields ${unknown.join(", ")}`);
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") unknown.forEach((field) => validateSchemaValue(value[field], schema.additionalProperties, rootSchema, `${path}.${field}`, errors));
  }
}

function assertEnumSync(schema) {
  const decision = schema?.$defs?.decision?.properties || {};
  const assertions = [
    ["status", STATUS],
    ["confidence", CONFIDENCE],
    ["automationPermission", PERMISSION]
  ];
  for (const [field, runtime] of assertions) {
    const declared = new Set(decision[field]?.enum || []);
    if (declared.size !== runtime.size || [...runtime].some((value) => !declared.has(value))) throw new Error(`validator enum drift for decision.${field}`);
  }
}

function missingObjectFields(value, fields) {
  const object = value && typeof value === "object" ? value : {};
  return fields.filter((field) => !Object.prototype.hasOwnProperty.call(object, field));
}

function rejectUnknownFields(value, allowed, errors, id, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const unknown = Object.keys(value).filter((field) => !allowed.has(field));
  if (unknown.length) fail(errors, id, `${label} has unsupported fields: ${unknown.join(", ")}`);
}

function validArtifactRef(value) {
  return Boolean(value && typeof value === "object" && String(value.id || "").trim() && String(value.sourceType || "").trim() && HASH_RE.test(String(value.artifactHash || "")));
}

function hashBytes(bytes) {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

function resolveContainedPath(base, locator, label) {
  const root = resolve(base);
  const target = resolve(root, String(locator || ""));
  if (target !== root && !target.startsWith(`${root}/`)) throw new Error(`${label} locator escapes its package directory`);
  return target;
}

async function resolveContainedRealPath(base, locator, label) {
  const root = await realpath(resolve(base));
  const target = await realpath(resolve(base, String(locator || "")));
  if (target !== root && !target.startsWith(`${root}/`)) throw new Error(`${label} locator escapes its package directory`);
  return target;
}

async function verifyOptionalLedger(document, decisionFile, errors) {
  const context = { artifacts: new Map(), rules: new Map(), attesters: new Map(), ledgerPresent: false, ruleRegistryPresent: false, registryPresent: false, externalTrustRootPresent: false };
  const base = decisionFile ? dirname(resolve(decisionFile)) : process.cwd();
  if (document?.evidenceLedgerRef) {
    const ref = document.evidenceLedgerRef;
    if (!validArtifactRef(ref) || !String(ref.locator || "").trim()) {
      errors.push("document.evidenceLedgerRef: requires id, sourceType, local locator, and sha256:<64 hex> hash");
    } else {
      try {
        const path = await resolveContainedRealPath(base, ref.locator, "evidence ledger");
        const bytes = await readFile(path);
        if (hashBytes(bytes).toLowerCase() !== ref.artifactHash.toLowerCase()) throw new Error("hash mismatch");
        const ledger = JSON.parse(bytes.toString("utf8"));
        if (ledger.schemaVersion !== "1.0" || !Array.isArray(ledger.artifacts)) throw new Error("invalid ledger schema");
        context.ledgerPresent = true;
        const ledgerBase = dirname(path);
        for (const artifact of ledger.artifacts) {
          if (!artifact?.id || context.artifacts.has(artifact.id)) throw new Error(`duplicate or missing artifact id ${artifact?.id || "unknown"}`);
          if (!validArtifactRef(artifact) || !String(artifact.kind || "").trim() || !String(artifact.locator || "").trim()) throw new Error(`invalid artifact ${artifact.id}`);
          const artifactPath = await resolveContainedRealPath(ledgerBase, artifact.locator, `artifact ${artifact.id}`);
          const artifactBytes = await readFile(artifactPath);
          if (hashBytes(artifactBytes).toLowerCase() !== artifact.artifactHash.toLowerCase()) throw new Error(`hash mismatch for artifact ${artifact.id}`);
          let payload = null;
          if (artifact.mediaType === "application/json" || /\.json$/i.test(artifactPath)) payload = JSON.parse(artifactBytes.toString("utf8"));
          context.artifacts.set(artifact.id, { record: artifact, payload });
        }
      } catch (error) {
        errors.push(`document.evidenceLedgerRef: ${error.message || String(error)}`);
      }
    }
  }
  if (document?.ruleRegistryRef) {
    const ref = document.ruleRegistryRef;
    if (!validArtifactRef(ref) || !String(ref.locator || "").trim()) {
      errors.push("document.ruleRegistryRef: requires id, sourceType, local locator, and sha256:<64 hex> hash");
    } else {
      try {
        const path = await resolveContainedRealPath(base, ref.locator, "rule registry");
        const bytes = await readFile(path);
        if (hashBytes(bytes).toLowerCase() !== ref.artifactHash.toLowerCase()) throw new Error("hash mismatch");
        const registry = JSON.parse(bytes.toString("utf8"));
        if (registry.schemaVersion !== "1.0" || !Array.isArray(registry.rules)) throw new Error("invalid rule registry schema");
        context.ruleRegistryPresent = true;
        for (const rule of registry.rules) {
          if (!rule?.ruleId || context.rules.has(rule.ruleId) || rule.status !== "active" || !RULE_CLASSES.has(rule.evidenceClass)) throw new Error(`invalid, inactive, or duplicate rule ${rule?.ruleId || "unknown"}`);
          context.rules.set(rule.ruleId, rule);
        }
      } catch (error) {
        errors.push(`document.ruleRegistryRef: ${error.message || String(error)}`);
      }
    }
  }
  if (document?.externalTrustRootRef) {
    const ref = document.externalTrustRootRef;
    if (!validArtifactRef(ref) || !String(ref.locator || "").trim()) {
      errors.push("document.externalTrustRootRef: requires id, sourceType, local locator, and sha256:<64 hex> hash");
    } else {
      try {
        const path = await resolveContainedRealPath(base, ref.locator, "external trust root");
        const trustedRootPath = parseOption("--trusted-external-root");
        if (!trustedRootPath) throw new Error("external trust root requires --trusted-external-root=<pinned local path>");
        if (path !== await realpath(trustedRootPath)) throw new Error("document external trust root is not the pinned trusted root");
        const bytes = await readFile(path);
        if (hashBytes(bytes).toLowerCase() !== ref.artifactHash.toLowerCase()) throw new Error("hash mismatch");
        const root = JSON.parse(bytes.toString("utf8"));
        if (root.schemaVersion !== "1.0" || root.independent !== true || !String(root.approvedBy || "").trim()) throw new Error("invalid external trust root schema");
        context.externalTrustRootPresent = true;
      } catch (error) {
        errors.push(`document.externalTrustRootRef: ${error.message || String(error)}`);
      }
    }
  }
  if (document?.attesterRegistryRef) {
    const ref = document.attesterRegistryRef;
    if (!validArtifactRef(ref) || !String(ref.locator || "").trim()) {
      errors.push("document.attesterRegistryRef: requires id, sourceType, local locator, and sha256:<64 hex> hash");
    } else {
      try {
        const path = await resolveContainedRealPath(base, ref.locator, "attester registry");
        const trustedRegistryPath = parseOption("--trusted-attester-registry");
        if (!trustedRegistryPath) throw new Error("causal attester registry requires --trusted-attester-registry=<pinned local path>");
        if (path !== await realpath(trustedRegistryPath)) throw new Error("document attester registry is not the pinned trusted registry");
        const bytes = await readFile(path);
        if (hashBytes(bytes).toLowerCase() !== ref.artifactHash.toLowerCase()) throw new Error("hash mismatch");
        const registry = JSON.parse(bytes.toString("utf8"));
        if (registry.schemaVersion !== "1.0" || !String(registry.approvedBy || "").trim() || !Array.isArray(registry.attesters)) throw new Error("invalid attester registry schema");
        context.registryPresent = true;
        for (const attester of registry.attesters) {
          if (!attester?.id || context.attesters.has(attester.id)) throw new Error(`duplicate or missing attester id ${attester?.id || "unknown"}`);
          context.attesters.set(attester.id, attester);
        }
      } catch (error) {
        errors.push(`document.attesterRegistryRef: ${error.message || String(error)}`);
      }
    }
  }
  return context;
}

function resolveLedgerRef(ref, context, errors, id, label, expectedKind = null) {
  if (!validArtifactRef(ref)) {
    fail(errors, id, `${label} requires a sha256:<64 hex> artifact reference`);
    return null;
  }
  if (!context.ledgerPresent) {
    fail(errors, id, `${label} requires a verified evidence ledger`);
    return null;
  }
  const entry = context.artifacts.get(ref.id);
  if (!entry || entry.record.sourceType !== ref.sourceType || entry.record.artifactHash.toLowerCase() !== ref.artifactHash.toLowerCase()) {
    fail(errors, id, `${label} does not resolve to the verified evidence ledger`);
    return null;
  }
  if (expectedKind && entry.record.kind !== expectedKind) fail(errors, id, `${label} must have artifact kind ${expectedKind}`);
  return entry;
}

function requireLedgerRef(ref, context, errors, id, label, expectedKinds = null) {
  const entry = resolveLedgerRef(ref, context, errors, id, label);
  if (entry && Array.isArray(expectedKinds) && !expectedKinds.includes(entry.record.kind)) {
    fail(errors, id, `${label} must have artifact kind ${expectedKinds.join(" or ")}`);
  }
  return entry;
}

function validTimeWindow(value) {
  return validStrictTimeWindow(value);
}

function nonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every((item) => String(item || "").trim());
}

function validNullableWindow(value) {
  return validNullableStrictTimeWindow(value);
}

function validateModeContext(document, errors) {
  const mode = document?.mode;
  const context = document?.modeContext || {};
  if (!MODES.has(mode)) return errors.push("document.mode: invalid mode");
  if (mode === "target_site") {
    const required = ["site", "locales", "pageTemplates", "conversionPaths", "evidenceWindow", "allowNewPages", "uiFrozen", "authorizedChangeScope"];
    const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(context, field));
    if (missing.length) errors.push(`document.modeContext: target_site is missing ${missing.join(", ")}`);
    if (!String(context.site || "").trim() || !nonEmptyStringArray(context.locales) || !nonEmptyStringArray(context.pageTemplates) || !nonEmptyStringArray(context.conversionPaths) || !validNullableWindow(context.evidenceWindow)) errors.push("document.modeContext: target_site requires site, locale/template/conversion-path inventory, and a declared evidence window");
    if (typeof context.allowNewPages !== "boolean" || typeof context.uiFrozen !== "boolean" || !["read_only", "propose", "patch_preview"].includes(context.authorizedChangeScope)) errors.push("document.modeContext: target_site requires explicit new-page, UI-freeze, and change authority no higher than patch_preview");
  }
  if (mode === "tool_library") {
    const required = ["repository", "entrypoint", "dependencyConsumerSurface", "fixtureScope", "verificationScope", "siteMutationInScope", "seoOutcomeInScope"];
    const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(context, field));
    if (missing.length) errors.push(`document.modeContext: tool_library is missing ${missing.join(", ")}`);
    if (!String(context.repository || "").trim() || !String(context.entrypoint || "").trim() || !nonEmptyStringArray(context.dependencyConsumerSurface) || !String(context.fixtureScope || "").trim() || !String(context.verificationScope || "").trim()) errors.push("document.modeContext: tool_library requires repository, entrypoint, consumer surface, fixture scope, and verification scope");
    if (context.siteMutationInScope !== false || context.seoOutcomeInScope !== false) errors.push("document.modeContext: tool_library cannot put target-site mutation or SEO outcomes in scope");
  }
  if (mode === "research_ingestion") {
    const required = ["fixedRevision", "claimLocators", "licenseStatus", "egressState", "supportedMechanism", "forbiddenExtrapolations", "intendedEvaluator", "siteMutationInScope", "seoOutcomeInScope"];
    const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(context, field));
    if (missing.length) errors.push(`document.modeContext: research_ingestion is missing ${missing.join(", ")}`);
    if (!String(context.fixedRevision || "").trim() || !nonEmptyStringArray(context.claimLocators) || !String(context.licenseStatus || "").trim() || !String(context.egressState || "").trim() || !String(context.supportedMechanism || "").trim() || !nonEmptyStringArray(context.forbiddenExtrapolations)) errors.push("document.modeContext: research_ingestion requires revision, locators, license, egress, supported mechanism, and forbidden extrapolations");
    if (context.siteMutationInScope !== false || context.seoOutcomeInScope !== false) errors.push("document.modeContext: research_ingestion cannot put target-site mutation or SEO outcomes in scope");
  }
  if (mode === "outcome_review") {
    const required = ["intervention", "primaryMetric", "baselineWindow", "followupWindow", "instrumentation", "controlOrCounterfactual", "confounders", "guardrails", "siteMutationInScope", "seoOutcomeInScope"];
    const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(context, field));
    if (missing.length) errors.push(`document.modeContext: outcome_review is missing ${missing.join(", ")}`);
    if (!String(context.intervention || "").trim() || !String(context.primaryMetric || "").trim() || !validTimeWindow(context.baselineWindow) || !validTimeWindow(context.followupWindow) || Date.parse(context.baselineWindow?.to) > Date.parse(context.followupWindow?.from) || !String(context.instrumentation || "").trim() || !String(context.controlOrCounterfactual || "").trim() || !nonEmptyStringArray(context.confounders) || !nonEmptyStringArray(context.guardrails)) errors.push("document.modeContext: outcome_review requires an intervention, metric, ordered windows, instrumentation, control/counterfactual, confounders, and guardrails");
    if (context.siteMutationInScope !== false || context.seoOutcomeInScope !== true) errors.push("document.modeContext: outcome_review reviews outcomes without authorizing target-site mutation");
  }
}

function validateReportSummary(document, errors) {
  const summary = document?.reportSummary || {};
  const collection = summary.collection || {};
  const required = ["collection", "projection", "strongestPermittedConclusion", "topRiskOrGap", "nextAction", "approval", "decisionIds"];
  const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(summary, field));
  if (missing.length) errors.push(`document.reportSummary: missing ${missing.join(", ")}`);
  if (!["available", "partial", "unavailable", "mixed"].includes(collection.state) || !String(collection.coverage || "").trim()) errors.push("document.reportSummary: collection must state coverage and an explicit window, including null/null when unavailable");
  if (!validNullableWindow(collection.window)) errors.push("document.reportSummary: collection.window must use strict, ordered ISO date-times or two null values");
  for (const field of ["observedCount", "expectedCount", "failedCount"]) if (!validCount(collection[field])) errors.push(`document.reportSummary: collection.${field} must be a non-negative safe integer or null`);
  if (collection.state === "unavailable" && (collection.observedCount !== 0 || collection.failedCount == null || collection.failedCount < 1)) errors.push("document.reportSummary: unavailable collection must expose zero observed rows and at least one failed collection attempt");
  for (const field of ["strongestPermittedConclusion", "topRiskOrGap", "nextAction"]) if (!String(summary[field] || "").trim()) errors.push(`document.reportSummary: ${field} is required`);
  if (!summary.approval || !["not_requested", "not_approved", "requires_separate_approval"].includes(summary.approval.apply) || !["not_requested", "not_approved", "requires_separate_approval"].includes(summary.approval.publish)) errors.push("document.reportSummary: apply and publish approval states are required separately");
  if (!nonEmptyStringArray(summary.decisionIds)) errors.push("document.reportSummary: decisionIds must contain at least one validated decision");
  const materialDecisions = Array.isArray(document.decisions) ? document.decisions : [];
  const actualIds = new Set(materialDecisions.map((decision) => decision.decisionId));
  for (const id of summary.decisionIds || []) if (!actualIds.has(id)) errors.push(`document.reportSummary: unknown decisionId ${id}`);
  if (nonEmptyStringArray(summary.decisionIds) && (summary.decisionIds.length !== actualIds.size || summary.decisionIds.some((id) => !actualIds.has(id)))) {
    errors.push("document.reportSummary: decisionIds must cover every material decision in the record");
  }
  const summarized = materialDecisions.filter((decision) => (summary.decisionIds || []).includes(decision.decisionId));
  const suppliedProjection = summary.projection || {};
  if (!CONCLUSION_KINDS.has(suppliedProjection.strongestKind) || !RISK_KINDS.has(suppliedProjection.topRiskKind) || !NEXT_ACTION_KINDS.has(suppliedProjection.nextActionKind) || !String(suppliedProjection.nextActionDecisionId || "").trim()) {
    errors.push("document.reportSummary: projection must use controlled strongestKind, topRiskKind, nextActionKind, and nextActionDecisionId values");
  }
  if (summarized.length) {
    const expectedProjection = deriveSummaryProjection(document);
    if (collection.coverage !== expectedProjection.coverage) errors.push("document.reportSummary: collection.coverage must equal the controlled deterministic projection for collection.state");
    for (const field of ["strongestKind", "topRiskKind", "nextActionKind", "nextActionDecisionId"]) {
      if (suppliedProjection[field] !== expectedProjection.projection[field]) errors.push(`document.reportSummary: projection.${field} must equal deterministic all-decision projection ${expectedProjection.projection[field]}`);
    }
    for (const field of ["strongestPermittedConclusion", "topRiskOrGap", "nextAction"]) {
      if (summary[field] !== expectedProjection[field]) errors.push(`document.reportSummary: ${field} must equal the controlled deterministic projection for the summarized decisions`);
    }
  }
  const summarizedCollectionStates = summarized.map((decision) => decision.collection?.state);
  const hasIncompleteDecision = summarizedCollectionStates.some((state) => ["partial", "unavailable"].includes(state));
  const hasAvailableDecision = summarizedCollectionStates.some((state) => state === "available");
  if (hasIncompleteDecision && summary.collection?.state === "available") errors.push("document.reportSummary: available collection cannot summarize partial or unavailable decisions");
  if (hasIncompleteDecision && hasAvailableDecision && summary.collection?.state !== "mixed") errors.push("document.reportSummary: mixed decision evidence must use collection.state=mixed");
  if (summarized.length) {
    const expectedState = hasIncompleteDecision && hasAvailableDecision
      ? "mixed"
      : hasIncompleteDecision
        ? (summarizedCollectionStates.every((state) => state === "unavailable") ? "unavailable" : "partial")
        : "available";
    if (collection.state !== expectedState) errors.push(`document.reportSummary: collection.state must be derived from all material decisions as ${expectedState}`);
    const countFields = ["observedCount", "expectedCount", "failedCount"];
    for (const field of countFields) {
      const values = summarized.map((decision) => decision.collection?.[field]);
      const aggregate = safeCountSum(values);
      if (aggregate.overflow) {
        errors.push(`document.reportSummary: collection.${field} aggregate exceeds Number.MAX_SAFE_INTEGER`);
        continue;
      }
      const expectedValue = aggregate.value;
      if (collection[field] !== expectedValue) errors.push(`document.reportSummary: collection.${field} must equal the deterministic all-decision aggregate ${expectedValue === null ? "null" : expectedValue}`);
    }
  }
  if (collection.state === "available" && (!Number.isSafeInteger(collection.expectedCount) || collection.expectedCount <= 0 || collection.observedCount !== collection.expectedCount || collection.failedCount !== 0)) {
    errors.push("document.reportSummary: available requires expectedCount>0, observedCount=expectedCount, and failedCount=0");
  }
  if (["partial", "mixed"].includes(collection.state) && (!Number.isSafeInteger(collection.expectedCount) || collection.expectedCount <= 0 || !Number.isSafeInteger(collection.observedCount) || collection.observedCount < 0 || collection.observedCount > collection.expectedCount || !Number.isSafeInteger(collection.failedCount) || collection.failedCount < 0 || collection.failedCount > collection.expectedCount || collection.observedCount > collection.expectedCount - collection.failedCount)) {
    errors.push("document.reportSummary: partial or mixed collection requires a positive denominator and internally consistent counts");
  }
  if (/^(?:score|site health|health score|issues?|errors?|warnings?|rating|\d+(?:\.\d+)?%|评分|得分|健康分|站点健康|问题|错误|警告)/i.test(String(collection.coverage || "").trim())) errors.push("document.reportSummary: the screen-reader summary must begin with collection coverage, not a score or issue count");
}

function intervalDirection(outcome) {
  const interval = outcome?.interval || {};
  const lower = Number(interval.lower);
  const upper = Number(interval.upper);
  const neutral = Number(interval.neutral);
  if (![lower, upper, neutral].every(Number.isFinite) || lower > upper) return "invalid";
  if (lower > neutral) return "increase";
  if (upper < neutral) return "decrease";
  return "crosses_neutral";
}

function validateObservedValue(value, errors, id, path) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((child, index) => validateObservedValue(child, errors, id, `${path}[${index}]`));
    return;
  }
  const keys = Object.keys(value);
  const observedValueFields = ["state", "value", "unit", "sourceRef", "observedAt"];
  const observedValueShape = observedValueFields.some((field) => keys.includes(field));
  if (observedValueShape) {
    const missing = observedValueFields.filter((field) => !keys.includes(field));
    if (missing.length) fail(errors, id, `${path} looks like an observed value but is missing ${missing.join(", ")}`);
    if (!VALUE_STATE.has(value.state)) fail(errors, id, `${path}.state is invalid`);
    if (["unknown", "not_applicable"].includes(value.state) && value.value !== null) fail(errors, id, `${path} ${value.state} must keep value=null`);
    if (["observed", "observed_subset"].includes(value.state) && value.value == null) fail(errors, id, `${path} ${value.state} requires a value`);
    if (["observed", "observed_subset"].includes(value.state) && (!String(value.sourceRef || "").trim() || !String(value.observedAt || "").trim())) fail(errors, id, `${path} observed values require sourceRef and observedAt`);
  }
  for (const [key, child] of Object.entries(value)) if (child && typeof child === "object") validateObservedValue(child, errors, id, `${path}.${key}`);
}

function validateUxArtifact(entry, errors, id, field) {
  if (!entry?.payload || typeof entry.payload !== "object" || Array.isArray(entry.payload)) return fail(errors, id, `${field} must resolve to a structured JSON artifact`);
  const payload = entry.payload;
  if (field === "landmarkCtaDiffRef") {
    const required = ["landmarksUnchanged", "headingOrderValid", "primaryCtaCountBefore", "primaryCtaCountAfter", "overlapCount", "clippedElementCount", "firstViewportShiftPx"];
    const countFields = ["primaryCtaCountBefore", "primaryCtaCountAfter", "overlapCount", "clippedElementCount"];
    if (required.some((key) => !Object.prototype.hasOwnProperty.call(payload, key)) || countFields.some((key) => !Number.isSafeInteger(payload[key]) || payload[key] < 0) || payload.landmarksUnchanged !== true || payload.headingOrderValid !== true || payload.primaryCtaCountBefore !== payload.primaryCtaCountAfter || payload.overlapCount !== 0 || payload.clippedElementCount !== 0 || !Number.isSafeInteger(payload.firstViewportShiftPx) || payload.firstViewportShiftPx !== 0) {
      fail(errors, id, "landmark/CTA artifact must prove unchanged landmarks and CTA count, valid heading order, zero overlap/clipping, and zero first-viewport shift");
    }
  }
  if (field === "accessibilityRef") {
    const requiredTrue = ["keyboardPass", "focusOrderPass", "accessibleNamesPass", "landmarksPass", "liveRegionsPass", "reflowPass", "textSpacingPass", "screenReaderPathReviewed"];
    if (requiredTrue.some((key) => payload[key] !== true) || !Array.isArray(payload.regressions) || payload.regressions.length !== 0 || !String(payload.screenReaderReviewer || "").trim()) {
      fail(errors, id, "accessibility artifact must cover keyboard, focus, names, landmarks, live regions, reflow, text spacing, named screen-reader review, and zero regressions");
    }
  }
  if (["desktopScreenshotRef", "mobileScreenshotRef"].includes(field)) {
    const expectedViewport = field === "desktopScreenshotRef" ? "1440x900" : "390x844";
    if (payload.viewport !== expectedViewport || payload.rendered !== true || payload.blank !== false || !String(payload.imageSha256 || "").match(HASH_RE)) fail(errors, id, `${field} must contain a rendered nonblank ${expectedViewport} screenshot receipt and image hash`);
  }
  if (["visibleDomDiffRef", "firstViewportRef", "ctaInventoryRef"].includes(field)) {
    if (!String(payload.checkType || "").trim() || payload.passed !== true || !Number.isInteger(payload.assertions) || payload.assertions <= 0 || payload.failures !== 0) fail(errors, id, `${field} must contain a structured passing UX guard with nonzero assertions and zero failures`);
  }
}

function validateDecision(decision, errors, context, document) {
  const id = String(decision?.decisionId || "decision_without_id");
  if (!decision || typeof decision !== "object") return fail(errors, id, "decision must be an object");
  if (!decision.decisionId) fail(errors, id, "decisionId is required");
  rejectUnknownFields(decision, ALLOWED_DECISION_FIELDS, errors, id, "decision");
  if (!DECISION_DOMAINS.has(decision.decisionDomain)) fail(errors, id, "invalid decisionDomain");
  if (!STATUS.has(decision.status)) fail(errors, id, "invalid status");
  const priorities = decision.priorities || {};
  const missingPriorities = missingObjectFields(priorities, ["seoImpactPriority", "operationalPriority", "reviewPriority", "releaseBlocking", "releaseBlockReason"]);
  if (missingPriorities.length) fail(errors, id, `priorities is missing: ${missingPriorities.join(", ")}`);
  for (const field of ["seoImpactPriority", "operationalPriority", "reviewPriority"]) {
    if (!PRIORITY.has(priorities[field])) fail(errors, id, `invalid priorities.${field}`);
  }
  if (typeof priorities.releaseBlocking !== "boolean") fail(errors, id, "priorities.releaseBlocking must be boolean");
  if (decision.decisionDomain !== "seo_site" && !["none", "P3"].includes(priorities.seoImpactPriority)) fail(errors, id, "operational, governance, research, and outcome urgency cannot masquerade as SEO P0/P1/P2");
  if (priorities.releaseBlocking === true) {
    if (!String(priorities.releaseBlockReason || "").trim()) fail(errors, id, "releaseBlocking requires releaseBlockReason");
    if (!String(decision.policyBlock?.policyId || "").trim() || !String(decision.policyBlock?.blockType || "").trim() || !nonEmptyArray(decision.policyBlock?.evidenceRefs)) fail(errors, id, "releaseBlocking requires a structured policyBlock");
    for (const ref of decision.policyBlock?.evidenceRefs || []) {
      requireLedgerRef(ref, context, errors, id, "policyBlock evidenceRef", ["approved_release_policy", "policy_violation_observation"]);
    }
  } else if (decision.policyBlock) {
    fail(errors, id, "policyBlock is present while releaseBlocking=false");
  }
  if (!CONFIDENCE.has(decision.confidence)) fail(errors, id, "invalid confidence");
  if (!Array.isArray(decision.ruleIds)) fail(errors, id, "ruleIds must be an array");
  if (!String(decision.reason || "").trim()) fail(errors, id, "reason is required");
  if (!String(decision.nextAction || "").trim()) fail(errors, id, "nextAction is required");
  if (!PERMISSION.has(decision.automationPermission)) fail(errors, id, "invalid automationPermission");
  const mode = document?.mode;
  if (["tool_library", "research_ingestion"].includes(mode)) {
    if (decision.decisionDomain === "seo_site" || !["none", "P3"].includes(priorities.seoImpactPriority)) fail(errors, id, `${mode} decisions cannot claim target-site SEO impact`);
    if (decision.change || nonEmptyArray(decision.observationRefs) || nonEmptyArray(decision.outcomeMetricRefs)) fail(errors, id, `${mode} decisions cannot include target-site observations, changes, or outcome metrics`);
    if (decision.outcomeEvaluation?.state !== "not_measured") fail(errors, id, `${mode} decisions must use outcomeEvaluation.state=not_measured`);
  }
  if (mode === "outcome_review") {
    if (decision.decisionDomain !== "outcome") fail(errors, id, "outcome_review decisions must use decisionDomain=outcome");
    if (decision.change) fail(errors, id, "outcome_review cannot authorize a new target-site change");
  }
  if (mode === "target_site" && decision.decisionDomain === "seo_site" && decision.scope?.site !== document.modeContext?.site) fail(errors, id, "target_site decision scope must match modeContext.site");
  validateObservedValue(decision.collection?.value, errors, id, "collection.value");
  for (const [metric, observedValue] of Object.entries(decision.collection?.observedValues || {})) validateObservedValue(observedValue, errors, id, `collection.observedValues.${metric}`);

  const scope = decision.scope || {};
  const collection = decision.collection || {};
  const missingScope = missingObjectFields(decision.scope, ["site", "environment", "observedAt", "affectedCount", "totalCount"]);
  const missingCollection = missingObjectFields(decision.collection, ["state", "valueState", "value", "observedCount", "expectedCount", "failedCount", "scopeComplete"]);
  rejectUnknownFields(decision.collection, ALLOWED_COLLECTION_FIELDS, errors, id, "collection");
  if (missingScope.length) fail(errors, id, `scope is missing: ${missingScope.join(", ")}`);
  if (missingCollection.length) fail(errors, id, `collection is missing: ${missingCollection.join(", ")}`);
  if (!COLLECTION.has(collection.state)) fail(errors, id, "invalid collection.state");
  if (!VALUE_STATE.has(collection.valueState)) fail(errors, id, "invalid collection.valueState");
  for (const field of ["observedCount", "expectedCount", "failedCount"]) {
    if (!validCount(collection[field])) fail(errors, id, `collection.${field} must be a non-negative safe integer or null`);
  }
  for (const field of ["affectedCount", "totalCount"]) {
    if (!validCount(scope[field])) fail(errors, id, `scope.${field} must be a non-negative safe integer or null`);
  }
  if (scope.affectedCount != null && scope.totalCount != null && scope.affectedCount > scope.totalCount) fail(errors, id, "affectedCount exceeds totalCount");

  for (const field of ["observationRefs", "ruleSupportRefs", "implementationProofRefs", "technicalVerificationRefs", "outcomeMetricRefs"]) {
    if (!Array.isArray(decision[field])) fail(errors, id, `${field} must be an array`);
  }
  for (const ref of decision.observationRefs || []) {
    if (!validArtifactRef(ref) || !OBSERVATION_SOURCE_TYPES.has(ref.sourceType) || ref.evidenceClass) fail(errors, id, "each observationRef requires an allowed observation sourceType, artifactHash, and no rule evidenceClass");
  }
  for (const ref of decision.ruleSupportRefs || []) {
    if (!ref || !String(ref.id || "").trim() || !RULE_CLASSES.has(ref.evidenceClass)) fail(errors, id, "each ruleSupportRef requires id and a registry evidenceClass");
  }
  const contextSensitive = decision.decisionDomain === "seo_site" && (
    Boolean(decision.change)
    || (decision.ruleIds || []).some((ruleId) => /content|metadata|schema|internal.?link|index.?worth|canonical|heading|title|description/i.test(ruleId))
  );
  if (contextSensitive) {
    const pageContext = decision.pageContext || {};
    const required = ["pageType", "pageRole", "locale", "mappingSource", "mappingApproved", "pageJob", "primaryTask", "primaryCTA", "screenReaderPath", "uiFrozen"];
    if (required.some((field) => !Object.prototype.hasOwnProperty.call(pageContext, field) || (typeof pageContext[field] === "string" && !pageContext[field].trim()))) fail(errors, id, "page-sensitive SEO decisions require complete pageContext");
    if (["inferred", "generic_fallback"].includes(pageContext.mappingSource) && (decision.status === "blocked" || ["P0", "P1"].includes(priorities.seoImpactPriority))) fail(errors, id, "inferred or generic page context cannot create P0/P1 or blocked decisions");
  }
  if (decision.collectionProvenance) {
    const provenance = decision.collectionProvenance;
    const required = ["mode", "connector", "connectorVersion", "destinationHosts", "dataCategories", "credentialState", "disclosureState", "consentState", "requestLogRef", "publicProxyUsed"];
    if (required.some((field) => !Object.prototype.hasOwnProperty.call(provenance, field))) fail(errors, id, "collectionProvenance is incomplete");
    if (provenance.publicProxyUsed === true) fail(errors, id, "public proxy egress is forbidden");
    if ((provenance.destinationHosts || []).length && (!["disclosed"].includes(provenance.disclosureState) || !["approved", "not_required"].includes(provenance.consentState))) fail(errors, id, "network egress requires destination disclosure and consent");
    if ((provenance.destinationHosts || []).length) requireLedgerRef(provenance.requestLogRef, context, errors, id, "collectionProvenance.requestLogRef", ["egress_request_log"]);
  }
  for (const field of ["implementationProofRefs", "technicalVerificationRefs", "outcomeMetricRefs"]) {
    for (const ref of decision[field] || []) {
      if (!validArtifactRef(ref)) fail(errors, id, `each ${field} item requires id, sourceType, and artifactHash`);
    }
  }

  if (collection.state === "unavailable") {
    if (collection.valueState !== "unknown") fail(errors, id, "unavailable collection must have valueState=unknown");
    if (decision.status !== "needs_data") fail(errors, id, "unavailable collection must fail closed to needs_data");
    if (collection.value !== null) fail(errors, id, "unavailable collection must keep value=null");
    if (collection.scopeComplete !== false) fail(errors, id, "unavailable collection must set scopeComplete=false");
  }
  if (collection.observedCount != null && collection.expectedCount != null && collection.observedCount > collection.expectedCount) {
    fail(errors, id, "collection.observedCount exceeds expectedCount");
  }
  if (collection.observedCount != null && collection.failedCount != null && collection.expectedCount != null && collection.observedCount > collection.expectedCount - collection.failedCount) {
    fail(errors, id, "observedCount plus failedCount exceeds expectedCount");
  }
  if (collection.state === "partial") {
    if (!["observed_subset", "unknown"].includes(collection.valueState)) fail(errors, id, "partial collection must be observed_subset or unknown");
    if (["pass", "blocked"].includes(decision.status)) fail(errors, id, "partial collection cannot support full-scope pass or blocked");
    if (collection.observedCount == null || collection.expectedCount == null || collection.failedCount == null) fail(errors, id, "partial collection requires observed, expected, and failed counts");
    if (collection.scopeComplete !== false) fail(errors, id, "partial collection must set scopeComplete=false");
    if (!Number.isSafeInteger(collection.expectedCount) || collection.expectedCount <= 0 || collection.observedCount !== collection.expectedCount - collection.failedCount) fail(errors, id, "partial collection requires expectedCount>0 and observedCount+failedCount=expectedCount");
  }
  if (collection.valueState === "unknown") {
    if (collection.value !== null) fail(errors, id, "unknown valueState must keep value=null");
    if (!["needs_data", "manual_review"].includes(decision.status)) fail(errors, id, "unknown valueState must fail closed to needs_data or manual_review");
    if (collection.scopeComplete !== false) fail(errors, id, "unknown valueState must set scopeComplete=false");
  }
  if (collection.valueState === "observed_subset") {
    if (collection.scopeComplete !== false) fail(errors, id, "observed_subset must set scopeComplete=false");
    if (["pass", "blocked", "not_applicable"].includes(decision.status)) fail(errors, id, "observed_subset cannot support full-scope pass, blocked, or not_applicable");
  }
  for (const [metric, observedValue] of Object.entries(collection.observedValues || {})) {
    if (!observedValue || typeof observedValue !== "object" || !["observed", "observed_subset", "unknown", "not_applicable"].includes(observedValue.state)) fail(errors, id, `collection.observedValues.${metric} must use the observed-value contract`);
    if (["unknown", "not_applicable"].includes(observedValue?.state) && observedValue.value !== null) fail(errors, id, `collection.observedValues.${metric} ${observedValue.state} must keep value=null`);
  }
  if (collection.valueState === "not_applicable") {
    if (collection.value !== null) fail(errors, id, "not_applicable valueState must keep value=null");
    if (collection.state !== "available" || collection.scopeComplete !== true || collection.failedCount !== 0 || collection.observedCount !== collection.expectedCount || !Number.isSafeInteger(collection.expectedCount) || collection.expectedCount <= 0) {
      fail(errors, id, "not_applicable requires complete available coverage with zero failures");
    }
    if (!nonEmptyArray(decision.ruleIds) || !nonEmptyArray(decision.ruleSupportRefs)) fail(errors, id, "not_applicable requires an applicability rule and rule support");
  }
  if (collection.state === "available" && collection.valueState === "observed") {
    if (collection.scopeComplete !== true) fail(errors, id, "available observed collection requires scopeComplete=true");
    if (!Number.isSafeInteger(collection.expectedCount) || collection.expectedCount <= 0) fail(errors, id, "complete available collection requires expectedCount>0");
    if (!Number.isSafeInteger(collection.observedCount) || !Number.isSafeInteger(collection.failedCount) || collection.failedCount !== 0 || collection.observedCount !== collection.expectedCount) {
      fail(errors, id, "complete available collection requires observedCount=expectedCount and failedCount=0");
    }
    if (collection.value === null || collection.value === undefined) fail(errors, id, "available observed collection requires a measured value; a real zero or false is allowed");
  }
  if (decision.status === "pass" && (collection.state !== "available" || !["observed", "not_applicable"].includes(collection.valueState))) {
    fail(errors, id, "pass requires available collection and observed/not_applicable value state");
  }

  if (["P0", "P1"].includes(priorities.seoImpactPriority)) {
    if (!["action_required", "blocked"].includes(decision.status)) fail(errors, id, "SEO P0/P1 require action_required or blocked status");
    if (decision.decisionDomain !== "seo_site") fail(errors, id, "SEO P0/P1 require decisionDomain=seo_site");
    if (collection.state !== "available" || collection.valueState !== "observed") fail(errors, id, "P0/P1 require complete available observation");
    if (scope.environment !== "production") fail(errors, id, "P0/P1 require production scope");
    if (parseStrictIsoDateTime(scope.observedAt) === null) fail(errors, id, "P0/P1 require a valid observedAt timestamp");
    if (!Number.isSafeInteger(scope.affectedCount) || scope.affectedCount <= 0 || !Number.isSafeInteger(scope.totalCount) || scope.totalCount <= 0) fail(errors, id, "P0/P1 require a positive affected count and denominator");
    if (!nonEmptyArray(decision.ruleIds) || !(decision.ruleSupportRefs || []).some((ref) => !WEAK_CLASSES.has(ref.evidenceClass))) fail(errors, id, "P0/P1 require a stable rule and at least one non-weak rule source");
    if (!context.ruleRegistryPresent || !decision.ruleIds.every((ruleId) => context.rules.has(ruleId))) fail(errors, id, "P0/P1 require every ruleId to resolve to an active rule registry");
    if (!nonEmptyArray(decision.observationRefs)) fail(errors, id, "P0/P1 require a direct target-site observation artifact with allowed sourceType and hash");
    for (const ref of decision.observationRefs || []) requireLedgerRef(ref, context, errors, id, "P0/P1 observationRef", ["target_observation"]);
    if ((decision.ruleSupportRefs || []).some((ref) => ref && WEAK_CLASSES.has(ref.evidenceClass))) fail(errors, id, "heuristic/vendor/hypothesis support cannot participate in P0/P1");
    if (decision.confidence !== "high") fail(errors, id, "P0/P1 require high confidence");
    if (!String(decision.acceptanceCriteria || "").trim() || !String(decision.validationMethod || "").trim() || !String(decision.impact || "").trim()) {
      fail(errors, id, "P0/P1 require impact, acceptanceCriteria, and validationMethod");
    }
  }
  if (decision.status === "blocked" && priorities.releaseBlocking !== true) {
    if (!nonEmptyArray(decision.observationRefs)) {
      fail(errors, id, "blocked status requires a direct target-site observation artifact; vendor or heuristic support is insufficient");
    }
    for (const ref of decision.observationRefs || []) requireLedgerRef(ref, context, errors, id, "blocked observationRef", ["target_observation"]);
    if ((decision.ruleSupportRefs || []).some((ref) => ref && WEAK_CLASSES.has(ref.evidenceClass))) fail(errors, id, "weak rule support cannot participate in blocked decisions");
  }
  if ((decision.observationRefs || []).some((ref) => ref && ref.evidenceClass)) fail(errors, id, "observationRefs cannot carry rule evidenceClass values");
  if ((decision.ruleSupportRefs || []).some((ref) => ref && WEAK_CLASSES.has(ref.evidenceClass) && ref.decisive === true)) fail(errors, id, "weak rule support cannot be decisive");

  const technical = decision.technicalVerification || {};
  const missingTechnical = missingObjectFields(decision.technicalVerification, ["state", "receipts"]);
  if (missingTechnical.length) fail(errors, id, `technicalVerification is missing: ${missingTechnical.join(", ")}`);
  if (!["not_run", "passed", "failed", "indeterminate"].includes(technical.state)) fail(errors, id, "invalid technicalVerification.state");
  if (technical.state === "passed") {
    if (!nonEmptyArray(technical.receipts)) fail(errors, id, "technical PASS requires receipts");
    for (const receipt of technical.receipts || []) {
      if (!receipt || !receipt.id || !HASH_RE.test(String(receipt.sourceHash || "")) || !receipt.entrypoint || !receipt.verifierKind || !Number.isInteger(receipt.assertions) || receipt.assertions <= 0 || receipt.failures !== 0) {
        fail(errors, id, "each technical PASS receipt needs id, sha256 sourceHash, entrypoint, verifierKind, assertions>0, and failures=0");
      }
      const receiptRef = (decision.technicalVerificationRefs || []).find((ref) => ref.id === receipt?.id);
      const receiptEntry = requireLedgerRef(receiptRef, context, errors, id, "technical PASS receipt", ["technical_verification_receipt"]);
      if (receiptEntry?.payload && (receiptEntry.payload.verdict !== "pass" || !Number.isInteger(receiptEntry.payload.assertions) || receiptEntry.payload.assertions <= 0 || receiptEntry.payload.failures !== 0 || receiptEntry.payload.entrypoint !== receipt.entrypoint || receiptEntry.payload.sourceHash !== receipt.sourceHash)) {
        fail(errors, id, "technical PASS receipt payload must bind the entrypoint/source hash and contain verdict=pass, assertions>0, failures=0");
      }
    }
  }

  const outcome = decision.outcomeEvaluation || {};
  const missingOutcome = missingObjectFields(decision.outcomeEvaluation, ["state", "causalLanguageAllowed"]);
  if (missingOutcome.length) fail(errors, id, `outcomeEvaluation is missing: ${missingOutcome.join(", ")}`);
  if (!OUTCOMES.has(outcome.state)) fail(errors, id, "invalid outcomeEvaluation.state");
  if (!["not_measured", "awaiting_followup"].includes(outcome.state) && !nonEmptyArray(decision.outcomeMetricRefs)) fail(errors, id, "measured outcome state requires outcomeMetricRefs");
  if (outcome.state === "not_measured" && nonEmptyArray(decision.outcomeMetricRefs)) fail(errors, id, "not_measured cannot include outcomeMetricRefs");
  if ((decision.outcomeMetricRefs || []).some((ref) => ref && VERIFIER_SOURCE_TYPES.has(ref.sourceType))) {
    fail(errors, id, "verifier, test, implementation, deployment, or PR receipts are never outcome metrics");
  }
  if (["likely_improvement", "causal_estimate_with_control", "regressed", "no_measurable_change"].includes(outcome.state)) {
    const requiredMeasurement = ["primaryMetricDeclared", "comparableWindow", "instrumentationValid", "intervalPresent"];
    if (requiredMeasurement.some((field) => outcome[field] !== true)) fail(errors, id, `${outcome.state} requires a declared primary metric, comparable window, valid instrumentation, and interval`);
  }
  const structuredInferenceStates = new Set(["likely_improvement", "causal_estimate_with_control", "regressed", "no_measurable_change"]);
  if (structuredInferenceStates.has(outcome.state)) {
    const requiredFields = ["primaryMetric", "expectedDirection", "baselineWindow", "followupWindow", "inferenceModel", "interval", "definitionArtifactRef", "outcomeArtifactRef"];
    const missing = requiredFields.filter((field) => !outcome[field]);
    if (missing.length) fail(errors, id, `${outcome.state} requires structured inference fields: ${missing.join(", ")}`);
    const interval = outcome.interval || {};
    if (![interval.lower, interval.upper, interval.neutral, interval.confidenceLevel].every((value) => Number.isFinite(Number(value))) || Number(interval.lower) > Number(interval.upper) || Number(interval.confidenceLevel) < 0.95) {
      fail(errors, id, `${outcome.state} requires a valid 95% or stronger interval`);
    }
    if (!validArtifactRef(outcome.definitionArtifactRef) || !validArtifactRef(outcome.outcomeArtifactRef)) fail(errors, id, `${outcome.state} requires hashed source-bound definition and outcome artifacts`);
    const adapter = outcome.inferenceModel || {};
    const allowedModels = new Set(["bootstrap_ci", "bayesian_structural_time_series", "difference_in_differences", "equivalence_tost"]);
    if (!allowedModels.has(adapter.method)) fail(errors, id, `${outcome.state} requires an allowlisted inference-model adapter`);
    if (outcome.state !== "causal_estimate_with_control") {
      requireLedgerRef(outcome.definitionArtifactRef, context, errors, id, "definitionArtifactRef", ["outcome_definition", "experiment_definition"]);
      requireLedgerRef(outcome.outcomeArtifactRef, context, errors, id, "outcomeArtifactRef", ["outcome_snapshot"]);
    }
    if (!validTimeWindow(outcome.baselineWindow) || !validTimeWindow(outcome.followupWindow) || Date.parse(outcome.baselineWindow.to) > Date.parse(outcome.followupWindow.from)) {
      fail(errors, id, `${outcome.state} requires valid, ordered, non-overlapping baseline and follow-up windows`);
    }
  }
  if (outcome.state === "likely_improvement") {
    if (outcome.confoundersReviewed !== true) fail(errors, id, "likely_improvement requires reviewed confounders");
    if (!["increase", "decrease"].includes(outcome.expectedDirection) || intervalDirection(outcome) !== outcome.expectedDirection) {
      fail(errors, id, "likely_improvement requires a 95% interval wholly on the predeclared beneficial side of neutral");
    }
  }
  if (outcome.state === "regressed") {
    const adverseDirection = outcome.expectedDirection === "increase" ? "decrease" : outcome.expectedDirection === "decrease" ? "increase" : null;
    if (!adverseDirection || intervalDirection(outcome) !== adverseDirection) {
      fail(errors, id, "regressed requires a 95% interval wholly on the adverse side of the predeclared direction");
    }
  }
  if (outcome.state === "no_measurable_change") {
    if (outcome.measurementSensitivityReviewed !== true) fail(errors, id, "no_measurable_change requires reviewed measurement sensitivity");
    if (!validArtifactRef(outcome.measurementSensitivityArtifactRef)) fail(errors, id, "no_measurable_change requires a hashed measurement-sensitivity review artifact");
    requireLedgerRef(outcome.measurementSensitivityArtifactRef, context, errors, id, "measurementSensitivityArtifactRef", ["measurement_sensitivity_review"]);
    if (!outcome.equivalenceTest) {
      fail(errors, id, "no_measurable_change requires a predeclared equivalence test");
    } else {
      const bounds = outcome.equivalenceTest.predeclaredBounds || {};
      const interval = outcome.interval || {};
      if (outcome.equivalenceTest.passed !== true || !outcome.equivalenceTest.method || !Number.isFinite(Number(bounds.lower)) || !Number.isFinite(Number(bounds.upper)) || Number(bounds.lower) >= Number(bounds.upper) || Number(bounds.lower) >= Number(interval.neutral) || Number(bounds.upper) <= Number(interval.neutral) || Number(interval.lower) < Number(bounds.lower) || Number(interval.upper) > Number(bounds.upper)) {
        fail(errors, id, "an equivalence claim requires a passing predeclared test with the interval inside its bounds");
      }
    }
  }
  if (outcome.state === "causal_estimate_with_control") {
    if (!context.externalTrustRootPresent) fail(errors, id, "causal language requires a pinned independent external trust root");
    const required = ["implementationProofTraceable", "sourceBoundDefinition", "sourceBoundOutcome", "measurementAfterBaseline", "directionConsistent", "computationReceiptValid", "controlPresent", "pretrendPassed", "diagnosticsPassed", "guardrailsPassed", "confoundersReviewed", "intervalPresent"];
    if (required.some((field) => outcome[field] !== true)) fail(errors, id, "causal state requires traceable implementation proof, source-bound definition/outcome artifacts, post-change timing, direction consistency, a valid computation receipt, control, pretrend, diagnostics, guardrails, confounder review, and interval");
    if (outcome.causalLanguageAllowed !== true) fail(errors, id, "causal state must explicitly allow causal language");
    if (!["increase", "decrease"].includes(outcome.expectedDirection) || intervalDirection(outcome) !== outcome.expectedDirection) fail(errors, id, "causal estimate interval must exclude neutral in the predeclared beneficial direction");
    for (const field of ["implementationArtifactRef", "controlArtifactRef", "diagnosticsArtifactRef", "confounderReviewArtifactRef", "guardrailArtifactRef", "computationReceiptRef"]) {
      if (!validArtifactRef(outcome[field])) fail(errors, id, `causal state requires hashed ${field}`);
    }
    const definition = resolveLedgerRef(outcome.definitionArtifactRef, context, errors, id, "definitionArtifactRef", "experiment_definition");
    const result = resolveLedgerRef(outcome.outcomeArtifactRef, context, errors, id, "outcomeArtifactRef", "outcome_snapshot");
    const implementation = resolveLedgerRef(outcome.implementationArtifactRef, context, errors, id, "implementationArtifactRef", "implementation_receipt");
    resolveLedgerRef(outcome.controlArtifactRef, context, errors, id, "controlArtifactRef", "control_snapshot");
    resolveLedgerRef(outcome.diagnosticsArtifactRef, context, errors, id, "diagnosticsArtifactRef", "model_diagnostics");
    resolveLedgerRef(outcome.confounderReviewArtifactRef, context, errors, id, "confounderReviewArtifactRef", "confounder_review");
    resolveLedgerRef(outcome.guardrailArtifactRef, context, errors, id, "guardrailArtifactRef", "guardrail_snapshot");
    const receiptEntry = resolveLedgerRef(outcome.computationReceiptRef, context, errors, id, "computationReceiptRef", "computation_receipt");
    if (!definition?.payload || !result?.payload || !implementation?.payload || !receiptEntry?.payload) {
      fail(errors, id, "causal definition, outcome, implementation, and receipt artifacts must contain JSON payloads");
    } else {
      const receipt = receiptEntry.payload;
      const attester = context.attesters.get(receipt.verifierId);
      if (!context.registryPresent || !attester || attester.status !== "active" || !attester.roles?.includes("computation_verifier")) fail(errors, id, "causal receipt requires an active registered computation verifier");
      if (receipt.verifierId === result.payload.generatedBy) fail(errors, id, "an outcome generator cannot self-attest its computation receipt");
      if (receipt.verified !== true || receipt.verdict !== "pass" || !Number.isInteger(receipt.assertions) || receipt.assertions <= 0 || receipt.failures !== 0) fail(errors, id, "causal receipt requires verified=true, verdict=pass, assertions>0, failures=0");
      const requiredInputs = [outcome.definitionArtifactRef.id, outcome.implementationArtifactRef.id, outcome.controlArtifactRef.id, outcome.diagnosticsArtifactRef.id, outcome.confounderReviewArtifactRef.id, outcome.guardrailArtifactRef.id];
      if (!requiredInputs.every((artifactId) => receipt.inputArtifactIds?.includes(artifactId)) || receipt.outputArtifactId !== outcome.outcomeArtifactRef.id) fail(errors, id, "causal receipt must bind every causal input and the outcome artifact");
      if (!validTimeWindow(definition.payload.baselineWindow) || !validTimeWindow(definition.payload.followupWindow) || definition.payload.site !== scope.site || definition.payload.primaryMetric !== outcome.primaryMetric || result.payload.experimentId !== definition.payload.experimentId || result.payload.site !== scope.site || result.payload.primaryMetric !== outcome.primaryMetric) fail(errors, id, "causal artifacts do not match the decision site, metric, experiment, or windows");
      const declaredAt = Date.parse(definition.payload.declaredAt);
      const appliedAt = Date.parse(implementation.payload.appliedAt);
      const generatedAt = Date.parse(result.payload.generatedAt);
      if (![declaredAt, appliedAt, generatedAt].every(Number.isFinite) || declaredAt >= appliedAt || generatedAt <= appliedAt || Date.parse(definition.payload.followupWindow.from) < appliedAt) fail(errors, id, "causal definition must predate implementation and outcome/follow-up must follow it");
    }
  } else if (outcome.causalLanguageAllowed === true) {
    fail(errors, id, "causal language is forbidden outside causal_estimate_with_control");
  }
  if (technical.state === "passed" && !nonEmptyArray(decision.outcomeMetricRefs) && !["not_measured", "awaiting_followup"].includes(outcome.state)) {
    fail(errors, id, "technical PASS without later metrics must remain awaiting_followup");
  }

  const implementation = decision.implementationClaim;
  if (implementation) {
    const index = IMPLEMENTATION_STATES.indexOf(implementation.state);
    if (index < 0) fail(errors, id, "invalid implementationClaim.state");
    if (index >= IMPLEMENTATION_STATES.indexOf("runtime_verified")) {
      if (!implementation.entrypoint || !HASH_RE.test(String(implementation.sourceHash || "")) || !implementation.receiptId) fail(errors, id, "runtime_verified requires entrypoint, sha256 sourceHash, and receiptId");
      if (!nonEmptyArray(decision.implementationProofRefs)) fail(errors, id, "runtime_verified requires implementationProofRefs");
      if (technical.state !== "passed") fail(errors, id, "runtime_verified requires technicalVerification=passed");
      const boundReceipt = (technical.receipts || []).find((receipt) => receipt?.id === implementation.receiptId);
      if (!boundReceipt || boundReceipt.entrypoint !== implementation.entrypoint || boundReceipt.sourceHash !== implementation.sourceHash) {
        fail(errors, id, "runtime_verified receiptId, entrypoint, and sourceHash must match the current technical PASS receipt");
      }
      fail(errors, id, "runtime_verified requires external entrypoint execution and current source/dependency hash verification; this standalone record validator cannot grant that state");
    }
  }

  if (decision.change && !decision.change.type) fail(errors, id, "change.type is required when a change is proposed");
  if (decision.change && !decision.change.operation) fail(errors, id, "change.operation is required when a change is proposed");
  const visibleOrDestructive = decision.change && (
    ["visible_copy", "visible_component", "navigation_or_link_ui"].includes(decision.change.type)
      || ["merge", "noindex", "delete", "redirect", "disavow", "new_page", "full_rewrite"].includes(decision.change.operation)
  );
  if (decision.change) {
    if (!["propose", "patch_preview"].includes(decision.automationPermission)) fail(errors, id, "a change decision cannot self-authorize apply or publish; approvals are separate records");
    if (decision.change.allowNewPages !== false && decision.change.operation !== "new_page") fail(errors, id, "allowNewPages must remain false unless this is an explicit new-page proposal");
    requireLedgerRef(decision.change.rollbackArtifactRef, context, errors, id, "rollbackArtifactRef", ["rollback_plan"]);
    if (decision.change.applyApproved === true || decision.change.publishApproved === true) fail(errors, id, "a proposal record cannot self-assert apply or publish approval");
    if (["metadata_only", "structural_invisible"].includes(decision.change.type)) {
      for (const field of ["visibleDomDiffRef", "firstViewportRef", "ctaInventoryRef", "accessibilityRef"]) {
        const entry = requireLedgerRef(decision.change[field], context, errors, id, field, field === "accessibilityRef" ? ["accessibility_review"] : ["ux_guard_observation"]);
        validateUxArtifact(entry, errors, id, field);
      }
    }
  }
  if (visibleOrDestructive) {
    if (!["propose", "patch_preview"].includes(decision.automationPermission)) fail(errors, id, "visible/destructive decisions cannot self-authorize apply or publish");
    if (decision.change.allowNewPages !== false && decision.change.operation !== "new_page") fail(errors, id, "allowNewPages must remain false unless this is an explicit new-page proposal");
    if (decision.change.operation === "new_page") {
      if (!decision.change.siteApprovalId || decision.change.allowNewPages !== true) fail(errors, id, "new-page proposal requires explicit site approval and allowNewPages=true");
      if (!["visible_copy", "visible_component", "navigation_or_link_ui"].includes(decision.change.type)) fail(errors, id, "new-page proposal requires a visible change type");
      const approvalRef = (decision.implementationProofRefs || []).find((ref) => ref.id === decision.change.siteApprovalId);
      requireLedgerRef(approvalRef, context, errors, id, "new-page site approval", ["site_scope_approval"]);
    }
    if (!decision.change.rollbackPrepared) fail(errors, id, "decision record must prepare rollback before visible or destructive work");
    if (["visible_copy", "visible_component", "navigation_or_link_ui"].includes(decision.change.type)) {
      const pageUtility = decision.pageUtility || {};
      const requiredPageUtility = [
        "pageJob",
        "primaryAudience",
        "primaryTask",
        "searchIntentFit",
        "firstViewportPromise",
        "primaryCTA",
        "navigationRole",
        "readingFlow",
        "visualDensity",
        "mobileConstraints",
        "screenReaderPath",
        "userBenefit",
        "uxCost"
      ];
      if (requiredPageUtility.some((field) => !String(pageUtility[field] || "").trim())) fail(errors, id, "visible change requires a complete whole-page utility brief and explicit user benefit/UX cost");
      if (typeof pageUtility.uiFrozen !== "boolean") fail(errors, id, "visible change requires an explicit uiFrozen decision");
      if (pageUtility.uiFrozen === true) fail(errors, id, "visible change is forbidden while the UI is frozen");
      if (pageUtility.scoreOnlyRationale !== false) fail(errors, id, "visible change cannot be justified only by an SEO or vendor score");
      if (!["unchanged", "strengthened_without_competition"].includes(pageUtility.primaryCTAImpact)) fail(errors, id, "visible change cannot displace, compete with, or leave primary CTA impact unknown");
      if (!["unchanged", "improved"].includes(pageUtility.mobileImpact)) fail(errors, id, "visible change cannot regress or leave mobile impact unknown");
      if (!["unchanged", "improved"].includes(pageUtility.screenReaderImpact)) fail(errors, id, "visible change cannot regress or leave screen-reader impact unknown");
      if (!decision.change.uxGuardRequired || decision.change.desktopViewport !== "1440x900" || decision.change.mobileViewport !== "390x844" || !decision.change.accessibilityReviewRequired || !validArtifactRef(decision.change.desktopScreenshotRef) || !validArtifactRef(decision.change.mobileScreenshotRef) || !validArtifactRef(decision.change.landmarkCtaDiffRef) || !validArtifactRef(decision.change.accessibilityRef)) {
        fail(errors, id, "visible change requires exact desktop/mobile viewports and hashed screenshot, landmark/CTA, and accessibility artifacts");
      }
      const desktopEntry = requireLedgerRef(decision.change.desktopScreenshotRef, context, errors, id, "desktopScreenshotRef", ["desktop_screenshot"]);
      const mobileEntry = requireLedgerRef(decision.change.mobileScreenshotRef, context, errors, id, "mobileScreenshotRef", ["mobile_screenshot"]);
      const landmarkEntry = requireLedgerRef(decision.change.landmarkCtaDiffRef, context, errors, id, "landmarkCtaDiffRef", ["landmark_cta_diff"]);
      const accessibilityEntry = requireLedgerRef(decision.change.accessibilityRef, context, errors, id, "accessibilityRef", ["accessibility_review"]);
      validateUxArtifact(desktopEntry, errors, id, "desktopScreenshotRef");
      validateUxArtifact(mobileEntry, errors, id, "mobileScreenshotRef");
      validateUxArtifact(landmarkEntry, errors, id, "landmarkCtaDiffRef");
      validateUxArtifact(accessibilityEntry, errors, id, "accessibilityRef");
    }
  }
}

export async function validateDecisionRecord(document, options = {}) {
  const file = options.file || null;
  const schemaRaw = options.schemaRaw || await readFile(SCHEMA_PATH, "utf8");
  const schema = typeof schemaRaw === "string" ? JSON.parse(schemaRaw) : schemaRaw;
  const errors = [];
  assertSupportedSchema(schema);
  assertEnumSync(schema);
  validateSchemaValue(document, schema, schema, "document", errors);
  const context = await verifyOptionalLedger(document, file, errors);
  if (document?.schemaVersion !== "2.3") errors.push("document: schemaVersion must be 2.3");
  validateModeContext(document, errors);
  if (!Array.isArray(document?.decisions)) errors.push("document: decisions must be an array");
  if (Array.isArray(document?.decisions) && document.decisions.length === 0) errors.push("document: decisions must contain at least one material decision");
  const ids = new Set();
  for (const decision of document?.decisions || []) {
    validateDecision(decision, errors, context, document);
    if (ids.has(decision?.decisionId)) errors.push(`${decision?.decisionId}: duplicate decisionId`);
    ids.add(decision?.decisionId);
  }
  validateReportSummary(document, errors);
  return errors;
}

async function main() {
  const file = process.argv[2];
  const raw = await (file ? readFile(file, "utf8") : new Promise((resolveInput, reject) => {
    let value = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { value += chunk; });
    process.stdin.on("end", () => resolveInput(value));
    process.stdin.on("error", reject);
  }));
  let document;
  try {
    document = JSON.parse(raw);
  } catch (error) {
    console.error(`FAIL invalid JSON: ${error.message}`);
    process.exit(1);
  }
  const errors = await validateDecisionRecord(document, { file });
  if (errors.length) {
    errors.forEach((error) => console.error(`FAIL ${error}`));
    console.error(`FAIL ${errors.length} decision-contract violation(s)`);
    process.exit(1);
  }
  console.log(`PASS ${document.decisions.length} decision record(s) satisfy the fail-closed contract`);
}

const invokedScriptPath = process.argv[1] && process.argv[1] !== "-" ? realpathSync(process.argv[1]) : "";
if (realpathSync(fileURLToPath(import.meta.url)) === invokedScriptPath) {
  main().catch((error) => {
    console.error(`FAIL ${error.message || String(error)}`);
    process.exit(1);
  });
}

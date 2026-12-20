import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const paths = {
  prd: resolve(root, "PRD-seo-evidence-decision-system-v2.md"),
  claims: resolve(root, "references/seo-v2/research-claims.json"),
  claimsSchema: resolve(root, "references/seo-v2/research-claims.schema.json"),
  rules: resolve(root, "references/seo-v2/rules.json"),
  rulesSchema: resolve(root, "references/seo-v2/rules.schema.json"),
  sourceVerification: resolve(root, "references/seo-v2/research-source-verification.json"),
  sourceVerificationSchema: resolve(root, "references/seo-v2/research-source-verification.schema.json"),
  sourceChecker: resolve(root, "scripts/check-seo-v2-sources.mjs"),
  standardSchemaValidator: resolve(root, "scripts/validate-seo-v2-schemas.py"),
  standardSchemaRequirements: resolve(root, "requirements-seo-v2.txt"),
  readme: resolve(root, "README.md"),
  legacyPrd: resolve(root, "PRD.md"),
  legacyDecisionPrd: resolve(root, "PRD-seo-decision-workflow.md"),
  workbenchApi: resolve(root, "workbench-api.mjs"),
  popup: resolve(root, "popup.js")
};

const EVIDENCE_CLASSES = [
  "protocol_constraint",
  "official_guidance",
  "research_supported_mechanism",
  "calibrated_model",
  "local_heuristic",
  "vendor_claim",
  "experiment_hypothesis"
];
const PAGE_TYPES = [
  "generic",
  "saas_product",
  "editorial_blog",
  "ugc_detail",
  "ecommerce",
  "local_service",
  "publisher_news"
];
const GATE_STATUSES = ["pass", "action_required", "needs_data", "manual_review", "blocked", "not_applicable"];
const PERMISSIONS = ["read", "propose", "patch_preview", "apply_local", "publish_external", "rollback"];
const CHANGE_STATES = ["draft", "previewed", "guard_passed", "approved_apply", "applied", "verified", "rejected", "rolled_back"];
const CHANGE_TYPES = ["metadata_only", "structural_invisible", "visible_copy", "visible_component", "navigation_or_link_ui"];
const OUTCOME_STATES = ["awaiting_followup", "observed_change", "statistically_uncertain", "likely_improvement", "causal_estimate_with_control", "regressed", "no_measurable_change"];
const GATE_RESULT_FIELDS = ["ruleIds", "evidenceRefs", "reason", "nextAction", "confidence", "automationPermission"];
const PAGE_TYPE_SOURCES = ["manual", "inferred", "fallback"];
const AUTO_PERMISSIONS = ["read", "propose", "patch_preview"];
const APPROVAL_PERMISSIONS = ["apply_local", "publish_external", "rollback"];
const HAPPY_CHANGE_PATH = ["draft", "previewed", "guard_passed", "approved_apply", "applied", "verified"];
const EXCEPTION_CHANGE_STATES = ["rejected", "rolled_back"];
const RULE_REVIEW_MONTHS = {
  protocol_constraint: 6,
  official_guidance: 6,
  research_supported_mechanism: 12,
  calibrated_model: 3,
  local_heuristic: 3,
  vendor_claim: 3,
  experiment_hypothesis: 3
};
const SOURCE_EVIDENCE_CLASSES = {
  official: ["official_guidance", "protocol_constraint"],
  protocol: ["protocol_constraint"],
  paper: ["research_supported_mechanism"],
  vendor: ["vendor_claim"]
};
const EXPECTED_TREE_BRANCHES = {
  visibility_tree_v2: ["access", "indexability_canonical", "discovery", "interpretation", "index_worthiness"],
  demand_relevance_tree_v2: ["multi_intent", "serp_shape", "personalized_difficulty", "page_ownership", "topic_coverage"],
  experience_conversion_tree_v2: ["visual_baseline", "viewport_cta", "mobile_accessibility_cwv", "seo_block_inflation", "conversion_proof"],
  authority_citation_tree_v2: ["internal_graph", "editorial_backlinks", "entity_facts", "ai_mentions_citations", "offsite_evidence"],
  experiment_outcome_tree_v2: ["hypothesis_guardrail", "baseline_sample", "control_counterfactual", "confounders", "observed_vs_causal", "rollback_learning"],
  governance_research_tree_v2: ["claim_ledger", "rule_registry", "permissions_approval", "diff_rollback", "verifier_integrity", "proof_acceptance"]
};
const SEO_P0_RULE_ALLOWLIST = new Set([
  "rule_access_direct_blocker",
  "rule_unintended_noindex_direct_blocker"
]);
const IMPLEMENTATION_STATUSES = ["specified", "implemented", "verified", "retired"];
const CLAIM_LIFECYCLE_BY_REVIEW = {
  pending: "under_review",
  accepted: "active",
  rejected: "retired"
};
const RULE_EVIDENCE_ACCEPTANCE = ["accepted", "under_review", "rejected"];
const SUPPORTED_SCHEMA_KEYWORDS = new Set([
  "$schema", "$id", "$defs", "$ref", "title", "description", "type", "const", "enum", "format", "pattern",
  "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "uniqueItems", "prefixItems", "items",
  "required", "properties", "additionalProperties", "allOf", "anyOf", "not", "if", "then", "else"
]);
const REFERENCE_DATE = "2026-07-30";

const checks = [];

function check(name, ok, detail = "") {
  checks.push({ name, ok: Boolean(ok), detail: String(detail || "") });
}

function readText(path, label) {
  try {
    const value = readFileSync(path, "utf8");
    check(`${label} exists`, true);
    return value;
  } catch (error) {
    check(`${label} exists`, false, error.message);
    return "";
  }
}

function parseJson(text, label) {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    check(`${label} is valid JSON`, true);
    return value;
  } catch (error) {
    check(`${label} is valid JSON`, false, error.message);
    return null;
  }
}

function normalizeHeading(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function headings(markdown) {
  return markdown.split(/\r?\n/)
    .map((line) => line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/))
    .filter(Boolean)
    .map((match) => normalizeHeading(match[1]));
}

function hasHeading(markdownHeadings, ...aliases) {
  return markdownHeadings.some((heading) => aliases.some((alias) => heading.includes(normalizeHeading(alias))));
}

function unique(values) {
  return new Set(values).size === values.length;
}

function sameMembers(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && expected.every((value) => actual.includes(value));
}

function validDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function validDateTime(value) {
  const text = String(value || "");
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/);
  if (!match) return false;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const date = new Date(text);
  return !Number.isNaN(date.getTime())
    && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && date.getUTCHours() === hour
    && date.getUTCMinutes() === minute
    && date.getUTCSeconds() === second;
}

function addUtcMonths(value, months) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  date.setUTCMonth(date.getUTCMonth() + Number(months || 0));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(Number(match[3]), lastDay));
  return date.toISOString().slice(0, 10);
}

function validUri(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (_error) {
    return false;
  }
}

function valueType(value) {
  if (Array.isArray(value)) return "array";
  if (value === null) return "null";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
}

function matchesType(value, expected) {
  if (Array.isArray(expected)) return expected.some((type) => matchesType(value, type));
  if (expected === "number") return typeof value === "number" && Number.isFinite(value);
  if (expected === "integer") return Number.isInteger(value);
  if (expected === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (expected === "array") return Array.isArray(value);
  if (expected === "null") return value === null;
  return typeof value === expected;
}

function resolvePointer(schemaRoot, pointer) {
  if (!String(pointer).startsWith("#/")) return null;
  return pointer.slice(2).split("/").reduce((current, token) => {
    const key = token.replace(/~1/g, "/").replace(/~0/g, "~");
    return current && current[key];
  }, schemaRoot);
}

function validateAgainstSchema(value, schema, schemaRoot = schema, path = "$") {
  const errors = [];
  if (schema === true) return errors;
  if (schema === false) return [`${path}: value is forbidden by boolean schema`];
  if (!schema || typeof schema !== "object") return [`${path}: schema is not an object`];
  if (schema.$ref) {
    const target = resolvePointer(schemaRoot, schema.$ref);
    if (!target) return [`${path}: unresolved schema reference ${schema.$ref}`];
    return validateAgainstSchema(value, target, schemaRoot, path);
  }
  if (Array.isArray(schema.allOf)) {
    schema.allOf.forEach((child) => errors.push(...validateAgainstSchema(value, child, schemaRoot, path)));
  }
  if (Array.isArray(schema.anyOf)) {
    const branches = schema.anyOf.map((child) => validateAgainstSchema(value, child, schemaRoot, path));
    if (!branches.some((branchErrors) => branchErrors.length === 0)) errors.push(`${path}: value does not match anyOf`);
  }
  if (schema.not && validateAgainstSchema(value, schema.not, schemaRoot, path).length === 0) {
    errors.push(`${path}: value matches forbidden not schema`);
  }
  if (schema.if) {
    const conditionMatches = validateAgainstSchema(value, schema.if, schemaRoot, path).length === 0;
    if (conditionMatches && schema.then) errors.push(...validateAgainstSchema(value, schema.then, schemaRoot, path));
    if (!conditionMatches && schema.else) errors.push(...validateAgainstSchema(value, schema.else, schemaRoot, path));
  }
  if (schema.const !== undefined && value !== schema.const) errors.push(`${path}: expected const ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) errors.push(`${path}: value is not in enum`);
  if (schema.type && !matchesType(value, schema.type)) {
    errors.push(`${path}: expected ${JSON.stringify(schema.type)}, got ${valueType(value)}`);
    return errors;
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path}: string shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path}: string longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: string does not match ${schema.pattern}`);
    if (schema.format === "date" && !validDate(value)) errors.push(`${path}: invalid date`);
    if (schema.format === "date-time" && !validDateTime(value)) errors.push(`${path}: invalid date-time`);
    if (schema.format === "uri" && !validUri(value)) errors.push(`${path}: invalid HTTP(S) URI`);
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: number below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: number above maximum ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: expected at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: expected at most ${schema.maxItems} items`);
    if (schema.uniqueItems && !unique(value.map((item) => JSON.stringify(item)))) errors.push(`${path}: array items are not unique`);
    const prefixItems = Array.isArray(schema.prefixItems) ? schema.prefixItems : [];
    prefixItems.forEach((itemSchema, index) => {
      if (index < value.length) errors.push(...validateAgainstSchema(value[index], itemSchema, schemaRoot, `${path}[${index}]`));
    });
    if (schema.items !== undefined) {
      value.slice(prefixItems.length).forEach((item, offset) => errors.push(...validateAgainstSchema(item, schema.items, schemaRoot, `${path}[${prefixItems.length + offset}]`)));
    }
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const required = Array.isArray(schema.required) ? schema.required : [];
    required.forEach((key) => {
      if (!(key in value)) errors.push(`${path}: missing required property ${key}`);
    });
    const properties = schema.properties || {};
    Object.entries(value).forEach(([key, child]) => {
      if (properties[key]) errors.push(...validateAgainstSchema(child, properties[key], schemaRoot, `${path}.${key}`));
      else if (schema.additionalProperties === false) errors.push(`${path}: unexpected property ${key}`);
    });
  }
  return errors;
}

function unsupportedSchemaKeywords(schema) {
  const unsupported = [];
  function visit(value, path = "$") {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!value || typeof value !== "object") return;
    Object.entries(value).forEach(([key, child]) => {
      const structuralKey = path.endsWith(".properties") || path.endsWith(".$defs");
      if (!structuralKey && !SUPPORTED_SCHEMA_KEYWORDS.has(key)) unsupported.push(`${path}.${key}`);
      visit(child, `${path}.${key}`);
    });
  }
  visit(schema);
  return unsupported;
}

function traceabilityRows(markdown) {
  return markdown.split(/\r?\n/)
    .filter((line) => /^\|\s*REQ-[A-Z0-9-]+\s*\|/.test(line))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
}

function checklistRequirementIds(markdown) {
  return Array.from(markdown.matchAll(/^\s*[-*]\s+\[[ xX]\]\s+(REQ-[A-Z0-9-]+)\b/gm), (match) => match[1]);
}

function sourceFamily(claim) {
  return claim && claim.source ? claim.source.sourceType : "";
}

function validPublicationYear(value) {
  return value === null || (Number.isInteger(value) && value >= 1990 && value <= 2100);
}

function sourceFingerprint(claim) {
  return sha256(canonicalJson({
    claimId: claim.claimId,
    evidenceClass: claim.evidenceClass || null,
    source: claim.source || null,
    statementType: claim.statementType || null,
    sourceLocator: claim.sourceLocator || null,
    accuracyReview: claim.accuracyReview || null,
    quotedText: claim.quotedText ?? null,
    statement: claim.statement || null,
    supports: claim.supports || null,
    doesNotSupport: claim.doesNotSupport || null,
    applicability: claim.applicability || [],
    limitations: claim.limitations || [],
    status: claim.status || null
  }));
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function fileSha256(path) {
  try {
    return sha256(readFileSync(path));
  } catch (_error) {
    return null;
  }
}

function moduleExportsName(path, exportName) {
  if (!existsSync(path) || !exportName) return false;
  const source = readFileSync(path, "utf8");
  const escaped = String(exportName).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\bexport\\s+(?:async\\s+)?(?:function|class|const|let|var)\\s+${escaped}\\b|\\bexport\\s*\\{[^}]*\\b${escaped}\\b`, "m").test(source);
}

function implementationEvidenceValid({ status, evidence, modulePath, expectedExport }) {
  if (!["implemented", "verified"].includes(status)) return evidence === undefined;
  if (!evidence || !existsSync(modulePath)) return false;
  if (!moduleExportsName(modulePath, expectedExport) || evidence.exportName !== expectedExport) return false;
  if (evidence.moduleSha256 !== fileSha256(modulePath)) return false;
  if (!/^(?:[a-f0-9]{40,64}|working-tree:[a-f0-9]{64})$/.test(evidence.sourceRevision || "")) return false;
  if (status === "implemented") {
    return [evidence.verifierFile, evidence.runArtifact, evidence.runId, evidence.passedAt, evidence.outputSha256].every((value) => value === null);
  }
  const verifierPath = resolve(root, evidence.verifierFile || "");
  const artifactPath = resolve(root, evidence.runArtifact || "");
  return Boolean(evidence.verifierFile && existsSync(verifierPath)
    && evidence.runArtifact && existsSync(artifactPath)
    && evidence.runId
    && validDateTime(evidence.passedAt)
    && evidence.outputSha256 === fileSha256(artifactPath));
}

function httpObservationConsistent(http) {
  if (!http) return false;
  if (http.status === "not_checked") return http.httpStatus === null && http.finalUrl === null && http.error === null && http.responseBodySha256 === null && http.responseBytesHashed === null;
  if (http.status === "reachable") return Number.isInteger(http.httpStatus) && http.httpStatus >= 200 && http.httpStatus < 400 && validUri(http.finalUrl) && http.error === null && /^[a-f0-9]{64}$/.test(http.responseBodySha256 || "") && Number.isInteger(http.responseBytesHashed);
  if (http.status === "restricted") return [401, 403, 405, 429].includes(http.httpStatus) && validUri(http.finalUrl) && http.error === null && /^[a-f0-9]{64}$/.test(http.responseBodySha256 || "") && Number.isInteger(http.responseBytesHashed);
  if (http.status === "unavailable") {
    if (http.httpStatus === null) return http.finalUrl === null && Boolean(http.error) && http.responseBodySha256 === null && http.responseBytesHashed === null;
    return Number.isInteger(http.httpStatus) && !((http.httpStatus >= 200 && http.httpStatus < 400) || [401, 403, 405, 429].includes(http.httpStatus));
  }
  return false;
}

function accuracyReviewConsistent(review) {
  if (!review || !["pending", "accepted", "rejected"].includes(review.status) || !review.rationale || !review.nextAction) return false;
  if (review.status === "pending") return review.reviewer === null && review.reviewedAt === null;
  return Boolean(review.reviewer) && validDateTime(review.reviewedAt);
}

const prd = readText(paths.prd, "V2 master PRD");
const claimsText = readText(paths.claims, "research claim ledger");
const claimsSchemaText = readText(paths.claimsSchema, "research claim schema");
const rulesText = readText(paths.rules, "SEO rule registry");
const rulesSchemaText = readText(paths.rulesSchema, "SEO rule schema");
const sourceVerificationText = readText(paths.sourceVerification, "research source verification snapshot");
const sourceVerificationSchemaText = readText(paths.sourceVerificationSchema, "research source verification schema");
const sourceChecker = readText(paths.sourceChecker, "research source network checker");
const standardSchemaValidator = readText(paths.standardSchemaValidator, "standard Draft 2020-12 schema validator");
const standardSchemaRequirements = readText(paths.standardSchemaRequirements, "standard schema validator requirements");
const readme = readText(paths.readme, "README");
const legacyPrd = readText(paths.legacyPrd, "legacy master PRD");
const legacyDecisionPrd = readText(paths.legacyDecisionPrd, "legacy decision PRD");
const workbenchApi = readText(paths.workbenchApi, "Workbench API source");
const popup = readText(paths.popup, "popup source");

const claimsDoc = parseJson(claimsText, "research claim ledger");
const claimsSchema = parseJson(claimsSchemaText, "research claim schema");
const rulesDoc = parseJson(rulesText, "SEO rule registry");
const rulesSchema = parseJson(rulesSchemaText, "SEO rule schema");
const sourceVerificationDoc = parseJson(sourceVerificationText, "research source verification snapshot");
const sourceVerificationSchema = parseJson(sourceVerificationSchemaText, "research source verification schema");

check("date validator rejects impossible calendar dates", !validDate("2026-02-29") && !validDate("2026-04-31") && validDate("2026-02-28"));
const tupleSchemaProbe = { type: "array", minItems: 2, maxItems: 2, prefixItems: [{ const: "a" }, { const: "b" }], items: false };
check("embedded schema validator supports Draft 2020-12 tuple constraints", validateAgainstSchema(["a", "b"], tupleSchemaProbe).length === 0 && validateAgainstSchema(["a", "x"], tupleSchemaProbe).length > 0 && validateAgainstSchema(["a", "b", "c"], tupleSchemaProbe).length > 0);
check("embedded schema validator supports boolean schemas", validateAgainstSchema("allowed", true).length === 0 && validateAgainstSchema("forbidden", false).length > 0);

if (claimsSchema) {
  check("research claim schema declares Draft 2020-12", claimsSchema.$schema === "https://json-schema.org/draft/2020-12/schema");
  check("research claim schema has a stable id", validUri(claimsSchema.$id));
  const unsupported = unsupportedSchemaKeywords(claimsSchema);
  check("research claim schema uses only enforced keywords", unsupported.length === 0, unsupported.join(", "));
}
if (rulesSchema) {
  check("SEO rule schema declares Draft 2020-12", rulesSchema.$schema === "https://json-schema.org/draft/2020-12/schema");
  check("SEO rule schema has a stable id", validUri(rulesSchema.$id));
  const unsupported = unsupportedSchemaKeywords(rulesSchema);
  check("SEO rule schema uses only enforced keywords", unsupported.length === 0, unsupported.join(", "));
}
if (claimsDoc && claimsSchema) {
  const errors = validateAgainstSchema(claimsDoc, claimsSchema);
  check("research claim ledger validates against enforced offline schema subset", errors.length === 0, errors.slice(0, 12).join("; "));
}
if (rulesDoc && rulesSchema) {
  const errors = validateAgainstSchema(rulesDoc, rulesSchema);
  check("SEO rule registry validates against enforced offline schema subset", errors.length === 0, errors.slice(0, 12).join("; "));
}
if (sourceVerificationSchema) {
  check("source verification schema declares Draft 2020-12", sourceVerificationSchema.$schema === "https://json-schema.org/draft/2020-12/schema");
  check("source verification schema has a stable id", validUri(sourceVerificationSchema.$id));
  const unsupported = unsupportedSchemaKeywords(sourceVerificationSchema);
  check("source verification schema uses only enforced keywords", unsupported.length === 0, unsupported.join(", "));
}
if (sourceVerificationDoc && sourceVerificationSchema) {
  const errors = validateAgainstSchema(sourceVerificationDoc, sourceVerificationSchema);
  check("research source verification snapshot validates against enforced offline schema subset", errors.length === 0, errors.slice(0, 12).join("; "));
}

if (prd) {
  const prdHeadings = headings(prd);
  const requiredHeadings = [
    ["Problem And Goal"],
    ["Users And Audience"],
    ["Product Blueprint"],
    ["Definition Of Best"],
    ["Success Metrics"],
    ["Functional Requirements"],
    ["Non-Functional Requirements"],
    ["Non-Goals"],
    ["User Journeys And Core Flows"],
    ["Interfaces And Data Contracts"],
    ["Feature And Technical Tree"],
    ["Edge Cases And Failure Modes"],
    ["Harness Specification"],
    ["Checklist 1", "Feature And Technical Implementation"],
    ["Checklist 2", "Acceptance And Validation"],
    ["Acceptance Criteria"],
    ["Rollout Monitoring And Rollback"],
    ["Assumptions"]
  ];
  requiredHeadings.forEach((aliases) => check(`PRD has ${aliases[0]} section`, hasHeading(prdHeadings, ...aliases)));
  [
    "Visibility Tree",
    "Demand & Relevance Tree",
    "Experience & Conversion Tree",
    "Authority & Citation Tree",
    "Experiment & Outcome Tree",
    "Governance & Research Tree"
  ].forEach((name) => check(`PRD defines ${name}`, prd.includes(name)));
  PAGE_TYPES.forEach((pageType) => check(`PRD defines page type ${pageType}`, prd.includes(`\`${pageType}\``)));
  GATE_STATUSES.forEach((status) => check(`PRD defines gate status ${status}`, prd.includes(`\`${status}\``)));
  OUTCOME_STATES.forEach((status) => check(`PRD defines outcome status ${status}`, prd.includes(`\`${status}\``)));
  check("PRD records measured 93-module baseline and its 91 plus 2 scope", /93[^\n]*\.mjs|\.mjs[^\n]*93/.test(prd) && /91[^\n]*2|2[^\n]*91/.test(prd));
  check("PRD records real 50 of 51 verifier baseline", /50\s*\/\s*51/.test(prd));
  check("PRD records verify-logic dependency failure", prd.includes("verify-logic.mjs") && prd.includes("buildSiteAuditUserView"));
  check("PRD forbids target-site mutation in this documentation release", prd.includes("本轮不修改目标站") && prd.includes("不改变现有插件 UI"));

  const rows = traceabilityRows(prd);
  const rowIds = rows.map((row) => row[0]);
  const checklistIds = checklistRequirementIds(prd);
  check("traceability matrix has at least 24 requirements", rows.length >= 24, `found ${rows.length}`);
  check("traceability requirement IDs are unique", unique(rowIds));
  check("implementation checklist requirement IDs are unique", unique(checklistIds));
  check("every checklist requirement has a traceability row", checklistIds.length > 0 && checklistIds.every((id) => rowIds.includes(id)));
  check("every traceability row maps to the implementation checklist", rowIds.length > 0 && rowIds.every((id) => checklistIds.includes(id)));
  rows.forEach((row) => {
    const [id, phase, component, fixture, verifier, evidence, blocking] = row;
    check(`${id} traceability row is complete`, row.length === 7 && [phase, component, fixture, verifier, evidence, blocking].every(Boolean));
    check(`${id} has a valid phase`, ["P0", "P1", "P2"].includes(phase));
    check(`${id} declares a normalized planned verifier artifact`, /verify-[a-z0-9-]+\.mjs/.test(verifier));
    check(`${id} has a release-blocking decision`, ["yes", "no"].includes(String(blocking).toLowerCase()));
  });
  check("traceability covers P0 P1 and P2", ["P0", "P1", "P2"].every((phase) => rows.some((row) => row[1] === phase)));
}

if (claimsDoc) {
  const claims = Array.isArray(claimsDoc.claims) ? claimsDoc.claims : [];
  const claimIds = claims.map((claim) => claim.claimId);
  const dois = claims.map((claim) => String(claim.source?.doi || "").toLowerCase()).filter(Boolean);
  check("claim ledger uses schemaVersion 2.0", claimsDoc.schemaVersion === "2.0");
  check("claim ledger reference date is authoritative", claimsDoc.referenceDate === REFERENCE_DATE);
  check("claim ledger contains at least 36 claims", claims.length >= 36, `found ${claims.length}`);
  check("claim IDs are unique", unique(claimIds));
  check("paper DOI values are unique", unique(dois));
  check("claim ledger contains all evidence classes used for sources", ["protocol_constraint", "official_guidance", "research_supported_mechanism", "vendor_claim"].every((value) => claims.some((claim) => claim.evidenceClass === value)));
  check("claim ledger covers official protocol paper and vendor families", ["official", "protocol", "paper", "vendor"].every((family) => claims.some((claim) => sourceFamily(claim) === family)));
  const requiredClaimIds = [
    "claim_google_search_essentials",
    "claim_google_robots_meta",
    "claim_rfc_9309_robots",
    "claim_wcag_22",
    "claim_pagerank",
    "claim_simrank",
    "claim_near_duplicate",
    "claim_web_search_taxonomy",
    "claim_query_difficulty",
    "claim_unbiased_ltr",
    "claim_temporal_ir",
    "claim_causal_impact",
    "claim_geo",
    "claim_react",
    "claim_reflexion",
    "claim_toolformer",
    "claim_webarena",
    "claim_webvoyager",
    "claim_okf_v02_governance",
    "claim_seoprocheck_pattern",
    "claim_semrush_pattern",
    "claim_ahrefs_pattern",
    "claim_surfer_pattern",
    "claim_clearscope_pattern",
    "claim_marketmuse_pattern",
    "claim_airops_pattern",
    "claim_otto_pattern"
  ];
  requiredClaimIds.forEach((id) => check(`claim ledger includes ${id}`, claimIds.includes(id)));
  const okfClaim = claims.find((claim) => claim.claimId === "claim_okf_v02_governance");
  const seoProCheckClaim = claims.find((claim) => claim.claimId === "claim_seoprocheck_pattern");
  check("OKF remains a conservative project claim rather than Google Search guidance", okfClaim?.evidenceClass === "vendor_claim"
    && okfClaim?.source?.sourceType === "vendor"
    && /not an official Google product/i.test((okfClaim.limitations || []).join(" "))
    && /ranking signal/i.test(okfClaim.doesNotSupport || "")
    && /not.*Google Search guidance/i.test((okfClaim.limitations || []).join(" ")));
  check("SEO ProCheck claim distinguishes observed corpus benchmark from local page-type extension", /corpus-relative/i.test(seoProCheckClaim?.supports || "")
    && /page-type-relative.*local extension/i.test(seoProCheckClaim?.supports || "")
    && /llms\.txt/i.test(seoProCheckClaim?.doesNotSupport || "")
    && /causal|causally/i.test(seoProCheckClaim?.doesNotSupport || "")
    && /corsproxy\.io/i.test((seoProCheckClaim?.limitations || []).join(" "))
    && /license/i.test((seoProCheckClaim?.limitations || []).join(" "))
    && /ai-content-readiness\/index\.html/i.test(seoProCheckClaim?.sourceLocator || ""));
  check("PRD explains paper mechanism boundaries", ["PageRank", "SimRank", "CausalImpact", "WebArena", "WebVoyager"].every((name) => prd.includes(name)) && prd.includes("论文支持机制不等于证明 Google 当前使用该算法"));
  check("PRD compares all required vendor patterns", ["Semrush", "Ahrefs", "Surfer", "Clearscope", "MarketMuse", "AirOps", "OTTO SEO"].every((name) => prd.includes(name)) && prd.includes("vendor-only evidence 只能进入 experiment_hypothesis"));
  claims.forEach((claim) => {
    check(`${claim.claimId} has bounded interpretation`, Boolean(claim.supports) && Boolean(claim.doesNotSupport));
    check(`${claim.claimId} labels quote versus paraphrase`, ["quote", "paraphrase"].includes(claim.statementType));
    check(`${claim.claimId} has a precise source locator`, typeof claim.sourceLocator === "string"
      && claim.sourceLocator.length >= 24
      && !/relevant to|public product page sections|title\/abstract and method\/results|use the page search/i.test(claim.sourceLocator));
    check(`${claim.claimId} accuracy review is internally consistent`, accuracyReviewConsistent(claim.accuracyReview));
    check(`${claim.claimId} lifecycle follows its accuracy review`, claim.status === CLAIM_LIFECYCLE_BY_REVIEW[claim.accuracyReview?.status]);
    check(`${claim.claimId} quote payload matches statement type`, claim.statementType === "quote" ? Boolean(claim.quotedText) : claim.quotedText === null);
    check(`${claim.claimId} source type and evidence class agree`, SOURCE_EVIDENCE_CLASSES[sourceFamily(claim)]?.includes(claim.evidenceClass));
    check(`${claim.claimId} has applicability and limitations`, claim.applicability?.length > 0 && claim.limitations?.length > 0);
    check(`${claim.claimId} has a source URL`, validUri(claim.source?.url));
    check(`${claim.claimId} has an honest publication year`, validPublicationYear(claim.source?.publicationYear));
    check(`${claim.claimId} declares publication date semantics`, ["published", "living_document_unknown"].includes(claim.source?.publicationDateType));
    check(`${claim.claimId} publication date semantics match the year`, claim.source?.publicationDateType === "published" ? Number.isInteger(claim.source?.publicationYear) : claim.source?.publicationYear === null);
    if (sourceFamily(claim) === "paper" || claim.source?.doi) check(`${claim.claimId} paper publication date is fixed`, claim.source?.publicationDateType === "published");
    check(`${claim.claimId} has product mapping and planned verification`, claim.productMappings?.length > 0 && claim.productMappings.every((mapping) => mapping.treeId && mapping.branchId && mapping.module && mapping.function && mapping.verification));
    claim.productMappings.forEach((mapping, index) => {
      check(`${claim.claimId} product mapping ${index + 1} has an honest implementation status`, IMPLEMENTATION_STATUSES.includes(mapping.implementationStatus));
      if (["implemented", "verified"].includes(mapping.implementationStatus)) {
        check(`${claim.claimId} product mapping ${index + 1} implemented module exists`, existsSync(resolve(root, mapping.module)));
        check(`${claim.claimId} product mapping ${index + 1} has valid implementation evidence`, implementationEvidenceValid({
          status: mapping.implementationStatus,
          evidence: mapping.implementationEvidence,
          modulePath: resolve(root, mapping.module),
          expectedExport: mapping.function
        }));
      } else {
        check(`${claim.claimId} product mapping ${index + 1} does not claim implementation evidence`, mapping.implementationEvidence === undefined);
      }
    });
    check(`${claim.claimId} review dates are valid`, validDate(claim.accessedAt) && validDate(claim.lastReviewedAt) && validDate(claim.reviewDueAt));
    check(`${claim.claimId} review dates are chronological`, claim.accessedAt <= claim.lastReviewedAt && claim.lastReviewedAt <= claimsDoc.referenceDate && claimsDoc.referenceDate <= claim.reviewDueAt);
    const reviewMonths = claim.source?.sourceType === "paper"
      ? claimsDoc.reviewPolicy?.paperMonths
      : claim.source?.sourceType === "vendor"
        ? claimsDoc.reviewPolicy?.vendorAndHeuristicMonths
        : claimsDoc.reviewPolicy?.protocolAndOfficialMonths;
    check(`${claim.claimId} follows its source review cadence`, claim.reviewDueAt === addUtcMonths(claim.lastReviewedAt, reviewMonths));
    if (claim.source?.doi) {
      check(`${claim.claimId} DOI URL matches DOI field`, claim.source.url.toLowerCase() === `https://doi.org/${claim.source.doi.toLowerCase()}`);
    }
    check(`${claim.claimId} is not stale at reference date`, claim.reviewDueAt >= REFERENCE_DATE);
  });
}

if (rulesDoc && claimsDoc) {
  const rules = Array.isArray(rulesDoc.rules) ? rulesDoc.rules : [];
  const trees = Array.isArray(rulesDoc.treeDefinitions) ? rulesDoc.treeDefinitions : [];
  const claims = claimsDoc.claims || [];
  const claimIds = new Set(claims.map((claim) => claim.claimId));
  const claimById = new Map(claims.map((claim) => [claim.claimId, claim]));
  const ruleIds = rules.map((rule) => rule.ruleId);
  const prdRequirementIds = new Set(traceabilityRows(prd).map((row) => row[0]));
  const activeRuleRequirementIds = new Set(rules.filter((rule) => rule.specificationStatus === "active").flatMap((rule) => rule.requirementIds || []));
  check("rule registry uses schemaVersion 2.0", rulesDoc.schemaVersion === "2.0");
  check("rule registry reference date is authoritative", rulesDoc.referenceDate === REFERENCE_DATE);
  check("documentation release declares V2 runtime not implemented", rulesDoc.defaults?.runtimeImplementationState === "not_implemented");
  check("evidence lifecycle policy is machine-readable", rulesDoc.defaults?.evidenceLifecyclePolicy?.activeClaimRequiresAccuracyReview === "accepted"
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.pendingClaimLifecycle === "under_review"
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.rejectedClaimLifecycle === "retired"
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.independentRuleEvidenceRequires === "accepted"
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.underReviewCanIndependentlyBlock === false
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.underReviewCanAuthorizeMutation === false
    && rulesDoc.defaults?.evidenceLifecyclePolicy?.legacyStatusMirrors === "specificationStatus");
  if (rulesDoc.defaults?.runtimeImplementationState === "not_implemented") {
    check("documentation-only release has no implemented or verified rules", rules.every((rule) => !["implemented", "verified"].includes(rule.implementationStatus)));
    check("documentation-only release has no implemented or verified product mappings", claims.every((claim) => claim.productMappings.every((mapping) => !["implemented", "verified"].includes(mapping.implementationStatus))));
  }
  check("rule registry defines six trees", trees.length === 6, `found ${trees.length}`);
  check("rule registry defines exactly 32 branches", trees.reduce((count, tree) => count + tree.branches.length, 0) === 32);
  check("six-tree topology is exact", Object.entries(EXPECTED_TREE_BRANCHES).every(([treeId, branchIds]) => {
    const tree = trees.find((candidate) => candidate.treeId === treeId);
    return tree && tree.branches.length === branchIds.length && branchIds.every((branchId, index) => tree.branches[index]?.branchId === branchId);
  }) && trees.every((tree) => Object.hasOwn(EXPECTED_TREE_BRANCHES, tree.treeId)));
  check("rule registry includes a bounded unintended-noindex P0 rule", rules.some((rule) => rule.ruleId === "rule_unintended_noindex_direct_blocker" && rule.severityModel?.maxPriority === "P0" && rule.treeId === "visibility_tree_v2" && rule.branchId === "indexability_canonical"));
  for (const [claimId, ruleId] of [
    ["claim_okf_v02_governance", "rule_vendor_okf_governance_experiment"],
    ["claim_seoprocheck_pattern", "rule_vendor_seoprocheck_pattern_experiment"]
  ]) {
    const matching = rules.filter((rule) => rule.sourceClaimIds?.includes(claimId));
    check(`${claimId} has one isolated P2 product experiment`, matching.length === 1
      && matching[0].ruleId === ruleId
      && matching[0].evidenceClass === "experiment_hypothesis"
      && matching[0].severityModel?.maxPriority === "P2"
      && matching[0].severityModel?.blockerAllowed === false
      && matching[0].automationPermission === "propose");
  }
  const boundedHeuristicRules = rules.filter((rule) => rule.evidenceClass === "local_heuristic" && rule.severityModel?.maxPriority === "P2" && rule.severityModel?.blockerAllowed === false);
  const heuristicBoundaryText = boundedHeuristicRules.flatMap((rule) => [rule.title, ...(rule.applicabilityConditions || []), ...(rule.contraindications || []), rule.severityModel?.rule || ""]).join(" ");
  check("rule registry bounds word count title H1 age year and fixed CTR heuristics", /word count/i.test(heuristicBoundaryText) && /title length/i.test(heuristicBoundaryText) && /H1 count/i.test(heuristicBoundaryText) && /180|page age/i.test(heuristicBoundaryText) && /year token/i.test(heuristicBoundaryText) && /CTR|position-to-CTR|fixed curve/i.test(heuristicBoundaryText));
  check("rule IDs are unique", unique(ruleIds));
  check("page type vocabulary is exact", sameMembers(rulesDoc.vocabularies?.pageTypes, PAGE_TYPES));
  check("gate status vocabulary is exact", sameMembers(rulesDoc.vocabularies?.gateStatuses, GATE_STATUSES));
  check("permission vocabulary is exact", sameMembers(rulesDoc.vocabularies?.automationPermissions, PERMISSIONS));
  check("change state vocabulary is exact", sameMembers(rulesDoc.vocabularies?.changeStates, CHANGE_STATES));
  check("change type vocabulary is exact", sameMembers(rulesDoc.vocabularies?.changeTypes, CHANGE_TYPES));
  check("outcome state vocabulary is exact", sameMembers(rulesDoc.vocabularies?.outcomeStates, OUTCOME_STATES));
  check("page type assignment source vocabulary is exact", sameMembers(rulesDoc.vocabularies?.pageTypeAssignmentSources, PAGE_TYPE_SOURCES));
  check("gate result required fields are exact", sameMembers(rulesDoc.defaults?.gateOutputRequiredFields, GATE_RESULT_FIELDS));
  check("new pages are disabled by default", rulesDoc.defaults?.allowNewPages === false);
  check("inferred page types cannot block", rulesDoc.defaults?.inferredPageTypeCanBlock === false);
  check("rule review cadence is machine-readable", Object.entries(RULE_REVIEW_MONTHS).every(([key, months]) => rulesDoc.defaults?.ruleReviewMonthsByEvidenceClass?.[key] === months));
  check("permission ladder order is machine-readable", sameMembers(rulesDoc.defaults?.permissionPolicy?.orderedPermissions, PERMISSIONS) && PERMISSIONS.every((permission, index) => rulesDoc.defaults.permissionPolicy.orderedPermissions[index] === permission));
  check("only read propose and preview may run without approval", sameMembers(rulesDoc.defaults?.permissionPolicy?.autoWithoutApproval, AUTO_PERMISSIONS));
  check("all mutation permissions require explicit approval", sameMembers(rulesDoc.defaults?.permissionPolicy?.explicitApprovalRequired, APPROVAL_PERMISSIONS));
  check("patch preview is side-effect free", rulesDoc.defaults?.permissionPolicy?.patchPreviewMayWriteTarget === false);
  check("apply publish and rollback are target mutations", sameMembers(rulesDoc.defaults?.permissionPolicy?.targetMutationPermissions, APPROVAL_PERMISSIONS));
  check("publish approval cannot reuse apply approval", rulesDoc.defaults?.permissionPolicy?.publishApprovalMustBeSeparate === true);
  check("page type assignment precedence is machine-readable", PAGE_TYPE_SOURCES.every((source, index) => rulesDoc.defaults?.pageTypeAssignmentPolicy?.sourcePrecedence?.[index] === source) && rulesDoc.defaults?.pageTypeAssignmentPolicy?.unapprovedInferenceMaxPermission === "propose" && rulesDoc.defaults?.pageTypeAssignmentPolicy?.manualApprovalRequiredForBlocking === true);
  check("page roles are machine-readable", sameMembers(rulesDoc.defaults?.pageTypeAssignmentPolicy?.pageRolesByType?.ecommerce, ["product", "category"]) && sameMembers(rulesDoc.defaults?.pageTypeAssignmentPolicy?.pageRolesByType?.ugc_detail, ["profile", "character", "story"]) && sameMembers(rulesDoc.defaults?.pageTypeAssignmentPolicy?.pageRolesByType?.publisher_news, ["article", "section"]));
  check("change happy path is machine-readable", HAPPY_CHANGE_PATH.every((state, index) => rulesDoc.defaults?.changeStatePolicy?.happyPath?.[index] === state));
  check("change exception states are machine-readable", sameMembers(rulesDoc.defaults?.changeStatePolicy?.exceptionStates, EXCEPTION_CHANGE_STATES) && rulesDoc.defaults?.changeStatePolicy?.forbidSkippingHappyPath === true && rulesDoc.defaults?.changeStatePolicy?.requireAfterValidationBeforeVerified === true);
  check("outcome causal boundary is machine-readable", rulesDoc.defaults?.outcomePolicy?.noInferenceModelState === "observed_change" && rulesDoc.defaults?.outcomePolicy?.intervalCrossesZeroState === "statistically_uncertain" && rulesDoc.defaults?.outcomePolicy?.causalState === "causal_estimate_with_control" && rulesDoc.defaults?.outcomePolicy?.causalLanguageForbiddenWithoutAllEvidence === true);
  check("likely improvement remains non-causal and evidence-gated", rulesDoc.defaults?.outcomePolicy?.likelyImprovementState === "likely_improvement" && rulesDoc.defaults?.outcomePolicy?.likelyImprovementCausalLanguageAllowed === false && rulesDoc.defaults?.outcomePolicy?.likelyImprovementRequiredEvidence?.length >= 3);
  check("apply and publish UX guard policy is blocking", rulesDoc.defaults?.uxGuardPolicy?.apply_local === "blocking" && rulesDoc.defaults?.uxGuardPolicy?.publish_external === "blocking");
  check("recommendation and export UX guard policy is advisory", rulesDoc.defaults?.uxGuardPolicy?.propose === "advisory" && rulesDoc.defaults?.uxGuardPolicy?.patch_preview === "advisory");

  const expectedBranches = trees.flatMap((tree) => tree.branches.map((branch) => `${tree.treeId}:${branch.branchId}`));
  const expectedBranchSet = new Set(expectedBranches);
  check("tree and branch IDs are unique", unique(trees.map((tree) => tree.treeId)) && unique(expectedBranches));
  expectedBranches.forEach((key) => {
    const [treeId, branchId] = key.split(":");
    const matching = rules.filter((rule) => rule.treeId === treeId && rule.branchId === branchId && rule.specificationStatus === "active");
    check(`${key} has at least one active rule specification`, matching.length > 0);
    check(`${key} has an evaluator contract`, matching.some((rule) => ["specified", "implemented", "verified"].includes(rule.implementationStatus) && rule.evaluator?.module && rule.evaluator?.inputEvidence?.length && sameMembers(rule.evaluator.outputStatuses, GATE_STATUSES)));
  });

  rules.forEach((rule) => {
    const sourceClaims = rule.sourceClaimIds.map((id) => claimById.get(id)).filter(Boolean);
    const sourceReviewStates = sourceClaims.map((claim) => claim.accuracyReview?.status);
    const expectedEvidenceAcceptance = sourceReviewStates.includes("rejected")
      ? "rejected"
      : sourceReviewStates.length > 0 && sourceReviewStates.every((status) => status === "accepted")
        ? "accepted"
        : "under_review";
    check(`${rule.ruleId} has an honest implementation status`, IMPLEMENTATION_STATUSES.includes(rule.implementationStatus));
    check(`${rule.ruleId} legacy status mirrors specification status`, rule.status === rule.specificationStatus);
    check(`${rule.ruleId} uses a known evidence acceptance state`, RULE_EVIDENCE_ACCEPTANCE.includes(rule.evidenceAcceptance));
    check(`${rule.ruleId} evidence acceptance follows source accuracy reviews`, rule.evidenceAcceptance === expectedEvidenceAcceptance);
    check(`${rule.ruleId} independent evidence authorization follows acceptance`, rule.independentEvidenceAuthorized === (rule.evidenceAcceptance === "accepted"));
    if (["implemented", "verified"].includes(rule.implementationStatus)) {
      check(`${rule.ruleId} implemented evaluator module exists`, existsSync(resolve(root, rule.evaluator.module)));
      check(`${rule.ruleId} has valid implementation evidence`, implementationEvidenceValid({
        status: rule.implementationStatus,
        evidence: rule.implementationEvidence,
        modulePath: resolve(root, rule.evaluator.module),
        expectedExport: rule.evaluator.function
      }));
      check(`${rule.ruleId} evaluator export exists`, moduleExportsName(resolve(root, rule.evaluator.module), rule.evaluator.function));
    } else {
      check(`${rule.ruleId} does not claim implementation evidence`, rule.implementationEvidence === undefined);
    }
    check(`${rule.ruleId} maps to a declared tree branch`, expectedBranchSet.has(`${rule.treeId}:${rule.branchId}`));
    check(`${rule.ruleId} uses a known evidence class`, EVIDENCE_CLASSES.includes(rule.evidenceClass));
    check(`${rule.ruleId} references existing claims`, rule.sourceClaimIds?.length > 0 && rule.sourceClaimIds.every((id) => claimIds.has(id)));
    if (rule.specificationStatus === "active") check(`${rule.ruleId} active specification sources have explicit lifecycle`, sourceClaims.length === rule.sourceClaimIds.length && sourceClaims.every((claim) => claim.status === CLAIM_LIFECYCLE_BY_REVIEW[claim.accuracyReview?.status]));
    check(`${rule.ruleId} maps to PRD requirements`, rule.requirementIds?.length > 0 && rule.requirementIds.every((id) => prdRequirementIds.has(id)));
    check(`${rule.ruleId} uses only declared page types`, rule.applicablePageTypes?.length > 0 && rule.applicablePageTypes.every((pageType) => PAGE_TYPES.includes(pageType)));
    check(`${rule.ruleId} has applicability and contraindications`, rule.applicabilityConditions?.length > 0 && rule.contraindications?.length > 0);
    check(`${rule.ruleId} has required evidence`, rule.requiredEvidence?.length > 0);
    check(`${rule.ruleId} has valid review dates`, validDate(rule.lastReviewedAt) && validDate(rule.reviewDueAt));
    check(`${rule.ruleId} review dates are chronological`, rule.lastReviewedAt <= rulesDoc.referenceDate && rulesDoc.referenceDate <= rule.reviewDueAt);
    const ownReviewDueAt = addUtcMonths(rule.lastReviewedAt, rulesDoc.defaults?.ruleReviewMonthsByEvidenceClass?.[rule.evidenceClass]);
    const earliestSourceReviewDueAt = rule.sourceClaimIds.map((id) => claimById.get(id)?.reviewDueAt).filter(Boolean).sort()[0];
    check(`${rule.ruleId} review cannot outlive its policy or sources`, rule.reviewDueAt === [ownReviewDueAt, earliestSourceReviewDueAt].filter(Boolean).sort()[0]);
    if (rule.specificationStatus === "active") check(`${rule.ruleId} is not stale at reference date`, rule.reviewDueAt >= REFERENCE_DATE);
    if (rule.evidenceClass === "local_heuristic") {
      check(`${rule.ruleId} local heuristic is capped at P2`, rule.severityModel?.maxPriority === "P2" && rule.severityModel?.blockerAllowed === false);
    }
    if (rule.severityModel?.maxPriority === "P0") {
      check(`${rule.ruleId} P0 rule ID is explicitly allowlisted`, SEO_P0_RULE_ALLOWLIST.has(rule.ruleId));
      const directAccessP0 = rule.treeId === "visibility_tree_v2" && rule.branchId === "access";
      const boundedNoindexP0 = rule.treeId === "visibility_tree_v2"
        && rule.branchId === "indexability_canonical"
        && rule.sourceClaimIds.includes("claim_google_robots_meta")
        && rule.applicabilityConditions.some((item) => /approved for indexing|index intent/i.test(item))
        && rule.requiredEvidence.some((item) => /noindex|X-Robots-Tag/i.test(item));
      check(`${rule.ruleId} P0 is restricted to direct access or bounded noindex evidence`, directAccessP0 || boundedNoindexP0);
      check(`${rule.ruleId} P0 is restricted to protocol or official evidence`, ["protocol_constraint", "official_guidance"].includes(rule.evidenceClass));
      check(`${rule.ruleId} P0 requires direct evidence`, rule.requiredEvidence.some((item) => /direct|HTTP|header|noindex|render|crawl|security|production/i.test(item)));
    }
    if (SEO_P0_RULE_ALLOWLIST.has(rule.ruleId)) {
      check(`${rule.ruleId} preserves its approved P0 identity`, rule.severityModel?.maxPriority === "P0" && rule.severityModel?.blockerAllowed === true);
    }
    if (rule.severityModel?.blockerAllowed && rule.severityModel?.maxPriority !== "P0") {
      check(`${rule.ruleId} non-P0 blocker is explicitly a release policy`, /release blocker|发布阻断/i.test(rule.severityModel?.rule));
    }
    if (rule.evidenceClass === "vendor_claim") {
      check(`${rule.ruleId} vendor claim cannot block or apply`, rule.severityModel?.blockerAllowed === false && ["read", "propose"].includes(rule.automationPermission));
    }
    const vendorOnly = sourceClaims.length > 0 && sourceClaims.every((claim) => claim.evidenceClass === "vendor_claim");
    if (vendorOnly) {
      check(`${rule.ruleId} vendor-only evidence becomes an experiment hypothesis`, rule.evidenceClass === "experiment_hypothesis" && rule.severityModel?.blockerAllowed === false && ["read", "propose"].includes(rule.automationPermission));
    }
  });

  const referencedClaims = new Set(rules.flatMap((rule) => rule.sourceClaimIds || []));
  claims.forEach((claim) => {
    claim.productMappings.forEach((mapping) => check(`${claim.claimId} maps to a declared tree branch`, expectedBranchSet.has(`${mapping.treeId}:${mapping.branchId}`)));
  });
  check("every PRD requirement has an active rule", [...prdRequirementIds].every((id) => activeRuleRequirementIds.has(id)), [...prdRequirementIds].filter((id) => !activeRuleRequirementIds.has(id)).join(", "));
  check("claim ledger has no orphan claims", claims.every((claim) => referencedClaims.has(claim.claimId)), claims.filter((claim) => !referencedClaims.has(claim.claimId)).map((claim) => claim.claimId).join(", "));

  if (sourceVerificationDoc) {
    const resultIds = sourceVerificationDoc.results?.map((result) => result.claimId) || [];
    const resultByClaimId = new Map((sourceVerificationDoc.results || []).map((result) => [result.claimId, result]));
    const countStatus = (field, status) => (sourceVerificationDoc.results || []).filter((result) => result[field]?.status === status).length;
    const hasNetworkObservation = (sourceVerificationDoc.results || []).some((result) => result.http?.status !== "not_checked" || !["not_checked", "not_applicable"].includes(result.doi?.status));
    check("source verification snapshot matches reference date", sourceVerificationDoc.referenceDate === REFERENCE_DATE);
    check("source verification snapshot records checker version and mode", /^2\.\d+\.\d+$/.test(sourceVerificationDoc.checkerVersion || "") && ["offline", "network"].includes(sourceVerificationDoc.networkConfig?.mode) && Number.isInteger(sourceVerificationDoc.networkConfig?.timeoutMs));
    check("source verification checkedAt matches observation mode", hasNetworkObservation ? validDateTime(sourceVerificationDoc.checkedAt) : sourceVerificationDoc.checkedAt === null);
    check("source verification mode matches its observations", sourceVerificationDoc.networkConfig?.mode === (hasNetworkObservation ? "network" : "offline"));
    check("source verification network results are non-blocking", sourceVerificationDoc.policy?.offlineCiRequiresNetwork === false && sourceVerificationDoc.policy?.networkResultsReleaseBlocking === false);
    check("source verification covers every claim exactly once", sameMembers(resultIds, [...claimIds]) && unique(resultIds));
    check("source verification fingerprints match the current ledger", claims.every((claim) => sourceVerificationDoc.results?.find((result) => result.claimId === claim.claimId)?.sourceFingerprint === sourceFingerprint(claim)));
    check("source verification URLs match the current ledger", claims.every((claim) => resultByClaimId.get(claim.claimId)?.url === claim.source.url));
    const expectedLedgerHash = sha256(canonicalJson(claimsDoc));
    const expectedResultsHash = sha256(canonicalJson(sourceVerificationDoc.results || []));
    check("source verification integrity hashes match current evidence", sourceVerificationDoc.integrity?.claimLedgerSha256 === expectedLedgerHash && sourceVerificationDoc.integrity?.resultsSha256 === expectedResultsHash);
    check("source verification declares its unsigned trust boundary", sourceVerificationDoc.integrity?.signatureStatus === "unsigned_local_observation" && /not signed|not independently attested|does not prove/i.test(sourceVerificationDoc.integrity?.trustBoundary || ""));
    check("source verification summary is derived from results", sourceVerificationDoc.summary?.total === claims.length
      && sourceVerificationDoc.summary?.notChecked === countStatus("http", "not_checked")
      && sourceVerificationDoc.summary?.reachable === countStatus("http", "reachable")
      && sourceVerificationDoc.summary?.restricted === countStatus("http", "restricted")
      && sourceVerificationDoc.summary?.unavailable === countStatus("http", "unavailable")
      && sourceVerificationDoc.summary?.doiMatched === countStatus("doi", "matched")
      && sourceVerificationDoc.summary?.doiReviewRequired === countStatus("doi", "review_required")
      && sourceVerificationDoc.summary?.doiUnavailable === countStatus("doi", "unavailable"));
    claims.forEach((claim) => {
      const result = resultByClaimId.get(claim.claimId);
      if (!result) return;
      check(`${claim.claimId} HTTP observation is internally consistent`, httpObservationConsistent(result.http));
      if (!claim.source.doi) {
        check(`${claim.claimId} non-DOI source has not_applicable DOI status`, result.doi?.status === "not_applicable" && result.doi?.doi === null);
      } else {
        check(`${claim.claimId} source verification DOI matches the ledger`, String(result.doi?.doi || "").toLowerCase() === claim.source.doi.toLowerCase());
        if (result.doi?.status === "matched") {
          check(`${claim.claimId} matched DOI result is internally consistent`, result.doi.publicationYear === claim.source.publicationYear && result.doi.titleSimilarity >= 0.6 && result.doi.reasons.length === 0);
        }
        if (result.doi?.status === "review_required") {
          check(`${claim.claimId} DOI review result explains the mismatch`, result.doi.reasons.length > 0 && result.doi.manualReview?.status);
          check(`${claim.claimId} DOI manual review has a disposition path`, result.doi.manualReview?.rationale && result.doi.manualReview?.nextAction
            && (result.doi.manualReview.status === "pending"
              ? result.doi.manualReview.reviewer === null && result.doi.manualReview.reviewedAt === null
              : Boolean(result.doi.manualReview.reviewer) && validDateTime(result.doi.manualReview.reviewedAt)));
        }
      }
    });
  }
}

check("legacy PRD points to authoritative V2 PRD", legacyPrd.includes("Superseded by V2") && legacyPrd.includes("PRD-seo-evidence-decision-system-v2.md"));
check("legacy decision PRD points to authoritative V2 PRD", legacyDecisionPrd.includes("Superseded by V2") && legacyDecisionPrd.includes("PRD-seo-evidence-decision-system-v2.md"));
check("README links authoritative V2 PRD", readme.includes("PRD-seo-evidence-decision-system-v2.md"));
check("README links claim and rule registries", readme.includes("research-claims.json") && readme.includes("rules.json"));
check("README documents offline V2 verification command", readme.includes("node verify-prd-v2.mjs"));
check("README documents separate non-blocking source check", readme.includes("node scripts/check-seo-v2-sources.mjs") && readme.includes("网络结果不阻断离线 CI"));
check("source checker keeps network results separate from offline acceptance", sourceChecker.includes("networkResultsReleaseBlocking: false") && sourceChecker.includes("offlineCiRequiresNetwork: false"));
check("standard Draft 2020-12 validator is explicit and pinned", standardSchemaValidator.includes("Draft202012Validator") && standardSchemaValidator.includes("FormatChecker") && standardSchemaRequirements.trim() === "jsonschema==4.25.1");
check("Workbench imports the single verifier manifest", workbenchApi.includes('from "./verifier-manifest.mjs"') && workbenchApi.includes("resolveManifestSelection"));
check("popup has no verifier suite fallback", popup.includes("DEFAULT_VERIFIER_SUITES = []") && !popup.includes('name: "full", count:'));
check("documentation-only V2 verifier does not alter popup suite labels", !popup.includes("V2 PRD") && !popup.includes('name: "quick", count: 9'));

for (const item of checks) {
  console.log(`${item.ok ? "PASS" : "FAIL"} ${item.name}${item.ok || !item.detail ? "" : ` :: ${item.detail}`}`);
}

const failed = checks.filter((item) => !item.ok);
console.log(`\nSEO V2 PRD package: ${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length) process.exitCode = 1;

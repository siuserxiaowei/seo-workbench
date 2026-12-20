#!/usr/bin/env node

import { readFile, realpath } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { parseStrictIsoDateTime } from "./strict-time.mjs";
import { validateSchemaInstance } from "./strict-schema.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_INPUT = resolve(ROOT, "references/research-adoptions.json");
const SCHEMA_PATH = resolve(ROOT, "references/research-adoption.schema.json");
const IMPLEMENTATION_STATES = ["specified", "source_present", "exported", "wired_to_reachable_entrypoint", "integration_fixture_verified", "runtime_verified", "production_observed"];
const CLAIM_EVIDENCE_CLASSES = new Set(["protocol_constraint", "official_guidance", "research_supported_mechanism", "calibrated_model", "local_heuristic", "vendor_claim", "experiment_hypothesis"]);
const CLAIM_SOURCE_TYPES = new Set(["official", "protocol", "paper", "vendor"]);
const CLAIM_STATUSES = new Set(["active", "under_review", "retired"]);
const CLAIM_REVIEW_STATUSES = new Set(["pending", "accepted", "rejected"]);
const CLAIM_IMPLEMENTATION_STATES = new Set(["specified", "implemented", "verified", "retired"]);
const SHA256 = /^[a-f0-9]{64}$/;
const SHA256_OR_WORKTREE = /^(?:[a-f0-9]{40,64}|working-tree:[a-f0-9]{64})$/;
const EXPORT_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const NEGATION_MARKER = /\b(?:no|not|never|neither|nor|cannot|can't|couldn't|doesn't|don't|didn't|isn't|aren't|wasn't|weren't|won't|wouldn't|shouldn't|mustn't|without|unsupported|unproven|forbidden|prohibited|disallowed|excluded)\b|\b(?:rather than|instead of|fails? to)\b|\bnon[-\s]/i;
const AFFIRMATIVE_CAPABILITY_VERB = /\b(?:prove(?:s|d|n|ing)?|guarantee(?:s|d|ing)?|ensure(?:s|d|ing)?|improv(?:e|es|ed|ing)|increase(?:s|d|ing)?|boost(?:s|ed|ing)?|predict(?:s|ed|ing)?|establish(?:es|ed|ing)?|confirm(?:s|ed|ing)?|certif(?:y|ies|ied|ying)|authoriz(?:e|es|ed|ing)|permit(?:s|ted|ting)?|allow(?:s|ed|ing)?|recommend(?:s|ed|ing)?|enable(?:s|d|ing)?|support(?:s|ed|ing)?|deliver(?:s|ed|ing)?|trigger(?:s|ed|ing)?|use(?:s|d|ing)?)\b/gi;
const AFFIRMATIVE_CAPABILITY_COPULA = /\b(?:is|are|constitutes?|represents?|serves?\s+as)\s+(?:an?\s+)?(?:google\s+search\s+)?(?:ranking|indexing|ai\s+citation|citation|causal|identity|quality|ai[-\s]readiness)\s+(?:signal|factor|proof|guarantee|prediction|certification|score)\b/i;
const BOUNDARY_REVERSAL = /\b(?:no|without)\s+(?:material\s+)?(?:limitation|restriction|boundary|constraint|exclusion)s?\b|\b(?:nothing|none)\s+(?:is\s+)?(?:excluded|forbidden|unsupported|prohibited)\b/i;

const RESTRICTED_CAPABILITIES = [
  { label: "ranking", patterns: [/\brank(?:ing|ings|ed|s)?\b/i, /\borganic\s+(?:visibility|performance|traffic)\b/i] },
  { label: "indexing", patterns: [/\bindex(?:ing|ation|ed)?\b/i, /\bindexability\b/i] },
  { label: "AI citation", patterns: [/\b(?:ai|llm)\s+cit(?:e|ed|es|ation|ations)\b/i, /\bcitation\s+(?:prediction|predictions|likelihood|pickup|visibility)\b/i] },
  { label: "identity", patterns: [/\bidentity\b/i, /\bauthenticat(?:e|es|ed|ing|ion)\b/i] },
  { label: "causality", patterns: [/\bcausal(?:ity|ly)?\b/i, /\bcounterfactual\b/i] },
  { label: "source truth", patterns: [/\bsource\s+truth\b/i, /\bfactual\s+(?:truth|accuracy)\b/i] },
  { label: "score", patterns: [/\bscore(?:s|d)?\b/i] },
  { label: "public proxy", patterns: [/\b(?:public|third[-\s]party|cors)\s+(?:cors\s+)?prox(?:y|ies)\b/i, /\bprox(?:y|ies)\s+(?:egress|evidence|fetch)\b/i] },
  { label: "automatic destructive action", patterns: [/\bauto(?:matic(?:ally)?|mated)?[-\s\w/]{0,48}\b(?:redirect(?:s|ed|ing)?|noindex(?:ed|ing)?|merg(?:e|es|ed|ing)|delet(?:e|es|ed|ing)|publish(?:es|ed|ing)?|deploy(?:s|ed|ing)?)\b/i] }
];

const SPECIAL_BOUNDARY_POLICIES = [
  {
    label: "OKF",
    matches: (record) => record?.adoptionId === "adoption_okf_v02_evidence_governance" || record?.claimIds?.includes("claim_okf_v02_governance"),
    targetPageDefault: "not_applicable",
    requirements: [
      { label: "ranking", patterns: [/\brank(?:ing|ings|ed|s)?\b/i] },
      { label: "indexing", patterns: [/\bindex(?:ing|ation|ed)?\b/i, /\bindexability\b/i] },
      { label: "AI citation", patterns: [/\b(?:ai|llm)\s+cit(?:e|ed|es|ation|ations)\b/i, /\bcitation\s+(?:prediction|predictions|likelihood|pickup|visibility)\b/i] },
      { label: "identity", patterns: [/\bidentity\b/i, /\bauthenticat(?:e|es|ed|ing|ion)\b/i] },
      { label: "causality", patterns: [/\bcausal(?:ity|ly)?\b/i, /\bcounterfactual\b/i] }
    ]
  },
  {
    label: "SEO ProCheck",
    matches: (record) => record?.adoptionId === "adoption_seoprocheck_bounded_patterns" || record?.claimIds?.includes("claim_seoprocheck_pattern"),
    requiredEgress: "third_party_observed",
    requirements: [
      { label: "score", patterns: [/\bscore(?:s|d)?\b/i] },
      { label: "public proxy", patterns: [/\b(?:public|third[-\s]party|cors)\s+(?:cors\s+)?prox(?:y|ies)\b/i] },
      {
        label: "automated redirect/noindex/merge",
        allPatterns: [
          /\bauto(?:matic(?:ally)?|mated)?\b/i,
          /\bredirect(?:s|ed|ing)?\b/i,
          /\bnoindex(?:ed|ing)?\b/i,
          /\bmerg(?:e|es|ed|ing)\b/i
        ]
      },
      { label: "citation prediction", patterns: [/\bcitation\s+(?:prediction|predictions|likelihood|pickup|visibility)\b/i, /\b(?:ai|llm)\s+cit(?:e|ed|es|ation|ations)\b/i] },
      { label: "causal diagnosis", patterns: [/\bcausal(?:ity|ly)?\b/i, /\bcausally\b/i] },
      { label: "SEO outcome", patterns: [/\bseo\s+outcome(?:s)?\b/i, /\brank(?:ing|ings|ed|s)?\b/i, /\bindex(?:ing|ation|ed)?\b/i] }
    ]
  }
];

function add(errors, id, message) {
  errors.push(`${id}: ${message}`);
}

function isDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function isDateTime(value) {
  return parseStrictIsoDateTime(value) !== null;
}

function isInside(root, candidate) {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot === "" || (!pathFromRoot.startsWith("..") && !pathFromRoot.startsWith("/"));
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function claimDigest(claim) {
  return createHash("sha256").update(canonicalJson(claim)).digest("hex");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function uniqueNonEmptyStrings(value) {
  return Array.isArray(value) && value.length > 0 && value.every(nonEmpty) && new Set(value).size === value.length;
}

function splitNarrativeClauses(value) {
  return String(value || "")
    .split(/(?:[.!?;\n]+|\bbut\b|\bhowever\b|\byet\b|\bwhereas\b)/i)
    .map((clause) => clause.trim())
    .filter(Boolean);
}

function matchesAny(value, patterns) {
  return patterns.some((pattern) => pattern.test(value));
}

function affirmativeVerbIsNegated(clause, start, end) {
  const before = clause.slice(Math.max(0, start - 64), start);
  const after = clause.slice(end, Math.min(clause.length, end + 32));
  if (/\bnot\s+only\s*$/i.test(before)) return false;
  return /\b(?:does?|did|is|are|was|were|can|could|will|would|may|might|must|shall|should|has|have|had)\s+not(?:\s+[a-z-]+){0,2}\s*$/i.test(before)
    || /\b(?:cannot|can't|couldn't|doesn't|don't|didn't|isn't|aren't|wasn't|weren't|won't|wouldn't|shouldn't|mustn't|never)(?:\s+[a-z-]+){0,2}\s*$/i.test(before)
    || /\bno(?:\s+[a-z-]+){1,3}\s*$/i.test(before)
    || /\bnot(?:\s+[a-z-]+){0,2}\s*$/i.test(before)
    || /^\s*(?:neither|no|not)\b/i.test(after);
}

function containsAffirmativeCapabilityVerb(clause) {
  const verbs = new RegExp(AFFIRMATIVE_CAPABILITY_VERB.source, AFFIRMATIVE_CAPABILITY_VERB.flags);
  let match;
  while ((match = verbs.exec(clause)) !== null) {
    if (!affirmativeVerbIsNegated(clause, match.index, match.index + match[0].length)) return true;
  }
  return AFFIRMATIVE_CAPABILITY_COPULA.test(clause);
}

function findPatternMatches(value, pattern) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return [...String(value || "").matchAll(new RegExp(pattern.source, flags))];
}

function capabilityMentionIsLocallyNegated(clause, match) {
  const before = clause.slice(Math.max(0, match.index - 112), match.index);
  const after = clause.slice(match.index + match[0].length, Math.min(clause.length, match.index + match[0].length + 64));
  const negation = [...before.matchAll(new RegExp(NEGATION_MARKER.source, "gi"))].at(-1);
  if (negation) {
    const between = before.slice((negation.index || 0) + negation[0].length);
    const startsNewAssertion = /\b(?:and|or|but)\b\s+(?:the\s+)?(?:workflow|system|tool|adoption|record|okf|seo\s+procheck|it|this|[a-z0-9_-]+)\s+(?:is|are|was|were|uses?|relies?|proves?|guarantees?|ensures?|predicts?|establishes?|authenticates?|authorizes?|permits?|allows?|automatically)\b/i.test(between);
    if (!/\bnot\s+only\b/i.test(before.slice(Math.max(0, (negation.index || 0) - 4)))
      && !/[.!?;,:]/.test(between)
      && !startsNewAssertion
      && !/\b(?:limitation|restriction|boundary|constraint|exclusion)s?\b/i.test(between)
      && between.trim().split(/\s+/).filter(Boolean).length <= 8) return true;
  }
  return /^\s*(?:claims?\s+)?(?:is|are|was|were|can|could|will|would|may|might|must|should|has|have|had)?\s*(?:not|never|unsupported|unproven|forbidden|prohibited|disallowed|excluded)\b/i.test(after);
}

function validateRestrictedNarratives(record, errors, id) {
  const supportClauses = splitNarrativeClauses(record?.supports);
  const unsupportedClauses = splitNarrativeClauses(record?.doesNotSupport);

  for (const capability of RESTRICTED_CAPABILITIES) {
    const affirmativeSupport = supportClauses.some((clause) => capability.patterns.some((pattern) => findPatternMatches(clause, pattern)
      .some((match) => !capabilityMentionIsLocallyNegated(clause, match))));
    if (affirmativeSupport) add(errors, id, `supports contains an affirmative ${capability.label} capability claim; restricted capabilities must be absent or explicitly negated`);

    const affirmativeLimitation = unsupportedClauses.some((clause) => matchesAny(clause, capability.patterns)
      && containsAffirmativeCapabilityVerb(clause));
    if (affirmativeLimitation) add(errors, id, `doesNotSupport contains an affirmative ${capability.label} capability claim instead of a limitation`);
  }

  if (BOUNDARY_REVERSAL.test(String(record?.doesNotSupport || ""))) {
    add(errors, id, "doesNotSupport cannot negate the existence of its own limitations");
  }
}

function validateSpecialBoundaryPolicy(record, errors, id) {
  for (const policy of SPECIAL_BOUNDARY_POLICIES) {
    if (!policy.matches(record)) continue;
    if (policy.targetPageDefault && record?.targetPageDefault !== policy.targetPageDefault) add(errors, id, `${policy.label} adoption requires targetPageDefault=${policy.targetPageDefault}`);
    if (policy.requiredEgress && record?.privacy?.egress !== policy.requiredEgress) add(errors, id, `${policy.label} adoption requires privacy.egress=${policy.requiredEgress}`);
    const limitationClauses = splitNarrativeClauses(record?.doesNotSupport);
    for (const requirement of policy.requirements) {
      const present = limitationClauses.some((clause) => {
        const describesLimitation = !BOUNDARY_REVERSAL.test(clause) && !containsAffirmativeCapabilityVerb(clause);
        if (!describesLimitation) return false;
        return requirement.allPatterns
          ? requirement.allPatterns.every((pattern) => pattern.test(clause))
          : matchesAny(clause, requirement.patterns);
      });
      if (!present) add(errors, id, `${policy.label} ${requirement.label} limitation must be explicitly stated in doesNotSupport`);
    }
  }
}

function validateClaimSchema(claim, errors, index) {
  const id = nonEmpty(claim?.claimId) ? claim.claimId : `claims[${index}]`;
  const allowed = ["schemaVersion", "claimId", "evidenceClass", "source", "statementType", "sourceLocator", "accuracyReview", "quotedText", "statement", "supports", "doesNotSupport", "applicability", "limitations", "productMappings", "accessedAt", "lastReviewedAt", "reviewDueAt", "owner", "status"];
  ensureObjectShape(claim, allowed, allowed, errors, id, "claim");
  if (claim?.schemaVersion !== "2.0" || !/^claim_[a-z0-9_]+$/.test(String(claim?.claimId || ""))) add(errors, id, "claim needs schemaVersion 2.0 and a normalized claimId");
  if (!CLAIM_EVIDENCE_CLASSES.has(claim?.evidenceClass)) add(errors, id, "claim has an invalid evidenceClass");

  const source = claim?.source;
  ensureObjectShape(source, ["title", "authorsOrPublisher", "sourceType", "url", "doi", "publicationDateType", "publicationYear"], ["title", "authorsOrPublisher", "sourceType", "url", "publicationDateType", "publicationYear"], errors, id, "claim.source");
  if (!nonEmpty(source?.title) || !nonEmpty(source?.authorsOrPublisher) || !CLAIM_SOURCE_TYPES.has(source?.sourceType) || !/^https?:\/\//.test(String(source?.url || ""))) add(errors, id, "claim source requires title, publisher, supported type, and HTTP(S) URL");
  if (!['published', 'living_document_unknown'].includes(source?.publicationDateType)) add(errors, id, "claim source has invalid publicationDateType");
  if (source?.publicationYear !== null && (!Number.isInteger(source?.publicationYear) || source.publicationYear < 1990 || source.publicationYear > 2100)) add(errors, id, "claim source publicationYear is invalid");

  if (!['quote', 'paraphrase'].includes(claim?.statementType) || !nonEmpty(claim?.sourceLocator) || !nonEmpty(claim?.statement) || !nonEmpty(claim?.supports) || !nonEmpty(claim?.doesNotSupport) || !uniqueNonEmptyStrings(claim?.applicability) || !uniqueNonEmptyStrings(claim?.limitations) || !nonEmpty(claim?.owner)) add(errors, id, "claim narrative, locator, applicability, limitations, and owner are required");
  if (claim?.statementType === "quote" && !nonEmpty(claim?.quotedText)) add(errors, id, "quoted claims require quotedText");
  if (claim?.statementType === "paraphrase" && claim?.quotedText !== null) add(errors, id, "paraphrased claims must keep quotedText=null");
  if (![claim?.accessedAt, claim?.lastReviewedAt, claim?.reviewDueAt].every(isDate)) add(errors, id, "claim dates must be strict calendar dates");
  if (isDate(claim?.accessedAt) && isDate(claim?.lastReviewedAt) && claim.lastReviewedAt < claim.accessedAt) add(errors, id, "lastReviewedAt cannot precede accessedAt");
  if (isDate(claim?.lastReviewedAt) && isDate(claim?.reviewDueAt) && claim.reviewDueAt < claim.lastReviewedAt) add(errors, id, "reviewDueAt cannot precede lastReviewedAt");
  if (!CLAIM_STATUSES.has(claim?.status)) add(errors, id, "claim has an invalid lifecycle status");

  const review = claim?.accuracyReview;
  ensureObjectShape(review, ["status", "reviewer", "reviewedAt", "rationale", "nextAction"], ["status", "reviewer", "reviewedAt", "rationale", "nextAction"], errors, id, "claim.accuracyReview");
  if (!CLAIM_REVIEW_STATUSES.has(review?.status) || !nonEmpty(review?.rationale) || !nonEmpty(review?.nextAction)) add(errors, id, "claim accuracy review is incomplete");
  if (review?.status === "pending" && (review?.reviewer !== null || review?.reviewedAt !== null)) add(errors, id, "pending claim review cannot carry a reviewer or reviewedAt");
  if (["accepted", "rejected"].includes(review?.status) && (!nonEmpty(review?.reviewer) || !isDateTime(review?.reviewedAt))) add(errors, id, "concluded claim review requires reviewer and strict reviewedAt");
  if (claim?.status === "active" && review?.status !== "accepted") add(errors, id, "active claim requires an accepted accuracyReview; pending claims must use under_review");
  if (review?.status === "rejected" && claim?.status !== "retired") add(errors, id, "rejected claim must be retired");

  if (!Array.isArray(claim?.productMappings) || !claim.productMappings.length) {
    add(errors, id, "claim needs at least one product mapping");
    return;
  }
  claim.productMappings.forEach((mapping, mappingIndex) => {
    const label = `claim.productMappings[${mappingIndex}]`;
    ensureObjectShape(mapping, ["treeId", "branchId", "module", "function", "implementationStatus", "verification", "implementationEvidence"], ["treeId", "branchId", "module", "function", "implementationStatus", "verification"], errors, id, label);
    if (![mapping?.treeId, mapping?.branchId, mapping?.module, mapping?.verification].every(nonEmpty) || !EXPORT_NAME.test(String(mapping?.function || "")) || !CLAIM_IMPLEMENTATION_STATES.has(mapping?.implementationStatus)) add(errors, id, `${label} is incomplete or invalid`);
    if (["implemented", "verified"].includes(mapping?.implementationStatus)) {
      const evidence = mapping?.implementationEvidence;
      const evidenceFields = ["sourceRevision", "moduleSha256", "exportName", "verifierFile", "runArtifact", "runId", "passedAt", "outputSha256"];
      ensureObjectShape(evidence, evidenceFields, evidenceFields, errors, id, `${label}.implementationEvidence`);
      if (!SHA256_OR_WORKTREE.test(String(evidence?.sourceRevision || "")) || !SHA256.test(String(evidence?.moduleSha256 || "")) || evidence?.exportName !== mapping?.function) add(errors, id, `${label} implemented status requires bound source revision, module hash, and matching export`);
      if (mapping?.implementationStatus === "verified" && (!nonEmpty(evidence?.verifierFile) || !nonEmpty(evidence?.runArtifact) || !nonEmpty(evidence?.runId) || !isDateTime(evidence?.passedAt) || !SHA256.test(String(evidence?.outputSha256 || "")))) add(errors, id, `${label} verified status requires a complete verifier run receipt`);
    } else if (mapping?.implementationEvidence !== undefined) {
      add(errors, id, `${label} cannot carry implementationEvidence before implementation`);
    }
  });
}

function validateClaimLedger(ledger, errors) {
  const fields = ["schemaVersion", "referenceDate", "owner", "reviewPolicy", "claims"];
  ensureObjectShape(ledger, fields, fields, errors, "claim-ledger", "claim ledger");
  if (ledger?.schemaVersion !== "2.0" || !isDate(ledger?.referenceDate) || !nonEmpty(ledger?.owner) || !Array.isArray(ledger?.claims) || !ledger.claims.length) add(errors, "claim-ledger", "schemaVersion, referenceDate, owner, and claims are required");
  ensureObjectShape(ledger?.reviewPolicy, ["protocolAndOfficialMonths", "paperMonths", "vendorAndHeuristicMonths"], ["protocolAndOfficialMonths", "paperMonths", "vendorAndHeuristicMonths"], errors, "claim-ledger", "reviewPolicy");
  for (const value of Object.values(ledger?.reviewPolicy || {})) if (!Number.isInteger(value) || value < 1) add(errors, "claim-ledger", "reviewPolicy values must be positive integers");
  (ledger?.claims || []).forEach((claim, index) => validateClaimSchema(claim, errors, index));
}

function adoptionReviewDigest(record) {
  const copy = structuredClone(record);
  copy.review = {
    status: "pending",
    reviewDueAt: copy.review?.reviewDueAt ?? null,
    semanticReviewer: null,
    reviewedAt: null,
    rationale: null,
    reviewReceipt: null
  };
  return sha256(canonicalJson(copy));
}

function ensureObjectShape(value, allowed, required, errors, id, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return add(errors, id, `${label} must be an object`);
  const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(value, field));
  const unknown = Object.keys(value).filter((field) => !allowed.includes(field));
  if (missing.length) add(errors, id, `${label} is missing ${missing.join(", ")}`);
  if (unknown.length) add(errors, id, `${label} has unsupported fields ${unknown.join(", ")}`);
}

async function validateSource(source, errors, id, index, inputPath, packageRoot) {
  const label = `sources[${index}]`;
  const fields = ["sourceId", "title", "url", "sourceClass", "revision", "accessedAt", "accessState", "bodySha256", "snapshotLocator", "snapshotFormat", "receiptLocator", "receiptSha256", "role"];
  ensureObjectShape(source, fields, fields, errors, id, label);
  if (!/^[a-z0-9][a-z0-9._-]+$/.test(String(source?.sourceId || "")) || !String(source?.title || "").trim() || !/^https:\/\//.test(String(source?.url || "")) || !String(source?.revision || "").trim()) add(errors, id, `${label} requires sourceId, title, HTTPS URL, and revision`);
  if (!["protocol", "official", "paper", "project_spec", "vendor", "secondary"].includes(source?.sourceClass)) add(errors, id, `${label} has invalid sourceClass`);
  if (!["captured", "partial", "unavailable"].includes(source?.accessState)) add(errors, id, `${label} has invalid accessState`);
  if (!["governing", "corroborating", "discovery_only"].includes(source?.role)) add(errors, id, `${label} has invalid role`);
  if (!isDate(source?.accessedAt)) add(errors, id, `${label} needs a valid accessedAt date`);
  if (["captured", "partial"].includes(source?.accessState) && !SHA256.test(String(source?.bodySha256 || ""))) add(errors, id, `${label} captured or partial source requires a SHA-256 body hash`);
  if (source?.accessState === "unavailable" && source?.bodySha256 !== null) add(errors, id, `${label} unavailable source must keep bodySha256=null`);
  if (source?.accessState === "captured" && !String(source?.snapshotLocator || "").trim()) {
    add(errors, id, `${label} captured source requires a local snapshotLocator`);
  } else if (source?.accessState !== "captured" && source?.snapshotLocator !== null) {
    add(errors, id, `${label} non-captured source must keep snapshotLocator=null`);
  } else if (source?.accessState === "captured") {
    try {
      const snapshotPath = await realpath(resolve(dirname(inputPath), source.snapshotLocator));
      if (!isInside(packageRoot, snapshotPath)) throw new Error("source snapshot escapes the packaged skill directory");
      const bytes = await readFile(snapshotPath);
      if (sha256(bytes) !== source.bodySha256) throw new Error("source snapshot hash mismatch");
    } catch (error) {
      add(errors, id, `${label} ${error.message || String(error)}`);
    }
  }
  if (source?.accessState === "captured" && !["raw_text", "raw_html"].includes(source?.snapshotFormat)) add(errors, id, `${label} captured source requires an explicit raw_text or raw_html snapshotFormat`);
  if (source?.accessState !== "captured" && source?.snapshotFormat !== null) add(errors, id, `${label} non-captured source must keep snapshotFormat=null`);
  if (source?.accessState === "partial" && (!nonEmpty(source?.receiptLocator) || !SHA256.test(String(source?.receiptSha256 || "")))) {
    add(errors, id, `${label} partial source requires a local receiptLocator and receipt SHA-256`);
  } else if (source?.accessState !== "partial" && (source?.receiptLocator !== null || source?.receiptSha256 !== null)) {
    add(errors, id, `${label} non-partial source must keep receiptLocator and receiptSha256 null`);
  } else if (source?.accessState === "partial") {
    try {
      const receiptPath = await realpath(resolve(dirname(inputPath), source.receiptLocator));
      if (!isInside(packageRoot, receiptPath)) throw new Error("source receipt escapes the packaged skill directory");
      const bytes = await readFile(receiptPath);
      if (sha256(bytes) !== source.receiptSha256) throw new Error("source receipt hash mismatch");
      const receipt = JSON.parse(bytes.toString("utf8"));
      const expectedFields = ["schemaVersion", "sourceId", "url", "revision", "accessedAt", "observedBodySha256", "redistribution", "supports", "doesNotSupport"];
      ensureObjectShape(receipt, expectedFields, expectedFields, errors, id, `${label}.receipt`);
      if (receipt.schemaVersion !== "1.0" || receipt.sourceId !== source.sourceId || receipt.url !== source.url || receipt.revision !== source.revision || receipt.accessedAt !== source.accessedAt || receipt.observedBodySha256 !== source.bodySha256) throw new Error("source receipt does not bind sourceId, URL, revision, access date, and remote body hash");
      if (receipt.redistribution !== "remote_body_not_bundled" || !nonEmpty(receipt.supports) || !nonEmpty(receipt.doesNotSupport)) throw new Error("source receipt must declare that the remote body is not bundled and preserve evidence boundaries");
    } catch (error) {
      add(errors, id, `${label} ${error.message || String(error)}`);
    }
  }
  if (source?.sourceClass === "secondary" && source?.role === "governing") add(errors, id, `${label} secondary reporting cannot govern a mechanism`);
}

async function validateReview(record, errors, inputPath, packageRoot, reviewerRegistry) {
  const id = String(record?.adoptionId || "adoption_without_id");
  const review = record?.review;
  const fields = ["status", "reviewDueAt", "semanticReviewer", "reviewedAt", "rationale", "reviewReceipt"];
  ensureObjectShape(review, fields, fields, errors, id, "review");
  if (!["pending", "accepted", "rejected", "stale"].includes(review?.status) || !isDate(review?.reviewDueAt)) add(errors, id, "invalid review status or due date");
  const concluded = ["accepted", "rejected"].includes(review?.status);
  if (!concluded) {
    if (review?.semanticReviewer !== null || review?.reviewedAt !== null || review?.rationale !== null || review?.reviewReceipt !== null) add(errors, id, "pending or stale review cannot carry a semantic-review conclusion or receipt");
    return;
  }
  if (!String(review?.semanticReviewer || "").trim() || !isDate(review?.reviewedAt) || !String(review?.rationale || "").trim() || !review?.reviewReceipt) {
    add(errors, id, "accepted or rejected adoption requires reviewer, reviewedAt, rationale, and an independent review receipt");
    return;
  }
  const receipt = review.reviewReceipt;
  const receiptFields = ["receiptId", "locator", "artifactSha256", "adoptionDigest", "claimDigests", "sourceDigests", "reviewerRegistryId", "reviewerId", "independentFromAuthor", "verdict"];
  ensureObjectShape(receipt, receiptFields, receiptFields, errors, id, "review.reviewReceipt");
  if (!String(receipt?.receiptId || "").trim() || !String(receipt?.locator || "").trim() || !SHA256.test(String(receipt?.artifactSha256 || "")) || !String(receipt?.reviewerRegistryId || "").trim() || !String(receipt?.reviewerId || "").trim()) add(errors, id, "semantic review receipt is missing a bound ID, locator, digest, or registry identity");
  if (receipt?.reviewerId !== review.semanticReviewer || receipt?.verdict !== review.status || receipt?.independentFromAuthor !== true) add(errors, id, "semantic review receipt must match the reviewer and verdict and attest reviewer independence");
  const registeredReviewer = reviewerRegistry.reviewersById?.get(receipt?.reviewerId);
  if (receipt?.reviewerRegistryId !== reviewerRegistry.registryId || !registeredReviewer || registeredReviewer.status !== "active" || !registeredReviewer.scopes?.includes("seo_research_semantic_review") || registeredReviewer.independentFromAuthors !== true) add(errors, id, "semantic reviewer must be active, independent, in scope, and resolved through the pinned reviewer registry");
  if (receipt?.adoptionDigest !== adoptionReviewDigest(record)) add(errors, id, "semantic review receipt must bind the exact adoption body being reviewed");
  if (canonicalJson(receipt?.claimDigests) !== canonicalJson(record?.claimDigests)) add(errors, id, "semantic review receipt must bind every adopted claim digest");
  const expectedSourceDigests = Object.fromEntries((record?.sources || []).flatMap((source) => {
    if (source.accessState === "captured") return [[source.sourceId, source.bodySha256]];
    if (source.accessState === "partial") return [
      [`${source.sourceId}:remote_body`, source.bodySha256],
      [`${source.sourceId}:receipt`, source.receiptSha256]
    ];
    return [];
  }));
  if (canonicalJson(receipt?.sourceDigests) !== canonicalJson(expectedSourceDigests)) add(errors, id, "semantic review receipt must bind every captured source snapshot digest");
  try {
    const receiptPath = await realpath(resolve(dirname(inputPath), receipt.locator));
    if (!isInside(packageRoot, receiptPath)) throw new Error("semantic review receipt escapes the packaged skill directory");
    const bytes = await readFile(receiptPath);
    if (sha256(bytes) !== receipt.artifactSha256) throw new Error("semantic review receipt hash mismatch");
    const artifact = JSON.parse(bytes.toString("utf8"));
    for (const field of receiptFields.filter((field) => field !== "locator" && field !== "artifactSha256")) {
      if (canonicalJson(artifact[field]) !== canonicalJson(receipt[field])) throw new Error(`semantic review artifact does not match ${field}`);
    }
    if (artifact.reviewedAt !== review.reviewedAt || artifact.rationale !== review.rationale) throw new Error("semantic review artifact does not match reviewedAt or rationale");
  } catch (error) {
    add(errors, id, error.message || String(error));
  }
}

async function verifyBoundFile(locator, expectedHash, inputPath, packageRoot, id, label, errors) {
  if (!nonEmpty(locator) || !SHA256.test(String(expectedHash || ""))) {
    add(errors, id, `${label} requires a local locator and SHA-256`);
    return null;
  }
  try {
    const path = await realpath(resolve(dirname(inputPath), locator));
    if (!isInside(packageRoot, path)) throw new Error(`${label} escapes the packaged skill directory`);
    const bytes = await readFile(path);
    if (sha256(bytes) !== expectedHash) throw new Error(`${label} hash mismatch`);
    return { path, bytes };
  } catch (error) {
    add(errors, id, error.message || String(error));
    return null;
  }
}

async function validateImplementation(record, errors, inputPath, packageRoot) {
  const id = String(record?.adoptionId || "adoption_without_id");
  const state = record?.implementationState;
  const proof = record?.implementationProof;
  ensureObjectShape(record?.evaluator, ["module", "function"], ["module", "function"], errors, id, "evaluator");
  if (state === "specified") {
    if (record?.evaluator?.module !== null || record?.evaluator?.function !== null || proof !== null) add(errors, id, "specified research adoption cannot name an evaluator or implementation proof");
    return;
  }
  if (!nonEmpty(record?.evaluator?.module) || !EXPORT_NAME.test(String(record?.evaluator?.function || ""))) {
    add(errors, id, "implementation beyond specified requires a valid evaluator module and function");
    return;
  }
  const fields = ["sourceModule", "sourceSha256", "exportName", "entrypoint", "entrypointSha256", "fixture", "fixtureSha256", "receipt", "receiptSha256", "observedAt", "environment", "assertionCount", "failedAssertionCount"];
  ensureObjectShape(proof, fields, fields, errors, id, "implementationProof");
  if (!proof || proof.sourceModule !== record.evaluator.module) {
    add(errors, id, "implementationProof must bind the evaluator module");
    return;
  }
  const source = await verifyBoundFile(proof.sourceModule, proof.sourceSha256, inputPath, packageRoot, id, "implementation source", errors);
  if (IMPLEMENTATION_STATES.indexOf(state) >= IMPLEMENTATION_STATES.indexOf("exported")) {
    if (proof.exportName !== record.evaluator.function) add(errors, id, "export proof must bind the declared evaluator function");
  } else if (proof.exportName !== null) {
    add(errors, id, "source_present cannot claim an exported function");
  }
  if (source && IMPLEMENTATION_STATES.indexOf(state) >= IMPLEMENTATION_STATES.indexOf("exported")) {
    const sourceText = source.bytes.toString("utf8");
    const escaped = proof.exportName.replace(/[$]/g, "\\$");
    const exportPattern = new RegExp(`(?:export\\s+(?:async\\s+)?function\\s+${escaped}\\b|export\\s+(?:const|let|var)\\s+${escaped}\\b|export\\s*\\{[^}]*\\b${escaped}\\b[^}]*\\})`, "m");
    if (!exportPattern.test(sourceText)) add(errors, id, "implementation source does not export the declared evaluator function");
  }
  if (IMPLEMENTATION_STATES.indexOf(state) >= IMPLEMENTATION_STATES.indexOf("wired_to_reachable_entrypoint")) {
    await verifyBoundFile(proof.entrypoint, proof.entrypointSha256, inputPath, packageRoot, id, "reachable entrypoint", errors);
  } else if ([proof.entrypoint, proof.entrypointSha256].some((value) => value !== null)) {
    add(errors, id, `${state} cannot claim entrypoint proof before wiring`);
  }
  if (IMPLEMENTATION_STATES.indexOf(state) >= IMPLEMENTATION_STATES.indexOf("integration_fixture_verified")) {
    await verifyBoundFile(proof.fixture, proof.fixtureSha256, inputPath, packageRoot, id, "integration fixture", errors);
    if (!Number.isInteger(proof.assertionCount) || proof.assertionCount < 1 || proof.failedAssertionCount !== 0) add(errors, id, "integration verification requires nonzero assertions and zero failures");
  } else if ([proof.fixture, proof.fixtureSha256, proof.assertionCount, proof.failedAssertionCount].some((value) => value !== null)) {
    add(errors, id, `${state} cannot claim fixture results before integration verification`);
  }
  if (IMPLEMENTATION_STATES.indexOf(state) >= IMPLEMENTATION_STATES.indexOf("runtime_verified")) {
    const receiptResult = await verifyBoundFile(proof.receipt, proof.receiptSha256, inputPath, packageRoot, id, "runtime receipt", errors);
    if (!isDateTime(proof.observedAt) || !nonEmpty(proof.environment) || !receiptResult) add(errors, id, "runtime verification requires strict observedAt, environment, and a bound receipt");
    if (receiptResult) {
      try {
        const receipt = JSON.parse(receiptResult.bytes.toString("utf8"));
        if (receipt.schemaVersion !== "1.0" || receipt.adoptionId !== record.adoptionId || receipt.state !== state || receipt.evaluator?.module !== record.evaluator.module || receipt.evaluator?.function !== record.evaluator.function || receipt.sourceSha256 !== proof.sourceSha256 || receipt.entrypointSha256 !== proof.entrypointSha256 || receipt.fixtureSha256 !== proof.fixtureSha256 || receipt.observedAt !== proof.observedAt || receipt.environment !== proof.environment || receipt.assertionCount !== proof.assertionCount || receipt.failedAssertionCount !== 0) throw new Error("runtime receipt does not bind the adoption, evaluator, inputs, environment, and passing assertions");
      } catch (error) {
        add(errors, id, error.message || String(error));
      }
    }
  } else if ([proof.receipt, proof.receiptSha256, proof.observedAt, proof.environment].some((value) => value !== null)) {
    add(errors, id, `${state} cannot claim runtime or observation evidence`);
  }
  if (state === "production_observed" && proof.environment !== "production") add(errors, id, "production_observed requires environment=production");
}

async function validateRecord(record, errors, reviewedAt, claimsById, inputPath, packageRoot, reviewerRegistry) {
  const id = String(record?.adoptionId || "adoption_without_id");
  const fields = ["adoptionId", "claimIds", "claimDigests", "title", "sourceClaimClass", "derivedEvidenceClass", "sources", "mechanisms", "supports", "doesNotSupport", "claimBoundaries", "applicableArtifactTypes", "targetPageDefault", "priorityCeiling", "blockerAllowed", "automationPermission", "implementationState", "evaluator", "implementationProof", "negativeFixtures", "privacy", "license", "scoring", "review"];
  ensureObjectShape(record, fields, fields, errors, id, "record");
  if (!String(record?.title || "").trim()) add(errors, id, "title is required");
  const validClaimIds = Array.isArray(record?.claimIds) && record.claimIds.length && new Set(record.claimIds).size === record.claimIds.length && record.claimIds.every((claimId) => claimsById.has(claimId));
  if (!validClaimIds) add(errors, id, "claimIds must resolve uniquely to the pinned claim ledger");
  const digestKeys = record?.claimDigests && typeof record.claimDigests === "object" && !Array.isArray(record.claimDigests) ? Object.keys(record.claimDigests) : [];
  if (!validClaimIds || digestKeys.length !== record.claimIds.length || digestKeys.some((claimId) => !record.claimIds.includes(claimId)) || record.claimIds.some((claimId) => record.claimDigests?.[claimId] !== claimDigest(claimsById.get(claimId)))) add(errors, id, "claimDigests must bind every claimId to the exact pinned claim body");
  const resolvedClaims = validClaimIds ? record.claimIds.map((claimId) => claimsById.get(claimId)) : [];
  if (resolvedClaims.some((claim) => claim.evidenceClass !== record?.sourceClaimClass)) add(errors, id, "sourceClaimClass must match every resolved claim");
  if (!["protocol_constraint", "official_guidance", "research_supported_mechanism", "vendor_claim"].includes(record?.sourceClaimClass)) add(errors, id, "invalid sourceClaimClass");
  if (!["research_supported_mechanism", "experiment_hypothesis"].includes(record?.derivedEvidenceClass)) add(errors, id, "invalid derivedEvidenceClass");
  if (!Array.isArray(record?.sources) || !record.sources.length) add(errors, id, "at least one source is required");
  const sourceIds = (record?.sources || []).map((source) => source?.sourceId);
  if (new Set(sourceIds).size !== sourceIds.length) add(errors, id, "sourceId values must be unique within an adoption");
  await Promise.all((record?.sources || []).map((source, index) => validateSource(source, errors, id, index, inputPath, packageRoot)));
  if (!(record?.sources || []).some((source) => source.role === "governing" && ["captured", "partial"].includes(source.accessState))) add(errors, id, "a captured or receipt-bound partial governing source is required");
  for (const claim of resolvedClaims) {
    const matched = (record?.sources || []).some((source) => source.role === "governing" && ["captured", "partial"].includes(source.accessState) && source.url === claim.source?.url && SHA256.test(String(source.bodySha256 || "")));
    if (!matched) add(errors, id, `governing source must match the pinned source URL and a captured or receipt-bound remote body hash for ${claim.claimId}`);
  }
  for (const field of ["mechanisms", "applicableArtifactTypes", "negativeFixtures"]) {
    if (!Array.isArray(record?.[field]) || !record[field].length || record[field].some((value) => !String(value || "").trim()) || new Set(record[field]).size !== record[field].length) add(errors, id, `${field} requires unique non-empty values`);
  }
  if (!String(record?.supports || "").trim() || !String(record?.doesNotSupport || "").trim()) add(errors, id, "supports and doesNotSupport are required");
  const boundaryFields = ["provesRanking", "provesIndexing", "provesAiCitation", "provesCausality", "provesIdentity", "provesSourceTruth", "authorizesDestructiveAction", "authorizesTargetSiteMutation"];
  ensureObjectShape(record?.claimBoundaries, boundaryFields, boundaryFields, errors, id, "claimBoundaries");
  if (boundaryFields.some((field) => record?.claimBoundaries?.[field] !== false)) add(errors, id, "research adoption cannot prove search outcomes, identity, source truth, destructive action, or target-site mutation");
  if (!["not_applicable", "manual_review"].includes(record?.targetPageDefault)) add(errors, id, "invalid targetPageDefault");
  if (!["P2", "P3", "none"].includes(record?.priorityCeiling)) add(errors, id, "priority ceiling cannot exceed P2");
  if (record?.blockerAllowed !== false) add(errors, id, "research adoption cannot create a blocker");
  if (!["read", "propose"].includes(record?.automationPermission)) add(errors, id, "research adoption permission cannot exceed propose");
  if (!IMPLEMENTATION_STATES.includes(record?.implementationState)) add(errors, id, "invalid implementationState");
  await validateImplementation(record, errors, inputPath, packageRoot);
  if (record?.implementationState !== "specified" && record?.review?.status !== "accepted") add(errors, id, "implementation maturity beyond specified requires an accepted adoption review");
  if (record?.implementationState !== "specified" && resolvedClaims.some((claim) => claim.status !== "active" || claim.accuracyReview?.status !== "accepted")) add(errors, id, "implementation maturity beyond specified requires active claims with accepted accuracy reviews");
  ensureObjectShape(record?.privacy, ["egress", "publicProxyAllowed", "disclosureRequired"], ["egress", "publicProxyAllowed", "disclosureRequired"], errors, id, "privacy");
  if (!["none", "first_party_only", "third_party_observed", "unknown"].includes(record?.privacy?.egress) || record?.privacy?.publicProxyAllowed !== false || record?.privacy?.disclosureRequired !== true) add(errors, id, "privacy must reject public proxies and require disclosure");
  ensureObjectShape(record?.license, ["status", "copyCodeAllowed", "notes"], ["status", "copyCodeAllowed", "notes"], errors, id, "license");
  if (!["established", "not_established", "mixed", "not_applicable"].includes(record?.license?.status) || !String(record?.license?.notes || "").trim()) add(errors, id, "license status and notes are required");
  if (record?.license?.copyCodeAllowed !== false) add(errors, id, "research adoption never authorizes copying external code");
  ensureObjectShape(record?.scoring, ["universalScoreAllowed", "rankingInterpretationAllowed"], ["universalScoreAllowed", "rankingInterpretationAllowed"], errors, id, "scoring");
  if (record?.scoring?.universalScoreAllowed !== false || record?.scoring?.rankingInterpretationAllowed !== false) add(errors, id, "universal and ranking score interpretations are forbidden");
  if (record?.review?.reviewDueAt < reviewedAt && record?.review?.status !== "stale") add(errors, id, "past-due review must be stale");
  await validateReview(record, errors, inputPath, packageRoot, reviewerRegistry);
  if (record?.review?.status === "accepted" && resolvedClaims.some((claim) => claim.accuracyReview?.status !== "accepted" || claim.status !== "active")) add(errors, id, "accepted adoption requires active claims with accepted accuracy reviews");
  if (resolvedClaims.some((claim) => claim.accuracyReview?.status === "rejected" || claim.status === "retired") && record?.review?.status !== "rejected") add(errors, id, "retired or rejected claims require a rejected adoption");
  if (["rejected", "stale"].includes(record?.review?.status) && record?.implementationState !== "specified") add(errors, id, "rejected or stale adoption cannot retain an implementation maturity claim");
  if (record?.sourceClaimClass === "vendor_claim") {
    if (record?.derivedEvidenceClass !== "experiment_hypothesis" || record?.priorityCeiling !== "P2" || record?.blockerAllowed !== false || record?.automationPermission !== "propose") add(errors, id, "vendor claim must remain an isolated P2 proposal-only experiment hypothesis");
  }
  validateRestrictedNarratives(record, errors, id);
  validateSpecialBoundaryPolicy(record, errors, id);
}

async function main() {
  const inputPath = await realpath(resolve(process.argv[2] || DEFAULT_INPUT));
  const packageRoot = await realpath(ROOT);
  let document;
  let schema;
  try {
    [document, schema] = await Promise.all([inputPath, SCHEMA_PATH].map(async (file) => JSON.parse(await readFile(file, "utf8"))));
  } catch (error) {
    console.error(`FAIL invalid research adoption JSON: ${error.message}`);
    process.exit(1);
  }
  const errors = [];
  if (schema?.$schema !== "https://json-schema.org/draft/2020-12/schema" || schema?.properties?.schemaVersion?.const !== "1.3") errors.push("schema: expected Draft 2020-12 and schemaVersion 1.3");
  errors.push(...validateSchemaInstance(document, schema, "document").map((error) => `schema: ${error}`));
  if (document?.schemaVersion !== "1.3" || !isDate(document?.reviewedAt) || !Array.isArray(document?.records) || !document.records.length) errors.push("document: schemaVersion 1.3, reviewedAt, and non-empty records are required");
  let claimsById = new Map();
  let reviewerRegistry = { registryId: null, reviewersById: new Map() };
  const claimLedgerRef = document?.claimLedgerRef;
  if (!claimLedgerRef?.path || claimLedgerRef.schemaVersion !== "2.0" || !SHA256.test(String(claimLedgerRef.snapshotSha256 || ""))) {
    errors.push("document: claimLedgerRef must pin a local schemaVersion 2.0 claim ledger with SHA-256");
  } else {
    try {
      const ledgerPath = await realpath(resolve(dirname(inputPath), claimLedgerRef.path));
      if (!isInside(packageRoot, ledgerPath)) throw new Error("claim ledger path escapes the packaged skill directory");
      if (!claimLedgerRef.schemaPath || !SHA256.test(String(claimLedgerRef.schemaSha256 || ""))) throw new Error("claim ledger must pin its schema path and SHA-256");
      const schemaPath = await realpath(resolve(dirname(inputPath), claimLedgerRef.schemaPath));
      if (!isInside(packageRoot, schemaPath)) throw new Error("claim schema path escapes the packaged skill directory");
      const [bytes, claimSchemaBytes] = await Promise.all([readFile(ledgerPath), readFile(schemaPath)]);
      const actualHash = createHash("sha256").update(bytes).digest("hex");
      if (actualHash !== claimLedgerRef.snapshotSha256) throw new Error("claim ledger hash mismatch");
      if (sha256(claimSchemaBytes) !== claimLedgerRef.schemaSha256) throw new Error("claim schema hash mismatch");
      const claimSchema = JSON.parse(claimSchemaBytes.toString("utf8"));
      if (claimSchema?.$schema !== "https://json-schema.org/draft/2020-12/schema" || claimSchema?.properties?.schemaVersion?.const !== "2.0" || !claimSchema?.$defs?.researchClaim || !claimSchema?.$defs?.accuracyReview || !claimSchema?.$defs?.implementationEvidence) throw new Error("invalid claim schema declaration");
      const ledger = JSON.parse(bytes.toString("utf8"));
      errors.push(...validateSchemaInstance(ledger, claimSchema, "claim-ledger").map((error) => `claim-schema: ${error}`));
      validateClaimLedger(ledger, errors);
      claimsById = new Map(ledger.claims.map((claim) => [claim.claimId, claim]));
      if (claimsById.size !== ledger.claims.length) throw new Error("duplicate claim IDs");
    } catch (error) {
      errors.push(`document.claimLedgerRef: ${error.message || String(error)}`);
    }
  }
  const reviewerRegistryRef = document?.reviewerRegistryRef;
  const trustedReviewerRegistryArg = process.argv.find((item) => item.startsWith("--trusted-reviewer-registry="));
  if (!reviewerRegistryRef?.path || reviewerRegistryRef.schemaVersion !== "1.0" || !SHA256.test(String(reviewerRegistryRef.snapshotSha256 || ""))) {
    errors.push("document: reviewerRegistryRef must pin a local schemaVersion 1.0 reviewer registry with SHA-256");
  } else {
    try {
      const registryPath = await realpath(resolve(dirname(inputPath), reviewerRegistryRef.path));
      if (!isInside(packageRoot, registryPath)) throw new Error("reviewer registry path escapes the packaged skill directory");
      const bytes = await readFile(registryPath);
      if (sha256(bytes) !== reviewerRegistryRef.snapshotSha256) throw new Error("reviewer registry hash mismatch");
      const registry = JSON.parse(bytes.toString("utf8"));
      if (registry.schemaVersion !== "1.0" || !String(registry.registryId || "").trim() || !String(registry.approvedBy || "").trim() || !Array.isArray(registry.reviewers)) throw new Error("invalid reviewer registry schema");
      const reviewersById = new Map(registry.reviewers.map((reviewer) => [reviewer.reviewerId, reviewer]));
      if (reviewersById.size !== registry.reviewers.length) throw new Error("duplicate reviewer IDs");
      reviewerRegistry = { registryId: registry.registryId, reviewersById };
      if (trustedReviewerRegistryArg) {
        const trustedRegistryPath = await realpath(resolve(trustedReviewerRegistryArg.slice("--trusted-reviewer-registry=".length)));
        if (trustedRegistryPath !== registryPath) throw new Error("reviewer registry does not match the externally pinned registry");
      }
    } catch (error) {
      errors.push(`document.reviewerRegistryRef: ${error.message || String(error)}`);
    }
  }
  if ((document?.records || []).some((record) => ["accepted", "rejected"].includes(record?.review?.status)) && !trustedReviewerRegistryArg) {
    errors.push("document: accepted or rejected research requires --trusted-reviewer-registry=<external pinned path>");
  }
  const ids = new Set();
  for (const record of document?.records || []) {
    await validateRecord(record, errors, document.reviewedAt, claimsById, inputPath, packageRoot, reviewerRegistry);
    if (ids.has(record?.adoptionId)) errors.push(`${record?.adoptionId}: duplicate adoptionId`);
    ids.add(record?.adoptionId);
  }
  if (errors.length) {
    errors.forEach((error) => console.error(`FAIL ${error}`));
    console.error(`FAIL ${errors.length} research-adoption violation(s)`);
    process.exit(1);
  }
  console.log(`PASS ${document.records.length} research adoption record(s) preserve evidence, permission, privacy, license, and outcome boundaries`);
}

main().catch((error) => {
  console.error(`FAIL ${error.message || String(error)}`);
  process.exit(1);
});

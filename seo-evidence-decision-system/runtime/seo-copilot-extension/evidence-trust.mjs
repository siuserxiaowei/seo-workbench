import { createHash } from "node:crypto";

const LIFECYCLE_STATUSES = new Set(["draft", "stable", "deprecated", "superseded"]);
const REVIEWER_IDENTITY_LEVELS = new Set(["declared", "named", "authenticated", "signed"]);
const EVIDENCE_CLASSES = new Set([
  "protocol_constraint",
  "official_guidance",
  "research_supported_mechanism",
  "calibrated_model",
  "local_heuristic",
  "vendor_claim",
  "experiment_hypothesis"
]);
const EVIDENCE_SOURCE_TYPES = new Set([
  "direct_observation",
  "imported_dataset",
  "fetched_document",
  "user_supplied",
  "computed_artifact",
  "third_party_report"
]);
const EVIDENCE_STATUSES = new Set(["available", "partial", "needs_data", "disputed"]);
const VERIFICATION_DISPOSITIONS = new Set(["accepted", "rejected", "pending", "inconclusive"]);
const VERIFICATION_INDEPENDENCE_LEVELS = new Set([
  "unknown",
  "same_process",
  "separate_process",
  "independent_reviewer",
  "independent_organization"
]);
const TIER_ELIGIBLE_INDEPENDENCE = new Set([
  "separate_process",
  "independent_reviewer",
  "independent_organization"
]);
const SCOPE_STATUSES = new Set(["declared", "partial", "needs_data"]);

function buildEvidenceEnvelope(input = {}, options = {}) {
  const evidenceId = requiredText(input.evidenceId || input.claimId, "evidenceId");
  const claimId = requiredText(input.claimId || input.evidenceId, "claimId");
  const sourceRefs = normalizeSourceRefs(input.sourceRefs || input.sources || []);
  const generated = normalizeGenerated(input.generated || {}, options);
  const lifecycle = normalizeLifecycle(input.lifecycle || input);
  const payload = input.payload === undefined ? null : input.payload;
  const computedPayloadHash = sha256(canonicalJson(payload));
  const payloadHash = input.payloadHash
    ? requiredHash(input.payloadHash, "payloadHash")
    : computedPayloadHash;
  if (payloadHash !== computedPayloadHash) {
    throw new Error("payloadHash does not match the canonical payload");
  }
  const sourceSnapshotHash = sha256(canonicalJson(sourceRefs.map((row) => ({
    sourceId: row.sourceId,
    resource: row.resource,
    claimLocator: row.claimLocator,
    contentHash: row.contentHash
  }))));
  const generationId = sha256(canonicalJson({
    evidenceId,
    claimId,
    payloadHash,
    sourceSnapshotHash,
    generated
  }));
  const verificationBinding = { evidenceId, claimId, payloadHash, sourceSnapshotHash, generationId };
  const verified = normalizeVerifications(input.verified || [], verificationBinding, options);
  const envelope = {
    schemaVersion: "2.0",
    contract: "seo_evidence_envelope",
    evidenceId,
    claimId,
    statement: input.statement || "",
    evidenceClass: normalizeEnum(input.evidenceClass, EVIDENCE_CLASSES, "evidenceClass"),
    evidenceSourceType: normalizeEnum(input.evidenceSourceType || "direct_observation", EVIDENCE_SOURCE_TYPES, "evidenceSourceType"),
    evidenceStatus: normalizeEnum(input.evidenceStatus || "needs_data", EVIDENCE_STATUSES, "evidenceStatus"),
    sourceRefs,
    generated,
    verified,
    lifecycle,
    payload,
    payloadHash,
    sourceSnapshotHash,
    generationId,
    attestation: input.attestation || null,
    verificationTier: deriveVerificationTier(verified, { generatedAt: generated.at }),
    trustBoundary: buildTrustBoundary(input.scope, [`evidence:${evidenceId}`], [
      "Provenance and verification events do not establish source truth or reviewer identity.",
      "An evidence class describes the rule or claim basis; it is not a credibility score or Google Search ranking signal.",
      "No inference may extend beyond the declared scope without new evidence."
    ])
  };
  return {
    ...envelope,
    lifecycleEvaluation: evaluateEvidenceLifecycle(envelope, { now: options.now }),
    envelopeHash: sha256(canonicalJson(envelope))
  };
}

function normalizeSourceRefs(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error("sourceRefs must contain at least one source");
  const ids = new Set();
  return rows.map((row, index) => {
    const sourceId = requiredText(row.sourceId || row.id, `sourceRefs[${index}].sourceId`);
    if (ids.has(sourceId)) throw new Error(`Duplicate sourceId: ${sourceId}`);
    ids.add(sourceId);
    const resource = requiredText(row.resource || row.url, `sourceRefs[${index}].resource`);
    const contentHash = requiredHash(row.contentHash, `sourceRefs[${index}].contentHash`);
    return {
      sourceId,
      resource,
      title: row.title || "",
      author: row.author || "",
      lastModified: row.lastModified || "",
      claimLocator: requiredText(row.claimLocator, `sourceRefs[${index}].claimLocator`),
      contentHash
    };
  });
}

function normalizeGenerated(value, options = {}) {
  return {
    by: requiredText(value.by, "generated.by"),
    at: requiredDateTime(value.at || options.generatedAt, "generated.at"),
    generatorVersion: requiredText(value.generatorVersion, "generated.generatorVersion"),
    inputSnapshotHash: requiredHash(value.inputSnapshotHash, "generated.inputSnapshotHash")
  };
}

function normalizeVerifications(rows, expectedBinding, options = {}) {
  if (!Array.isArray(rows)) throw new Error("verified must be an array");
  const artifactIds = new Set();
  return rows.map((row, index) => {
    const method = requiredText(row.method, `verified[${index}].method`);
    const reviewerType = String(row.reviewerType || (String(row.by || "").startsWith("human:") ? "human" : "machine")).toLowerCase();
    if (!["human", "machine", "process"].includes(reviewerType)) throw new Error(`verified[${index}].reviewerType is invalid`);
    const reviewerIdentityLevel = String(row.reviewerIdentityLevel || "declared").toLowerCase();
    if (!REVIEWER_IDENTITY_LEVELS.has(reviewerIdentityLevel)) throw new Error(`verified[${index}].reviewerIdentityLevel is invalid`);
    const reviewerId = requiredText(row.reviewerId || row.by, `verified[${index}].reviewerId`);
    const artifactId = requiredText(row.artifactId, `verified[${index}].artifactId`);
    if (artifactIds.has(artifactId)) throw new Error(`Duplicate verification artifactId: ${artifactId}`);
    artifactIds.add(artifactId);
    const artifactHash = requiredHash(row.artifactHash, `verified[${index}].artifactHash`);
    const disposition = String(row.disposition || "pending").toLowerCase();
    if (!VERIFICATION_DISPOSITIONS.has(disposition)) throw new Error(`verified[${index}].disposition is invalid`);
    const independence = String(row.independence || "unknown").toLowerCase();
    if (!VERIFICATION_INDEPENDENCE_LEVELS.has(independence)) throw new Error(`verified[${index}].independence is invalid`);
    const binding = normalizeVerificationBinding(row.binding || row, index);
    const bindingChecks = Object.keys(expectedBinding).map((field) => ({
      field,
      expected: expectedBinding[field],
      observed: binding[field],
      ok: binding[field] === expectedBinding[field]
    }));
    if (bindingChecks.some((check) => !check.ok)) {
      const mismatch = bindingChecks.find((check) => !check.ok);
      throw new Error(`verified[${index}].binding.${mismatch.field} does not match the current evidence generation`);
    }
    let artifactResolved = false;
    if (typeof options.resolveVerificationArtifactHash === "function") {
      const observedArtifactHash = options.resolveVerificationArtifactHash(artifactId);
      if (observedArtifactHash == null) throw new Error(`verified[${index}].artifactId could not be resolved`);
      if (requiredHash(observedArtifactHash, `verified[${index}].observedArtifactHash`) !== artifactHash) {
        throw new Error(`verified[${index}].artifactHash does not match the resolved artifact`);
      }
      artifactResolved = true;
    }
    return {
      reviewerId,
      reviewerType,
      reviewerIdentityLevel,
      at: requiredDateTime(row.at, `verified[${index}].at`),
      method,
      artifactId,
      artifactHash,
      disposition,
      independence,
      artifactResolved,
      binding,
      bindingHash: sha256(canonicalJson(binding))
    };
  });
}

function normalizeVerificationBinding(value, index) {
  return {
    evidenceId: requiredText(value.evidenceId, `verified[${index}].binding.evidenceId`),
    claimId: requiredText(value.claimId, `verified[${index}].binding.claimId`),
    payloadHash: requiredHash(value.payloadHash, `verified[${index}].binding.payloadHash`),
    sourceSnapshotHash: requiredHash(value.sourceSnapshotHash, `verified[${index}].binding.sourceSnapshotHash`),
    generationId: requiredHash(value.generationId, `verified[${index}].binding.generationId`)
  };
}

function normalizeLifecycle(value) {
  const status = String(value.status || "draft").toLowerCase();
  if (!LIFECYCLE_STATUSES.has(status)) throw new Error(`Unsupported lifecycle status: ${status}`);
  const reviewDueAt = requiredDate(value.reviewDueAt || value.staleAfter || value.stale_after, "lifecycle.reviewDueAt");
  const supersededBy = value.supersededBy || "";
  if (status === "superseded" && !supersededBy) throw new Error("superseded lifecycle requires supersededBy");
  return {
    status,
    reviewDueAt,
    supersededBy,
    owner: requiredText(value.owner, "lifecycle.owner")
  };
}

function deriveVerificationTier(verified = [], options = {}) {
  const generatedAtMs = options.generatedAt ? Date.parse(options.generatedAt) : null;
  const accepted = (Array.isArray(verified) ? verified : []).filter((row) => {
    if (row.disposition !== "accepted" || row.artifactResolved !== true || !TIER_ELIGIBLE_INDEPENDENCE.has(row.independence)) return false;
    if (generatedAtMs === null) return true;
    const verifiedAtMs = Date.parse(row.at || "");
    return Number.isFinite(verifiedAtMs) && verifiedAtMs >= generatedAtMs;
  });
  const human = accepted.find((row) => row.reviewerType === "human" && ["named", "authenticated", "signed"].includes(row.reviewerIdentityLevel) && row.reviewerId && row.artifactId && row.artifactHash);
  if (human) return "human_reviewed";
  if (accepted.some((row) => ["machine", "process"].includes(row.reviewerType) && row.artifactId && row.artifactHash)) return "machine_confirmed";
  return "unverified";
}

function evaluateEvidenceLifecycle(envelope = {}, options = {}) {
  const lifecycle = envelope.lifecycle || envelope;
  const now = parseDate(options.now || new Date().toISOString(), "now");
  const lifecycleStatus = String(lifecycle.status || "").trim().toLowerCase();
  if (!lifecycleStatus || !LIFECYCLE_STATUSES.has(lifecycleStatus)) {
    return {
      status: "manual_review",
      lifecycleStatus: lifecycleStatus || "unknown",
      stale: null,
      dateBoundary: "utc_start_of_day",
      reason: lifecycleStatus ? `Lifecycle status ${lifecycleStatus} is not recognized.` : "Lifecycle status is missing.",
      nextAction: "Declare a supported lifecycle status and review date before using this evidence for a consequential decision."
    };
  }
  const reviewDueDate = requiredDate(lifecycle.reviewDueAt || lifecycle.staleAfter || lifecycle.stale_after, "reviewDueAt");
  const reviewDueAt = new Date(`${reviewDueDate}T00:00:00.000Z`);
  if (lifecycleStatus === "deprecated" || lifecycleStatus === "superseded") {
    return {
      status: "manual_review",
      lifecycleStatus,
      stale: now >= reviewDueAt,
      dateBoundary: "utc_start_of_day",
      reason: lifecycleStatus === "superseded" ? `Evidence was superseded by ${lifecycle.supersededBy || "an unspecified artifact"}.` : "Evidence is deprecated and must not be treated as current.",
      nextAction: "Resolve the current evidence artifact and preserve this record only for traceability."
    };
  }
  if (now >= reviewDueAt) {
    return {
      status: "needs_data",
      lifecycleStatus,
      stale: true,
      dateBoundary: "utc_start_of_day",
      reason: `Review was due on ${String(lifecycle.reviewDueAt || "").slice(0, 10)}; expiration means re-verification is needed, not that the claim is false.`,
      nextAction: "Re-fetch or re-measure the source, create a new verification artifact, and keep the old record immutable."
    };
  }
  if (lifecycleStatus === "draft") {
    return {
      status: "manual_review",
      lifecycleStatus: "draft",
      stale: false,
      dateBoundary: "utc_start_of_day",
      reason: "Evidence is still draft.",
      nextAction: "Complete the declared review before using this evidence for a consequential decision."
    };
  }
  return {
    status: "pass",
    lifecycleStatus,
    stale: false,
    dateBoundary: "utc_start_of_day",
    reason: "Evidence is within its declared review window.",
    nextAction: "Use within the stated applicability and trust boundary; schedule the next review."
  };
}

function attestComputationReceipt(input = {}) {
  const computationId = requiredText(input.computationId, "computationId");
  const approvedComputation = requiredText(input.approvedComputation, "approvedComputation");
  const parameters = input.parameters || {};
  const inputSnapshot = input.inputSnapshot === undefined ? null : input.inputSnapshot;
  const executorReceipt = input.executorReceipt || {};
  const displayedResult = input.displayedResult === undefined ? null : input.displayedResult;
  const expected = {
    computationHash: sha256(approvedComputation),
    parametersHash: sha256(canonicalJson(parameters)),
    inputSnapshotHash: sha256(canonicalJson(inputSnapshot)),
    resultHash: sha256(canonicalJson(displayedResult)),
    verifierHash: requiredHash(input.verifierHash, "verifierHash")
  };
  const observedVerifierHash = requiredHash(
    input.observedVerifierHash || executorReceipt.verifierHash,
    "observedVerifierHash"
  );
  const observed = {
    computationHash: executorReceipt.computationHash || "",
    parametersHash: executorReceipt.parametersHash || "",
    inputSnapshotHash: executorReceipt.inputSnapshotHash || "",
    resultHash: executorReceipt.resultHash || "",
    verifierHash: observedVerifierHash
  };
  const checks = Object.keys(expected).map((field) => ({ field, expected: expected[field], observed: observed[field], ok: expected[field] === observed[field] }));
  const ok = checks.every((check) => check.ok);
  const trustBoundary = buildTrustBoundary(input.scope, [`computation:${computationId}`], [
    "Hash agreement establishes deterministic artifact consistency only.",
    "It does not establish the metric definition, source truth, executor identity, causal interpretation, or SEO outcome."
  ]);
  const attestation = {
    schemaVersion: "2.0",
    type: "seo_computation_attestation",
    computationId,
    computationHash: expected.computationHash,
    parameters,
    parametersHash: expected.parametersHash,
    inputSnapshotHash: expected.inputSnapshotHash,
    executorReceipt,
    executorReceiptHash: sha256(canonicalJson(executorReceipt)),
    verifierId: requiredText(input.verifierId, "verifierId"),
    verifierHash: expected.verifierHash,
    checks,
    verdict: ok ? "pass" : "blocked",
    nextAction: ok ? "Preserve this receipt with the computed evidence artifact." : "Reject the computed evidence and rerun the approved computation with matching inputs, parameters and verifier.",
    trustBoundary
  };
  return {
    ...attestation,
    attestationHash: sha256(canonicalJson(attestation))
  };
}

function buildTrustBoundary(scopeInput, fallbackAppliesTo, limitations) {
  return {
    boundaryVersion: "2.0",
    provesRanking: false,
    provesCausality: false,
    provesSourceTruth: false,
    provesIdentity: false,
    scope: normalizeScope(scopeInput, fallbackAppliesTo),
    limitations: [...limitations]
  };
}

function normalizeScope(value, fallbackAppliesTo = []) {
  if (value !== undefined && (!value || typeof value !== "object" || Array.isArray(value))) {
    throw new Error("scope must be an object");
  }
  const scope = value || {};
  const explicitlyScoped = Object.keys(scope).length > 0;
  const status = normalizeEnum(scope.status || (explicitlyScoped ? "partial" : "needs_data"), SCOPE_STATUSES, "scope.status");
  const appliesTo = scope.appliesTo === undefined
    ? [...fallbackAppliesTo]
    : normalizeTextArray(scope.appliesTo, "scope.appliesTo", { allowEmpty: false });
  const timeWindow = normalizeTimeWindow(scope.timeWindow);
  return {
    status,
    appliesTo,
    timeWindow,
    locales: normalizeTextArray(scope.locales || [], "scope.locales"),
    devices: normalizeTextArray(scope.devices || [], "scope.devices"),
    exclusions: normalizeTextArray(scope.exclusions || [], "scope.exclusions")
  };
}

function normalizeTimeWindow(value) {
  if (value === undefined || value === null) return { startAt: null, endAt: null };
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("scope.timeWindow must be an object");
  const startAt = value.startAt ? requiredDateTime(value.startAt, "scope.timeWindow.startAt") : null;
  const endAt = value.endAt ? requiredDateTime(value.endAt, "scope.timeWindow.endAt") : null;
  if (startAt && endAt && new Date(startAt) > new Date(endAt)) throw new Error("scope.timeWindow.startAt must not be after endAt");
  return { startAt, endAt };
}

function normalizeTextArray(value, name, options = {}) {
  if (!Array.isArray(value)) throw new Error(`${name} must be an array`);
  const rows = value.map((item, index) => requiredText(item, `${name}[${index}]`));
  if (options.allowEmpty === false && rows.length === 0) throw new Error(`${name} must contain at least one value`);
  return [...new Set(rows)];
}

function normalizeEnum(value, allowed, name) {
  const normalized = requiredText(value, name).toLowerCase();
  if (!allowed.has(normalized)) throw new Error(`${name} is invalid: ${normalized}`);
  return normalized;
}

function canonicalJson(value) {
  return canonicalJsonValue(value, new Set(), "$" );
}

function canonicalJsonValue(value, ancestors, path) {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`${path} contains a non-finite number`);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (ancestors.has(value)) throw new Error(`${path} contains a circular reference`);
    ancestors.add(value);
    const serialized = `[${value.map((item, index) => canonicalJsonValue(item, ancestors, `${path}[${index}]`)).join(",")}]`;
    ancestors.delete(value);
    return serialized;
  }
  if (value && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error(`${path} contains a non-JSON object`);
    }
    if (ancestors.has(value)) throw new Error(`${path} contains a circular reference`);
    ancestors.add(value);
    const serialized = `{${Object.keys(value).sort().map((key) => {
      if (value[key] === undefined) throw new Error(`${path}.${key} is undefined`);
      return `${JSON.stringify(key)}:${canonicalJsonValue(value[key], ancestors, `${path}.${key}`)}`;
    }).join(",")}}`;
    ancestors.delete(value);
    return serialized;
  }
  throw new Error(`${path} contains unsupported JSON value type ${typeof value}`);
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function requiredText(value, name) {
  const text = String(value || "").trim();
  if (!text) throw new Error(`${name} is required`);
  return text;
}

function requiredHash(value, name) {
  const hash = requiredText(value, name).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error(`${name} must be a SHA-256 hex digest`);
  return hash;
}

function requiredDateTime(value, name) {
  const text = requiredText(value, name);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/);
  if (!match) {
    throw new Error(`${name} must be an ISO date-time with an explicit timezone`);
  }
  const [, year, month, day, hour, minute, second = "00", , zone] = match;
  const dateOnly = `${year}-${month}-${day}`;
  requiredDate(dateOnly, name);
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
    throw new Error(`${name} must be a valid ISO date-time with an explicit timezone`);
  }
  if (zone !== "Z") {
    const [, offsetHour, offsetMinute] = zone.match(/^[+-](\d{2}):(\d{2})$/) || [];
    if (Number(offsetHour) > 14 || Number(offsetMinute) > 59 || Number(offsetHour) === 14 && Number(offsetMinute) !== 0) {
      throw new Error(`${name} must be a valid ISO date-time with an explicit timezone`);
    }
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new Error(`${name} must be a valid ISO date-time with an explicit timezone`);
  return date.toISOString();
}

function requiredDate(value, name) {
  const text = requiredText(value, name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`${name} must be an ISO date`);
  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new Error(`${name} must be a valid ISO date`);
  return text;
}

function parseDate(value, name) {
  return new Date(requiredDateTime(value, name));
}

export {
  attestComputationReceipt,
  buildEvidenceEnvelope,
  canonicalJson,
  deriveVerificationTier,
  evaluateEvidenceLifecycle,
  sha256
};

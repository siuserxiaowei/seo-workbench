import { createHash } from "node:crypto";

const RECEIPT_CONTRACT = "seo_computation_receipt";
const RECEIPT_SCHEMA_VERSION = "2.0";

function evaluateComputationReceipt(raw = {}, context = {}) {
  const receipt = objectValue(raw.computationReceipt || raw.receipt || raw);
  const ledger = normalizeLedger(context.evidenceLedger || raw.evidenceLedger);
  const registry = normalizeRegistry(context.attesterRegistry || raw.attesterRegistry);
  const receiptId = text(receipt.id || receipt.receiptId);
  const executor = objectValue(receipt.executor);
  const attestation = objectValue(receipt.attestation || receipt.verification);
  const assertions = normalizeAssertions(attestation.assertions || receipt.assertions);
  const inputRefs = unique(arrayValue(receipt.inputRefs).map(text).filter(Boolean));
  const outputRef = text(receipt.outputRef || receipt.outputArtifactRef);
  const attesterId = text(attestation.attesterId || receipt.attesterId);
  const generatedAt = text(receipt.generatedAt || receipt.executedAt);
  const attestedAt = text(attestation.attestedAt || attestation.verifiedAt);
  const reasons = [];

  if (receipt.schemaVersion !== RECEIPT_SCHEMA_VERSION || receipt.contract !== RECEIPT_CONTRACT) reasons.push("invalid_receipt_contract");
  if (!receiptId) reasons.push("missing_receipt_id");
  if (!text(executor.id) || !text(executor.jobId) || !text(executor.version)) reasons.push("missing_executor_identity_or_job");
  if (!inputRefs.length || !outputRef) reasons.push("missing_input_or_output_refs");
  if (!isSha256(receipt.inputSetHash) || !isSha256(receipt.outputHash) || !isSha256(receipt.receiptHash)) reasons.push("invalid_sha256");
  if (assertions.total <= 0 || assertions.failed !== 0 || assertions.passed !== assertions.total) reasons.push("invalid_assertions");
  if (!validDateTime(generatedAt) || !validDateTime(attestedAt) || Date.parse(attestedAt) < Date.parse(generatedAt)) reasons.push("invalid_receipt_timeline");

  const attester = registry.get(attesterId);
  if (!attester || attester.status !== "active" || attester.independence === "same_process" || !isSha256(attester.artifactHash)) {
    reasons.push("inactive_or_nonindependent_attester");
  }
  if (attestation.status !== "accepted" || attestation.artifactResolved !== true || !isSha256(attestation.artifactHash)) {
    reasons.push("unresolved_attestation_artifact");
  }

  const inputArtifacts = inputRefs.map((ref) => ledger.get(ref));
  const outputArtifact = ledger.get(outputRef);
  if (inputArtifacts.some((row) => !row) || !outputArtifact) reasons.push("unresolved_ledger_artifact");
  if (inputArtifacts.some((row) => row && !artifactIntegrityPasses(row)) || (outputArtifact && !artifactIntegrityPasses(outputArtifact))) {
    reasons.push("ledger_artifact_integrity_failed");
  }

  const expectedInputSetHash = inputArtifacts.every(Boolean)
    ? sha256(canonicalJson(inputArtifacts.map((row) => ({ ref: row.ref, sha256: normalizeHash(row.sha256) })).sort((a, b) => a.ref.localeCompare(b.ref))))
    : "";
  const expectedOutputHash = outputArtifact ? normalizeHash(outputArtifact.sha256) : "";
  if (normalizeHash(receipt.inputSetHash) !== expectedInputSetHash) reasons.push("input_set_hash_mismatch");
  if (normalizeHash(receipt.outputHash) !== expectedOutputHash) reasons.push("output_hash_mismatch");

  const payload = receiptHashPayload(receipt);
  let expectedReceiptHash = "";
  try {
    expectedReceiptHash = sha256(canonicalJson(payload));
  } catch (_error) {
    reasons.push("invalid_receipt_payload");
  }
  if (!expectedReceiptHash || normalizeHash(receipt.receiptHash) !== expectedReceiptHash) reasons.push("receipt_hash_mismatch");
  const binding = objectValue(attestation.binding);
  if (normalizeHash(binding.receiptHash) !== normalizeHash(receipt.receiptHash)
    || normalizeHash(binding.inputSetHash) !== normalizeHash(receipt.inputSetHash)
    || normalizeHash(binding.outputHash) !== normalizeHash(receipt.outputHash)) {
    reasons.push("attestation_binding_mismatch");
  }

  return {
    valid: reasons.length === 0,
    status: reasons.length ? "needs_data" : "verified_artifact_consistency",
    receiptId: receiptId || null,
    attesterId: attesterId || null,
    inputRefs,
    outputRef: outputRef || null,
    assertionCount: assertions.total,
    reasons: unique(reasons),
    boundary: "A valid computation receipt proves declared artifact and execution consistency only; it does not prove source truth, metric validity, Google ranking use, or causal design validity."
  };
}

function buildComputationReceipt(input = {}) {
  const receipt = {
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    contract: RECEIPT_CONTRACT,
    id: text(input.id || input.receiptId),
    generatedAt: text(input.generatedAt || input.executedAt),
    executor: {
      id: text(input.executor?.id),
      version: text(input.executor?.version),
      jobId: text(input.executor?.jobId)
    },
    inputRefs: unique(arrayValue(input.inputRefs).map(text).filter(Boolean)),
    inputSetHash: normalizeHash(input.inputSetHash),
    outputRef: text(input.outputRef),
    outputHash: normalizeHash(input.outputHash),
    parametersHash: normalizeHash(input.parametersHash) || null
  };
  receipt.receiptHash = sha256(canonicalJson(receiptHashPayload(receipt)));
  return receipt;
}

function receiptHashPayload(receipt) {
  return {
    schemaVersion: text(receipt.schemaVersion),
    contract: text(receipt.contract),
    id: text(receipt.id || receipt.receiptId),
    generatedAt: text(receipt.generatedAt || receipt.executedAt),
    executor: {
      id: text(receipt.executor?.id),
      version: text(receipt.executor?.version),
      jobId: text(receipt.executor?.jobId)
    },
    inputRefs: unique(arrayValue(receipt.inputRefs).map(text).filter(Boolean)),
    inputSetHash: normalizeHash(receipt.inputSetHash),
    outputRef: text(receipt.outputRef || receipt.outputArtifactRef),
    outputHash: normalizeHash(receipt.outputHash),
    parametersHash: normalizeHash(receipt.parametersHash) || null
  };
}

function normalizeLedger(value) {
  const rows = Array.isArray(value) ? value : [];
  return new Map(rows.map((row) => [text(row.ref || row.artifactRef || row.id), {
    ...row,
    ref: text(row.ref || row.artifactRef || row.id),
    sha256: normalizeHash(row.sha256 || row.hash)
  }]).filter(([key]) => key));
}

function normalizeRegistry(value) {
  const rows = Array.isArray(value) ? value : [];
  return new Map(rows.map((row) => [text(row.attesterId || row.id), row]).filter(([key]) => key));
}

function artifactIntegrityPasses(row) {
  return isSha256(row.sha256)
    && row.status === "available"
    && row.integrityStatus === "passed";
}

function normalizeAssertions(value = {}) {
  const row = objectValue(value);
  const total = count(row.total);
  const passed = count(row.passed);
  const failed = count(row.failed);
  return { total, passed, failed };
}

function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonical JSON cannot contain non-finite numbers");
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  throw new Error(`canonical JSON cannot contain ${typeof value}`);
}

function sha256(value) {
  return createHash("sha256").update(typeof value === "string" || Buffer.isBuffer(value) ? value : canonicalJson(value)).digest("hex");
}

function normalizeHash(value) {
  const hash = text(value).toLowerCase().replace(/^sha256:/, "");
  return /^[a-f0-9]{64}$/.test(hash) ? hash : "";
}

function isSha256(value) {
  return Boolean(normalizeHash(value));
}

function validDateTime(value) {
  const raw = text(value);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, zone, offsetHour = "0", offsetMinute = "0"] = match;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return false;
  if (zone !== "Z" && (Number(offsetHour) > 14 || Number(offsetMinute) > 59 || Number(offsetHour) === 14 && Number(offsetMinute) !== 0)) return false;
  const dayCheck = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  return Number.isFinite(dayCheck.getTime())
    && dayCheck.toISOString().slice(0, 10) === `${year}-${month}-${day}`
    && Number.isFinite(Date.parse(raw));
}

function count(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function arrayValue(value) {
  return Array.isArray(value) ? value : [];
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

function unique(values) {
  return Array.from(new Set(values));
}

export {
  RECEIPT_CONTRACT,
  RECEIPT_SCHEMA_VERSION,
  buildComputationReceipt,
  evaluateComputationReceipt,
  sha256
};

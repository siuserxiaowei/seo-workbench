import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const moduleRoot = dirname(fileURLToPath(import.meta.url));
const VERIFIER_RESULT_SCHEMA_VERSION = "2.0";
const VERIFIER_RESULT_CONTRACT = "seo_verifier_result";
const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SOURCE_EXTENSIONS = new Set([".css", ".html", ".js", ".json", ".md", ".mjs"]);
const EXCLUDED_SOURCE_DIRECTORIES = new Set([".git", "coverage", "data", "dist", "node_modules", "screenshots", "test-artifacts", "tmp"]);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function computeVerifierSourceTreeHash(root = moduleRoot) {
  const files = [];
  collectSourceFiles(root, root, files);
  const inventory = files
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    .map((item) => `${item.relativePath}\0${sha256(readFileSync(item.path))}`)
    .join("\n");
  return sha256(inventory);
}

function collectSourceFiles(root, directory, files) {
  readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
    if (entry.isDirectory() && EXCLUDED_SOURCE_DIRECTORIES.has(entry.name)) return;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(root, path, files);
      return;
    }
    if (!entry.isFile() || !SOURCE_EXTENSIONS.has(extension(entry.name))) return;
    files.push({ path, relativePath: relative(root, path).replaceAll("\\", "/") });
  });
}

function extension(name) {
  const index = String(name || "").lastIndexOf(".");
  return index === -1 ? "" : String(name).slice(index).toLowerCase();
}

function currentVerifierFingerprint(file, options = {}) {
  const root = options.root || moduleRoot;
  const name = safeVerifierFile(file);
  const path = resolve(root, name);
  if (!existsSync(path)) return null;
  return {
    fingerprintVersion: VERIFIER_RESULT_SCHEMA_VERSION,
    verifierHash: sha256(readFileSync(path)),
    sourceTreeHash: options.sourceTreeHash || computeVerifierSourceTreeHash(root)
  };
}

function safeVerifierFile(file) {
  const name = String(file || "").trim();
  if (!/^verify-[a-z0-9-]+\.mjs$/i.test(name) || name.includes("/") || name.includes("\\")) {
    throw new Error(`invalid verifier file: ${name || "blank"}`);
  }
  return name;
}

function normalizeExecutedVerifierResult(raw = {}, file, options = {}) {
  const passedAssertions = optionalCount(raw.passedAssertions ?? raw.assertions?.passed ?? raw.passCount);
  const failedAssertions = optionalCount(raw.failedAssertions ?? raw.assertions?.failed ?? raw.failCount);
  const totalAssertions = optionalCount(raw.totalAssertions ?? raw.assertions?.total)
    ?? (passedAssertions != null && failedAssertions != null ? passedAssertions + failedAssertions : null);
  const localPermissionFailure = raw.requiresLocalPermission === true && raw.failureKind === "local_permission_or_environment";
  let resultStatus = "passed";
  let failureKind = String(raw.failureKind || "");
  let failureNote = String(raw.failureNote || "");
  if (raw.ok !== true) {
    resultStatus = localPermissionFailure ? "local_permission_or_environment" : "failed";
  } else if (Number(raw.exitCode) !== 0) {
    resultStatus = "failed";
    failureKind ||= "nonzero_exit";
    failureNote ||= "Verifier returned a non-zero exit code.";
  } else if (!(totalAssertions > 0)) {
    resultStatus = "indeterminate";
    failureKind = "zero_assertions";
    failureNote = "Verifier exited successfully but emitted no parseable PASS/FAIL assertions.";
  } else if ((failedAssertions || 0) > 0 || passedAssertions !== totalAssertions) {
    resultStatus = "failed";
    failureKind ||= "assertion_failure";
    failureNote ||= "Verifier assertion totals do not describe an all-passing run.";
  }
  const fingerprint = options.fingerprint || raw.fingerprint || null;
  if (resultStatus === "passed" && !fingerprint) {
    resultStatus = "indeterminate";
    failureKind = "missing_source_fingerprint";
    failureNote = "Verifier result is not bound to the verifier and source tree hashes.";
  }
  return {
    ...raw,
    file: safeVerifierFile(file || raw.file),
    schemaVersion: VERIFIER_RESULT_SCHEMA_VERSION,
    contract: VERIFIER_RESULT_CONTRACT,
    ok: resultStatus === "passed",
    resultStatus,
    exitCode: optionalInteger(raw.exitCode),
    passedAssertions,
    failedAssertions,
    totalAssertions,
    passCount: passedAssertions,
    failCount: failedAssertions,
    assertions: {
      passed: passedAssertions,
      failed: failedAssertions,
      total: totalAssertions,
      unit: "assertions"
    },
    fingerprint,
    failureKind,
    failureNote
  };
}

function latestVerifierResultByFile(verifierRuns = [], options = {}) {
  const root = options.root || moduleRoot;
  const generatedAt = options.generatedAt || new Date().toISOString();
  const maxAgeMs = Number.isFinite(options.maxAgeMs) ? options.maxAgeMs : DEFAULT_MAX_AGE_MS;
  const sourceTreeHash = options.sourceTreeHash || computeVerifierSourceTreeHash(root);
  const currentFingerprints = new Map();
  const map = new Map();
  let sequence = 0;
  (Array.isArray(verifierRuns) ? verifierRuns : []).forEach((run) => {
    const runFinishedAt = run && (run.finishedAt || run.startedAt) || "";
    (Array.isArray(run && run.results) ? run.results : []).forEach((result) => {
      sequence += 1;
      const file = String(result && result.file || "").trim();
      if (!/^verify-[a-z0-9-]+\.mjs$/i.test(file)) return;
      if (!currentFingerprints.has(file)) {
        currentFingerprints.set(file, currentVerifierFingerprint(file, { root, sourceTreeHash }));
      }
      const evaluated = evaluateStoredVerifierResult(result, run, {
        generatedAt,
        maxAgeMs,
        currentFingerprint: currentFingerprints.get(file),
        runFinishedAt,
        sequence
      });
      const existing = map.get(file);
      if (!existing || isLaterEvidence(evaluated, existing)) map.set(file, evaluated);
    });
  });
  return map;
}

function evaluateAttachedVerifierProof(proof = {}, options = {}) {
  if (proof.status !== "provided" || proof.kind !== "verifier_pass" || proof.verificationStatus !== "passed") {
    return { usable: false, status: "indeterminate", reason: "missing_passing_verifier_contract" };
  }
  const files = Array.isArray(proof.verifierFiles) ? proof.verifierFiles : [];
  const runIds = Array.isArray(proof.verifierRunIds) ? proof.verifierRunIds : [];
  const fingerprints = proof.verifierFingerprints && typeof proof.verifierFingerprints === "object" ? proof.verifierFingerprints : {};
  if (!files.length || !runIds.length) return { usable: false, status: "indeterminate", reason: "missing_verifier_file_or_run_ids" };
  const finishedMs = Date.parse(proof.verifierFinishedAt || "");
  const evaluatedMs = Date.parse(options.generatedAt || new Date().toISOString());
  const maxAgeMs = Number.isFinite(options.maxAgeMs) ? options.maxAgeMs : DEFAULT_MAX_AGE_MS;
  if (!Number.isFinite(finishedMs) || !Number.isFinite(evaluatedMs)) return { usable: false, status: "indeterminate", reason: "invalid_verifier_proof_timestamp" };
  if (evaluatedMs - finishedMs > maxAgeMs) return { usable: false, status: "stale_run", reason: "verifier_proof_expired" };
  const root = options.root || moduleRoot;
  const sourceTreeHash = options.sourceTreeHash || computeVerifierSourceTreeHash(root);
  const mismatchedFiles = files.filter((file) => {
    const current = currentVerifierFingerprint(file, { root, sourceTreeHash });
    const stored = fingerprints[file];
    return !current || !stored || current.verifierHash !== stored.verifierHash || current.sourceTreeHash !== stored.sourceTreeHash;
  });
  if (mismatchedFiles.length) return { usable: false, status: "stale_run", reason: "verifier_source_hash_changed", mismatchedFiles };
  return { usable: true, status: "passed", reason: "current_hash_bound_verifier_pass", files, runIds };
}

function evaluateStoredVerifierResult(result = {}, run = {}, options = {}) {
  const finishedAt = String(result.finishedAt || options.runFinishedAt || result.startedAt || "");
  const passedAssertions = optionalCount(result.passedAssertions ?? result.assertions?.passed ?? result.passCount);
  const failedAssertions = optionalCount(result.failedAssertions ?? result.assertions?.failed ?? result.failCount);
  const totalAssertions = optionalCount(result.totalAssertions ?? result.assertions?.total)
    ?? (passedAssertions != null && failedAssertions != null ? passedAssertions + failedAssertions : null);
  const base = {
    file: String(result.file || ""),
    runId: String(run.id || ""),
    suite: String(run.suite || ""),
    finishedAt,
    sequence: options.sequence || 0,
    resultStatus: "indeterminate",
    passedAssertions,
    failedAssertions,
    totalAssertions,
    passedFiles: null,
    failedFiles: null,
    failureKind: String(result.failureKind || ""),
    failureNote: String(result.failureNote || ""),
    fingerprint: result.fingerprint || null,
    bindingStatus: "unknown"
  };
  if (result.ok === false || ["failed", "local_permission_or_environment"].includes(result.resultStatus)) {
    return {
      ...base,
      resultStatus: result.resultStatus === "local_permission_or_environment"
        || (result.requiresLocalPermission === true && result.failureKind === "local_permission_or_environment")
        ? "local_permission_or_environment"
        : "failed",
      bindingStatus: "not_applicable"
    };
  }
  if (result.ok !== true) {
    return { ...base, failureKind: base.failureKind || "missing_result_status", failureNote: base.failureNote || "Stored result has no explicit pass/fail status." };
  }
  if (result.schemaVersion !== VERIFIER_RESULT_SCHEMA_VERSION || result.contract !== VERIFIER_RESULT_CONTRACT) {
    return { ...base, failureKind: "legacy_unbound_result", failureNote: "Legacy PASS has no V2 verifier-result contract and must be rerun." };
  }
  if (Number(result.exitCode) !== 0) {
    return { ...base, resultStatus: "failed", bindingStatus: "not_applicable", failureKind: "nonzero_exit", failureNote: "Stored PASS has a non-zero or missing exit code." };
  }
  if (!(totalAssertions > 0)) {
    return { ...base, failureKind: "zero_assertions", failureNote: "Stored PASS has no parseable assertions." };
  }
  if ((failedAssertions || 0) > 0 || passedAssertions !== totalAssertions) {
    return { ...base, resultStatus: "failed", bindingStatus: "not_applicable", failureKind: "assertion_failure", failureNote: "Stored assertion totals are not all passing." };
  }
  const fingerprint = result.fingerprint;
  const current = options.currentFingerprint;
  if (!fingerprint || !fingerprint.verifierHash || !fingerprint.sourceTreeHash) {
    return { ...base, failureKind: "missing_source_fingerprint", failureNote: "Stored PASS is not bound to source hashes." };
  }
  if (!current || fingerprint.verifierHash !== current.verifierHash || fingerprint.sourceTreeHash !== current.sourceTreeHash) {
    return { ...base, resultStatus: "stale_run", bindingStatus: "hash_mismatch", failureKind: "source_hash_changed", failureNote: "Verifier or source tree changed after this PASS; rerun required." };
  }
  const finishedMs = Date.parse(finishedAt);
  const generatedMs = Date.parse(options.generatedAt);
  if (!Number.isFinite(finishedMs) || !Number.isFinite(generatedMs)) {
    return { ...base, failureKind: "invalid_run_timestamp", failureNote: "PASS freshness cannot be evaluated because its timestamp is invalid." };
  }
  if (finishedMs > generatedMs + 5 * 60 * 1000) {
    return { ...base, failureKind: "future_run_timestamp", failureNote: "PASS timestamp is unexpectedly later than the evaluation time." };
  }
  if (generatedMs - finishedMs > options.maxAgeMs) {
    return { ...base, resultStatus: "stale_run", bindingStatus: "current_hash", failureKind: "run_expired", failureNote: "PASS is older than the verifier evidence freshness window." };
  }
  return { ...base, resultStatus: "passed", bindingStatus: "current", failureKind: "", failureNote: "" };
}

function isLaterEvidence(left, right) {
  const leftMs = Date.parse(left.finishedAt);
  const rightMs = Date.parse(right.finishedAt);
  if (Number.isFinite(leftMs) && Number.isFinite(rightMs) && leftMs !== rightMs) return leftMs > rightMs;
  return left.sequence >= right.sequence;
}

function optionalCount(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function optionalInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

export {
  DEFAULT_MAX_AGE_MS,
  VERIFIER_RESULT_CONTRACT,
  VERIFIER_RESULT_SCHEMA_VERSION,
  computeVerifierSourceTreeHash,
  currentVerifierFingerprint,
  evaluateAttachedVerifierProof,
  evaluateStoredVerifierResult,
  latestVerifierResultByFile,
  normalizeExecutedVerifierResult
};

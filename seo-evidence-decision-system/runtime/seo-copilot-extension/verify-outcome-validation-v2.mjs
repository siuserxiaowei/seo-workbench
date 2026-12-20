import {
  OUTCOME_STATUSES,
  buildOutcomeValidationSnapshot,
  classifyOutcome,
  normalizeOutcomeValidationSnapshot,
  validateTaskOutcome
} from "./outcome-validation-v2.mjs";
import { buildAndStoreOutcomeValidation } from "./workbench-api.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";
import { buildComputationReceipt, sha256 } from "./computation-receipt.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function baseTask(overrides = {}) {
  return {
    id: "task_base",
    host: "example.com",
    source: "traffic_insights",
    category: "ctr_opportunity",
    priority: "P1",
    status: "verified",
    title: "Improve CTR for query",
    url: "https://example.com/page",
    keyword: "query",
    createdAt: "2026-06-05T00:00:00.000Z",
    completedAt: "2026-06-05T00:00:00.000Z",
    proof: { status: "provided", evidenceId: "change_apply_receipt_base", providedAt: "2026-06-05T00:00:00.000Z" },
    ...overrides
  };
}

function baseDb(task = baseTask(), rows = {}) {
  return {
    audits: [],
    siteAudits: [],
    semrushImports: [],
    positionTrackingSnapshots: [],
    conversionSnapshots: [],
    experimentDefinitions: [],
    experimentOutcomeSnapshots: [],
    changeLog: [{
      id: "change_apply_receipt_base",
      host: "example.com",
      entityType: "change",
      entityId: "task_base",
      action: "applied",
      occurredAt: "2026-06-05T00:00:00.000Z",
      after: { status: "applied" }
    }],
    trafficSnapshots: [
      gscImportedSnapshot({
        id: "traffic_before",
        host: "example.com",
        source: "gsc_csv",
        createdAt: "2026-06-01T00:00:00.000Z",
        rows: [{ query: "query", page: "https://example.com/page", clicks: 10, impressions: 1000, ctr: 0.01, position: 8, date: "2026-06-01", ...(rows.before || {}) }]
      }),
      gscImportedSnapshot({
        id: "traffic_after",
        host: "example.com",
        source: "gsc_csv",
        createdAt: "2026-06-12T00:00:00.000Z",
        rows: [{ query: "query", page: "https://example.com/page", clicks: 20, impressions: 1200, ctr: 0.02, position: 5, date: "2026-06-12", ...(rows.after || {}) }]
      })
    ],
    tasks: [task]
  };
}

function rebindTrafficSnapshot(snapshot) {
  const rebound = gscImportedSnapshot({
    ...snapshot,
    provenance: null,
    verified: undefined,
    providerVerified: undefined,
    evidenceTier: undefined
  });
  Object.assign(snapshot, rebound);
  return snapshot;
}

function inference(overrides = {}) {
  return {
    capturedAt: "2026-06-12T00:00:00.000Z",
    hypothesis: { statement: "The change increases CTR.", expectedDirection: "increase" },
    primaryMetric: { name: "ctr", expectedDirection: "increase" },
    inferenceModel: { method: "stratified_bootstrap", version: "1.0.0", diagnosticsPassed: true },
    interval: { lower: 0.002, upper: 0.02, neutral: 0, confidenceLevel: 0.95 },
    followupWindowComplete: true,
    minimumSamplePassed: true,
    confounderReview: { completed: true },
    guardrails: { passed: true },
    ...overrides
  };
}

function withExperimentArtifacts(taskOverrides = {}, inferenceOverrides = {}) {
  const experimentId = taskOverrides.experimentId || `experiment_${taskOverrides.id || "fixture"}`;
  const task = baseTask({ ...taskOverrides, experimentId });
  const db = baseDb(task);
  db.tasks = [task];
  if (!Object.prototype.hasOwnProperty.call(taskOverrides, "proof")) {
    const receiptId = `change_apply_receipt_${task.id}`;
    db.changeLog = [{
      id: receiptId,
      host: "example.com",
      entityType: "change",
      entityId: task.id,
      action: "applied",
      occurredAt: "2026-06-05T00:00:00.000Z",
      after: { status: "applied" }
    }];
    task.proof = { status: "provided", evidenceId: receiptId, providedAt: "2026-06-05T00:00:00.000Z" };
  }
  db.experimentDefinitions = [{
    id: experimentId,
    experimentId,
    taskId: task.id,
    host: "example.com",
    hypothesis: { statement: "The change increases CTR.", expectedDirection: "increase" },
    primaryMetric: { name: "ctr", expectedDirection: "increase" }
  }];
  db.experimentOutcomeSnapshots = [{
    id: `outcome_${experimentId}`,
    experimentId,
    taskId: task.id,
    host: "example.com",
    ...inference(inferenceOverrides)
  }];
  return db;
}

function withValidComputationReceipt(db, experimentId) {
  const attesterArtifactHash = sha256("attester:outcome-receipt-verifier-v2");
  const refs = [
    "experiment-definition:controlled",
    "implementation:controlled",
    "control:matched_control_set",
    "diagnostic:pretrend",
    "diagnostic:model_fit",
    "review:confounders",
    "guardrail:conversion"
  ];
  db.evidenceLedger = refs.map((ref) => ({
    ref,
    host: "example.com",
    status: "available",
    integrityStatus: "passed",
    sha256: sha256(`artifact:${ref}`)
  }));
  const outputRef = `experiment-outcome:${experimentId}`;
  db.evidenceLedger.push({
    ref: outputRef,
    host: "example.com",
    status: "available",
    integrityStatus: "passed",
    sha256: sha256(`artifact:${outputRef}`)
  });
  db.attesterRegistry = [{
    attesterId: "outcome-receipt-verifier-v2",
    verifierId: "outcome-receipt-verifier",
    verifierVersion: "2.0.0",
    principalId: "receipt-verifier-service",
    status: "active",
    independence: "separate_process",
    artifactResolved: true,
    artifactHash: attesterArtifactHash,
    verifierArtifactHash: attesterArtifactHash
  }];
  const inputSetHash = sha256(db.evidenceLedger
    .filter((row) => refs.includes(row.ref))
    .map((row) => ({ ref: row.ref, sha256: row.sha256 }))
    .sort((a, b) => a.ref.localeCompare(b.ref)));
  const receipt = buildComputationReceipt({
    id: `receipt:${experimentId}`,
    generatedAt: "2026-06-12T00:05:00.000Z",
    executor: { id: "outcome-model-runner", principalId: "outcome-model-runner", version: "2.0.0", jobId: `job:${experimentId}` },
    inputRefs: refs,
    inputSetHash,
    outputRef,
    outputHash: db.evidenceLedger.find((row) => row.ref === outputRef).sha256,
    parametersHash: sha256(`parameters:${experimentId}`)
  });
  receipt.attestation = {
    status: "accepted",
    artifactResolved: true,
    artifactHash: attesterArtifactHash,
    attesterId: "outcome-receipt-verifier-v2",
    verifierId: "outcome-receipt-verifier",
    verifierVersion: "2.0.0",
    verifierArtifactHash: attesterArtifactHash,
    attestedAt: "2026-06-12T00:06:00.000Z",
    assertions: { total: 8, passed: 8, failed: 0 },
    binding: {
      receiptHash: receipt.receiptHash,
      inputSetHash: receipt.inputSetHash,
      outputHash: receipt.outputHash
    }
  };
  const outcome = db.experimentOutcomeSnapshots.find((row) => row.experimentId === experimentId);
  outcome.computationReceipt = receipt;
  return db;
}

const pointDeltaSnapshot = buildOutcomeValidationSnapshot(baseDb(), {
  host: "example.com",
  site: "example.com",
  generatedAt: "2026-06-18T00:00:00.000Z"
});
const pointDelta = pointDeltaSnapshot.rows[0];
check("V2 exposes exact seven outcome states", JSON.stringify(OUTCOME_STATUSES) === JSON.stringify([
  "awaiting_followup",
  "observed_change",
  "statistically_uncertain",
  "likely_improvement",
  "causal_estimate_with_control",
  "regressed",
  "no_measurable_change"
]));
check("positive point deltas without inference remain observed change", pointDelta.outcomeStatus === "observed_change" && pointDelta.observedDirection === "positive" && pointDelta.attribution === "none" && pointDelta.causalLanguageAllowed === false);
check("point observations preserve metric values and null-safe contract", pointDelta.checks.find((row) => row.type === "traffic")?.metricObservations.every((metric) => metric.before != null && metric.after != null));
check("snapshot summary uses V2 status counts", pointDeltaSnapshot.schemaVersion === "2.0" && pointDeltaSnapshot.summary.observedChange === 1 && pointDeltaSnapshot.summary.likelyImprovement === 0 && pointDeltaSnapshot.summary.causalEstimateWithControl === 0);
check("integrity rejects point-delta attribution", pointDeltaSnapshot.integrity.join(" ").includes("positive point delta is not evidence of likely or causal SEO improvement"));

const missingDb = baseDb(baseTask(), {
  before: { clicks: "", impressions: "", ctr: "", position: "" },
  after: { clicks: "", impressions: "", ctr: "", position: "" }
});
const missing = buildOutcomeValidationSnapshot(missingDb, { host: "example.com" }).rows[0];
const missingTraffic = missing.checks.find((row) => row.type === "traffic");
check("blank metrics stay null instead of zero", missingTraffic.before.clicks === null && missingTraffic.after.clicks === null && missingTraffic.delta.clicks === null);
check("missing comparable metrics await followup", missing.outcomeStatus === "awaiting_followup" && missing.observedDirection === "unknown" && missing.needsData.some((value) => value.includes("comparable traffic")));

const uncertainRow = buildOutcomeValidationSnapshot(withExperimentArtifacts(
  { id: "task_uncertain" },
  { interval: { lower: -0.01, upper: 0.02, neutral: 0, confidenceLevel: 0.95 } }
), { host: "example.com" }).rows[0];
check("interval crossing neutral is statistically uncertain", uncertainRow.outcomeStatus === "statistically_uncertain" && uncertainRow.experiment.interval.crossesNeutral === true && uncertainRow.causalLanguageAllowed === false);

const likely = buildOutcomeValidationSnapshot(withExperimentArtifacts({ id: "task_likely" }), { host: "example.com" }).rows[0];
check("valid favorable inference can be likely but remains non-causal", likely.outcomeStatus === "likely_improvement" && likely.attribution === "non_causal_inference" && likely.causalLanguageAllowed === false);
check("likely result records missing causal gates", likely.gates.controlCounterfactual.status === "needs_data" && likely.needsData.includes("credible control or counterfactual"));

const causalDb = withExperimentArtifacts({
  id: "task_causal",
  experimentId: "experiment_controlled"
}, {
    control: { credible: true },
    pretrend: { passed: true },
    controlEvidenceRef: "control:matched_control_set",
    pretrendEvidenceRef: "diagnostic:pretrend",
    diagnosticsEvidenceRef: "diagnostic:model_fit",
    confounderReviewEvidenceRef: "review:confounders",
    guardrailEvidenceRef: "guardrail:conversion",
  });
withValidComputationReceipt(causalDb, "experiment_controlled");
const causal = buildOutcomeValidationSnapshot(causalDb, { host: "example.com" }).rows[0];
check("resolved ledger-bound computation receipt can unlock controlled causal label", causal.outcomeStatus === "causal_estimate_with_control" && causal.experiment.computationReceiptValid === true && causal.experiment.computationReceiptStatus === "verified_artifact_consistency");
check("causal language is enabled only for the controlled receipt-bound estimate", causal.causalLanguageAllowed === true && pointDelta.causalLanguageAllowed === false && likely.causalLanguageAllowed === false);

const forgedReceipts = [
  { id: "receipt", inputHash: "sha256:input", outputHash: "sha256:output", verified: true, verifierId: "self-declared" },
  { id: "receipt", inputHash: "a".repeat(64), outputHash: "b".repeat(64), verified: true, verifier: { id: "independent", passed: true } },
  { receiptId: "receipt", inputHash: "a".repeat(64), outputHash: "b".repeat(64), attester: { name: "approved-looking", passed: true } }
];
for (const [index, computationReceipt] of forgedReceipts.entries()) {
  const forged = buildOutcomeValidationSnapshot(withExperimentArtifacts({ id: `task_forged_receipt_${index}` }, {
    control: { credible: true },
    pretrend: { passed: true },
    controlEvidenceRef: "control:one",
    pretrendEvidenceRef: "diagnostic:pretrend",
    diagnosticsEvidenceRef: "diagnostic:model",
    confounderReviewEvidenceRef: "review:confounders",
    guardrailEvidenceRef: "guardrail:conversion",
    computationReceipt
  }), { host: "example.com" }).rows[0];
  check(`forged computation receipt ${index + 1} fails closed`, forged.outcomeStatus === "likely_improvement" && forged.experiment.computationReceiptValid === false && forged.causalLanguageAllowed === false);
}

const receiptTamperingCases = [
  ["placeholder all-zero receipt hash", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.receiptHash = "0".repeat(64); }],
  ["receipt hash mismatch", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.receiptHash = sha256("tampered receipt"); }],
  ["ledger input hash changed", (db) => { db.evidenceLedger[0].sha256 = sha256("mutated input artifact"); }],
  ["missing resolved input artifact", (db) => { db.evidenceLedger.shift(); }],
  ["output hash mismatch", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.outputHash = sha256("wrong output hash"); }],
  ["output integrity failed", (db) => { db.evidenceLedger.at(-1).integrityStatus = "failed"; }],
  ["missing attester registry", (db) => { db.attesterRegistry = []; }],
  ["duplicate attester registry id", (db) => { db.attesterRegistry.push({ ...db.attesterRegistry[0] }); }],
  ["unresolved verifier registry artifact", (db) => { db.attesterRegistry[0].artifactResolved = false; }],
  ["attester revoked", (db) => { db.attesterRegistry[0].status = "revoked"; }],
  ["unknown attester independence", (db) => { db.attesterRegistry[0].independence = "unknown"; }],
  ["same-process attester", (db) => { db.attesterRegistry[0].independence = "same_process"; }],
  ["self-attested verifier", (db) => { db.attesterRegistry[0].principalId = "outcome-model-runner"; }],
  ["self-attested verifier alias", (db) => { db.attesterRegistry[0].aliases = ["outcome-model-runner"]; }],
  ["registry verifier artifact mismatch", (db) => { db.attesterRegistry[0].verifierArtifactHash = sha256("different verifier artifact"); }],
  ["missing verifier identity", (db) => { delete db.experimentOutcomeSnapshots[0].computationReceipt.attestation.verifierId; }],
  ["verifier registry version mismatch", (db) => { db.attesterRegistry[0].verifierVersion = "3.0.0"; }],
  ["attestation unresolved", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.attestation.artifactResolved = false; }],
  ["zero assertions", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.attestation.assertions = { total: 0, passed: 0, failed: 0 }; }],
  ["failed assertion", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.attestation.assertions = { total: 8, passed: 7, failed: 1 }; }],
  ["attestation output binding changed", (db) => { db.experimentOutcomeSnapshots[0].computationReceipt.attestation.binding.outputHash = sha256("other output"); }]
];
for (const [name, mutate] of receiptTamperingCases) {
  const tamperedDb = JSON.parse(JSON.stringify(causalDb));
  mutate(tamperedDb);
  const tampered = buildOutcomeValidationSnapshot(tamperedDb, { host: "example.com" }).rows[0];
  check(`${name} cannot unlock causality`, tampered.outcomeStatus === "likely_improvement" && tampered.experiment.computationReceiptValid === false && tampered.causalLanguageAllowed === false);
}

const impossibleReceiptDateDb = withExperimentArtifacts({ id: "task_impossible_receipt_date" }, {
  control: { credible: true },
  pretrend: { passed: true },
  controlEvidenceRef: "control:one",
  pretrendEvidenceRef: "diagnostic:pretrend",
  diagnosticsEvidenceRef: "diagnostic:model",
  confounderReviewEvidenceRef: "review:confounders",
  guardrailEvidenceRef: "guardrail:conversion"
});
withValidComputationReceipt(impossibleReceiptDateDb, "experiment_task_impossible_receipt_date");
const impossibleReceiptOutcome = impossibleReceiptDateDb.experimentOutcomeSnapshots[0];
impossibleReceiptOutcome.computationReceipt.generatedAt = "2026-02-31T00:05:00.000Z";
const impossibleReceiptDate = buildOutcomeValidationSnapshot(impossibleReceiptDateDb, { host: "example.com" }).rows[0];
check("impossible computation receipt date fails closed", impossibleReceiptDate.experiment.computationReceiptValid === false && impossibleReceiptDate.causalLanguageAllowed === false);

const noPretrend = buildOutcomeValidationSnapshot(withExperimentArtifacts({ id: "task_no_pretrend" }, { control: { credible: true } }), { host: "example.com" }).rows[0];
check("control without pretrend cannot become causal", noPretrend.outcomeStatus === "likely_improvement" && noPretrend.gates.controlCounterfactual.status === "needs_data");

const regressionDb = withExperimentArtifacts({ id: "task_regressed" }, { interval: { lower: -0.03, upper: -0.01, neutral: 0, confidenceLevel: 0.95 } });
regressionDb.trafficSnapshots[1].rows[0] = { ...regressionDb.trafficSnapshots[1].rows[0], clicks: 5, impressions: 1000, ctr: 0.005, position: 12 };
rebindTrafficSnapshot(regressionDb.trafficSnapshots[1]);
const regression = buildOutcomeValidationSnapshot(regressionDb, { host: "example.com" }).rows[0];
check("unfavorable interval with passed inference gates is regressed", regression.outcomeStatus === "regressed" && regression.attribution === "non_causal_inference" && regression.causalLanguageAllowed === false);

const equivalentDb = withExperimentArtifacts({ id: "task_equivalent" }, {
    interval: { lower: -0.002, upper: 0.002, neutral: 0, confidenceLevel: 0.95 },
    equivalenceTest: { method: "TOST", passed: true, predeclaredBounds: { lower: -0.005, upper: 0.005 } }
  });
equivalentDb.trafficSnapshots[1].rows[0] = { ...equivalentDb.trafficSnapshots[1].rows[0], clicks: 10, impressions: 1000, ctr: 0.01, position: 8 };
rebindTrafficSnapshot(equivalentDb.trafficSnapshots[1]);
const equivalent = buildOutcomeValidationSnapshot(equivalentDb, { host: "example.com" }).rows[0];
check("no measurable change requires a predeclared equivalence test", equivalent.outcomeStatus === "no_measurable_change" && equivalent.reason.includes("equivalence test"));

const crossingEquivalent = buildOutcomeValidationSnapshot(withExperimentArtifacts({ id: "task_crossing_equivalent" }, {
    interval: { lower: -0.002, upper: 0.002, neutral: 0, confidenceLevel: 0.95 },
    equivalenceTest: { method: "TOST", passed: true, predeclaredBounds: { lower: -0.005, upper: 0.005 } }
  }), { host: "example.com" }).rows[0];
check("equivalence metadata cannot override a conflicting observed direction", crossingEquivalent.outcomeStatus === "statistically_uncertain");

const vendorOnly = buildOutcomeValidationSnapshot(baseDb(baseTask({
  id: "task_vendor_only",
  outcomeEvaluation: inference({ evidenceClass: "vendor_claim" })
})), { host: "example.com" }).rows[0];
check("vendor-only inference cannot upgrade an observed change", vendorOnly.outcomeStatus === "observed_change" && vendorOnly.experiment.inferenceModel === null && vendorOnly.causalLanguageAllowed === false);

const lowConfidence = buildOutcomeValidationSnapshot(withExperimentArtifacts({ id: "task_low_confidence" }, { interval: { lower: 0.002, upper: 0.02, neutral: 0, confidenceLevel: 0.8 } }), { host: "example.com" }).rows[0];
check("sub-95 interval cannot upgrade an observed change", lowConfidence.outcomeStatus === "observed_change" && lowConfidence.gates.interval.status === "needs_data");

const undatedInference = buildOutcomeValidationSnapshot(baseDb(baseTask({
  id: "task_undated_inference",
  outcomeEvaluation: inference({ capturedAt: "" })
})), { host: "example.com" }).rows[0];
check("undated inferential result cannot upgrade a point observation", undatedInference.outcomeStatus === "observed_change" && undatedInference.experiment.inferenceModel === null);

const selfAssertedCausal = buildOutcomeValidationSnapshot(baseDb(baseTask({
  id: "task_self_asserted_causal",
  outcomeEvaluation: inference({ control: { credible: true }, pretrend: { passed: true } })
})), { host: "example.com" }).rows[0];
check("self-asserted task inference cannot become causal", selfAssertedCausal.outcomeStatus === "observed_change" && selfAssertedCausal.experiment.sourceBoundDefinition === false && selfAssertedCausal.experiment.sourceBoundOutcome === false);

const missingProofDb = withExperimentArtifacts({
  id: "task_missing_proof_causal",
  proof: { status: "missing", note: "" }
}, {
  control: { credible: true },
  pretrend: { passed: true }
});
const missingProofCausal = buildOutcomeValidationSnapshot(missingProofDb, { host: "example.com" }).rows[0];
check("missing implementation proof blocks inferential labels", missingProofCausal.outcomeStatus === "observed_change" && missingProofCausal.proofStatus === "missing" && missingProofCausal.causalLanguageAllowed === false);

const noteOnlyProofDb = withExperimentArtifacts({
  id: "task_note_only_proof",
  proof: { status: "provided", note: "Fixed and checked manually.", providedAt: "2026-06-05T00:00:00.000Z" }
});
const noteOnlyProof = buildOutcomeValidationSnapshot(noteOnlyProofDb, { host: "example.com" }).rows[0];
check("free-form note is not traceable implementation proof", noteOnlyProof.proofStatus === "missing" && noteOnlyProof.outcomeStatus === "observed_change");

const forgedIdDb = withExperimentArtifacts({
  id: "task_forged_proof",
  proof: { status: "provided", evidenceId: "change_apply_receipt_does_not_exist", providedAt: "2026-06-05T00:00:00.000Z" }
});
const forgedId = buildOutcomeValidationSnapshot(forgedIdDb, { host: "example.com" }).rows[0];
check("arbitrary proof ID is rejected when no stored artifact exists", forgedId.proofStatus === "missing" && forgedId.proofBindingStatus === "artifact_not_found" && forgedId.outcomeStatus === "observed_change");

const wrongHostProofDb = withExperimentArtifacts({
  id: "task_wrong_host_proof",
  proof: { status: "provided", evidenceId: "change_wrong_host", providedAt: "2026-06-05T00:00:00.000Z" }
});
wrongHostProofDb.changeLog.push({ id: "change_wrong_host", host: "other.com", entityType: "change", entityId: "task_wrong_host_proof", action: "applied", after: { status: "applied" } });
const wrongHostProof = buildOutcomeValidationSnapshot(wrongHostProofDb, { host: "example.com" }).rows[0];
check("proof artifact from another host is rejected", wrongHostProof.proofStatus === "missing" && wrongHostProof.proofBindingStatus === "artifact_not_found");

const sourceBoundProofDb = withExperimentArtifacts({
  id: "task_source_bound_proof",
  proof: { status: "provided", changeId: "change_source_bound", providedAt: "2026-06-05T00:00:00.000Z" }
});
sourceBoundProofDb.changeLog.push({ id: "change_source_bound", host: "example.com", entityType: "change", entityId: "task_source_bound_proof", action: "applied", after: { status: "applied" } });
const sourceBoundProof = buildOutcomeValidationSnapshot(sourceBoundProofDb, { host: "example.com" }).rows[0];
check("stored same-host applied change binds implementation proof", sourceBoundProof.proofStatus === "provided" && sourceBoundProof.proofBindingStatus === "source_bound" && sourceBoundProof.proofArtifactRefs.includes("changeLog:change_source_bound"));

const failedJobProofDb = withExperimentArtifacts({
  id: "task_failed_job_proof",
  proof: { status: "provided", runId: "job_failed_proof", providedAt: "2026-06-05T00:00:00.000Z" }
});
failedJobProofDb.jobs = [{ jobId: "job_failed_proof", host: "example.com", status: "failed" }];
const failedJobProof = buildOutcomeValidationSnapshot(failedJobProofDb, { host: "example.com" }).rows[0];
check("failed stored job cannot bind implementation proof", failedJobProof.proofStatus === "missing" && failedJobProof.proofBindingStatus === "job_not_succeeded");

const failedVerifierProofDb = withExperimentArtifacts({
  id: "task_failed_verifier_proof",
  proof: { status: "provided", kind: "verifier_pass", verificationStatus: "failed", evidenceId: "verifier_run_failed", providedAt: "2026-06-05T00:00:00.000Z" }
});
const failedVerifierProof = buildOutcomeValidationSnapshot(failedVerifierProofDb, { host: "example.com" }).rows[0];
check("failed verifier reference is not implementation proof", failedVerifierProof.proofStatus === "missing" && failedVerifierProof.causalLanguageAllowed === false);

const preBaselineDb = withExperimentArtifacts({ id: "task_prebaseline_outcome" }, { capturedAt: "2026-06-01T00:00:00.000Z" });
const preBaseline = buildOutcomeValidationSnapshot(preBaselineDb, { host: "example.com" }).rows[0];
check("pre-baseline outcome artifact cannot upgrade observation", preBaseline.outcomeStatus === "observed_change" && preBaseline.experiment.sourceBoundOutcome === false && preBaseline.causalLanguageAllowed === false);

const contradictoryDb = withExperimentArtifacts({ id: "task_contradictory_direction" });
contradictoryDb.trafficSnapshots[1].rows[0] = { ...contradictoryDb.trafficSnapshots[1].rows[0], clicks: 5, impressions: 1000, ctr: 0.005, position: 12 };
rebindTrafficSnapshot(contradictoryDb.trafficSnapshots[1]);
const contradictory = buildOutcomeValidationSnapshot(contradictoryDb, { host: "example.com" }).rows[0];
check("favorable interval conflicting with observed decline is rejected", contradictory.outcomeStatus === "observed_change" && contradictory.observedDirection === "negative" && contradictory.reason.includes("conflicts"));

const noReceiptDb = withExperimentArtifacts({ id: "task_causal_no_receipt" }, {
  control: { credible: true },
  pretrend: { passed: true },
  controlEvidenceRef: "control:one",
  pretrendEvidenceRef: "diagnostic:pretrend",
  diagnosticsEvidenceRef: "diagnostic:model",
  confounderReviewEvidenceRef: "review:confounders",
  guardrailEvidenceRef: "guardrail:conversion"
});
const noReceipt = buildOutcomeValidationSnapshot(noReceiptDb, { host: "example.com" }).rows[0];
check("causal label requires a verified computation receipt", noReceipt.outcomeStatus === "likely_improvement" && noReceipt.experiment.computationReceiptValid === false && noReceipt.causalLanguageAllowed === false);

const zeroPointDb = baseDb(baseTask({ id: "task_zero_point" }), {
  before: { clicks: 10, ctr: 0.01, position: 8 },
  after: { clicks: 10, ctr: 0.01, position: 8 }
});
const zeroPoint = buildOutcomeValidationSnapshot(zeroPointDb, { host: "example.com" }).rows[0];
check("equal point observations without inference are still observational", zeroPoint.outcomeStatus === "observed_change" && zeroPoint.observedDirection === "unchanged");

const stableRankTask = baseTask({ id: "task_stable_rank", source: "position_tracking", category: "rank", title: "Track query rank" });
const stableRankDb = baseDb(stableRankTask);
stableRankDb.trafficSnapshots = [];
stableRankDb.positionTrackingSnapshots = [
  { id: "rank_before", host: "example.com", createdAt: "2026-06-01", rows: [{ keyword: "query", url: "https://example.com/page", position: 8, status: "stable", date: "2026-06-01" }] },
  { id: "rank_after", host: "example.com", createdAt: "2026-06-12", rows: [{ keyword: "query", url: "https://example.com/page", position: 8, status: "stable", date: "2026-06-12" }] }
];
const stableRank = buildOutcomeValidationSnapshot(stableRankDb, { host: "example.com" }).rows[0];
check("stable position is not promoted to improvement", stableRank.outcomeStatus === "observed_change" && stableRank.observedDirection === "unchanged" && stableRank.checks.find((row) => row.type === "ranking")?.delta.position === 0);

const technicalTask = baseTask({
  id: "task_technical",
  source: "site_audit",
  category: "canonical",
  title: "Fix canonical",
  url: "https://example.com/technical",
  keyword: ""
});
const technicalDb = baseDb(technicalTask);
technicalDb.trafficSnapshots = [];
technicalDb.audits = [{ id: "audit_after", evidenceId: "audit_after", url: "https://example.com/technical", score: 100, createdAt: "2026-06-12", fixes: [] }];
technicalDb.siteAudits = [{ id: "site_after", host: "example.com", createdAt: "2026-06-12", issues: [] }];
const technical = buildOutcomeValidationSnapshot(technicalDb, { host: "example.com" }).rows[0];
check("technical repair stays separate from SEO outcome", technical.technicalPostconditionStatus === "verified_fixed" && technical.outcomeStatus === "awaiting_followup" && technical.observedDirection === "unknown");

const unapplied = buildOutcomeValidationSnapshot(baseDb(baseTask({ id: "task_unapplied", status: "todo" })), { host: "example.com" }).rows[0];
check("unapplied change cannot claim an outcome", unapplied.outcomeStatus === "awaiting_followup" && unapplied.implementationComplete === false);

const investigationDb = baseDb(baseTask({
  id: "task_investigation_only",
  source: "decay_freshness",
  category: "traffic_change_investigation",
  outcomeEligible: false,
  status: "completed",
  completedAt: "2026-06-10T00:00:00Z"
}));
const investigationOutcome = buildOutcomeValidationSnapshot(investigationDb, { host: "example.com" });
check("investigation-only task is excluded from outcome evaluation", investigationOutcome.rows.every((row) => row.taskId !== "task_investigation_only"));

const missingAppliedTime = buildOutcomeValidationSnapshot(baseDb(baseTask({
  id: "task_missing_applied_time",
  completedAt: "",
  verifiedAt: "",
  doneAt: "",
  closedAt: "",
  proof: { status: "provided", note: "Applied without a dated receipt." }
})), { host: "example.com" }).rows[0];
check("completed task without applied timestamp cannot open an outcome window", missingAppliedTime.outcomeStatus === "awaiting_followup" && missingAppliedTime.baselineTimestampReliable === false && missingAppliedTime.baselineSource === "createdAt_fallback");

const direct = classifyOutcome({
  implementationComplete: true,
  proofProvided: true,
  baselineTimestampReliable: true,
  followupEvidence: 1,
  comparableEvidence: 1,
  observedDirection: "positive",
  experiment: likely.experiment && {
    ...likely.experiment,
    hasInferenceModel: true,
    method: likely.experiment.inferenceModel.method,
    modelVersion: likely.experiment.inferenceModel.version,
    sourceBoundDefinition: true,
    sourceBoundOutcome: true,
    measurementAfterBaseline: true,
    evidenceRefs: ["experiment_definition:direct", "experiment_outcome:direct"],
    equivalenceTest: likely.experiment.equivalenceTest
  }
});
check("classifyOutcome export preserves non-causal likely boundary", direct.outcomeStatus === "likely_improvement" && direct.attribution === "non_causal_inference");

const standalone = validateTaskOutcome(baseTask({ id: "task_standalone" }), {
  pageAudits: [], siteAudits: [], trafficPoints: [], positionPoints: [], conversionPoints: [], experimentDefinitions: [], experimentOutcomes: [], proofArtifacts: []
});
check("standalone validation awaits missing outcome evidence", standalone.outcomeStatus === "awaiting_followup" && standalone.comparableEvidence === 0);

const legacy = normalizeOutcomeValidationSnapshot({
  id: "legacy_snapshot",
  rows: [{ taskId: "legacy_task", outcomeStatus: "improved", title: "Legacy improved" }],
  summary: { improved: 1 }
});
check("legacy improved is downgraded for V2 rebuild", legacy.schemaVersion === "legacy_v1_fallback" && legacy.rows[0].outcomeStatus === "awaiting_followup" && legacy.rows[0].legacyOutcomeStatus === "improved" && legacy.summary.likelyImprovement === 0 && legacy.summary.causalEstimateWithControl === 0);

const storeDb = { ...baseDb(), outcomeValidationSnapshots: [], experimentOutcomeSnapshots: [], tasks: baseDb().tasks.slice() };
const stored = buildAndStoreOutcomeValidation(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores V2 outcome snapshot", stored.schemaVersion === "2.0" && storeDb.outcomeValidationSnapshots.length === 1);
check("workbench also stores V2 experiment outcome snapshot", storeDb.experimentOutcomeSnapshots.length === 1 && storeDb.experimentOutcomeSnapshots[0].sourceOutcomeValidationId === stored.id);
check("follow-up tasks cannot claim outcomes", stored.tasks.every((task) => task.automationPermission === "propose" && task.proof.required === true && task.proof.status === "missing"));

const crossHostDb = baseDb();
crossHostDb.trafficSnapshots.push(gscImportedSnapshot({
  id: "other_host",
  host: "notexample.com",
  source: "gsc_csv",
  rows: [{ query: "query", page: "https://notexample.com/page", clicks: 999, ctr: 1, position: 1, date: "2026-06-12" }]
}));
crossHostDb.tasks.push(baseTask({ id: "other_task", host: "notexample.com", url: "https://notexample.com/page" }));
const scoped = buildOutcomeValidationSnapshot(crossHostDb, { host: "example.com" });
check("host scoping does not use substring domain matches", scoped.rowCount === 1 && scoped.rows[0].taskId === "task_base" && !scoped.rows[0].evidenceRefs.includes("gsc:other_host"));

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;

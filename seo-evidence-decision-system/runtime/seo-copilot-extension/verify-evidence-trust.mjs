import {
  attestComputationReceipt,
  buildEvidenceEnvelope,
  canonicalJson,
  deriveVerificationTier,
  evaluateEvidenceLifecycle,
  sha256
} from "./evidence-trust.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const sourceHash = sha256("source body at fixed revision");
const inputSnapshot = { rows: [{ clicks: 12, page: "/guide" }] };
const inputSnapshotHash = sha256(canonicalJson(inputSnapshot));
const machineArtifactHash = sha256("machine verifier output");
const humanArtifactHash = sha256("human review artifact");
const sourceRefs = [{
  sourceId: "gsc_export_1",
  resource: "local://gsc-export-2026-07-30.csv",
  author: "Google Search Console export via authorized owner",
  lastModified: "2026-07-30",
  claimLocator: "row=2; columns=page,clicks",
  contentHash: sourceHash
}];
const generated = {
  by: "process:seo-copilot-importer",
  at: "2026-07-30T01:00:00.000Z",
  generatorVersion: "2.0.0",
  inputSnapshotHash
};
const payload = { page: "/guide", clicks: 12 };
const payloadHash = sha256(canonicalJson(payload));
const sourceSnapshotHash = sha256(canonicalJson(sourceRefs.map((row) => ({ sourceId: row.sourceId, resource: row.resource, claimLocator: row.claimLocator, contentHash: row.contentHash }))));
const generationId = sha256(canonicalJson({ evidenceId: "evidence_gsc_clicks_1", claimId: "claim_gsc_clicks_1", payloadHash, sourceSnapshotHash, generated }));
const verificationBinding = { evidenceId: "evidence_gsc_clicks_1", claimId: "claim_gsc_clicks_1", payloadHash, sourceSnapshotHash, generationId };

const envelope = buildEvidenceEnvelope({
  evidenceId: "evidence_gsc_clicks_1",
  claimId: "claim_gsc_clicks_1",
  statement: "The imported row reports 12 clicks.",
  evidenceClass: "official_guidance",
  evidenceSourceType: "direct_observation",
  evidenceStatus: "available",
  sourceRefs,
  generated,
  verified: [{
    reviewerId: "verifier:gsc-row-shape-v1",
    reviewerType: "machine",
    reviewerIdentityLevel: "authenticated",
    at: "2026-07-30T01:01:00Z",
    method: "deterministic CSV row validation",
    artifactId: "verify_run_1",
    artifactHash: machineArtifactHash,
    disposition: "accepted",
    independence: "separate_process",
    binding: verificationBinding
  }],
  lifecycle: {
    status: "stable",
    reviewDueAt: "2026-08-30",
    owner: "seo-research-owner"
  },
  scope: {
    status: "declared",
    appliesTo: ["property:sc-domain:example.com", "page:/guide"],
    timeWindow: { startAt: "2026-07-01T00:00:00Z", endAt: "2026-07-30T23:59:59Z" },
    locales: ["en"],
    devices: ["mobile", "desktop"],
    exclusions: ["Does not describe queries outside the imported export."]
  },
  payload
}, { now: "2026-07-30T02:00:00Z", resolveVerificationArtifactHash: (artifactId) => artifactId === "verify_run_1" ? machineArtifactHash : null });

check("envelope has stable source ids and hashes", envelope.sourceRefs[0].sourceId === "gsc_export_1" && envelope.sourceRefs[0].contentHash === sourceHash);
check("generated and verified remain separate", envelope.generated.by.startsWith("process:") && envelope.verified[0].reviewerId.startsWith("verifier:"));
check("machine evidence is machine confirmed", envelope.verificationTier === "machine_confirmed");
check("evidence class uses the V2 registry vocabulary", envelope.evidenceClass === "official_guidance");
check("direct observation is a source type rather than evidence class", envelope.evidenceSourceType === "direct_observation" && envelope.evidenceStatus === "available");
check("envelope has no trust score", !("trustScore" in envelope) && !("credibilityScore" in envelope));
check("current lifecycle passes", envelope.lifecycleEvaluation.status === "pass" && envelope.lifecycleEvaluation.stale === false);
check("trust boundary structurally rejects ranking and causal claims", envelope.trustBoundary.provesRanking === false && envelope.trustBoundary.provesCausality === false && envelope.trustBoundary.provesSourceTruth === false);
check("trust boundary carries structured scope", envelope.trustBoundary.scope.status === "declared" && envelope.trustBoundary.scope.appliesTo.includes("page:/guide") && envelope.trustBoundary.scope.timeWindow.endAt === "2026-07-30T23:59:59.000Z");
check("lifecycle date boundary is explicit UTC", envelope.lifecycleEvaluation.dateBoundary === "utc_start_of_day");
check("verification binds claim payload source snapshot and generation", envelope.verified[0].binding.claimId === envelope.claimId && envelope.verified[0].binding.payloadHash === envelope.payloadHash && envelope.verified[0].binding.sourceSnapshotHash === envelope.sourceSnapshotHash && envelope.verified[0].binding.generationId === envelope.generationId);

let replayedVerificationRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_2",
    claimId: "claim_gsc_clicks_2",
    evidenceClass: "official_guidance",
    evidenceSourceType: "direct_observation",
    evidenceStatus: "available",
    sourceRefs,
    generated,
    verified: [{
      reviewerId: "verifier:gsc-row-shape-v1",
      reviewerType: "machine",
      reviewerIdentityLevel: "authenticated",
      at: "2026-07-30T01:01:00Z",
      method: "deterministic CSV row validation",
      artifactId: "verify_run_1",
      artifactHash: machineArtifactHash,
      disposition: "accepted",
      independence: "separate_process",
      binding: verificationBinding
    }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" },
    payload
  }, { now: "2026-07-30T02:00:00Z" });
} catch (error) {
  replayedVerificationRejected = error.message.includes("current evidence generation");
}
check("verification artifact cannot be replayed across claims", replayedVerificationRejected);

let payloadReplayRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1",
    claimId: "claim_gsc_clicks_1",
    evidenceClass: "official_guidance",
    evidenceSourceType: "direct_observation",
    evidenceStatus: "available",
    sourceRefs,
    generated,
    verified: [{ reviewerId: "verifier:gsc-row-shape-v1", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "deterministic CSV row validation", artifactId: "verify_run_1", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" },
    payload: { page: "/guide", clicks: 13 }
  }, { now: "2026-07-30T02:00:00Z" });
} catch (error) {
  payloadReplayRejected = error.message.includes("binding.payloadHash");
}
check("verification artifact cannot be replayed across payloads", payloadReplayRejected);

const changedSourceRefs = [{ ...sourceRefs[0], contentHash: sha256("changed source body") }];
let sourceReplayRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1",
    claimId: "claim_gsc_clicks_1",
    evidenceClass: "official_guidance",
    evidenceSourceType: "direct_observation",
    evidenceStatus: "available",
    sourceRefs: changedSourceRefs,
    generated,
    verified: [{ reviewerId: "verifier:gsc-row-shape-v1", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "deterministic CSV row validation", artifactId: "verify_run_1", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" },
    payload
  }, { now: "2026-07-30T02:00:00Z" });
} catch (error) {
  sourceReplayRejected = error.message.includes("binding.sourceSnapshotHash");
}
check("verification artifact cannot be replayed after source revision", sourceReplayRejected);

let generationReplayRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1",
    claimId: "claim_gsc_clicks_1",
    evidenceClass: "official_guidance",
    evidenceSourceType: "direct_observation",
    evidenceStatus: "available",
    sourceRefs,
    generated: { ...generated, generatorVersion: "2.0.1" },
    verified: [{ reviewerId: "verifier:gsc-row-shape-v1", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "deterministic CSV row validation", artifactId: "verify_run_1", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" },
    payload
  }, { now: "2026-07-30T02:00:00Z" });
} catch (error) {
  generationReplayRejected = error.message.includes("binding.generationId");
}
check("verification artifact cannot be replayed after regeneration", generationReplayRejected);

let unresolvedVerificationArtifactRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1",
    claimId: "claim_gsc_clicks_1",
    evidenceClass: "official_guidance",
    evidenceSourceType: "direct_observation",
    evidenceStatus: "available",
    sourceRefs,
    generated,
    verified: [{
      reviewerId: "verifier:gsc-row-shape-v1",
      reviewerType: "machine",
      reviewerIdentityLevel: "authenticated",
      at: "2026-07-30T01:01:00Z",
      method: "deterministic CSV row validation",
      artifactId: "missing_run",
      artifactHash: machineArtifactHash,
      disposition: "accepted",
      independence: "separate_process",
      binding: verificationBinding
    }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" },
    payload
  }, { now: "2026-07-30T02:00:00Z", resolveVerificationArtifactHash: () => null });
} catch (error) {
  unresolvedVerificationArtifactRejected = error.message.includes("could not be resolved");
}
check("verification event can require a resolvable artifact", unresolvedVerificationArtifactRejected);

let mismatchedVerificationArtifactRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1", claimId: "claim_gsc_clicks_1", evidenceClass: "official_guidance", evidenceSourceType: "direct_observation", evidenceStatus: "available", sourceRefs, generated,
    verified: [{ reviewerId: "verifier:gsc-row-shape-v1", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "deterministic CSV row validation", artifactId: "verify_run_1", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding }],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" }, payload
  }, { now: "2026-07-30T02:00:00Z", resolveVerificationArtifactHash: () => sha256("different artifact") });
} catch (error) {
  mismatchedVerificationArtifactRejected = error.message.includes("does not match the resolved artifact");
}
check("resolved verification artifact hash must match", mismatchedVerificationArtifactRejected);

const unresolvedAcceptedEnvelope = buildEvidenceEnvelope({
  evidenceId: "unresolved_verification", claimId: "unresolved_verification", evidenceClass: "official_guidance", evidenceSourceType: "direct_observation", evidenceStatus: "available", sourceRefs, generated,
  verified: [{ reviewerId: "verifier:gsc-row-shape-v1", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "deterministic CSV row validation", artifactId: "verify_unresolved", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: { ...verificationBinding, evidenceId: "unresolved_verification", claimId: "unresolved_verification", generationId: sha256(canonicalJson({ evidenceId: "unresolved_verification", claimId: "unresolved_verification", payloadHash, sourceSnapshotHash, generated })) } }],
  lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" }, payload
}, { now: "2026-07-30T02:00:00Z" });
check("unresolved verification artifact cannot upgrade trust tier", unresolvedAcceptedEnvelope.verificationTier === "unverified" && unresolvedAcceptedEnvelope.verified[0].artifactResolved === false);

let duplicateVerificationArtifactRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "evidence_gsc_clicks_1", claimId: "claim_gsc_clicks_1", evidenceClass: "official_guidance", evidenceSourceType: "direct_observation", evidenceStatus: "available", sourceRefs, generated,
    verified: [
      { reviewerId: "verifier:one", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:01:00Z", method: "first check", artifactId: "same_artifact", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding },
      { reviewerId: "verifier:two", reviewerType: "machine", reviewerIdentityLevel: "authenticated", at: "2026-07-30T01:02:00Z", method: "second check", artifactId: "same_artifact", artifactHash: machineArtifactHash, disposition: "accepted", independence: "separate_process", binding: verificationBinding }
    ],
    lifecycle: { status: "stable", reviewDueAt: "2026-08-30", owner: "seo-research-owner" }, payload
  }, { now: "2026-07-30T02:00:00Z" });
} catch (error) {
  duplicateVerificationArtifactRejected = error.message.includes("Duplicate verification artifactId");
}
check("duplicate verification artifact ids are rejected", duplicateVerificationArtifactRejected);

let directObservationClassRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "bad_evidence_class",
    evidenceClass: "direct_observation",
    evidenceSourceType: "direct_observation",
    sourceRefs: [{ sourceId: "source", resource: "local://source", claimLocator: "row 1", contentHash: sourceHash }],
    generated: { by: "process:test", at: "2026-07-30T00:00:00Z", generatorVersion: "1", inputSnapshotHash },
    lifecycle: { status: "stable", reviewDueAt: "2026-08-01", owner: "owner" }
  }, { now: "2026-07-30T00:00:00Z" });
} catch (error) {
  directObservationClassRejected = error.message.includes("evidenceClass is invalid");
}
check("direct_observation cannot be used as evidenceClass", directObservationClassRejected);

const v2Classes = [
  "protocol_constraint",
  "official_guidance",
  "research_supported_mechanism",
  "calibrated_model",
  "local_heuristic",
  "vendor_claim",
  "experiment_hypothesis"
];
for (const evidenceClass of v2Classes) {
  const candidate = buildEvidenceEnvelope({
    evidenceId: `class_${evidenceClass}`,
    evidenceClass,
    evidenceSourceType: "fetched_document",
    sourceRefs: [{ sourceId: "source", resource: "https://example.com/source", claimLocator: "section 1", contentHash: sourceHash }],
    generated: { by: "process:test", at: "2026-07-30T00:00:00Z", generatorVersion: "1", inputSnapshotHash },
    lifecycle: { status: "stable", reviewDueAt: "2026-08-01", owner: "owner" }
  }, { now: "2026-07-30T00:00:00Z" });
  check(`V2 evidence class is accepted: ${evidenceClass}`, candidate.evidenceClass === evidenceClass);
  check(`omitted evidence status fails closed: ${evidenceClass}`, candidate.evidenceStatus === "needs_data");
}

let payloadMismatchRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "mismatched_payload_hash",
    evidenceClass: "official_guidance",
    sourceRefs: [{ sourceId: "source", resource: "local://source", claimLocator: "row 1", contentHash: sourceHash }],
    generated: { by: "process:test", at: "2026-07-30T00:00:00Z", generatorVersion: "1", inputSnapshotHash },
    lifecycle: { status: "stable", reviewDueAt: "2026-08-01", owner: "owner" },
    payload: { clicks: 12 },
    payloadHash: sha256(canonicalJson({ clicks: 13 }))
  }, { now: "2026-07-30T00:00:00Z" });
} catch (error) {
  payloadMismatchRejected = error.message.includes("does not match");
}
check("supplied payload hash must match canonical payload", payloadMismatchRejected);

let invalidCalendarDateRejected = false;
try {
  evaluateEvidenceLifecycle({ status: "stable", reviewDueAt: "2026-02-31" }, { now: "2026-07-30T00:00:00Z" });
} catch (error) {
  invalidCalendarDateRejected = error.message.includes("valid ISO date");
}
check("invalid calendar dates are rejected", invalidCalendarDateRejected);

let ambiguousTimezoneRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "ambiguous_timezone",
    evidenceClass: "official_guidance",
    sourceRefs: [{ sourceId: "source", resource: "local://source", claimLocator: "row 1", contentHash: sourceHash }],
    generated: { by: "process:test", at: "2026-07-30T00:00:00", generatorVersion: "1", inputSnapshotHash },
    lifecycle: { status: "stable", reviewDueAt: "2026-08-01", owner: "owner" }
  }, { now: "2026-07-30T00:00:00Z" });
} catch (error) {
  ambiguousTimezoneRejected = error.message.includes("explicit timezone");
}
check("date-times require explicit timezone", ambiguousTimezoneRejected);

for (const invalidDateTime of [
  "2026-02-29T00:00:00Z",
  "2026-02-30T00:00:00Z",
  "2026-04-31T00:00:00Z",
  "2026-01-01T24:00:00Z",
  "2026-01-01T23:60:00Z",
  "2026-01-01T23:59:60Z",
  "2026-01-01T23:59:59+14:01",
  "2026-01-01T23:59:59-15:00",
  "2026-01-01T23:59:59+24:00",
  "2026-01-01T23:59:59+00:60"
]) {
  let rejected = false;
  try {
    buildEvidenceEnvelope({
      evidenceId: `invalid_datetime_${sha256(invalidDateTime).slice(0, 8)}`,
      evidenceClass: "official_guidance",
      sourceRefs: [{ sourceId: "source", resource: "local://source", claimLocator: "row 1", contentHash: sourceHash }],
      generated: { by: "process:test", at: invalidDateTime, generatorVersion: "1", inputSnapshotHash },
      lifecycle: { status: "stable", reviewDueAt: "2026-08-01", owner: "owner" }
    }, { now: "2026-07-30T00:00:00Z" });
  } catch (_error) {
    rejected = true;
  }
  check(`invalid date-time is rejected: ${invalidDateTime}`, rejected);
}
const leapDayEnvelope = buildEvidenceEnvelope({
  evidenceId: "valid_leap_day",
  evidenceClass: "official_guidance",
  sourceRefs: [{ sourceId: "source", resource: "local://source", claimLocator: "row 1", contentHash: sourceHash }],
  generated: { by: "process:test", at: "2028-02-29T23:59:59+08:00", generatorVersion: "1", inputSnapshotHash },
  lifecycle: { status: "stable", reviewDueAt: "2028-03-01", owner: "owner" }
}, { now: "2028-02-29T16:00:00Z" });
check("valid leap-day date-time with offset is accepted", leapDayEnvelope.generated.at === "2028-02-29T15:59:59.000Z");

let unsupportedPayloadRejected = false;
try {
  canonicalJson({ value: undefined });
} catch (error) {
  unsupportedPayloadRejected = error.message.includes("undefined");
}
check("canonical JSON rejects unsupported values", unsupportedPayloadRejected);

const declaredHuman = [{
  reviewerId: "human:anonymous",
  reviewerType: "human",
  reviewerIdentityLevel: "declared",
  artifactId: "review_1",
  artifactHash: humanArtifactHash,
  disposition: "accepted"
}];
const namedHuman = [{ ...declaredHuman[0], reviewerId: "human:reviewer@example.com", reviewerIdentityLevel: "named" }];
check("declared human string cannot claim human reviewed", deriveVerificationTier(declaredHuman) === "unverified");
check("named human with unknown independence cannot claim human reviewed", deriveVerificationTier(namedHuman) === "unverified");
check("named independent human with unresolved artifact cannot claim human reviewed", deriveVerificationTier([{ ...namedHuman[0], independence: "independent_reviewer" }]) === "unverified");
check("named independent human with accepted resolved artifact can be human reviewed", deriveVerificationTier([{ ...namedHuman[0], independence: "independent_reviewer", artifactResolved: true }]) === "human_reviewed");
check("pending independent verification cannot upgrade tier", deriveVerificationTier([{ ...namedHuman[0], disposition: "pending", independence: "independent_reviewer" }]) === "unverified");
check("rejected independent verification cannot upgrade tier", deriveVerificationTier([{ ...namedHuman[0], disposition: "rejected", independence: "independent_reviewer" }]) === "unverified");
check("same-process accepted machine verification cannot upgrade tier", deriveVerificationTier([{
  reviewerId: "machine:test",
  reviewerType: "machine",
  reviewerIdentityLevel: "authenticated",
  artifactId: "artifact",
  artifactHash: machineArtifactHash,
  disposition: "accepted",
  independence: "same_process"
}]) === "unverified");

const versionBoundMachineReview = {
  reviewerId: "machine:test",
  reviewerType: "machine",
  reviewerIdentityLevel: "authenticated",
  method: "deterministic artifact validation",
  artifactId: "artifact",
  artifactHash: machineArtifactHash,
  disposition: "accepted",
  independence: "separate_process"
};
check("verification older than the current generation cannot upgrade tier", deriveVerificationTier([{
  ...versionBoundMachineReview,
  at: "2026-07-30T00:59:59Z"
}], { generatedAt: "2026-07-30T01:00:00Z" }) === "unverified");
check("unresolved verification of the current generation cannot upgrade tier", deriveVerificationTier([{
  ...versionBoundMachineReview,
  at: "2026-07-30T01:00:01Z"
}], { generatedAt: "2026-07-30T01:00:00Z" }) === "unverified");
check("resolved verification of the current generation can upgrade tier", deriveVerificationTier([{
  ...versionBoundMachineReview,
  artifactResolved: true,
  at: "2026-07-30T01:00:01Z"
}], { generatedAt: "2026-07-30T01:00:00Z" }) === "machine_confirmed");

const regeneratedEnvelope = buildEvidenceEnvelope({
  evidenceId: "evidence_regenerated_after_review",
  evidenceClass: "official_guidance",
  evidenceSourceType: "fetched_document",
  evidenceStatus: "available",
  sourceRefs: [{
    sourceId: "source_regenerated",
    resource: "https://example.com/source",
    claimLocator: "section 1",
    contentHash: sourceHash
  }],
  generated: {
    by: "process:seo-research-importer",
    at: "2026-07-30T02:00:00Z",
    generatorVersion: "2.0.1",
    inputSnapshotHash
  },
  verified: [],
  lifecycle: {
    status: "stable",
    reviewDueAt: "2026-08-30",
    owner: "seo-research-owner"
  }
}, { now: "2026-07-30T02:01:00Z" });
check("evidence envelope invalidates review after regeneration", regeneratedEnvelope.verificationTier === "unverified");

const stale = evaluateEvidenceLifecycle({ status: "stable", reviewDueAt: "2026-07-29" }, { now: "2026-07-30T00:00:00Z" });
check("stale evidence needs data rather than becoming false", stale.status === "needs_data" && stale.stale === true && stale.reason.includes("not that the claim is false"));
const superseded = evaluateEvidenceLifecycle({ status: "superseded", reviewDueAt: "2026-12-31", supersededBy: "evidence_v2" }, { now: "2026-07-30T00:00:00Z" });
check("superseded evidence requires current artifact", superseded.status === "manual_review" && superseded.reason.includes("evidence_v2"));
const missingLifecycle = evaluateEvidenceLifecycle({ reviewDueAt: "2026-12-31" }, { now: "2026-07-30T00:00:00Z" });
check("missing lifecycle status fails closed", missingLifecycle.status === "manual_review" && missingLifecycle.lifecycleStatus === "unknown" && missingLifecycle.stale === null);
const unknownLifecycle = evaluateEvidenceLifecycle({ status: "approved", reviewDueAt: "2026-12-31" }, { now: "2026-07-30T00:00:00Z" });
check("unknown lifecycle status fails closed", unknownLifecycle.status === "manual_review" && unknownLifecycle.lifecycleStatus === "approved");

let duplicateRejected = false;
try {
  buildEvidenceEnvelope({
    evidenceId: "duplicate_sources",
    evidenceClass: "official_guidance",
    sourceRefs: [
      { sourceId: "same", resource: "local://a", claimLocator: "row 1", contentHash: sourceHash },
      { sourceId: "same", resource: "local://b", claimLocator: "row 2", contentHash: sourceHash }
    ],
    generated: { by: "process:test", at: "2026-07-30T00:00:00Z", generatorVersion: "1", inputSnapshotHash },
    lifecycle: { status: "draft", reviewDueAt: "2026-08-01", owner: "owner" }
  }, { now: "2026-07-30T00:00:00Z" });
} catch (error) {
  duplicateRejected = error.message.includes("Duplicate sourceId");
}
check("duplicate source ids are rejected", duplicateRejected);

const computation = "SELECT SUM(clicks) AS clicks FROM input WHERE page = @page";
const parameters = { page: "/guide" };
const displayedResult = { clicks: 12 };
const verifierHash = sha256("verifier source v1");
const receipt = {
  executorId: "bigquery:project.dataset",
  jobId: "job_123",
  computationHash: sha256(computation),
  parametersHash: sha256(canonicalJson(parameters)),
  inputSnapshotHash,
  resultHash: sha256(canonicalJson(displayedResult))
};
const attestation = attestComputationReceipt({
  computationId: "gsc_click_sum_v1",
  approvedComputation: computation,
  parameters,
  inputSnapshot,
  executorReceipt: receipt,
  displayedResult,
  verifierId: "verifier:gsc-click-sum-v1",
  verifierHash,
  observedVerifierHash: verifierHash
});
check("matching computation receipt passes", attestation.verdict === "pass" && attestation.checks.every((item) => item.ok));
check("attestation has deterministic receipt and verifier hashes", /^[a-f0-9]{64}$/.test(attestation.executorReceiptHash) && attestation.verifierHash === verifierHash);
check("attestation structurally rejects ranking, causality and truth overclaim", attestation.trustBoundary.provesRanking === false && attestation.trustBoundary.provesCausality === false && attestation.trustBoundary.provesSourceTruth === false);
check("attestation scope defaults to needs data", attestation.trustBoundary.scope.status === "needs_data" && attestation.trustBoundary.scope.appliesTo.includes("computation:gsc_click_sum_v1"));

const scopedAttestation = attestComputationReceipt({
  computationId: "gsc_click_sum_v1",
  approvedComputation: computation,
  parameters,
  inputSnapshot,
  executorReceipt: receipt,
  displayedResult,
  verifierId: "verifier:gsc-click-sum-v1",
  verifierHash,
  observedVerifierHash: verifierHash,
  scope: { status: "declared", appliesTo: ["page:/guide"] }
});
check("attestation hash binds the structured scope", scopedAttestation.attestationHash !== attestation.attestationHash);

const differentVerifierAttestation = attestComputationReceipt({
  computationId: "gsc_click_sum_v1", approvedComputation: computation, parameters, inputSnapshot, executorReceipt: receipt, displayedResult,
  verifierId: "verifier:gsc-click-sum-v2", verifierHash, observedVerifierHash: verifierHash
});
check("attestation hash binds verifier identity", differentVerifierAttestation.attestationHash !== attestation.attestationHash);

const extendedReceipt = { ...receipt, signature: "unsigned-local-receipt-marker" };
const extendedReceiptAttestation = attestComputationReceipt({
  computationId: "gsc_click_sum_v1", approvedComputation: computation, parameters, inputSnapshot, executorReceipt: extendedReceipt, displayedResult,
  verifierId: "verifier:gsc-click-sum-v1", verifierHash, observedVerifierHash: verifierHash
});
check("attestation hash binds the complete executor receipt", extendedReceiptAttestation.executorReceiptHash !== attestation.executorReceiptHash && extendedReceiptAttestation.attestationHash !== attestation.attestationHash);

const reorderedReceipt = { resultHash: receipt.resultHash, inputSnapshotHash: receipt.inputSnapshotHash, parametersHash: receipt.parametersHash, computationHash: receipt.computationHash, jobId: receipt.jobId, executorId: receipt.executorId };
const reorderedReceiptAttestation = attestComputationReceipt({
  computationId: "gsc_click_sum_v1", approvedComputation: computation, parameters, inputSnapshot, executorReceipt: reorderedReceipt, displayedResult,
  verifierId: "verifier:gsc-click-sum-v1", verifierHash, observedVerifierHash: verifierHash
});
check("attestation hashes are stable across object field order", reorderedReceiptAttestation.executorReceiptHash === attestation.executorReceiptHash && reorderedReceiptAttestation.attestationHash === attestation.attestationHash);

let missingObservedVerifierRejected = false;
try {
  attestComputationReceipt({
    computationId: "missing_observed_verifier",
    approvedComputation: computation,
    parameters,
    inputSnapshot,
    executorReceipt: receipt,
    displayedResult,
    verifierId: "verifier:gsc-click-sum-v1",
    verifierHash
  });
} catch (error) {
  missingObservedVerifierRejected = error.message.includes("observedVerifierHash");
}
check("attestation requires an independently observed verifier hash", missingObservedVerifierRejected);

const mismatched = attestComputationReceipt({
  computationId: "gsc_click_sum_v1",
  approvedComputation: computation,
  parameters: { page: "/different" },
  inputSnapshot,
  executorReceipt: receipt,
  displayedResult,
  verifierId: "verifier:gsc-click-sum-v1",
  verifierHash,
  observedVerifierHash: verifierHash
});
check("parameter mismatch blocks attestation", mismatched.verdict === "blocked" && mismatched.checks.some((item) => item.field === "parametersHash" && !item.ok));
check("attestation hash binds blocked verdict and failed checks", mismatched.attestationHash !== attestation.attestationHash);

let reversedScopeRejected = false;
try {
  attestComputationReceipt({
    computationId: "bad_scope",
    approvedComputation: computation,
    parameters,
    inputSnapshot,
    executorReceipt: receipt,
    displayedResult,
    verifierId: "verifier:gsc-click-sum-v1",
    verifierHash,
    observedVerifierHash: verifierHash,
    scope: {
      status: "declared",
      appliesTo: ["page:/guide"],
      timeWindow: { startAt: "2026-08-01T00:00:00Z", endAt: "2026-07-01T00:00:00Z" }
    }
  });
} catch (error) {
  reversedScopeRejected = error.message.includes("must not be after");
}
check("scope rejects a reversed time window", reversedScopeRejected);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) process.exitCode = 1;

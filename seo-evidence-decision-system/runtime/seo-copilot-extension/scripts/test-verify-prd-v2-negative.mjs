import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureFiles = [
  "verify-prd-v2.mjs",
  "README.md",
  "PRD.md",
  "PRD-seo-decision-workflow.md",
  "PRD-seo-evidence-decision-system-v2.md",
  "workbench-api.mjs",
  "popup.js",
  "references/seo-v2/research-claims.json",
  "references/seo-v2/research-claims.schema.json",
  "references/seo-v2/rules.json",
  "references/seo-v2/rules.schema.json",
  "references/seo-v2/research-source-verification.json",
  "references/seo-v2/research-source-verification.schema.json",
  "scripts/check-seo-v2-sources.mjs",
  "scripts/validate-seo-v2-schemas.py",
  "requirements-seo-v2.txt"
];

let adversarialChecks = 0;

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function makeFixture(name) {
  const fixture = mkdtempSync(resolve(tmpdir(), `seo-v2-negative-${name}-`));
  for (const relative of fixtureFiles) {
    const target = resolve(fixture, relative);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(resolve(root, relative), target);
  }
  return fixture;
}

function runVerifier(fixture) {
  return spawnSync(process.execPath, [resolve(fixture, "verify-prd-v2.mjs")], {
    cwd: fixture,
    encoding: "utf8",
    timeout: 30000
  });
}

function expectFailure(name, mutate, expectedPattern) {
  const fixture = makeFixture(name);
  try {
    mutate(fixture);
    const result = runVerifier(fixture);
    const output = `${result.stdout || ""}\n${result.stderr || ""}`;
    assert.notEqual(result.status, 0, `${name} unexpectedly passed`);
    assert.match(output, expectedPattern, `${name} failed for an unexpected reason`);
    adversarialChecks += 1;
    console.log(`PASS ${name}`);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

const claimsPath = (fixture) => resolve(fixture, "references/seo-v2/research-claims.json");
const rulesPath = (fixture) => resolve(fixture, "references/seo-v2/rules.json");
const snapshotPath = (fixture) => resolve(fixture, "references/seo-v2/research-source-verification.json");
const sha256File = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

expectFailure("impossible_claim_date", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].reviewDueAt = "2027-02-29";
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* review dates are valid/);

expectFailure("rule_outlives_source", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  doc.rules.find((rule) => rule.ruleId === "rule_query_multi_intent").reviewDueAt = "2027-07-14";
  writeJson(rulesPath(fixture), doc);
}, /FAIL rule_query_multi_intent review cannot outlive its policy or sources/);

expectFailure("missing_permission_policy", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  delete doc.defaults.permissionPolicy;
  writeJson(rulesPath(fixture), doc);
}, /FAIL permission ladder order is machine-readable/);

expectFailure("preview_writes_target", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  doc.defaults.permissionPolicy.patchPreviewMayWriteTarget = true;
  writeJson(rulesPath(fixture), doc);
}, /FAIL patch preview is side-effect free/);

expectFailure("tree_topology_drift", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  const tree = doc.treeDefinitions.find((candidate) => candidate.treeId === "demand_relevance_tree_v2");
  const oldBranch = tree.branches[0].branchId;
  tree.branches[0].branchId = "replacement_branch";
  doc.rules.filter((rule) => rule.treeId === tree.treeId && rule.branchId === oldBranch).forEach((rule) => {
    rule.branchId = "replacement_branch";
  });
  writeJson(rulesPath(fixture), doc);
}, /FAIL six-tree topology is exact/);

expectFailure("source_class_mismatch", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims.find((claim) => claim.source.sourceType === "paper").evidenceClass = "vendor_claim";
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* source type and evidence class agree/);

expectFailure("claim_accuracy_review_without_reviewer", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].accuracyReview = {
    status: "accepted",
    reviewer: null,
    reviewedAt: null,
    rationale: "Forged acceptance without an accountable reviewer."
  };
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* accuracy review is internally consistent/);

expectFailure("claim_lifecycle_does_not_follow_review", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].status = "active";
  writeJson(claimsPath(fixture), doc);
}, /FAIL research claim ledger validates against enforced offline schema subset|FAIL .* lifecycle follows its accuracy review/);

expectFailure("rule_evidence_acceptance_does_not_follow_sources", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  doc.rules[0].evidenceAcceptance = "accepted";
  doc.rules[0].independentEvidenceAuthorized = true;
  writeJson(rulesPath(fixture), doc);
}, /FAIL .* evidence acceptance follows source accuracy reviews/);

expectFailure("rule_legacy_status_does_not_mirror_specification", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  doc.rules[0].status = "under_review";
  writeJson(rulesPath(fixture), doc);
}, /FAIL .* legacy status mirrors specification status/);

expectFailure("quote_without_payload", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].statementType = "quote";
  doc.claims[0].quotedText = null;
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* quote payload matches statement type/);

expectFailure("duplicate_doi", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  const papers = doc.claims.filter((claim) => claim.source.doi);
  papers[1].source.doi = papers[0].source.doi;
  papers[1].source.url = papers[0].source.url;
  writeJson(claimsPath(fixture), doc);
}, /FAIL paper DOI values are unique/);

expectFailure("forged_source_summary", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  doc.summary.total += 100;
  writeJson(snapshotPath(fixture), doc);
}, /FAIL source verification summary is derived from results/);

expectFailure("source_url_mismatch", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  doc.results[0].url = "https://example.com/wrong-source";
  writeJson(snapshotPath(fixture), doc);
}, /FAIL source verification URLs match the current ledger/);

expectFailure("forged_doi_match", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  const claimDoc = readJson(claimsPath(fixture));
  const claim = claimDoc.claims.find((row) => row.source.doi);
  const result = doc.results.find((row) => row.claimId === claim.claimId);
  assert.ok(result, "DOI fixture row is required");
  result.doi = {
    status: "matched",
    doi: claim.source.doi,
    title: claim.source.title,
    publicationYear: 1901,
    titleSimilarity: 1,
    reasons: []
  };
  writeJson(snapshotPath(fixture), doc);
}, /FAIL .* matched DOI result is internally consistent/);

expectFailure("invalid_snapshot_datetime", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  doc.checkedAt = "2026-02-29T12:00:00.000Z";
  doc.networkConfig.mode = "network";
  const result = doc.results[0];
  result.http.status = "reachable";
  result.http.httpStatus = 200;
  result.http.finalUrl = result.url;
  writeJson(snapshotPath(fixture), doc);
}, /FAIL research source verification snapshot validates against JSON Schema|FAIL source verification checkedAt matches observation mode/);

expectFailure("false_implemented_evaluator", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  doc.rules[0].implementationStatus = "implemented";
  writeJson(rulesPath(fixture), doc);
}, /FAIL .* implemented evaluator module exists/);

expectFailure("false_implemented_claim_mapping", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].productMappings[0].implementationStatus = "implemented";
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* product mapping 1 implemented module exists/);

expectFailure("runtime_allowlist_contamination", (fixture) => {
  const path = resolve(fixture, "workbench-api.mjs");
  const source = readFileSync(path, "utf8").replace('  "verify-prd-coverage.mjs",', '  "verify-prd-v2.mjs",\n  "verify-prd-coverage.mjs",');
  writeFileSync(path, source);
}, /FAIL documentation-only V2 verifier is excluded from Workbench runtime/);

expectFailure("claim_semantic_drift", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  doc.claims[0].statement = "This forged interpretation guarantees rankings, clicks, and revenue.";
  writeJson(claimsPath(fixture), doc);
}, /FAIL source verification fingerprints match the current ledger/);

expectFailure("self_contradictory_http_observation", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  const result = doc.results.find((row) => row.http.status === "reachable");
  assert.ok(result, "reachable fixture row is required");
  result.http.httpStatus = 500;
  result.http.finalUrl = null;
  result.http.error = "connection failed";
  writeJson(snapshotPath(fixture), doc);
}, /FAIL .* HTTP observation is internally consistent|FAIL research source verification snapshot validates against/);

expectFailure("offline_mode_with_network_observations", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  doc.networkConfig.mode = "offline";
  doc.checkedAt = null;
  writeJson(snapshotPath(fixture), doc);
}, /FAIL source verification mode matches its observations|FAIL research source verification snapshot validates against/);

expectFailure("partial_network_snapshot", (fixture) => {
  const doc = readJson(snapshotPath(fixture));
  const result = doc.results[0];
  result.http = {
    status: "not_checked",
    httpStatus: null,
    finalUrl: null,
    error: null,
    responseBodySha256: null,
    responseBytesHashed: null
  };
  writeJson(snapshotPath(fixture), doc);
}, /FAIL network source verification checks every source|FAIL research source verification snapshot validates against/);

expectFailure("false_verified_existing_file_and_missing_export", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  const rule = doc.rules.find((row) => row.ruleId === "rule_canonical_cluster_context");
  assert.ok(rule, "canonical rule fixture is required");
  rule.implementationStatus = "verified";
  rule.evaluator.module = "README.md";
  rule.evaluator.function = "totallyMissingFunction";
  writeJson(rulesPath(fixture), doc);
}, /FAIL rule_canonical_cluster_context .*implementation evidence|FAIL rule_canonical_cluster_context evaluator export exists/);

expectFailure("false_verified_claim_mapping_existing_file", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  const mapping = doc.claims[0].productMappings[0];
  mapping.implementationStatus = "verified";
  mapping.module = "README.md";
  mapping.function = "totallyMissingFunction";
  mapping.implementationEvidence = {
    sourceRevision: `working-tree:${"a".repeat(64)}`,
    moduleSha256: sha256File(resolve(fixture, "README.md")),
    exportName: "totallyMissingFunction",
    verifierFile: "verify-prd-v2.mjs",
    runArtifact: "README.md",
    runId: "forged_mapping_run",
    passedAt: "2026-07-14T12:00:00.000Z",
    outputSha256: sha256File(resolve(fixture, "README.md"))
  };
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* product mapping 1 has valid implementation evidence/);

expectFailure("documentation_release_rule_cannot_claim_implemented", (fixture) => {
  const modulePath = resolve(fixture, "fixture-evaluator.mjs");
  writeFileSync(modulePath, "export function evaluateFixture() { return { status: 'pass' }; }\n");
  const doc = readJson(rulesPath(fixture));
  const rule = doc.rules.find((row) => row.ruleId === "rule_canonical_cluster_context");
  rule.implementationStatus = "implemented";
  rule.evaluator.module = "fixture-evaluator.mjs";
  rule.evaluator.function = "evaluateFixture";
  rule.implementationEvidence = {
    sourceRevision: `working-tree:${"c".repeat(64)}`,
    moduleSha256: sha256File(modulePath),
    exportName: "evaluateFixture",
    verifierFile: null,
    runArtifact: null,
    runId: null,
    passedAt: null,
    outputSha256: null
  };
  writeJson(rulesPath(fixture), doc);
}, /FAIL documentation-only release has no implemented or verified rules/);

expectFailure("documentation_release_mapping_cannot_claim_implemented", (fixture) => {
  const modulePath = resolve(fixture, "fixture-mapping.mjs");
  writeFileSync(modulePath, "export function evaluateFixtureMapping() { return { status: 'pass' }; }\n");
  const doc = readJson(claimsPath(fixture));
  const mapping = doc.claims[0].productMappings[0];
  mapping.implementationStatus = "implemented";
  mapping.module = "fixture-mapping.mjs";
  mapping.function = "evaluateFixtureMapping";
  mapping.implementationEvidence = {
    sourceRevision: `working-tree:${"d".repeat(64)}`,
    moduleSha256: sha256File(modulePath),
    exportName: "evaluateFixtureMapping",
    verifierFile: null,
    runArtifact: null,
    runId: null,
    passedAt: null,
    outputSha256: null
  };
  writeJson(claimsPath(fixture), doc);
}, /FAIL documentation-only release has no implemented or verified product mappings/);

expectFailure("p0_branch_laundering", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  const rule = doc.rules.find((row) => row.ruleId === "rule_canonical_cluster_context");
  assert.ok(rule, "canonical rule fixture is required");
  rule.treeId = "visibility_tree_v2";
  rule.branchId = "access";
  rule.evidenceClass = "official_guidance";
  rule.severityModel.maxPriority = "P0";
  rule.severityModel.blockerAllowed = true;
  rule.requiredEvidence = ["Direct production evidence"];
  writeJson(rulesPath(fixture), doc);
}, /FAIL rule_canonical_cluster_context P0 rule ID is explicitly allowlisted/);

expectFailure("orphan_claim", (fixture) => {
  const claims = readJson(claimsPath(fixture));
  const orphan = structuredClone(claims.claims[0]);
  orphan.claimId = "claim_orphan_fixture";
  orphan.source = { ...orphan.source, title: "Orphan Fixture", url: "https://example.com/orphan-fixture" };
  claims.claims.push(orphan);
  writeJson(claimsPath(fixture), claims);
}, /FAIL claim ledger has no orphan claims/);

expectFailure("stale_active_claim", (fixture) => {
  const doc = readJson(claimsPath(fixture));
  const claim = doc.claims[0];
  claim.lastReviewedAt = "2026-01-13";
  claim.reviewDueAt = "2026-07-13";
  writeJson(claimsPath(fixture), doc);
}, /FAIL .* is not stale at reference date/);

expectFailure("vendor_only_p0_block_apply", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  const rule = doc.rules.find((row) => row.ruleId === "rule_vendor_semrush_orchestration_experiment");
  assert.ok(rule, "vendor-only fixture rule is required");
  rule.evidenceClass = "vendor_claim";
  rule.severityModel.maxPriority = "P0";
  rule.severityModel.blockerAllowed = true;
  rule.automationPermission = "apply_local";
  writeJson(rulesPath(fixture), doc);
}, /FAIL rule_vendor_semrush_orchestration_experiment vendor claim cannot block or apply/);

expectFailure("branch_without_active_evaluator", (fixture) => {
  const doc = readJson(rulesPath(fixture));
  const branchRules = doc.rules.filter((row) => row.treeId === "visibility_tree_v2" && row.branchId === "index_worthiness");
  assert.ok(branchRules.length > 0, "branch rules are required");
  branchRules.forEach((rule) => {
    rule.specificationStatus = "retired";
    rule.status = "retired";
  });
  writeJson(rulesPath(fixture), doc);
}, /FAIL visibility_tree_v2:index_worthiness has at least one active rule specification/);

expectFailure("missing_source_checker_dependency", (fixture) => {
  unlinkSync(resolve(fixture, "scripts/check-seo-v2-sources.mjs"));
}, /FAIL research source network checker exists/);

expectFailure("schema_disk_drift", (fixture) => {
  unlinkSync(resolve(fixture, "references/seo-v2/rules.schema.json"));
}, /FAIL SEO rule schema exists/);

expectFailure("invalid_popup_suite_drift", (fixture) => {
  const path = resolve(fixture, "popup.js");
  const source = readFileSync(path, "utf8").replace('name: "quick", count: 8', 'name: "quick", count: 9');
  writeFileSync(path, source);
}, /FAIL documentation-only V2 verifier does not alter popup suites/);

expectFailure("unsupported_schema_keyword_is_not_silent", (fixture) => {
  const path = resolve(fixture, "references/seo-v2/research-claims.schema.json");
  const schema = readJson(path);
  schema.dependentSchemas = { schemaVersion: false };
  writeJson(path, schema);
}, /FAIL research claim schema uses only enforced keywords/);

expectFailure("forged_verified_run_artifact", (fixture) => {
  const modulePath = resolve(fixture, "fixture-evaluator.mjs");
  const verifierPath = resolve(fixture, "fixture-verifier.mjs");
  const artifactPath = resolve(fixture, "fixture-run.json");
  writeFileSync(modulePath, "export function evaluateFixture() { return { status: 'pass' }; }\n");
  writeFileSync(verifierPath, "console.log('PASS fixture');\n");
  writeFileSync(artifactPath, '{"runId":"fixture_run","ok":true}\n');
  const doc = readJson(rulesPath(fixture));
  const rule = doc.rules.find((row) => row.ruleId === "rule_canonical_cluster_context");
  rule.implementationStatus = "verified";
  rule.evaluator.module = "fixture-evaluator.mjs";
  rule.evaluator.function = "evaluateFixture";
  rule.implementationEvidence = {
    sourceRevision: `working-tree:${"b".repeat(64)}`,
    moduleSha256: sha256File(modulePath),
    exportName: "evaluateFixture",
    verifierFile: "fixture-verifier.mjs",
    runArtifact: "fixture-run.json",
    runId: "fixture_run",
    passedAt: "2026-07-14T12:00:00.000Z",
    outputSha256: "0".repeat(64)
  };
  writeJson(rulesPath(fixture), doc);
}, /FAIL rule_canonical_cluster_context has valid implementation evidence/);

console.log(`SEO V2 adversarial verifier tests: ${adversarialChecks}/${adversarialChecks} PASS`);

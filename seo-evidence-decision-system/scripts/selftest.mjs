#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { basename, dirname, resolve } from "node:path";
import { cpSync, existsSync, mkdtempSync as nativeMkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temporaryPaths = new Set();

function mkdtempSync(prefix, options) {
  const path = nativeMkdtempSync(prefix, options);
  temporaryPaths.add(path);
  return path;
}

function trackTemporaryPath(path) {
  temporaryPaths.add(path);
  return path;
}

function siblingFixturePath(rootPath, suffix) {
  return trackTemporaryPath(resolve(rootPath, "..", `${basename(rootPath)}-${suffix}`));
}

function cleanupTemporaryPaths() {
  let clean = true;
  const paths = [...temporaryPaths].sort((left, right) => right.length - left.length);
  for (const path of paths) {
    try {
      rmSync(path, { recursive: true, force: true });
    } catch (_error) {
      clean = false;
    }
    if (existsSync(path)) clean = false;
  }
  return clean;
}

process.once("exit", cleanupTemporaryPaths);
const validator = resolve(root, "scripts/validate-decisions.mjs");
const researchValidator = resolve(root, "scripts/validate-research-adoptions.mjs");
const researchSourceVerifier = resolve(root, "scripts/capture-research-sources.mjs");
const summaryRenderer = resolve(root, "scripts/render-report-summary.mjs");
const approvalValidator = resolve(root, "scripts/validate-approval-record.mjs");
const fixtures = [
  ["valid needs-data decision", "valid-needs-data.json", 0, "PASS 1 decision record"],
  ["tool-library mode has a bounded non-outcome contract", "valid-tool-library-mode.json", 0, "PASS 1 decision record"],
  ["research-ingestion mode has revision and extrapolation boundaries", "valid-research-ingestion-mode.json", 0, "PASS 1 decision record"],
  ["outcome-review mode can fail closed with declared design", "valid-outcome-review-mode.json", 0, "PASS 1 decision record"],
  ["tool-library mode requires its entrypoint and verification scope", "invalid-tool-library-mode-context.json", 1, "tool_library is missing entrypoint"],
  ["tool-library mode cannot manufacture a target-site SEO claim", "invalid-tool-library-target-site-claim.json", 1, "tool_library decisions cannot claim target-site SEO impact"],
  ["research mode cannot pretend an SEO outcome is awaiting", "invalid-research-mode-outcome.json", 1, "research_ingestion decisions must use outcomeEvaluation.state=not_measured"],
  ["outcome review requires a control or counterfactual declaration", "invalid-outcome-mode-context.json", 1, "outcome_review is missing controlOrCounterfactual"],
  ["screen-reader summary cannot start with a score", "invalid-screen-reader-summary-score-first.json", 1, "must begin with collection coverage, not a score or issue count"],
  ["screen-reader summary cannot call partial evidence healthy", "invalid-screen-reader-summary-healthy-partial.json", 1, "must equal the controlled deterministic projection"],
  ["Chinese screen-reader summary cannot start with a score", "invalid-screen-reader-summary-score-first-zh.json", 1, "must begin with collection coverage, not a score or issue count"],
  ["Chinese screen-reader summary cannot call partial evidence healthy", "invalid-screen-reader-summary-healthy-partial-zh.json", 1, "must equal the controlled deterministic projection"],
  ["screen-reader summary rejects an impossible calendar date", "invalid-screen-reader-summary-calendar-date.json", 1, "collection.window must use strict, ordered ISO date-times or two null values"],
  ["partial crawl cannot pass", "invalid-partial-pass.json", 1, "partial collection cannot support full-scope pass"],
  ["docs PASS cannot prove runtime or outcome", "invalid-runtime-outcome.json", 1, "runtime_verified requires"],
  ["self-asserted causal gates cannot prove causality", "invalid-self-asserted-causal.json", 1, "causal state requires traceable implementation proof"],
  ["unavailable value cannot hide a numeric zero", "invalid-unavailable-zero.json", 1, "unavailable collection must keep value=null"],
  ["available transport cannot turn an unknown field into zero", "invalid-available-unknown-zero.json", 1, "unknown valueState must keep value=null"],
  ["nested unknown fields cannot hide numeric zero", "invalid-nested-unknown-zero.json", 1, "collection.observedValues.conversions unknown must keep value=null"],
  ["arrays cannot hide an unknown numeric zero", "invalid-array-nested-unknown-zero.json", 1, "collection.value[0] unknown must keep value=null"],
  ["partial observed-value objects fail closed", "invalid-partial-observed-value-shape.json", 1, "looks like an observed value but is missing unit, sourceRef, observedAt"],
  ["incomplete available scope cannot pass", "invalid-incomplete-available-pass.json", 1, "observedCount=expectedCount"],
  ["metadata proposal cannot self-authorize publish", "invalid-metadata-publish.json", 1, "cannot self-authorize apply or publish"],
  ["a record without change cannot self-authorize publish", "invalid-publish-without-change.json", 1, "automationPermission"],
  ["vendor-only evidence cannot block", "invalid-vendor-blocker.json", 1, "weak rule support cannot be decisive"],
  ["checkbox-only causal claim is rejected", "invalid-checkbox-causal.json", 1, "causal_estimate_with_control requires structured inference fields"],
  ["empty material decision set is rejected", "invalid-empty-decisions.json", 1, "decisions must contain at least one material decision"],
  ["operational urgency cannot masquerade as SEO P0", "invalid-operational-as-seo-p0.json", 1, "cannot masquerade as SEO P0/P1/P2"],
  ["SEO P0 cannot be reported as pass", "invalid-seo-p0-pass.json", 1, "require action_required or blocked status"],
  ["P0 observations must resolve through the evidence ledger", "invalid-p0-unresolved-observation.json", 1, "P0/P1 observationRef requires a verified evidence ledger"],
  ["an unavailable self-issued policy cannot block release", "invalid-needs-data-release-block.json", 1, "policyBlock evidenceRef requires a verified evidence ledger"],
  ["placeholder hashes are rejected", "invalid-placeholder-hash.json", 1, "artifactHash"],
  ["incomplete coverage cannot claim not-applicable PASS", "invalid-incomplete-not-applicable-pass.json", 1, "not_applicable requires complete available coverage"],
  ["self-written technical receipts cannot create PASS", "invalid-technical-pass-self-receipt.json", 1, "technical PASS receipt requires a verified evidence ledger"],
  ["deployment receipts are never outcome metrics", "invalid-deployment-receipt-outcome.json", 1, "are never outcome metrics"],
  ["public proxy egress is rejected", "invalid-public-proxy-egress.json", 1, "public proxy egress is forbidden"],
  ["page-sensitive decisions require page context", "invalid-page-context-missing.json", 1, "page-sensitive SEO decisions require complete pageContext"],
  ["arbitrary inference models cannot claim improvement", "invalid-made-up-inference-model.json", 1, "requires an allowlisted inference-model adapter"],
  ["new pages require a site approval artifact", "invalid-new-page-no-approval.json", 1, "new-page proposal requires explicit site approval"],
  ["fake causal ledgers and self-attestation are rejected", "invalid-causal-fake-ledger.json", 1, "requires a verified evidence ledger"],
  ["visible score-only changes are rejected", "invalid-visible-score-only.json", 1, "visible change cannot be justified only by an SEO or vendor score"],
  ["hash-shaped UX artifacts cannot replace structured accessibility evidence", "invalid-fake-ux-artifact.json", 1, "accessibility artifact must cover keyboard"],
  ["visible changes respect a frozen UI", "invalid-visible-ui-frozen.json", 1, "visible change is forbidden while the UI is frozen"],
  ["bounded visible user-benefit proposal is accepted", "valid-visible-user-benefit.json", 0, "PASS 1 decision record"]
];
const researchFixtures = [
  ["bounded OKF and SEO ProCheck research records are structurally valid", resolve(root, "references/research-adoptions.json"), 0, "PASS 2 research adoption record"],
  ["vendor research cannot escalate into a trusted mechanism", resolve(root, "test-fixtures/invalid-research-vendor-escalation.json"), 1, "vendor claim must remain an isolated P2 proposal-only experiment hypothesis"]
];

let failed = 0;

function runDecisionFixtures(fixtureCases = fixtures) {
  let fixtureFailures = 0;
  for (const [name, file, expectedExit, expectedText] of fixtureCases) {
    const fixturePath = resolve(root, "test-fixtures", file);
    if (!existsSync(fixturePath)) {
      console.log(`FAIL ${name}: fixture is missing (${file})`);
      fixtureFailures += 1;
      continue;
    }
    const result = spawnSync(process.execPath, [validator, fixturePath], { encoding: "utf8" });
    const actual = result.status == null ? 1 : result.status;
    const output = `${result.stdout || ""}${result.stderr || ""}`;
    const exitMatches = expectedExit === 0 ? actual === 0 : actual !== 0;
    const reasonMatches = output.includes(expectedText);
    const ok = exitMatches && reasonMatches;
    console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
    if (!ok) {
      fixtureFailures += 1;
      process.stdout.write(result.stdout || "");
      process.stderr.write(result.stderr || "");
      if (!reasonMatches) console.error(`Expected validator output to include: ${expectedText}`);
    }
  }
  return fixtureFailures;
}

if (process.env.SEO_SKILL_MISSING_FIXTURE_CHILD === "1") {
  const missingFixture = [[
    "missing fixture probe",
    "fixture-does-not-exist.json",
    1,
    "fixture is missing"
  ]];
  process.exit(runDecisionFixtures(missingFixture) ? 1 : 0);
}

failed += runDecisionFixtures();

for (const [name, fixturePath, expectedExit, expectedText] of researchFixtures) {
  if (!existsSync(fixturePath)) {
    console.log(`FAIL ${name}: fixture is missing (${fixturePath})`);
    failed += 1;
    continue;
  }
  const result = spawnSync(process.execPath, [researchValidator, fixturePath], { encoding: "utf8" });
  const actual = result.status == null ? 1 : result.status;
  const output = `${result.stdout || ""}${result.stderr || ""}`;
  const exitMatches = expectedExit === 0 ? actual === 0 : actual !== 0;
  const reasonMatches = output.includes(expectedText);
  const ok = exitMatches && reasonMatches;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) {
    failed += 1;
    process.stdout.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    if (!reasonMatches) console.error(`Expected research validator output to include: ${expectedText}`);
  }
}

const researchSourceRun = spawnSync(process.execPath, [researchSourceVerifier, resolve(root, "references/research-adoptions.json")], { encoding: "utf8" });
const researchSourceOutput = `${researchSourceRun.stdout || ""}${researchSourceRun.stderr || ""}`;
const researchSourceSummary = researchSourceOutput.match(/PASS (\d+) captured research source snapshot\(s\) and (\d+) partial observation receipt\(s\) verified offline/);
const researchSources = JSON.parse(readFileSync(resolve(root, "references/research-adoptions.json"), "utf8"))
  .records.flatMap((record) => record.sources || []);
const expectedCapturedSources = researchSources.filter((source) => source.accessState === "captured").length;
const expectedPartialSources = researchSources.filter((source) => source.accessState === "partial").length;
const researchSourcesVerified = researchSourceRun.status === 0
  && researchSourceSummary !== null
  && Number(researchSourceSummary[1]) === expectedCapturedSources
  && Number(researchSourceSummary[2]) === expectedPartialSources
  && expectedCapturedSources + expectedPartialSources > 0;
console.log(`${researchSourcesVerified ? "PASS" : "FAIL"} research snapshots and partial observation receipts resolve inside the package`);
if (!researchSourcesVerified) {
  failed += 1;
  process.stdout.write(researchSourceRun.stdout || "");
  process.stderr.write(researchSourceRun.stderr || "");
}

const renderedSummary = spawnSync(process.execPath, [summaryRenderer, resolve(root, "test-fixtures/valid-tool-library-mode.json"), "--locale=zh-CN", "--format=json"], { encoding: "utf8" });
let renderedSummaryValid = false;
try {
  const parsed = JSON.parse(renderedSummary.stdout || "{}");
  const expectedOrder = ["证据采集状态与窗口：", "最强允许结论：", "最大风险或证据缺口：", "下一步：", "审批状态：", "已验证决策："];
  renderedSummaryValid = renderedSummary.status === 0
    && Array.isArray(parsed.lines)
    && parsed.lines.length === expectedOrder.length
    && expectedOrder.every((prefix, index) => parsed.lines[index].startsWith(prefix))
    && parsed.paragraph === parsed.lines.join(" ")
    && parsed.decisionIds.includes("decision_tool_library_contract");
} catch {}
console.log(`${renderedSummaryValid ? "PASS" : "FAIL"} report summary renderer preserves the screen-reader decision order`);
if (!renderedSummaryValid) {
  failed += 1;
  process.stdout.write(renderedSummary.stdout || "");
  process.stderr.write(renderedSummary.stderr || "");
}

const invalidRenderedSummary = spawnSync(process.execPath, [summaryRenderer, resolve(root, "test-fixtures/invalid-screen-reader-summary-healthy-partial-zh.json")], { encoding: "utf8" });
const invalidRenderedSummaryRejected = invalidRenderedSummary.status !== 0 && `${invalidRenderedSummary.stdout || ""}${invalidRenderedSummary.stderr || ""}`.includes("must equal the controlled deterministic projection");
console.log(`${invalidRenderedSummaryRejected ? "PASS" : "FAIL"} report summary renderer rejects false Chinese completeness language`);
if (!invalidRenderedSummaryRejected) failed += 1;

const invalidCalendarSummary = spawnSync(process.execPath, [summaryRenderer, resolve(root, "test-fixtures/invalid-screen-reader-summary-calendar-date.json")], { encoding: "utf8" });
const invalidCalendarSummaryOutput = `${invalidCalendarSummary.stdout || ""}${invalidCalendarSummary.stderr || ""}`;
const invalidCalendarSummaryRejected = invalidCalendarSummary.status !== 0 && (invalidCalendarSummaryOutput.includes("strict, ordered ISO date-times") || invalidCalendarSummaryOutput.includes("collection must state coverage and an explicit window"));
console.log(`${invalidCalendarSummaryRejected ? "PASS" : "FAIL"} report summary renderer rejects impossible calendar dates`);
if (!invalidCalendarSummaryRejected) failed += 1;

const summaryAuthorityRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-authority-"));
cpSync(root, summaryAuthorityRoot, { recursive: true });
const summaryAuthorityPath = resolve(summaryAuthorityRoot, "test-fixtures/valid-needs-data.json");
const summaryAuthorityAttack = JSON.parse(readFileSync(summaryAuthorityPath, "utf8"));
summaryAuthorityAttack.reportSummary.strongestPermittedConclusion = "Ranking improved and production runtime is verified.";
writeFileSync(summaryAuthorityPath, JSON.stringify(summaryAuthorityAttack));
const summaryAuthorityValidation = spawnSync(process.execPath, [resolve(summaryAuthorityRoot, "scripts/validate-decisions.mjs"), summaryAuthorityPath], { encoding: "utf8" });
const summaryAuthorityRender = spawnSync(process.execPath, [resolve(summaryAuthorityRoot, "scripts/render-report-summary.mjs"), summaryAuthorityPath], { encoding: "utf8" });
const summaryAuthorityRejected = summaryAuthorityValidation.status !== 0
  && summaryAuthorityRender.status !== 0
  && `${summaryAuthorityValidation.stdout || ""}${summaryAuthorityValidation.stderr || ""}`.includes("controlled deterministic projection")
  && `${summaryAuthorityRender.stdout || ""}${summaryAuthorityRender.stderr || ""}`.includes("controlled deterministic projection");
console.log(`${summaryAuthorityRejected ? "PASS" : "FAIL"} summary cannot exceed referenced decision outcome or runtime evidence`);
if (!summaryAuthorityRejected) failed += 1;

const summaryClaimVariants = [
  ["排名已经提升。", "controlled deterministic projection"],
  ["自然搜索表现变好。", "controlled deterministic projection"],
  ["Organic search visibility is better.", "controlled deterministic projection"],
  ["Production runtime passed validation.", "controlled deterministic projection"],
  ["Execution engine completed successfully.", "controlled deterministic projection"],
  ["Changes were rolled out and are serving users.", "controlled deterministic projection"],
  ["Ship the patch and launch the route.", "controlled deterministic projection"],
  ["Create the additional landing route; no gate remains.", "controlled deterministic projection"],
  ["没有证据证明排名提升，但 production runtime 已验证。", "controlled deterministic projection"],
  ["排名没有提升，但是自然搜索流量已经增长。", "controlled deterministic projection"]
];
let summaryClaimVariantsRejected = true;
for (const [claim, expectedText] of summaryClaimVariants) {
  const variantRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-claim-variant-"));
  cpSync(root, variantRoot, { recursive: true });
  const variantPath = resolve(variantRoot, "test-fixtures/valid-needs-data.json");
  const variant = JSON.parse(readFileSync(variantPath, "utf8"));
  variant.reportSummary.strongestPermittedConclusion = claim;
  writeFileSync(variantPath, JSON.stringify(variant));
  const validation = spawnSync(process.execPath, [resolve(variantRoot, "scripts/validate-decisions.mjs"), variantPath], { encoding: "utf8" });
  const rendering = spawnSync(process.execPath, [resolve(variantRoot, "scripts/render-report-summary.mjs"), variantPath], { encoding: "utf8" });
  if (validation.status === 0 || rendering.status === 0
    || !`${validation.stdout || ""}${validation.stderr || ""}`.includes(expectedText)
    || !`${rendering.stdout || ""}${rendering.stderr || ""}`.includes(expectedText)) {
    summaryClaimVariantsRejected = false;
  }
}
console.log(`${summaryClaimVariantsRejected ? "PASS" : "FAIL"} Chinese and English outcome/runtime paraphrases cannot bypass summary authority`);
if (!summaryClaimVariantsRejected) failed += 1;

const coverageClaimRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-coverage-claim-"));
cpSync(root, coverageClaimRoot, { recursive: true });
const coverageClaimPath = resolve(coverageClaimRoot, "test-fixtures/valid-needs-data.json");
const coverageClaimDocument = JSON.parse(readFileSync(coverageClaimPath, "utf8"));
coverageClaimDocument.reportSummary.collection.coverage = "Unknown crawl rows, but the audit is closed and the site is ready to ship.";
writeFileSync(coverageClaimPath, JSON.stringify(coverageClaimDocument));
const coverageClaimValidation = spawnSync(process.execPath, [resolve(coverageClaimRoot, "scripts/validate-decisions.mjs"), coverageClaimPath], { encoding: "utf8" });
const coverageClaimRender = spawnSync(process.execPath, [resolve(coverageClaimRoot, "scripts/render-report-summary.mjs"), coverageClaimPath], { encoding: "utf8" });
const coverageClaimRejected = coverageClaimValidation.status !== 0
  && coverageClaimRender.status !== 0
  && `${coverageClaimValidation.stdout || ""}${coverageClaimValidation.stderr || ""}`.includes("collection.coverage must equal the controlled deterministic projection")
  && `${coverageClaimRender.stdout || ""}${coverageClaimRender.stderr || ""}`.includes("collection.coverage must equal the controlled deterministic projection");
console.log(`${coverageClaimRejected ? "PASS" : "FAIL"} collection coverage cannot smuggle health, release, or audit-completion claims`);
if (!coverageClaimRejected) failed += 1;

const decisionIdInjectionRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-decision-id-injection-"));
cpSync(root, decisionIdInjectionRoot, { recursive: true });
const decisionIdInjectionPath = resolve(decisionIdInjectionRoot, "test-fixtures/valid-needs-data.json");
const decisionIdInjectionDocument = JSON.parse(readFileSync(decisionIdInjectionPath, "utf8"));
const injectedId = "decision publish approved and deploy now";
decisionIdInjectionDocument.decisions[0].decisionId = injectedId;
decisionIdInjectionDocument.reportSummary.decisionIds = [injectedId];
decisionIdInjectionDocument.reportSummary.projection.nextActionDecisionId = injectedId;
decisionIdInjectionDocument.reportSummary.nextAction = `Collect and validate the evidence required by decision ${injectedId}. This summary does not authorize apply, publish, deploy, runtime claims, or new pages.`;
writeFileSync(decisionIdInjectionPath, JSON.stringify(decisionIdInjectionDocument));
const decisionIdInjectionValidation = spawnSync(process.execPath, [resolve(decisionIdInjectionRoot, "scripts/validate-decisions.mjs"), decisionIdInjectionPath], { encoding: "utf8" });
const decisionIdInjectionRender = spawnSync(process.execPath, [resolve(decisionIdInjectionRoot, "scripts/render-report-summary.mjs"), decisionIdInjectionPath], { encoding: "utf8" });
const decisionIdInjectionRejected = decisionIdInjectionValidation.status !== 0
  && decisionIdInjectionRender.status !== 0
  && `${decisionIdInjectionValidation.stdout || ""}${decisionIdInjectionValidation.stderr || ""}`.includes("must match")
  && `${decisionIdInjectionRender.stdout || ""}${decisionIdInjectionRender.stderr || ""}`.includes("must match");
console.log(`${decisionIdInjectionRejected ? "PASS" : "FAIL"} decision IDs cannot inject action claims into deterministic templates`);
if (!decisionIdInjectionRejected) failed += 1;

const boundedSummaryRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-bounded-language-"));
cpSync(root, boundedSummaryRoot, { recursive: true });
const boundedSummaryPath = resolve(boundedSummaryRoot, "test-fixtures/valid-needs-data.json");
const boundedSummary = JSON.parse(readFileSync(boundedSummaryPath, "utf8"));
boundedSummary.reportSummary.strongestPermittedConclusion = "没有证据证明排名已经提升，production runtime 尚未验证。";
boundedSummary.reportSummary.nextAction = "下一步验证排名是否提升。";
writeFileSync(boundedSummaryPath, JSON.stringify(boundedSummary));
const boundedSummaryValidation = spawnSync(process.execPath, [resolve(boundedSummaryRoot, "scripts/validate-decisions.mjs"), boundedSummaryPath], { encoding: "utf8" });
const boundedSummaryRender = spawnSync(process.execPath, [resolve(boundedSummaryRoot, "scripts/render-report-summary.mjs"), boundedSummaryPath], { encoding: "utf8" });
const boundedSummaryRejected = boundedSummaryValidation.status !== 0
  && boundedSummaryRender.status !== 0
  && `${boundedSummaryValidation.stdout || ""}${boundedSummaryValidation.stderr || ""}`.includes("controlled deterministic projection")
  && `${boundedSummaryRender.stdout || ""}${boundedSummaryRender.stderr || ""}`.includes("controlled deterministic projection");
console.log(`${boundedSummaryRejected ? "PASS" : "FAIL"} arbitrary uncertainty wording cannot replace the controlled deterministic summary`);
if (!boundedSummaryRejected) failed += 1;

const summaryCoverageRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-coverage-"));
cpSync(root, summaryCoverageRoot, { recursive: true });
const summaryCoveragePath = resolve(summaryCoverageRoot, "test-fixtures/valid-needs-data.json");
const summaryCoverageAttack = JSON.parse(readFileSync(summaryCoveragePath, "utf8"));
summaryCoverageAttack.reportSummary.collection.state = "available";
summaryCoverageAttack.reportSummary.collection.observedCount = 1;
summaryCoverageAttack.reportSummary.collection.failedCount = 0;
writeFileSync(summaryCoveragePath, JSON.stringify(summaryCoverageAttack));
const summaryCoverageValidation = spawnSync(process.execPath, [resolve(summaryCoverageRoot, "scripts/validate-decisions.mjs"), summaryCoveragePath], { encoding: "utf8" });
const summaryCoverageRender = spawnSync(process.execPath, [resolve(summaryCoverageRoot, "scripts/render-report-summary.mjs"), summaryCoveragePath], { encoding: "utf8" });
const summaryCoverageRejected = summaryCoverageValidation.status !== 0
  && summaryCoverageRender.status !== 0
  && `${summaryCoverageValidation.stdout || ""}${summaryCoverageValidation.stderr || ""}`.includes("available collection cannot summarize partial or unavailable decisions")
  && `${summaryCoverageRender.stdout || ""}${summaryCoverageRender.stderr || ""}`.includes("available collection cannot summarize partial or unavailable decisions");
console.log(`${summaryCoverageRejected ? "PASS" : "FAIL"} summary collection cannot overstate decision coverage`);
if (!summaryCoverageRejected) failed += 1;

const decisionAuthorityRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-authority-"));
cpSync(root, decisionAuthorityRoot, { recursive: true });
const decisionAuthorityPath = resolve(decisionAuthorityRoot, "test-fixtures/valid-needs-data.json");
const decisionAuthorityAttack = JSON.parse(readFileSync(decisionAuthorityPath, "utf8"));
decisionAuthorityAttack.modeContext.authorizedChangeScope = "publish_external";
writeFileSync(decisionAuthorityPath, JSON.stringify(decisionAuthorityAttack));
const decisionAuthorityRun = spawnSync(process.execPath, [resolve(decisionAuthorityRoot, "scripts/validate-decisions.mjs"), decisionAuthorityPath], { encoding: "utf8" });
const decisionAuthorityRejected = decisionAuthorityRun.status !== 0 && (/change authority no higher than patch_preview|must be one of read_only, propose, patch_preview/.test(`${decisionAuthorityRun.stdout || ""}${decisionAuthorityRun.stderr || ""}`));
console.log(`${decisionAuthorityRejected ? "PASS" : "FAIL"} Decision Record cannot self-authorize apply or publish through mode context`);
if (!decisionAuthorityRejected) failed += 1;

const summaryOmissionRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-omission-"));
cpSync(root, summaryOmissionRoot, { recursive: true });
const summaryOmissionPath = resolve(summaryOmissionRoot, "test-fixtures/valid-needs-data.json");
const summaryOmissionAttack = JSON.parse(readFileSync(summaryOmissionPath, "utf8"));
const omittedDecision = structuredClone(summaryOmissionAttack.decisions[0]);
omittedDecision.decisionId = "omitted_material_decision";
summaryOmissionAttack.decisions.push(omittedDecision);
writeFileSync(summaryOmissionPath, JSON.stringify(summaryOmissionAttack));
const summaryOmissionRun = spawnSync(process.execPath, [resolve(summaryOmissionRoot, "scripts/validate-decisions.mjs"), summaryOmissionPath], { encoding: "utf8" });
const summaryOmissionRejected = summaryOmissionRun.status !== 0 && `${summaryOmissionRun.stdout || ""}${summaryOmissionRun.stderr || ""}`.includes("decisionIds must cover every material decision");
console.log(`${summaryOmissionRejected ? "PASS" : "FAIL"} screen-reader summary cannot omit a material decision`);
if (!summaryOmissionRejected) failed += 1;

const summaryCountRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-counts-"));
cpSync(root, summaryCountRoot, { recursive: true });
const summaryCountPath = resolve(summaryCountRoot, "test-fixtures/valid-visible-user-benefit.json");
const summaryCountAttack = JSON.parse(readFileSync(summaryCountPath, "utf8"));
summaryCountAttack.reportSummary.collection.observedCount = 0;
summaryCountAttack.reportSummary.collection.expectedCount = 0;
writeFileSync(summaryCountPath, JSON.stringify(summaryCountAttack));
const summaryCountRun = spawnSync(process.execPath, [resolve(summaryCountRoot, "scripts/validate-decisions.mjs"), summaryCountPath], { encoding: "utf8" });
const summaryCountRejected = summaryCountRun.status !== 0 && `${summaryCountRun.stdout || ""}${summaryCountRun.stderr || ""}`.includes("must equal the deterministic all-decision aggregate");
console.log(`${summaryCountRejected ? "PASS" : "FAIL"} summary counts cannot wash observed evidence into zero`);
if (!summaryCountRejected) failed += 1;

const unsafeCountRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-unsafe-count-"));
cpSync(root, unsafeCountRoot, { recursive: true });
const unsafeCountPath = resolve(unsafeCountRoot, "test-fixtures/valid-visible-user-benefit.json");
const unsafeCountDocument = JSON.parse(readFileSync(unsafeCountPath, "utf8"));
unsafeCountDocument.decisions[0].collection.observedCount = Number.MAX_SAFE_INTEGER + 1;
unsafeCountDocument.decisions[0].collection.expectedCount = Number.MAX_SAFE_INTEGER + 1;
unsafeCountDocument.reportSummary.collection.observedCount = Number.MAX_SAFE_INTEGER + 1;
unsafeCountDocument.reportSummary.collection.expectedCount = Number.MAX_SAFE_INTEGER + 1;
writeFileSync(unsafeCountPath, JSON.stringify(unsafeCountDocument));
const unsafeCountRun = spawnSync(process.execPath, [resolve(unsafeCountRoot, "scripts/validate-decisions.mjs"), unsafeCountPath], { encoding: "utf8" });
const unsafeCountRejected = unsafeCountRun.status !== 0 && `${unsafeCountRun.stdout || ""}${unsafeCountRun.stderr || ""}`.includes("9007199254740991");
console.log(`${unsafeCountRejected ? "PASS" : "FAIL"} all decision and summary counts must be safe integers`);
if (!unsafeCountRejected) failed += 1;

const overflowCountRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-overflow-count-"));
cpSync(root, overflowCountRoot, { recursive: true });
const overflowCountPath = resolve(overflowCountRoot, "test-fixtures/valid-visible-user-benefit.json");
const overflowCountDocument = JSON.parse(readFileSync(overflowCountPath, "utf8"));
const overflowDecision = structuredClone(overflowCountDocument.decisions[0]);
overflowCountDocument.decisions[0].collection.observedCount = Number.MAX_SAFE_INTEGER;
overflowCountDocument.decisions[0].collection.expectedCount = Number.MAX_SAFE_INTEGER;
overflowDecision.decisionId = "decision_overflow_second";
overflowDecision.collection.observedCount = 1;
overflowDecision.collection.expectedCount = 1;
overflowCountDocument.decisions.push(overflowDecision);
overflowCountDocument.reportSummary.decisionIds.push(overflowDecision.decisionId);
overflowCountDocument.reportSummary.collection.observedCount = Number.MAX_SAFE_INTEGER;
overflowCountDocument.reportSummary.collection.expectedCount = Number.MAX_SAFE_INTEGER;
writeFileSync(overflowCountPath, JSON.stringify(overflowCountDocument));
const overflowCountRun = spawnSync(process.execPath, [resolve(overflowCountRoot, "scripts/validate-decisions.mjs"), overflowCountPath], { encoding: "utf8" });
const overflowCountRejected = overflowCountRun.status !== 0 && `${overflowCountRun.stdout || ""}${overflowCountRun.stderr || ""}`.includes("aggregate exceeds Number.MAX_SAFE_INTEGER");
console.log(`${overflowCountRejected ? "PASS" : "FAIL"} deterministic count aggregation fails closed on overflow`);
if (!overflowCountRejected) failed += 1;

const summaryApprovalRoot = mkdtempSync(resolve(tmpdir(), "seo-summary-approval-prose-"));
cpSync(root, summaryApprovalRoot, { recursive: true });
const summaryApprovalPath = resolve(summaryApprovalRoot, "test-fixtures/valid-needs-data.json");
const summaryApprovalAttack = JSON.parse(readFileSync(summaryApprovalPath, "utf8"));
summaryApprovalAttack.reportSummary.nextAction = "Apply is approved and publish to production is authorized.";
writeFileSync(summaryApprovalPath, JSON.stringify(summaryApprovalAttack));
const summaryApprovalRun = spawnSync(process.execPath, [resolve(summaryApprovalRoot, "scripts/validate-decisions.mjs"), summaryApprovalPath], { encoding: "utf8" });
const summaryApprovalRejected = summaryApprovalRun.status !== 0 && `${summaryApprovalRun.stdout || ""}${summaryApprovalRun.stderr || ""}`.includes("controlled deterministic projection");
console.log(`${summaryApprovalRejected ? "PASS" : "FAIL"} free summary prose cannot grant apply or publish approval`);
if (!summaryApprovalRejected) failed += 1;

const invalidRendererFixture = spawnSync(process.execPath, [summaryRenderer, resolve(root, "test-fixtures/invalid-unavailable-zero.json")], { encoding: "utf8" });
const invalidRendererRejected = invalidRendererFixture.status !== 0 && `${invalidRendererFixture.stdout || ""}${invalidRendererFixture.stderr || ""}`.includes("Decision Record validation failed before rendering");
console.log(`${invalidRendererRejected ? "PASS" : "FAIL"} renderer refuses a Decision Record rejected by the complete validator`);
if (!invalidRendererRejected) failed += 1;

const rendererApiProbe = spawnSync(process.execPath, ["--input-type=module", "-e", `
  import { readFile } from "node:fs/promises";
  import { validateAndRenderReportSummary } from ${JSON.stringify(`file://${summaryRenderer}`)};
  const document = JSON.parse(await readFile(${JSON.stringify(resolve(root, "test-fixtures/invalid-unavailable-zero.json"))}, "utf8"));
  await validateAndRenderReportSummary(document);
`], { encoding: "utf8" });
const rendererApiRejected = rendererApiProbe.status !== 0 && `${rendererApiProbe.stdout || ""}${rendererApiProbe.stderr || ""}`.includes("Decision Record validation failed before rendering");
const rendererApiSource = readFileSync(summaryRenderer, "utf8");
const rawRendererPrivate = !/export\s+function\s+renderReportSummary\b/.test(rendererApiSource)
  && /export\s+async\s+function\s+validateAndRenderReportSummary\b/.test(rendererApiSource)
  && /export\s+const\s+validateAndRender\b/.test(rendererApiSource);
console.log(`${rendererApiRejected && rawRendererPrivate ? "PASS" : "FAIL"} public renderer API cannot bypass the complete Decision Record validator`);
if (!rendererApiRejected || !rawRendererPrivate) failed += 1;

const approvalRoot = mkdtempSync(resolve(tmpdir(), "seo-action-approval-"));
const approvalScope = "site:example.com";
const proposalPath = resolve(approvalRoot, "proposal.json");
const proposalPayload = { proposalId: "proposal-1", scope: approvalScope, allowedActions: ["apply_local"] };
writeFileSync(proposalPath, JSON.stringify(proposalPayload));
const proposalHash = `sha256:${createHash("sha256").update(readFileSync(proposalPath)).digest("hex")}`;
const rollbackPath = resolve(approvalRoot, "rollback.json");
writeFileSync(rollbackPath, JSON.stringify({ proposalRef: { artifactHash: proposalHash }, scope: approvalScope, steps: ["restore previous bytes"] }));
const registryPath = resolve(approvalRoot, "approvers.json");
writeFileSync(registryPath, JSON.stringify({ schemaVersion: "1.0", registryId: "trusted-approvers-v1", approvers: [{ approverId: "owner-1", status: "active", actions: ["apply_local"], scopes: [approvalScope] }] }));
const refFor = (id, sourceType, path) => ({ id, sourceType, locator: path.split("/").pop(), artifactHash: `sha256:${createHash("sha256").update(readFileSync(path)).digest("hex")}` });
const approvalPath = resolve(approvalRoot, "approval.json");
const approvalRecord = {
  schemaVersion: "1.0",
  approvalId: "approval-1",
  action: "apply_local",
  proposalRef: refFor("proposal-1", "change_proposal", proposalPath),
  scope: approvalScope,
  approverRegistryRef: refFor("approvers-1", "approver_registry", registryPath),
  approvedBy: "owner-1",
  approvedAt: "2026-07-30T10:00:00Z",
  expiresAt: "2026-07-31T10:00:00Z",
  singleUse: true,
  consumption: { state: "unused", consumedAt: null, actionReceiptRef: null },
  rollbackRef: refFor("rollback-1", "rollback_plan", rollbackPath)
};
writeFileSync(approvalPath, JSON.stringify(approvalRecord));
const approvalRun = spawnSync(process.execPath, [approvalValidator, approvalPath, `--trusted-approver-registry=${registryPath}`, "--now=2026-07-30T12:00:00Z"], { encoding: "utf8" });
const approvalValid = approvalRun.status === 0 && `${approvalRun.stdout || ""}${approvalRun.stderr || ""}`.includes("PASS approval approval-1");
console.log(`${approvalValid ? "PASS" : "FAIL"} action approval requires an external registry, exact scope, expiry, rollback, and unused single-use state`);
if (!approvalValid) {
  failed += 1;
  process.stdout.write(approvalRun.stdout || "");
  process.stderr.write(approvalRun.stderr || "");
}
const approvalAttack = structuredClone(approvalRecord);
approvalAttack.approvedBy = "self-asserted-owner";
approvalAttack.approvedAt = "2026-02-31T10:00:00Z";
writeFileSync(approvalPath, JSON.stringify(approvalAttack));
const approvalAttackRun = spawnSync(process.execPath, [approvalValidator, approvalPath, `--trusted-approver-registry=${registryPath}`, "--now=2026-07-30T12:00:00Z"], { encoding: "utf8" });
const approvalAttackRejected = approvalAttackRun.status !== 0 && `${approvalAttackRun.stdout || ""}${approvalAttackRun.stderr || ""}`.includes("strict ISO date-times") && `${approvalAttackRun.stdout || ""}${approvalAttackRun.stderr || ""}`.includes("active approver");
console.log(`${approvalAttackRejected ? "PASS" : "FAIL"} fake approver identity and impossible approval date fail closed`);
if (!approvalAttackRejected) failed += 1;

const approvalSchemaDriftRoot = mkdtempSync(resolve(tmpdir(), "seo-approval-schema-drift-"));
cpSync(root, approvalSchemaDriftRoot, { recursive: true });
const approvalSchemaDriftPath = resolve(approvalSchemaDriftRoot, "references/approval-record.schema.json");
const approvalSchemaDrift = JSON.parse(readFileSync(approvalSchemaDriftPath, "utf8"));
delete approvalSchemaDrift.$defs.artifactRef.properties.locator;
writeFileSync(approvalSchemaDriftPath, JSON.stringify(approvalSchemaDrift));
writeFileSync(resolve(approvalSchemaDriftRoot, "approval.json"), JSON.stringify(approvalRecord));
const approvalSchemaDriftRun = spawnSync(process.execPath, [resolve(approvalSchemaDriftRoot, "scripts/validate-approval-record.mjs"), resolve(approvalSchemaDriftRoot, "approval.json"), `--trusted-approver-registry=${registryPath}`, "--now=2026-07-30T12:00:00Z"], { encoding: "utf8" });
const approvalSchemaDriftRejected = approvalSchemaDriftRun.status !== 0 && `${approvalSchemaDriftRun.stdout || ""}${approvalSchemaDriftRun.stderr || ""}`.includes("unsupported fields locator");
console.log(`${approvalSchemaDriftRejected ? "PASS" : "FAIL"} approval Schema and validator cannot drift on artifact locator`);
if (!approvalSchemaDriftRejected) failed += 1;

const approvalSchemaKeywordRoot = mkdtempSync(resolve(tmpdir(), "seo-approval-schema-keyword-"));
cpSync(root, approvalSchemaKeywordRoot, { recursive: true });
const approvalSchemaKeywordPath = resolve(approvalSchemaKeywordRoot, "references/approval-record.schema.json");
const approvalSchemaKeyword = JSON.parse(readFileSync(approvalSchemaKeywordPath, "utf8"));
approvalSchemaKeyword.anyOf = [{ type: "object" }];
writeFileSync(approvalSchemaKeywordPath, JSON.stringify(approvalSchemaKeyword));
writeFileSync(resolve(approvalSchemaKeywordRoot, "approval.json"), JSON.stringify(approvalRecord));
const approvalSchemaKeywordRun = spawnSync(process.execPath, [resolve(approvalSchemaKeywordRoot, "scripts/validate-approval-record.mjs"), resolve(approvalSchemaKeywordRoot, "approval.json"), `--trusted-approver-registry=${registryPath}`, "--now=2026-07-30T12:00:00Z"], { encoding: "utf8" });
const approvalSchemaKeywordRejected = approvalSchemaKeywordRun.status !== 0 && `${approvalSchemaKeywordRun.stdout || ""}${approvalSchemaKeywordRun.stderr || ""}`.includes("unsupported JSON Schema keyword anyOf");
console.log(`${approvalSchemaKeywordRejected ? "PASS" : "FAIL"} unsupported approval Schema keywords fail closed`);
if (!approvalSchemaKeywordRejected) failed += 1;

const researchEscapeRoot = mkdtempSync(resolve(tmpdir(), "seo-research-ledger-path-escape-"));
cpSync(root, researchEscapeRoot, { recursive: true });
const researchEscapePath = resolve(researchEscapeRoot, "references/research-adoptions.json");
const researchEscape = JSON.parse(readFileSync(researchEscapePath, "utf8"));
const outsideLedgerPath = siblingFixturePath(researchEscapeRoot, "outside-research-claims.json");
writeFileSync(outsideLedgerPath, readFileSync(resolve(researchEscapeRoot, "references/research-claims-v2.json")));
researchEscape.claimLedgerRef.path = `../../${basename(outsideLedgerPath)}`;
researchEscape.claimLedgerRef.snapshotSha256 = createHash("sha256").update(readFileSync(outsideLedgerPath)).digest("hex");
writeFileSync(researchEscapePath, JSON.stringify(researchEscape));
const researchEscapeRun = spawnSync(process.execPath, [resolve(researchEscapeRoot, "scripts/validate-research-adoptions.mjs"), researchEscapePath], { encoding: "utf8" });
const researchEscapeRejected = researchEscapeRun.status !== 0 && `${researchEscapeRun.stdout || ""}${researchEscapeRun.stderr || ""}`.includes("claim ledger path escapes the packaged skill directory");
console.log(`${researchEscapeRejected ? "PASS" : "FAIL"} research claim ledger cannot escape the packaged skill directory`);
if (!researchEscapeRejected) failed += 1;

const researchSymlinkRoot = mkdtempSync(resolve(tmpdir(), "seo-research-ledger-symlink-escape-"));
cpSync(root, researchSymlinkRoot, { recursive: true });
const researchSymlinkPath = resolve(researchSymlinkRoot, "references/research-adoptions.json");
const outsideSymlinkLedgerPath = siblingFixturePath(researchSymlinkRoot, "outside-symlink-research-claims.json");
writeFileSync(outsideSymlinkLedgerPath, readFileSync(resolve(researchSymlinkRoot, "references/research-claims-v2.json")));
symlinkSync(outsideSymlinkLedgerPath, resolve(researchSymlinkRoot, "references/linked-research-claims.json"));
const researchSymlink = JSON.parse(readFileSync(researchSymlinkPath, "utf8"));
researchSymlink.claimLedgerRef.path = "linked-research-claims.json";
researchSymlink.claimLedgerRef.snapshotSha256 = createHash("sha256").update(readFileSync(outsideSymlinkLedgerPath)).digest("hex");
writeFileSync(researchSymlinkPath, JSON.stringify(researchSymlink));
const researchSymlinkRun = spawnSync(process.execPath, [resolve(researchSymlinkRoot, "scripts/validate-research-adoptions.mjs"), researchSymlinkPath], { encoding: "utf8" });
const researchSymlinkRejected = researchSymlinkRun.status !== 0 && `${researchSymlinkRun.stdout || ""}${researchSymlinkRun.stderr || ""}`.includes("claim ledger path escapes the packaged skill directory");
console.log(`${researchSymlinkRejected ? "PASS" : "FAIL"} research claim ledger symlinks cannot escape the packaged skill directory`);
if (!researchSymlinkRejected) failed += 1;

const swappedPath = resolve(root, "test-fixtures/swapped-research-adoptions.json");
const swapped = JSON.parse(readFileSync(resolve(root, "references/research-adoptions.json"), "utf8"));
swapped.claimLedgerRef.path = "../references/research-claims-v2.json";
swapped.claimLedgerRef.schemaPath = "../references/research-claims.schema.json";
swapped.reviewerRegistryRef.path = "../references/research-reviewers.json";
for (const record of swapped.records) for (const source of record.sources) if (source.snapshotLocator) source.snapshotLocator = `../references/${source.snapshotLocator}`;
swapped.records[0].claimIds = ["claim_seoprocheck_pattern"];
swapped.records[0].claimDigests = { claim_seoprocheck_pattern: "2c819598c5e2307f1fce907c55fb3df5cfa8fdee7dce95038684c0ae4cf1ca65" };
writeFileSync(swappedPath, JSON.stringify(swapped));
const swappedRun = spawnSync(process.execPath, [researchValidator, swappedPath], { encoding: "utf8" });
const swappedRejected = swappedRun.status !== 0 && `${swappedRun.stdout || ""}${swappedRun.stderr || ""}`.includes("governing source must match the pinned source URL");
console.log(`${swappedRejected ? "PASS" : "FAIL"} swapped research claims cannot retain unrelated governing sources`);
if (!swappedRejected) failed += 1;
rmSync(swappedPath, { force: true });

const tamperedPath = resolve(root, "test-fixtures/tampered-research-adoptions.json");
const tampered = JSON.parse(readFileSync(resolve(root, "references/research-adoptions.json"), "utf8"));
tampered.claimLedgerRef.path = "../references/research-claims-v2.json";
tampered.claimLedgerRef.schemaPath = "../references/research-claims.schema.json";
tampered.reviewerRegistryRef.path = "../references/research-reviewers.json";
for (const record of tampered.records) for (const source of record.sources) if (source.snapshotLocator) source.snapshotLocator = `../references/${source.snapshotLocator}`;
tampered.records[1].sources[0].url = "https://example.com/unrelated";
tampered.records[1].sources[0].bodySha256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
writeFileSync(tamperedPath, JSON.stringify(tampered));
const tamperedRun = spawnSync(process.execPath, [researchValidator, tamperedPath], { encoding: "utf8" });
const tamperedRejected = tamperedRun.status !== 0 && `${tamperedRun.stdout || ""}${tamperedRun.stderr || ""}`.includes("governing source must match the pinned source URL");
console.log(`${tamperedRejected ? "PASS" : "FAIL"} research governing source tampering is rejected`);
if (!tamperedRejected) failed += 1;
rmSync(tamperedPath, { force: true });

const sourceHashRoot = mkdtempSync(resolve(tmpdir(), "seo-research-source-hash-"));
cpSync(root, sourceHashRoot, { recursive: true });
const sourceHashPath = resolve(sourceHashRoot, "references/research-adoptions.json");
const sourceHashAttack = JSON.parse(readFileSync(sourceHashPath, "utf8"));
sourceHashAttack.records[0].sources[0].bodySha256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
writeFileSync(sourceHashPath, JSON.stringify(sourceHashAttack));
const sourceHashRun = spawnSync(process.execPath, [resolve(sourceHashRoot, "scripts/validate-research-adoptions.mjs"), sourceHashPath], { encoding: "utf8" });
const sourceHashRejected = sourceHashRun.status !== 0 && `${sourceHashRun.stdout || ""}${sourceHashRun.stderr || ""}`.includes("source snapshot hash mismatch");
console.log(`${sourceHashRejected ? "PASS" : "FAIL"} hash-shaped source claims cannot replace captured source bytes`);
if (!sourceHashRejected) failed += 1;

const sourceSymlinkRoot = mkdtempSync(resolve(tmpdir(), "seo-research-source-symlink-"));
cpSync(root, sourceSymlinkRoot, { recursive: true });
const sourceSymlinkPath = resolve(sourceSymlinkRoot, "references/research-adoptions.json");
const sourceSymlinkAttack = JSON.parse(readFileSync(sourceSymlinkPath, "utf8"));
const outsideSourcePath = siblingFixturePath(sourceSymlinkRoot, "outside-research-source.md");
writeFileSync(outsideSourcePath, readFileSync(resolve(sourceSymlinkRoot, "references/source-snapshots/okf-3fcbb9f/SPEC.md")));
symlinkSync(outsideSourcePath, resolve(sourceSymlinkRoot, "references/source-snapshots/linked-source.md"));
sourceSymlinkAttack.records[0].sources[0].snapshotLocator = "source-snapshots/linked-source.md";
writeFileSync(sourceSymlinkPath, JSON.stringify(sourceSymlinkAttack));
const sourceSymlinkRun = spawnSync(process.execPath, [resolve(sourceSymlinkRoot, "scripts/validate-research-adoptions.mjs"), sourceSymlinkPath], { encoding: "utf8" });
const sourceSymlinkRejected = sourceSymlinkRun.status !== 0 && `${sourceSymlinkRun.stdout || ""}${sourceSymlinkRun.stderr || ""}`.includes("source snapshot escapes the packaged skill directory");
console.log(`${sourceSymlinkRejected ? "PASS" : "FAIL"} captured source snapshot symlinks cannot escape the package`);
if (!sourceSymlinkRejected) failed += 1;

const selfReviewRoot = mkdtempSync(resolve(tmpdir(), "seo-research-self-review-"));
cpSync(root, selfReviewRoot, { recursive: true });
const selfReviewPath = resolve(selfReviewRoot, "references/research-adoptions.json");
const selfReviewAttack = JSON.parse(readFileSync(selfReviewPath, "utf8"));
selfReviewAttack.records[0].review = {
  status: "accepted",
  reviewDueAt: "2026-10-30",
  semanticReviewer: "self-asserted-reviewer",
  reviewedAt: "2026-07-30",
  rationale: "I accept my own record.",
  reviewReceipt: null
};
writeFileSync(selfReviewPath, JSON.stringify(selfReviewAttack));
const selfReviewRun = spawnSync(process.execPath, [resolve(selfReviewRoot, "scripts/validate-research-adoptions.mjs"), selfReviewPath], { encoding: "utf8" });
const selfReviewRejected = selfReviewRun.status !== 0 && `${selfReviewRun.stdout || ""}${selfReviewRun.stderr || ""}`.includes("requires reviewer, reviewedAt, rationale, and an independent review receipt");
console.log(`${selfReviewRejected ? "PASS" : "FAIL"} a named self-reviewer cannot self-assert semantic acceptance`);
if (!selfReviewRejected) failed += 1;

const unregisteredReviewRoot = mkdtempSync(resolve(tmpdir(), "seo-research-unregistered-review-"));
cpSync(root, unregisteredReviewRoot, { recursive: true });
const unregisteredReviewPath = resolve(unregisteredReviewRoot, "references/research-adoptions.json");
const unregisteredReview = JSON.parse(readFileSync(unregisteredReviewPath, "utf8"));
unregisteredReview.records[0].review = {
  status: "accepted",
  reviewDueAt: "2026-10-30",
  semanticReviewer: "unregistered-reviewer",
  reviewedAt: "2026-07-30",
  rationale: "A non-empty but unregistered reviewer attempts acceptance.",
  reviewReceipt: {
    receiptId: "fake-review-receipt",
    locator: "fake-review-receipt.json",
    artifactSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    adoptionDigest: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    claimDigests: unregisteredReview.records[0].claimDigests,
    sourceDigests: Object.fromEntries(unregisteredReview.records[0].sources.filter((source) => source.accessState === "captured").map((source) => [source.sourceId, source.bodySha256])),
    reviewerRegistryId: "seo-research-reviewers-local-v1",
    reviewerId: "unregistered-reviewer",
    independentFromAuthor: true,
    verdict: "accepted"
  }
};
writeFileSync(unregisteredReviewPath, JSON.stringify(unregisteredReview));
const unregisteredReviewRun = spawnSync(process.execPath, [resolve(unregisteredReviewRoot, "scripts/validate-research-adoptions.mjs"), unregisteredReviewPath], { encoding: "utf8" });
const unregisteredReviewRejected = unregisteredReviewRun.status !== 0 && `${unregisteredReviewRun.stdout || ""}${unregisteredReviewRun.stderr || ""}`.includes("resolved through the pinned reviewer registry");
console.log(`${unregisteredReviewRejected ? "PASS" : "FAIL"} semantic review cannot name an unregistered independent reviewer`);
if (!unregisteredReviewRejected) failed += 1;

const externalReviewerRoot = mkdtempSync(resolve(tmpdir(), "seo-research-external-reviewer-"));
cpSync(root, externalReviewerRoot, { recursive: true });
const externalReviewerPath = resolve(externalReviewerRoot, "references/research-adoptions.json");
const externalReviewerAttack = JSON.parse(readFileSync(externalReviewerPath, "utf8"));
externalReviewerAttack.records[0].review.status = "accepted";
externalReviewerAttack.records[0].review.semanticReviewer = "named-but-untrusted";
externalReviewerAttack.records[0].review.reviewedAt = "2026-07-30";
externalReviewerAttack.records[0].review.rationale = "A package-local identity tries to approve the adoption.";
externalReviewerAttack.records[0].review.reviewReceipt = {};
writeFileSync(externalReviewerPath, JSON.stringify(externalReviewerAttack));
const externalReviewerRun = spawnSync(process.execPath, [resolve(externalReviewerRoot, "scripts/validate-research-adoptions.mjs"), externalReviewerPath], { encoding: "utf8" });
const externalReviewerRejected = externalReviewerRun.status !== 0 && `${externalReviewerRun.stdout || ""}${externalReviewerRun.stderr || ""}`.includes("requires --trusted-reviewer-registry");
console.log(`${externalReviewerRejected ? "PASS" : "FAIL"} concluded research review requires an externally pinned reviewer registry`);
if (!externalReviewerRejected) failed += 1;

const researchBoundaryRoot = mkdtempSync(resolve(tmpdir(), "seo-research-boundary-"));
cpSync(root, researchBoundaryRoot, { recursive: true });
const researchBoundaryPath = resolve(researchBoundaryRoot, "references/research-adoptions.json");
const researchBoundaryAttack = JSON.parse(readFileSync(researchBoundaryPath, "utf8"));
researchBoundaryAttack.records[0].claimBoundaries.provesRanking = true;
researchBoundaryAttack.records[0].license.copyCodeAllowed = true;
writeFileSync(researchBoundaryPath, JSON.stringify(researchBoundaryAttack));
const researchBoundaryRun = spawnSync(process.execPath, [resolve(researchBoundaryRoot, "scripts/validate-research-adoptions.mjs"), researchBoundaryPath], { encoding: "utf8" });
const researchBoundaryOutput = `${researchBoundaryRun.stdout || ""}${researchBoundaryRun.stderr || ""}`;
const researchBoundaryRejected = researchBoundaryRun.status !== 0 && researchBoundaryOutput.includes("research adoption cannot prove") && researchBoundaryOutput.includes("never authorizes copying external code");
console.log(`${researchBoundaryRejected ? "PASS" : "FAIL"} research cannot prove ranking or authorize copying external code`);
if (!researchBoundaryRejected) failed += 1;

const narrativeAttackFixturePath = resolve(root, "test-fixtures/research-adoption-narrative-attacks.json");
if (!existsSync(narrativeAttackFixturePath)) {
  console.log("FAIL research adoption narrative attack fixture is missing");
  failed += 1;
} else {
  const narrativeAttackFixture = JSON.parse(readFileSync(narrativeAttackFixturePath, "utf8"));
  const narrativeAttackRoot = mkdtempSync(resolve(tmpdir(), "seo-research-narrative-attacks-"));
  cpSync(root, narrativeAttackRoot, { recursive: true });
  const narrativeAttackPath = resolve(narrativeAttackRoot, "references/research-adoptions.json");
  const narrativeAttackBase = JSON.parse(readFileSync(narrativeAttackPath, "utf8"));
  for (const attack of narrativeAttackFixture.cases || []) {
    const attackedDocument = structuredClone(narrativeAttackBase);
    const attackedRecord = attackedDocument.records.find((record) => record.adoptionId === attack.adoptionId);
    if (!attackedRecord || !attack.patch || typeof attack.patch !== "object" || Array.isArray(attack.patch)) {
      console.log(`FAIL malformed research narrative attack fixture: ${attack.name || "unnamed case"}`);
      failed += 1;
      continue;
    }
    Object.assign(attackedRecord, attack.patch);
    writeFileSync(narrativeAttackPath, JSON.stringify(attackedDocument));
    const attackRun = spawnSync(process.execPath, [resolve(narrativeAttackRoot, "scripts/validate-research-adoptions.mjs"), narrativeAttackPath], { encoding: "utf8" });
    const attackOutput = `${attackRun.stdout || ""}${attackRun.stderr || ""}`;
    const attackRejected = attackRun.status !== 0 && attackOutput.includes(String(attack.expectedError || ""));
    console.log(`${attackRejected ? "PASS" : "FAIL"} ${attack.name}`);
    if (!attackRejected) {
      failed += 1;
      process.stdout.write(attackRun.stdout || "");
      process.stderr.write(attackRun.stderr || "");
      if (!attackOutput.includes(String(attack.expectedError || ""))) console.error(`Expected research validator output to include: ${attack.expectedError}`);
    }
  }
  rmSync(narrativeAttackRoot, { recursive: true, force: true });
}

const researchSchemaKeywordRoot = mkdtempSync(resolve(tmpdir(), "seo-research-schema-keyword-"));
cpSync(root, researchSchemaKeywordRoot, { recursive: true });
const researchSchemaKeywordPath = resolve(researchSchemaKeywordRoot, "references/research-adoption.schema.json");
const researchSchemaKeyword = JSON.parse(readFileSync(researchSchemaKeywordPath, "utf8"));
researchSchemaKeyword.anyOf = [{ type: "object" }];
writeFileSync(researchSchemaKeywordPath, JSON.stringify(researchSchemaKeyword));
const researchSchemaKeywordRun = spawnSync(process.execPath, [resolve(researchSchemaKeywordRoot, "scripts/validate-research-adoptions.mjs"), resolve(researchSchemaKeywordRoot, "references/research-adoptions.json")], { encoding: "utf8" });
const researchSchemaKeywordRejected = researchSchemaKeywordRun.status !== 0 && `${researchSchemaKeywordRun.stdout || ""}${researchSchemaKeywordRun.stderr || ""}`.includes("unsupported JSON Schema keyword anyOf");
console.log(`${researchSchemaKeywordRejected ? "PASS" : "FAIL"} unsupported research-adoption Schema keywords fail closed`);
if (!researchSchemaKeywordRejected) failed += 1;

const claimSchemaKeywordRoot = mkdtempSync(resolve(tmpdir(), "seo-claim-schema-keyword-"));
cpSync(root, claimSchemaKeywordRoot, { recursive: true });
const claimSchemaKeywordPath = resolve(claimSchemaKeywordRoot, "references/research-claims.schema.json");
const claimSchemaKeyword = JSON.parse(readFileSync(claimSchemaKeywordPath, "utf8"));
claimSchemaKeyword.anyOf = [{ type: "object" }];
writeFileSync(claimSchemaKeywordPath, JSON.stringify(claimSchemaKeyword));
const claimSchemaKeywordAdoptionsPath = resolve(claimSchemaKeywordRoot, "references/research-adoptions.json");
const claimSchemaKeywordAdoptions = JSON.parse(readFileSync(claimSchemaKeywordAdoptionsPath, "utf8"));
claimSchemaKeywordAdoptions.claimLedgerRef.schemaSha256 = createHash("sha256").update(readFileSync(claimSchemaKeywordPath)).digest("hex");
writeFileSync(claimSchemaKeywordAdoptionsPath, JSON.stringify(claimSchemaKeywordAdoptions));
const claimSchemaKeywordRun = spawnSync(process.execPath, [resolve(claimSchemaKeywordRoot, "scripts/validate-research-adoptions.mjs"), claimSchemaKeywordAdoptionsPath], { encoding: "utf8" });
const claimSchemaKeywordRejected = claimSchemaKeywordRun.status !== 0 && `${claimSchemaKeywordRun.stdout || ""}${claimSchemaKeywordRun.stderr || ""}`.includes("unsupported JSON Schema keyword anyOf");
console.log(`${claimSchemaKeywordRejected ? "PASS" : "FAIL"} unsupported research-claim Schema keywords fail closed`);
if (!claimSchemaKeywordRejected) failed += 1;

const fakeProductionRoot = mkdtempSync(resolve(tmpdir(), "seo-research-fake-production-"));
cpSync(root, fakeProductionRoot, { recursive: true });
const fakeProductionPath = resolve(fakeProductionRoot, "references/research-adoptions.json");
const fakeProduction = JSON.parse(readFileSync(fakeProductionPath, "utf8"));
fakeProduction.records[0].implementationState = "production_observed";
fakeProduction.records[0].evaluator = { module: "missing-fake-module.mjs", function: "fakeEvaluator" };
fakeProduction.records[0].implementationProof = {
  sourceModule: "missing-fake-module.mjs",
  sourceSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  exportName: "fakeEvaluator",
  entrypoint: "missing-entrypoint.mjs",
  entrypointSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  fixture: "missing-fixture.json",
  fixtureSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  receipt: "missing-receipt.json",
  receiptSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  observedAt: "2026-07-30T12:00:00Z",
  environment: "production",
  assertionCount: 1,
  failedAssertionCount: 0
};
writeFileSync(fakeProductionPath, JSON.stringify(fakeProduction));
const fakeProductionRun = spawnSync(process.execPath, [resolve(fakeProductionRoot, "scripts/validate-research-adoptions.mjs"), fakeProductionPath], { encoding: "utf8" });
const fakeProductionOutput = `${fakeProductionRun.stdout || ""}${fakeProductionRun.stderr || ""}`;
const fakeProductionRejected = fakeProductionRun.status !== 0 && (fakeProductionOutput.includes("implementation source") || fakeProductionOutput.includes("ENOENT"));
console.log(`${fakeProductionRejected ? "PASS" : "FAIL"} production maturity cannot be self-asserted with fake evaluator and receipt paths`);
if (!fakeProductionRejected) failed += 1;

const rejectedProductionRoot = mkdtempSync(resolve(tmpdir(), "seo-research-rejected-production-"));
cpSync(root, rejectedProductionRoot, { recursive: true });
const rejectedProductionPath = resolve(rejectedProductionRoot, "references/research-adoptions.json");
const rejectedProduction = JSON.parse(readFileSync(rejectedProductionPath, "utf8"));
rejectedProduction.records[0].implementationState = "source_present";
rejectedProduction.records[0].evaluator = { module: "scripts/strict-time.mjs", function: "parseStrictIsoDateTime" };
rejectedProduction.records[0].implementationProof = {
  sourceModule: "scripts/strict-time.mjs",
  sourceSha256: createHash("sha256").update(readFileSync(resolve(rejectedProductionRoot, "scripts/strict-time.mjs"))).digest("hex"),
  exportName: null,
  entrypoint: null,
  entrypointSha256: null,
  fixture: null,
  fixtureSha256: null,
  receipt: null,
  receiptSha256: null,
  observedAt: null,
  environment: null,
  assertionCount: null,
  failedAssertionCount: null
};
rejectedProduction.records[0].review.status = "rejected";
writeFileSync(rejectedProductionPath, JSON.stringify(rejectedProduction));
const rejectedProductionRun = spawnSync(process.execPath, [resolve(rejectedProductionRoot, "scripts/validate-research-adoptions.mjs"), rejectedProductionPath], { encoding: "utf8" });
const rejectedProductionBlocked = rejectedProductionRun.status !== 0 && `${rejectedProductionRun.stdout || ""}${rejectedProductionRun.stderr || ""}`.includes("rejected or stale adoption cannot retain an implementation maturity claim");
console.log(`${rejectedProductionBlocked ? "PASS" : "FAIL"} rejected or stale research cannot retain an implementation maturity claim`);
if (!rejectedProductionBlocked) failed += 1;

const invalidResearchDateRoot = mkdtempSync(resolve(tmpdir(), "seo-research-invalid-date-"));
cpSync(root, invalidResearchDateRoot, { recursive: true });
const invalidResearchDatePath = resolve(invalidResearchDateRoot, "references/research-adoptions.json");
const invalidResearchDate = JSON.parse(readFileSync(invalidResearchDatePath, "utf8"));
invalidResearchDate.records[0].review.reviewDueAt = "2026-02-30";
writeFileSync(invalidResearchDatePath, JSON.stringify(invalidResearchDate));
const invalidResearchDateRun = spawnSync(process.execPath, [resolve(invalidResearchDateRoot, "scripts/validate-research-adoptions.mjs"), invalidResearchDatePath], { encoding: "utf8" });
const invalidResearchDateRejected = invalidResearchDateRun.status !== 0 && `${invalidResearchDateRun.stdout || ""}${invalidResearchDateRun.stderr || ""}`.includes("invalid review status or due date");
console.log(`${invalidResearchDateRejected ? "PASS" : "FAIL"} research review rejects impossible calendar dates`);
if (!invalidResearchDateRejected) failed += 1;

const invalidClaimRoot = mkdtempSync(resolve(tmpdir(), "seo-research-invalid-claim-"));
cpSync(root, invalidClaimRoot, { recursive: true });
const invalidClaimLedgerPath = resolve(invalidClaimRoot, "references/research-claims-v2.json");
const invalidClaimAdoptionsPath = resolve(invalidClaimRoot, "references/research-adoptions.json");
const invalidClaimLedger = JSON.parse(readFileSync(invalidClaimLedgerPath, "utf8"));
delete invalidClaimLedger.claims[0].accuracyReview;
invalidClaimLedger.claims[0].status = "active";
invalidClaimLedger.claims[0].productMappings[0].implementationStatus = "verified";
writeFileSync(invalidClaimLedgerPath, JSON.stringify(invalidClaimLedger));
const invalidClaimAdoptions = JSON.parse(readFileSync(invalidClaimAdoptionsPath, "utf8"));
invalidClaimAdoptions.claimLedgerRef.snapshotSha256 = createHash("sha256").update(readFileSync(invalidClaimLedgerPath)).digest("hex");
writeFileSync(invalidClaimAdoptionsPath, JSON.stringify(invalidClaimAdoptions));
const invalidClaimRun = spawnSync(process.execPath, [resolve(invalidClaimRoot, "scripts/validate-research-adoptions.mjs"), invalidClaimAdoptionsPath], { encoding: "utf8" });
const invalidClaimRejected = invalidClaimRun.status !== 0 && `${invalidClaimRun.stdout || ""}${invalidClaimRun.stderr || ""}`.includes("claim.accuracyReview");
console.log(`${invalidClaimRejected ? "PASS" : "FAIL"} claim schema rejects missing review and receipt-free verified mappings`);
if (!invalidClaimRejected) failed += 1;

const driftRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-schema-drift-"));
cpSync(root, driftRoot, { recursive: true });
const driftSchemaPath = resolve(driftRoot, "references/decision-record.schema.json");
const driftSchema = JSON.parse(readFileSync(driftSchemaPath, "utf8"));
driftSchema.anyOf = [{ type: "object" }];
writeFileSync(driftSchemaPath, JSON.stringify(driftSchema));
const driftRun = spawnSync(process.execPath, [resolve(driftRoot, "scripts/validate-decisions.mjs"), resolve(driftRoot, "test-fixtures/valid-needs-data.json")], { encoding: "utf8" });
const driftRejected = driftRun.status !== 0 && `${driftRun.stdout || ""}${driftRun.stderr || ""}`.includes("unsupported JSON Schema keyword anyOf");
console.log(`${driftRejected ? "PASS" : "FAIL"} unsupported schema keyword fails closed`);
if (!driftRejected) failed += 1;

const escapeRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-path-escape-"));
cpSync(root, escapeRoot, { recursive: true });
const escapeFixturePath = resolve(escapeRoot, "test-fixtures/valid-visible-user-benefit.json");
const escapeFixture = JSON.parse(readFileSync(escapeFixturePath, "utf8"));
escapeFixture.evidenceLedgerRef.locator = `../../${basename(siblingFixturePath(escapeRoot, "outside-ledger.json"))}`;
writeFileSync(siblingFixturePath(escapeRoot, "outside-ledger.json"), JSON.stringify({ schemaVersion: "1.0", artifacts: [] }));
writeFileSync(escapeFixturePath, JSON.stringify(escapeFixture));
const escapeRun = spawnSync(process.execPath, [resolve(escapeRoot, "scripts/validate-decisions.mjs"), escapeFixturePath], { encoding: "utf8" });
const escapeRejected = escapeRun.status !== 0 && `${escapeRun.stdout || ""}${escapeRun.stderr || ""}`.includes("locator escapes its package directory");
console.log(`${escapeRejected ? "PASS" : "FAIL"} evidence locators cannot escape the packaged fixture directory`);
if (!escapeRejected) failed += 1;

const symlinkEscapeRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-symlink-escape-"));
cpSync(root, symlinkEscapeRoot, { recursive: true });
const symlinkEscapeFixturePath = resolve(symlinkEscapeRoot, "test-fixtures/valid-visible-user-benefit.json");
const symlinkEscapeFixture = JSON.parse(readFileSync(symlinkEscapeFixturePath, "utf8"));
const outsideLedger = siblingFixturePath(symlinkEscapeRoot, "outside-symlink-ledger.json");
writeFileSync(outsideLedger, JSON.stringify({ schemaVersion: "1.0", artifacts: [] }));
symlinkSync(outsideLedger, resolve(symlinkEscapeRoot, "test-fixtures/linked-ledger.json"));
symlinkEscapeFixture.evidenceLedgerRef.locator = "linked-ledger.json";
symlinkEscapeFixture.evidenceLedgerRef.artifactHash = `sha256:${createHash("sha256").update(readFileSync(outsideLedger)).digest("hex")}`;
writeFileSync(symlinkEscapeFixturePath, JSON.stringify(symlinkEscapeFixture));
const symlinkEscapeRun = spawnSync(process.execPath, [resolve(symlinkEscapeRoot, "scripts/validate-decisions.mjs"), symlinkEscapeFixturePath], { encoding: "utf8" });
const symlinkEscapeRejected = symlinkEscapeRun.status !== 0 && `${symlinkEscapeRun.stdout || ""}${symlinkEscapeRun.stderr || ""}`.includes("locator escapes its package directory");
console.log(`${symlinkEscapeRejected ? "PASS" : "FAIL"} evidence locator symlinks cannot escape the packaged fixture directory`);
if (!symlinkEscapeRejected) failed += 1;

const contractSurfaces = [
  ["SKILL.md", ["Mode Routing", "tool_library", "Decision Record `2.3`", "reportSummary", "not_measured", "render-report-summary.mjs", "Whole-Page Utility Gate", "validate-research-adoptions.mjs", "research-claims.schema.json", "under_review", "seo-evidence-collector.mjs", "Use OKF v0.2 only for internal evidence-artifact governance", "claim-level ledger", "those fields in that order as the first paragraph"]],
  ["references/decision-contract.md", ["tool_library", "Decision Record `2.3`", "reportSummary", "not_measured", "whole-page utility brief", "primary CTA", "screen-reader", "first user-facing paragraph"]],
  ["references/research-boundaries.md", ["research-adoptions.json", "research-claims.schema.json", "under_review", "packaged bytes", "independent reviewer", "implementationState=specified", "corsproxy.io", "identity_unverified"]],
  ["references/research-claims.schema.json", ["Research Claim Ledger", "accuracyReview", "implementationEvidence", "under_review"]],
  ["references/decision-record.schema.json", ["modeContext", "reportSummary", "not_measured", "pageContext", "collectionProvenance", "observedValues", "pageUtility", "scoreOnlyRationale", "primaryCTAImpact", "screenReaderImpact"]],
  ["agents/openai.yaml", ["tool-library", "whole-page", "unknown", "outcome"]]
];
const optionalOperationDocSurfaces = [
  ["SUMMARY.md", ["Decision Record 2.3", "reportSummary", "not_measured", "specification-only", "unknown", "UI freeze", "读屏"]],
  ["DESCRIPTION.md", ["Decision Record 2.3", "reportSummary", "not_measured", "完整六树产品 runtime 尚未实现", "unknown", "UI freeze", "读屏"]],
  ["VERIFICATION.md", ["Decision Record 2.3", "reportSummary", "modeContext", "完整六树 V2 API", "读屏"]]
];
for (const surface of optionalOperationDocSurfaces) {
  if (existsSync(resolve(root, surface[0]))) contractSurfaces.push(surface);
}
for (const [file, requiredText] of contractSurfaces) {
  const body = readFileSync(resolve(root, file), "utf8");
  const normalizedBody = body.toLowerCase().replaceAll("-", "_");
  const missing = requiredText.filter((text) => !normalizedBody.includes(text.toLowerCase().replaceAll("-", "_")));
  const ok = missing.length === 0;
  console.log(`${ok ? "PASS" : "FAIL"} ${file} stays synchronized with mode, whole-page, research, and screen-reader contracts`);
  if (!ok) {
    failed += 1;
    console.error(`Missing from ${file}: ${missing.join(", ")}`);
  }
}

const missingRun = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
  encoding: "utf8",
  env: { ...process.env, SEO_SKILL_MISSING_FIXTURE_CHILD: "1" }
});
const missingRejected = missingRun.status !== 0 && `${missingRun.stdout || ""}${missingRun.stderr || ""}`.includes("fixture is missing");
console.log(`${missingRejected ? "PASS" : "FAIL"} missing fixture cannot masquerade as an expected rejection`);
if (!missingRejected) failed += 1;

const temporaryPathsClean = cleanupTemporaryPaths();
console.log(`${temporaryPathsClean ? "PASS" : "FAIL"} selftest removes all registered temporary fixtures`);
if (!temporaryPathsClean) failed += 1;

if (failed) process.exit(1);

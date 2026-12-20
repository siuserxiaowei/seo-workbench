import { buildRawRenderedComparison, buildRenderTruth, hashRenderSnapshot, normalizeRenderEvidence } from "./render-truth.mjs";
import { buildSiteAuditSnapshot } from "./site-audit.mjs";

const checks = [];
function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

const url = "https://example.com/app";
const rawPage = {
  url,
  requestedUrl: url,
  fetchState: "available",
  httpObserved: true,
  bodyObserved: true,
  statusCode: 200,
  rawHtmlHash: "a".repeat(64),
  title: "Server title",
  description: "Server description",
  canonical: url,
  robots: "index,follow",
  h1: "Server heading",
  h1Count: 1,
  headingCount: 1,
  wordCount: 500,
  contentCharacterCount: 3000,
  contentFingerprint: "server-content-fingerprint",
  outlinks: 1,
  links: ["https://example.com/raw"],
  linkDetails: [{ sourceUrl: url, targetUrl: "https://example.com/raw", anchor: "Raw", rel: "" }],
  imageCount: 0,
  missingAlt: 0,
  canonicalCount: 1,
  schemaCount: 1,
  invalidSchemaCount: 0,
  schemaTypes: ["WebPage"],
  hreflangs: [],
  mixedContentCount: 0
};

function completeEvidence(overrides = {}) {
  const snapshot = {
    title: "Server title",
    description: "Server description",
    canonical: url,
    robots: "index,follow",
    h1: "Server heading",
    h1Count: 1,
    headingCount: 1,
    wordCount: 500,
    contentCharacterCount: 3000,
    contentFingerprint: "server-content-fingerprint",
    linkCount: 1,
    links: ["https://example.com/raw"],
    linkDetails: [{ sourceUrl: url, targetUrl: "https://example.com/raw", anchor: "Raw", rel: "" }],
    imageCount: 0,
    missingAlt: 0,
    canonicalCount: 1,
    schemaCount: 1,
    invalidSchemaCount: 0,
    schemaTypes: ["WebPage"],
    hreflangs: [],
    mixedContentCount: 0
  };
  const result = {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl: url,
    finalUrl: url,
    captureState: "available",
    browser: { name: "Google Chrome", version: "140.0.0.0", executable: "/fixture/chrome" },
    startedAt: "2026-07-31T00:00:00.000Z",
    completedAt: "2026-07-31T00:00:01.000Z",
    renderedDomHash: "b".repeat(64),
    renderedDomBytes: 4096,
    snapshot,
    snapshotHash: hashRenderSnapshot(snapshot),
    captureProvenance: { origin: "verified_fixture", captureId: "fixture_complete_capture", collectorRunId: "verify-render-truth", trustedForLocalCapture: true },
    consoleErrors: [],
    pageErrors: [],
    criticalResourceFailures: [],
    blockedRequestCount: 0,
    blockedRequests: [],
    requestEnforcementFailures: [],
    targetSetupFailures: [],
    attachedTargetTypes: ["page"],
    diagnostics: [],
    mainDocumentResponse: { url, status: 200, mimeType: "text/html; charset=utf-8" },
    subframeDocumentFailureCount: 0,
    processExit: { clean: true, exitCode: 0, signal: null, closeObserved: true },
    profileCleanup: { state: "removed", path: "/tmp/fixture", reason: null },
    navigationUrlObserved: true,
    networkEnforcementState: "observed_subset",
    networkEnforcementBoundary: "Fixture confirms the required receipt shape only; this is not Googlebot evidence.",
    failureCode: null,
    failureReason: null,
    ...overrides
  };
  if (overrides.snapshot && overrides.snapshotHash === undefined) result.snapshotHash = hashRenderSnapshot(overrides.snapshot);
  return result;
}

const complete = normalizeRenderEvidence(completeEvidence());
const completeComparison = buildRawRenderedComparison(rawPage, complete);
const completeTruth = buildRenderTruth({ rawPage, renderedEvidence: complete, renderComparison: completeComparison });
check("complete validated receipt can override raw", complete.captureState === "available" && completeTruth.canOverrideRaw === true && completeTruth.candidatePass === true);
check("complete no-delta comparison is observed", completeComparison.state === "observed" && completeComparison.classification === "no_observed_render_delta" && completeComparison.comparisonScope === "complete");

const changedBodySnapshot = { ...completeEvidence().snapshot, contentFingerprint: "javascript-replaced-body" };
const changedBody = buildRawRenderedComparison(rawPage, normalizeRenderEvidence(completeEvidence({ snapshot: changedBodySnapshot })));
check("same-size JavaScript body replacement is a material render delta", changedBody.state === "observed" && changedBody.changedFields.includes("contentFingerprint"));

const changedAnchorSnapshot = {
  ...completeEvidence().snapshot,
  linkDetails: [{ sourceUrl: url, targetUrl: "https://example.com/raw", anchor: "Changed by JavaScript", rel: "nofollow" }]
};
const changedAnchor = buildRawRenderedComparison(rawPage, normalizeRenderEvidence(completeEvidence({ snapshot: changedAnchorSnapshot })));
check("JavaScript anchor or rel replacement is a material render delta", changedAnchor.state === "observed" && changedAnchor.changedFields.includes("linkDetails"));

for (const fixture of [
  ["missing main response", { mainDocumentResponse: null }, "main_document_response_missing"],
  ["non-HTML main response", { mainDocumentResponse: { url, status: 200, mimeType: "application/json" } }, "main_document_mime_not_html"],
  ["missing browser version", { browser: { name: "Google Chrome", version: null, executable: "/fixture/chrome" } }, "browser_identity_incomplete"],
  ["unconfirmed process close", { processExit: { clean: null, closeObserved: null } }, "browser_process_exit_unconfirmed"],
  ["unconfirmed profile cleanup", { profileCleanup: { state: "failed", path: "/tmp/fixture" } }, "browser_profile_cleanup_unconfirmed"],
  ["blocked request", { blockedRequestCount: 1, blockedRequests: [{ url: "https://blocked.test/" }] }, "blockedRequests_unresolved"],
  ["resource failure", { criticalResourceFailures: [{ url: "https://example.com/app.js" }] }, "criticalResourceFailures_unresolved"],
  ["missing target receipt", { attachedTargetTypes: [] }, "page_target_receipt_missing"]
]) {
  const [name, overrides, reason] = fixture;
  const evidence = normalizeRenderEvidence(completeEvidence(overrides));
  check(`${name} cannot remain available`, evidence.captureState !== "available" && evidence.validation.canOverrideRaw === false && evidence.validation.problems.includes(reason));
}

const partialAbsence = normalizeRenderEvidence(completeEvidence({
  captureState: "partial",
  snapshot: {
    title: "",
    description: "",
    canonical: "",
    robots: "",
    h1: "",
    h1Count: 0,
    headingCount: 0,
    wordCount: 0,
    contentCharacterCount: 0,
    linkCount: 0,
    links: [],
    schemaCount: 0,
    invalidSchemaCount: 0,
    schemaTypes: []
  },
  pageErrors: [{ message: "fixture runtime failure" }],
  failureCode: "page_runtime_errors_observed",
  failureReason: "fixture runtime failure"
}));
const partialAbsenceComparison = buildRawRenderedComparison(rawPage, partialAbsence);
check("partial absence keeps fields unknown", partialAbsence.fieldEvidence.title.state === "unknown" && partialAbsence.fieldEvidence.h1Count.state === "unknown" && partialAbsence.fieldEvidence.schemaCount.state === "unknown");
check("partial absence cannot become delta, removal, or no-delta", partialAbsenceComparison.state === "needs_data" && partialAbsenceComparison.classification === null && partialAbsenceComparison.changedFields.length === 0 && partialAbsenceComparison.removals.length === 0);

const partialAddition = normalizeRenderEvidence(completeEvidence({
  captureState: "partial",
  snapshot: { ...completeEvidence().snapshot, links: ["https://example.com/raw", "https://example.com/rendered"], linkCount: 2 },
  pageErrors: [{ message: "fixture runtime failure" }],
  failureCode: "page_runtime_errors_observed",
  failureReason: "fixture runtime failure"
}));
const partialAdditionComparison = buildRawRenderedComparison(rawPage, partialAddition);
check("partial positive addition is bounded observation", partialAdditionComparison.state === "observed" && partialAdditionComparison.classification === "observed_render_delta" && partialAdditionComparison.additions.length === 0 && partialAdditionComparison.changedFields.includes("links") && partialAdditionComparison.removals.length === 0);

const forgedComparison = { ...completeComparison, state: "needs_data", classification: "observed_render_delta" };
const forgedTruth = buildRenderTruth({ rawPage, renderedEvidence: complete, renderComparison: forgedComparison });
check("needs-data comparison cannot authorize override", forgedTruth.canOverrideRaw === false && forgedTruth.comparison.state === "needs_data" && forgedTruth.problems.includes("render_comparison_mismatch"));

const importedLookalike = normalizeRenderEvidence(completeEvidence(), { evidenceOrigin: "imported_unverified" });
check("imported lookalike cannot impersonate local capture", importedLookalike.captureState === "needs_data" && importedLookalike.validation.canOverrideRaw === false && importedLookalike.validation.problems.includes("capture_provenance_untrusted"));
const snapshotMismatch = normalizeRenderEvidence(completeEvidence({ snapshotHash: "c".repeat(64) }));
check("snapshot hash mismatch cannot expose partial fields", snapshotMismatch.captureState === "needs_data" && snapshotMismatch.validation.problems.includes("rendered_snapshot_hash_mismatch"));

const partialAudit = buildSiteAuditSnapshot({
  evidenceOrigin: "verified_fixture",
  renderingCoverage: { requested: true, evidenceStatus: "partial", attemptedPages: 1, availablePages: 0, partialPages: 1, unavailablePages: 0 },
  pages: [{ ...rawPage, renderedEvidence: partialAbsence, renderComparison: partialAbsenceComparison }]
});
const partialTitles = partialAudit.issues.map((issue) => issue.title);
check("site audit preserves partial render review", partialTitles.includes("JavaScript render evidence partial"));
check("site audit does not infer rendered missing metadata/content/schema", !partialTitles.includes("Missing title") && !partialTitles.includes("Missing meta description") && !partialTitles.includes("Primary heading review") && !partialTitles.includes("Invalid structured data review"));
check("partial render cannot receive a strong whole-page grade", partialAudit.pageAssessments[0].grade === "manual_review" && partialAudit.pageAssessments[0].assessmentScope === "raw_static_only" && partialAudit.summary.needsDataPages === 1);
check("site audit creates no automatic partial render task", !partialAudit.tasks.some((task) => task.category === "rendering_evidence"));

const unavailable = normalizeRenderEvidence({ requested: true, captureState: "unavailable", failureCode: "navigation_timeout", failureReason: "timeout" });
check("unavailable unknown receipts stay null", unavailable.captureState === "unavailable" && unavailable.finalUrl === null && unavailable.blockedRequestCount === null && unavailable.navigationUrlObserved === null && unavailable.snapshot === null);

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
console.log(JSON.stringify({ assertions: checks.length, failures: checks.filter(([, ok]) => !ok).length, boundary: "Local fixture contract only; no Googlebot, indexation, ranking, traffic, conversion, or causal claim." }, null, 2));
if (checks.some(([, ok]) => !ok)) process.exit(1);

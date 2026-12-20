import { buildWorkbenchReport } from "./report-builder.mjs";
import { auditRenderingEvidenceTruth, buildSeoWorkflowTree } from "./seo-workflow-tree.mjs";
import { buildSiteAuditSnapshot } from "./site-audit.mjs";
import { hashRenderSnapshot } from "./render-truth.mjs";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const checks = [];
const root = dirname(fileURLToPath(import.meta.url));
const workbenchSource = readFileSync(join(root, "workbench-api.mjs"), "utf8");

function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

function renderPage(overrides = {}) {
  const url = overrides.url || "https://example.com/app";
  const rawHash = "a".repeat(64);
  const renderedHash = "b".repeat(64);
  const raw = {
    domHash: rawHash,
    title: "Example app",
    description: "",
    canonical: url,
    robots: "",
    h1: "Example app",
    h1Count: 1,
    headingCount: 1,
    wordCount: 250,
    contentCharacterCount: 1600,
    contentFingerprint: "content-fixture",
    linkCount: 2,
    links: ["https://example.com/a", "https://example.com/b"],
    linkDetails: [
      { sourceUrl: url, targetUrl: "https://example.com/a", anchor: "A", rel: "" },
      { sourceUrl: url, targetUrl: "https://example.com/b", anchor: "B", rel: "" }
    ],
    imageCount: 0,
    missingAlt: 0,
    canonicalCount: 1,
    schemaCount: 1,
    invalidSchemaCount: 0,
    schemaTypes: ["WebPage"],
    hreflangs: [],
    mixedContentCount: 0
  };
  const rendered = {
    title: "Example app",
    description: "",
    canonical: url,
    robots: "",
    h1: "Example app",
    h1Count: 1,
    headingCount: 1,
    wordCount: 250,
    contentCharacterCount: 1600,
    contentFingerprint: "content-fixture",
    linkCount: 2,
    links: ["https://example.com/a", "https://example.com/b"],
    linkDetails: [
      { sourceUrl: url, targetUrl: "https://example.com/a", anchor: "A", rel: "" },
      { sourceUrl: url, targetUrl: "https://example.com/b", anchor: "B", rel: "" }
    ],
    imageCount: 0,
    missingAlt: 0,
    canonicalCount: 1,
    schemaCount: 1,
    invalidSchemaCount: 0,
    schemaTypes: ["WebPage"],
    hreflangs: [],
    mixedContentCount: 0
  };
  return {
    url,
    fetchState: "available",
    httpObserved: true,
    bodyObserved: true,
    title: raw.title,
    description: raw.description,
    canonical: raw.canonical,
    robots: raw.robots,
    h1: raw.h1,
    h1Count: raw.h1Count,
    headingCount: raw.headingCount,
    wordCount: raw.wordCount,
    contentCharacterCount: raw.contentCharacterCount,
    contentFingerprint: raw.contentFingerprint,
    outlinks: raw.linkCount,
    links: raw.links,
    linkDetails: raw.linkDetails,
    imageCount: raw.imageCount,
    missingAlt: raw.missingAlt,
    canonicalCount: raw.canonicalCount,
    schemaCount: raw.schemaCount,
    invalidSchemaCount: raw.invalidSchemaCount,
    schemaTypes: raw.schemaTypes,
    hreflangs: raw.hreflangs,
    mixedContentCount: raw.mixedContentCount,
    rawHtmlHash: rawHash,
    renderedEvidence: {
      schemaVersion: "1.0",
      collector: "local_headless_chromium_cdp",
      requested: true,
      requestedUrl: url,
      finalUrl: url,
      captureState: "available",
      browser: { name: "Google Chrome", version: "140.0.7339.0", executable: "/fixture/chrome" },
      startedAt: "2026-07-31T00:00:00.000Z",
      completedAt: "2026-07-31T00:00:01.000Z",
      renderedDomHash: renderedHash,
      renderedDomBytes: 4096,
      snapshot: rendered,
      snapshotHash: hashRenderSnapshot(rendered),
      captureProvenance: { origin: "verified_fixture", captureId: `fixture_${url}`, collectorRunId: "verify-rendering-truth-gates", trustedForLocalCapture: true },
      consoleErrors: [],
      pageErrors: [],
      criticalResourceFailures: [],
      blockedRequestCount: 0,
      policyBlockedRequestCount: 0,
      needsDataRequestCount: 0,
      blockedRequests: [],
      requestEnforcementFailures: [],
      targetSetupFailures: [],
      attachedTargetTypes: ["page"],
      mainDocumentResponse: { url, status: 200, mimeType: "text/html" },
      processExit: { clean: true, exitCode: 0, signal: null, terminatedAfterCapture: true, closeObserved: true, terminationStage: "sigterm", sigtermSent: true, sigkillSent: false },
      profileCleanup: { state: "removed", path: "/fixture/profile", reason: null },
      networkEnforcementState: "observed_subset",
      networkEnforcementBoundary: "Fixture confirms intercepted HTTP request surface only; it is not a complete network or Googlebot boundary.",
      navigationUrlObserved: true,
      failureCode: null,
      failureReason: null
    },
    renderComparison: {
      state: "observed",
      classification: "no_observed_render_delta",
      comparisonScope: "complete",
      rawObserved: true,
      renderedObserved: true,
      rawFinalUrl: url,
      renderedFinalUrl: url,
      raw,
      rendered,
      changedFields: [],
      additions: [],
      removals: []
    },
    ...overrides
  };
}

function audit(overrides = {}) {
  const pages = overrides.pages || [renderPage()];
  return {
    id: overrides.id || "site_audit_render_truth",
    host: "example.com",
    site: "example.com",
    pageCount: pages.length,
    issueCount: 0,
    taskCount: 0,
    crawlCoverage: { evidenceStatus: "available", crawledPages: pages.length, discoveredUrls: pages.length },
    renderingCoverage: {
      requested: true,
      evidenceStatus: "available",
      attemptedPages: 1,
      availablePages: 1,
      partialPages: 0,
      unavailablePages: 0,
      notAttemptedPages: 0,
      observedDeltaPages: 0,
      noObservedDeltaPages: 1
    },
    pages,
    issues: [],
    summary: {
      priorityCounts: {},
      pageGradeCounts: {},
      weakOrBlockedPages: 0,
      needsDataPages: 0,
      crawlCoverage: { evidenceStatus: "available", crawledPages: pages.length, discoveredUrls: pages.length }
    },
    ...overrides
  };
}

function renderingGate(siteAudit) {
  return buildSeoWorkflowTree({ siteAudits: [siteAudit] }, { host: "example.com", generatedAt: "2026-07-31T00:00:00.000Z" })
    .checks.find((item) => item.id === "javascript_rendering_evidence_gate");
}

const complete = audit();
const completeTruth = auditRenderingEvidenceTruth(complete);
const completeGate = renderingGate(complete);
check("complete per-page artifacts can reach only a bounded candidate pass", completeTruth.candidatePass === true
  && completeTruth.evidenceStatus === "available"
  && completeGate?.result === "candidate_pass"
  && completeGate.failSignal === "");
check("candidate evidence cites verified per-page artifact count", completeGate?.evidence.includes("rendered_page_artifacts:1/1"));
check("candidate conclusion preserves Google and outcome boundary", completeTruth.boundary.includes("not Google rendering")
  && completeTruth.boundary.includes("ranking")
  && completeTruth.boundary.includes("causality"));

const forgedAggregate = audit({
  id: "forged_aggregate",
  pages: [],
  pageCount: 0,
  renderingCoverage: {
    requested: true,
    evidenceStatus: "available",
    attemptedPages: 1,
    availablePages: 1,
    partialPages: 0,
    unavailablePages: 0,
    notAttemptedPages: 0,
    observedDeltaPages: 0,
    noObservedDeltaPages: 1
  }
});
const forgedTruth = auditRenderingEvidenceTruth(forgedAggregate);
check("aggregate-only available label cannot pass without page artifacts", forgedTruth.evidenceStatus === "needs_data"
  && forgedTruth.candidatePass === false
  && renderingGate(forgedAggregate)?.result === "insufficient_evidence"
  && forgedTruth.problems.some((item) => item.includes("attemptedPages")));
check("capability endpoint revalidates per-page artifacts instead of trusting saved aggregate rows", workbenchSource.includes("auditRenderingEvidenceTruth(audit)")
  && workbenchSource.includes("buildTargetPageJavaScriptRenderingCapability")
  && workbenchSource.includes("historicalValidatedCapture")
  && workbenchSource.includes("currentTruth.candidatePass === true")
  && !workbenchSource.includes('.filter((item) => item && item.renderedEvidence && ["available", "partial"].includes(item.renderedEvidence.captureState))'));

const missingArtifactPage = renderPage();
missingArtifactPage.renderedEvidence = {
  ...missingArtifactPage.renderedEvidence,
  renderedDomHash: null,
  browser: { name: "Google Chrome", version: null },
  completedAt: null
};
const missingArtifact = audit({ id: "missing_artifact_fields", pages: [missingArtifactPage] });
const missingArtifactTruth = auditRenderingEvidenceTruth(missingArtifact);
check("missing hash browser version or timestamp invalidates capture", missingArtifactTruth.evidenceStatus === "needs_data"
  && missingArtifactTruth.problems.some((item) => item.includes("rendered_dom_receipt_incomplete") || item.includes("rendered DOM hash"))
  && missingArtifactTruth.problems.some((item) => item.includes("browser_identity_incomplete") || item.includes("browser name/version"))
  && missingArtifactTruth.problems.some((item) => item.includes("capture_timestamps_invalid") || item.includes("timestamps"))
  && renderingGate(missingArtifact)?.result !== "candidate_pass");

const missingDocumentResponsePage = renderPage();
missingDocumentResponsePage.renderedEvidence = { ...missingDocumentResponsePage.renderedEvidence, mainDocumentResponse: null };
const missingDocumentResponse = audit({ id: "missing_document_response", pages: [missingDocumentResponsePage] });
check("capture needs a successful main-document response bound to final URL", auditRenderingEvidenceTruth(missingDocumentResponse).evidenceStatus === "needs_data"
  && auditRenderingEvidenceTruth(missingDocumentResponse).problems.some((item) => item.includes("main-document response")));

const mismatchedUrlPage = renderPage();
mismatchedUrlPage.renderedEvidence = { ...mismatchedUrlPage.renderedEvidence, finalUrl: "https://example.com/other" };
const mismatchedUrl = audit({ id: "mismatched_final_url", pages: [mismatchedUrlPage] });
check("raw and rendered final URL mismatch stays needs data", auditRenderingEvidenceTruth(mismatchedUrl).evidenceStatus === "needs_data"
  && auditRenderingEvidenceTruth(mismatchedUrl).problems.some((item) => item.includes("same observed final URL"))
  && renderingGate(mismatchedUrl)?.result !== "candidate_pass");

const needsDataComparisonPage = renderPage();
needsDataComparisonPage.renderComparison = {
  state: "needs_data",
  classification: null,
  rawObserved: true,
  renderedObserved: true,
  changedFields: [],
  additions: [],
  removals: []
};
const needsDataComparison = audit({ id: "needs_data_comparison", pages: [needsDataComparisonPage] });
check("needs-data raw/rendered comparison cannot pass", auditRenderingEvidenceTruth(needsDataComparison).evidenceStatus === "needs_data"
  && renderingGate(needsDataComparison)?.result === "insufficient_evidence");

const detachedComparisonPage = renderPage();
detachedComparisonPage.renderComparison = {
  ...detachedComparisonPage.renderComparison,
  rendered: { ...detachedComparisonPage.renderComparison.rendered, title: "A different captured document" }
};
const detachedComparison = audit({ id: "detached_comparison", pages: [detachedComparisonPage] });
check("comparison snapshot must be bound to saved rendered snapshot", auditRenderingEvidenceTruth(detachedComparison).evidenceStatus === "needs_data"
  && auditRenderingEvidenceTruth(detachedComparison).problems.some((item) => item.includes("saved comparison does not match the captured DOM snapshot")));

const partialPage = renderPage();
partialPage.renderedEvidence = {
  ...partialPage.renderedEvidence,
  captureState: "partial",
  failureCode: "page_runtime_errors_observed",
  failureReason: "Observed runtime exception."
};
const partial = audit({
  id: "partial_render",
  pages: [partialPage],
  renderingCoverage: {
    requested: true,
    evidenceStatus: "partial",
    attemptedPages: 1,
    availablePages: 0,
    partialPages: 1,
    unavailablePages: 0,
    notAttemptedPages: 0,
    observedDeltaPages: 0,
    noObservedDeltaPages: 1
  }
});
const partialTruth = auditRenderingEvidenceTruth(partial);
check("internally consistent partial capture is review evidence, never pass", partialTruth.evidenceStatus === "partial"
  && renderingGate(partial)?.result === "manual_review");

const partialAbsenceSnapshot = buildSiteAuditSnapshot({
  evidenceOrigin: "verified_fixture",
  host: "example.com",
  crawlCoverage: { evidenceStatus: "available", graphEvidenceStatus: "available", crawledPages: 1, discoveredUrls: 1, availablePages: 1, unavailablePages: 0 },
  renderingCoverage: {
    requested: true,
    evidenceStatus: "partial",
    attemptedPages: 1,
    availablePages: 0,
    partialPages: 1,
    unavailablePages: 0,
    notAttemptedPages: 0,
    observedDeltaPages: 1,
    noObservedDeltaPages: 0
  },
  pages: [{
    url: "https://example.com/partial-fields",
    fetchState: "available",
    httpObserved: true,
    bodyObserved: true,
    statusCode: 200,
    title: "Raw title remains authoritative",
    description: "Raw description remains authoritative.",
    canonical: "https://example.com/partial-fields",
    h1: "Raw heading remains authoritative",
    h1Count: 1,
    wordCount: 500,
    schemaCount: 1,
    invalidSchemaCount: 0,
    rawHtmlHash: "c".repeat(64),
    renderedEvidence: (() => {
      const snapshot = {
        title: "",
        description: "",
        canonical: "",
        robots: "",
        h1: "",
        h1Count: 0,
        headingCount: 0,
        wordCount: 0,
        linkCount: 0,
        schemaCount: 0,
        invalidSchemaCount: 0,
        schemaTypes: []
      };
      return {
      ...partialPage.renderedEvidence,
      requestedUrl: "https://example.com/partial-fields",
      finalUrl: "https://example.com/partial-fields",
      mainDocumentResponse: { url: "https://example.com/partial-fields", status: 200, mimeType: "text/html" },
      snapshot,
      snapshotHash: hashRenderSnapshot(snapshot)
    }; })(),
    renderComparison: {
      state: "observed",
      classification: "observed_render_delta",
      changedFields: ["title", "description", "canonical", "h1Count", "wordCount", "schemaCount"],
      additions: [],
      removals: ["title", "description", "canonical", "h1Count", "wordCount", "schemaCount"]
    }
  }]
});
check("partial DOM absence cannot overwrite complete raw fields or create missing-field issues",
  partialAbsenceSnapshot.issues.some((issue) => issue.category === "rendering_evidence")
  && !partialAbsenceSnapshot.issues.some((issue) => ["Missing title", "Missing meta description", "Missing canonical review", "Primary heading review", "Content depth review", "Invalid structured data review"].includes(issue.title)));

const unexplainedPartialPage = renderPage();
unexplainedPartialPage.renderedEvidence = {
  ...unexplainedPartialPage.renderedEvidence,
  captureState: "partial",
  failureCode: null,
  failureReason: null
};
const unexplainedPartial = audit({
  id: "unexplained_partial",
  pages: [unexplainedPartialPage],
  renderingCoverage: {
    requested: true,
    evidenceStatus: "partial",
    attemptedPages: 1,
    availablePages: 0,
    partialPages: 1,
    unavailablePages: 0,
    notAttemptedPages: 0,
    observedDeltaPages: 0,
    noObservedDeltaPages: 1
  }
});
check("partial capture requires an observed failure code and reason", auditRenderingEvidenceTruth(unexplainedPartial).evidenceStatus === "needs_data"
  && auditRenderingEvidenceTruth(unexplainedPartial).problems.some((item) => item.includes("partial capture lacks")));

const unavailablePage = renderPage();
unavailablePage.renderedEvidence = {
  ...unavailablePage.renderedEvidence,
  finalUrl: null,
  captureState: "unavailable",
  browser: { name: null, version: null },
  renderedDomHash: null,
  snapshot: null,
  navigationUrlObserved: false,
  failureCode: "navigation_timeout",
  failureReason: "Browser navigation timed out."
};
unavailablePage.renderComparison = { state: "needs_data", classification: null };
const unavailable = audit({
  id: "unavailable_render",
  pages: [unavailablePage],
  renderingCoverage: {
    requested: true,
    evidenceStatus: "unavailable",
    attemptedPages: 1,
    availablePages: 0,
    partialPages: 0,
    unavailablePages: 1,
    notAttemptedPages: 0,
    observedDeltaPages: 0,
    noObservedDeltaPages: 0
  }
});
check("failed render attempt stays unavailable and cannot pass", auditRenderingEvidenceTruth(unavailable).evidenceStatus === "unavailable"
  && renderingGate(unavailable)?.result === "insufficient_evidence");

const notRequestedPage = renderPage();
notRequestedPage.renderedEvidence = {
  requested: false,
  captureState: "not_requested",
  failureCode: "not_requested",
  failureReason: "JavaScript rendering was not requested."
};
notRequestedPage.renderComparison = { state: "needs_data", classification: null };
const notRequested = audit({
  id: "not_requested_render",
  pages: [notRequestedPage],
  renderingCoverage: {
    requested: false,
    evidenceStatus: "not_requested",
    attemptedPages: null,
    availablePages: null,
    partialPages: null,
    unavailablePages: null,
    notAttemptedPages: null,
    observedDeltaPages: null,
    noObservedDeltaPages: null
  }
});
const notRequestedTruth = auditRenderingEvidenceTruth(notRequested);
check("not-requested rendering preserves every count as unknown", notRequestedTruth.evidenceStatus === "not_requested"
  && Object.values(notRequestedTruth.counts).every((value) => value === null)
  && renderingGate(notRequested)?.result === "insufficient_evidence");

const countMismatch = audit({
  id: "count_mismatch",
  renderingCoverage: {
    requested: true,
    evidenceStatus: "available",
    attemptedPages: 2,
    availablePages: 2,
    partialPages: 0,
    unavailablePages: 0,
    notAttemptedPages: 0,
    observedDeltaPages: 0,
    noObservedDeltaPages: 2
  }
});
check("aggregate attempted and state counts must match stored pages", auditRenderingEvidenceTruth(countMismatch).evidenceStatus === "needs_data"
  && auditRenderingEvidenceTruth(countMismatch).problems.some((item) => item.includes("attemptedPages"))
  && renderingGate(countMismatch)?.result !== "candidate_pass");

const forgedReport = buildWorkbenchReport({ siteAudits: [forgedAggregate] }, { host: "example.com", generatedAt: "2026-07-31T00:00:00.000Z" });
check("report exposes aggregate-only rendering as needs data", forgedReport.markdown.includes("JavaScript rendering=needs_data")
  && forgedReport.markdown.includes("Rendered evidence needs data")
  && forgedReport.markdown.includes("rendered-DOM and whole-site health remain unknown"));
check("report does not announce healthy rendered scope for forged aggregate", !forgedReport.markdown.includes("structurally verified per-page local-browser capture scope"));

const partialReport = buildWorkbenchReport({ siteAudits: [partial] }, { host: "example.com", generatedAt: "2026-07-31T00:00:00.000Z" });
check("report keeps partial scope bounded and actionable", partialReport.markdown.includes("JavaScript rendering=partial")
  && partialReport.markdown.includes("No rendered-scope healthy/pass conclusion is permitted")
  && partialReport.markdown.includes("Repeat failed, partial, or not-attempted browser captures"));

const unknownReport = buildWorkbenchReport({ siteAudits: [notRequested] }, { host: "example.com", generatedAt: "2026-07-31T00:00:00.000Z" });
check("report renders unknown counts as unknown, never zero", unknownReport.markdown.includes("rendered DOM captured=unknown/unknown attempted")
  && unknownReport.markdown.includes("partial=unknown; unavailable=unknown; not attempted=unknown"));

const completeReport = buildWorkbenchReport({ siteAudits: [complete] }, { host: "example.com", generatedAt: "2026-07-31T00:00:00.000Z" });
check("report permits bounded healthy wording only for verified page artifacts", completeReport.markdown.includes("structurally verified per-page local-browser capture scope")
  && completeReport.markdown.includes("not whole-site health"));

let failed = 0;
for (const [name, passed] of checks) {
  if (passed) console.log(`PASS ${name}`);
  else {
    console.error(`FAIL ${name}`);
    failed += 1;
  }
}

console.log(`\n${checks.length - failed} PASS / ${failed} FAIL`);
if (failed) process.exit(1);

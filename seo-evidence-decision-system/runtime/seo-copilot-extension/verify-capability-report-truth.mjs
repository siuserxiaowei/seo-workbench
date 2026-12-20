import { buildTargetPageJavaScriptRenderingCapability } from "./workbench-api.mjs";
import { buildWorkbenchReport, buildWorkbenchReportExports } from "./report-builder.mjs";
import { hashRenderSnapshot } from "./render-truth.mjs";

const checks = [];
const check = (name, condition) => checks.push([name, Boolean(condition)]);

function renderedPage({ state = "available", url = "https://example.com/app" } = {}) {
  const rawHash = "a".repeat(64);
  const renderedHash = "b".repeat(64);
  const snapshot = {
    title: "App", description: "", canonical: url, robots: "", h1: "App", h1Count: 1,
    headingCount: 1, wordCount: 200, contentCharacterCount: 1200, contentFingerprint: "content-fixture",
    linkCount: 1, links: ["https://example.com/next"],
    linkDetails: [{ sourceUrl: url, targetUrl: "https://example.com/next", anchor: "Next", rel: "" }],
    imageCount: 0, missingAlt: 0, canonicalCount: 1,
    schemaCount: 0, invalidSchemaCount: 0, schemaTypes: [], hreflangs: [], mixedContentCount: 0
  };
  return {
    url,
    finalUrl: url,
    fetchState: "available",
    httpObserved: true,
    bodyObserved: true,
    title: snapshot.title,
    description: snapshot.description,
    canonical: snapshot.canonical,
    robots: snapshot.robots,
    h1: snapshot.h1,
    h1Count: snapshot.h1Count,
    headingCount: snapshot.headingCount,
    wordCount: snapshot.wordCount,
    contentCharacterCount: snapshot.contentCharacterCount,
    contentFingerprint: snapshot.contentFingerprint,
    outlinks: snapshot.linkCount,
    links: snapshot.links,
    linkDetails: snapshot.linkDetails,
    imageCount: snapshot.imageCount,
    missingAlt: snapshot.missingAlt,
    canonicalCount: snapshot.canonicalCount,
    schemaCount: snapshot.schemaCount,
    invalidSchemaCount: snapshot.invalidSchemaCount,
    schemaTypes: snapshot.schemaTypes,
    hreflangs: snapshot.hreflangs,
    mixedContentCount: snapshot.mixedContentCount,
    rawHtmlHash: rawHash,
    renderedEvidence: {
      requested: true,
      collector: "local_headless_chromium_cdp",
      captureState: state,
      failureCode: state === "partial" ? "resource_load_failed" : null,
      failureReason: state === "partial" ? "A directly observed resource failed." : null,
      renderedDomHash: renderedHash,
      snapshotHash: hashRenderSnapshot(snapshot),
      captureProvenance: { origin: "verified_fixture", captureId: `fixture_${state}`, collectorRunId: "verify-capability-report-truth", trustedForLocalCapture: true },
      browser: { name: "Google Chrome", version: "140.0" },
      startedAt: "2026-07-31T00:00:00.000Z",
      completedAt: "2026-07-31T00:00:01.000Z",
      renderedDomBytes: 4096,
      requestedUrl: url,
      finalUrl: url,
      navigationUrlObserved: true,
      mainDocumentResponse: { url, status: 200, mimeType: "text/html" },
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
      processExit: { clean: true, exitCode: 0, signal: null, terminatedAfterCapture: true, closeObserved: true, terminationStage: "sigterm", sigtermSent: true, sigkillSent: false },
      profileCleanup: { state: "removed", path: "/fixture/profile", reason: null },
      networkEnforcementState: "observed_subset",
      networkEnforcementBoundary: "Fixture confirms intercepted HTTP request surface only; it is not a complete network or Googlebot boundary.",
      snapshot
    },
    renderComparison: {
      state: "observed",
      classification: "no_observed_render_delta",
      comparisonScope: "complete",
      rawObserved: true,
      renderedObserved: true,
      rawFinalUrl: url,
      renderedFinalUrl: url,
      raw: { domHash: rawHash, ...snapshot },
      rendered: snapshot
    }
  };
}

function audit({ id, state, createdAt }) {
  const page = renderedPage({ state });
  const availablePages = state === "available" ? 1 : 0;
  const partialPages = state === "partial" ? 1 : 0;
  return {
    id,
    createdAt,
    host: "example.com",
    site: "example.com",
    pageCount: 1,
    issueCount: 0,
    taskCount: 0,
    pages: [page],
    issues: [],
    pageAssessments: [],
    crawlCoverage: { evidenceStatus: "available" },
    renderingCoverage: {
      requested: true,
      evidenceStatus: state,
      attemptedPages: 1,
      availablePages,
      partialPages,
      unavailablePages: 0,
      notAttemptedPages: 0,
      observedDeltaPages: 0,
      noObservedDeltaPages: 1
    },
    summary: {
      priorityCounts: {},
      pageGradeCounts: {},
      crawlCoverage: { evidenceStatus: "available" }
    }
  };
}

const historicalAvailable = audit({ id: "historical_available", state: "available", createdAt: "2026-07-30T00:00:00.000Z" });
const currentPartial = audit({ id: "current_partial", state: "partial", createdAt: "2026-07-31T00:00:00.000Z" });
const capability = buildTargetPageJavaScriptRenderingCapability([historicalAvailable, currentPartial], { browserExecutable: "/fixture/chrome" });

check("current requested attempt owns capability state", capability.status === "partial"
  && capability.candidatePass === false
  && capability.currentAttempt?.auditId === "current_partial"
  && capability.currentAttempt?.candidatePass === false);
check("historical validated capture is a separate receipt", capability.historicalValidatedCapture?.auditId === "historical_available"
  && capability.historicalValidatedCapture?.candidatePass === true
  && capability.historicalValidatedCapture?.boundary.includes("cannot replace or upgrade"));
check("browser presence is readiness rather than rendered evidence", capability.browserReadiness?.status === "available_unverified"
  && capability.status !== "verified_by_saved_capture");

const report = buildWorkbenchReport({ siteAudits: [historicalAvailable, currentPartial] }, {
  host: "example.com",
  generatedAt: "2026-07-31T01:00:00.000Z"
});
check("screen-reader summary leads with current JS state and local Chrome boundary", report.markdown.includes("JavaScript rendering: state partial")
  && report.markdown.includes("Strongest permitted rendering conclusion")
  && report.markdown.includes("not Google rendering, indexing, ranking, traffic, or causality evidence"));
check("missing workflow evidence counts as open", /SEO Workflow Tree: .*open=[1-9]\d*/.test(report.markdown)
  && report.markdown.includes("Open decisions (failures plus missing evidence):"));
check("unknown workflow scope cannot become a fit percentage", report.summary.seoWorkflowBestPracticeFit === null
  && report.markdown.includes("best-practice fit=unknown while required evidence is missing")
  && !report.markdown.includes("Best-practice average fit: 0%"));

const exports = buildWorkbenchReportExports({ siteAudits: [currentPartial] }, {
  host: "example.com",
  generatedAt: "2026-07-31T01:00:00.000Z"
});
check("workbook exposes per-page JavaScript evidence", exports.summary.sheets.some((sheet) => sheet.name === "JavaScript Rendering Evidence" && sheet.rows >= 3));

let failed = 0;
for (const [name, passed] of checks) {
  console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
  if (!passed) failed += 1;
}
console.log(`\n${checks.length - failed} PASS / ${failed} FAIL`);
if (failed) process.exit(1);

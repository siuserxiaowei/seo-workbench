import { buildContentCorpus, buildContentQualitySnapshot, scorePageQuality } from "./content-quality.mjs";
import { buildRawRenderedComparison, hashRenderSnapshot } from "./render-truth.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const strong = scorePageQuality({
  url: "https://example.com/strong",
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  title: "AI roleplay app field guide",
  description: "A tested guide with screenshots, comparison data and examples.",
  h1: "AI Roleplay App Field Guide",
  wordCount: 1200,
  imageCount: 6,
  schemaCount: 2,
  demandEvidence: { query: "ai roleplay app" },
  conversionEvidence: { taskSuccessRate: 0.7 },
  temporalIntent: false,
  text: "We tested workflows with screenshots, benchmark data, a comparison table and examples."
});

const weakUnknown = scorePageQuality({
  url: "https://example.com/thin",
  title: "",
  description: "",
  h1: "",
  wordCount: 90,
  imageCount: 0,
  schemaCount: 0,
  text: "Short page."
});

check("compatibility score is explicitly uncalibrated", strong.scoreMeaning === "uncalibrated_triage_compatibility_only");
check("decision label is independent of compatibility score", strong.decisionLabel === strong.reviewStatus);
check("unknown page type stays needs data", weakUnknown.reviewStatus === "needs_data" && weakUnknown.pageType === "generic" && weakUnknown.pageTypeSource === "fallback");
check("word count is observation not universal failure", weakUnknown.signals.some((item) => item.signalId === "word_count_observation" && item.status === "observed" && item.maxPriority === "P2"));
check("missing schema is not content-quality failure", weakUnknown.signals.some((item) => item.signalId === "schema_eligibility" && item.status === "not_applicable"));
check("freshness does not use year tokens", weakUnknown.signals.some((item) => item.signalId === "freshness_requirement" && item.status === "not_applicable" && item.reason.includes("year token")));
check("strong evidence does not claim Google quality", strong.qualityScore !== "" && strong.helpfulContentRisk !== "unknown" && strong.checks.every((item) => item.label !== "Helpful Content"));
const allowedEvidenceClasses = new Set(["protocol_constraint", "official_guidance", "research_supported_mechanism", "calibrated_model", "local_heuristic", "vendor_claim", "experiment_hypothesis"]);
check("quality signals use only V2 evidence classes", strong.signals.every((item) => allowedEvidenceClasses.has(item.evidenceClass)) && !strong.signals.some((item) => item.evidenceClass === "direct_observation"));
check("direct observation remains a source type", strong.signals.some((item) => item.signalId === "demand_evidence" && item.evidenceClass === "local_heuristic" && item.evidenceSourceType === "direct_observation" && item.evidenceStatus === "available"));
check("missing evidence keeps needs-data source status", weakUnknown.signals.some((item) => item.signalId === "conversion_evidence" && item.evidenceClass === "local_heuristic" && item.evidenceSourceType === null && item.evidenceStatus === "needs_data"));
const importedDemand = scorePageQuality({
  url: "https://example.com/imported-demand",
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  title: "Imported demand evidence",
  h1: "Imported demand evidence",
  wordCount: 400,
  demandEvidence: { evidenceSourceType: "imported_dataset", query: "imported demand" },
  text: "A page with explicitly imported query evidence."
});
check("declared source type is preserved separately", importedDemand.signals.some((item) => item.signalId === "demand_evidence" && item.evidenceClass === "local_heuristic" && item.evidenceSourceType === "imported_dataset"));

const corpusPages = [
  {
    url: "https://example.com/blog/a",
    pageType: "editorial_blog",
    wordCount: 20,
    title: "Guide A",
    h1: "Guide A",
    text: "Shared company navigation terms repeat here. Unique apples oranges pears explain the workflow step by step."
  },
  {
    url: "https://example.com/blog/b",
    pageType: "editorial_blog",
    wordCount: 20,
    title: "Guide B",
    h1: "Guide B",
    text: "Shared company navigation terms repeat here. Unique apples oranges pears explain the workflow step by step."
  },
  {
    url: "https://example.com/blog/c",
    pageType: "editorial_blog",
    wordCount: 20,
    title: "Guide C",
    h1: "Guide C",
    text: "Shared company navigation terms repeat here. Different audit evidence describes an independent customer outcome."
  }
];
const corpus = buildContentCorpus(corpusPages);
check("corpus benchmark becomes available", corpus.benchmarkStatus === "available" && corpus.comparablePages === 3);
check("boilerplate phrases are identified", corpus.boilerplatePhrases.length > 0);
check("near duplicate pair is a manual-review candidate", corpus.nearDuplicateCandidates.some((item) => item.leftUrl.endsWith("/a") && item.rightUrl.endsWith("/b") && item.status === "manual_review" && item.boundary.includes("does not prove")));

const snapshot = buildContentQualitySnapshot({
  siteAudits: [
    {
      host: "example.com",
      pages: corpusPages.map((page) => ({
        ...page,
        statusCode: 200,
        description: "Page description",
        imageCount: 1,
        mainContentEvidence: { state: "available", truncated: false, text: page.text }
      }))
    }
  ],
  audits: []
}, {
  host: "example.com",
  generatedAt: "2026-07-30T00:00:00.000Z",
  pageTypeMappings: Object.fromEntries(corpusPages.map((page) => [page.url, { pageType: "editorial_blog", source: "manual" }]))
});

check("snapshot ok", snapshot.ok === true && snapshot.pageCount === 3);
check("snapshot exposes corpus evidence", snapshot.corpus.benchmarkStatus === "available" && snapshot.corpus.nearDuplicateCandidateCount >= 1);
check("snapshot creates contextual review tasks", snapshot.tasks.some((task) => task.source === "content_quality_agent" && task.category === "content_quality_manual_review"));
check("visible changes require UX Guard", snapshot.tasks.every((task) => task.changeType === "visible_copy" && task.uxGuardRequired === true && task.automationPermission === "propose"));
check("quality task proof has result boundary", snapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing" && task.proof.note.includes("does not prove")));
check("integrity rejects Google score interpretation", snapshot.integrity.join(" ").includes("not a Google score") && snapshot.integrity.join(" ").includes("capped at P2"));
check("no task prescribes uniform expansion", snapshot.tasks.every((task) => !/add more words|expand to|word minimum/i.test(task.how)));

const unavailableRenderedPages = ["a", "b", "c"].map((slug) => ({
  url: `https://example.com/unavailable-${slug}`,
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  fetchState: "unavailable",
  bodyObserved: false,
  title: "Residual stale title",
  h1: "Residual stale heading",
  wordCount: 900,
  text: "Residual stale duplicate text must not enter the content corpus.",
  renderedEvidence: {
    requested: true,
    captureState: "unavailable",
    failureCode: "navigation_timeout",
    failureReason: "Fixture timeout."
  },
  renderComparison: { state: "needs_data", classification: null }
}));
const unavailableSnapshot = buildContentQualitySnapshot({
  siteAudits: [{ host: "example.com", createdAt: "2026-07-31T00:00:00.000Z", pages: unavailableRenderedPages }]
}, {
  host: "example.com",
  generatedAt: "2026-07-31T00:01:00.000Z",
  pageTypeMappings: Object.fromEntries(unavailableRenderedPages.map((page) => [page.url, { pageType: "editorial_blog", source: "manual" }]))
});
check("unavailable render residue cannot create scores or tasks", unavailableSnapshot.rows.every((row) => row.reviewStatus === "needs_data" && row.qualityScore === null && row.helpfulContentRisk === "unknown" && row.taskEligible === false) && unavailableSnapshot.taskCount === 0);
check("unavailable render residue cannot enter duplicate corpus", unavailableSnapshot.corpus.comparablePages === 0 && unavailableSnapshot.corpus.nearDuplicateCandidateCount === 0 && unavailableSnapshot.corpus.benchmarkStatus === "needs_data");

const partialPage = {
  url: "https://example.com/partial-render",
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  fetchState: "available",
  bodyObserved: true,
  rawHtmlHash: "a".repeat(64),
  title: "Raw title",
  h1: "Raw heading",
  wordCount: 500,
  text: "Complete raw text that must not authorize a final-DOM content score when the requested browser attempt is partial.",
  renderedEvidence: {
    requested: true,
    collector: "local_headless_chromium_cdp",
    requestedUrl: "https://example.com/partial-render",
    finalUrl: "https://example.com/partial-render",
    captureState: "partial",
    browser: { name: "Fixture Chrome", version: "1" },
    startedAt: "2026-07-31T00:00:00.000Z",
    completedAt: "2026-07-31T00:00:01.000Z",
    renderedDomHash: "b".repeat(64),
    renderedDomBytes: 100,
    snapshot: { title: "Rendered positive title", h1: "", h1Count: 0, wordCount: 0, schemaCount: 0 },
    snapshotHash: hashRenderSnapshot({ title: "Rendered positive title", h1: "", h1Count: 0, wordCount: 0, schemaCount: 0 }),
    captureProvenance: { origin: "verified_fixture", captureId: "fixture_partial_content", collectorRunId: "verify-content-quality", trustedForLocalCapture: true },
    consoleErrors: [],
    pageErrors: [{ message: "fixture runtime error" }],
    criticalResourceFailures: [],
    blockedRequestCount: 0,
    blockedRequests: [],
    requestEnforcementFailures: [],
    targetSetupFailures: [],
    attachedTargetTypes: ["page"],
    mainDocumentResponse: { url: "https://example.com/partial-render", status: 200, mimeType: "text/html" },
    processExit: { clean: true, closeObserved: true },
    profileCleanup: { state: "removed" },
    networkEnforcementState: "observed_subset",
    networkEnforcementBoundary: "Fixture scope only.",
    navigationUrlObserved: true,
    failureCode: "page_runtime_errors_observed",
    failureReason: "Fixture runtime error."
  }
};
partialPage.renderComparison = buildRawRenderedComparison(partialPage, partialPage.renderedEvidence);
const partialRow = scorePageQuality(partialPage);
check("partial render reports only positive field presence and blocks negative inference", partialRow.reviewStatus === "needs_data" && partialRow.qualityScore === null && partialRow.taskEligible === false
  && partialRow.signals.some((signal) => signal.signalId === "title_presence" && signal.status === "positive")
  && partialRow.signals.some((signal) => signal.signalId === "heading_observation" && signal.status === "needs_data"));

function completeRenderedPage(overrides = {}) {
  const url = overrides.url || "https://example.com/complete-render";
  const raw = {
    url,
    requestedUrl: url,
    fetchState: "available",
    bodyObserved: true,
    rawHtmlHash: "c".repeat(64),
    title: "",
    description: "",
    canonical: url,
    robots: "index,follow",
    h1: "",
    h1Count: 0,
    headingCount: 0,
    wordCount: 0,
    contentCharacterCount: 0,
    outlinks: 0,
    links: [],
    schemaCount: 0,
    invalidSchemaCount: 0,
    schemaTypes: [],
    pageType: "editorial_blog",
    pageTypeSource: "manual"
  };
  const renderedEvidence = {
    schemaVersion: "1.0",
    collector: "local_headless_chromium_cdp",
    requested: true,
    requestedUrl: url,
    finalUrl: url,
    captureState: "available",
    browser: { name: "Fixture Chrome", version: "150.0.0.0", executable: "/fixture/chrome" },
    startedAt: "2026-07-31T00:00:00.000Z",
    completedAt: "2026-07-31T00:00:01.000Z",
    renderedDomHash: "d".repeat(64),
    renderedDomBytes: 4096,
    snapshot: {
      title: "Rendered product title",
      description: "Rendered description",
      canonical: url,
      robots: "index,follow",
      h1: "Rendered primary heading",
      h1Count: 1,
      headingCount: 2,
      wordCount: 420,
      contentCharacterCount: 2400,
      linkCount: 1,
      links: ["https://example.com/next"],
      schemaCount: 1,
      invalidSchemaCount: 0,
      schemaTypes: ["WebPage"]
    },
    consoleErrors: [],
    pageErrors: [],
    criticalResourceFailures: [],
    blockedRequestCount: 0,
    blockedRequests: [],
    requestEnforcementFailures: [],
    targetSetupFailures: [],
    attachedTargetTypes: ["page"],
    diagnostics: [],
    mainDocumentResponse: { url, status: 200, mimeType: "text/html" },
    processExit: { clean: true, exitCode: 0, closeObserved: true },
    profileCleanup: { state: "removed", path: "/fixture/profile" },
    networkEnforcementState: "observed_subset",
    networkEnforcementBoundary: "Fixture validates receipt shape only.",
    navigationUrlObserved: true,
    failureCode: null,
    failureReason: null,
    ...overrides.renderedEvidence
  };
  renderedEvidence.snapshotHash = overrides.renderedEvidence?.snapshotHash || hashRenderSnapshot(renderedEvidence.snapshot);
  renderedEvidence.captureProvenance = overrides.renderedEvidence?.captureProvenance || { origin: "verified_fixture", captureId: `fixture_complete_${url}`, collectorRunId: "verify-content-quality", trustedForLocalCapture: true };
  return { ...raw, ...overrides.page, renderedEvidence, renderComparison: buildRawRenderedComparison(raw, renderedEvidence) };
}

const completeRenderRow = scorePageQuality(completeRenderedPage());
check("only a complete same-document render receipt overrides raw fields", completeRenderRow.assessmentScope === "validated_complete_rendered"
  && completeRenderRow.title === "Rendered product title"
  && completeRenderRow.h1 === "Rendered primary heading"
  && completeRenderRow.wordCount === 420
  && !completeRenderRow.signals.some((signal) => ["title_presence", "heading_observation"].includes(signal.signalId) && signal.status === "risk"));
check("rendered structural snapshot never masquerades as full duplicate corpus", completeRenderRow.corpusSignals.benchmarkStatus === "needs_data" && completeRenderRow.corpusSignals.nearDuplicateCandidateIds.length === 0);

const forgedAvailableRow = scorePageQuality(completeRenderedPage({
  url: "https://example.com/forged-available",
  renderedEvidence: {
    mainDocumentResponse: null,
    snapshot: { title: "Forged rich title", h1: "Forged rich heading", wordCount: 999 },
    validation: { candidatePass: true, canOverrideRaw: true }
  }
}));
check("consumer revalidates and rejects forged available validation flags", forgedAvailableRow.reviewStatus === "needs_data"
  && forgedAvailableRow.qualityScore === null
  && forgedAvailableRow.taskEligible === false
  && forgedAvailableRow.title === ""
  && forgedAvailableRow.h1 === ""
  && forgedAvailableRow.signals.some((signal) => signal.signalId === "title_presence" && signal.status === "needs_data"));

const notRequestedRow = scorePageQuality({
  url: "https://example.com/not-requested",
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  fetchState: "unavailable",
  bodyObserved: false,
  title: "Stale raw title",
  h1: "Stale raw heading",
  wordCount: 800,
  text: "Stale raw content must not survive an unavailable current observation.",
  renderedEvidence: {
    requested: false,
    captureState: "not_requested",
    failureCode: "not_requested",
    snapshot: { title: "Malicious leftover title", h1: "Malicious leftover heading", wordCount: 2000 }
  }
});
check("not-requested render and stale raw values remain unknown", notRequestedRow.evidenceStatus === "not_requested"
  && notRequestedRow.reviewStatus === "needs_data"
  && notRequestedRow.qualityScore === null
  && notRequestedRow.title === ""
  && notRequestedRow.h1 === ""
  && notRequestedRow.taskEligible === false);

const unavailableDemand = scorePageQuality({
  url: "https://example.com/unavailable-demand",
  pageType: "editorial_blog",
  pageTypeSource: "manual",
  title: "Observed title",
  h1: "Observed heading",
  wordCount: 200,
  text: "Observed body text for a direct legacy fixture.",
  demandEvidence: { evidenceStatus: "unavailable", query: "must not count" },
  conversionEvidence: { status: "needs_data", taskSuccessRate: 0.8 }
});
check("unavailable demand and conversion objects do not become known evidence", unavailableDemand.signals.some((signal) => signal.signalId === "demand_evidence" && signal.status === "needs_data")
  && unavailableDemand.signals.some((signal) => signal.signalId === "conversion_evidence" && signal.status === "needs_data"));

const staleConflictUrl = "https://example.com/stale-conflict";
const staleConflict = buildContentQualitySnapshot({
  audits: [{
    url: staleConflictUrl,
    raw: {
      url: staleConflictUrl,
      title: "Old rich title",
      description: "Old rich description",
      headings: [{ tag: "H1", text: "Old rich heading" }],
      wordCount: 900,
      visibleTextSample: "Old rich duplicate body text should not refill the new failed observation."
    }
  }],
  siteAudits: [{
    host: "example.com",
    createdAt: "2026-07-31T00:00:00.000Z",
    pages: [{
      url: staleConflictUrl,
      fetchState: "unavailable",
      bodyObserved: false,
      title: "",
      description: "",
      h1: "",
      wordCount: null,
      renderedEvidence: { requested: true, captureState: "unavailable", failureCode: "navigation_timeout", failureReason: "timeout" }
    }]
  }]
}, {
  host: "example.com",
  pageTypeMappings: { [staleConflictUrl]: { pageType: "editorial_blog", source: "manual" } }
});
check("latest failed site observation cannot be field-filled by stale page audit", staleConflict.rows.length === 1
  && staleConflict.rows[0].qualityScore === null
  && staleConflict.rows[0].title === ""
  && staleConflict.rows[0].h1 === ""
  && staleConflict.taskCount === 0
  && staleConflict.corpus.comparablePages === 0);

const metadataOnlyCorpus = buildContentCorpus(["one", "two", "three"].map((slug) => ({
  url: `https://example.com/metadata-${slug}`,
  observationSource: "site_audit",
  fetchState: "available",
  bodyObserved: true,
  pageType: "editorial_blog",
  title: "Repeated metadata phrase for a sampled page",
  description: "Repeated metadata description for a sampled page",
  h1: "Repeated metadata heading",
  wordCount: 500,
  visibleTextSample: "This is only a bounded sample, not a complete main-content artifact."
})));
check("metadata and truncated samples cannot manufacture a duplicate corpus", metadataOnlyCorpus.comparablePages === 0
  && metadataOnlyCorpus.benchmarkStatus === "needs_data"
  && metadataOnlyCorpus.nearDuplicateCandidates.length === 0);

const truncatedCorpus = buildContentCorpus(["one", "two", "three"].map((slug) => ({
  url: `https://example.com/truncated-${slug}`,
  observationSource: "site_audit",
  fetchState: "available",
  bodyObserved: true,
  pageType: "editorial_blog",
  title: `Truncated ${slug}`,
  mainContentEvidence: {
    state: "available",
    truncated: true,
    text: "Repeated truncated content must not support a percentile or no-duplicate conclusion."
  }
})));
check("truncated full-text artifacts stay outside corpus", truncatedCorpus.comparablePages === 0 && truncatedCorpus.benchmarkStatus === "needs_data");

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

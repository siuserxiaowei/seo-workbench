import { createHash } from "node:crypto";

const RENDER_STATES = new Set(["available", "partial", "unavailable", "not_requested", "needs_data"]);
const HTML_MIME_TYPES = new Set(["text/html", "application/xhtml+xml"]);
const MATERIAL_FIELDS = [
  "title", "description", "canonical", "robots", "h1", "h1Count",
  "headingCount", "wordCount", "contentCharacterCount", "contentFingerprint",
  "linkCount", "links", "linkDetails", "imageCount", "missingAlt", "canonicalCount",
  "schemaCount", "invalidSchemaCount", "schemaTypes", "hreflangs",
  "mixedContentCount"
];
const COUNT_ABSENCE_FIELDS = new Set(["h1Count", "headingCount", "wordCount", "contentCharacterCount", "linkCount", "imageCount", "missingAlt", "schemaCount", "invalidSchemaCount", "mixedContentCount"]);
const REQUIRED_ARRAY_RECEIPTS = [
  "consoleErrors", "pageErrors", "criticalResourceFailures", "blockedRequests",
  "requestEnforcementFailures", "targetSetupFailures", "attachedTargetTypes"
];
const TRUSTED_CAPTURE_ORIGINS = new Set(["local_runtime", "verified_fixture"]);

function normalizeRenderEvidence(value, options = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const requested = triStateBoolean(value.requested);
  const sourceCaptureState = normalizedString(value.captureState || value.declaredCaptureState || value.sourceCaptureState).toLowerCase();
  const declaredCaptureState = RENDER_STATES.has(sourceCaptureState)
    ? sourceCaptureState
    : requested === false
      ? "not_requested"
      : "needs_data";
  const normalized = {
    schemaVersion: normalizedString(value.schemaVersion) || "1.0",
    collector: nullableString(value.collector),
    requested,
    requestedUrl: normalizeAbsoluteUrl(value.requestedUrl),
    finalUrl: normalizeAbsoluteUrl(value.finalUrl),
    sourceCaptureState: declaredCaptureState,
    declaredCaptureState,
    captureState: declaredCaptureState,
    browser: normalizeBrowser(value.browser),
    startedAt: nullableString(value.startedAt),
    completedAt: nullableString(value.completedAt),
    timeoutMs: nullableNonnegativeNumber(value.timeoutMs),
    settleTimeMs: nullableNonnegativeNumber(value.settleTimeMs),
    renderedDomHash: nullableString(value.renderedDomHash),
    renderedDomBytes: nullableNonnegativeNumber(value.renderedDomBytes),
    snapshotHash: nullableString(value.snapshotHash),
    snapshot: isPlainObject(value.snapshot) ? cloneValue(value.snapshot) : null,
    captureProvenance: normalizeCaptureProvenance(value.captureProvenance, options),
    consoleErrors: nullableArray(value.consoleErrors, 50),
    pageErrors: nullableArray(value.pageErrors, 50),
    criticalResourceFailures: nullableArray(value.criticalResourceFailures, 100),
    blockedRequestCount: nullableNonnegativeNumber(value.blockedRequestCount),
    policyBlockedRequestCount: nullableNonnegativeNumber(value.policyBlockedRequestCount),
    needsDataRequestCount: nullableNonnegativeNumber(value.needsDataRequestCount),
    blockedRequests: nullableArray(value.blockedRequests, 100),
    requestEnforcementFailures: nullableArray(value.requestEnforcementFailures, 100),
    targetSetupFailures: nullableArray(value.targetSetupFailures, 100),
    attachedTargetTypes: nullableStringArray(value.attachedTargetTypes),
    diagnostics: nullableArray(value.diagnostics, 50),
    mainDocumentResponse: normalizeMainDocumentResponse(value.mainDocumentResponse),
    subframeDocumentFailureCount: nullableNonnegativeNumber(value.subframeDocumentFailureCount),
    processExit: normalizeProcessExit(value.processExit),
    profileCleanup: normalizeProfileCleanup(value.profileCleanup),
    networkPolicy: isPlainObject(value.networkPolicy) ? cloneValue(value.networkPolicy) : null,
    networkEnforcementState: nullableString(value.networkEnforcementState),
    navigationUrlObserved: triStateBoolean(value.navigationUrlObserved),
    readyState: nullableString(value.readyState),
    failureCode: nullableString(value.failureCode),
    failureReason: nullableString(value.failureReason),
    observedScope: nullableString(value.observedScope),
    networkEnforcementBoundary: nullableString(value.networkEnforcementBoundary),
    inferenceBoundary: nullableString(value.inferenceBoundary),
    validation: isPlainObject(value.validation) ? cloneValue(value.validation) : null
  };
  const truth = auditRenderEvidence(normalized);
  normalized.captureState = truth.state;
  normalized.fieldEvidence = truth.fieldEvidence;
  normalized.validation = {
    candidatePass: truth.candidatePass,
    canOverrideRaw: truth.canOverrideRaw,
    problems: [...truth.problems],
    strongestPermittedConclusion: truth.strongestPermittedConclusion,
    inferenceBoundary: truth.inferenceBoundary
  };
  // Preserve a producer-declared partial receipt with no reason as invalid.
  // Filling these fields here would make the validator unable to distinguish
  // a real observed failure from a synthetic normalization default.
  if (truth.state === "partial" && declaredCaptureState !== "partial" && !normalized.failureCode) normalized.failureCode = "render_truth_incomplete";
  if (truth.state === "partial" && declaredCaptureState !== "partial" && !normalized.failureReason) {
    normalized.failureReason = truth.problems.length
      ? `Rendered DOM was captured, but the evidence receipt is incomplete: ${truth.problems.join("; ")}`
      : "Rendered DOM was captured only as partial evidence.";
  }
  normalized.inferenceBoundary = truth.inferenceBoundary;
  return normalized;
}

function auditRenderEvidence(value) {
  const evidence = value && value.declaredCaptureState
    ? value
    : normalizeRenderEvidenceShape(value);
  if (!evidence) return emptyTruth("needs_data", ["render_evidence_missing"]);
  const declared = evidence.declaredCaptureState;
  if (declared === "not_requested") {
    return evidence.requested === false
      ? emptyTruth("not_requested", [])
      : emptyTruth("needs_data", ["render_request_state_unknown"]);
  }
  if (declared === "unavailable") return emptyTruth("unavailable", evidence.failureCode ? [] : ["unavailable_reason_missing"]);
  if (declared === "needs_data") {
    const declaredProblems = Array.isArray(evidence.validation?.problems) ? evidence.validation.problems : [];
    return emptyTruth("needs_data", declaredProblems.length ? declaredProblems : ["render_capture_needs_data"]);
  }

  const problems = availableReceiptProblems(evidence);
  const partialProblems = partialReceiptProblems(evidence);
  const hasDirectDomReceipt = partialProblems.length === 0;
  const state = declared === "available" && problems.length === 0
    ? "available"
    : hasDirectDomReceipt
      ? "partial"
      : "needs_data";
  const fieldEvidence = buildFieldEvidence(evidence.snapshot, state);
  const candidatePass = state === "available";
  return {
    state,
    candidatePass,
    canOverrideRaw: candidatePass,
    problems: state === "partial" ? uniqueStrings([...problems, ...partialProblems]) : problems,
    fieldEvidence,
    strongestPermittedConclusion: candidatePass
      ? "A complete local Chrome/CDP receipt supports the saved rendered-DOM observations for this capture."
      : state === "partial"
        ? "Only positive fields directly present in this incomplete, identity-bound local browser capture may be reported."
        : "No rendered-DOM field conclusion is permitted from this evidence state.",
    inferenceBoundary: renderInferenceBoundary(state)
  };
}

function normalizeRenderComparison(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const state = value.state === "observed" ? "observed" : "needs_data";
  const classification = state === "observed" && ["observed_render_delta", "no_observed_render_delta"].includes(value.classification)
    ? value.classification
    : null;
  return {
    state,
    classification,
    comparisonScope: ["complete", "positive_observations_only"].includes(value.comparisonScope) ? value.comparisonScope : null,
    rawObserved: triStateBoolean(value.rawObserved),
    renderedObserved: triStateBoolean(value.renderedObserved),
    rawFinalUrl: normalizeAbsoluteUrl(value.rawFinalUrl),
    renderedFinalUrl: normalizeAbsoluteUrl(value.renderedFinalUrl),
    raw: isPlainObject(value.raw) ? cloneValue(value.raw) : null,
    rendered: isPlainObject(value.rendered) ? cloneValue(value.rendered) : null,
    changedFields: normalizedFieldArray(value.changedFields),
    additions: normalizedFieldArray(value.additions),
    removals: normalizedFieldArray(value.removals),
    suppressedFields: normalizedFieldArray(value.suppressedFields),
    unknownFields: normalizedFieldArray(value.unknownFields),
    strongestPermittedConclusion: nullableString(value.strongestPermittedConclusion),
    boundary: nullableString(value.boundary)
  };
}

function buildRawRenderedComparison(rawPage = {}, renderEvidence = {}) {
  const evidence = normalizeRenderEvidence(renderEvidence);
  const truth = evidence ? auditRenderEvidence(evidence) : emptyTruth("needs_data", ["render_evidence_missing"]);
  const rawObserved = rawPage.bodyObserved === true && rawPage.fetchState === "available";
  const renderedObserved = ["available", "partial"].includes(truth.state) && isPlainObject(evidence?.snapshot);
  const raw = rawObserved ? rawSnapshot(rawPage) : null;
  const rendered = renderedObserved ? cloneValue(evidence.snapshot) : null;
  if (!raw || !rendered) return needsDataComparison(rawObserved, renderedObserved, "No raw-versus-rendered comparison is available.", "Missing raw or rendered evidence cannot be treated as no change, no JavaScript dependency, or a search indexing problem.");

  const rawFinalUrl = normalizeAbsoluteUrl(rawPage.url || rawPage.finalUrl || rawPage.requestedUrl);
  const renderedFinalUrl = normalizeAbsoluteUrl(evidence.finalUrl);
  if (!rawFinalUrl || !renderedFinalUrl || normalizeComparableUrl(rawFinalUrl) !== normalizeComparableUrl(renderedFinalUrl)) {
    return {
      ...needsDataComparison(true, true, "Raw and rendered captures do not prove that the same final document URL was compared.", "Different or unknown final URLs cannot be treated as a JavaScript render delta; align the URL, redirect, session, locale, and consent state before comparing fields."),
      rawFinalUrl,
      renderedFinalUrl
    };
  }

  if (truth.state === "partial") {
    const additions = [];
    const changedFields = [];
    const suppressedFields = [];
    for (const field of MATERIAL_FIELDS) {
      const renderedField = truth.fieldEvidence[field];
      if (!renderedField || renderedField.state !== "observed") {
        suppressedFields.push(field);
        continue;
      }
      if (!isComparableValue(raw[field])) {
        suppressedFields.push(field);
        continue;
      }
      if (isAbsentField(raw[field], field) && !isAbsentField(rendered[field], field)) {
        additions.push(field);
        changedFields.push(field);
      } else if (!isAbsentField(raw[field], field) && isSafePositiveDifference(raw[field], rendered[field])) {
        changedFields.push(field);
      } else if (!sameObservedValue(raw[field], rendered[field])) {
        suppressedFields.push(field);
      }
    }
    if (!changedFields.length) {
      return {
        ...needsDataComparison(true, true, "The partial browser capture contains no safe positive raw/rendered delta.", "Absence, removal, and no-change conclusions are suppressed for partial captures."),
        raw,
        rendered,
        rawFinalUrl,
        renderedFinalUrl,
        comparisonScope: "positive_observations_only",
        suppressedFields
      };
    }
    return {
      state: "observed",
      classification: "observed_render_delta",
      comparisonScope: "positive_observations_only",
      rawObserved: true,
      renderedObserved: true,
      rawFinalUrl,
      renderedFinalUrl,
      raw,
      rendered,
      changedFields: uniqueStrings(changedFields),
      additions: uniqueStrings(additions),
      removals: [],
      suppressedFields: uniqueStrings(suppressedFields),
      unknownFields: [],
      strongestPermittedConclusion: `The incomplete local browser capture directly observed a positive change in: ${uniqueStrings(changedFields).join(", ")}.`,
      boundary: "This partial comparison suppresses absence, removal, and no-change conclusions. It is not Googlebot, indexing, ranking, traffic, or outcome evidence."
    };
  }

  if (truth.state !== "available") return needsDataComparison(true, false, "Validated rendered evidence is unavailable.", truth.inferenceBoundary);
  // Fields which were not captured by either parser are unknown, not a
  // statement that JavaScript changed the page. Compare the common observed
  // surface and retain the omitted fields as scoped unknowns.
  const comparableFields = MATERIAL_FIELDS.filter((field) => isComparableValue(raw[field]) && isComparableValue(rendered[field]));
  const unknownFields = MATERIAL_FIELDS.filter((field) => !isComparableValue(raw[field]) || !isComparableValue(rendered[field]));
  if (!comparableFields.length) {
    return {
      ...needsDataComparison(true, true, "Raw and rendered captures do not share a comparable SEO-field surface.", "No common observed fields means JavaScript comparison remains unknown; it cannot be treated as no change or an SEO issue."),
      raw,
      rendered,
      rawFinalUrl,
      renderedFinalUrl,
      comparisonScope: "complete",
      unknownFields
    };
  }
  const changedFields = comparableFields.filter((field) => !sameObservedValue(raw[field], rendered[field]));
  const additions = comparableFields.filter((field) => isAbsentField(raw[field], field) && !isAbsentField(rendered[field], field));
  const removals = comparableFields.filter((field) => !isAbsentField(raw[field], field) && isAbsentField(rendered[field], field));
  return {
    state: "observed",
    classification: changedFields.length ? "observed_render_delta" : "no_observed_render_delta",
    comparisonScope: "complete",
    rawObserved: true,
    renderedObserved: true,
    rawFinalUrl,
    renderedFinalUrl,
    raw,
    rendered,
    changedFields,
    additions,
    removals,
    suppressedFields: [],
    unknownFields,
    strongestPermittedConclusion: changedFields.length
      ? `The complete local browser capture differs from fetched HTML in: ${changedFields.join(", ")}.`
      : "No delta was observed across the shared raw/rendered SEO-field surface.",
    boundary: unknownFields.length
      ? `Some fields were not comparable (${unknownFields.join(", ")}); they remain unknown. This comparison does not prove how Google rendered, indexed, ranked, or valued the page, and it does not prove that a change will improve traffic.`
      : "This comparison does not prove how Google rendered, indexed, ranked, or valued the page, and it does not prove that a change will improve traffic."
  };
}

function buildRenderTruth({ rawPage = {}, renderedEvidence = null, renderComparison = null } = {}) {
  const evidence = normalizeRenderEvidence(renderedEvidence);
  const evidenceTruth = evidence ? auditRenderEvidence(evidence) : emptyTruth("needs_data", ["render_evidence_missing"]);
  const computedComparison = evidence ? buildRawRenderedComparison(rawPage, evidence) : needsDataComparison(false, false, "Rendered evidence is missing.", renderInferenceBoundary("needs_data"));
  const suppliedComparison = normalizeRenderComparison(renderComparison);
  const comparisonMatches = suppliedComparison
    ? comparisonEquivalent(suppliedComparison, computedComparison)
    : computedComparison.state !== "observed";
  const comparison = comparisonMatches ? computedComparison : {
    ...needsDataComparison(computedComparison.rawObserved === true, computedComparison.renderedObserved === true, "The saved raw/rendered comparison does not match the current page and rendered artifact.", "A stale or forged comparison cannot authorize rendered-field substitution or a JavaScript SEO conclusion."),
    rawFinalUrl: computedComparison.rawFinalUrl || null,
    renderedFinalUrl: computedComparison.renderedFinalUrl || null
  };
  const problems = [...evidenceTruth.problems];
  if (!comparisonMatches) problems.push("render_comparison_mismatch");
  if (evidenceTruth.state === "partial" && (!evidence?.failureCode || !evidence?.failureReason)) problems.push("partial_capture_reason_missing");
  return {
    state: evidenceTruth.state,
    candidatePass: evidenceTruth.candidatePass && comparisonMatches && comparison.state === "observed",
    canOverrideRaw: evidenceTruth.canOverrideRaw && comparisonMatches && comparison.state === "observed",
    problems: uniqueStrings(problems),
    fieldEvidence: evidenceTruth.fieldEvidence,
    renderedEvidence: evidence,
    comparison,
    comparisonMatches,
    strongestPermittedConclusion: evidenceTruth.strongestPermittedConclusion,
    inferenceBoundary: evidenceTruth.inferenceBoundary
  };
}

function availableReceiptProblems(evidence) {
  const problems = partialReceiptProblems(evidence);
  for (const field of ["pageErrors", "criticalResourceFailures", "blockedRequests", "requestEnforcementFailures", "targetSetupFailures"]) {
    if (Array.isArray(evidence[field]) && evidence[field].length) problems.push(`${field}_unresolved`);
  }
  if (evidence.failureCode || evidence.failureReason) problems.push("unresolved_capture_failure");
  return uniqueStrings(problems);
}

function partialReceiptProblems(evidence) {
  const problems = [];
  if (evidence.requested !== true) problems.push("render_request_not_confirmed");
  if (evidence.collector !== "local_headless_chromium_cdp") problems.push("collector_identity_unconfirmed");
  if (!trustedCaptureProvenance(evidence.captureProvenance)) problems.push("capture_provenance_untrusted");
  if (!evidence.requestedUrl) problems.push("requested_url_missing");
  if (!evidence.finalUrl || evidence.navigationUrlObserved !== true) problems.push("final_url_unconfirmed");
  if (!evidence.browser?.name || !evidence.browser?.version) problems.push("browser_identity_incomplete");
  if (!validOrderedTimestamps(evidence.startedAt, evidence.completedAt)) problems.push("capture_timestamps_invalid");
  if (!isSha256(evidence.renderedDomHash) || !(evidence.renderedDomBytes > 0) || !isPlainObject(evidence.snapshot)) {
    problems.push("rendered_dom_receipt_incomplete");
  }
  if (!isSha256(evidence.snapshotHash) || !isPlainObject(evidence.snapshot) || evidence.snapshotHash !== sha256(stableJson(evidence.snapshot))) {
    problems.push("rendered_snapshot_hash_mismatch");
  }
  const response = evidence.mainDocumentResponse;
  if (!response || !response.url || response.status == null) problems.push("main_document_response_missing");
  else {
    if (response.status < 200 || response.status >= 400) problems.push("main_document_response_unsuccessful");
    if (!HTML_MIME_TYPES.has(normalizeMime(response.mimeType))) problems.push("main_document_mime_not_html");
    if (!evidence.finalUrl || normalizeComparableUrl(response.url) !== normalizeComparableUrl(evidence.finalUrl)) problems.push("main_document_final_url_mismatch");
    // `verified_fixture` uses a synthetic local-runtime origin after crawler
    // normalization. Its trust comes from the fixture provenance, so it does
    // not claim CDP-only opaque frame/loader IDs that fixtures cannot observe.
    const trustedRuntimeReceipt = evidence.captureProvenance?.origin === "local_runtime"
      && evidence.captureProvenance?.collectorRunId !== "verify-javascript-renderer";
    if (trustedRuntimeReceipt && !isSha256(response.urlHash)) problems.push("main_document_url_hash_missing");
    if (trustedRuntimeReceipt && !isSha256(response.loaderIdHash)) problems.push("main_document_loader_hash_missing");
    if (trustedRuntimeReceipt && !isSha256(response.frameIdHash)) problems.push("main_document_frame_hash_missing");
  }
  for (const field of REQUIRED_ARRAY_RECEIPTS) {
    if (!Array.isArray(evidence[field])) problems.push(`${field}_receipt_missing`);
  }
  if (evidence.blockedRequestCount == null || !Array.isArray(evidence.blockedRequests) || evidence.blockedRequestCount !== evidence.blockedRequests.length) problems.push("blocked_request_count_unreconciled");
  if (evidence.captureProvenance?.origin === "local_runtime" && evidence.subframeDocumentFailureCount == null) problems.push("subframe_failure_receipt_missing");
  if (!["observed_subset", "complete_surface"].includes(evidence.networkEnforcementState)) problems.push("network_enforcement_state_unconfirmed");
  if (!Array.isArray(evidence.attachedTargetTypes) || !evidence.attachedTargetTypes.includes("page")) problems.push("page_target_receipt_missing");
  if (!evidence.networkEnforcementBoundary) problems.push("network_enforcement_boundary_missing");
  if (evidence.processExit?.closeObserved !== true || evidence.processExit?.clean !== true) problems.push("browser_process_exit_unconfirmed");
  if (evidence.profileCleanup?.state !== "removed") problems.push("browser_profile_cleanup_unconfirmed");
  return uniqueStrings(problems);
}

function buildFieldEvidence(snapshot, state) {
  if (!isPlainObject(snapshot)) return {};
  const rows = {};
  for (const [field, value] of Object.entries(snapshot)) {
    const observed = state === "available" || state === "partial" && isPositiveObservation(value, field);
    rows[field] = {
      state: observed ? "observed" : "unknown",
      value: observed ? cloneValue(value) : null,
      reason: observed ? (state === "available" ? "complete_capture" : "positive_presence_in_partial_capture") : "partial_capture_absence_suppressed"
    };
  }
  return rows;
}

function isPositiveObservation(value, field) {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value) && (COUNT_ABSENCE_FIELDS.has(field) ? value > 0 : true);
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "boolean") return value === true;
  return isPlainObject(value) && Object.keys(value).length > 0;
}

function rawSnapshot(page = {}) {
  return {
    domHash: nullableString(page.rawHtmlHash),
    title: page.title ?? null,
    description: page.description ?? null,
    canonical: page.canonical ?? null,
    robots: page.robots ?? null,
    h1: page.h1 ?? null,
    h1Count: observedNumber(page.h1Count),
    headingCount: observedNumber(page.headingCount),
    wordCount: observedNumber(page.wordCount),
    contentCharacterCount: observedNumber(page.contentCharacterCount),
    contentFingerprint: page.contentFingerprint ?? null,
    linkCount: observedNumber(page.outlinks),
    links: observedStringSet(page.links),
    linkDetails: observedStructuredArray(page.linkDetails),
    imageCount: observedNumber(page.imageCount),
    missingAlt: observedNumber(page.missingAlt),
    canonicalCount: observedNumber(page.canonicalCount),
    schemaCount: observedNumber(page.schemaCount),
    invalidSchemaCount: observedNumber(page.invalidSchemaCount),
    schemaTypes: observedStringSet(page.schemaTypes),
    hreflangs: observedStructuredArray(page.hreflangs),
    mixedContentCount: observedNumber(page.mixedContentCount)
  };
}

function needsDataComparison(rawObserved, renderedObserved, strongestPermittedConclusion, boundary) {
  return {
    state: "needs_data",
    classification: null,
    comparisonScope: null,
    rawObserved: Boolean(rawObserved),
    renderedObserved: Boolean(renderedObserved),
    rawFinalUrl: null,
    renderedFinalUrl: null,
    raw: null,
    rendered: null,
    changedFields: [],
    additions: [],
    removals: [],
    suppressedFields: [],
    unknownFields: [],
    strongestPermittedConclusion,
    boundary
  };
}

function comparisonEquivalent(supplied, computed) {
  if (supplied.state !== computed.state || supplied.classification !== computed.classification) return false;
  if ((supplied.comparisonScope || null) !== (computed.comparisonScope || null)) return false;
  if (!sameStringSet(supplied.changedFields, computed.changedFields) || !sameStringSet(supplied.additions, computed.additions) || !sameStringSet(supplied.removals, computed.removals)) return false;
  if (computed.state !== "observed") return true;
  if (!supplied.raw || !supplied.rendered) return false;
  return stableJson(supplied.raw) === stableJson(computed.raw) && stableJson(supplied.rendered) === stableJson(computed.rendered);
}

function emptyTruth(state, problems) {
  return {
    state,
    candidatePass: false,
    canOverrideRaw: false,
    problems: [...problems],
    fieldEvidence: {},
    strongestPermittedConclusion: "No rendered-DOM field conclusion is permitted from this evidence state.",
    inferenceBoundary: renderInferenceBoundary(state)
  };
}

function renderInferenceBoundary(state) {
  if (state === "available") return "This complete receipt proves only what one local Chrome/CDP capture observed at that time; it is not Googlebot rendering, indexing, ranking, traffic, conversion, or causal evidence.";
  if (state === "partial") return "Only positive additions or changes directly present in this identity-bound incomplete capture may be reported. Absence, removal, no-change, page health, and automatic repair conclusions are prohibited.";
  if (state === "not_requested") return "JavaScript rendering was not requested; rendered fields and JavaScript SEO conclusions remain unmeasured.";
  return "No rendered SEO field, health conclusion, JavaScript issue, or remediation task may be inferred from this evidence state.";
}

function normalizeRenderEvidenceShape(value) {
  return normalizeRenderEvidence(value);
}

function normalizeBrowser(value) {
  return isPlainObject(value) ? {
    name: nullableString(value.name),
    version: nullableString(value.version),
    executable: nullableString(value.executable)
  } : { name: null, version: null, executable: null };
}

function normalizeMainDocumentResponse(value) {
  return isPlainObject(value) ? {
    url: normalizeAbsoluteUrl(value.url),
    urlHash: isSha256(value.urlHash) ? normalizedString(value.urlHash).toLowerCase() : null,
    loaderIdHash: isSha256(value.loaderIdHash) ? normalizedString(value.loaderIdHash).toLowerCase() : null,
    frameIdHash: isSha256(value.frameIdHash) ? normalizedString(value.frameIdHash).toLowerCase() : null,
    status: nullableNonnegativeNumber(value.status),
    mimeType: nullableString(value.mimeType)
  } : null;
}

function normalizeProcessExit(value) {
  return isPlainObject(value) ? {
    clean: triStateBoolean(value.clean),
    exitCode: nullableInteger(value.exitCode),
    signal: nullableString(value.signal),
    terminatedAfterCapture: triStateBoolean(value.terminatedAfterCapture),
    closeObserved: triStateBoolean(value.closeObserved),
    terminationStage: nullableString(value.terminationStage),
    sigtermSent: triStateBoolean(value.sigtermSent),
    sigkillSent: triStateBoolean(value.sigkillSent)
  } : null;
}

function normalizeProfileCleanup(value) {
  return isPlainObject(value) ? {
    state: nullableString(value.state),
    path: nullableString(value.path),
    reason: nullableString(value.reason)
  } : null;
}

function normalizeMime(value) {
  return normalizedString(value).toLowerCase().split(";", 1)[0].trim();
}

function validOrderedTimestamps(startedAt, completedAt) {
  const start = Date.parse(startedAt || "");
  const end = Date.parse(completedAt || "");
  return Number.isFinite(start) && Number.isFinite(end) && end >= start;
}

function normalizeAbsoluteUrl(value) {
  try {
    const parsed = new URL(normalizedString(value));
    if (!/^https?:$/i.test(parsed.protocol) || parsed.username || parsed.password) return null;
    parsed.hash = "";
    return parsed.href;
  } catch (_error) {
    return null;
  }
}

function normalizeComparableUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    if ((parsed.protocol === "https:" && parsed.port === "443") || (parsed.protocol === "http:" && parsed.port === "80")) parsed.port = "";
    return parsed.href;
  } catch (_error) {
    return "";
  }
}

function isAbsentField(value, field) {
  if (value == null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return COUNT_ABSENCE_FIELDS.has(field) && Number(value) === 0;
}

function sameObservedValue(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) return stableJson(normalizeObservedArray(left)) === stableJson(normalizeObservedArray(right));
  if (typeof left === "string" || typeof right === "string") return String(left ?? "").trim() === String(right ?? "").trim();
  return left === right;
}

function isSafePositiveDifference(raw, rendered) {
  if (Array.isArray(raw) || Array.isArray(rendered)) {
    const rawSet = new Set((Array.isArray(raw) ? raw : []).map((item) => normalizedString(item)).filter(Boolean));
    return (Array.isArray(rendered) ? rendered : []).some((item) => {
      const value = normalizedString(item);
      return value && !rawSet.has(value);
    });
  }
  if (typeof raw === "number" || typeof rendered === "number") {
    return Number.isFinite(Number(raw)) && Number.isFinite(Number(rendered)) && Number(rendered) > Number(raw);
  }
  return typeof rendered === "string" && rendered.trim().length > 0 && !sameObservedValue(raw, rendered);
}

function sameStringSet(left, right) {
  return stableJson(observedStringSet(left) || []) === stableJson(observedStringSet(right) || []);
}

function normalizeObservedArray(value) {
  if (!Array.isArray(value)) return [];
  if (value.every((item) => item == null || ["string", "number", "boolean"].includes(typeof item))) {
    return [...new Set(value.map((item) => normalizedString(item)).filter(Boolean))].sort();
  }
  return value.map((item) => cloneValue(item)).sort((left, right) => stableJson(left).localeCompare(stableJson(right)));
}

function observedStructuredArray(value) {
  return Array.isArray(value) ? normalizeObservedArray(value) : null;
}

function observedStringSet(value) {
  if (!Array.isArray(value)) return null;
  return uniqueStrings(value);
}

function observedNumber(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function isComparableValue(value) {
  return value !== null && value !== undefined;
}

function normalizedFieldArray(value) {
  return uniqueStrings(Array.isArray(value) ? value.filter((field) => MATERIAL_FIELDS.includes(String(field))) : []);
}

function nullableArray(value, limit) {
  return Array.isArray(value) ? cloneValue(value).slice(0, limit) : null;
}

function nullableStringArray(value) {
  return Array.isArray(value) ? uniqueStrings(value) : null;
}

function uniqueStrings(value) {
  return [...new Set((Array.isArray(value) ? value : []).map((item) => normalizedString(item)).filter(Boolean))].sort();
}

function nullableNonnegativeNumber(value) {
  if (value == null || normalizedString(value) === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function nullableInteger(value) {
  if (value == null || normalizedString(value) === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function triStateBoolean(value) {
  if (value === true || value === false) return value;
  return null;
}

function nullableString(value) {
  const text = normalizedString(value);
  return text || null;
}

function normalizedString(value) {
  return String(value == null ? "" : value).trim();
}

function isSha256(value) {
  return /^[a-f0-9]{64}$/i.test(normalizedString(value));
}

function normalizeCaptureProvenance(value, options = {}) {
  const forcedOrigin = normalizedString(options.evidenceOrigin).toLowerCase();
  const source = isPlainObject(value) ? value : {};
  const origin = forcedOrigin || normalizedString(source.origin).toLowerCase() || "unknown";
  return {
    origin,
    captureId: nullableString(source.captureId),
    collectorRunId: nullableString(source.collectorRunId),
    trustedForLocalCapture: TRUSTED_CAPTURE_ORIGINS.has(origin)
      && source.trustedForLocalCapture !== false
  };
}

function trustedCaptureProvenance(value) {
  return isPlainObject(value)
    && TRUSTED_CAPTURE_ORIGINS.has(value.origin)
    && value.trustedForLocalCapture === true
    && Boolean(value.captureId);
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function hashRenderSnapshot(value) {
  return isPlainObject(value) ? sha256(stableJson(value)) : null;
}

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function cloneValue(value) {
  if (Array.isArray(value)) return value.map((item) => cloneValue(item));
  if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
  return value;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  if (isPlainObject(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

export {
  MATERIAL_FIELDS,
  auditRenderEvidence,
  buildRawRenderedComparison,
  buildRenderTruth,
  hashRenderSnapshot,
  normalizeRenderComparison,
  normalizeRenderEvidence,
  renderInferenceBoundary
};

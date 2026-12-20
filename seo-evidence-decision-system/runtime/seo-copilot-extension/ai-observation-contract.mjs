const UNKNOWN = "unknown";

function normalizeAiObservationEvidence(input = {}, options = {}) {
  const host = normalizeHost(options.host || input.host || input.site || "");
  const rawMentionState = input.mentionedBrand ?? input.mentioned_brand;
  const mentionedBrand = parseTriState(rawMentionState);
  const citationUrls = normalizeList(input.citationUrls ?? input.citation_urls ?? input.citations);
  const competitorsMentioned = normalizeList(input.competitorsMentioned ?? input.competitors_mentioned ?? input.competitors);
  const answerText = String(input.answerText ?? input.answer_text ?? input.answer ?? "").trim();
  const capturedAt = String(input.capturedAt ?? input.captured_at ?? "").trim();
  const model = String(input.model ?? input.modelName ?? input.model_name ?? "").trim();
  const modelVersion = String(input.modelVersion ?? input.model_version ?? input.version ?? "").trim();
  const locale = String(input.locale ?? input.language ?? "").trim();
  const region = String(input.region ?? input.country ?? "").trim();
  const sampleId = String(input.sampleId ?? input.sample_id ?? input.observationId ?? input.observation_id ?? "").trim();
  const importId = String(input.importId ?? input.import_id ?? options.importId ?? "").trim();
  const prompt = String(input.prompt ?? input.promptText ?? input.prompt_text ?? "").trim();
  const platform = String(input.platform ?? "").trim();
  const answerComplete = parseAnswerComplete(input, answerText);
  const missingFields = [];

  if (!prompt) missingFields.push("prompt");
  if (mentionedBrand === UNKNOWN) missingFields.push("mentionedBrand");
  if (mentionedBrand !== UNKNOWN && !hasExplicitTriStateToken(rawMentionState)) missingFields.push("mentionedBrandExplicit");
  if (!model) missingFields.push("model");
  if (!modelVersion) missingFields.push("modelVersion");
  if (!isValidCapturedAt(capturedAt)) missingFields.push("capturedAt");
  if (!locale) missingFields.push("locale");
  if (!sampleId) missingFields.push("sampleId");
  if (!answerText || !answerComplete) missingFields.push("fullAnswer");
  if (mentionedBrand === true && !host) missingFields.push("hostOwnership");

  const metadataComplete = missingFields.length === 0;
  const ownedCitations = host
    ? citationUrls.filter((url) => hostFromUrl(url) === host)
    : [];
  const citationOwnershipStatus = host ? "evaluated" : UNKNOWN;
  const mentionGap = metadataComplete && mentionedBrand === false;
  const citationGap = metadataComplete
    && mentionedBrand === true
    && citationOwnershipStatus === "evaluated"
    && ownedCitations.length === 0;
  const covered = metadataComplete
    && mentionedBrand === true
    && citationOwnershipStatus === "evaluated"
    && ownedCitations.length > 0;
  const gapType = mentionGap
    ? "mention_gap"
    : citationGap
      ? "citation_gap"
      : covered
        ? "covered"
        : "needs_data";
  const evidenceStatus = metadataComplete ? "available" : "needs_data";

  return {
    ...input,
    schemaVersion: "2.0",
    sourceType: "ai_visibility",
    host,
    prompt,
    platform,
    model,
    modelVersion,
    locale,
    region,
    capturedAt,
    sampleId,
    importId,
    answerText,
    answerComplete,
    mentionedBrand,
    mentionState: mentionedBrand,
    competitorsMentioned,
    citationUrls,
    ownedCitations,
    citationOwnershipStatus,
    metadataComplete,
    observationStatus: metadataComplete ? "complete" : "needs_data",
    evidenceStatus,
    missingFields: Array.from(new Set(missingFields)),
    visibilityGap: mentionGap,
    citationGap,
    gapType,
    actionReady: mentionGap || citationGap,
    evidenceEnvelope: {
      schemaVersion: "2.0",
      evidenceSourceType: "direct_observation",
      evidenceStatus,
      provenance: {
        importId,
        sampleId,
        capturedAt,
        model,
        modelVersion,
        locale,
        region
      },
      scope: {
        prompt,
        host,
        platform
      },
      limitations: [
        "This is one imported prompt observation, not live or universal AI-search coverage.",
        "It does not prove ranking, citation, conversion, or causality."
      ]
    }
  };
}

function buildAiExperimentHypothesis(observation = {}) {
  const row = observation.schemaVersion === "2.0"
    ? observation
    : normalizeAiObservationEvidence(observation, { host: observation.host });
  if (!row.actionReady || !["mention_gap", "citation_gap"].includes(row.gapType)) return null;
  const isMentionGap = row.gapType === "mention_gap";
  return {
    ...row,
    evidenceClass: "experiment_hypothesis",
    hypothesisStatus: "awaiting_followup",
    automationPermission: "propose",
    changeType: "visible_copy",
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    allowNewPages: false,
    validationMethod: "Repeat the same documented prompt with the same model, version, locale, region and sampling protocol; preserve full answers and citation URLs before and after any separately approved change.",
    successBoundary: "A later prompt-level mention or owned citation is an observed sample change only. It does not prove ranking impact, universal AI coverage, or that a page change caused the result without a valid control and diagnostics.",
    recommendedAction: isMentionGap
      ? "Experiment hypothesis: review whether an existing, user-helpful page already answers this observed prompt. Propose the smallest useful clarification only after UX review, then repeat the documented sample; no mention or citation is guaranteed."
      : "Experiment hypothesis: verify the cited context and whether an existing page contains accurate, sourced facts. Propose only page-applicable changes after UX review, then repeat the documented sample; no citation is guaranteed."
  };
}

function parseTriState(value) {
  if (value === true || value === false) return value;
  if (value === 1) return true;
  if (value === 0) return false;
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (["true", "yes", "y", "1", "mentioned", "present", "是", "有", "提到"].includes(text)) return true;
  if (["false", "no", "n", "0", "missing", "absent", "not mentioned", "否", "无", "没提到"].includes(text)) return false;
  return UNKNOWN;
}

function hasExplicitTriStateToken(value) {
  if (value === true || value === false || value === 1 || value === 0) return true;
  const text = String(value == null ? "" : value).trim().toLowerCase();
  return [
    "true", "yes", "y", "1", "mentioned", "present", "是", "有", "提到",
    "false", "no", "n", "0", "missing", "absent", "not mentioned", "否", "无", "没提到"
  ].includes(text);
}

function parseAnswerComplete(input, answerText) {
  const explicit = input.answerComplete ?? input.answer_complete ?? input.fullAnswer ?? input.full_answer;
  if (!answerText || explicit == null || explicit === "") return false;
  return parseTriState(explicit) === true;
}

function normalizeList(value) {
  const values = Array.isArray(value)
    ? value
    : String(value == null ? "" : value).split(/[;|,\n]/);
  return Array.from(new Set(values.map((item) => String(item == null ? "" : item).trim()).filter(Boolean)));
}

function isValidCapturedAt(value) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:?\d{2}))?$/.test(text)) return false;
  return Number.isFinite(Date.parse(text));
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  UNKNOWN,
  buildAiExperimentHypothesis,
  normalizeAiObservationEvidence,
  normalizeList,
  parseTriState
};

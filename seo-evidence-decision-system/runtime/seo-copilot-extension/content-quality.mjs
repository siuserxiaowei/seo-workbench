import { buildRenderTruth } from "./render-truth.mjs";

const PAGE_TYPES = new Set([
  "generic",
  "saas_product",
  "editorial_blog",
  "ugc_detail",
  "ecommerce",
  "local_service",
  "publisher_news"
]);
const EVIDENCE_CLASSES = new Set([
  "protocol_constraint",
  "official_guidance",
  "research_supported_mechanism",
  "calibrated_model",
  "local_heuristic",
  "vendor_claim",
  "experiment_hypothesis"
]);
const EVIDENCE_SOURCE_TYPES = new Set([
  "direct_observation",
  "imported_dataset",
  "fetched_document",
  "user_supplied",
  "computed_artifact",
  "third_party_report"
]);

function buildContentQualitySnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const pageAudits = filterByHost(db.audits || [], host, (item) => item.url || item.origin || item.host);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const latestSiteAudit = latest(siteAudits);
  const sitePages = latestSiteAudit && Array.isArray(latestSiteAudit.pages)
    ? latestSiteAudit.pages.map((page) => ({
      ...page,
      capturedAt: page.capturedAt || latestSiteAudit.createdAt || latestSiteAudit.generatedAt || null,
      observationSource: page.observationSource || "site_audit"
    }))
    : [];
  const auditPages = pageAudits.map(pageFromAudit).filter((page) => page.url);
  // The latest site crawl is authoritative for URLs it contains. Older page
  // captures must not fill a failed/current crawl with stale content fields.
  const pages = mergePages([...auditPages, ...sitePages]).map((page) => ({
    ...page,
    pageType: resolvePageType(page, input),
    pageTypeSource: resolvePageTypeSource(page, input)
  }));
  const corpus = buildContentCorpus(pages, input);
  const rows = pages
    .map((page) => scorePageQuality(page, { ...input, corpus }))
    .sort((a, b) => priorityRank(a.reviewPriority) - priorityRank(b.reviewPriority)
      || sortableNumber(a.triageRisk, -1) - sortableNumber(b.triageRisk, -1)
      || String(a.url || "").localeCompare(String(b.url || "")));
  const tasks = buildQualityTasks(rows, { host, site: input.site || host });
  return {
    ok: true,
    generatedAt,
    host,
    pageCount: rows.length,
    taskCount: tasks.length,
    summary: summarizeQuality(rows, tasks),
    corpus: {
      benchmarkStatus: corpus.benchmarkStatus,
      comparablePages: corpus.comparablePages,
      boilerplatePhraseCount: corpus.boilerplatePhrases.length,
      nearDuplicateCandidateCount: corpus.nearDuplicateCandidates.length,
      nearDuplicateCandidates: corpus.nearDuplicateCandidates
    },
    rows,
    tasks,
    integrity: [
      "Content quality rows expose observations and corpus-relative triage signals; qualityScore is retained only for backward compatibility and is not a Google score or ranking predictor.",
      "Word count, H1 count, year tokens, schema presence and readability are local heuristics capped at P2; none can prove helpfulness or trigger a blocker by itself.",
      "Missing page type, demand, conversion, duplicate-corpus or user evidence remains needs_data or manual_review instead of becoming zero.",
      "Content scoring and corpus comparison require a complete, internally consistent full-text receipt. Partial or unavailable JavaScript captures can expose only directly observed positive fields and cannot create a score, duplicate candidate, risk task or healthy conclusion.",
      "Recommendations never require adding FAQ, schema, links or more words unless page eligibility, user need and UX Guard review support that change."
    ]
  };
}

function scorePageQuality(page = {}, options = {}) {
  const pageType = normalizePageType(page.pageType || options.pageType);
  const pageTypeSource = page.pageTypeSource || options.pageTypeSource || (pageType === "generic" ? "fallback" : "manual");
  const corpus = options.corpus || buildContentCorpus([page], options);
  const corpusRow = corpus.byUrl.get(normalizeUrl(page.url)) || {};
  const contentTruth = assessContentEvidence(page);
  const signals = buildQualitySignals(page, { pageType, pageTypeSource, corpusRow, corpus, contentTruth, ...options });
  const applicableSignals = signals.filter((item) => item.status !== "not_applicable");
  const observedSignals = applicableSignals.filter((item) => ["positive", "risk", "observed"].includes(item.status));
  const riskSignals = signals.filter((item) => item.status === "risk");
  const needsDataSignals = signals.filter((item) => item.status === "needs_data");
  const evidenceCoverage = contentTruth.canScore && applicableSignals.length ? observedSignals.length / applicableSignals.length : null;
  const triageRisk = contentTruth.canScore && observedSignals.length ? riskSignals.length / observedSignals.length : null;
  const reviewStatus = determineReviewStatus({ riskSignals, needsDataSignals, pageTypeSource, corpus, contentTruth });
  const qualityScore = !contentTruth.canScore || reviewStatus === "needs_data" || triageRisk == null ? null : Math.round((1 - triageRisk) * 100);
  const reviewPriority = reviewStatus === "manual_review" && riskSignals.length >= 3 ? "P2" : "P3";
  const legacyRisk = !contentTruth.canScore || reviewStatus === "needs_data" ? "unknown" : riskSignals.length >= 3 ? "high" : riskSignals.length ? "medium" : "low";
  const evidenceNeeded = unique([
    ...needsDataSignals.map((item) => item.reason),
    ...riskSignals.map((item) => item.reason)
  ]).slice(0, 8);
  return {
    url: page.url,
    title: contentTruth.fields.title.known ? contentTruth.fields.title.value : "",
    h1: contentTruth.fields.h1.known ? contentTruth.fields.h1.value : "",
    wordCount: contentTruth.fields.wordCount.known ? contentTruth.fields.wordCount.value : "",
    pageType,
    pageRole: page.pageRole || "",
    pageTypeSource,
    evidenceStatus: contentTruth.state,
    assessmentScope: contentTruth.scope,
    strongestPermittedConclusion: contentTruth.strongestPermittedConclusion,
    reviewStatus,
    reviewPriority,
    evidenceCoverage: evidenceCoverage == null ? null : round(evidenceCoverage),
    triageRisk: triageRisk == null ? "" : round(triageRisk),
    qualityScore,
    scoreMeaning: "uncalibrated_triage_compatibility_only",
    decisionLabel: reviewStatus,
    helpfulContentRisk: legacyRisk,
    rewritePriority: reviewPriority,
    rewritePriorityScore: contentTruth.canCreateRiskTasks ? reviewPriority === "P2" ? 50 : 25 : null,
    taskEligible: contentTruth.canCreateRiskTasks,
    evidenceNeeded,
    checks: signals.map(signalToLegacyCheck),
    signals,
    corpusSignals: {
      boilerplateAdjustedWordCount: corpusRow.boilerplateAdjustedWordCount ?? null,
      corpusPercentile: Number.isFinite(corpusRow.corpusPercentile) ? corpusRow.corpusPercentile : null,
      nearDuplicateCandidateIds: corpusRow.nearDuplicateCandidateIds || [],
      benchmarkStatus: corpusRow.benchmarkStatus || "needs_data"
    },
    recommendedAction: recommendedQualityAction({ page, pageTypeSource, reviewStatus, riskSignals, needsDataSignals, corpusRow, contentTruth })
  };
}

function buildQualitySignals(page, context) {
  const contentTruth = context.contentTruth || assessContentEvidence(page);
  const text = contentTruth.mainText;
  const titleObservation = contentTruth.fields.title;
  const headingObservation = contentTruth.fields.h1;
  const descriptionObservation = contentTruth.fields.description;
  const wordObservation = contentTruth.fields.wordCount;
  const imageObservation = contentTruth.fields.imageCount;
  const schemaObservation = contentTruth.fields.schemaCount;
  const words = wordObservation.known ? wordObservation.value : "";
  const corpusWords = context.corpusRow.boilerplateAdjustedWordCount;
  const duplicateCandidates = context.corpusRow.nearDuplicateCandidateIds || [];
  const demandKnown = hasKnownEvidence(page.demandEvidence ?? context.demandEvidence);
  const conversionKnown = hasKnownEvidence(page.conversionEvidence ?? context.conversionEvidence);
  const userEvidence = Boolean(text) && /\b(case study|tested|reviewed|example|screenshot|workflow|step by step|our data|we found|demo|benchmark|survey|interview)\b/i.test(text);
  const signals = [
    qualitySignal("content_evidence_scope", contentTruth.state === "available" ? "observed" : "needs_data", "local_heuristic", contentTruth.strongestPermittedConclusion, {
      evidenceSourceType: contentTruth.sourceType,
      evidenceStatus: contentTruth.state
    }),
    qualitySignal("page_type", context.pageTypeSource === "fallback" ? "needs_data" : "observed", "local_heuristic", context.pageTypeSource === "fallback" ? "Page type is unknown; generic fallback cannot support a content-quality conclusion." : `Page type ${context.pageType} was supplied by ${context.pageTypeSource}.`),
    qualitySignal("demand_evidence", demandKnown ? "observed" : "needs_data", "local_heuristic", demandKnown ? "Demand or query evidence is attached." : "No query, SERP, GSC or other demand evidence is attached.", {
      evidenceSourceType: demandKnown ? evidenceSourceType(page.demandEvidence ?? context.demandEvidence) : null,
      evidenceStatus: demandKnown ? "available" : "needs_data"
    }),
    qualitySignal("conversion_evidence", conversionKnown ? "observed" : "needs_data", "local_heuristic", conversionKnown ? "Conversion or task-success evidence is attached." : "No conversion or user task-success evidence is attached.", {
      evidenceSourceType: conversionKnown ? evidenceSourceType(page.conversionEvidence ?? context.conversionEvidence) : null,
      evidenceStatus: conversionKnown ? "available" : "needs_data"
    }),
    qualitySignal("user_or_original_evidence", userEvidence ? "positive" : "needs_data", "local_heuristic", userEvidence ? "Examples, testing, data, screenshots or another directly observed user-evidence cue was present." : "First-hand or original evidence is not established by the available full-content evidence; this is not proof that the page is unhelpful."),
    qualitySignal("title_presence", titleObservation.positive ? "positive" : contentTruth.canInferAbsence && titleObservation.known ? "risk" : "needs_data", "official_guidance", titleObservation.positive ? "A title was directly observed." : contentTruth.canInferAbsence && titleObservation.known ? "A complete applicable capture directly observed an empty title." : "Title absence is unknown in this evidence scope; an empty or residual field cannot create a content risk."),
    qualitySignal("heading_observation", headingObservation.positive ? "positive" : contentTruth.canInferAbsence && headingObservation.known ? "risk" : "needs_data", "local_heuristic", headingObservation.positive ? "A primary heading cue was directly observed; H1 count alone is not a ranking rule." : contentTruth.canInferAbsence && headingObservation.known ? "A complete applicable capture directly observed no primary heading cue; page type and user structure still require review." : "Primary-heading absence is unknown in this evidence scope; partial evidence cannot create a removal or missing-field risk."),
    qualitySignal("word_count_observation", words === "" ? "needs_data" : "observed", "local_heuristic", words === "" ? "Visible word count is unavailable." : `Observed visible word count=${words}; no universal minimum is applied.`),
    qualitySignal("corpus_relative_depth", corpusWords === "" || context.corpusRow.benchmarkStatus !== "available" || !Number.isFinite(context.corpusRow.corpusPercentile) ? "needs_data" : context.corpusRow.corpusPercentile <= 0.15 ? "risk" : "observed", "calibrated_model", corpusWords === "" || context.corpusRow.benchmarkStatus !== "available" || !Number.isFinite(context.corpusRow.corpusPercentile) ? "Comparable same-page-type corpus evidence is insufficient for a relative depth review." : `Boilerplate-adjusted words=${corpusWords}; comparable-corpus percentile=${context.corpusRow.corpusPercentile}.`),
    qualitySignal("near_duplicate_candidate", duplicateCandidates.length ? "risk" : context.corpusRow.nearDuplicateStatus === "available" ? "observed" : "needs_data", "research_supported_mechanism", duplicateCandidates.length ? `${duplicateCandidates.length} near-duplicate candidate(s) require manual intent and template review.` : context.corpusRow.nearDuplicateStatus === "available" ? "No near-duplicate candidate crossed the candidate threshold." : "Near-duplicate analysis needs a comparable same-page-type corpus with enough main-content tokens."),
    qualitySignal("freshness_requirement", freshnessStatus(page, context.pageType), "experiment_hypothesis", freshnessReason(page, context.pageType)),
    qualitySignal("schema_eligibility", schemaObservation.known && schemaObservation.value > 0 ? "observed" : schemaObservation.known && contentTruth.canInferAbsence ? "not_applicable" : "needs_data", "official_guidance", schemaObservation.known && schemaObservation.value > 0 ? "Structured data was directly observed; validity and visible-content consistency still require separate checks." : schemaObservation.known && contentTruth.canInferAbsence ? "A complete capture observed no structured data, but schema presence is not a universal content-quality requirement." : "Structured-data presence is unknown; unknown was not converted to zero and schema is not a universal content-quality requirement."),
    qualitySignal("metadata_description", descriptionObservation.positive ? "observed" : "needs_data", "local_heuristic", descriptionObservation.positive ? "A meta description was directly observed; search engines may still choose another snippet." : "Meta-description absence is unavailable or incomplete in this evidence scope; this is not proof of poor body content.")
  ];
  return signals;
}

function buildContentCorpus(pages = [], options = {}) {
  const comparable = pages.map((page) => ({ page, truth: assessContentEvidence(page) }))
    .filter(({ page, truth }) => page.url && truth.canEnterCorpus && truth.mainText)
    .map(({ page, truth }) => ({ ...page, corpusText: truth.mainText, corpusTruth: truth }));
  const phraseCounts = new Map();
  const phrasesByUrl = new Map();
  comparable.forEach((page) => {
    const phrases = unique(ngrams(tokenize(page.corpusText), 5));
    phrasesByUrl.set(normalizeUrl(page.url), phrases);
    phrases.forEach((phrase) => phraseCounts.set(phrase, (phraseCounts.get(phrase) || 0) + 1));
  });
  const minPages = Math.max(2, Math.ceil(comparable.length * 0.6));
  const boilerplatePhrases = comparable.length >= 3
    ? [...phraseCounts.entries()].filter(([phrase, count]) => count >= minPages && count === comparable.length && looksLikeBoilerplate(phrase)).map(([phrase]) => phrase)
    : [];
  const boilerplateSet = new Set(boilerplatePhrases);
  const rows = comparable.map((page) => {
    const key = normalizeUrl(page.url);
    const tokens = tokenize(page.corpusText);
    const adjustedTokens = subtractBoilerplate(tokens, boilerplateSet);
    return {
      key,
      url: page.url,
      pageType: normalizePageType(page.pageType || options.pageType),
      tokens,
      tokenSet: new Set(adjustedTokens),
      shingles: new Set(ngrams(adjustedTokens, 5)),
      boilerplateAdjustedWordCount: adjustedTokens.length,
      nearDuplicateCandidateIds: [],
      benchmarkStatus: "needs_data",
      nearDuplicateStatus: "needs_data"
    };
  });
  const nearDuplicateCandidates = [];
  for (let left = 0; left < rows.length; left += 1) {
    for (let right = left + 1; right < rows.length; right += 1) {
      if (rows[left].pageType !== rows[right].pageType) continue;
      if (rows[left].tokens.length < 10 || rows[right].tokens.length < 10 || rows[left].shingles.size < 2 || rows[right].shingles.size < 2) continue;
      const shingleSimilarity = jaccard(rows[left].shingles, rows[right].shingles);
      const vocabularySimilarity = jaccard(rows[left].tokenSet, rows[right].tokenSet);
      if (shingleSimilarity < 0.65 && vocabularySimilarity < 0.82) continue;
      const id = `near_duplicate_${hashText(`${rows[left].key}|${rows[right].key}`)}`;
      const candidate = {
        id,
        leftUrl: rows[left].url,
        rightUrl: rows[right].url,
        pageType: rows[left].pageType,
        shingleSimilarity: round(shingleSimilarity),
        vocabularySimilarity: round(vocabularySimilarity),
        status: "manual_review",
        boundary: "Lexical similarity is a candidate signal; it does not prove duplicate intent, canonical ownership or a need to merge."
      };
      nearDuplicateCandidates.push(candidate);
      rows[left].nearDuplicateCandidateIds.push(id);
      rows[right].nearDuplicateCandidateIds.push(id);
    }
  }
  const byType = groupBy(rows, "pageType");
  rows.forEach((row) => {
    const values = (byType.get(row.pageType) || []).map((item) => item.boilerplateAdjustedWordCount).filter(Number.isFinite).sort((a, b) => a - b);
    row.benchmarkStatus = values.length >= 3 ? "available" : "needs_data";
    row.nearDuplicateStatus = (byType.get(row.pageType) || []).filter((item) => item.tokens.length >= 10 && item.shingles.size >= 2).length >= 2 ? "available" : "needs_data";
    row.corpusPercentile = values.length >= 3 ? percentileRank(values, row.boilerplateAdjustedWordCount) : null;
  });
  return {
    benchmarkStatus: rows.some((row) => row.benchmarkStatus === "available") ? "available" : "needs_data",
    comparablePages: rows.length,
    boilerplatePhrases,
    nearDuplicateCandidates,
    byUrl: new Map(rows.map((row) => [row.key, row]))
  };
}

function assessContentEvidence(page = {}) {
  const fetchState = normalizeCollectionState(page.fetchState || page.evidenceStatus || page.crawlState);
  const hasRenderRecord = Boolean(page.renderedEvidence || page.renderTruth);
  const standalone = !hasRenderRecord && fetchState === "" && hasStandaloneContentEvidence(page);
  const bodyObserved = page.bodyObserved === true || standalone;
  const rawComplete = (fetchState === "available" || standalone) && bodyObserved;
  const renderTruth = hasRenderRecord
    ? buildRenderTruth({
      rawPage: { ...page, fetchState: rawComplete ? "available" : fetchState || "needs_data", bodyObserved },
      renderedEvidence: page.renderedEvidence || page.renderTruth?.renderedEvidence,
      renderComparison: page.renderComparison || page.renderTruth?.comparison
    })
    : null;
  const renderedComplete = renderTruth?.canOverrideRaw === true;
  const partialRender = renderTruth?.state === "partial";
  const partialFieldsUsable = partialRender && partialRenderIdentityBound(renderTruth.problems);
  const blockedByRender = hasRenderRecord && !renderedComplete && renderTruth?.state !== "not_requested";
  const source = renderedComplete ? renderTruth.renderedEvidence?.snapshot : rawComplete ? page : null;
  const rawMainText = trustedMainText(page);
  // The renderer stores structural fields and counts, not a separately bound
  // full-main-content receipt. Never promote arbitrary snapshot text into the
  // duplicate corpus even when the structural render receipt is complete.
  const mainText = renderedComplete ? "" : rawComplete ? rawMainText : "";
  const fields = {
    title: fieldObservation(source, "title"),
    description: fieldObservation(source, "description"),
    h1: fieldObservation(source, "h1"),
    wordCount: numericFieldObservation(source, "wordCount"),
    imageCount: numericFieldObservation(source, "imageCount"),
    schemaCount: numericFieldObservation(source, "schemaCount")
  };

  if (partialRender) {
    for (const field of Object.keys(fields)) {
      const receipt = renderTruth.fieldEvidence?.[field];
      fields[field] = partialFieldsUsable && receipt?.state === "observed" ? directFieldObservation(receipt.value) : unknownFieldObservation();
    }
  }
  if (blockedByRender && !partialRender) {
    for (const field of Object.keys(fields)) fields[field] = unknownFieldObservation();
  }

  const canScore = Boolean(source) && !blockedByRender;
  const canEnterCorpus = canScore && !renderedComplete && Boolean(mainText) && hasFullTextReceipt(page);
  const state = renderedComplete || canScore ? "available" : partialRender ? "partial" : renderTruth?.state || collectionFailureState(fetchState);
  return {
    state,
    scope: renderedComplete ? "validated_complete_rendered" : canScore ? "complete_raw" : partialRender ? "positive_render_observations_only" : "content_unavailable",
    sourceType: renderedComplete ? "computed_artifact" : canScore ? "fetched_document" : partialRender ? "computed_artifact" : null,
    canScore,
    canInferAbsence: canScore,
    canEnterCorpus,
    canCreateRiskTasks: canScore,
    fields,
    mainText,
    observedText: canScore ? pageText({ ...source, text: mainText }) : partialFieldsUsable ? positiveFieldText(fields) : "",
    strongestPermittedConclusion: renderedComplete
      ? "A render-truth validated local Chrome artifact supports the bounded rendered fields; it is not Google quality or ranking evidence."
      : canScore
        ? "Complete raw page evidence supports this bounded content review; no Google quality, indexation, ranking or outcome conclusion follows."
        : partialRender && partialFieldsUsable
          ? "Only positive fields directly observed in the partial browser artifact are reportable; no score, absence, duplicate-corpus, healthy or remediation conclusion is allowed."
          : "Content evidence is unavailable or lacks a same-document identity-bound browser receipt; residual values are ignored and cannot create a score, risk, duplicate conclusion or task.",
    nextAction: canScore
      ? "Attach page type, demand, user-outcome and comparable corpus evidence before a visible rewrite."
      : "Repeat the same URL with a complete current raw document or render-truth validated artifact before scoring or proposing a content change."
  };
}

function hasStandaloneContentEvidence(page) {
  return Boolean(trustedMainText(page)) && !["partial", "unavailable", "needs_data", "not_requested"].includes(normalizeCollectionState(page.fetchState || page.evidenceStatus || page.crawlState));
}

function hasFullTextReceipt(page) {
  return Boolean(trustedMainText(page));
}

function trustedMainText(page = {}) {
  if (["site_audit", "page_audit"].includes(page.observationSource)) {
    const receipt = page.mainContentEvidence || page.bodyTextEvidence || page.fullTextEvidence;
    const state = normalizeCollectionState(receipt?.evidenceStatus || receipt?.status || receipt?.state);
    if (state !== "available" || receipt?.truncated !== false) return "";
    return firstNonemptyString(receipt.text, page.mainContentText, page.bodyText, page.visibleText);
  }
  return firstNonemptyString(page.mainContentText, page.bodyText, page.visibleText, page.visibleTextSample, page.text);
}

function firstNonemptyString(...values) {
  return values.map((value) => String(value || "").trim()).find(Boolean) || "";
}

function partialRenderIdentityBound(problems = []) {
  const allowed = new Set([
    "pageErrors_unresolved",
    "criticalResourceFailures_unresolved",
    "blockedRequests_unresolved",
    "unresolved_capture_failure"
  ]);
  return problems.length > 0 && problems.every((problem) => allowed.has(problem));
}

function fieldObservation(source, field) {
  if (!source || !Object.prototype.hasOwnProperty.call(source, field)) return unknownFieldObservation();
  const value = source[field];
  return { known: value != null, positive: value != null && String(value).trim().length > 0, value: value ?? null };
}

function numericFieldObservation(source, field) {
  if (!source || !Object.prototype.hasOwnProperty.call(source, field) || source[field] == null || source[field] === "") return unknownFieldObservation();
  const value = Number(source[field]);
  return Number.isFinite(value) && value >= 0 ? { known: true, positive: value > 0, value } : unknownFieldObservation();
}

function directFieldObservation(value) {
  if (typeof value === "number") return { known: true, positive: Number.isFinite(value) && value > 0, value };
  return { known: value != null, positive: String(value || "").trim().length > 0, value: value ?? null };
}

function unknownFieldObservation() {
  return { known: false, positive: false, value: null };
}

function positiveFieldText(fields) {
  return [fields.title, fields.description, fields.h1]
    .filter((item) => item?.positive)
    .map((item) => String(item.value))
    .join(" ");
}

function normalizeCollectionState(value) {
  const state = String(value || "").trim().toLowerCase();
  return ["available", "partial", "unavailable", "not_requested", "needs_data"].includes(state) ? state : "";
}

function collectionFailureState(state) {
  return ["partial", "unavailable", "not_requested", "needs_data"].includes(state) ? state : "needs_data";
}

function qualitySignal(signalId, status, evidenceClass, reason, evidence = {}) {
  if (!EVIDENCE_CLASSES.has(evidenceClass)) throw new Error(`Unsupported content-quality evidenceClass: ${evidenceClass}`);
  return {
    signalId,
    status,
    evidenceClass,
    evidenceSourceType: evidence.evidenceSourceType || null,
    evidenceStatus: evidence.evidenceStatus || (status === "needs_data" ? "needs_data" : "available"),
    reason,
    maxPriority: ["local_heuristic", "calibrated_model", "experiment_hypothesis"].includes(evidenceClass) ? "P2" : "P1",
    blockerAllowed: false
  };
}

function evidenceSourceType(value) {
  const declared = String(value && (value.evidenceSourceType || value.sourceType) || "").trim().toLowerCase();
  return EVIDENCE_SOURCE_TYPES.has(declared) ? declared : "direct_observation";
}

function signalToLegacyCheck(item) {
  const scoreByStatus = { positive: 5, observed: 3, risk: 0, needs_data: 2, not_applicable: 3 };
  return { label: item.signalId, score: scoreByStatus[item.status] ?? 2, reason: item.reason, status: item.status, evidenceClass: item.evidenceClass };
}

function determineReviewStatus({ riskSignals, needsDataSignals, pageTypeSource, corpus, contentTruth }) {
  if (contentTruth && !contentTruth.canScore) return "needs_data";
  if (pageTypeSource === "fallback" || (!riskSignals.length && needsDataSignals.length >= 3)) return "needs_data";
  if (riskSignals.length || needsDataSignals.length || corpus.benchmarkStatus !== "available") return "manual_review";
  return "pass";
}

function recommendedQualityAction({ pageTypeSource, reviewStatus, riskSignals, needsDataSignals, corpusRow, contentTruth }) {
  if (contentTruth && !contentTruth.canScore) return contentTruth.nextAction;
  if (pageTypeSource === "fallback") return "Assign or confirm the page type and intent before making a content change.";
  if (reviewStatus === "needs_data") return `Collect the missing evidence before recommending a rewrite: ${needsDataSignals.slice(0, 3).map((item) => item.signalId).join(", ")}.`;
  if (corpusRow.nearDuplicateCandidateIds?.length) return "Review the near-duplicate candidates with intent, demand, conversion and canonical evidence; do not merge, redirect or noindex automatically.";
  if (riskSignals.length) return `Review the observed risks in context: ${riskSignals.slice(0, 3).map((item) => item.signalId).join(", ")}. Propose the smallest user-helpful change and run UX Guard for any visible copy, FAQ, table, CTA or link placement.`;
  return "Keep the page unchanged; monitor demand, user outcomes and later corpus evidence. No expansion is required by this review.";
}

function buildQualityTasks(rows, input = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((row) => row.taskEligible === true && row.reviewStatus === "manual_review" && row.signals.some((item) => item.status === "risk"))
    .slice(0, 50)
    .map((row, index) => ({
      id: `quality_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "content_quality_agent",
      site: String(input.site || input.host || ""),
      host: normalizeHost(input.host || input.site || ""),
      url: row.url,
      evidenceId: `quality_${hashText(row.url)}`,
      status: "todo",
      priority: row.reviewPriority,
      priorityScore: row.rewritePriorityScore,
      category: "content_quality_manual_review",
      title: `Review content evidence: ${row.title || row.h1 || row.url}`,
      why: row.evidenceNeeded.join("; ") || "Observed signals require contextual review.",
      how: row.recommendedAction,
      owner: "",
      dueDate: "",
      automationPermission: "propose",
      changeType: "visible_copy",
      uxGuardRequired: true,
      evidence: [row],
      verificationSteps: [
        "Confirm page type, search intent and demand evidence before choosing an action.",
        "Review corpus-relative and near-duplicate candidates; do not use word count or H1 count alone.",
        "For a visible change, capture desktop/mobile UX Guard evidence and obtain human approval.",
        "After release, attach a newer crawl plus user/search outcome evidence without causal overclaim."
      ],
      proof: { required: true, status: "missing", note: "A triage signal or task completion does not prove content quality, ranking or SEO improvement." }
    }));
}

function summarizeQuality(rows, tasks) {
  const scored = rows.filter((row) => Number.isFinite(row.qualityScore));
  return {
    pages: rows.length,
    tasks: tasks.length,
    averageScore: scored.length ? Math.round(scored.reduce((sum, row) => sum + row.qualityScore, 0) / scored.length) : null,
    scoreMeaning: "uncalibrated_triage_compatibility_only",
    needsData: rows.filter((row) => row.reviewStatus === "needs_data").length,
    manualReview: rows.filter((row) => row.reviewStatus === "manual_review").length,
    pass: rows.filter((row) => row.reviewStatus === "pass").length,
    highRisk: rows.filter((row) => row.helpfulContentRisk === "high").length,
    mediumRisk: rows.filter((row) => row.helpfulContentRisk === "medium").length,
    lowRisk: rows.filter((row) => row.helpfulContentRisk === "low").length,
    priorityCounts: countBy(tasks, "priority")
  };
}

function sortableNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function pageFromAudit(audit) {
  const raw = audit.raw || {};
  return {
    url: audit.url || raw.url || "",
    observationSource: "page_audit",
    capturedAt: audit.createdAt || audit.generatedAt || null,
    fetchState: normalizeCollectionState(raw.fetchState || raw.evidenceStatus || audit.fetchState || audit.evidenceStatus) || undefined,
    bodyObserved: typeof raw.bodyObserved === "boolean" ? raw.bodyObserved : undefined,
    title: raw.title ?? audit.title ?? "",
    description: raw.description ?? "",
    h1: raw.headings && raw.headings[0] ? raw.headings[0].text || "" : "",
    h1Count: Array.isArray(raw.headings) ? raw.headings.filter((item) => String(item.tag || "").toLowerCase() === "h1").length : null,
    wordCount: raw.wordCount ?? (raw.external && raw.external.rawHtml && raw.external.rawHtml.bodyTextLength ? Math.round(numberValue(raw.external.rawHtml.bodyTextLength) / 5) : ""),
    imageCount: observedNestedNumber(raw.images, "total"),
    schemaCount: observedNestedNumber(raw.schema, "total"),
    pageType: audit.pageType || raw.pageType || "",
    pageTypeSource: audit.pageTypeSource || raw.pageTypeSource || "",
    visibleTextSample: raw.visibleTextSample || "",
    mainContentEvidence: raw.mainContentEvidence || null
  };
}

function mergePages(pages) {
  const map = new Map();
  pages.forEach((page) => {
    if (!page || !page.url) return;
    const key = normalizeUrl(page.url);
    // Inputs are ordered oldest-to-newest, with the latest site crawl last.
    // Replace the whole observation so fields from different captures never
    // form a synthetic page that no collector actually observed.
    map.set(key, { ...page });
  });
  return Array.from(map.values());
}

function observedNestedNumber(value, field) {
  if (!value || !Object.prototype.hasOwnProperty.call(value, field) || value[field] == null || value[field] === "") return null;
  const number = Number(value[field]);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function resolvePageType(page, input) {
  const mappings = input.pageTypeMappings || {};
  const mapped = mappings[page.url] || mappings[normalizeUrl(page.url)];
  return normalizePageType(mapped?.pageType || mapped || page.pageType || input.pageType);
}

function resolvePageTypeSource(page, input) {
  const mappings = input.pageTypeMappings || {};
  const mapped = mappings[page.url] || mappings[normalizeUrl(page.url)];
  if (mapped) return typeof mapped === "object" && mapped.source || "manual";
  if (page.pageType) return page.pageTypeSource || "manual";
  if (input.pageType) return input.pageTypeSource || "manual";
  return "fallback";
}

function normalizePageType(value) {
  const pageType = String(value || "").trim();
  return PAGE_TYPES.has(pageType) ? pageType : "generic";
}

function freshnessStatus(page, pageType) {
  if (!["editorial_blog", "publisher_news"].includes(pageType) && !page.temporalIntent) return "not_applicable";
  if (page.temporalIntent === false) return "not_applicable";
  if (page.temporalIntent == null || page.temporalIntent === "") return "needs_data";
  return page.lastModified || page.publishedAt ? "observed" : "needs_data";
}

function freshnessReason(page, pageType) {
  if (!["editorial_blog", "publisher_news"].includes(pageType) && !page.temporalIntent) return "Freshness is not assumed to apply; a year token or page age alone is not a degradation signal.";
  if (page.temporalIntent === false) return "The supplied intent is non-temporal; a year token or page age alone is not a degradation signal.";
  if (page.temporalIntent == null || page.temporalIntent === "") return "Query temporal intent is unknown; year tokens and page age cannot establish a freshness need.";
  return page.lastModified || page.publishedAt ? "Temporal intent and a content date were observed; accuracy still needs review." : "Temporal intent is indicated but reliable publication/update evidence is missing.";
}

function subtractBoilerplate(tokens, phrases) {
  if (!phrases.size) return tokens;
  const output = [];
  for (let index = 0; index < tokens.length;) {
    const phrase = tokens.slice(index, index + 5).join(" ");
    if (phrases.has(phrase)) index += 5;
    else output.push(tokens[index++]);
  }
  return output;
}

function looksLikeBoilerplate(phrase) {
  return /\b(navigation|menu|privacy|terms|copyright|cookie|sign in|log in|all rights|company)\b/i.test(phrase);
}

function tokenize(value) {
  return String(value || "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function ngrams(tokens, size) {
  const out = [];
  for (let index = 0; index <= tokens.length - size; index += 1) out.push(tokens.slice(index, index + size).join(" "));
  return out;
}

function jaccard(left, right) {
  if (!left.size || !right.size) return 0;
  const overlap = [...left].filter((item) => right.has(item)).length;
  const union = new Set([...left, ...right]).size;
  return union ? overlap / union : 0;
}

function percentileRank(values, value) {
  if (!values.length || !Number.isFinite(value)) return "";
  const below = values.filter((item) => item < value).length;
  const equal = values.filter((item) => item === value).length;
  return round((below + 0.5 * equal) / values.length);
}

function hasKnownEvidence(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") {
    const state = normalizeCollectionState(value.evidenceStatus || value.status || value.state);
    if (["partial", "unavailable", "not_requested", "needs_data"].includes(state)) return false;
    return Object.entries(value).some(([key, item]) => !["evidenceSourceType", "sourceType", "evidenceStatus", "status", "state", "error", "failureCode", "failureReason"].includes(key) && hasMeaningfulValue(item));
  }
  return value !== "" && value != null && value !== "unknown";
}

function hasMeaningfulValue(value) {
  if (value == null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function groupBy(rows, field) {
  const map = new Map();
  rows.forEach((row) => {
    const list = map.get(row[field]) || [];
    list.push(row);
    map.set(row[field], list);
  });
  return map;
}

function pageText(page) {
  return [page.text, page.bodyText, page.visibleText, page.title, page.description, page.h1].filter(Boolean).join(" ");
}

function filterByHost(rows, host, valueFn) {
  if (!host) return rows;
  return rows.filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host;
  });
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function numberValue(value) {
  const parsed = Number(String(value == null ? "" : value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberOrBlank(value) {
  if (value == null || String(value).trim() === "") return "";
  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : "";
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

function normalizeUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    return url.href.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function priorityRank(value) {
  return { P0: 0, P1: 1, P2: 2, P3: 3 }[value] ?? 9;
}

function round(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export { buildContentCorpus, buildContentQualitySnapshot, scorePageQuality };

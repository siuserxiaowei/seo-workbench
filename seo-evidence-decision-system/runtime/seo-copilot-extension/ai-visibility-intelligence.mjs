import { buildAiExperimentHypothesis, normalizeAiObservationEvidence } from "./ai-observation-contract.mjs";

function buildAiVisibilityIntelligenceSnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const site = String(options.site || host || "");
  const createdAt = options.generatedAt || new Date().toISOString();
  const rows = collectAiRows(imports, host).map((row) => normalizeAiRow(row, { host }));
  const promptRows = rows.map((row) => buildPromptRow(row, { host }));
  const mentionGaps = promptRows.filter((row) => row.actionReady && row.gapType === "mention_gap");
  const citationGaps = promptRows.filter((row) => row.actionReady && row.gapType === "citation_gap");
  const needsDataRows = promptRows.filter((row) => row.observationStatus === "needs_data");
  const competitorRows = buildCompetitorRows(promptRows);
  const platformRows = buildPlatformRows(promptRows);
  const citationRows = buildCitationRows(promptRows, { host });
  const aiOverviewRows = promptRows.filter((row) => row.aiOverviewPresence === true || /ai overview|aio/i.test(row.notes || ""));
  const tasks = buildAiVisibilityTasks({ promptRows, mentionGaps, citationGaps, needsDataRows, competitorRows, aiOverviewRows, host, site });
  return {
    ok: true,
    id: options.id || `ai_visibility_intelligence_${Date.now()}`,
    createdAt,
    site,
    host,
    importCount: countAiImports(imports, host),
    rowCount: promptRows.length,
    taskCount: tasks.length,
    prompts: promptRows,
    mentionGaps,
    citationGaps,
    needsDataRows,
    competitors: competitorRows,
    platforms: platformRows,
    citations: citationRows,
    totals: {
      prompts: promptRows.length,
      mentionGaps: mentionGaps.length,
      citationGaps: citationGaps.length,
      needsData: needsDataRows.length,
      citations: promptRows.reduce((sum, row) => sum + row.citationUrls.length, 0)
    },
    returned: {
      prompts: promptRows.length,
      mentionGaps: mentionGaps.length,
      citationGaps: citationGaps.length,
      needsData: needsDataRows.length,
      citations: citationRows.length
    },
    truncation: {
      citations: promptRows.reduce((sum, row) => sum + row.citationUrls.length, 0) > citationRows.length
    },
    aiOverviewRows,
    tasks,
    summary: summarizeAiVisibility({ promptRows, mentionGaps, citationGaps, needsDataRows, competitorRows, citationRows, aiOverviewRows, tasks }),
    integrity: [
      "AI Visibility Intelligence uses imported prompt observation CSV rows only.",
      "Mention rate, competitor mentions, citation URLs and AI Overview presence are not live AI-search coverage proof.",
      "The module does not query ChatGPT, Gemini, Perplexity, Google AI Overview or any live AI platform.",
      "No prompt, mention, citation, competitor answer, brand position or AI Overview metric is fabricated when imports are missing.",
      "Unknown mention state or incomplete model/version/date/locale/sample/full-answer metadata stays needs_data and cannot create a content, schema or P1 gap task.",
      "Generated hypotheses are propose-only, require UX and separate apply/publish approvals, and require later comparable observations before verified."
    ]
  };
}

function buildAiVisibilityTasks({ promptRows = [], mentionGaps = [], citationGaps = [], needsDataRows = [], competitorRows = [], aiOverviewRows = [], host = "", site = "" } = {}) {
  const now = new Date().toISOString();
  const tasks = [];
  mentionGaps.slice(0, 50).forEach((row, index) => {
    tasks.push({
      id: `ai_visibility_mention_gap_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: row.competitorsMentioned.length ? 58 : 52,
      category: "ai_mention_gap",
      title: `Review AI mention experiment hypothesis: ${truncate(row.prompt, 90)}`,
      why: `One complete imported prompt sample explicitly did not mention the brand. Model=${row.model}/${row.modelVersion}, competitors=${row.competitorsMentioned.join(", ") || "—"}.`,
      how: row.recommendedAction,
      evidenceClass: row.evidenceClass,
      hypothesisStatus: row.hypothesisStatus,
      automationPermission: row.automationPermission,
      changeType: row.changeType,
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      allowNewPages: false,
      successBoundary: row.successBoundary,
      prompt: row.prompt,
      keyword: row.prompt,
      evidence: [{ source: "ai_visibility", ...row.evidenceEnvelope, importId: row.importId || "", sampleId: row.sampleId, prompt: row.prompt, platform: row.platform, model: row.model, modelVersion: row.modelVersion, locale: row.locale, region: row.region, capturedAt: row.capturedAt, competitorsMentioned: row.competitorsMentioned, answerText: row.answerText }],
      verificationSteps: [
        "Review whether an existing page already serves the observed user intent; do not create a new page by default.",
        "Require UX Guard plus separate apply and publish approvals for any visible change.",
        "Repeat the same model/version/locale/region sampling protocol and preserve the full answer.",
        "Report only an observed sample change unless a valid control and diagnostics support causal estimation."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later prompt observation or documented manual review proof." }
    });
  });
  citationGaps.slice(0, 50).forEach((row, index) => {
    tasks.push({
      id: `ai_visibility_citation_gap_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: row.ownedCitations[0] || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: 58,
      category: "ai_citation_gap",
      title: `Review AI citation experiment hypothesis: ${truncate(row.prompt, 90)}`,
      why: `One complete imported prompt sample mentioned the brand but did not cite the current owned host. Citations=${row.citationUrls.join(", ") || "—"}.`,
      how: row.recommendedAction,
      evidenceClass: row.evidenceClass,
      hypothesisStatus: row.hypothesisStatus,
      automationPermission: row.automationPermission,
      changeType: row.changeType,
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      allowNewPages: false,
      successBoundary: row.successBoundary,
      prompt: row.prompt,
      keyword: row.prompt,
      evidence: [{ source: "ai_visibility", ...row.evidenceEnvelope, importId: row.importId || "", sampleId: row.sampleId, prompt: row.prompt, platform: row.platform, model: row.model, modelVersion: row.modelVersion, locale: row.locale, region: row.region, capturedAt: row.capturedAt, mentionedBrand: row.mentionedBrand, citationUrls: row.citationUrls, answerText: row.answerText }],
      verificationSteps: [
        "Verify citation ownership and context against the current host before proposing any page change.",
        "Require UX Guard plus separate apply and publish approvals for any visible change.",
        "Repeat the same model/version/locale/region sampling protocol and preserve the full answer.",
        "Do not treat rankings, traffic or one later citation as causal proof."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later citation observation or documented manual review proof." }
    });
  });
  needsDataRows.slice(0, 50).forEach((row, index) => {
    tasks.push({
      id: `ai_visibility_needs_data_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: 45,
      category: "ai_observation_needs_data",
      title: `Complete AI prompt observation: ${truncate(row.prompt, 90)}`,
      why: `This row cannot support a mention or citation gap because it is missing: ${row.missingFields.join(", ")}.`,
      how: "Re-import the same observation with an explicit true/false mention state, model and version, dated locale-scoped sample ID, and the complete answer text.",
      evidenceClass: "local_heuristic",
      evidenceSourceType: "imported_dataset",
      evidenceStatus: "needs_data",
      automationPermission: "read",
      successBoundary: "Completing the observation only makes the sample evaluable; it does not prove AI visibility, citation, ranking or causality.",
      evidence: [{ source: "ai_visibility", ...row.evidenceEnvelope, importId: row.importId || "", prompt: row.prompt, missingFields: row.missingFields }],
      verificationSteps: ["Import the missing observation metadata.", "Confirm observationStatus becomes complete.", "Evaluate any resulting prompt-level hypothesis separately."],
      proof: { required: true, status: "missing", note: "Verified requires a complete replacement observation or documented exclusion." }
    });
  });
  competitorRows.filter((row) => row.actionablePromptCount >= 2).slice(0, 20).forEach((row, index) => {
    tasks.push({
      id: `ai_visibility_competitor_pattern_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: "",
      evidenceId: "",
      status: "todo",
      priority: "P2",
      priorityScore: Math.min(70, 45 + row.promptCount * 4),
      category: "ai_competitor_prompt_gap",
      title: `Review repeated AI competitor mention: ${row.competitor}`,
      why: `Imported AI prompt observations mention ${row.competitor} in ${row.promptCount} prompt(s), with ${row.brandMissingCount} brand-missing row(s).`,
      how: "Compare the competitor positioning in these prompts and map the observation to an approved existing page. A visible differentiation proposal needs user-intent evidence, UX Guard and separate approval; no new page is authorized here.",
      evidenceClass: "experiment_hypothesis",
      automationPermission: "propose",
      allowNewPages: false,
      outcomeEligible: false,
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      evidence: [{ source: "ai_visibility_intelligence", competitor: row.competitor, prompts: row.prompts, brandMissingCount: row.brandMissingCount }],
      verificationSteps: [
        "Review the prompt set and map it to an owned page or planned page.",
        "Attach the content diff or brief.",
        "Re-import AI Visibility prompt observations after the change.",
        "Record a later prompt-level observed change; do not call it improvement or attribution without a valid inferential design."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later prompt observation or documented strategy review proof." }
    });
  });
  aiOverviewRows.filter((row) => row.observationStatus === "complete").slice(0, 20).forEach((row, index) => {
    tasks.push({
      id: `ai_visibility_aio_review_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: 57,
      category: "ai_overview_opportunity",
      title: `Review AI Overview opportunity for prompt: ${truncate(row.prompt, 90)}`,
      why: "Imported observation indicates AI Overview/AIO context. This is imported/manual evidence, not live Google proof.",
      how: "Review the imported context and map it to an existing relevant page. Any change remains a propose-only experiment hypothesis with UX Guard and separate approvals; do not add FAQ, schema or links solely to chase inclusion.",
      evidenceClass: "experiment_hypothesis",
      hypothesisStatus: "awaiting_followup",
      automationPermission: "propose",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      allowNewPages: false,
      successBoundary: "A later imported AI Overview observation is prompt-level evidence only and does not prove ranking or causality.",
      evidence: [{ source: "ai_visibility", importId: row.importId || "", prompt: row.prompt, platform: row.platform, notes: row.notes }],
      verificationSteps: [
        "Attach the page/content/schema change.",
        "Import a later SERP/AI observation for the same prompt.",
        "Only mark verified if the later observation supports the claim."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later SERP/AI observation evidence." }
    });
  });
  if (!tasks.length && promptRows.length) {
    const row = promptRows[0];
    tasks.push({
      id: `ai_visibility_monitor_${Date.now()}_0`,
      createdAt: now,
      updatedAt: now,
      source: "ai_visibility_intelligence",
      site,
      host,
      url: "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P3",
      priorityScore: 30,
      category: "ai_visibility_monitoring",
      title: "Schedule next AI Visibility prompt observation import",
      why: "Current imported rows do not create urgent mention/citation gaps, but AI visibility needs dated repeat observations.",
      how: "Run the same prompt set later, capture date/platform/answer/citations, and import the CSV again.",
      evidence: [{ source: "ai_visibility_intelligence", promptCount: promptRows.length }],
      verificationSteps: [
        "Import a later dated AI Visibility CSV.",
        "Compare mention/citation rows against this snapshot.",
        "Mark done with the new import id; mark verified only if the monitoring proof is attached."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later dated prompt observation import." }
    });
  }
  return tasks;
}

function collectAiRows(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "ai_visibility")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host))
    .flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importId: row.importId || item.id || "", site: item.site || "", host: item.host || "" })) : []);
}

function countAiImports(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "ai_visibility")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host))
    .length;
}

function normalizeAiRow(row = {}, options = {}) {
  return {
    ...normalizeAiObservationEvidence(row, { host: options.host, importId: row.importId }),
    brandPosition: numberOrBlank(row.brandPosition),
    answerAccuracy: row.answerAccuracy || "unknown",
    notes: row.notes || "",
    aiOverviewPresence: booleanValue(row.aiOverviewPresence || row.aiOverview || /ai overview|aio/i.test(row.notes || ""))
  };
}

function buildPromptRow(row, options = {}) {
  const hypothesis = buildAiExperimentHypothesis(row);
  return {
    ...row,
    brandPosition: row.brandPosition,
    answerAccuracy: row.answerAccuracy,
    notes: row.notes,
    aiOverviewPresence: row.aiOverviewPresence,
    recommendedAction: hypothesis
      ? hypothesis.recommendedAction
      : row.observationStatus === "needs_data"
        ? `Collect missing observation evidence: ${row.missingFields.join(", ")}.`
        : "Keep monitoring this prompt with dated, comparable observations.",
    ...(hypothesis || {})
  };
}

function buildCompetitorRows(promptRows) {
  const map = new Map();
  promptRows.forEach((row) => {
    row.competitorsMentioned.forEach((competitor) => {
      const key = String(competitor || "").trim();
      if (!key) return;
      const current = map.get(key.toLowerCase()) || { competitor: key, promptCount: 0, actionablePromptCount: 0, brandMissingCount: 0, citationGapCount: 0, prompts: [], platforms: new Set() };
      current.promptCount += 1;
      if (row.actionReady) current.actionablePromptCount += 1;
      if (row.gapType === "mention_gap") current.brandMissingCount += 1;
      if (row.gapType === "citation_gap") current.citationGapCount += 1;
      current.prompts.push(row.prompt);
      current.platforms.add(row.platform);
      map.set(key.toLowerCase(), current);
    });
  });
  return Array.from(map.values()).map((row) => ({
    competitor: row.competitor,
    promptCount: row.promptCount,
    actionablePromptCount: row.actionablePromptCount,
    brandMissingCount: row.brandMissingCount,
    citationGapCount: row.citationGapCount,
    platforms: Array.from(row.platforms),
    prompts: row.prompts.slice(0, 10),
    recommendedAction: row.brandMissingCount ? "Review complete prompt-level samples as experiment hypotheses; do not create a page or visible comparison without demand evidence and approval." : "Monitor the imported competitor mention pattern."
  })).sort((a, b) => b.brandMissingCount - a.brandMissingCount || b.promptCount - a.promptCount || a.competitor.localeCompare(b.competitor));
}

function buildPlatformRows(promptRows) {
  const map = new Map();
  promptRows.forEach((row) => {
    const key = row.platform || "manual";
    const current = map.get(key) || { platform: key, prompts: 0, observedMentions: 0, unknownMentions: 0, mentions: 0, mentionGaps: 0, citationGaps: 0, ownedCitations: 0 };
    current.prompts += 1;
    if (row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false)) current.observedMentions += 1;
    if (!row.metadataComplete || row.mentionedBrand === "unknown") current.unknownMentions += 1;
    if (row.metadataComplete && row.mentionedBrand === true) current.mentions += 1;
    if (row.gapType === "mention_gap") current.mentionGaps += 1;
    if (row.gapType === "citation_gap") current.citationGaps += 1;
    current.ownedCitations += row.ownedCitations.length;
    map.set(key, current);
  });
  return Array.from(map.values()).map((row) => ({
    ...row,
    mentionRate: row.observedMentions ? row.mentions / row.observedMentions : null
  })).sort((a, b) => b.prompts - a.prompts || a.platform.localeCompare(b.platform));
}

function buildCitationRows(promptRows, options = {}) {
  return promptRows.flatMap((row) => row.citationUrls.map((url) => ({
    prompt: row.prompt,
    platform: row.platform,
    url,
    host: hostFromUrl(url),
    owned: options.host ? hostFromUrl(url) === normalizeHost(options.host) : false,
    capturedAt: row.capturedAt,
    importId: row.importId || ""
  }))).slice(0, 200);
}

function summarizeAiVisibility({ promptRows, mentionGaps, citationGaps, needsDataRows, competitorRows, citationRows, aiOverviewRows, tasks }) {
  const observedMentions = promptRows.filter((row) => row.metadataComplete && (row.mentionedBrand === true || row.mentionedBrand === false));
  const mentions = observedMentions.filter((row) => row.mentionedBrand === true).length;
  const ownedCitations = citationRows.filter((row) => row.owned).length;
  return {
    prompts: promptRows.length,
    observedMentions: observedMentions.length,
    unknownMentions: promptRows.length - observedMentions.length,
    mentions,
    mentionRate: observedMentions.length ? mentions / observedMentions.length : null,
    mentionGaps: mentionGaps.length,
    citationGaps: citationGaps.length,
    needsData: needsDataRows.length,
    citationUrls: citationRows.length,
    ownedCitations,
    competitors: competitorRows.length,
    repeatedCompetitors: competitorRows.filter((row) => row.actionablePromptCount >= 2).length,
    aiOverviewRows: aiOverviewRows.length,
    tasks: tasks.length
  };
}

function booleanValue(value) {
  if (typeof value === "boolean") return value;
  const text = String(value || "").trim().toLowerCase();
  return ["true", "yes", "y", "1", "mentioned", "present"].includes(text);
}

function numberOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function truncate(value, limit) {
  const text = String(value || "");
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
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
  buildAiVisibilityIntelligenceSnapshot,
  buildAiVisibilityTasks
};

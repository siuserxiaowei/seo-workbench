import { isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";
import { evaluateComputationReceipt as verifyComputationReceipt } from "./computation-receipt.mjs";

const OUTCOME_STATUSES = Object.freeze([
  "awaiting_followup",
  "observed_change",
  "statistically_uncertain",
  "likely_improvement",
  "causal_estimate_with_control",
  "regressed",
  "no_measurable_change"
]);

const COMPLETED_TASK_STATUSES = new Set(["applied", "closed", "completed", "done", "verified"]);
const ACCEPTED_RECEIPT_INDEPENDENCE = new Set(["separate_process", "independent_reviewer", "independent_organization"]);
const EVALUATOR_VERSION = "2.1.0";

function buildOutcomeValidationSnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const tasks = filterTasks(db.tasks || [], host);
  const evidence = collectEvidence(db, host);
  const rows = tasks
    .map((task) => validateTaskOutcome(task, evidence))
    .sort((left, right) => right.priorityScore - left.priorityScore || String(right.updatedAt || "").localeCompare(String(left.updatedAt || "")));
  const tasksOut = buildOutcomeTasks(rows, { host, site: input.site || host, generatedAt });
  return {
    ok: true,
    schemaVersion: "2.0",
    evaluatorVersion: EVALUATOR_VERSION,
    id: input.id || `outcome_validation_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    rowCount: rows.length,
    taskCount: tasksOut.length,
    rows,
    tasks: tasksOut,
    summary: summarizeRows(rows, tasksOut),
    integrity: [
      "Outcome Validation V2 uses later evidence snapshots only and preserves missing metric values as null.",
      "A task status, proof attachment, technical repair, or positive point delta is not evidence of likely or causal SEO improvement.",
      "Without an inferential model, a comparable before-and-after difference is labeled observed_change only.",
      "An interval crossing the neutral value is statistically_uncertain unless a separately predeclared equivalence test passes with the interval inside its materiality bounds.",
      "causal_estimate_with_control is fail-closed until a computation receipt resolves through an approved independent attester registry; a self-declared receipt cannot unlock causal language.",
      "Traffic, ranking, conversion and revenue changes are never fabricated; missing before/after data remains awaiting_followup."
    ],
    causalBoundary: {
      pointDeltasAreCausal: false,
      taskCompletionProvesOutcome: false,
      technicalRepairProvesRanking: false,
      causalLanguageAllowedOnlyFor: "causal_estimate_with_control"
    }
  };
}

function normalizeOutcomeValidationSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const isV2 = snapshot.schemaVersion === "2.0"
    && snapshot.evaluatorVersion === EVALUATOR_VERSION
    && rows.every((row) => OUTCOME_STATUSES.includes(row.outcomeStatus));
  if (isV2) return snapshot;
  const migratedRows = rows.map((row) => ({
    ...row,
    schemaVersion: "2.0",
    evaluatorVersion: EVALUATOR_VERSION,
    legacyOutcomeStatus: row.outcomeStatus || null,
    outcomeStatus: "awaiting_followup",
    observedDirection: "unknown",
    attribution: "none",
    causalLanguageAllowed: false,
    reason: "This row uses the legacy V1 outcome contract. Rebuild with Outcome Validation V2; the old label is not promoted to a likely or causal result.",
    needsData: unique([...(row.needsData || []), "Outcome Validation V2 rebuild from comparable evidence"]),
    nextStep: "Rebuild Outcome Validation V2 from the original task and comparable evidence."
  }));
  const tasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
  return {
    ...snapshot,
    schemaVersion: "legacy_v1_fallback",
    evaluatorVersion: EVALUATOR_VERSION,
    legacyStatusContract: true,
    rows: migratedRows,
    rowCount: migratedRows.length,
    summary: summarizeRows(migratedRows, tasks),
    integrity: unique([
      ...(snapshot.integrity || []),
      "Legacy V1 outcome labels are preserved only in legacyOutcomeStatus and are downgraded to awaiting_followup until V2 recomputes them.",
      "A legacy improved label is not mapped to likely_improvement or causal_estimate_with_control."
    ])
  };
}

function validateTaskOutcome(task = {}, evidence = emptyEvidence()) {
  const url = task.url || task.targetUrl || "";
  const keyword = task.keyword || task.query || "";
  const createdAt = task.createdAt || "";
  const updatedAt = task.updatedAt || createdAt || "";
  const baseline = outcomeBaseline(task);
  const baselineAt = baseline.at;
  const proofBinding = evaluateProofBinding(task.proof || {}, evidence);
  const proofProvided = proofBinding.provided;
  const implementationComplete = COMPLETED_TASK_STATUSES.has(String(task.status || "").toLowerCase());
  const checks = [
    technicalOutcome(task, evidence, url, baselineAt),
    trafficOutcome(task, evidence, url, keyword, baselineAt),
    rankingOutcome(task, evidence, url, keyword, baselineAt),
    conversionOutcome(task, evidence, url, keyword, baselineAt)
  ].filter(Boolean);
  const followupEvidence = checks.filter((row) => row.hasFollowup).length;
  const outcomeChecks = checks.filter((row) => row.type !== "technical");
  const outcomeFollowupEvidence = outcomeChecks.filter((row) => row.hasFollowup).length;
  const comparableEvidence = outcomeChecks.filter((row) => row.isComparable).length;
  const observedDirection = combineDirections(outcomeChecks.filter((row) => row.isComparable).map((row) => row.observedDirection));
  const experiment = findExperimentContext(task, evidence, baselineAt);
  const classification = classifyOutcome({
    implementationComplete,
    proofProvided,
    baselineTimestampReliable: baseline.reliable,
    followupEvidence: outcomeFollowupEvidence,
    comparableEvidence,
    observedDirection,
    experiment
  });
  const outcomeStatus = classification.outcomeStatus;
  const priority = outcomePriority({ task, outcomeStatus, proofProvided, observedDirection });
  const technicalCheck = checks.find((row) => row.type === "technical") || null;
  const needsData = unique([
    ...classification.needsData,
    ...checks.flatMap((row) => row.needsData || []),
    ...(!proofProvided && implementationComplete ? ["traceable implementation proof"] : [])
  ]);
  return {
    schemaVersion: "2.0",
    evaluatorVersion: EVALUATOR_VERSION,
    id: `outcome_${hashText(`${task.id || task.taskId || ""}:${outcomeStatus}:${updatedAt}`)}`,
    taskId: task.id || task.taskId || "",
    experimentId: experiment.experimentId,
    source: task.source || "",
    host: task.host || "",
    url,
    keyword,
    title: task.title || keyword || "SEO task",
    status: task.status || "todo",
    implementationComplete,
    priority,
    priorityScore: priorityScore(priority),
    proofStatus: proofProvided ? "provided" : "missing",
    proofBindingStatus: proofBinding.status,
    proofArtifactRefs: proofBinding.artifactRefs,
    technicalPostconditionStatus: technicalCheck ? technicalCheck.technicalPostconditionStatus : "not_applicable",
    outcomeStatus,
    observedDirection,
    attribution: classification.attribution,
    causalLanguageAllowed: outcomeStatus === "causal_estimate_with_control",
    followupEvidence,
    outcomeFollowupEvidence,
    comparableEvidence,
    createdAt,
    updatedAt,
    baselineAt,
    baselineSource: baseline.source,
    baselineTimestampReliable: baseline.reliable,
    checks,
    experiment: publicExperimentContract(experiment),
    gates: classification.gates,
    needsData,
    reason: classification.reason,
    nextStep: nextStepFor({ outcomeStatus, observedDirection, implementationComplete, proofProvided, needsData }),
    evidenceRefs: unique([
      ...checks.flatMap((row) => row.evidenceRefs || []),
      ...experiment.evidenceRefs
    ]).slice(0, 20),
    evidence: unique(checks.flatMap((row) => row.evidence || [])).slice(0, 20)
  };
}

function classifyOutcome(input = {}) {
  const experiment = input.experiment || emptyExperiment();
  const baselineGate = evaluateBaselineSampleGate({
    implementationComplete: input.implementationComplete,
    proofProvided: input.proofProvided,
    baselineTimestampReliable: input.baselineTimestampReliable,
    followupEvidence: input.followupEvidence,
    comparableEvidence: input.comparableEvidence,
    experiment
  });
  const controlGate = evaluateControlGate(experiment);
  const confounderGate = evaluateConfounderGate(experiment);
  const gates = {
    baselineSample: baselineGate,
    proof: gateFromBoolean(input.proofProvided, "traceable implementation proof"),
    experimentArtifacts: evaluateExperimentArtifactGate(experiment),
    controlCounterfactual: controlGate,
    confounders: confounderGate,
    modelDiagnostics: gateFromBoolean(experiment.modelDiagnosticsPassed, "model diagnostics"),
    guardrails: gateFromBoolean(experiment.guardrailsPassed, "guardrail result"),
    interval: evaluateIntervalGate(experiment)
  };
  if (!input.implementationComplete) {
    return classification("awaiting_followup", "none", "The change is not recorded as applied or completed.", gates, ["applied or completed change record"]);
  }
  if (input.baselineTimestampReliable === false) {
    return classification(
      "awaiting_followup",
      "none",
      "The task is marked complete, but no explicit applied/completed/proof timestamp defines the outcome window.",
      gates,
      ["explicit appliedAt, completedAt, verifiedAt, doneAt, closedAt, or proof.providedAt timestamp"]
    );
  }
  if (!input.comparableEvidence) {
    return classification("awaiting_followup", "none", "No comparable baseline and follow-up evidence is available after the change.", gates, baselineGate.needsData);
  }
  if (!input.proofProvided) {
    return classification(
      "observed_change",
      "none",
      `A comparable ${input.observedDirection || "unknown"} difference was observed, but the completed change has no traceable implementation proof.`,
      gates,
      ["traceable implementation proof bound to the applied change"]
    );
  }
  if (!experiment.hasInferenceModel) {
    return classification(
      "observed_change",
      "none",
      `A comparable ${input.observedDirection || "unknown"} difference was observed, but no inferential model supports a stronger label.`,
      gates,
      ["inferential model, interval, and diagnostics for any likely or causal claim"]
    );
  }
  if (experiment.sourceBoundDefinition !== true || experiment.sourceBoundOutcome !== true || experiment.measurementAfterBaseline !== true) {
    return classification(
      "observed_change",
      "none",
      "A model was named, but the inference is not bound to both a predeclared experiment definition and a post-change outcome artifact; only the observed difference can be reported.",
      gates,
      evaluateExperimentArtifactGate(experiment).needsData
    );
  }
  const intervalDecisionReady = experiment.interval.valid && experiment.interval.confidenceLevel >= 0.95;
  if (qualifiesForEquivalence(experiment, input)) {
    return classification(
      "no_measurable_change",
      "non_causal_inference",
      "A separately predeclared equivalence test passed and the interval stays inside its materiality bounds.",
      gates,
      []
    );
  }
  if (intervalDecisionReady && experiment.interval.crossesNeutral) {
    const uncertaintyNeeds = missingInferenceRequirements(experiment).filter((item) => !item.includes("interval"));
    return classification(
      "statistically_uncertain",
      "non_causal_inference",
      "The inferential interval crosses the neutral value, so direction is statistically uncertain.",
      gates,
      uncertaintyNeeds
    );
  }
  if (!intervalDecisionReady) {
    return classification(
      "observed_change",
      "none",
      "An inference model was named, but no valid 95% or stronger interval is available; only the observed difference can be reported.",
      gates,
      ["valid 95% or stronger inferential interval with lower, upper, neutral value, and confidence level"]
    );
  }
  const baseInferencePass = experiment.followupWindowComplete === true
    && Boolean(experiment.hypothesis)
    && Boolean(experiment.primaryMetric)
    && Boolean(experiment.expectedDirection)
    && experiment.interval.confidenceLevel >= 0.95
    && experiment.minimumSamplePassed === true
    && experiment.modelDiagnosticsPassed === true
    && experiment.confoundersReviewed === true
    && experiment.guardrailsPassed === true;
  const directionConsistent = intervalMatchesObservedDirection(experiment.interval.direction, input.observedDirection);
  if (["favorable", "unfavorable"].includes(experiment.interval.direction) && !directionConsistent) {
    return classification(
      "observed_change",
      "none",
      `The declared inferential direction (${experiment.interval.direction}) conflicts with the comparable observed direction (${input.observedDirection || "unknown"}); the stronger label is rejected.`,
      gates,
      ["source-bound reconciliation between the primary observed metric and the inferential result"]
    );
  }
  if (experiment.interval.direction === "unfavorable" && baseInferencePass) {
    return classification(
      "regressed",
      "non_causal_inference",
      "The predeclared metric interval excludes neutral in the unfavorable direction and the inference-quality gates pass.",
      gates,
      []
    );
  }
  if (experiment.interval.direction === "favorable" && baseInferencePass) {
    if (experiment.credibleControl === true
      && experiment.pretrendPassed === true
      && experiment.causalEvidenceBound === true
      && experiment.computationReceiptValid === true) {
      return classification(
        "causal_estimate_with_control",
        "causal_with_control",
        "The favorable interval and all control, pre-period, diagnostic, confounder, and guardrail gates pass.",
        gates,
        []
      );
    }
    return classification(
      "likely_improvement",
      "non_causal_inference",
      "The favorable interval, sample, diagnostic, confounder, and guardrail gates pass, but this remains non-causal.",
      gates,
      unique([...controlGate.needsData])
    );
  }
  return classification(
    "observed_change",
    "none",
    "Comparable evidence exists, but the evidence gates do not support a likely, regressed, no-change, or causal inference label.",
    gates,
    missingInferenceRequirements(experiment)
  );
}

function evaluateBaselineSampleGate(input = {}) {
  const experiment = input.experiment || emptyExperiment();
  const needsData = [];
  if (!input.implementationComplete) needsData.push("applied or completed change record");
  if (input.implementationComplete && !input.proofProvided) needsData.push("traceable implementation proof");
  if (input.baselineTimestampReliable === false) needsData.push("explicit applied/completed timestamp");
  if (!input.comparableEvidence) needsData.push("comparable baseline and follow-up evidence");
  if (experiment.hasInferenceModel && experiment.followupWindowComplete !== true) needsData.push("completed follow-up window");
  if (experiment.hasInferenceModel && experiment.minimumSamplePassed !== true) needsData.push("passing predeclared minimum sample policy");
  return {
    status: needsData.length ? "needs_data" : "pass",
    needsData,
    reason: needsData.length ? `Missing ${needsData.join(", ")}.` : "Baseline, follow-up, and applicable sample gates pass."
  };
}

function evaluateExperimentArtifactGate(experiment = {}) {
  const needsData = [];
  if (experiment.sourceBoundDefinition !== true) needsData.push("source-bound predeclared experiment definition");
  if (experiment.sourceBoundOutcome !== true) needsData.push("source-bound experiment outcome artifact");
  if (experiment.measurementAfterBaseline !== true) needsData.push("outcome measurement captured after the applied baseline");
  return {
    status: needsData.length ? "needs_data" : "pass",
    needsData,
    reason: needsData.length ? "Inference artifacts are missing, unbound, or outside the post-change window." : "Experiment definition and post-change outcome artifacts are source-bound."
  };
}

function evaluateControlGate(experiment = {}) {
  const needsData = [];
  if (experiment.credibleControl !== true) needsData.push("credible control or counterfactual");
  if (experiment.pretrendPassed !== true) needsData.push("passing pre-trend or pre-period fit");
  return {
    status: needsData.length ? "needs_data" : "pass",
    needsData,
    reason: needsData.length ? "Causal attribution is not available." : "Control and pre-period gates pass."
  };
}

function evaluateConfounderGate(experiment = {}) {
  const needsData = experiment.confoundersReviewed === true ? [] : ["completed material-confounder review"];
  return {
    status: needsData.length ? "needs_data" : "pass",
    needsData,
    reason: needsData.length ? "Absence of an annotation is not proof that no confounder occurred." : "Material confounders were reviewed."
  };
}

function technicalOutcome(task, evidence, url, baselineAt) {
  if (!url || !/audit|technical|title|description|canonical|noindex|robots|h1|schema|alt|link|sitemap|redirect|404|http/i.test(`${task.source || ""} ${task.category || ""} ${task.title || ""}`)) return null;
  const laterAudit = latestAfter(evidence.pageAudits.filter((row) => sameUrl(row.url, url)), baselineAt, (row) => row.checkedAt || row.receivedAt || row.createdAt);
  const latestSite = latestAfter(evidence.siteAudits, baselineAt, (row) => row.checkedAt || row.receivedAt || row.createdAt || row.importedAt);
  const siteIssuesKnown = Boolean(latestSite && Array.isArray(latestSite.issues));
  const openIssues = siteIssuesKnown
    ? latestSite.issues.filter((issue) => sameUrl(issue.url, url) && ["P0", "P1"].includes(issue.priority || ""))
    : [];
  const pageFixesKnown = Boolean(laterAudit && Array.isArray(laterAudit.fixes));
  const hasFollowup = Boolean(laterAudit || latestSite);
  const isComparable = Boolean((siteIssuesKnown || pageFixesKnown) && hasFollowup);
  const resolved = Boolean(isComparable && openIssues.length === 0 && (!pageFixesKnown || laterAudit.fixes.length === 0));
  const baselineScore = parseOptionalNumber(task.scoreAtCreation);
  const afterScore = parseOptionalNumber(laterAudit && laterAudit.score);
  const scoreDelta = baselineScore != null && afterScore != null ? afterScore - baselineScore : null;
  const observedDirection = !isComparable
    ? "unknown"
    : resolved
      ? "positive"
      : scoreDelta != null && scoreDelta < 0
        ? "negative"
        : "unchanged";
  return {
    type: "technical",
    hasFollowup,
    isComparable,
    observationStatus: !hasFollowup ? "awaiting_followup" : isComparable ? "observed_change" : "needs_data",
    verdict: !hasFollowup ? "awaiting_followup" : isComparable ? "observed_change" : "needs_data",
    observedDirection,
    technicalPostconditionStatus: !hasFollowup ? "awaiting_followup" : resolved ? "verified_fixed" : isComparable ? "unresolved" : "manual_review",
    before: { score: baselineScore, taskCreatedAt: baselineAt || null },
    after: {
      pageAuditId: laterAudit && (laterAudit.evidenceId || laterAudit.id) || null,
      score: afterScore,
      openP0P1Issues: siteIssuesKnown ? openIssues.length : null
    },
    delta: { score: scoreDelta },
    needsData: isComparable ? [] : ["comparable technical postcondition evidence"],
    evidenceRefs: [
      laterAudit && (laterAudit.evidenceId || laterAudit.id) ? `page_audit:${laterAudit.evidenceId || laterAudit.id}` : "",
      latestSite && latestSite.id ? `site_audit:${latestSite.id}` : ""
    ].filter(Boolean),
    evidence: [
      laterAudit ? `later page audit ${laterAudit.evidenceId || laterAudit.id || "unknown"}` : "",
      latestSite ? `later site audit ${latestSite.id || "unknown"}; URL-level P0/P1=${siteIssuesKnown ? openIssues.length : "unknown"}` : ""
    ].filter(Boolean)
  };
}

function trafficOutcome(task, evidence, url, keyword, baselineAt) {
  if (!/traffic|ctr|click|gsc|snippet|rank|position/i.test(`${task.source || ""} ${task.category || ""} ${task.title || ""}`)) return null;
  const points = evidence.trafficPoints.filter((row) => matchUrlKeyword(row, url, keyword)).sort(comparePointDates);
  const before = latestBefore(points, baselineAt, (row) => row.date);
  const after = latestAfter(points, baselineAt, (row) => row.date);
  return metricObservation({
    type: "traffic",
    before,
    after,
    metrics: [
      metricDelta("clicks", before, after, "increase"),
      metricDelta("ctr", before, after, "increase"),
      metricDelta("position", before, after, "decrease")
    ],
    slim: slimTraffic,
    evidenceRef: after && after.snapshotId ? `gsc:${after.snapshotId}` : "",
    evidenceText: after ? `later GSC row ${after.snapshotId || "unknown"} ${after.query || keyword || ""}` : ""
  });
}

function rankingOutcome(task, evidence, url, keyword, baselineAt) {
  if (!keyword && !/rank|position|keyword|lost|recovery/i.test(`${task.source || ""} ${task.category || ""} ${task.title || ""}`)) return null;
  if (keyword && !/rank|position|keyword|lost|recovery|traffic|gsc|ctr/i.test(`${task.source || ""} ${task.category || ""} ${task.title || ""}`)) return null;
  const points = evidence.positionPoints.filter((row) => matchUrlKeyword(row, url, keyword)).sort(comparePointDates);
  const before = latestBefore(points, baselineAt, (row) => row.date);
  const after = latestAfter(points, baselineAt, (row) => row.date);
  return metricObservation({
    type: "ranking",
    before,
    after,
    metrics: [metricDelta("position", before, after, "decrease")],
    slim: slimRank,
    evidenceRef: after && (after.snapshotId || after.importId) ? `position_tracking:${after.snapshotId || after.importId}` : "",
    evidenceText: after ? `later Position Tracking row ${after.snapshotId || after.importId || "unknown"} ${after.keyword || keyword || ""}` : ""
  });
}

function conversionOutcome(task, evidence, url, keyword, baselineAt) {
  if (!/conversion|business|revenue|value|cta|ux|cro/i.test(`${task.source || ""} ${task.category || ""} ${task.title || ""}`)) return null;
  const points = evidence.conversionPoints.filter((row) => matchUrlKeyword(row, url, keyword)).sort(comparePointDates);
  const before = latestBefore(points, baselineAt, (row) => row.date);
  const after = latestAfter(points, baselineAt, (row) => row.date);
  return metricObservation({
    type: "conversion",
    before,
    after,
    metrics: [
      metricDelta("conversions", before, after, "increase"),
      metricDelta("conversionRate", before, after, "increase"),
      metricDelta("revenue", before, after, "increase")
    ],
    slim: slimConversion,
    evidenceRef: after && after.snapshotId ? `conversion:${after.snapshotId}` : "",
    evidenceText: after ? `later conversion row ${after.snapshotId || "unknown"} ${after.landingPage || url || ""}` : ""
  });
}

function metricObservation(input) {
  const hasFollowup = Boolean(input.after);
  const knownMetrics = input.metrics.filter((metric) => metric.before != null && metric.after != null);
  const isComparable = Boolean(input.before && input.after && knownMetrics.length);
  const observedDirection = isComparable ? combineDirections(knownMetrics.map((metric) => metric.direction)) : "unknown";
  return {
    type: input.type,
    hasFollowup,
    isComparable,
    observationStatus: !hasFollowup ? "awaiting_followup" : isComparable ? "observed_change" : "needs_data",
    verdict: !hasFollowup ? "awaiting_followup" : isComparable ? "observed_change" : "needs_data",
    observedDirection,
    before: input.slim(input.before),
    after: input.slim(input.after),
    delta: Object.fromEntries(input.metrics.map((metric) => [metric.name, metric.delta])),
    metricObservations: input.metrics,
    needsData: isComparable ? [] : [`comparable ${input.type} baseline and follow-up values`],
    evidenceRefs: input.evidenceRef ? [input.evidenceRef] : [],
    evidence: input.evidenceText ? [input.evidenceText] : []
  };
}

function collectEvidence(db, host) {
  const pageAudits = sortByDate(filterByHost(db.audits || [], host, (row) => row.url || row.origin || row.host), (row) => row.checkedAt || row.receivedAt || row.createdAt);
  const siteAudits = sortByDate(filterByHost(db.siteAudits || [], host, (row) => row.host || row.site), (row) => row.checkedAt || row.receivedAt || row.createdAt || row.importedAt);
  const trafficSnapshots = filterByHost(db.trafficSnapshots || [], host, (row) => row.host || row.site || row.url).filter(isVerifiedGscTrafficSnapshot);
  const positionSnapshots = filterByHost(db.positionTrackingSnapshots || [], host, (row) => row.host || row.site);
  const semrushPositionImports = filterByHost(db.semrushImports || [], host, (row) => row.host || row.site).filter((row) => row.kind === "position_tracking");
  const conversionSnapshots = filterByHost(db.conversionSnapshots || [], host, (row) => row.host || row.site);
  const experimentDefinitions = filterByHost(db.experimentDefinitions || [], host, (row) => row.host || row.site || row.url);
  const experimentOutcomes = filterByHost(db.experimentOutcomeSnapshots || [], host, (row) => row.host || row.site || row.url)
    .filter((snapshot) => snapshot.collectionRole !== "experiment_outcome_snapshot" && !snapshot.sourceOutcomeValidationId)
    .flatMap((snapshot) => Array.isArray(snapshot.rows)
      ? snapshot.rows.map((row) => ({ ...row, outcomeSnapshotId: snapshot.id || row.outcomeSnapshotId || "" }))
      : [snapshot]);
  return {
    pageAudits,
    siteAudits,
    trafficPoints: sortByDate(trafficSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => ({
      ...row,
      snapshotId: snapshot.id || "",
      date: row.date || snapshot.capturedAt || snapshot.receivedAt || snapshot.createdAt || ""
    }))), (row) => row.date),
    positionPoints: sortByDate([
      ...positionSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => ({
        ...row,
        snapshotId: snapshot.id || "",
        date: row.date || snapshot.createdAt || snapshot.importedAt || ""
      }))),
      ...semrushPositionImports.flatMap((item) => (item.rows || []).map((row) => ({
        ...row,
        importId: item.id || "",
        date: row.date || item.importedAt || item.createdAt || ""
      })))
    ], (row) => row.date),
    conversionPoints: sortByDate(conversionSnapshots.flatMap((snapshot) => (snapshot.rows || []).map((row) => ({
      ...row,
      snapshotId: snapshot.id || "",
      date: row.date || snapshot.importedAt || snapshot.createdAt || ""
    }))), (row) => row.date),
    experimentDefinitions,
    experimentOutcomes,
    evidenceLedger: filterEvidenceLedger(db.evidenceLedger || [], host),
    attesterRegistry: Array.isArray(db.attesterRegistry) ? db.attesterRegistry : [],
    proofArtifacts: collectProofArtifacts(db, host)
  };
}

function collectProofArtifacts(db = {}, host = "") {
  const collections = [
    "audits",
    "siteAudits",
    "jobs",
    "externalIssueRuns",
    "verifierRuns",
    "semrushImports",
    "urlInspections",
    "urlInventories",
    "sitemapDiagnostics",
    "backlinkIntelligenceSnapshots",
    "aiVisibilityIntelligenceSnapshots",
    "contentQualitySnapshots",
    "serpEvidenceSnapshots",
    "conversionSnapshots",
    "logAnalysisSnapshots",
    "internalLinkGraphs",
    "pageSpeedSnapshots",
    "businessImpactForecasts",
    "positionTrackingSnapshots",
    "onPageIdeasSnapshots",
    "decayFreshnessSnapshots",
    "frameworkTemplateSnapshots",
    "frameworkPatchPlans",
    "changeLog"
  ];
  const artifacts = [];
  for (const collection of collections) {
    for (const record of Array.isArray(db[collection]) ? db[collection] : []) {
      if (!proofRecordMatchesHost(record, host, collection)) continue;
      const assessment = assessProofArtifact(collection, record);
      artifacts.push({
        collection,
        record,
        usable: assessment.usable,
        reason: assessment.reason,
        ids: proofRecordIds(record),
        urls: proofRecordUrls(record)
      });
      if (collection === "audits") {
        for (const screenshot of Array.isArray(record.screenshots) ? record.screenshots : []) {
          artifacts.push({
            collection: "screenshots",
            record: screenshot,
            usable: true,
            reason: "stored_screenshot",
            ids: proofRecordIds(screenshot),
            urls: proofRecordUrls(screenshot)
          });
        }
      }
    }
  }
  return artifacts;
}

function proofRecordMatchesHost(record = {}, host, collection) {
  if (!host) return true;
  const candidates = [record.host, record.site, record.siteId, record.url, record.page, record.targetUrl, record.origin]
    .map(normalizeHost)
    .filter(Boolean);
  if (!candidates.length) return collection === "verifierRuns";
  return candidates.some((candidate) => candidate === host);
}

function assessProofArtifact(collection, record = {}) {
  if (collection === "jobs") {
    return String(record.status || "").toLowerCase() === "succeeded"
      ? { usable: true, reason: "succeeded_job" }
      : { usable: false, reason: "job_not_succeeded" };
  }
  if (collection === "verifierRuns") {
    const passedAssertions = parseOptionalNumber(record.assertionSummary && record.assertionSummary.passed);
    const failedAssertions = parseOptionalNumber(record.assertionSummary && record.assertionSummary.failed);
    const totalAssertions = parseOptionalNumber(record.assertionSummary && record.assertionSummary.total);
    const passed = record.ok === true
      && String(record.summary && record.summary.status || "").toLowerCase() === "passed"
      && totalAssertions > 0
      && failedAssertions === 0
      && passedAssertions === totalAssertions;
    return passed
      ? { usable: true, reason: "passing_nonempty_verifier_run" }
      : { usable: false, reason: "verifier_run_not_usable" };
  }
  if (collection === "externalIssueRuns") {
    const status = String(record.status || record.result && record.result.status || "").toLowerCase();
    return ["succeeded", "success", "created", "completed"].includes(status)
      ? { usable: true, reason: "completed_external_run" }
      : { usable: false, reason: "external_run_not_completed" };
  }
  if (collection === "changeLog") {
    const action = String(record.action || "").toLowerCase();
    const afterStatus = String(record.after && record.after.status || "").toLowerCase();
    const usable = ["applied", "published", "deployed", "verified", "succeeded", "completed"].includes(action)
      || ["applied", "published", "deployed", "verified", "completed", "done"].includes(afterStatus);
    return usable
      ? { usable: true, reason: "applied_or_verified_change_record" }
      : { usable: false, reason: "change_record_not_applied_or_verified" };
  }
  const status = String(record.status || record.state || "").toLowerCase();
  if (["failed", "rejected", "blocked", "rolled_back", "missing", "unavailable"].includes(status)) {
    return { usable: false, reason: "artifact_status_not_usable" };
  }
  return { usable: true, reason: "stored_evidence_artifact" };
}

function proofRecordIds(record = {}) {
  return unique([
    record.id,
    record.evidenceId,
    record.jobId,
    record.runId,
    record.importId,
    record.snapshotId,
    record.changeId,
    record.screenshotId
  ]);
}

function proofRecordUrls(record = {}) {
  return unique([
    record.proofUrl,
    record.pullRequestUrl,
    record.htmlUrl,
    record.result && record.result.url
  ]).map(normalizeProofUrl).filter(Boolean);
}

function findExperimentContext(task, evidence, baselineAt) {
  const taskId = task.id || task.taskId || "";
  const experimentId = task.experimentId || task.experimentDefinitionId || "";
  const definition = (evidence.experimentDefinitions || []).find((row) =>
    (experimentId && (row.id === experimentId || row.experimentId === experimentId))
    || (taskId && row.taskId === taskId)
  ) || null;
  const resolvedExperimentId = experimentId || definition && (definition.experimentId || definition.id) || "";
  const matchingOutcomes = (evidence.experimentOutcomes || []).filter((row) => {
    const matches = (resolvedExperimentId && row.experimentId === resolvedExperimentId)
      || (taskId && row.taskId === taskId);
    if (!matches) return false;
    const capturedAt = row.capturedAt || row.createdAt || row.generatedAt || row.measuredAt || "";
    return Boolean(capturedAt && (!baselineAt || String(capturedAt) > String(baselineAt)));
  });
  const outcome = sortByDate(matchingOutcomes, (row) => row.capturedAt || row.createdAt || row.generatedAt || row.measuredAt).at(-1) || null;
  const raw = mergeExperimentInputs(
    definition,
    task.experimentDefinition,
    task.outcomeEvaluation,
    task.experimentResult,
    outcome
  );
  if (!outcome && !validDateTime(raw.capturedAt || raw.measuredAt || raw.generatedAt)) {
    delete raw.interval;
    delete raw.confidenceInterval;
    delete raw.effectInterval;
    delete raw.inferenceModel;
    delete raw.model;
    delete raw.inference;
    delete raw.inferenceMethod;
    delete raw.method;
    delete raw.modelVersion;
  }
  const normalized = normalizeExperiment(raw, {
    experimentId: resolvedExperimentId || raw.experimentId || raw.id || "",
    sourceBoundDefinition: Boolean(definition && (definition.id || definition.experimentId)),
    sourceBoundOutcome: Boolean(outcome && (outcome.outcomeSnapshotId || outcome.id)),
    evidenceLedger: evidence.evidenceLedger || [],
    attesterRegistry: evidence.attesterRegistry || [],
    evidenceRefs: [
      definition && (definition.id || definition.experimentId) ? `experiment_definition:${definition.id || definition.experimentId}` : "",
      outcome && (outcome.outcomeSnapshotId || outcome.id) ? `experiment_outcome:${outcome.outcomeSnapshotId || outcome.id}` : ""
    ].filter(Boolean)
  });
  normalized.measurementAfterBaseline = Boolean(normalized.capturedAt && (!baselineAt || normalized.capturedAt > baselineAt));
  return normalized;
}

function normalizeExperiment(raw = {}, options = {}) {
  const rejectedEvidenceClass = raw.evidenceClass === "vendor_claim" || raw.inferenceModel && raw.inferenceModel.evidenceClass === "vendor_claim"
    ? "vendor_claim"
    : null;
  if (rejectedEvidenceClass) {
    raw = { ...raw, inferenceModel: {}, model: {}, inferenceMethod: "", method: "", modelVersion: "" };
  }
  const inferenceModel = objectValue(raw.inferenceModel || raw.model || raw.inference);
  const intervalRaw = raw.interval || raw.confidenceInterval || raw.effectInterval || inferenceModel.interval;
  const interval = normalizeInterval(intervalRaw, raw);
  const expectedDirection = normalizeExpectedDirection(raw.expectedDirection || raw.hypothesis && raw.hypothesis.expectedDirection || raw.primaryMetric && raw.primaryMetric.expectedDirection);
  interval.direction = intervalDirection(interval, expectedDirection);
  const method = stringValue(inferenceModel.method || inferenceModel.name || raw.method || raw.inferenceMethod);
  const modelVersion = stringValue(inferenceModel.version || raw.modelVersion);
  const equivalenceRaw = objectValue(raw.equivalenceTest);
  const capturedAt = stringValue(raw.capturedAt || raw.measuredAt || raw.generatedAt || raw.createdAt);
  return {
    experimentId: options.experimentId || stringValue(raw.experimentId || raw.id),
    hypothesis: stringValue(raw.hypothesis && raw.hypothesis.statement || raw.hypothesis),
    primaryMetric: stringValue(raw.primaryMetric && raw.primaryMetric.name || raw.primaryMetric),
    expectedDirection,
    method,
    modelVersion,
    capturedAt: validDateTime(capturedAt) ? capturedAt : null,
    hasInferenceModel: Boolean(method && modelVersion),
    evidenceClass: rejectedEvidenceClass || stringValue(raw.evidenceClass || inferenceModel.evidenceClass) || null,
    sourceBoundDefinition: options.sourceBoundDefinition === true,
    sourceBoundOutcome: options.sourceBoundOutcome === true,
    causalEvidenceBound: options.sourceBoundDefinition === true
      && options.sourceBoundOutcome === true
      && hasCausalArtifactRefs(raw),
    ...evaluateComputationReceipt(raw, options),
    interval,
    estimate: parseOptionalNumber(raw.estimate ?? raw.effectEstimate ?? (intervalRaw && intervalRaw.estimate)),
    followupWindowComplete: explicitPass(raw.followupWindowComplete ?? raw.followupComplete ?? raw.postWindowComplete),
    minimumSamplePassed: explicitPass(raw.minimumSamplePassed ?? raw.samplePolicyPassed ?? (raw.sample && raw.sample.passed)),
    modelDiagnosticsPassed: explicitPass(inferenceModel.diagnosticsPassed ?? raw.modelDiagnosticsPassed ?? (raw.diagnostics && raw.diagnostics.passed)),
    credibleControl: explicitPass((raw.control && (raw.control.credible ?? raw.control.valid ?? raw.control.passed)) ?? (raw.counterfactual && (raw.counterfactual.credible ?? raw.counterfactual.valid ?? raw.counterfactual.passed)) ?? raw.credibleControl),
    pretrendPassed: explicitPass((raw.pretrend && raw.pretrend.passed) ?? (raw.prePeriodFit && raw.prePeriodFit.passed) ?? raw.pretrendPassed),
    confoundersReviewed: explicitPass((raw.confounderReview && (raw.confounderReview.passed ?? raw.confounderReview.completed)) ?? raw.confoundersReviewed),
    guardrailsPassed: explicitPass((raw.guardrails && raw.guardrails.passed) ?? raw.guardrailsPassed),
    equivalenceTest: {
      method: stringValue(equivalenceRaw.method),
      passed: explicitPass(equivalenceRaw.passed),
      bounds: normalizeBounds(equivalenceRaw.predeclaredBounds || equivalenceRaw.bounds)
    },
    evidenceRefs: unique([...(options.evidenceRefs || []), ...arrayValue(raw.evidenceRefs).map(String)])
  };
}

function normalizeInterval(value, raw = {}) {
  const interval = Array.isArray(value)
    ? { lower: value[0], upper: value[1] }
    : objectValue(value);
  const lower = parseOptionalNumber(interval.lower ?? interval.low ?? interval.lowerBound);
  const upper = parseOptionalNumber(interval.upper ?? interval.high ?? interval.upperBound);
  const neutral = parseOptionalNumber(interval.neutral ?? interval.neutralValue ?? raw.neutralValue) ?? 0;
  const confidenceLevel = normalizeConfidenceLevel(interval.confidenceLevel ?? interval.level ?? raw.confidenceLevel);
  const valid = lower != null && upper != null && lower <= upper && confidenceLevel != null;
  return {
    lower,
    upper,
    neutral,
    confidenceLevel,
    valid,
    crossesNeutral: valid ? lower <= neutral && upper >= neutral : null,
    direction: "unknown"
  };
}

function buildOutcomeTasks(rows = [], input = {}) {
  const now = input.generatedAt || new Date().toISOString();
  return rows
    .filter((row) => row.outcomeStatus === "regressed"
      || row.outcomeStatus === "statistically_uncertain"
      || row.outcomeStatus === "no_measurable_change"
      || (row.outcomeStatus === "awaiting_followup" && row.implementationComplete)
      || (row.outcomeStatus === "observed_change" && ["negative", "mixed"].includes(row.observedDirection)))
    .slice(0, 40)
    .map((row, index) => ({
      id: `outcome_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "outcome_validation",
      site: input.site || input.host || "",
      host: input.host || "",
      url: row.url || "",
      keyword: row.keyword || "",
      evidenceId: row.id,
      status: "todo",
      priority: row.outcomeStatus === "regressed" ? "P1" : "P2",
      priorityScore: row.outcomeStatus === "regressed" ? 75 : 50,
      category: "outcome_recheck",
      automationPermission: "propose",
      title: `Recheck outcome: ${row.title}`,
      why: `Outcome status is ${row.outcomeStatus}. ${row.reason}`,
      how: "Review the declared metric and evidence window, then collect comparable follow-up evidence or repair the experiment design. Do not describe a point delta as likely or causal improvement.",
      evidence: row.evidenceRefs,
      verificationSteps: [
        "Open the original task and its implementation proof.",
        "Check the baseline, follow-up window, missing values, segment, and primary metric.",
        "For likely inference, require an interval, sample gate, model diagnostics, reviewed confounders, and passing guardrails.",
        "For a causal estimate, additionally require a credible control or counterfactual and passing pre-period diagnostics.",
        "Rebuild Outcome Validation and retain the exact seven-state result."
      ],
      proof: { required: true, status: "missing", note: "Completion requires later outcome evidence; an internal task status or proof note is not an SEO outcome." }
    }));
}

function summarizeRows(rows, tasks) {
  const statusCounts = Object.fromEntries(OUTCOME_STATUSES.map((status) => [status, rows.filter((row) => row.outcomeStatus === status).length]));
  return {
    schemaVersion: "2.0",
    available: true,
    rows: rows.length,
    tasks: tasks.length,
    statusCounts,
    awaitingFollowup: statusCounts.awaiting_followup,
    observedChange: statusCounts.observed_change,
    statisticallyUncertain: statusCounts.statistically_uncertain,
    likelyImprovement: statusCounts.likely_improvement,
    causalEstimateWithControl: statusCounts.causal_estimate_with_control,
    regressed: statusCounts.regressed,
    noMeasurableChange: statusCounts.no_measurable_change,
    withFollowupEvidence: rows.filter((row) => row.followupEvidence > 0).length,
    comparableEvidence: rows.filter((row) => row.comparableEvidence > 0).length,
    proofWithoutOutcome: rows.filter((row) => row.proofStatus === "provided" && row.outcomeStatus === "awaiting_followup").length,
    priorityCounts: countBy(rows, "priority")
  };
}

function outcomePriority({ task, outcomeStatus, proofProvided, observedDirection }) {
  if (outcomeStatus === "regressed") return "P1";
  if (outcomeStatus === "statistically_uncertain" || outcomeStatus === "no_measurable_change") return "P2";
  if (outcomeStatus === "observed_change" && ["negative", "mixed"].includes(observedDirection)) return "P2";
  if (!proofProvided && COMPLETED_TASK_STATUSES.has(String(task.status || "").toLowerCase())) return "P1";
  if (outcomeStatus === "awaiting_followup" && COMPLETED_TASK_STATUSES.has(String(task.status || "").toLowerCase())) return "P2";
  return task.priority || "P3";
}

function nextStepFor({ outcomeStatus, observedDirection, implementationComplete, proofProvided, needsData }) {
  if (!implementationComplete) return "Record the applied or completed change before starting an outcome window.";
  if (!proofProvided) return "Attach traceable implementation proof; this still will not prove an SEO outcome.";
  if (outcomeStatus === "causal_estimate_with_control") return "Retain the model, control diagnostics, interval, guardrails, and rollback evidence; continue monitoring.";
  if (outcomeStatus === "likely_improvement") return "Report this as non-causal likely improvement and continue the predeclared follow-up window.";
  if (outcomeStatus === "statistically_uncertain") return "Do not choose a direction from the point estimate; collect the predeclared sample or revise the experiment.";
  if (outcomeStatus === "regressed") return "Review rollback criteria and reopen the intervention; preserve the unfavorable interval and guardrail evidence.";
  if (outcomeStatus === "no_measurable_change") return "Record the predeclared equivalence result and decide whether the intervention is worth retaining.";
  if (outcomeStatus === "observed_change") return observedDirection === "positive"
    ? "Keep the wording observational; add a valid inferential design before any likely or causal claim."
    : "Review the observed direction and collect enough evidence for a valid inference before changing more pages.";
  if (needsData.length) return `Collect: ${needsData.join(", ")}.`;
  return "Wait for a comparable follow-up snapshot after the applied change date.";
}

function classification(outcomeStatus, attribution, reason, gates, needsData) {
  return { outcomeStatus, attribution, reason, gates, needsData: unique(needsData || []) };
}

function publicExperimentContract(experiment) {
  return {
    experimentId: experiment.experimentId || null,
    hypothesis: experiment.hypothesis || null,
    primaryMetric: experiment.primaryMetric || null,
    expectedDirection: experiment.expectedDirection || null,
    inferenceModel: experiment.hasInferenceModel ? { method: experiment.method, version: experiment.modelVersion } : null,
    sourceBoundDefinition: experiment.sourceBoundDefinition,
    sourceBoundOutcome: experiment.sourceBoundOutcome,
    causalEvidenceBound: experiment.causalEvidenceBound,
    computationReceiptValid: experiment.computationReceiptValid,
    computationReceiptStatus: experiment.computationReceiptStatus,
    computationReceiptReasons: experiment.computationReceiptReasons,
    computationReceiptId: experiment.computationReceiptId || null,
    computationAttesterId: experiment.computationAttesterId || null,
    computationReceiptBoundary: experiment.computationReceiptBoundary || null,
    capturedAt: experiment.capturedAt,
    measurementAfterBaseline: experiment.measurementAfterBaseline,
    estimate: experiment.estimate,
    interval: experiment.interval,
    followupWindowComplete: experiment.followupWindowComplete,
    minimumSamplePassed: experiment.minimumSamplePassed,
    modelDiagnosticsPassed: experiment.modelDiagnosticsPassed,
    credibleControl: experiment.credibleControl,
    pretrendPassed: experiment.pretrendPassed,
    confoundersReviewed: experiment.confoundersReviewed,
    guardrailsPassed: experiment.guardrailsPassed,
    equivalenceTest: experiment.equivalenceTest
  };
}

function missingInferenceRequirements(experiment) {
  const missing = [];
  if (!experiment.hasInferenceModel) missing.push("named and versioned inference model");
  if (experiment.sourceBoundDefinition !== true) missing.push("source-bound predeclared experiment definition");
  if (experiment.sourceBoundOutcome !== true) missing.push("source-bound experiment outcome artifact");
  if (experiment.measurementAfterBaseline !== true) missing.push("post-change outcome measurement");
  if (!experiment.interval.valid) missing.push("valid inferential interval");
  else if (experiment.interval.confidenceLevel < 0.95) missing.push("95% or stronger inferential interval");
  if (!experiment.hypothesis) missing.push("predeclared hypothesis");
  if (!experiment.primaryMetric) missing.push("predeclared primary metric");
  if (!experiment.expectedDirection) missing.push("predeclared expected direction");
  if (experiment.followupWindowComplete !== true) missing.push("completed follow-up window");
  if (experiment.minimumSamplePassed !== true) missing.push("passing minimum sample policy");
  if (experiment.modelDiagnosticsPassed !== true) missing.push("passing model diagnostics");
  if (experiment.confoundersReviewed !== true) missing.push("completed confounder review");
  if (experiment.guardrailsPassed !== true) missing.push("passing guardrails");
  return missing;
}

function qualifiesForEquivalence(experiment, input = {}) {
  const bounds = experiment.equivalenceTest.bounds;
  return experiment.hasInferenceModel
    && experiment.equivalenceTest.passed === true
    && /tost|equivalence/i.test(experiment.equivalenceTest.method)
    && bounds.valid
    && experiment.interval.valid
    && experiment.interval.lower >= bounds.lower
    && experiment.interval.upper <= bounds.upper
    && experiment.interval.confidenceLevel >= 0.95
    && Boolean(experiment.hypothesis)
    && Boolean(experiment.primaryMetric)
    && Boolean(experiment.expectedDirection)
    && experiment.followupWindowComplete === true
    && experiment.minimumSamplePassed === true
    && experiment.modelDiagnosticsPassed === true
    && experiment.confoundersReviewed === true
    && experiment.guardrailsPassed === true
    && experiment.sourceBoundDefinition === true
    && experiment.sourceBoundOutcome === true
    && experiment.measurementAfterBaseline === true
    && input.proofProvided === true
    && intervalMatchesObservedDirection("unchanged", input.observedDirection, true);
}

function intervalMatchesObservedDirection(intervalDirectionValue, observedDirection, equivalence = false) {
  if (equivalence) return ["unchanged", "mixed"].includes(observedDirection);
  if (intervalDirectionValue === "favorable") return observedDirection === "positive";
  if (intervalDirectionValue === "unfavorable") return observedDirection === "negative";
  return false;
}

function hasCausalArtifactRefs(raw = {}) {
  const refs = [
    raw.controlEvidenceRef,
    raw.counterfactualEvidenceRef,
    raw.pretrendEvidenceRef,
    raw.diagnosticsEvidenceRef,
    raw.confounderReviewEvidenceRef,
    raw.guardrailEvidenceRef,
    raw.control && raw.control.evidenceRef,
    raw.counterfactual && raw.counterfactual.evidenceRef,
    raw.pretrend && raw.pretrend.evidenceRef,
    raw.prePeriodFit && raw.prePeriodFit.evidenceRef,
    raw.diagnostics && raw.diagnostics.evidenceRef,
    raw.confounderReview && raw.confounderReview.evidenceRef,
    raw.guardrails && raw.guardrails.evidenceRef
  ];
  return refs.filter((value) => stringValue(value)).length >= 4;
}

function evaluateComputationReceipt(raw = {}, options = {}) {
  const receipt = objectValue(raw.computationReceipt || raw.receipt);
  if (!Object.keys(receipt).length) {
    return {
      computationReceiptValid: false,
      computationReceiptStatus: "missing",
      computationReceiptReasons: ["No computation receipt is attached."]
    };
  }
  const attestation = objectValue(receipt.attestation || receipt.verification);
  const executor = objectValue(receipt.executor);
  const attesterId = stringValue(attestation.attesterId || receipt.attesterId);
  const matchingAttesters = arrayValue(options.attesterRegistry).filter((row) => stringValue(row && (row.attesterId || row.id)) === attesterId);
  const attester = matchingAttesters.length === 1 ? matchingAttesters[0] : null;
  const verifierId = stringValue(attestation.verifierId);
  const verifierVersion = stringValue(attestation.verifierVersion);
  const preflightReasons = [];
  if (matchingAttesters.length > 1) preflightReasons.push("duplicate_attester_registry_id");
  if (!attester || attester.artifactResolved !== true) preflightReasons.push("attester_not_resolved_from_host_registry");
  if (!verifierId || !verifierVersion) preflightReasons.push("missing_verifier_identity_or_version");
  if (attester && (stringValue(attester.verifierId) !== verifierId || stringValue(attester.verifierVersion) !== verifierVersion)) {
    preflightReasons.push("verifier_registry_identity_mismatch");
  }
  if (attester && !ACCEPTED_RECEIPT_INDEPENDENCE.has(stringValue(attester.independence))) {
    preflightReasons.push("attester_independence_not_accepted");
  }
  const executorIdentities = new Set(unique([executor.principalId, executor.id, executor.serviceId]));
  const attesterIdentities = unique([
    attesterId,
    attester && attester.principalId,
    attester && attester.attesterId,
    attester && attester.verifierId,
    attester && attester.id,
    ...(attester && arrayValue(attester.aliases) || [])
  ]);
  if (attesterIdentities.some((identity) => executorIdentities.has(identity))) {
    preflightReasons.push("self_attested_computation");
  }
  const registryArtifactHash = normalizeSha256(attester && (attester.verifierArtifactHash || attester.artifactHash));
  const attestationVerifierHash = normalizeSha256(attestation.verifierArtifactHash);
  if (attester && (!registryArtifactHash || !attestationVerifierHash || registryArtifactHash !== attestationVerifierHash)) {
    preflightReasons.push("attester_artifact_hash_mismatch");
  }
  let result;
  try {
    result = verifyComputationReceipt({ computationReceipt: receipt }, {
      evidenceLedger: options.evidenceLedger,
      attesterRegistry: options.attesterRegistry
    });
  } catch (_error) {
    result = {
      valid: false,
      status: "needs_data",
      receiptId: stringValue(receipt.id || receipt.receiptId) || null,
      attesterId: null,
      reasons: ["malformed_computation_receipt"],
      boundary: "An unreadable computation receipt cannot support causal attribution."
    };
  }
  if (preflightReasons.length) {
    result = {
      ...result,
      valid: false,
      status: "needs_data",
      reasons: unique([...(result.reasons || []), ...preflightReasons])
    };
  }
  return {
    computationReceiptValid: result.valid === true,
    computationReceiptStatus: result.status,
    computationReceiptReasons: result.reasons,
    computationReceiptId: result.receiptId,
    computationAttesterId: result.attesterId,
    computationReceiptBoundary: result.boundary
  };
}

function normalizeSha256(value) {
  const hash = stringValue(value).toLowerCase().replace(/^sha256:/, "");
  return /^[a-f0-9]{64}$/.test(hash) ? hash : "";
}

function evaluateIntervalGate(experiment) {
  if (!experiment.interval.valid) return { status: "needs_data", needsData: ["valid inferential interval"], reason: "No valid interval is available." };
  if (experiment.interval.confidenceLevel < 0.95) return { status: "needs_data", needsData: ["95% or stronger inferential interval"], reason: "The interval confidence level is below the V2 decision threshold." };
  if (experiment.interval.crossesNeutral) return { status: "manual_review", needsData: [], reason: "The interval crosses neutral." };
  return { status: "pass", needsData: [], reason: `The interval is ${experiment.interval.direction}.` };
}

function gateFromBoolean(value, label) {
  return value === true
    ? { status: "pass", needsData: [], reason: `${label} passes.` }
    : { status: "needs_data", needsData: [`passing ${label}`], reason: `${label} is missing or did not pass.` };
}

function intervalDirection(interval, expectedDirection) {
  if (!interval.valid || !expectedDirection || interval.crossesNeutral) return "unknown";
  const rawDirection = interval.lower > interval.neutral ? "increase" : interval.upper < interval.neutral ? "decrease" : "unknown";
  if (rawDirection === "unknown") return "unknown";
  return rawDirection === expectedDirection ? "favorable" : "unfavorable";
}

function normalizeExpectedDirection(value) {
  const text = String(value || "").trim().toLowerCase();
  if (["increase", "higher", "up", "positive"].includes(text)) return "increase";
  if (["decrease", "lower", "down", "negative"].includes(text)) return "decrease";
  return "";
}

function normalizeBounds(value) {
  const bounds = Array.isArray(value) ? { lower: value[0], upper: value[1] } : objectValue(value);
  const lower = parseOptionalNumber(bounds.lower ?? bounds.low);
  const upper = parseOptionalNumber(bounds.upper ?? bounds.high);
  return { lower, upper, valid: lower != null && upper != null && lower < upper };
}

function normalizeConfidenceLevel(value) {
  const parsed = parseOptionalNumber(value);
  if (parsed == null) return null;
  const normalized = parsed > 1 && parsed <= 100 ? parsed / 100 : parsed;
  return normalized > 0 && normalized < 1 ? normalized : null;
}

function metricDelta(name, beforeRow, afterRow, favorableDirection) {
  const before = parseOptionalNumber(beforeRow && beforeRow[name]);
  const after = parseOptionalNumber(afterRow && afterRow[name]);
  const rawDelta = before != null && after != null ? after - before : null;
  const delta = rawDelta == null ? null : favorableDirection === "decrease" ? before - after : rawDelta;
  const direction = delta == null ? "unknown" : delta > 0 ? "positive" : delta < 0 ? "negative" : "unchanged";
  return { name, before, after, delta, favorableDirection, direction };
}

function combineDirections(directions) {
  const known = (directions || []).filter((value) => ["positive", "negative", "mixed", "unchanged"].includes(value));
  if (!known.length) return "unknown";
  if (known.includes("mixed") || known.includes("positive") && known.includes("negative")) return "mixed";
  if (known.includes("negative")) return "negative";
  if (known.includes("positive")) return "positive";
  return "unchanged";
}

function matchUrlKeyword(row, url, keyword) {
  const rowUrl = row.page || row.url || row.landingPage || "";
  const rowKeyword = row.query || row.keyword || "";
  if (url && keyword) return Boolean(rowUrl && rowKeyword && sameUrl(rowUrl, url) && normalizeKeyword(rowKeyword) === normalizeKeyword(keyword));
  if (url) return Boolean(rowUrl && sameUrl(rowUrl, url));
  if (keyword) return Boolean(rowKeyword && normalizeKeyword(rowKeyword) === normalizeKeyword(keyword));
  return false;
}

function latestBefore(rows, date, dateFn) {
  const target = String(date || "");
  const matches = rows.filter((row) => !target || String(dateFn(row) || "") <= target);
  return matches.length ? matches[matches.length - 1] : null;
}

function latestAfter(rows, date, dateFn) {
  const target = String(date || "");
  const matches = rows.filter((row) => !target || String(dateFn(row) || "") > target);
  return matches.length ? matches[matches.length - 1] : null;
}

function sortByDate(rows, dateFn) {
  return (Array.isArray(rows) ? rows : []).slice().sort((left, right) => String(dateFn(left) || "").localeCompare(String(dateFn(right) || "")));
}

function comparePointDates(left, right) {
  return String(left.date || "").localeCompare(String(right.date || ""));
}

function outcomeBaseline(task) {
  const proof = task.proof || {};
  const candidates = [
    ["appliedAt", task.appliedAt],
    ["completedAt", task.completedAt],
    ["verifiedAt", task.verifiedAt],
    ["doneAt", task.doneAt],
    ["closedAt", task.closedAt],
    ["proof.providedAt", proof.providedAt]
  ];
  const found = candidates.find(([, value]) => validDateTime(value));
  if (found) return { at: found[1], source: found[0], reliable: true };
  return {
    at: task.createdAt || task.updatedAt || "",
    source: task.createdAt ? "createdAt_fallback" : task.updatedAt ? "updatedAt_fallback" : "missing",
    reliable: false
  };
}

function validDateTime(value) {
  return Boolean(value && !Number.isNaN(Date.parse(String(value))));
}

function filterTasks(tasks, host) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => {
    if (task.source === "outcome_validation" || task.category === "outcome_recheck") return false;
    if (task.outcomeEligible === false) return false;
    const taskHost = normalizeHost(task.host || task.site || task.url || "");
    return !host || taskHost === host;
  });
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host);
}

function filterEvidenceLedger(rows, host) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const scopedHost = normalizeHost(row && (row.host || row.site || row.url) || "");
    return scopedHost === host || (!scopedHost && row && row.scope === "global");
  });
}

function sameUrl(left, right) {
  return Boolean(left && right && normalizeUrl(left) === normalizeUrl(right));
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    parsed.search = "";
    return parsed.href.replace(/\/$/, "").toLowerCase();
  } catch (_error) {
    return String(value || "").split("#", 1)[0].split("?", 1)[0].replace(/\/$/, "").toLowerCase();
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function evaluateProofBinding(proof = {}, evidence = emptyEvidence()) {
  if (proof.status !== "provided") return proofBinding(false, "missing", []);
  if (proof.verificationStatus && proof.verificationStatus !== "passed") return proofBinding(false, "verification_not_passed", []);
  if (proof.kind === "external_boundary" || proof.kind === "failed_evidence") return proofBinding(false, "non_implementation_boundary", []);

  const idRefs = unique([
    proof.evidenceId,
    proof.screenshotId,
    proof.runId,
    proof.importId,
    proof.snapshotId,
    proof.changeId
  ]);
  const urlRefs = unique([proof.url, proof.pullRequestUrl]).map(normalizeProofUrl).filter(Boolean);
  if (!idRefs.length && !urlRefs.length) return proofBinding(false, "missing_artifact_reference", []);

  const matched = (evidence.proofArtifacts || []).filter((artifact) =>
    idRefs.some((id) => artifact.ids.includes(id))
    || urlRefs.some((url) => artifact.urls.includes(url))
  );
  if (!matched.length) return proofBinding(false, "artifact_not_found", []);

  const usable = matched.filter((artifact) => artifact.usable === true);
  if (!usable.length) {
    return proofBinding(false, matched[0].reason || "artifact_not_usable", matched.map(proofArtifactRef));
  }
  return proofBinding(true, "source_bound", usable.map(proofArtifactRef));
}

function proofBinding(provided, status, artifactRefs) {
  return { provided, status, artifactRefs: unique(artifactRefs) };
}

function proofArtifactRef(artifact) {
  return `${artifact.collection}:${artifact.ids[0] || artifact.urls[0] || "unknown"}`;
}

function normalizeProofUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const parsed = new URL(text);
    parsed.hash = "";
    return parsed.href.replace(/\/$/, "").toLowerCase();
  } catch (_error) {
    return "";
  }
}

function parseOptionalNumber(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function explicitPass(value) {
  if (value === true) return true;
  if (value === false) return false;
  const normalized = String(value || "").trim().toLowerCase();
  if (["pass", "passed", "valid", "credible", "complete", "completed"].includes(normalized)) return true;
  if (["fail", "failed", "invalid", "incomplete"].includes(normalized)) return false;
  return null;
}

function mergeExperimentInputs(...values) {
  return values.filter((value) => value && typeof value === "object" && !Array.isArray(value)).reduce((acc, value) => ({
    ...acc,
    ...value,
    inferenceModel: { ...objectValue(acc.inferenceModel), ...objectValue(value.inferenceModel) },
    model: { ...objectValue(acc.model), ...objectValue(value.model) },
    control: { ...objectValue(acc.control), ...objectValue(value.control) },
    counterfactual: { ...objectValue(acc.counterfactual), ...objectValue(value.counterfactual) },
    pretrend: { ...objectValue(acc.pretrend), ...objectValue(value.pretrend) },
    prePeriodFit: { ...objectValue(acc.prePeriodFit), ...objectValue(value.prePeriodFit) },
    diagnostics: { ...objectValue(acc.diagnostics), ...objectValue(value.diagnostics) },
    confounderReview: { ...objectValue(acc.confounderReview), ...objectValue(value.confounderReview) },
    guardrails: { ...objectValue(acc.guardrails), ...objectValue(value.guardrails) },
    equivalenceTest: { ...objectValue(acc.equivalenceTest), ...objectValue(value.equivalenceTest) }
  }), {});
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function arrayValue(value) {
  return Array.isArray(value) ? value : [];
}

function stringValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function unique(values) {
  return [...new Set((values || []).filter((value) => value != null && String(value).trim()).map(String))];
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function slimTraffic(row) {
  return row ? {
    query: row.query || null,
    page: row.page || null,
    clicks: parseOptionalNumber(row.clicks),
    impressions: parseOptionalNumber(row.impressions),
    ctr: parseOptionalNumber(row.ctr),
    position: parseOptionalNumber(row.position),
    date: row.date || null
  } : { query: null, page: null, clicks: null, impressions: null, ctr: null, position: null, date: null };
}

function slimRank(row) {
  return row ? {
    keyword: row.keyword || null,
    url: row.url || null,
    position: parseOptionalNumber(row.position),
    previous: parseOptionalNumber(row.previous),
    status: row.status || null,
    date: row.date || null
  } : { keyword: null, url: null, position: null, previous: null, status: null, date: null };
}

function slimConversion(row) {
  return row ? {
    landingPage: row.landingPage || null,
    query: row.query || null,
    sessions: parseOptionalNumber(row.sessions),
    conversions: parseOptionalNumber(row.conversions),
    conversionRate: parseOptionalNumber(row.conversionRate),
    revenue: parseOptionalNumber(row.revenue),
    date: row.date || null
  } : { landingPage: null, query: null, sessions: null, conversions: null, conversionRate: null, revenue: null, date: null };
}

function normalizeExperimentEvidence(value) {
  return value;
}

function emptyExperiment() {
  return normalizeExperimentEvidence(normalizeExperiment({}, {}));
}

function emptyEvidence() {
  return {
    pageAudits: [],
    siteAudits: [],
    trafficPoints: [],
    positionPoints: [],
    conversionPoints: [],
    experimentDefinitions: [],
    experimentOutcomes: [],
    evidenceLedger: [],
    attesterRegistry: [],
    proofArtifacts: []
  };
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  OUTCOME_STATUSES,
  buildOutcomeValidationSnapshot,
  classifyOutcome,
  evaluateBaselineSampleGate,
  evaluateConfounderGate,
  evaluateControlGate,
  normalizeOutcomeValidationSnapshot,
  validateTaskOutcome
};

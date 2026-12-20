import { isVerifiedGscTrafficSnapshot } from "./traffic-insights.mjs";

import { evaluateAttachedVerifierProof, latestVerifierResultByFile } from "./verifier-integrity.mjs";

function buildVerificationCenter(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const tasks = filterTasks(db.tasks || [], host);
  const pageAudits = filterByHost(db.audits || [], host, (item) => item.url || item.origin || item.host);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const urlInspections = filterByHost(db.urlInspections || [], host, (item) => item.host || item.site);
  const trafficSnapshots = filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscTrafficSnapshot);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const gscReadinessSnapshots = filterByHost(db.gscReadinessSnapshots || [], host, (item) => item.host || item.site || item.property);
  const verifierRuns = Array.isArray(db.verifierRuns) ? db.verifierRuns : [];
  const latestVerifierRun = latestVerifierRunForTasks(verifierRuns, { generatedAt });
  const latestSiteAudit = latest(siteAudits);
  const latestUrlInspection = latest(urlInspections);
  const latestTraffic = latest(trafficSnapshots);
  const latestGscReadiness = latest(gscReadinessSnapshots);
  const latestAuditByUrl = latestPageAuditMap(pageAudits);
  const latestSiteIssueByUrl = siteIssueMap(latestSiteAudit);
  const latestInspectionByUrl = urlInspectionMap(latestUrlInspection);
  const rankingRowsByUrl = positionRowsMap(semrushImports);
  const taskRows = tasks.map((task) => verifyTask(task, {
    generatedAt,
    latestAuditByUrl,
    latestSiteIssueByUrl,
    latestInspectionByUrl,
    latestTraffic,
    latestGscReadiness,
    latestVerifierRun,
    rankingRowsByUrl
  }));
  const actionItems = buildActionItems(taskRows, {
    latestSiteAudit,
    latestUrlInspection,
    latestTraffic,
    latestGscReadiness,
    latestVerifierRun,
    semrushImports
  });
  const evidenceLedger = buildEvidenceLedger({
    pageAudits,
    latestSiteAudit,
    latestUrlInspection,
    latestTraffic,
    gscReadinessSnapshots,
    semrushImports,
    verifierRuns
  });
  return {
    ok: true,
    generatedAt,
    host,
    summary: summarizeVerification(taskRows, actionItems, evidenceLedger),
    taskRows,
    actionItems,
    evidenceLedger,
    integrity: [
      "Verified means a task has traceable proof: proof URL, evidenceId, screenshotId, or a note containing an evidence/import/job/run/PR/URL reference.",
      "Done without proof is not treated as verified.",
      "Traffic and ranking validation use imported GSC / Position Tracking rows only.",
      "Data pipeline setup tasks require source-specific proof before verification: GSC tasks need network/permission/dry-run/sync/SQLite proof; other data readiness tasks need CSV/API/SQLite/import manifest proof.",
      "PRD coverage setup tasks may use local verifier run evidence, but verifier PASS is implementation evidence only, not live SEO outcome proof.",
      "Verifier proof must remain fresh and hash-bound to the current source tree; failed, legacy, stale, or zero-assertion results are not provided proof.",
      "Missing data is shown as unavailable; the verifier does not invent clicks, rankings, or crawl states."
    ]
  };
}

function verifyTask(task, context) {
  const url = task.url || task.targetUrl || "";
  const latestAudit = latestForUrl(context.latestAuditByUrl, url);
  const siteIssues = latestForUrl(context.latestSiteIssueByUrl, url) || [];
  const inspection = latestForUrl(context.latestInspectionByUrl, url);
  const rankingRows = latestForUrl(context.rankingRowsByUrl, url) || [];
  const proof = task.proof || {};
  const attachedVerifierProof = task.source === "prd_coverage_setup" && task.category !== "external_dependency"
    ? evaluateAttachedVerifierProof(proof, { generatedAt: context.generatedAt || new Date().toISOString() })
    : null;
  const proofProvided = hasProof(proof) && (!attachedVerifierProof || attachedVerifierProof.usable === true);
  const traceableProof = hasTraceableProof(proof);
  const externalBoundaryProof = isExternalBoundaryProof(task, proof);
  const taskStatus = task.status || "todo";
  const taskPriority = task.priority || "P2";
  const stillHasSiteIssue = siteIssues.some((issue) => issue.priority === "P0" || issue.priority === "P1");
  const hasLaterPageAudit = Boolean(latestAudit && isAfter(latestAudit.checkedAt || latestAudit.receivedAt, task.createdAt));
  const hasTrafficEvidence = Boolean(context.latestTraffic && Array.isArray(context.latestTraffic.rows) && context.latestTraffic.rows.some((row) => sameUrl(row.page, url)));
  const hasRankingEvidence = rankingRows.length > 0;
  const hasIndexEvidence = Boolean(inspection);
  const isGscSetupTask = task.source === "gsc_readiness_setup";
  const isDataReadinessSetupTask = task.source === "data_readiness_setup";
  const isPrdCoverageSetupTask = task.source === "prd_coverage_setup";
  const isDataPipelineSetupTask = isGscSetupTask || isDataReadinessSetupTask || task.category === "data_pipeline";
  const hasGscReadinessEvidence = Boolean(isGscSetupTask && context.latestGscReadiness);
  const prdEvidence = isPrdCoverageSetupTask ? prdVerifierEvidenceForTask(task, context.latestVerifierRun) : null;
  const hasPrdVerifierEvidence = Boolean(prdEvidence);
  const evidence = [
    latestAudit ? `page audit ${latestAudit.evidenceId || latestAudit.id || ""}`.trim() : "",
    siteIssues.length ? `site audit issue still tracked: ${siteIssues.slice(0, 3).map((issue) => issue.title || issue.category).join("; ")}` : "",
    inspection ? `URL inspection: ${inspection.coverageState || inspection.verdict || inspection.category || "imported"}` : "",
    hasTrafficEvidence ? "GSC/Search Analytics row exists for this URL" : "",
    hasGscReadinessEvidence ? gscReadinessEvidenceText(context.latestGscReadiness) : "",
    prdEvidence ? prdVerifierEvidenceText(prdEvidence) : "",
    hasRankingEvidence ? `Position Tracking rows: ${rankingRows.length}` : "",
    externalBoundaryProof ? "proof: external boundary documented; dependency not solved" : proofProvided ? `proof: ${proof.note || proof.url || proof.evidenceId || proof.screenshotId || "provided"}` : ""
  ].filter(Boolean);
  let closureState = "needs_action";
  let verdict = "Open task; complete the work and attach proof after validation.";
  if (taskStatus === "blocked") {
    closureState = "blocked";
    verdict = "Blocked; needs owner decision or missing input.";
  } else if (taskStatus === "verified" && externalBoundaryProof) {
    closureState = "invalid_verified";
    verdict = "Marked verified with external boundary proof, but the external dependency is not solved; reopen or attach live owner/permission/export/connector proof.";
  } else if (taskStatus === "verified" && attachedVerifierProof && !attachedVerifierProof.usable) {
    closureState = "invalid_verified";
    verdict = `Marked verified with unusable verifier proof (${attachedVerifierProof.status}); rerun the current source tree and attach a fresh PASS.`;
  } else if (taskStatus === "verified" && proofProvided && !traceableProof) {
    closureState = "invalid_verified";
    verdict = "Marked verified with weak note-only proof; attach proof URL, evidenceId, screenshotId, or a note with an evidence/import/job/run/PR/URL reference.";
  } else if (taskStatus === "verified" && proofProvided) {
    closureState = "verified";
    verdict = "Verified with attached proof.";
  } else if (taskStatus === "verified" && !proofProvided) {
    closureState = "invalid_verified";
    verdict = "Marked verified but no proof is attached; reopen or add evidence.";
  } else if (taskStatus === "done" && proofProvided) {
    closureState = stillHasSiteIssue ? "needs_recheck" : "ready_to_verify";
    verdict = stillHasSiteIssue ? "Done with proof, but latest Site Audit still has a P0/P1 issue for this URL." : "Done with proof; reviewer can mark verified after checking evidence.";
  } else if (taskStatus === "done") {
    closureState = "done_missing_proof";
    verdict = "Done but missing proof; not closed.";
  } else if (hasLaterPageAudit || hasIndexEvidence || hasTrafficEvidence || hasRankingEvidence || hasGscReadinessEvidence || hasPrdVerifierEvidence || isDataReadinessSetupTask || isPrdCoverageSetupTask) {
    closureState = "has_followup_evidence";
    verdict = externalBoundaryProof
      ? "External boundary proof is documented; the dependency is not solved and live automation/outcome proof is still required before verification."
      : isPrdCoverageSetupTask
      ? "PRD coverage task exists; attach verifier run or external-decision proof before verification."
      : isDataReadinessSetupTask
        ? "Data input task exists; attach source-specific import/sync proof before verification."
        : "Follow-up evidence exists; review and attach proof before verification.";
  }
  const nextStep = nextVerificationStep({
    closureState,
    task,
    latestAudit,
    siteIssues,
    inspection,
    hasTrafficEvidence,
    hasRankingEvidence,
    hasGscReadinessEvidence,
    isGscSetupTask,
    isDataReadinessSetupTask,
    isPrdCoverageSetupTask,
    isDataPipelineSetupTask,
    hasPrdVerifierEvidence,
    prdEvidence,
    proofProvided,
    externalBoundaryProof
  });
  return {
    id: task.id || task.taskId || "",
    source: task.source || "",
    priority: taskPriority,
    status: taskStatus,
    closureState,
    title: task.title || task.keyword || "SEO task",
    url,
    keyword: task.keyword || task.query || "",
    owner: task.owner || "",
    dueDate: task.dueDate || task.dueAt || "",
    proofStatus: attachedVerifierProof && !attachedVerifierProof.usable ? attachedVerifierProof.status : proofProvided ? traceableProof ? "provided" : "weak_note" : "missing",
    proofKind: externalBoundaryProof ? "external_boundary" : proofProvided ? traceableProof ? "standard" : "weak_note" : "missing",
    verdict,
    nextStep,
    evidence,
    evidenceCounts: {
      pageAudit: latestAudit ? 1 : 0,
      siteIssues: siteIssues.length,
      urlInspection: inspection ? 1 : 0,
      trafficRows: hasTrafficEvidence ? 1 : 0,
      rankingRows: rankingRows.length,
      gscReadiness: hasGscReadinessEvidence ? 1 : 0,
      verifierRuns: hasPrdVerifierEvidence ? 1 : 0
    }
  };
}

function nextVerificationStep(input) {
  if (input.closureState === "invalid_verified" && input.externalBoundaryProof) return "External boundary proof is boundary-only. Move the task back to done/todo, then attach owner/permission/export/live connector evidence before verified.";
  if (input.closureState === "invalid_verified" && input.proofProvided) return "Attach traceable proof: proof URL, evidenceId, screenshotId, or a note with evidence/import/job/run/PR/URL reference.";
  if (input.closureState === "verified") return "Keep the proof attached and monitor the next GSC/ranking snapshot.";
  if (input.closureState === "invalid_verified") return "Add proof note/URL/evidenceId or move the task back to done.";
  if (input.closureState === "blocked") return "Resolve the blocker or add a clear blocked note.";
  if (input.isGscSetupTask && !input.proofProvided) return "Attach GSC setup proof: Google API network diagnostic, list-sites result, dry-run result, sync manifest, SQLite data_source_runs, or Traffic snapshot id.";
  if (input.isGscSetupTask && input.hasGscReadinessEvidence) return "Review the latest GSC readiness snapshot, then attach the specific network/permission/sync proof before marking verified.";
  if (input.isDataReadinessSetupTask && !input.proofProvided) return "Attach data source proof: CSV/API export name, import manifest, job id, SQLite snapshot id, Traffic snapshot id, or module row-count evidence for this source.";
  if (input.isPrdCoverageSetupTask && !input.proofProvided && input.hasPrdVerifierEvidence) return `Review verifier evidence (${input.prdEvidence.status}); attach verifier run id ${input.prdEvidence.runId || "—"} and result summary before marking verified.`;
  if (input.externalBoundaryProof) return "Boundary proof is documented, but the external dependency is not solved. Attach owner/permission/export/live connector evidence before marking verified.";
  if (input.isPrdCoverageSetupTask && !input.proofProvided) return "Attach PRD proof: verifier run id, PASS result, failure repair summary, local permission rerun, or external dependency decision. Task creation alone is not PRD completion.";
  if (input.isDataPipelineSetupTask && !input.proofProvided) return "Attach data pipeline proof before marking verified; task creation alone is not source data.";
  if (!input.proofProvided) return "Attach proof: new audit evidenceId, GSC/URL Inspection result, ranking import, PR URL, or screenshot.";
  if (input.siteIssues.length) return "Rerun Site Audit after the fix and confirm the P0/P1 issue disappears.";
  if (!input.latestAudit && /title|description|canonical|noindex|robots|h1|schema|alt|link/i.test(`${input.task.title || ""} ${input.task.category || ""}`)) {
    return "Rerun the page audit for the same URL and attach the new evidenceId.";
  }
  if (!input.hasTrafficEvidence && /ctr|click|traffic|position|ranking|rank/i.test(`${input.task.title || ""} ${input.task.category || ""} ${input.task.source || ""}`)) {
    return "Import a later GSC or Position Tracking snapshot before claiming impact.";
  }
  return "Review the attached evidence and mark verified only if it proves the issue is fixed.";
}

function buildActionItems(taskRows, context) {
  const items = [];
  taskRows.filter((row) => row.closureState === "invalid_verified").slice(0, 20).forEach((row) => {
    items.push(action("P0", "verification", "Verified task missing proof", row.url, row.nextStep, row.id));
  });
  taskRows.filter((row) => row.closureState === "done_missing_proof").slice(0, 20).forEach((row) => {
    items.push(action(row.priority, "proof", "Done task missing proof", row.url, row.nextStep, row.id));
  });
  taskRows.filter((row) => row.closureState === "needs_recheck").slice(0, 20).forEach((row) => {
    items.push(action(row.priority, "recheck", "Done task still has follow-up risk", row.url, row.nextStep, row.id));
  });
  if (context.latestSiteAudit && (context.latestSiteAudit.issueCount || 0) > 0) {
    items.push(action("P1", "site_audit", "Latest Site Audit has unresolved issues", "", `Review ${context.latestSiteAudit.issueCount} issues from ${context.latestSiteAudit.id || "latest audit"}.`, context.latestSiteAudit.id));
  }
  if (context.latestUrlInspection && (context.latestUrlInspection.taskCount || 0) > 0) {
    items.push(action("P1", "indexing", "URL Inspection import created indexing tasks", "", `Review ${context.latestUrlInspection.taskCount} indexing tasks and accepted exclusions.`, context.latestUrlInspection.id));
  }
  if (!context.latestTraffic) {
    items.push(action("P2", "traffic", "No verified GSC traffic snapshot", "", "Import GSC Search Analytics or connect local GSC SQLite before evaluating click impact.", ""));
  }
  const hasPositionTracking = context.semrushImports.some((item) => item.kind === "position_tracking");
  if (!hasPositionTracking) {
    items.push(action("P2", "ranking", "No Position Tracking import", "", "Import Position Tracking CSV before claiming rank recovery or rank loss closure.", ""));
  }
  return dedupeActions(items).slice(0, 60);
}

function action(priority, category, title, url, nextStep, sourceId) {
  return { priority, category, title, url, nextStep, sourceId: sourceId || "" };
}

function buildEvidenceLedger(input) {
  const rows = [];
  rows.push(...input.pageAudits.slice(-20).map((item) => ({
    type: "page_audit",
    id: item.evidenceId || item.id || "",
    capturedAt: item.checkedAt || item.receivedAt || "",
    url: item.url || "",
    summary: `score=${display(item.score)} fixes=${display((item.fixes || []).length)}`
  })));
  if (input.latestSiteAudit) rows.push({
    type: "site_audit",
    id: input.latestSiteAudit.id || "",
    capturedAt: input.latestSiteAudit.createdAt || input.latestSiteAudit.capturedAt || "",
    url: "",
    summary: `pages=${display(input.latestSiteAudit.pageCount)} issues=${display(input.latestSiteAudit.issueCount)} tasks=${display(input.latestSiteAudit.taskCount)}`
  });
  if (input.latestUrlInspection) rows.push({
    type: "url_inspection",
    id: input.latestUrlInspection.id || "",
    capturedAt: input.latestUrlInspection.importedAt || input.latestUrlInspection.createdAt || "",
    url: "",
    summary: `urls=${display(input.latestUrlInspection.rowCount)} tasks=${display(input.latestUrlInspection.taskCount)} accepted=${display(input.latestUrlInspection.summary && input.latestUrlInspection.summary.acceptedExclusions)}`
  });
  if (input.latestTraffic) rows.push({
    type: "gsc_traffic",
    id: input.latestTraffic.id || "",
    capturedAt: input.latestTraffic.capturedAt || input.latestTraffic.receivedAt || "",
    url: input.latestTraffic.url || "",
    summary: `clicks=${display(input.latestTraffic.totals && input.latestTraffic.totals.clicks)} impressions=${display(input.latestTraffic.totals && input.latestTraffic.totals.impressions)}`
  });
  rows.push(...(input.gscReadinessSnapshots || []).slice(-20).map((item) => ({
    type: "gsc_readiness",
    id: item.id || "",
    capturedAt: item.createdAt || item.lastRun && item.lastRun.ranAt || item.lastNetworkCheck && item.lastNetworkCheck.checkedAt || "",
    url: "",
    summary: gscReadinessEvidenceText(item)
  })));
  rows.push(...input.semrushImports.slice(-20).map((item) => ({
    type: `semrush_${item.kind || "import"}`,
    id: item.id || "",
    capturedAt: item.importedAt || "",
    url: "",
    summary: `rows=${display(item.rowCount)} source=${item.sourceLabel || item.kind || ""}`
  })));
  rows.push(...(input.verifierRuns || []).slice(-10).map((item) => ({
    type: "verifier_run",
    id: item.id || "",
    capturedAt: item.finishedAt || item.startedAt || "",
    url: "",
    summary: verifierRunSummaryText(item)
  })));
  return rows.reverse();
}

function latestVerifierRunForTasks(runs = [], options = {}) {
  const latestByFile = latestVerifierResultByFile(runs, options);
  return latestByFile.size ? { perFile: latestByFile } : null;
}

function prdVerifierEvidenceForTask(task = {}, latestRun = null) {
  if (!latestRun || !(latestRun.perFile instanceof Map)) return null;
  if (task.category === "external_dependency") return null;
  const text = `${task.title || ""} ${task.why || ""} ${task.how || ""} ${task.impact && task.impact.prdCapability || ""}`.toLowerCase();
  const results = Array.from(latestRun.perFile.values()).filter((result) => {
    const file = String(result.file || "").toLowerCase();
    const words = file.replace(/^verify-/, "").replace(/\.mjs$/, "").replace(/-/g, " ");
    return file && (text.includes(file) || text.includes(words));
  });
  if (!results.length) return null;
  const matched = results;
  const failed = matched.filter((result) => result.resultStatus === "failed");
  const indeterminate = matched.filter((result) => ["indeterminate", "stale_run", "local_permission_or_environment"].includes(result.resultStatus));
  const runIds = Array.from(new Set(matched.map((result) => result.runId).filter(Boolean)));
  return {
    runId: runIds.length === 1 ? runIds[0] : "",
    runIds,
    suite: Array.from(new Set(matched.map((result) => result.suite).filter(Boolean))).join(","),
    finishedAt: matched.map((result) => result.finishedAt || "").sort().pop() || "",
    status: failed.length ? "failed" : indeterminate.length ? "indeterminate" : "passed",
    matchedFiles: matched.map((result) => result.file || "").filter(Boolean).slice(0, 8),
    passedFiles: matched.filter((result) => result.resultStatus === "passed").length,
    failedFiles: failed.length,
    indeterminateFiles: indeterminate.length,
    passedAssertions: sumOptional(matched.map((result) => result.passedAssertions)),
    failedAssertions: sumOptional(matched.map((result) => result.failedAssertions))
  };
}

function prdVerifierEvidenceText(evidence = {}) {
  return `verifier ${display(evidence.status)} runs=${display((evidence.runIds || []).join(","))} files=${display((evidence.matchedFiles || []).join(","))} passedFiles=${display(evidence.passedFiles)} failedFiles=${display(evidence.failedFiles)} indeterminateFiles=${display(evidence.indeterminateFiles)} passedAssertions=${display(evidence.passedAssertions)} failedAssertions=${display(evidence.failedAssertions)}`;
}

function verifierRunSummaryText(run = {}) {
  const results = Array.isArray(run.results) ? run.results : [];
  const failedFiles = optionalCount(run.failed);
  const passedFiles = optionalCount(run.passed);
  const indeterminateFiles = optionalCount(run.indeterminate);
  const status = run.summary && run.summary.status || "indeterminate";
  return `suite=${display(run.suite)} status=${display(status)} passedFiles=${display(passedFiles)} failedFiles=${display(failedFiles)} indeterminateFiles=${display(indeterminateFiles)} totalFiles=${display(optionalCount(run.total))} passedAssertions=${display(run.assertionSummary && run.assertionSummary.passed)} failedAssertions=${display(run.assertionSummary && run.assertionSummary.failed)}`;
}

function sumOptional(values = []) {
  const counts = values.filter((value) => Number.isInteger(value) && value >= 0);
  return counts.length === values.length ? counts.reduce((sum, value) => sum + value, 0) : null;
}

function optionalCount(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function gscReadinessEvidenceText(snapshot = {}) {
  const serviceAccount = snapshot.serviceAccount || {};
  const lastRun = snapshot.lastRun || {};
  const lastNetworkCheck = snapshot.lastNetworkCheck || {};
  const runDiagnostic = lastRun.diagnostic || {};
  return [
    `status=${display(snapshot.status || snapshot.mode)}`,
    `serviceAccount=${display(serviceAccount.status)}`,
    `network=${display(lastNetworkCheck.status)}`,
    `lastRun=${display(lastRun.mode)}`,
    `category=${display(runDiagnostic.category)}`,
    `rows=${display(snapshot.searchRows)}`
  ].join(" ");
}

function summarizeVerification(taskRows, actionItems, evidenceLedger) {
  const stateCounts = countBy(taskRows, "closureState");
  const proofMissing = taskRows.filter((row) => row.proofStatus !== "provided").length;
  return {
    tasks: taskRows.length,
    verified: stateCounts.verified || 0,
    readyToVerify: stateCounts.ready_to_verify || 0,
    doneMissingProof: stateCounts.done_missing_proof || 0,
    invalidVerified: stateCounts.invalid_verified || 0,
    needsRecheck: stateCounts.needs_recheck || 0,
    blocked: stateCounts.blocked || 0,
    open: taskRows.filter((row) => !["verified", "ready_to_verify"].includes(row.closureState)).length,
    proofMissing,
    actionItems: actionItems.length,
    evidenceRows: evidenceLedger.length,
    stateCounts,
    priorityCounts: countBy(taskRows, "priority")
  };
}

function latestPageAuditMap(audits) {
  const map = new Map();
  audits.forEach((audit) => {
    const key = normalizeUrl(audit.url);
    if (!key) return;
    const current = map.get(key);
    if (!current || String(audit.checkedAt || audit.receivedAt || "").localeCompare(String(current.checkedAt || current.receivedAt || "")) >= 0) {
      map.set(key, audit);
    }
  });
  return map;
}

function siteIssueMap(snapshot) {
  const map = new Map();
  ((snapshot && snapshot.issues) || []).forEach((issue) => {
    const key = normalizeUrl(issue.url);
    if (!key) return;
    const rows = map.get(key) || [];
    rows.push(issue);
    map.set(key, rows);
  });
  return map;
}

function urlInspectionMap(snapshot) {
  const map = new Map();
  ((snapshot && snapshot.rows) || []).forEach((row) => {
    const key = normalizeUrl(row.url);
    if (key) map.set(key, row);
  });
  return map;
}

function positionRowsMap(imports) {
  const map = new Map();
  imports.filter((item) => item.kind === "position_tracking").forEach((item) => {
    (item.rows || []).forEach((row) => {
      const key = normalizeUrl(row.url || row.page || row.myUrl);
      if (!key) return;
      const rows = map.get(key) || [];
      rows.push(row);
      map.set(key, rows);
    });
  });
  return map;
}

function latestForUrl(map, url) {
  if (!map || !url) return null;
  return map.get(normalizeUrl(url)) || null;
}

function hasProof(proof = {}) {
  if (proof.status === "provided") return true;
  return Boolean(String(proof.note || "").trim() || String(proof.url || "").trim() || String(proof.evidenceId || "").trim() || String(proof.screenshotId || "").trim());
}

function hasTraceableProof(proof = {}) {
  if (String(proof.url || "").trim()) return true;
  if (String(proof.evidenceId || "").trim()) return true;
  if (String(proof.screenshotId || "").trim()) return true;
  const note = String(proof.note || "").trim();
  if (!note) return false;
  return /\b(ev|evidence|audit|import|job|run|snapshot|shot|screenshot|traffic|gsc|position|serp|url_inspection)[:_\-#\s]+[a-z0-9][a-z0-9_.:/#-]*/i.test(note)
    || /\bpr\s*#?\s*\d+\b/i.test(note)
    || /\bpull request\s*#?\s*\d+\b/i.test(note)
    || /https?:\/\//i.test(note);
}

function isExternalBoundaryProof(task = {}, proof = {}) {
  if (task.category !== "external_dependency") return false;
  const text = `${proof.note || ""} ${proof.evidenceId || ""}`.toLowerCase();
  return text.includes("external boundary proof") || text.includes("external_boundary") || text.includes("boundary decision");
}

function isAfter(left, right) {
  if (!left || !right) return false;
  return String(left).localeCompare(String(right)) > 0;
}

function dedupeActions(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.category}|${item.title}|${item.url}|${item.sourceId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function filterByHost(rows, host, valueFn) {
  if (!host) return rows;
  return rows.filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host || String(value || "").includes(host);
  });
}

function filterTasks(tasks, host) {
  const rows = host ? tasks.filter((task) => task.host === host || normalizeHost(task.site) === host || hostFromUrl(task.url) === host) : tasks;
  return rows.slice().sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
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

function sameUrl(left, right) {
  return Boolean(left && right && normalizeUrl(left) === normalizeUrl(right));
}

function normalizeUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    url.searchParams.sort();
    return url.href.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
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

function display(value) {
  if (value === "" || value == null) return "—";
  return String(value);
}

export { buildVerificationCenter };

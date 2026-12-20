function buildChangeLogTimeline(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const explicit = filterByHost(db.changeLog || [], host, (item) => item.host || item.site || item.url);
  const inferred = [
    ...jobEvents(db.jobs || [], host),
    ...taskEvents(db.tasks || [], host),
    ...snapshotEvents(db, host)
  ];
  const events = dedupeEvents([...explicit, ...inferred])
    .sort((a, b) => String(b.occurredAt || "").localeCompare(String(a.occurredAt || "")))
    .slice(0, input.limit || 300);
  return {
    ok: true,
    generatedAt: input.generatedAt || new Date().toISOString(),
    host,
    count: events.length,
    events,
    summary: summarizeEvents(events),
    integrity: [
      "Change Log Timeline uses explicit workbench changeLog rows plus inferred events from jobs, snapshots, and task state.",
      "It records workflow evidence and status changes; it does not prove rankings, clicks, revenue, or indexation by itself.",
      "Verified task events are only valid when the task proof status is provided."
    ]
  };
}

function appendChangeLog(db, event = {}) {
  const normalized = normalizeEvent(event);
  db.changeLog = Array.isArray(db.changeLog) ? db.changeLog : [];
  db.changeLog.push(normalized);
  db.changeLog = db.changeLog.slice(-1000);
  return normalized;
}

function normalizeEvent(event = {}) {
  const now = event.occurredAt || new Date().toISOString();
  const entityType = String(event.entityType || event.type || "workbench").trim();
  const entityId = String(event.entityId || event.id || "");
  const action = String(event.action || "updated").trim();
  const host = normalizeHost(event.host || event.site || event.url || "");
  return {
    id: event.id || `change_${hashText(`${now}:${host}:${entityType}:${entityId}:${action}:${JSON.stringify(event.after || {})}`)}`,
    occurredAt: now,
    host,
    site: String(event.site || host || ""),
    actor: String(event.actor || "seo_copilot_workbench"),
    entityType,
    entityId,
    action,
    title: String(event.title || titleFor({ entityType, action, entityId })),
    url: String(event.url || ""),
    keyword: String(event.keyword || ""),
    before: event.before && typeof event.before === "object" ? event.before : {},
    after: event.after && typeof event.after === "object" ? event.after : {},
    evidence: event.evidence && typeof event.evidence === "object" ? event.evidence : {},
    proofStatus: String(event.proofStatus || event.after?.proofStatus || event.after?.proof?.status || ""),
    source: String(event.source || "explicit_change_log")
  };
}

function jobEvents(jobs, host) {
  return filterByHost(jobs, host, (job) => job.host || job.siteId).flatMap((job) => {
    const base = {
      host: job.host || normalizeHost(job.siteId || ""),
      site: job.siteId || job.host || "",
      entityType: "job",
      entityId: job.jobId || "",
      title: `${job.jobType || "job"} ${job.status || "updated"}`,
      url: "",
      keyword: "",
      evidence: { snapshotId: job.snapshotId || "", inputRefs: job.inputRefs || [], outputRefs: job.outputRefs || [], errorCode: job.errorCode || "", errorMessage: job.errorMessage || "" },
      source: "job_history"
    };
    const events = [];
    if (job.createdAt) events.push(normalizeEvent({ ...base, id: `change_job_created_${job.jobId}`, occurredAt: job.createdAt, action: "created", after: { status: "queued", jobType: job.jobType } }));
    if (job.startedAt) events.push(normalizeEvent({ ...base, id: `change_job_started_${job.jobId}`, occurredAt: job.startedAt, action: "started", after: { status: "running", jobType: job.jobType } }));
    if (job.finishedAt) events.push(normalizeEvent({ ...base, id: `change_job_finished_${job.jobId}`, occurredAt: job.finishedAt, action: job.status === "failed" ? "failed" : "succeeded", after: { status: job.status, jobType: job.jobType, snapshotId: job.snapshotId || "" } }));
    return events;
  });
}

function taskEvents(tasks, host) {
  return filterByHost(tasks, host, (task) => task.host || task.site || task.url).flatMap((task) => {
    const events = [];
    const base = {
      host: task.host || normalizeHost(task.site || task.url || ""),
      site: task.site || task.host || "",
      entityType: "task",
      entityId: task.id || task.taskId || "",
      title: task.title || task.keyword || "SEO task",
      url: task.url || task.targetUrl || "",
      keyword: task.keyword || "",
      evidence: { evidenceId: task.evidenceId || "", source: task.source || "", priority: task.priority || "" },
      proofStatus: task.proof && task.proof.status ? task.proof.status : "missing",
      source: "task_queue"
    };
    if (task.createdAt) events.push(normalizeEvent({ ...base, id: `change_task_created_${task.id || task.taskId}`, occurredAt: task.createdAt, action: "created", after: { status: task.status || "todo", priority: task.priority || "", proofStatus: base.proofStatus } }));
    if (task.updatedAt && task.updatedAt !== task.createdAt) events.push(normalizeEvent({ ...base, id: `change_task_updated_${task.id || task.taskId}_${hashText(task.updatedAt)}`, occurredAt: task.updatedAt, action: task.status === "verified" ? "verified" : "updated", after: { status: task.status || "todo", proofStatus: base.proofStatus, owner: task.owner || "", dueDate: task.dueDate || "" } }));
    return events;
  });
}

function snapshotEvents(db, host) {
  const specs = [
    ["site_audit", db.siteAudits || [], "id", (row) => ({ pages: row.pageCount, issues: row.issueCount, tasks: row.taskCount })],
    ["url_inspection", db.urlInspections || [], "id", (row) => ({ rows: row.rowCount, tasks: row.taskCount })],
    ["keyword_matrix", db.keywordMatrices || [], "id", (row) => ({ rows: row.rowCount, briefs: row.briefCount, tasks: row.taskCount })],
    ["serp_evidence", db.serpEvidenceSnapshots || [], "id", (row) => ({ rows: row.rowCount, tasks: row.taskCount })],
    ["conversion", db.conversionSnapshots || [], "id", (row) => ({ rows: row.rowCount, tasks: row.taskCount })],
    ["log_analysis", db.logAnalysisSnapshots || [], "id", (row) => ({ rows: row.rowCount, tasks: row.taskCount })],
    ["internal_link_graph", db.internalLinkGraphs || [], "id", (row) => ({ pages: row.pageCount, edges: row.edgeCount, tasks: row.taskCount })],
    ["pagespeed", db.pageSpeedSnapshots || [], "id", (row) => ({ rows: row.rowCount, tasks: row.taskCount })],
    ["impact_effort", db.impactEffortSnapshots || [], "id", (row) => ({ cards: row.cardCount, tasks: row.taskCount })],
    ["content_quality", db.contentQualitySnapshots || [], "id", (row) => ({ pages: row.pageCount || row.summary?.pages, tasks: row.taskCount || row.summary?.tasks })]
  ];
  return specs.flatMap(([entityType, rows, idField, summaryFn]) => filterByHost(rows, host, (row) => row.host || row.site)
    .map((row) => normalizeEvent({
      id: `change_snapshot_${entityType}_${row[idField] || row.importedAt || row.createdAt || hashText(JSON.stringify(summaryFn(row)))}`,
      occurredAt: row.createdAt || row.importedAt || row.generatedAt || new Date(0).toISOString(),
      host: row.host || normalizeHost(row.site || ""),
      site: row.site || row.host || "",
      entityType,
      entityId: row[idField] || "",
      action: "snapshot_created",
      title: `${entityType} snapshot created`,
      after: summaryFn(row),
      evidence: { sourceLabel: row.sourceLabel || "", jobId: row.jobId || "" },
      source: "snapshot_history"
    })));
}

function dedupeEvents(events) {
  const seen = new Set();
  return events.filter((event) => {
    const key = event.id || `${event.occurredAt}:${event.entityType}:${event.entityId}:${event.action}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function summarizeEvents(events) {
  return {
    total: events.length,
    byAction: countBy(events, "action"),
    byEntityType: countBy(events, "entityType"),
    proofProvided: events.filter((event) => event.proofStatus === "provided").length,
    verifiedTasks: events.filter((event) => event.entityType === "task" && event.action === "verified").length,
    failedJobs: events.filter((event) => event.entityType === "job" && event.action === "failed").length
  };
}

function titleFor({ entityType, action, entityId }) {
  return `${entityType} ${action}${entityId ? `: ${entityId}` : ""}`;
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function hashText(text) {
  let hash = 0;
  const input = String(text || "");
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export {
  appendChangeLog,
  buildChangeLogTimeline,
  normalizeEvent
};

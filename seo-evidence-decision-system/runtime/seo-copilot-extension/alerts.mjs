import { buildAuthorityVisibilitySnapshot } from "./authority-visibility.mjs";
import { buildTrafficInsights, isVerifiedGscSnapshot } from "./traffic-insights.mjs";

function buildAlerts(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const now = input.generatedAt || new Date().toISOString();
  const alerts = [
    ...rankingAlerts(db, host, now),
    ...trafficAlerts(db, host, now),
    ...siteAuditAlerts(db, host, now),
    ...taskProofAlerts(db, host, now),
    ...authorityVisibilityAlerts(db, host, now)
  ];
  return dedupeAlerts(alerts).sort(sortAlerts);
}

function mergeAlertState(generated = [], existing = [], options = {}) {
  const includeResolved = Boolean(options.includeResolved);
  const existingByKey = new Map((Array.isArray(existing) ? existing : []).map((alert) => [alert.key || alert.id, alert]));
  const generatedKeys = new Set(generated.map((alert) => alert.key));
  const merged = generated.map((alert) => {
    const previous = existingByKey.get(alert.key);
    if (!previous) return alert;
    const evidenceChanged = Boolean(previous.evidenceFingerprint && alert.evidenceFingerprint && previous.evidenceFingerprint !== alert.evidenceFingerprint);
    return {
      ...alert,
      id: previous.id || alert.id,
      createdAt: previous.createdAt || alert.createdAt,
      status: evidenceChanged && ["resolved", "ignored"].includes(previous.status) ? "open" : previous.status || alert.status,
      owner: previous.owner || "",
      dueDate: previous.dueDate || alert.dueDate || "",
      note: evidenceChanged ? `Reopened because the source evidence changed after the previous ${previous.status || "review"}. Previous note: ${previous.note || "none"}` : previous.note || "",
      acknowledgedAt: previous.acknowledgedAt || "",
      resolvedAt: evidenceChanged ? "" : previous.resolvedAt || ""
    };
  });
  const stale = Array.from(existingByKey.values()).filter((alert) => !generatedKeys.has(alert.key || alert.id));
  const keepStale = stale.filter((alert) => includeResolved || !["resolved", "ignored"].includes(alert.status || ""));
  return [...merged, ...keepStale].sort(sortAlerts);
}

function updateAlertRecord(alert, input = {}) {
  if (!alert) throw new Error("alert not found");
  const allowed = new Set(["open", "acknowledged", "resolved", "ignored"]);
  const status = input.status ? String(input.status).trim().toLowerCase() : alert.status || "open";
  if (!allowed.has(status)) throw new Error(`invalid alert status: ${status}`);
  const note = input.note != null ? String(input.note) : alert.note || "";
  const proofRef = normalizeAlertProofRef(input.proofRef || alert.proofRef);
  if (status === "resolved" && !proofRef) {
    throw new Error("resolved status requires a structured proofRef with type and id; free-form notes and arbitrary URLs are not proof");
  }
  const now = new Date().toISOString();
  return {
    ...alert,
    status,
    updatedAt: now,
    owner: input.owner != null ? String(input.owner) : alert.owner || "",
    dueDate: input.dueDate != null ? String(input.dueDate) : alert.dueDate || "",
    note,
    proofRef,
    acknowledgedAt: status === "acknowledged" && !alert.acknowledgedAt ? now : alert.acknowledgedAt || "",
    resolvedAt: ["resolved", "ignored"].includes(status) && !alert.resolvedAt ? now : alert.resolvedAt || ""
  };
}

function normalizeAlertProofRef(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const type = String(value.type || "").trim().toLowerCase();
  const id = String(value.id || value.evidenceId || "").trim();
  const allowed = new Set(["import", "evidence", "task", "screenshot", "job", "run", "pull_request", "live_observation"]);
  if (!allowed.has(type) || !id) return null;
  return { type, id, locator: String(value.locator || "").trim(), observedAt: String(value.observedAt || "").trim(), collection: String(value.collection || "").trim() };
}

function validateAlertProofRef(db = {}, alert, value) {
  const proofRef = normalizeAlertProofRef(value);
  if (!proofRef) return null;
  const collections = {
    import: ["semrushImports"],
    evidence: ["audits", "urlInspections", "siteAudits", "serpEvidenceSnapshots", "contentQualitySnapshots", "backlinkIntelligenceSnapshots", "aiVisibilityIntelligenceSnapshots"],
    task: ["tasks"],
    screenshot: ["audits"],
    job: ["jobs"],
    run: ["verifierRuns", "externalIssueRuns"],
    pull_request: ["externalIssueRuns", "changeLog"],
    live_observation: ["aiObservations", "trafficSnapshots", "pageSpeedSnapshots", "urlInspections"]
  };
  const rows = (collections[proofRef.type] || []).flatMap((collection) => Array.isArray(db[collection]) ? db[collection].map((row) => ({ collection, row })) : []);
  const match = rows.find(({ row }) => [row && row.id, row && row.evidenceId, row && row.taskId, row && row.runId, row && row.snapshotId].filter(Boolean).map(String).includes(proofRef.id));
  if (!match) throw new Error(`proofRef ${proofRef.type}:${proofRef.id} was not found in an applicable workbench collection`);
  const proofHost = normalizeHost(match.row.host || match.row.site || match.row.url || "");
  if (alert && alert.host && proofHost && proofHost !== normalizeHost(alert.host)) throw new Error("proofRef belongs to a different host");
  return { ...proofRef, collection: match.collection };
}

function summarizeAlerts(alerts = []) {
  return {
    total: alerts.length,
    open: alerts.filter((alert) => alert.status === "open").length,
    acknowledged: alerts.filter((alert) => alert.status === "acknowledged").length,
    resolved: alerts.filter((alert) => alert.status === "resolved").length,
    ignored: alerts.filter((alert) => alert.status === "ignored").length,
    priorityCounts: countBy(alerts, "priority"),
    typeCounts: countBy(alerts, "type"),
    sourceCounts: countBy(alerts, "source")
  };
}

function rankingAlerts(db, host, now) {
  return collectImports(db, host)
    .flatMap((importItem) => importItem.rows || [])
    .filter((row) => row.sourceType === "position_tracking")
    .filter((row) => row.status === "lost" || row.status === "down")
    .map((row) => createAlert({
      now,
      host,
      source: "position_tracking",
      type: row.status === "lost" ? "ranking_lost" : "ranking_drop",
      priority: row.status === "lost" ? "P1" : "P2",
      title: row.status === "lost" ? `Ranking lost: ${row.keyword}` : `Ranking dropped: ${row.keyword}`,
      message: `Position Tracking shows current=${display(row.position)}, previous=${display(row.previous)}, change=${display(row.difference)}.`,
      url: row.url || "",
      keyword: row.keyword || "",
      evidence: { importId: row.importId || "", sourceType: "position_tracking", current: row.position, previous: row.previous, difference: row.difference },
      recommendedAction: "Open the mapped landing page, run page audit, compare competitor pages, then create or update the rank recovery task.",
      verification: "Re-import Position Tracking and confirm the keyword is no longer lost/down before resolving."
    }));
}

function trafficAlerts(db, host, now) {
  const traffic = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscSnapshot));
  if (!traffic) return [];
  const insights = buildTrafficInsights(traffic, { host }).insights || [];
  return insights
    .filter((insight) => insight.priority === "P1")
    .slice(0, 20)
    .map((insight) => createAlert({
      now,
      host,
      source: "gsc_traffic",
      type: insight.type || "traffic_opportunity",
      priority: insight.priority || "P2",
      title: insight.title,
      message: insight.reason,
      url: insight.page || "",
      keyword: insight.query || "",
      evidence: insight.evidence || {},
      recommendedAction: insight.strategy || "Review GSC query/page data and create a traffic task.",
      verification: "After 14/28 days, compare GSC clicks, impressions, CTR and average position for the same query/page."
    }));
}

function siteAuditAlerts(db, host, now) {
  const audit = latest(filterByHost(db.siteAudits || [], host, (item) => item.host || item.site));
  const issues = audit && Array.isArray(audit.issues) ? audit.issues : [];
  return issues
    .filter((issue) => ["P0", "P1"].includes(issue.priority))
    .slice(0, 30)
    .map((issue) => createAlert({
      now,
      host,
      source: "site_audit",
      type: issue.category || "technical_issue",
      priority: issue.priority || "P2",
      title: issue.title || "Site Audit issue",
      message: issue.reason || issue.evidence || "Site Audit found an actionable issue.",
      url: issue.url || "",
      keyword: "",
      evidence: { snapshotId: audit.id || "", category: issue.category || "", priority: issue.priority || "" },
      recommendedAction: issue.how || "Fix the issue, rerun Site Audit, and attach proof to the generated task.",
      verification: "Rerun Site Audit and confirm this issue no longer appears for the URL."
    }));
}

function taskProofAlerts(db, host, now) {
  return filterTasks(db.tasks || [], host)
    .filter((task) => task.status === "done" && (!task.proof || task.proof.status !== "provided"))
    .slice(0, 30)
    .map((task) => createAlert({
      now,
      host,
      source: "task_queue",
      type: "missing_proof",
      priority: task.priority || "P2",
      title: `Task done but missing proof: ${task.title || task.keyword || task.id}`,
      message: "This task is marked done, but verified requires proof. It should not be counted as closed.",
      url: task.url || "",
      keyword: task.keyword || "",
      evidence: { taskId: task.id || task.taskId || "", proofStatus: task.proof && task.proof.status ? task.proof.status : "missing" },
      recommendedAction: "Attach a re-audit evidence ID, GSC/Search Analytics export, published URL, screenshot, or PR link.",
      verification: "Mark the task verified only after proof is provided."
    }));
}

function authorityVisibilityAlerts(db, host, now) {
  const imports = collectImports(db, host);
  const snapshot = buildAuthorityVisibilitySnapshot(imports, { host, generatedAt: now });
  const backlinkAlerts = (snapshot.backlink.risks || []).slice(0, 20).map((row) => createAlert({
    now,
    host,
    source: "backlink_audit",
    type: "backlink_risk",
    priority: "P2",
    title: `Review backlink evidence: ${row.sourceHost || row.sourceUrl}`,
    message: `Backlink evidence needs manual review: vendor action=${row.vendorAction || "not provided"}, raw toxic score=${display(row.rawToxicScore)}, local review band=${row.heuristicReviewBand || "needs_data"}.`,
    url: row.targetUrl || "",
    keyword: "",
    evidence: { importId: row.importId || "", sourceUrl: row.sourceUrl, rawToxicScore: row.rawToxicScore, vendorAction: row.vendorAction, heuristicReviewBand: row.heuristicReviewBand, derivationSource: row.derivationSource, evidenceClass: row.evidenceClass },
    recommendedAction: "Manually review the source URL before removal or disavow. Do not resolve only from toxic score.",
    verification: "Re-import Backlink Audit or attach manual review/disavow proof.",
    automationPermission: "propose",
    reviewStatus: "manual_review"
  }));
  const aiAlerts = (snapshot.ai.promptGaps || []).filter((row) => row.actionReady && row.evidenceStatus === "available").slice(0, 20).map((row) => createAlert({
    now,
    host,
    source: "ai_visibility",
    type: row.gapType || "ai_visibility_gap",
    priority: "P2",
    title: row.gapType === "mention_gap" ? `AI mention gap: ${row.prompt}` : `AI citation gap: ${row.prompt}`,
    message: row.gapType === "mention_gap" ? `Imported prompt did not mention the brand. Competitors: ${(row.competitorsMentioned || []).join(", ") || "none"}.` : "Imported prompt mentioned the brand but did not cite an owned URL.",
    url: "",
    keyword: row.prompt || "",
    evidence: {
      prompt: row.prompt,
      importId: row.importId || "",
      sampleId: row.sampleId || "",
      platform: row.platform,
      model: row.model,
      modelVersion: row.modelVersion,
      locale: row.locale,
      region: row.region,
      capturedAt: row.capturedAt,
      competitors: row.competitorsMentioned || [],
      citations: row.citationUrls || [],
      evidenceEnvelope: row.evidenceEnvelope,
      evidenceClass: row.evidenceClass,
      hypothesisStatus: row.hypothesisStatus,
      automationPermission: row.automationPermission,
      successBoundary: row.successBoundary
    },
    recommendedAction: row.recommendedAction,
    verification: row.validationMethod || "Repeat the same documented prompt sample and attach the full observation before resolving.",
    automationPermission: row.automationPermission,
    hypothesisStatus: row.hypothesisStatus,
    successBoundary: row.successBoundary
  }));
  return [...backlinkAlerts, ...aiAlerts];
}

function createAlert(input) {
  const key = alertKey(input);
  const evidenceFingerprint = hashText(stableStringify(input.evidence || {}));
  return {
    id: `alert_${hashText(key)}`,
    key,
    createdAt: input.now,
    updatedAt: input.now,
    status: "open",
    priority: input.priority || "P2",
    priorityScore: priorityScore(input.priority || "P2"),
    host: input.host || "",
    source: input.source || "workbench",
    type: input.type || "seo_alert",
    title: String(input.title || "SEO alert").slice(0, 180),
    message: String(input.message || ""),
    url: input.url || "",
    keyword: input.keyword || "",
    evidence: input.evidence || {},
    evidenceFingerprint,
    recommendedAction: input.recommendedAction || "",
    verification: input.verification || "",
    automationPermission: input.automationPermission || "read",
    reviewStatus: input.reviewStatus || "observed",
    automationPermission: input.automationPermission || "read",
    hypothesisStatus: input.hypothesisStatus || "",
    successBoundary: input.successBoundary || "",
    owner: "",
    dueDate: "",
    note: "",
    proofRef: null,
    acknowledgedAt: "",
    resolvedAt: ""
  };
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value == null ? null : value);
}

function alertKey(input) {
  const evidenceSourceUrl = input.evidence && input.evidence.sourceUrl || "";
  return [input.host || "", input.source || "", input.type || "", input.url || "", input.keyword || input.title || "", evidenceSourceUrl].join("|").toLowerCase();
}

function dedupeAlerts(alerts) {
  const map = new Map();
  alerts.forEach((alert) => {
    const current = map.get(alert.key);
    if (!current || priorityScore(alert.priority) > priorityScore(current.priority)) map.set(alert.key, alert);
  });
  return Array.from(map.values());
}

function sortAlerts(a, b) {
  return priorityScore(b.priority) - priorityScore(a.priority) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function collectImports(db, host) {
  return filterByHost(db.semrushImports || [], host, (item) => item.host || item.site).map((item) => ({
    ...item,
    rows: Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importId: row.importId || item.id || "" })) : []
  }));
}

function filterTasks(tasks, host) {
  return filterByHost(tasks, host, (task) => task.host || task.site || task.url);
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const value = valueFn(row);
    return normalizeHost(value) === host || hostFromUrl(value) === host || String(value || "").includes(host);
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

function hashText(text) {
  let hash = 0;
  for (let i = 0; i < String(text).length; i += 1) hash = ((hash << 5) - hash + String(text).charCodeAt(i)) | 0;
  return Math.abs(hash).toString(36);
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

export {
  buildAlerts,
  mergeAlertState,
  summarizeAlerts,
  updateAlertRecord,
  validateAlertProofRef
};

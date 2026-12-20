function buildPositionTrackingSnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const generatedAt = options.generatedAt || new Date().toISOString();
  const rows = collectPositionRows(imports, host);
  const normalized = rows.map(normalizePositionRow).filter((row) => row.keyword);
  const winners = normalized.filter((row) => row.status === "up").sort(sortByAbsDelta);
  const losers = normalized.filter((row) => row.status === "down").sort(sortByAbsDelta);
  const lost = normalized.filter((row) => row.status === "lost");
  const newlyRanked = normalized.filter((row) => row.status === "new");
  const tasks = buildPositionTasks(normalized, { host, site: options.site || host });
  return {
    ok: true,
    id: options.id || `position_tracking_${Date.now()}`,
    createdAt: generatedAt,
    site: String(options.site || host || ""),
    host,
    rowCount: normalized.length,
    taskCount: tasks.length,
    rows: normalized,
    winners,
    losers,
    lost,
    new: newlyRanked,
    tasks,
    summary: {
      total: normalized.length,
      winners: winners.length,
      losers: losers.length,
      lost: lost.length,
      new: newlyRanked.length,
      top3: normalized.filter((row) => numberValue(row.position) > 0 && numberValue(row.position) <= 3).length,
      page1: normalized.filter((row) => numberValue(row.position) > 0 && numberValue(row.position) <= 10).length,
      page2: normalized.filter((row) => numberValue(row.position) > 10 && numberValue(row.position) <= 20).length,
      noUrl: normalized.filter((row) => !row.url).length,
      estimatedAtRiskKeywords: lost.length + losers.length
    },
    integrity: [
      "Position Tracking uses imported SEMrush/third-party ranking CSV rows only.",
      "The module does not scrape Google and does not fabricate rankings.",
      "Two imported position observations are investigation context, not proof of cause or permission to redesign a page."
    ]
  };
}

function buildPositionTasks(rows = [], options = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((row) => row.status === "lost" || row.status === "down")
    .map((row, index) => ({
      id: `position_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "position_tracking",
      site: options.site || row.site || "",
      host: options.host || row.host || "",
      url: row.url || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: 50,
      priorityCeiling: "P2",
      category: "ranking_context_investigation",
      title: `Investigate imported ranking change for "${row.keyword}"`,
      why: `Position Tracking import shows status=${row.status}, current=${display(row.position)}, previous=${display(row.previous)}, change=${display(row.difference)}.`,
      how: "Validate the same query, device, country, locale and observation windows; inspect SERP shape and page ownership. Any title, heading, content or link proposal is a separate visible-change decision requiring UX Guard and approval.",
      evidenceClass: "local_heuristic",
      automationPermission: "propose",
      allowNewPages: false,
      outcomeEligible: false,
      implementationTemplateEligible: false,
      requiresUxGuard: true,
      keyword: row.keyword,
      currentRank: row.position,
      previousRank: row.previous,
      rankDelta: row.difference,
      evidence: [{ source: "position_tracking", importId: row.importId || "", keyword: row.keyword, position: row.position, previous: row.previous, difference: row.difference }],
      verificationSteps: [
        "Re-import Position Tracking for the same keyword set.",
        "Record the later position as a comparable observation, without attributing the change.",
        "Attach the new ranking snapshot id or SERP evidence before marking verified.",
        "If the landing page changed, rerun page audit for indexability/canonical/title/H1."
      ],
      proof: { required: true, status: "missing", note: "Closing the investigation requires a comparable later observation or documented exclusion; it does not prove recovery or attribution." }
    }));
}

function collectPositionRows(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "position_tracking")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host))
    .flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importId: row.importId || item.id || "", site: item.site || "", host: item.host || "" })) : []);
}

function normalizePositionRow(row = {}) {
  const position = numberOrBlank(row.position);
  const previous = numberOrBlank(row.previous);
  const difference = row.difference === "" || row.difference == null ? inferDifference(position, previous) : numberOrBlank(row.difference);
  return {
    sourceType: "position_tracking",
    importId: row.importId || "",
    site: row.site || "",
    host: normalizeHost(row.host || row.site || row.url || ""),
    keyword: String(row.keyword || "").trim(),
    url: row.url || "",
    position,
    previous,
    difference,
    status: row.status || rankStatus(position, previous, difference),
    serpFeatures: Array.isArray(row.serpFeatures) ? row.serpFeatures : splitList(row.serpFeatures),
    tag: row.tag || row.tags || "",
    device: row.device || "",
    location: row.location || row.country || row.region || ""
  };
}

function inferDifference(position, previous) {
  if (position === "" || previous === "") return "";
  return previous - position;
}

function rankStatus(position, previous, difference) {
  const current = numberValue(position);
  const prev = numberValue(previous);
  const diff = numberValue(difference);
  if ((position === "" || current <= 0) && prev > 0) return "lost";
  if (current > 0 && (previous === "" || prev <= 0)) return "new";
  if (diff > 0) return "up";
  if (diff < 0) return "down";
  return "stable";
}

function summarizePositionSnapshots(snapshots = []) {
  const latest = snapshots[0] || null;
  return {
    snapshots: snapshots.length,
    rows: latest ? latest.rowCount || 0 : 0,
    winners: latest && latest.summary ? latest.summary.winners || 0 : 0,
    losers: latest && latest.summary ? latest.summary.losers || 0 : 0,
    lost: latest && latest.summary ? latest.summary.lost || 0 : 0,
    tasks: latest ? latest.taskCount || 0 : 0
  };
}

function sortByAbsDelta(a, b) {
  return Math.abs(numberValue(b.difference)) - Math.abs(numberValue(a.difference)) || numberValue(a.position) - numberValue(b.position);
}

function splitList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value || "").split(/[;|,]/).map((item) => item.trim()).filter(Boolean);
}

function numberOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function numberValue(value) {
  if (value === "" || value == null) return 0;
  const parsed = Number(String(value).replace(/[,%\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  buildPositionTasks,
  buildPositionTrackingSnapshot,
  summarizePositionSnapshots
};

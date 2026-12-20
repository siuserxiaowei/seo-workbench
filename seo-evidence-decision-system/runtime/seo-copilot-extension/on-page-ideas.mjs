function buildOnPageIdeasSnapshot(imports = [], options = {}) {
  const host = normalizeHost(options.host || options.site || "");
  const generatedAt = options.generatedAt || new Date().toISOString();
  const rows = collectIdeaRows(imports, host).map(normalizeIdeaRow).filter((row) => row.page && row.idea);
  const pages = groupByPage(rows);
  const tasks = buildOnPageIdeaTasks(rows, { host, site: options.site || host });
  return {
    ok: true,
    id: options.id || `on_page_ideas_${Date.now()}`,
    createdAt: generatedAt,
    site: String(options.site || host || ""),
    host,
    rowCount: rows.length,
    pageCount: pages.length,
    taskCount: tasks.length,
    rows,
    pages,
    tasks,
    summary: {
      ideas: rows.length,
      pages: pages.length,
      tasks: tasks.length,
      priorityCounts: countBy(rows, "priority"),
      typeCounts: countBy(rows, "ideaType"),
      highDifficulty: rows.filter((row) => /hard|high|difficult/i.test(row.difficulty || "")).length
    },
    integrity: [
      "On Page Ideas uses imported SEMrush On Page SEO Checker CSV rows only.",
      "Imported vendor priority is preserved as sourcePriority for review but cannot exceed the local P2 proposal ceiling.",
      "Vendor-only ideas are experiment hypotheses, not search-engine rules, blockers, or permission to change visible UI.",
      "Generated tasks require later page audit, content diff, ranking, or GSC proof before verified."
    ]
  };
}

function buildOnPageIdeaTasks(rows = [], options = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((row) => ["P0", "P1", "P2", "P3"].includes(row.priority))
    .map((row, index) => ({
      id: `onpage_idea_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "on_page_ideas",
      site: options.site || row.site || "",
      host: options.host || row.host || "",
      url: row.page || "",
      evidenceId: row.importId || "",
      status: "todo",
      priority: "P2",
      priorityScore: priorityScore("P2"),
      sourcePriority: row.priority || "P2",
      evidenceClass: "experiment_hypothesis",
      automationPermission: "propose",
      allowNewPages: false,
      outcomeEligible: false,
      implementationTemplateEligible: false,
      changeType: ideaChangeType(row.ideaType, row.idea),
      requiresUxGuard: ideaRequiresUxGuard(row.ideaType, row.idea),
      approvalPolicy: {
        applyLocalRequired: true,
        publishExternalRequired: true,
        publishApprovalMustBeSeparate: true
      },
      category: normalizeIdeaCategory(row.ideaType),
      title: row.taskTitle || `${row.ideaType || "On Page Idea"}: ${row.idea}`.slice(0, 180),
      why: `On Page SEO Checker imported idea for ${row.page}. Type=${row.ideaType || "unknown"}, priority=${row.priority || "P2"}, difficulty=${row.difficulty || "unknown"}.`,
      how: `Review applicability against the approved page role, visible content, user intent, existing components and official guidance. Vendor idea: ${row.idea} Do not apply it until a local patch preview and the applicable UX/schema/technical guards pass.`,
      keyword: row.keyword || "",
      ideaType: row.ideaType || "",
      difficulty: row.difficulty || "",
      evidence: [{ source: "on_page_ideas", importId: row.importId || "", page: row.page, ideaType: row.ideaType, idea: row.idea }],
      verificationSteps: [
        "Confirm the imported row, page role, intent, source priority and contraindications; reject the idea if it is inapplicable.",
        "Create a local patch preview without mutating or publishing the target site.",
        "For content, links, FAQ, CTA or component ideas, attach 1440x900 and 390x844 UX evidence, CTA/landmark checks, accessibility review and rollback.",
        "For metadata, schema or technical ideas, validate the official applicability contract and prove visible DOM and first viewport remain unchanged.",
        "Record separate apply and publish approvals, then rerun the applicable audit or crawl.",
        "After 14/28 days, attach GSC or ranking evidence if traffic/rank impact is claimed."
      ],
      proof: { required: true, status: "missing", note: "Importing or reviewing a vendor idea is not implementation or SEO outcome proof. Verification requires approved change evidence plus the applicable postcondition." }
    }));
}

function collectIdeaRows(imports, host) {
  return (Array.isArray(imports) ? imports : [])
    .filter((item) => item.kind === "on_page_ideas")
    .filter((item) => !host || normalizeHost(item.host || item.site) === host || String(item.site || "").includes(host))
    .flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importId: row.importId || item.id || "", site: item.site || "", host: item.host || "" })) : []);
}

function normalizeIdeaRow(row = {}) {
  return {
    sourceType: "on_page_ideas",
    importId: row.importId || "",
    site: row.site || "",
    host: normalizeHost(row.host || row.site || row.page || ""),
    page: row.page || row.url || "",
    ideaType: row.ideaType || "SEO Idea",
    idea: row.idea || "",
    priority: normalizePriority(row.priority),
    difficulty: row.difficulty || "",
    taskTitle: row.taskTitle || `${row.ideaType || "SEO Idea"}: ${row.idea || ""}`.slice(0, 180),
    keyword: row.keyword || ""
  };
}

function groupByPage(rows) {
  const map = new Map();
  rows.forEach((row) => {
    const current = map.get(row.page) || { page: row.page, ideaCount: 0, p0: 0, p1: 0, p2: 0, types: new Set(), ideas: [] };
    current.ideaCount += 1;
    if (row.priority === "P0") current.p0 += 1;
    if (row.priority === "P1") current.p1 += 1;
    if (row.priority === "P2") current.p2 += 1;
    current.types.add(row.ideaType || "SEO Idea");
    current.ideas.push(row);
    map.set(row.page, current);
  });
  return Array.from(map.values()).map((page) => ({
    ...page,
    types: Array.from(page.types),
    topIdeas: page.ideas.slice(0, 5)
  })).sort((a, b) => b.p0 - a.p0 || b.p1 - a.p1 || b.ideaCount - a.ideaCount || a.page.localeCompare(b.page));
}

function normalizeIdeaCategory(type) {
  const text = String(type || "").toLowerCase();
  if (/technical/.test(text)) return "technical";
  if (/content|semantic|strategy/.test(text)) return "content";
  if (/serp|snippet|feature/.test(text)) return "serp_feature";
  if (/backlink|link/.test(text)) return "authority";
  if (/ux|user|speed|cwv/.test(text)) return "ux";
  return "on_page_seo";
}

function ideaRequiresUxGuard(type, idea) {
  return /content|semantic|strategy|serp|snippet|backlink|link|ux|user|faq|heading|copy|cta/i.test(`${type || ""} ${idea || ""}`);
}

function ideaChangeType(type, idea) {
  const text = `${type || ""} ${idea || ""}`.toLowerCase();
  if (/backlink|internal link|navigation/.test(text)) return "navigation_or_link_ui";
  if (/content|semantic|strategy|faq|heading|copy|cta|ux|user/.test(text)) return "visible_copy";
  if (/title|meta|canonical|schema|structured data|robots|hreflang/.test(text)) return "structural_invisible";
  return "structural_invisible";
}

function normalizePriority(value) {
  const text = String(value || "P2").trim().toUpperCase();
  if (["P0", "P1", "P2", "P3"].includes(text)) return text;
  if (/high|error|critical/.test(text.toLowerCase())) return "P1";
  if (/low|notice/.test(text.toLowerCase())) return "P3";
  return "P2";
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

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  buildOnPageIdeaTasks,
  buildOnPageIdeasSnapshot
};

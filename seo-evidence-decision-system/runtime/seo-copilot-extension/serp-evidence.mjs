function parseSerpEvidenceCsv(text, options = {}) {
  const rows = parseCsv(text).map((row) => normalizeSerpRow(row, options)).filter((row) => row && !isPlaceholderSerpRow(row));
  const now = options.importedAt || new Date().toISOString();
  const tasks = buildSerpTasks(rows, options);
  return {
    ok: true,
    id: options.id || `serp_${Date.now()}`,
    importedAt: now,
    site: String(options.site || options.host || ""),
    host: normalizeHost(options.host || options.site || ""),
    sourceLabel: String(options.sourceLabel || "SERP Evidence CSV"),
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeSerpRows(rows, tasks),
    integrity: [
      "SERP evidence is imported manually or from an allowed third-party SERP API export.",
      "This module does not scrape Google SERPs by itself.",
      "SERP features are review context only; they do not prove demand, ranking impact, a content gap, or that FAQ, schema, title, video, or a new page is applicable.",
      "All generated tasks are P2 propose-only applicability reviews. Any visible change requires UX Guard plus separate apply and publish approvals."
    ]
  };
}

function normalizeSerpRow(row, options = {}) {
  const query = read(row, "query", "keyword", "关键词");
  if (!query) return null;
  const topResults = parseTopResults(read(row, "top10Results", "top_10_results", "top results", "results", "urls"));
  const competitorUrls = splitList(read(row, "competitorUrls", "competitor_urls", "competitor urls", "competitors")).filter((item) => /^https?:/i.test(item));
  const serpFeatures = splitList(read(row, "serpFeatures", "serp_features", "features"));
  const paaQuestions = splitList(read(row, "paaQuestions", "paa_questions", "people also ask", "paa"));
  const titlePatterns = splitList(read(row, "titlePatterns", "title_patterns", "title pattern"));
  const metaPatterns = splitList(read(row, "metaPatterns", "meta_patterns", "meta pattern"));
  const redditForumPresence = bool(read(row, "redditForumPresence", "reddit_forum_presence", "reddit/forum", "forum"));
  const videoPresence = bool(read(row, "videoPresence", "video_presence", "video"));
  const aiOverviewPresence = bool(read(row, "aiOverviewPresence", "ai_overview_presence", "ai overview", "aio"));
  const country = read(row, "country", "region", "market") || options.country || "";
  const device = read(row, "device") || options.device || "desktop";
  const timestamp = read(row, "timestamp", "capturedAt", "captured_at", "date") || new Date().toISOString();
  return {
    sourceType: "serp_evidence",
    site: options.site || options.host || "",
    host: normalizeHost(options.host || options.site || ""),
    query,
    country,
    device,
    timestamp,
    topResults,
    titlePatterns,
    metaPatterns,
    serpFeatures,
    paaQuestions,
    redditForumPresence,
    videoPresence,
    aiOverviewPresence,
    competitorUrls: unique([...competitorUrls, ...topResults.filter((item) => item.type === "competitor").map((item) => item.url)]),
    ownedUrls: topResults.filter((item) => item.type === "owned").map((item) => item.url),
    intentHints: inferIntentHints({ serpFeatures, paaQuestions, redditForumPresence, videoPresence, aiOverviewPresence }),
    recommendedAction: recommendSerpAction({ query, serpFeatures, paaQuestions, redditForumPresence, videoPresence, aiOverviewPresence, topResults })
  };
}

function isPlaceholderSerpRow(row) {
  const query = String(row.query || "").trim().toLowerCase();
  return query === "search query"
    && !row.topResults.length
    && !row.titlePatterns.length
    && !row.metaPatterns.length
    && !row.serpFeatures.length
    && !row.paaQuestions.length
    && !row.competitorUrls.length
    && !row.ownedUrls.length
    && !row.redditForumPresence
    && !row.videoPresence
    && !row.aiOverviewPresence;
}

function buildSerpTasks(rows, options = {}) {
  const now = new Date().toISOString();
  return rows.flatMap((row, index) => {
    const tasks = [];
    if (row.aiOverviewPresence || row.paaQuestions.length || row.serpFeatures.some((feature) => /people also ask|faq|snippet|ai overview/i.test(feature))) {
      tasks.push(task(row, index, now, options, {
        suffix: "answer_review",
        priority: "P2",
        category: "serp_applicability_review",
        title: `Review answer-format applicability for "${row.query}"`,
        why: `The imported SERP sample includes answer-style features: ${featureSummary(row)}. This is context for intent review, not proof that the current title, FAQ, schema, or body is deficient.`,
        how: buildApplicabilityReview(row)
      }));
    }
    if (row.redditForumPresence || row.videoPresence) {
      tasks.push(task(row, index, now, options, {
        suffix: "format",
        priority: "P2",
        category: "serp_format_review",
        title: `Review sampled SERP format for "${row.query}"`,
        why: `The imported sample contains ${row.redditForumPresence ? "forum/Reddit results" : ""}${row.redditForumPresence && row.videoPresence ? " and " : ""}${row.videoPresence ? "video results" : ""}. This may reflect one query, locale, device, and date; it does not authorize visible modules.`,
        how: "Confirm the target user task, page role, locale, current product experience, and whether an existing page already satisfies it. Record a format hypothesis only when it adds user value; any visible module requires UX Guard and approval."
      }));
    }
    if (row.competitorUrls.length) {
      tasks.push(task(row, index, now, options, {
        suffix: "competitor",
        priority: "P2",
        category: "competitor_structure_review",
        title: `Review SERP competitor evidence for "${row.query}"`,
        why: `Imported SERP evidence includes competitor URLs: ${row.competitorUrls.slice(0, 3).join(", ")}.`,
        how: "Compare source-linked titles, headings and formats after subtracting boilerplate. Classify table stakes versus one-site patterns, map an existing owned page first, and keep any content difference as a manual-review hypothesis."
      }));
    }
    return tasks;
  });
}

function task(row, index, now, options, input) {
  return {
    id: `serp_task_${Date.now()}_${index}_${input.suffix}`,
    createdAt: now,
    updatedAt: now,
    source: "serp_evidence",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: "",
    evidenceId: `serp_${hashText(`${row.query}:${row.timestamp}:${input.suffix}`)}`,
    status: "todo",
    priority: "P2",
    priorityScore: 50,
    priorityCeiling: "P2",
    category: input.category,
    title: input.title,
    why: input.why,
    how: input.how,
    keyword: row.query,
    evidenceClass: "local_heuristic",
    reviewStatus: "manual_review",
    automationPermission: "propose",
    allowNewPages: false,
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    causalClaimAllowed: false,
    evidence: [{ source: "serp_evidence", query: row.query, timestamp: row.timestamp, country: row.country, device: row.device, features: row.serpFeatures, competitors: row.competitorUrls }],
    verificationSteps: [
      "Attach the SERP evidence snapshot or CSV row used for the decision.",
      "Record query intent, locale/device/date, page ownership, existing user task, and source-level competitor evidence.",
      "Evaluate title, FAQ, schema, format and internal links independently; leave each not applicable or needs data unless its own evidence passes.",
      "For any visible proposal, pass desktop/mobile UX and accessibility guards and obtain separate apply and publish approvals.",
      "After a predeclared window, report only observed or statistically uncertain GSC/Position Tracking change unless a valid control supports causality."
    ],
    proof: { required: true, status: "missing", note: "Verified requires later GSC/Position Tracking or a new SERP evidence snapshot." }
  };
}

function enrichBriefsWithSerpEvidence(briefs = [], snapshots = []) {
  const rows = snapshots.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows : []);
  return briefs.map((brief) => {
    const matches = rows.filter((row) => normalize(row.query) === normalize(brief.keyword)).slice(0, 3);
    if (!matches.length) return brief;
    return {
      ...brief,
      serpEvidence: matches.map((row) => ({
        query: row.query,
        country: row.country,
        device: row.device,
        timestamp: row.timestamp,
        serpFeatures: row.serpFeatures,
        paaQuestions: row.paaQuestions,
        competitorUrls: row.competitorUrls,
        recommendedAction: row.recommendedAction
      })),
      competitorEvidence: [
        ...(brief.competitorEvidence || []),
        ...matches.flatMap((row) => row.competitorUrls.slice(0, 3).map((url) => ({ competitor: hostFromUrl(url), url, position: "SERP import" })))
      ]
    };
  });
}

function summarizeSerpRows(rows, tasks) {
  return {
    rows: rows.length,
    tasks: tasks.length,
    queries: unique(rows.map((row) => row.query)).length,
    aiOverview: rows.filter((row) => row.aiOverviewPresence).length,
    paa: rows.filter((row) => row.paaQuestions.length).length,
    forum: rows.filter((row) => row.redditForumPresence).length,
    video: rows.filter((row) => row.videoPresence).length,
    competitorUrls: rows.reduce((sum, row) => sum + row.competitorUrls.length, 0),
    featureCounts: rows.reduce((acc, row) => {
      row.serpFeatures.forEach((feature) => {
        acc[feature] = (acc[feature] || 0) + 1;
      });
      return acc;
    }, {})
  };
}

function buildApplicabilityReview(row) {
  const questions = row.paaQuestions.slice(0, 3).join("; ") || "none imported";
  return `Review intent and the existing owned page before selecting a change. Imported questions: ${questions}. Treat title, visible answer copy, FAQ, schema, links and new-page need as separate gates; AI Overview or PAA presence does not prove any of them is required.`;
}

function recommendSerpAction(row) {
  return buildApplicabilityReview(row);
}

function featureSummary(row) {
  return [...row.serpFeatures, row.aiOverviewPresence ? "AI Overview" : "", row.paaQuestions.length ? "PAA" : ""].filter(Boolean).join(", ") || "standard organic results";
}

function inferIntentHints(row) {
  const hints = [];
  if (row.paaQuestions.length) hints.push("question-led");
  if (row.redditForumPresence) hints.push("discussion");
  if (row.videoPresence) hints.push("visual");
  if (row.aiOverviewPresence) hints.push("direct-answer");
  if (row.serpFeatures.some((feature) => /shopping|price|review/i.test(feature))) hints.push("commercial");
  return hints;
}

function parseTopResults(value) {
  return splitList(value).map((chunk, index) => {
    const parts = chunk.split(/\s*\|\s*/);
    const url = parts.find((part) => /^https?:/i.test(part)) || chunk;
    return {
      position: index + 1,
      url,
      title: parts.find((part) => part && !/^https?:/i.test(part)) || "",
      type: /alphane\.ai/i.test(url) ? "owned" : "competitor"
    };
  }).filter((item) => /^https?:/i.test(item.url));
}

function parseCsv(text) {
  const rows = [];
  let current = [];
  let value = "";
  let quoted = false;
  const pushValue = () => {
    current.push(value);
    value = "";
  };
  const pushRow = () => {
    pushValue();
    if (current.some((cell) => cell !== "")) rows.push(current);
    current = [];
  };
  for (let i = 0; i < String(text || "").length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (quoted && char === '"' && next === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      pushValue();
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      pushRow();
    } else {
      value += char;
    }
  }
  if (value || current.length) pushRow();
  if (!rows.length) return [];
  const headers = rows.shift().map((cell) => normalizeKey(cell));
  return rows.map((cells) => {
    const row = {};
    headers.forEach((header, index) => {
      row[header] = String(cells[index] ?? "").trim();
    });
    return row;
  });
}

function read(row, ...names) {
  for (const name of names) {
    const value = row[normalizeKey(name)];
    if (value != null && value !== "") return value;
  }
  return "";
}

function splitList(value) {
  return String(value || "").split(/[;\n]/).map((item) => item.trim()).filter(Boolean);
}

function bool(value) {
  const text = String(value || "").trim().toLowerCase();
  return ["1", "true", "yes", "y", "是", "有", "present"].includes(text);
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function normalize(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildSerpTasks,
  enrichBriefsWithSerpEvidence,
  parseSerpEvidenceCsv,
  summarizeSerpRows
};

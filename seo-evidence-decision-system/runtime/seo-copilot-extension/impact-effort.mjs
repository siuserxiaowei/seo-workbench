import { buildTrafficInsights, isVerifiedGscSnapshot } from "./traffic-insights.mjs";

function buildImpactEffortMatrix(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const evidence = collectEvidence(db, host);
  const cards = mergeCards(evidence)
    .map((card) => scoreCard(card))
    .sort((a, b) => b.priorityScore - a.priorityScore || b.impactScore - a.impactScore || a.effortScore - b.effortScore)
    .slice(0, input.limit || 100);
  const tasks = buildImpactEffortTasks(cards, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `impact_effort_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    cardCount: cards.length,
    taskCount: tasks.length,
    cards,
    tasks,
    summary: summarizeCards(cards, evidence),
    integrity: [
      "Impact/Effort uses only existing workbench evidence: GSC rows, keyword matrix, conversion imports, PageSpeed imports, site audit issues, internal link graph, SERP evidence, backlink/AI visibility imports, and open tasks.",
      "Business impact is marked unavailable unless conversion/revenue data exists for the same URL or keyword.",
      "Third-party estimates are not treated as verified clicks, revenue, or conversions.",
      "Generic position-to-CTR heuristics remain investigation context; this matrix does not call them calibrated, estimate lost clicks or promote them to business impact.",
      "Repeated rows from the same evidence identity are deduplicated and do not increase confidence.",
      "Tasks created from this matrix require later proof before they can be marked verified."
    ]
  };
}

function collectEvidence(db, host) {
  const traffic = latest(filterByHost(db.trafficSnapshots || [], host, (item) => item.host || item.site || item.url).filter(isVerifiedGscSnapshot));
  const latestMatrix = latest(filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site));
  const conversions = filterByHost(db.conversionSnapshots || [], host, (item) => item.host || item.site);
  const pageSpeed = latest(filterByHost(db.pageSpeedSnapshots || [], host, (item) => item.host || item.site));
  const siteAudit = latest(filterByHost(db.siteAudits || [], host, (item) => item.host || item.site));
  const internalLinks = latest(filterByHost(db.internalLinkGraphs || [], host, (item) => item.host || item.site));
  const serp = filterByHost(db.serpEvidenceSnapshots || [], host, (item) => item.host || item.site);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const tasks = filterTasks(db.tasks || [], host);
  return {
    trafficRows: normalizeTrafficRows(traffic),
    trafficInsights: buildTrafficEvidenceInsights(traffic, host),
    matrixRows: latestMatrix && Array.isArray(latestMatrix.matrix) ? latestMatrix.matrix : [],
    conversionRows: conversions.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({ ...row, snapshotId: snapshot.id, sourceLabel: snapshot.sourceLabel })) : []),
    pageSpeedRows: pageSpeed && Array.isArray(pageSpeed.rows) ? pageSpeed.rows.map((row) => ({ ...row, snapshotId: pageSpeed.id, sourceLabel: pageSpeed.sourceLabel })) : [],
    siteIssues: siteAudit && Array.isArray(siteAudit.issues) ? siteAudit.issues.map((issue) => ({ ...issue, snapshotId: siteAudit.id })) : [],
    internalLinkRecs: internalLinks && Array.isArray(internalLinks.recommendations) ? internalLinks.recommendations.map((row) => ({ ...row, snapshotId: internalLinks.id })) : [],
    serpRows: serp.flatMap((snapshot) => Array.isArray(snapshot.rows) ? snapshot.rows.map((row) => ({ ...row, snapshotId: snapshot.id, sourceLabel: snapshot.sourceLabel })) : []),
    semrushRows: dedupeEvidenceRows(semrushImports.flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({
      ...row,
      importKind: item.kind,
      importId: row.importId || item.id,
      importedAt: item.importedAt || "",
      reportProvider: row.reportProvider || item.provider || item.sourceProduct || "unknown",
      snapshotScope: row.snapshotScope || item.snapshotScope || "unknown",
      sourceLabel: item.sourceLabel || "",
      parserVersion: item.parserVersion || "unknown"
    })) : [])),
    tasks
  };
}

function mergeCards(evidence) {
  const cards = new Map();
  const ensure = (keyInput, seed = {}) => {
    const key = keyInput || seed.url || seed.keyword || `unknown_${cards.size}`;
    const current = cards.get(key) || createCard(key, seed);
    cards.set(key, current);
    return current;
  };

  evidence.matrixRows.forEach((row) => {
    if (!isActionableMatrixRow(row)) return;
    const card = ensure(keyFor(row.myLandingPage, row.keyword), {
      url: row.myLandingPage || "",
      keyword: row.keyword || "",
      intent: row.intent || "unknown"
    });
    addSignal(card, {
      type: "keyword_evidence_review",
      source: "keyword_matrix",
      priority: row.priority === "P3" ? "P3" : "P2",
      impact: keywordImpact(row),
      effort: row.action === "new_page_proposal" ? 70 : 50,
      confidence: matrixConfidence(row),
      title: row.keyword || "Keyword evidence review",
      reason: `${row.action || "review"} · vendor volume=${display(row.volume)} · vendor KD=${display(row.kd)} · intent=${row.intent || "unknown"}; these fields do not prove impact or authorize a page.`,
      evidence: { keyword: row.keyword, volume: row.volume, kd: row.kd, action: row.action, competitor: row.competitor, competitorRank: row.competitorRank, competitorLandingPage: row.competitorLandingPage }
    });
    if (!card.keyword) card.keyword = row.keyword || "";
    if (!card.intent || card.intent === "unknown") card.intent = row.intent || "unknown";
  });

  evidence.trafficInsights.forEach((insight) => {
    const card = ensure(keyFor(insight.page, insight.query), { url: insight.page || "", keyword: insight.query || "" });
    addSignal(card, {
      type: insight.type,
      source: "verified_gsc",
      priority: "P2",
      impact: Math.min(55, 20 + Math.log10(number(insight.impressions) + 1) * 8),
      effort: 40,
      confidence: insight.confidence === "medium" ? 55 : 40,
      title: insight.title || insight.query || "GSC investigation",
      reason: `${insight.reason} This matrix does not estimate click gain or prescribe a page change.`,
      evidence: { query: insight.query, page: insight.page, clicks: insight.clicks, impressions: insight.impressions, ctr: insight.ctr, position: insight.position, expectedCtrBasis: insight.expectedCtrBasis, lostClicks: null, lostClicksStatus: "not_estimated", source: "verified_gsc" }
    });
  });

  evidence.conversionRows.forEach((row) => {
    if (row.sessions === "" || row.sessions == null || row.conversions === "" || row.conversions == null) return;
    const sessions = number(row.sessions);
    if (sessions < 50) return;
    const conversions = number(row.conversions);
    const card = ensure(keyFor(row.landingPage, row.query), { url: row.landingPage || "", keyword: row.query || "" });
    addSignal(card, {
      type: conversions === 0 ? "conversion_gap" : "conversion_rate_gap",
      source: "conversion_insights",
      priority: "P2",
      impact: Math.min(95, 30 + Math.log10(sessions + 1) * 16 + (conversions === 0 ? 18 : 5) + (number(row.revenue) > 0 ? 10 : 0)),
      effort: 45,
      confidence: 60,
      title: row.query || row.landingPage || "Conversion opportunity",
      reason: `Imported conversion data: sessions=${display(row.sessions)}, conversions=${display(row.conversions)}, conversion rate=${formatPct(row.conversionRate)}, revenue=${display(row.revenue)}.`,
      evidence: { landingPage: row.landingPage, query: row.query, sessions: row.sessions, conversions: row.conversions, conversionRate: row.conversionRate, revenue: row.revenue, sourceLabel: row.sourceLabel }
    });
    card.priorityCeiling = stricterPriorityCeiling(card.priorityCeiling, "P2");
    card.automationPermission = "propose";
    card.businessImpact = {
      status: "available",
      sessions: row.sessions,
      conversions: row.conversions,
      conversionRate: row.conversionRate,
      revenue: row.revenue,
      source: row.sourceLabel || "conversion import"
    };
  });

  evidence.pageSpeedRows.forEach((row) => {
    if (!row.cwvVerdict || ["good", "unavailable", "needs_data"].includes(row.cwvVerdict)) return;
    const metrics = row.canonicalMetrics && typeof row.canonicalMetrics === "object"
      ? row.canonicalMetrics
      : { lcpMs: row.lcpMs, inpMs: row.inpMs, cls: row.cls };
    const card = ensure(keyFor(row.url, ""), { url: row.url || "" });
    addSignal(card, {
      type: "core_web_vitals",
      source: "pagespeed_insights",
      priority: row.cwvVerdict === "poor" ? "P1" : "P2",
      impact: row.cwvVerdict === "poor" ? 70 : 50,
      effort: pageSpeedEffort(row),
      confidence: 80,
      title: `CWV ${row.cwvVerdict}`,
      reason: `Imported performance evidence: score=${display(row.performanceScore)}, LCP=${display(metrics.lcpMs)}ms, INP=${display(metrics.inpMs)}ms, CLS=${display(metrics.cls)}.`,
      evidence: { url: row.url, strategy: row.strategy, cwvVerdict: row.cwvVerdict, performanceScore: row.performanceScore, canonicalMetrics: metrics, metricCoverage: row.metricCoverage, sourceLabel: row.sourceLabel }
    });
  });

  evidence.siteIssues.forEach((issue) => {
    if (!["P0", "P1"].includes(issue.priority)) return;
    const card = ensure(keyFor(issue.url, ""), { url: issue.url || "" });
    addSignal(card, {
      type: "technical_seo",
      source: "site_audit",
      priority: issue.priority || "P1",
      impact: issue.priority === "P0" ? 90 : 65,
      effort: techEffort(issue),
      confidence: 85,
      title: issue.title || issue.category || "Technical SEO issue",
      reason: `${issue.priority || "P2"} site audit issue: ${issue.title || issue.reason || issue.category || "review"}.`,
      evidence: { url: issue.url, category: issue.category, priority: issue.priority, title: issue.title, evidence: issue.evidence || issue.reason, snapshotId: issue.snapshotId }
    });
  });

  evidence.internalLinkRecs.forEach((rec) => {
    if (!["P1", "P2"].includes(rec.priority)) return;
    const card = ensure(keyFor(rec.targetUrl, rec.anchor), { url: rec.targetUrl || "", keyword: rec.anchor || "" });
    addSignal(card, {
      type: "internal_link",
      source: "internal_link_graph",
      priority: rec.priority || "P2",
      impact: rec.priority === "P1" ? 62 : 45,
      effort: 25,
      confidence: 80,
      title: rec.anchor || "Internal link opportunity",
      reason: rec.reason || `Add link from ${rec.sourceUrl || "source"} to ${rec.targetUrl || "target"}.`,
      evidence: { sourceUrl: rec.sourceUrl, targetUrl: rec.targetUrl, anchor: rec.anchor, category: rec.category, snapshotId: rec.snapshotId }
    });
  });

  evidence.serpRows.forEach((row) => {
    if (!row.query) return;
    const featureCount = (row.serpFeatures || []).length + (row.paaQuestions || []).length + (row.aiOverviewPresence ? 1 : 0) + (row.redditForumPresence ? 1 : 0) + (row.videoPresence ? 1 : 0);
    if (!featureCount && !(row.competitorUrls || []).length) return;
    const card = ensure(keyFor("", row.query), { keyword: row.query || "" });
    addSignal(card, {
      type: "serp_format",
      source: "serp_evidence",
      priority: row.aiOverviewPresence || (row.paaQuestions || []).length ? "P2" : "P3",
      impact: Math.min(75, 35 + featureCount * 8 + Math.min(16, (row.competitorUrls || []).length * 4)),
      effort: 40,
      confidence: 70,
      title: row.query || "SERP evidence",
      reason: `Imported SERP evidence: features=${(row.serpFeatures || []).join("; ") || "none"}, PAA=${(row.paaQuestions || []).length}, competitors=${(row.competitorUrls || []).length}.`,
      evidence: { query: row.query, features: row.serpFeatures, paaQuestions: row.paaQuestions, competitorUrls: row.competitorUrls, sourceLabel: row.sourceLabel }
    });
  });

  evidence.semrushRows.forEach((row) => {
    if (row.sourceType === "backlink_audit" && row.reviewStatus !== "needs_data" && (row.vendorAction === "disavow" || row.vendorAction === "remove" || ["elevated_review", "moderate_review"].includes(row.heuristicReviewBand))) {
      const card = ensure(keyFor(row.targetUrl, row.anchor), { url: row.targetUrl || "", keyword: row.anchor || "" });
      addSignal(card, {
        type: "backlink_risk",
        source: "backlink_audit",
        priority: "P2",
        impact: 45,
        effort: 55,
        confidence: row.vendorAction ? 62 : 45,
        title: `Review backlink evidence ${row.sourceHost || row.sourceUrl || ""}`.trim(),
        reason: `Backlink audit observation: vendor action=${row.vendorAction || "not provided"}, raw toxic score=${display(row.rawToxicScore)}, local review band=${row.heuristicReviewBand || "needs_data"}; manual review is required.`,
        evidence: { sourceUrl: row.sourceUrl, targetUrl: row.targetUrl, vendorAction: row.vendorAction, rawToxicScore: row.rawToxicScore, heuristicReviewBand: row.heuristicReviewBand, derivationSource: row.derivationSource, evidenceClass: row.evidenceClass, importId: row.importId }
      });
    }
    if (row.sourceType === "ai_visibility" && row.actionReady === true && row.metadataComplete === true && (row.visibilityGap || row.citationGap)) {
      const card = ensure(keyFor("", row.prompt), { keyword: row.prompt || "" });
      addSignal(card, {
        type: "ai_visibility_gap",
        source: "ai_visibility",
        priority: "P2",
        impact: 48,
        effort: 45,
        confidence: 48,
        title: row.prompt || "AI visibility gap",
        reason: `Prompt-level experiment hypothesis from one complete imported observation: mentioned brand=${row.mentionedBrand === true ? "yes" : "no"}, model=${row.model || "unknown"}/${row.modelVersion || "unknown"}, competitors=${(row.competitorsMentioned || []).join(", ") || "none"}. This does not prove coverage, ranking or causality.`,
        evidence: { prompt: row.prompt, platform: row.platform, mentionedBrand: row.mentionedBrand, competitorsMentioned: row.competitorsMentioned, citationUrls: row.citationUrls, importId: row.importId }
      });
    }
  });

  evidence.tasks.forEach((task) => {
    if (task.status === "verified") return;
    const card = ensure(keyFor(task.url || task.targetUrl, task.keyword || task.title), {
      url: task.url || task.targetUrl || "",
      keyword: task.keyword || ""
    });
    addSignal(card, {
      type: "open_task",
      source: task.source || "task_queue",
      priority: task.priority || "P2",
      impact: Math.max(25, priorityScore(task.priority || "P2") - 10),
      effort: task.category === "internal_link" ? 25 : task.category === "core_web_vitals" ? 65 : 45,
      confidence: task.proof && task.proof.status === "provided" ? 75 : 55,
      title: task.title || task.keyword || "Open task",
      reason: `Open task: status=${task.status || "todo"}, proof=${task.proof && task.proof.status ? task.proof.status : "missing"}.`,
      evidence: { taskId: task.id, source: task.source, status: task.status, proofStatus: task.proof && task.proof.status, url: task.url, keyword: task.keyword }
    });
    if (task.priorityCeiling) card.priorityCeiling = stricterPriorityCeiling(card.priorityCeiling, task.priorityCeiling);
    if (task.automationPermission === "propose") card.automationPermission = "propose";
    if (task.outcomeEligible === false) card.outcomeEligible = false;
  });

  return Array.from(cards.values()).filter((card) => card.signals.length);
}

function createCard(key, seed = {}) {
  return {
    id: `impact_${hashText(key)}`,
    key,
    url: seed.url || "",
    keyword: seed.keyword || "",
    intent: seed.intent || "unknown",
    title: seed.keyword || seed.url || "SEO opportunity",
    signals: [],
    priorityCeiling: null,
    automationPermission: null,
    outcomeEligible: true,
    businessImpact: { status: "unavailable", reason: "No matching conversion/revenue row was imported for this opportunity." }
  };
}

function addSignal(card, signal) {
  const identity = signalIdentity(signal);
  if (card.signals.some((item) => signalIdentity(item) === identity)) return;
  card.signals.push({ ...signal, evidenceIdentity: identity });
  if (!card.title || card.title === "SEO opportunity") card.title = signal.title || card.title;
}

function signalIdentity(signal = {}) {
  const evidence = signal.evidence && typeof signal.evidence === "object" ? signal.evidence : {};
  return [
    signal.source || "unknown",
    signal.type || "unknown",
    evidence.rowEvidenceId || "",
    evidence.importId || evidence.snapshotId || evidence.taskId || "",
    evidence.sourceUrl || evidence.query || evidence.url || evidence.targetUrl || evidence.prompt || "",
    evidence.targetUrl || evidence.page || evidence.keyword || ""
  ].join("|").toLowerCase();
}

function dedupeEvidenceRows(rows = []) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = [row.rowEvidenceId || "", row.importId || "", row.sourceType || row.importKind || "", row.sourceUrl || row.prompt || row.keyword || "", row.targetUrl || row.url || ""].join("|").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function scoreCard(card) {
  const impactScore = weightedAverage(card.signals, "impact", "confidence");
  const effortScore = weightedAverage(card.signals, "effort", "confidence");
  const independentClasses = unique(card.signals.map((item) => item.source));
  const confidence = Math.min(95, Math.round(card.signals.reduce((sum, item) => sum + number(item.confidence), 0) / Math.max(1, card.signals.length) + Math.min(12, Math.max(0, independentClasses.length - 1) * 4)));
  const urgency = card.signals.some((item) => item.priority === "P0") ? 100 : Math.max(...card.signals.map((item) => priorityScore(item.priority)));
  const priorityScoreValue = Math.round(impactScore * 0.45 + (100 - effortScore) * 0.2 + confidence * 0.2 + urgency * 0.15);
  const scoredPriority = priorityFromScore(priorityScoreValue);
  const recommendedPriority = capPriority(scoredPriority, card.priorityCeiling);
  const mainSignals = card.signals.slice().sort((a, b) => priorityScore(b.priority) - priorityScore(a.priority) || number(b.impact) - number(a.impact));
  return {
    ...card,
    title: card.keyword || card.title || card.url || "SEO opportunity",
    signalCount: card.signals.length,
    signalTypes: unique(card.signals.map((item) => item.type)),
    sources: unique(card.signals.map((item) => item.source)),
    impactScore: Math.round(impactScore),
    effortScore: Math.round(effortScore),
    confidence,
    urgency,
    priorityScore: priorityScoreValue,
    recommendedPriority,
    priorityCeiling: card.priorityCeiling,
    automationPermission: card.automationPermission || "propose",
    outcomeEligible: card.outcomeEligible !== false,
    recommendedAction: recommendAction(mainSignals, card),
    reason: mainSignals.slice(0, 3).map((item) => item.reason).join(" "),
    proofNeeded: proofNeeded(mainSignals, card),
    evidence: mainSignals.slice(0, 8).map((item) => ({ type: item.type, source: item.source, priority: item.priority, title: item.title, evidence: item.evidence }))
  };
}

function buildImpactEffortTasks(cards, input = {}) {
  const now = new Date().toISOString();
  return cards
    .filter((card) => card.outcomeEligible !== false && (["P0", "P1"].includes(card.recommendedPriority) || card.priorityScore >= 65 && card.recommendedPriority !== "P2" && card.recommendedPriority !== "P3"))
    .slice(0, 30)
    .map((card, index) => ({
      id: `impact_effort_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "impact_effort",
      site: input.site || input.host || "",
      host: input.host || "",
      url: card.url || "",
      keyword: card.keyword || "",
      evidenceId: card.id,
      status: "todo",
      priority: card.recommendedPriority,
      priorityScore: card.priorityScore,
      category: "optimization_strategy",
      title: `Prioritize: ${card.title}`,
      why: card.reason,
      how: card.recommendedAction,
      evidence: card.evidence,
      verificationSteps: [
        "Open the Impact/Effort card and confirm all listed evidence rows exist.",
        "Complete the highest-impact recommended action for the URL or keyword.",
        "Attach proof from the relevant later snapshot: GSC, conversion, PageSpeed, crawl, Site Audit, SERP, backlink, or AI visibility import.",
        "Rebuild the Impact/Effort matrix and record only the observed evidence-state change; a score or issue-count change is not SEO improvement."
      ],
      proof: { required: true, status: "missing", note: "Verified requires a later evidence snapshot; this matrix does not self-verify outcomes." }
    }));
}

function stricterPriorityCeiling(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return priorityScore(left) <= priorityScore(right) ? left : right;
}

function capPriority(priority, ceiling) {
  if (!ceiling) return priority;
  return priorityScore(priority) > priorityScore(ceiling) ? ceiling : priority;
}

function summarizeCards(cards, evidence) {
  return {
    cards: cards.length,
    tasks: cards.filter((card) => ["P0", "P1"].includes(card.recommendedPriority) || card.priorityScore >= 65).length,
    priorityCounts: countBy(cards, "recommendedPriority"),
    sourceCounts: cards.reduce((acc, card) => {
      card.sources.forEach((source) => {
        acc[source] = (acc[source] || 0) + 1;
      });
      return acc;
    }, {}),
    businessImpactAvailable: cards.filter((card) => card.businessImpact && card.businessImpact.status === "available").length,
    evidenceRows: {
      traffic: evidence.trafficRows.length,
      keywordMatrix: evidence.matrixRows.length,
      conversions: evidence.conversionRows.length,
      pageSpeed: evidence.pageSpeedRows.length,
      siteIssues: evidence.siteIssues.length,
      internalLinks: evidence.internalLinkRecs.length,
      serp: evidence.serpRows.length,
      semrush: evidence.semrushRows.length,
      tasks: evidence.tasks.length
    }
  };
}

function recommendAction(signals, card) {
  const types = new Set(signals.map((item) => item.type));
  if (types.has("technical_seo")) return "Fix technical SEO blockers first, then rerun Site Audit and page audit before investing in content or links.";
  if (types.has("conversion_gap") && (types.has("ctr_prior_review") || types.has("ranking_observation"))) return "Investigate query intent, SERP shape and first-screen conversion evidence; any proposed visible change needs UX Guard plus separate apply/publish approval.";
  if (types.has("keyword_evidence_review") && types.has("internal_link")) return "Review page ownership and the cited source-sentence link candidate. Do not create, rewrite, or place a link until intent, duplicate coverage and UI placement are approved.";
  if (types.has("core_web_vitals")) return "Prioritize the failing CWV metric on this URL, then re-import PSI/CrUX evidence for the same device.";
  if (types.has("serp_format")) return "Review imported SERP-format evidence against the existing page. PAA, competitor angles and schema are separate applicability candidates, not default changes.";
  if (types.has("backlink_risk")) return "Manually review the backlink risk, document evidence, and only disavow after confirmation.";
  if (types.has("ai_visibility_gap")) return "Review the prompt-level experiment hypothesis against an existing relevant page; any visible change needs UX Guard and separate apply/publish approval, followed by the same documented sample.";
  if (card.url) return "Review the URL card, complete the strongest listed task, and rebuild the matrix with fresh evidence.";
  return "Review the keyword/prompt card and attach a target URL before execution.";
}

function proofNeeded(signals) {
  const sources = new Set(signals.map((item) => item.source));
  const out = [];
  if (sources.has("verified_gsc")) out.push("later GSC/Search Analytics row");
  if (sources.has("conversion_insights")) out.push("later GA4/product analytics row");
  if (sources.has("pagespeed_insights")) out.push("later PSI/CrUX snapshot");
  if (sources.has("site_audit")) out.push("later Site Audit/page audit");
  if (sources.has("internal_link_graph")) out.push("later crawl/internal-link graph");
  if (sources.has("serp_evidence")) out.push("updated imported SERP evidence");
  if (sources.has("backlink_audit")) out.push("manual backlink review or updated Backlink Audit");
  if (sources.has("ai_visibility")) out.push("updated AI visibility import");
  return out.length ? out : ["later evidence snapshot"];
}

function normalizeTrafficRows(snapshot) {
  if (!snapshot) return [];
  const rows = [];
  if (Array.isArray(snapshot.rows)) rows.push(...snapshot.rows);
  if (snapshot.scope && snapshot.scope.site && Array.isArray(snapshot.scope.site.topQueries)) rows.push(...snapshot.scope.site.topQueries);
  if (snapshot.scope && snapshot.scope.page && Array.isArray(snapshot.scope.page.topQueries)) rows.push(...snapshot.scope.page.topQueries);
  return rows.map((row) => ({
    query: String(row.query || row.keyword || "").trim(),
    page: String(row.page || row.url || "").trim(),
    clicks: numberOrBlank(row.clicks),
    impressions: numberOrBlank(row.impressions),
    ctr: row.ctr == null || row.ctr === "" ? "" : normalizeRate(row.ctr),
    position: numberOrBlank(row.position ?? row.avgPosition ?? row.avg_position),
    source: "verified_gsc"
  })).filter((row) => row.query);
}

function buildTrafficEvidenceInsights(snapshot, host) {
  return snapshot ? buildTrafficInsights(snapshot, { host, limit: 200 }).insights || [] : [];
}

function isActionableMatrixRow(row) {
  return ["page_ownership_review", "review_existing_page", "review_ranking_change", "new_page_proposal"].includes(row.action);
}

function keywordImpact(row) {
  return Math.min(60, 15 + Math.log10(number(row.volume) + 1) * 7 + (row.intent === "commercial" || row.intent === "transactional" ? 8 : 3) + (row.competitorLandingPage ? 5 : 0));
}

function matrixConfidence(row) {
  let score = 30;
  if (row.currentRank !== "" && row.currentRank != null) score += 10;
  if (row.myLandingPage) score += 10;
  if (row.intent && row.intent !== "unknown") score += 5;
  if (row.newPageGate && row.newPageGate.status === "pass") score += 5;
  return Math.min(60, score);
}

function pageSpeedEffort(row) {
  const opps = Array.isArray(row.opportunities) ? row.opportunities.length : 0;
  return Math.min(85, 40 + opps * 10);
}

function techEffort(issue) {
  const text = `${issue.category || ""} ${issue.title || ""}`.toLowerCase();
  if (/title|description|h1|canonical/.test(text)) return 25;
  if (/noindex|robots|status|404|redirect/.test(text)) return 40;
  if (/schema|structured/.test(text)) return 45;
  return 50;
}

function keyFor(url, keyword) {
  const normalizedUrl = normalizeUrl(url || "");
  const normalizedKeyword = normalizeKeyword(keyword || "");
  return normalizedUrl || normalizedKeyword || "";
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function filterTasks(tasks, host) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => !host || normalizeHost(task.host || task.site || task.url || "") === host || String(task.url || "").includes(host));
}

function latest(rows) {
  return Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrl(value) {
  return String(value || "").trim().replace(/#.*$/, "").replace(/\/$/, "").toLowerCase();
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeRate(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "";
  const parsed = Number(text.replace("%", ""));
  if (!Number.isFinite(parsed)) return "";
  return text.includes("%") || parsed > 1 ? parsed / 100 : parsed;
}

function number(value) {
  if (value === "" || value == null) return 0;
  if (typeof value === "string" && value.trim().endsWith("%")) return Number(value.replace("%", "")) / 100 || 0;
  const parsed = Number(String(value).replace(/[,\s$]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberOrBlank(value) {
  if (value === "" || value == null) return "";
  const parsed = Number(String(value).replace(/[,\s$]/g, "").replace("%", ""));
  if (!Number.isFinite(parsed)) return "";
  return String(value).trim().endsWith("%") ? parsed / 100 : parsed;
}

function safeRate(numerator, denominator) {
  return number(denominator) ? number(numerator) / number(denominator) : 0;
}

function expectedCtr(position) {
  const rank = Math.max(1, Math.round(number(position)));
  if (rank <= 1) return 0.28;
  if (rank === 2) return 0.16;
  if (rank === 3) return 0.11;
  if (rank === 4) return 0.08;
  if (rank === 5) return 0.06;
  if (rank <= 7) return 0.04;
  if (rank <= 10) return 0.025;
  if (rank <= 20) return 0.01;
  return 0.004;
}

function weightedAverage(rows, valueField, weightField) {
  const weighted = rows.reduce((acc, row) => {
    const value = number(row[valueField]);
    const weight = Math.max(1, number(row[weightField]));
    acc.sum += value * weight;
    acc.weight += weight;
    return acc;
  }, { sum: 0, weight: 0 });
  return weighted.weight ? weighted.sum / weighted.weight : 0;
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function priorityFromScore(score) {
  if (score >= 78) return "P0";
  if (score >= 62) return "P1";
  if (score >= 42) return "P2";
  return "P3";
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function formatPct(value) {
  return value === "" || value == null || !Number.isFinite(Number(value)) ? "—" : `${(Number(value) * 100).toFixed(1)}%`;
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
  buildImpactEffortMatrix
};

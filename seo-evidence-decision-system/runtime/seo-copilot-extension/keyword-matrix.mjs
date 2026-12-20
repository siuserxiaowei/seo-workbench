function buildKeywordMatrix(imports = [], options = {}) {
  const rowsByKeyword = new Map();
  collectImports(imports).forEach((item) => {
    const keyword = normalizeKeyword(item.keyword);
    if (!keyword) return;
    const row = rowsByKeyword.get(keyword) || createMatrixRow(keyword, options);
    mergeSourceRow(row, item);
    rowsByKeyword.set(keyword, row);
  });
  return Array.from(rowsByKeyword.values())
    .map((row) => finalizeMatrixRow(row, options))
    .sort((a, b) => b.priorityScore - a.priorityScore || numberValue(b.volume) - numberValue(a.volume) || a.keyword.localeCompare(b.keyword));
}

function buildTasksFromKeywordMatrix(matrix = [], options = {}) {
  const now = new Date().toISOString();
  return matrix
    .filter((row) => ["page_ownership_review", "review_existing_page", "review_ranking_change", "new_page_proposal"].includes(row.action))
    .map((row, index) => ({
      id: `keyword_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "keyword_matrix",
      site: options.site || row.site || "",
      host: options.host || row.host || "",
      url: row.myLandingPage || "",
      evidenceId: row.evidenceId || "",
      status: "todo",
      priority: "P2",
      priorityScore: Math.min(50, row.priorityScore),
      priorityCeiling: "P2",
      category: row.action === "new_page_proposal" || row.action === "page_ownership_review" ? "page_ownership" : row.action === "review_ranking_change" ? "ranking_change_review" : "existing_page_review",
      title: taskTitle(row),
      why: taskWhy(row),
      how: taskHow(row),
      owner: "",
      dueDate: "",
      keyword: row.keyword,
      intent: row.intent,
      volume: row.volume,
      kd: row.kd,
      action: row.action,
      evidenceClass: "local_heuristic",
      reviewStatus: "manual_review",
      automationPermission: "propose",
      allowNewPages: row.action === "new_page_proposal" && row.newPageGate && row.newPageGate.status === "pass",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      evidence: row.evidence,
      verificationSteps: taskVerification(row),
      proof: {
        required: true,
        status: "missing",
        note: "完成调查或提案后仍需重新跑关键词矩阵并附可比证据；任务完成不证明排名或流量改善。"
      }
    }));
}

function buildTasksFromImports(imports = [], options = {}) {
  const now = new Date().toISOString();
  return collectImports(imports).flatMap((row, index) => {
    if (row.sourceType === "backlink_audit" && row.reviewStatus !== "needs_data" && (row.vendorAction === "disavow" || row.vendorAction === "remove" || ["elevated_review", "moderate_review"].includes(row.heuristicReviewBand))) {
      return [buildBacklinkRiskTask(row, index, now, options)];
    }
    if (row.sourceType === "backlink_analytics" && row.opportunityType === "declared_competitor_link_candidate") {
      return [buildBacklinkOpportunityTask(row, index, now, options)];
    }
    if (row.sourceType === "ai_visibility" && row.actionReady === true && row.metadataComplete === true && (row.visibilityGap || row.citationGap)) {
      return [buildAiVisibilityTask(row, index, now, options)];
    }
    return [];
  });
}

function buildKeywordStructureMap(imports = [], options = {}) {
  const rows = collectImports(imports)
    .filter((row) => row.keyword)
    .map((row) => normalizeStructureKeywordRow(row, options));
  const byKeyword = new Map();
  rows.forEach((row) => {
    const key = normalizeKeyword(row.keyword);
    if (!key) return;
    const existing = byKeyword.get(key) || { ...row, sources: [], evidence: [], competitors: new Set(), competitorUrls: new Set(), myUrls: new Set() };
    existing.volume = maxNumeric(existing.volume, row.volume);
    if (existing.kd === "" && row.kd !== "") existing.kd = row.kd;
    if (existing.intent === "unknown" && row.intent !== "unknown") existing.intent = row.intent;
    if (row.group && !existing.group) existing.group = row.group;
    if (row.currentRank !== "") existing.currentRank = row.currentRank;
    if (row.competitorRank !== "") existing.competitorRank = row.competitorRank;
    if (row.myLandingPage) existing.myUrls.add(row.myLandingPage);
    if (row.competitorLandingPage) existing.competitorUrls.add(row.competitorLandingPage);
    if (row.competitor) existing.competitors.add(row.competitor);
    existing.sources.push(...row.sources);
    existing.evidence.push(...row.evidence);
    byKeyword.set(key, existing);
  });
  const keywordRows = Array.from(byKeyword.values()).map((row) => {
    const phrases = classifyKeywordPhrases(row.keyword);
    const modifiers = unique([...extractModifiers(row.keyword), ...phrases.modifiers]);
    return {
      keyword: normalizeKeyword(row.keyword),
      volume: row.volume,
      kd: row.kd,
      intent: row.intent,
      group: row.group,
      currentRank: row.currentRank,
      competitorRank: row.competitorRank,
      myLandingPages: Array.from(row.myUrls),
      competitorLandingPages: Array.from(row.competitorUrls),
      competitors: Array.from(row.competitors),
      modifiers,
      patterns: phrases.patterns,
      questionType: phrases.questionType,
      hasMyLandingPage: row.myUrls.size > 0,
      hasCompetitorLandingPage: row.competitorUrls.size > 0,
      sources: unique(row.sources),
      evidence: row.evidence
    };
  });
  const clusters = buildStructureClusters(keywordRows);
  const patterns = buildPatternRows(keywordRows);
  const missingLandingPagePatterns = patterns
    .filter((pattern) => pattern.missingLandingPages > 0 && pattern.competitorLandingPages > 0)
    .sort((a, b) => b.priorityScore - a.priorityScore || b.totalVolume - a.totalVolume);
  const tasks = buildKeywordStructureTasks(missingLandingPagePatterns, options);
  const snapshot = {
    id: `keyword_structure_${Date.now()}`,
    createdAt: options.generatedAt || new Date().toISOString(),
    site: options.site || "",
    host: options.host || "",
    importCount: imports.length,
    keywordCount: keywordRows.length,
    patternCount: patterns.length,
    clusterCount: clusters.length,
    missingLandingPagePatternCount: missingLandingPagePatterns.length,
    taskCount: tasks.length,
    keywordRows,
    patterns,
    clusters,
    missingLandingPagePatterns,
    tasks,
    summary: summarizeKeywordStructureMap(keywordRows, patterns, clusters, tasks),
    integrity: [
      "Keyword Structure Map uses imported keyword rows only; it does not scrape Google and does not invent volume, KD, rankings or competitor URLs.",
      "An unmapped owned URL is a page-ownership review signal, not authorization to create a page; allowNewPages defaults to false.",
      "Competitor coverage, volume, or a vendor difficulty score cannot independently create a content blocker or P0/P1 task.",
      "Tasks are propose-only P2 reviews and require later page, GSC or rank proof before they can be verified."
    ]
  };
  return snapshot;
}

function buildContentBriefsFromKeywordMatrix(matrix = [], options = {}) {
  const snapshotId = String(options.snapshotId || options.matrixSnapshotId || `standalone_${Date.now()}`);
  const policyRevision = String(options.policyRevision || "keyword_policy_v2");
  return matrix
    .filter((row) => row.myLandingPage && ["review_existing_page", "review_ranking_change"].includes(row.action) || ["page_ownership_review", "new_page_proposal"].includes(row.action))
    .map((row) => ({
      id: `brief_${slugify(options.host || row.host || options.site || row.site || "unknown_host")}_${slugify(row.keyword)}_${slugify(snapshotId)}_${slugify(policyRevision)}`,
      snapshotId,
      policyRevision,
      createdAt: options.generatedAt || new Date().toISOString(),
      site: options.site || row.site || "",
      host: options.host || row.host || "",
      locale: options.locale || row.locale || "unknown",
      keyword: row.keyword,
      intent: row.intent,
      targetUrl: row.myLandingPage || "",
      pageType: row.pageType || "generic",
      status: "manual_review",
      title: "",
      h1: "",
      outline: [],
      faq: [],
      faqStatus: "needs_visible_user_question_evidence_and_feature_eligibility",
      internalLinks: [],
      internalLinkStatus: "needs_source_sentence_and_ui_placement_review",
      schema: [],
      schemaStatus: "needs_page_role_eligibility_visible_content_and_validator_evidence",
      applicabilityCandidates: buildBriefApplicabilityCandidates(row),
      boundary: "This is an evidence review brief, not generated visible copy. Title, headings, FAQ, schema, and links remain unselected until page-role and evidence gates pass.",
      changeType: "visible_copy",
      automationPermission: "propose",
      allowNewPages: row.action === "new_page_proposal" && row.newPageGate && row.newPageGate.status === "pass",
      newPageGate: row.newPageGate || {
        status: "needs_data",
        missing: ["keywordAuthorization"],
        evidenceRefs: [],
        reason: "No per-keyword new-page authorization was evaluated."
      },
      lifecycleStatus: "current",
      supersededBy: "",
      supersededAt: "",
      uxGuardRequired: true,
      applyApprovalRequired: true,
      publishApprovalRequired: true,
      competitorEvidence: row.competitorLandingPage ? [{ competitor: row.competitor, url: row.competitorLandingPage, position: row.competitorRank }] : [],
      evidence: row.evidence
    }));
}

function buildKeywordStructureTasks(patterns = [], options = {}) {
  const now = new Date().toISOString();
  return patterns.slice(0, 12).map((pattern, index) => ({
    id: `keyword_structure_task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: "keyword_structure_map",
    site: options.site || "",
    host: options.host || "",
    status: "todo",
    priority: capKeywordPriority(pattern.priority),
    priorityScore: Math.min(50, pattern.priorityScore),
    priorityCeiling: "P2",
    category: "page_ownership",
    title: `Review page ownership for "${pattern.pattern}"`,
    why: `Imported vendor data shows ${pattern.keywordCount} keyword row(s), ${pattern.missingLandingPages} without an owned URL mapping, and ${pattern.competitorLandingPages} competitor URL(s). Total vendor volume: ${pattern.totalVolume || "unknown"}. This does not prove demand, page need, or a coverage defect.`,
    how: `Review examples: ${pattern.examples.slice(0, 5).join(", ")}. First map a suitable existing page and validate intent, locale, SERP shape, duplication risk, and product ownership. A new-page request is a separate, site-authorized workflow and is never implied by this structure map.`,
    keyword: pattern.pattern,
    evidenceClass: "local_heuristic",
    reviewStatus: "manual_review",
    automationPermission: "propose",
    allowNewPages: false,
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    evidence: pattern.evidence,
    verificationSteps: [
      "Classify intent and SERP shape using cited evidence; do not infer a page need from volume alone.",
      "Map the structure to the current URL inventory and review near-duplicate/topic ownership evidence.",
      "If an existing page owns it, record that mapping without prescribing visible changes.",
      "If no existing page fits, record that evidence gap. Do not turn this structure-map task into page creation; a separate site-authorized workflow must evaluate the full new-page gate."
    ],
    proof: { required: true, status: "missing", note: "Verified means the ownership review has evidence; it does not mean a page was created or SEO improved." }
  }));
}

function collectImports(imports) {
  return imports.flatMap((importItem) => {
    const kind = importItem.kind || "";
    return Array.isArray(importItem.rows) ? importItem.rows.map((row) => ({ ...row, importKind: kind, importId: importItem.id || "" })) : [];
  });
}

function createMatrixRow(keyword, options) {
  return {
    keyword,
    site: options.site || "",
    host: options.host || "",
    volume: "",
    kd: "",
    intent: "unknown",
    cpc: "",
    currentRank: "",
    previousRank: "",
    rankDelta: "",
    rankStatus: "",
    myLandingPage: "",
    competitor: "",
    competitorRank: "",
    competitorLandingPage: "",
    rejectedOwnedUrls: [],
    gapType: "",
    group: "",
    modifiers: [],
    allowNewPages: options.allowNewPages === true,
    sources: [],
    evidence: []
  };
}

function normalizeStructureKeywordRow(item, options) {
  const ownedCandidate = item.myUrl || item.url || "";
  const ownedUrl = normalizeOwnedUrl(ownedCandidate, options.host || options.site || "");
  return {
    keyword: item.keyword,
    volume: item.volume !== "" && item.volume != null ? item.volume : "",
    kd: item.kd !== "" && item.kd != null ? item.kd : "",
    intent: item.intent || "unknown",
    group: item.group || "",
    currentRank: item.position !== "" && item.position != null ? item.position : "",
    competitorRank: item.competitorPosition !== "" && item.competitorPosition != null ? item.competitorPosition : "",
    myLandingPage: ownedUrl,
    rejectedOwnedUrl: ownedCandidate && !ownedUrl ? ownedCandidate : "",
    competitor: item.competitor || "",
    competitorLandingPage: item.competitorUrl || "",
    sources: [item.sourceType || item.importKind || "semrush_import"],
    evidence: [{
      source: item.sourceType || item.importKind || "semrush_import",
      importId: item.importId || "",
      keyword: item.keyword,
      volume: item.volume,
      kd: item.kd,
      intent: item.intent || "unknown",
      myLandingPage: ownedUrl,
      rejectedOwnedUrl: ownedCandidate && !ownedUrl ? ownedCandidate : "",
      competitorLandingPage: item.competitorUrl || "",
      host: options.host || ""
    }]
  };
}

function mergeSourceRow(row, item) {
  row.sources.push(item.sourceType || item.importKind || "unknown");
  if (item.volume !== "" && item.volume != null) row.volume = maxNumeric(row.volume, item.volume);
  if (item.kd !== "" && item.kd != null) row.kd = row.kd === "" ? item.kd : row.kd;
  if (item.intent && item.intent !== "unknown") row.intent = item.intent;
  if (item.cpc !== "" && item.cpc != null) row.cpc = item.cpc;
  if (item.group) row.group = item.group;
  if (Array.isArray(item.modifiers)) row.modifiers = unique([...row.modifiers, ...item.modifiers]);
  if (item.landingPageSuggestion && !row.recommendedUrl) row.recommendedUrl = item.landingPageSuggestion;
  if (item.sourceType === "position_tracking") {
    row.currentRank = item.position;
    row.previousRank = item.previous;
    row.rankDelta = item.difference;
    row.rankStatus = item.status;
    if (item.url) {
      const ownedUrl = normalizeOwnedUrl(item.url, row.host || row.site);
      if (ownedUrl) row.myLandingPage = ownedUrl;
      else row.rejectedOwnedUrls.push(item.url);
    }
  }
  if (item.sourceType === "keyword_gap") {
    row.gapType = item.gapType;
    if (item.myUrl) {
      const ownedUrl = normalizeOwnedUrl(item.myUrl, row.host || row.site);
      if (ownedUrl) row.myLandingPage = ownedUrl;
      else row.rejectedOwnedUrls.push(item.myUrl);
    }
    row.competitor = item.competitor;
    row.competitorRank = item.competitorPosition;
    row.competitorLandingPage = item.competitorUrl;
  }
  row.evidence.push({
    source: item.sourceType || item.importKind || "semrush_import",
    importId: item.importId || "",
    keyword: row.keyword
  });
}

function finalizeMatrixRow(row, options = {}) {
  row.sources = unique(row.sources);
  row.rejectedOwnedUrls = unique(row.rejectedOwnedUrls || []);
  row.newPageGate = evaluateNewPageGate(row, options);
  row.action = decideAction(row, options);
  row.priorityScore = scoreOpportunity(row);
  row.priority = priorityFromScore(row.priorityScore);
  if (!row.recommendedUrl) row.recommendedUrl = null;
  return row;
}

function decideAction(row, options = {}) {
  if (!row.myLandingPage && (row.gapType === "missing" || row.competitorLandingPage || row.volume !== "")) {
    return row.newPageGate.status === "pass" ? "new_page_proposal" : "page_ownership_review";
  }
  if (row.rankStatus === "lost" || row.rankStatus === "down") return "review_ranking_change";
  if (row.gapType === "weak") return "review_existing_page";
  return "keep";
}

function evaluateNewPageGate(row, options = {}) {
  const host = normalizeHost(options.host || row.host || options.site || row.site || "");
  const locale = normalizeLocale(options.locale || row.locale || "");
  const evaluatedAt = validIsoDate(options.generatedAt) || new Date().toISOString();
  const match = resolveNewPageAuthorization(row.keyword, options.newPageAuthorizations);
  const authorization = match.authorization;
  const scope = authorization && authorization.scope && typeof authorization.scope === "object" ? authorization.scope : {};
  const approval = authorization && authorization.approval && typeof authorization.approval === "object" ? authorization.approval : {};
  const approvalScope = approval.scope && typeof approval.scope === "object" ? approval.scope : {};
  const refs = normalizeNewPageEvidenceRefs(authorization && authorization.evidenceRefs);
  const approvedAt = validIsoDate(approval.approvedAt);
  const expiresAt = validIsoDate(approval.expiresAt || authorization && authorization.expiresAt);
  const authorizationStatus = String(authorization && authorization.status || "").toLowerCase();
  const checks = {
    sitePermission: options.allowNewPages === true,
    uniqueKeywordAuthorization: match.matchCount === 1,
    activeAuthorization: authorizationStatus === "active",
    keywordScope: normalizeKeyword(scope.keyword) === normalizeKeyword(row.keyword),
    hostScope: Boolean(host) && normalizeHost(scope.host) === host,
    localeScope: Boolean(locale) && normalizeLocale(scope.locale) === locale,
    intentEvidence: refs.intent.length > 0 && !["", "inferred", "vendor_inferred"].includes(String(authorization && authorization.intentEvidenceSource || "").toLowerCase()),
    serpShapeEvidence: refs.serpShape.length > 0,
    ownershipEvidence: refs.pageOwnership.length > 0,
    duplicateEvidence: refs.duplicateCoverage.length > 0,
    businessEvidence: refs.businessValue.length > 0,
    proposalApproval: Boolean(approval.approvalId && approval.actor) && approval.permission === "propose_new_page",
    approvalScope: normalizeKeyword(approvalScope.keyword) === normalizeKeyword(row.keyword) && normalizeHost(approvalScope.host) === host && normalizeLocale(approvalScope.locale) === locale,
    approvalTime: Boolean(approvedAt) && Date.parse(approvedAt) <= Date.parse(evaluatedAt),
    approvalUnexpired: Boolean(expiresAt) && Date.parse(expiresAt) > Date.parse(evaluatedAt)
  };
  const missing = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  return {
    status: missing.length ? "needs_data" : "pass",
    checks,
    missing,
    ruleIds: ["rule_page_ownership_confidence", "rule_agent_permission_ladder"],
    evidenceRefs: unique(Object.values(refs).flat()),
    approvalRef: approval.approvalId || "",
    authorizationId: authorization && authorization.authorizationId || "",
    authorizationStatus: authorizationStatus || "missing",
    scope: { host: host || "unknown", keyword: row.keyword, locale: locale || "unknown" },
    evaluatedAt,
    confidence: missing.length ? "low" : "medium",
    automationPermission: "propose",
    priorityCeiling: "P2",
    reason: missing.length
      ? `New-page proposal is disabled until these gates pass: ${missing.join(", ")}.`
      : "A current per-keyword authorization, scoped evidence, and proposal approval passed; this authorizes a P2 proposal only, not creation, local application, or publication.",
    nextAction: missing.length
      ? "Attach one active authorization for this exact keyword, owned host, locale, evidence set, and unexpired propose_new_page approval."
      : "Review the empty proposal; any visible implementation still requires UX Guard plus independent apply and publish approvals."
  };
}

function scoreOpportunity(row) {
  const volume = Math.min(50, Math.log10(numberValue(row.volume) + 1) * 12);
  const gap = row.action === "page_ownership_review" || row.action === "new_page_proposal" ? 20 : row.action === "review_existing_page" ? 15 : row.action === "review_ranking_change" ? 15 : 5;
  const intent = row.intent === "commercial" || row.intent === "transactional" ? 15 : 8;
  const difficultyPenalty = Math.min(15, numberValue(row.kd) / 8);
  return Math.max(1, Math.round(volume + gap + intent - difficultyPenalty));
}

function priorityFromScore(score) {
  return score >= 35 ? "P2" : "P3";
}

function taskTitle(row) {
  if (row.action === "page_ownership_review") return `Review page ownership for "${row.keyword}"`;
  if (row.action === "new_page_proposal") return `Review a new-page proposal for "${row.keyword}"`;
  if (row.action === "review_ranking_change") return `Review ranking observation for "${row.keyword}"`;
  return `Review existing-page fit for "${row.keyword}"`;
}

function taskWhy(row) {
  if (row.action === "page_ownership_review" || row.action === "new_page_proposal") {
    return `Imported vendor data has no mapped owned page for this keyword. Competitor URL: ${row.competitorLandingPage || "unknown"}; vendor volume: ${row.volume || "unknown"}. This is a coverage hypothesis, not proof that a page should be created. ${row.newPageGate.reason}`;
  }
  if (row.action === "review_ranking_change") {
    return `Position Tracking reports this keyword as ${row.rankStatus}; current position ${row.currentRank || "missing"}, previous ${row.previousRank || "unknown"}. The two observations do not identify a cause or prescribe a rewrite.`;
  }
  return `A vendor gap row marks the owned page as weak. My rank: ${row.currentRank || row.gapType || "unknown"}; competitor rank: ${row.competitorRank || "unknown"}. Intent, page role, locale and user value still require review.`;
}

function taskHow(row) {
  const target = row.myLandingPage || "an approved existing page";
  return `Review ${target} for intent=${row.intent}. Validate page ownership, locale, SERP shape, user need and body-level duplication. Title, headings, FAQ, schema and internal links are separate applicability decisions; any visible change requires UX Guard and separate apply/publish approvals.`;
}

function taskVerification(row) {
  return [
    "Confirm the intent, locale, page role and approved owned-page mapping.",
    "Record whether FAQ, schema and internal links are applicable instead of adding them by default.",
    "For visible work, pass desktop/mobile UX and accessibility checks plus separate apply/publish approvals.",
    "After a declared follow-up window, compare segmented GSC or Position Tracking evidence and report only the supported outcome state.",
    row.competitorLandingPage ? `Compare against competitor URL: ${row.competitorLandingPage}` : "Attach SERP or competitor evidence if available."
  ];
}

function buildBriefApplicabilityCandidates(row) {
  return [
    { type: "title", status: "needs_data", reason: "Requires current snippet, query intent, duplicate-title set, page role, and a bounded hypothesis." },
    { type: "headings", status: "needs_data", reason: "Requires rendered heading/landmark evidence and accessibility review; no one-H1 rule is applied." },
    { type: "faq", status: "needs_data", reason: "Requires visible user-question evidence and a useful on-page answer; FAQ is not added for SEO shape alone." },
    { type: "schema", status: "needs_data", reason: "Requires page-role eligibility, visible-content match, current official feature guidance, and validator evidence." },
    { type: "internal_links", status: "needs_data", reason: "Requires a relevant source sentence, target fit, anchor diversity, and UI placement-cost review." },
    { type: "new_page", status: row.newPageGate ? row.newPageGate.status : "needs_data", reason: row.newPageGate ? row.newPageGate.reason : "No new-page gate was evaluated." }
  ];
}

function buildBacklinkRiskTask(row, index, now, options) {
  return {
    id: `backlink_risk_task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: "backlink_audit",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: row.targetUrl || "",
    evidenceId: row.importId || "",
    status: "todo",
    priority: "P2",
    priorityScore: row.vendorAction === "disavow" || row.heuristicReviewBand === "elevated_review" ? 65 : 50,
    category: "backlink_risk",
    title: `Review backlink evidence from ${row.sourceHost || row.sourceUrl}`,
    why: `Vendor action: ${row.vendorAction || "not provided"}. Raw toxic score: ${row.rawToxicScore ?? "unknown"}. Local review band: ${row.heuristicReviewBand || "needs_data"}. No threshold authorizes removal or disavow.`,
    how: `Inspect ${row.sourceUrl}. If it is spam or manipulative, document evidence, attempt removal when appropriate, and only then consider disavow.`,
    owner: "",
    dueDate: "",
    sourceUrl: row.sourceUrl,
    targetUrl: row.targetUrl,
    evidenceClass: row.evidenceClass || "local_heuristic",
    automationPermission: "propose",
    reviewStatus: "manual_review",
    evidence: [{ source: "backlink_audit", importId: row.importId || "", sourceUrl: row.sourceUrl, rawToxicScore: row.rawToxicScore, vendorAction: row.vendorAction, heuristicReviewBand: row.heuristicReviewBand, derivationSource: row.derivationSource }],
    verificationSteps: [
      "Open the source URL and verify whether the backlink still exists.",
      "Record why the link is safe, removable, or disavow-worthy.",
      "If disavowing, attach the exported disavow line and approval note.",
      "Re-import Backlink Audit after the next crawl to confirm status changed."
    ],
    proof: { required: true, status: "missing", note: "Verified requires source URL check, removal proof, or disavow evidence." }
  };
}

function buildBacklinkOpportunityTask(row, index, now, options) {
  return {
    id: `backlink_opportunity_task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: "backlink_analytics",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: row.targetUrl || "",
    evidenceId: row.importId || "",
    status: "todo",
    priority: numberValue(row.authority) >= 50 ? "P2" : "P3",
    priorityScore: Math.min(65, 25 + numberValue(row.authority)),
    category: "backlink_opportunity",
    title: `Review declared-competitor link candidate from ${row.sourceHost || row.sourceUrl}`,
    why: `A referring page links to a site-declared competitor target. This is a contextual candidate, not a proven opportunity. Metric: ${row.metricName || "unknown"}=${row.authority ?? "unknown"} (${row.metricProvider || "provider unknown"}). Anchor: ${row.anchor || "unknown"}.`,
    how: `Review ${row.sourceUrl}, verify the citation context and relevance, and only then decide whether an outreach proposal is appropriate.`,
    owner: "",
    dueDate: "",
    sourceUrl: row.sourceUrl,
    targetUrl: row.targetUrl,
    evidenceClass: "vendor_claim",
    automationPermission: "propose",
    reviewStatus: "manual_review",
    evidence: [{ source: "backlink_analytics", importId: row.importId || "", sourceUrl: row.sourceUrl, targetUrl: row.targetUrl, authorityMetric: row.authorityMetric, competitorStatus: row.competitorStatus, opportunityDerivationSource: row.opportunityDerivationSource }],
    verificationSteps: [
      "Open the source page and confirm the competitor citation context.",
      "Map the best owned target page or create a content brief if no page exists.",
      "Log outreach, placement, or rejection proof.",
      "Re-import Backlink Analytics to confirm new/lost status."
    ],
    proof: { required: true, status: "missing", note: "Verified requires outreach result, live backlink proof, or documented rejection." }
  };
}

function buildAiVisibilityTask(row, index, now, options) {
  return {
    id: `ai_visibility_task_${Date.now()}_${index}`,
    createdAt: now,
    updatedAt: now,
    source: "ai_visibility",
    site: options.site || row.site || "",
    host: options.host || row.host || "",
    url: "",
    evidenceId: row.importId || "",
    status: "todo",
    priority: "P2",
    priorityScore: row.visibilityGap ? 58 : 48,
    category: "ai_visibility",
    title: row.visibilityGap ? `Review AI mention hypothesis: ${row.prompt}` : `Review AI citation hypothesis: ${row.prompt}`,
    why: row.visibilityGap
      ? `The AI answer did not mention the brand. Competitors mentioned: ${(row.competitorsMentioned || []).join(", ") || "none"}.`
      : "The brand was mentioned, but owned citations were missing or weak.",
    how: "Review the prompt-level hypothesis against an existing relevant page. Any visible change requires UX Guard and separate apply/publish approvals; repeat the same documented model/version/locale sample afterward.",
    evidenceClass: "experiment_hypothesis",
    hypothesisStatus: "awaiting_followup",
    automationPermission: "propose",
    uxGuardRequired: true,
    applyApprovalRequired: true,
    publishApprovalRequired: true,
    allowNewPages: false,
    successBoundary: "A later mention or citation is an observed prompt-sample change only and does not prove ranking, universal AI coverage or causality.",
    owner: "",
    dueDate: "",
    prompt: row.prompt,
    evidence: [{ source: "ai_visibility", importId: row.importId || "", prompt: row.prompt, platform: row.platform, mentionedBrand: row.mentionedBrand, citations: row.citationUrls }],
    verificationSteps: [
      "Review the existing-page fit and preserve the complete baseline observation.",
      "Require UX Guard and explicit apply/publish approvals for any visible change.",
      "Repeat the same model/version/locale/region prompt sample and preserve the complete answer.",
      "Report only an observed sample change unless a valid control supports a causal estimate."
    ],
    proof: { required: true, status: "missing", note: "Verified requires a later AI Visibility observation or content evidence." }
  };
}

function capKeywordPriority(priority) {
  return priority === "P3" ? "P3" : "P2";
}

function normalizeKeyword(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function slugify(value) {
  return normalizeKeyword(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "keyword";
}

function normalizeOwnedUrl(value, ownedHost) {
  const raw = String(value || "").trim();
  const host = normalizeHost(ownedHost);
  if (!raw || !host) return "";
  try {
    const parsed = new URL(raw, `https://${host}`);
    return normalizeHost(parsed.hostname) === host ? parsed.href : "";
  } catch (_error) {
    return "";
  }
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "").replace(/:\d+$/, "");
}

function normalizeLocale(value) {
  return String(value || "").trim().toLowerCase().replace(/_/g, "-");
}

function validIsoDate(value) {
  const text = String(value || "").trim();
  return text && Number.isFinite(Date.parse(text)) ? new Date(text).toISOString() : "";
}

function resolveNewPageAuthorization(keyword, entries) {
  const matches = (Array.isArray(entries) ? entries : []).filter((entry) => entry && normalizeKeyword(entry.keyword || entry.scope && entry.scope.keyword) === normalizeKeyword(keyword));
  return { matchCount: matches.length, authorization: matches.length === 1 ? matches[0] : null };
}

function normalizeNewPageEvidenceRefs(value) {
  const source = value && typeof value === "object" ? value : {};
  const list = (key) => unique(Array.isArray(source[key]) ? source[key].map((item) => String(item || "").trim()) : []);
  return {
    intent: list("intent"),
    serpShape: list("serpShape"),
    pageOwnership: list("pageOwnership"),
    duplicateCoverage: list("duplicateCoverage"),
    businessValue: list("businessValue")
  };
}

function extractModifiers(keyword) {
  const stop = new Set(["a", "an", "and", "are", "best", "for", "how", "in", "is", "near", "of", "or", "the", "to", "vs", "what", "with"]);
  return normalizeKeyword(keyword)
    .split(" ")
    .filter((word) => word.length > 2 && !stop.has(word))
    .slice(0, 8);
}

function classifyKeywordPhrases(keyword) {
  const text = normalizeKeyword(keyword);
  const tokens = text.split(" ").filter(Boolean);
  const patterns = new Set();
  const modifiers = new Set();
  const addIf = (condition, pattern, modifier) => {
    if (!condition) return;
    patterns.add(pattern);
    if (modifier) modifiers.add(modifier);
  };
  addIf(/\balternative(s)?\b/.test(text), "alternative", "alternative");
  addIf(/\bvs\b|versus|compare|comparison/.test(text), "comparison", "comparison");
  addIf(/\bbest\b|top\b/.test(text), "best/top", "best");
  addIf(/\bfree\b/.test(text), "free", "free");
  addIf(/\bapp(s)?\b/.test(text), "app", "app");
  addIf(/\bchat\b|chatbot|bot\b/.test(text), "chat", "chat");
  addIf(/\broleplay\b|role play\b|rp\b/.test(text), "roleplay", "roleplay");
  addIf(/\bai\b|artificial intelligence\b/.test(text), "ai", "ai");
  addIf(/\bslow burn\b/.test(text), "slow burn", "slow burn");
  addIf(/\bstory driven\b|story-driven|story\b/.test(text), "story driven", "story driven");
  addIf(/\bcharacter\b|oc\b/.test(text), "character/oc", "character");
  addIf(/\bromance\b|dating\b|girlfriend\b|boyfriend\b/.test(text), "romance", "romance");
  addIf(/\banime\b|manga\b/.test(text), "anime/manga", "anime");
  addIf(/\bnsfw\b|spicy\b/.test(text), "adult/spicy", "spicy");
  const questionType = /^\s*(what|why|how|who|when|where|can|does|is|are)\b/.test(text)
    ? text.split(" ")[0]
    : /\?$/.test(keyword) ? "question" : "";
  if (questionType) patterns.add("question");
  extractNgrams(tokens, 2).forEach((gram) => {
    if (isUsefulPattern(gram)) patterns.add(gram);
  });
  if (!patterns.size && tokens.length) patterns.add(tokens.slice(-2).join(" "));
  return {
    patterns: Array.from(patterns),
    modifiers: Array.from(modifiers),
    questionType
  };
}

function buildPatternRows(keywordRows) {
  const map = new Map();
  keywordRows.forEach((row) => {
    row.patterns.forEach((pattern) => {
      const existing = map.get(pattern) || {
        pattern,
        keywordCount: 0,
        totalVolume: 0,
        avgKd: 0,
        kdCount: 0,
        intents: {},
        examples: [],
        missingLandingPages: 0,
        ownedLandingPages: 0,
        competitorLandingPages: 0,
        competitors: new Set(),
        sources: new Set(),
        evidence: []
      };
      existing.keywordCount += 1;
      existing.totalVolume += numberValue(row.volume);
      if (row.kd !== "") {
        existing.avgKd += numberValue(row.kd);
        existing.kdCount += 1;
      }
      existing.intents[row.intent || "unknown"] = (existing.intents[row.intent || "unknown"] || 0) + 1;
      if (!row.hasMyLandingPage) existing.missingLandingPages += 1;
      if (row.hasMyLandingPage) existing.ownedLandingPages += row.myLandingPages.length || 1;
      if (row.hasCompetitorLandingPage) existing.competitorLandingPages += row.competitorLandingPages.length || 1;
      row.competitors.forEach((item) => existing.competitors.add(item));
      row.sources.forEach((item) => existing.sources.add(item));
      existing.examples.push(row.keyword);
      existing.evidence.push(...row.evidence);
      map.set(pattern, existing);
    });
  });
  return Array.from(map.values())
    .map((row) => {
      const avgKd = row.kdCount ? Math.round((row.avgKd / row.kdCount) * 10) / 10 : "";
      const primaryIntent = Object.entries(row.intents).sort((a, b) => b[1] - a[1])[0]?.[0] || "unknown";
      const priorityScore = scoreStructurePattern({ ...row, avgKd, primaryIntent });
      return {
        pattern: row.pattern,
        keywordCount: row.keywordCount,
        totalVolume: row.totalVolume,
        avgKd,
        primaryIntent,
        intents: row.intents,
        examples: unique(row.examples).slice(0, 8),
        missingLandingPages: row.missingLandingPages,
        ownedLandingPages: row.ownedLandingPages,
        competitorLandingPages: row.competitorLandingPages,
        competitors: Array.from(row.competitors),
        sources: Array.from(row.sources),
        priorityScore,
        priority: priorityFromScore(priorityScore),
        recommendation: structureRecommendation(row),
        recommendationStatus: "manual_review",
        automationPermission: "propose",
        allowNewPages: false,
        evidence: row.evidence.slice(0, 20)
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore || b.totalVolume - a.totalVolume || b.keywordCount - a.keywordCount);
}

function buildStructureClusters(keywordRows) {
  const clusterMap = new Map();
  keywordRows.forEach((row) => {
    const key = row.group || row.patterns.find((pattern) => ["alternative", "comparison", "best/top", "question", "roleplay", "chat", "character/oc", "romance"].includes(pattern)) || row.intent || "uncategorized";
    const cluster = clusterMap.get(key) || { cluster: key, keywordCount: 0, totalVolume: 0, missingLandingPages: 0, examples: [], patterns: new Set(), intents: {}, sources: new Set() };
    cluster.keywordCount += 1;
    cluster.totalVolume += numberValue(row.volume);
    if (!row.hasMyLandingPage) cluster.missingLandingPages += 1;
    cluster.examples.push(row.keyword);
    row.patterns.forEach((pattern) => cluster.patterns.add(pattern));
    row.sources.forEach((source) => cluster.sources.add(source));
    cluster.intents[row.intent || "unknown"] = (cluster.intents[row.intent || "unknown"] || 0) + 1;
    clusterMap.set(key, cluster);
  });
  return Array.from(clusterMap.values()).map((row) => ({
    cluster: row.cluster,
    keywordCount: row.keywordCount,
    totalVolume: row.totalVolume,
    missingLandingPages: row.missingLandingPages,
    examples: unique(row.examples).slice(0, 8),
    patterns: Array.from(row.patterns).slice(0, 10),
    intents: row.intents,
    sources: Array.from(row.sources),
    priority: row.missingLandingPages ? "P2" : "P3",
    priorityCeiling: "P2",
    reviewStatus: row.missingLandingPages ? "manual_review" : "monitor",
    automationPermission: "propose",
    allowNewPages: false
  })).sort((a, b) => b.totalVolume - a.totalVolume || b.keywordCount - a.keywordCount);
}

function summarizeKeywordStructureMap(keywordRows, patterns, clusters, tasks) {
  return {
    keywords: keywordRows.length,
    patterns: patterns.length,
    clusters: clusters.length,
    missingLandingPagePatterns: patterns.filter((row) => row.missingLandingPages > 0).length,
    competitorCoveredPatterns: patterns.filter((row) => row.competitorLandingPages > 0).length,
    totalVolume: keywordRows.reduce((sum, row) => sum + numberValue(row.volume), 0),
    taskCount: tasks.length,
    topPatterns: patterns.slice(0, 5).map((row) => ({ pattern: row.pattern, keywordCount: row.keywordCount, totalVolume: row.totalVolume, priority: row.priority })),
    intentCounts: keywordRows.reduce((acc, row) => {
      acc[row.intent || "unknown"] = (acc[row.intent || "unknown"] || 0) + 1;
      return acc;
    }, {}),
    sourceCounts: keywordRows.reduce((acc, row) => {
      row.sources.forEach((source) => {
        acc[source] = (acc[source] || 0) + 1;
      });
      return acc;
    }, {})
  };
}

function scoreStructurePattern(row) {
  const volumeScore = Math.min(35, Math.log10(numberValue(row.totalVolume) + 1) * 9);
  const coverageScore = row.missingLandingPages > 0 ? 25 : 5;
  const competitorScore = row.competitorLandingPages > 0 ? 20 : 0;
  const intentScore = ["commercial", "transactional"].includes(row.primaryIntent) ? 12 : 7;
  const repeatScore = Math.min(12, row.keywordCount * 2);
  const kdPenalty = row.avgKd === "" ? 0 : Math.min(14, numberValue(row.avgKd) / 7);
  return Math.max(1, Math.round(volumeScore + coverageScore + competitorScore + intentScore + repeatScore - kdPenalty));
}

function structureRecommendation(row) {
  if (row.missingLandingPages > 0 && row.competitorLandingPages > 0) return "review_page_ownership_with_competitor_evidence";
  if (row.missingLandingPages > 0) return "review_existing_page_ownership";
  if (row.ownedLandingPages > 1) return "review_multi_intent_and_duplicate_candidates";
  return "monitor";
}

function extractNgrams(tokens, size) {
  const grams = [];
  for (let index = 0; index <= tokens.length - size; index += 1) {
    grams.push(tokens.slice(index, index + size).join(" "));
  }
  return grams;
}

function isUsefulPattern(gram) {
  if (!gram || gram.length < 5) return false;
  const stop = new Set(["ai roleplay", "roleplay chat", "ai chat"]);
  if (stop.has(gram)) return true;
  return /\b(alternative|best|free|app|chat|roleplay|character|story|slow|burn|romance|anime|oc|prompt|generator|companion)\b/.test(gram);
}

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function maxNumeric(left, right) {
  if (left === "" || left == null) return right;
  return Math.max(numberValue(left), numberValue(right));
}

export {
  buildContentBriefsFromKeywordMatrix,
  buildKeywordMatrix,
  buildKeywordStructureMap,
  buildKeywordStructureTasks,
  buildTasksFromImports,
  buildTasksFromKeywordMatrix
};

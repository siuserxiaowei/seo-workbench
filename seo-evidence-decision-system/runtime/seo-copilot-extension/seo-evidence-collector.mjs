import { crawlSite } from "./site-crawler.mjs";
import { parseUrlInspectionCsv } from "./url-inspection.mjs";
import { parsePageSpeedInput } from "./pagespeed-insights.mjs";
import { parseLogAnalysisCsv } from "./log-analysis.mjs";

const CRAWL_COLUMNS = [
  "url",
  "status_code",
  "title",
  "title_length",
  "meta_description",
  "canonical",
  "h1_count",
  "hreflang_count",
  "schema_types",
  "html_size",
  "word_count",
  "inlinks",
  "outlinks",
  "fetch_state",
  "word_count_method",
  "content_language",
  "invalid_schema_count",
  "crawl_error",
  "final_url",
  "requested_url",
  "redirect_count",
  "render_capture_state",
  "render_comparison",
  "rendered_dom_hash",
  "rendered_title",
  "rendered_meta_description",
  "rendered_canonical",
  "rendered_robots",
  "rendered_h1_count",
  "rendered_word_count",
  "rendered_link_count",
  "rendered_schema_types",
  "rendered_invalid_schema_count",
  "rendered_content_fingerprint",
  "render_failure_code",
  "render_requested",
  "render_final_url",
  "render_browser_name",
  "render_browser_version",
  "render_started_at",
  "render_completed_at",
  "raw_html_hash",
  "render_changed_fields",
  "render_failure_reason",
  "rendered_title_evidence_state",
  "rendered_meta_description_evidence_state",
  "rendered_canonical_evidence_state",
  "rendered_robots_evidence_state",
  "rendered_h1_count_evidence_state",
  "rendered_word_count_evidence_state",
  "rendered_link_count_evidence_state",
  "rendered_schema_types_evidence_state",
  "rendered_invalid_schema_count_evidence_state",
  "rendered_content_fingerprint_evidence_state"
];

const GSC_COLUMNS = [
  "url",
  "index_state",
  "not_indexed_reason",
  "duplicate_google_selected_canonical",
  "crawled_not_indexed",
  "not_found_404",
  "soft_404",
  "hreflang_issue",
  "sitemap_discovered_count",
  "user_canonical",
  "google_canonical",
  "last_crawl"
];

const PERFORMANCE_COLUMNS = [
  "url",
  "strategy",
  "source",
  "performance_score",
  "lcp_ms",
  "inp_ms",
  "cls",
  "fcp_ms",
  "ttfb_ms",
  "cwv_verdict",
  "lab_verdict",
  "primary_metric_source",
  "field_source"
];

const LOG_COLUMNS = [
  "url",
  "googlebot_hits",
  "googlebot_large_html_hits",
  "api_hits",
  "main_hits",
  "abnormal_locale_hits",
  "duplicate_url_hits",
  "googlebot_4xx_hits",
  "googlebot_5xx_hits",
  "googlebot_redirect_hits",
  "max_html_bytes",
  "sample_user_agent"
];

const COMPONENT_AUDIT_COLUMNS = [
  "priority",
  "component",
  "issue",
  "status",
  "url",
  "evidence_source",
  "observed",
  "impact",
  "recommended_action",
  "check_scope",
  "acceptance_criteria",
  "validation_method",
  "confidence",
  "decision_state",
  "evidence_class",
  "rule_id",
  "page_type_status",
  "demand_evidence_status",
  "schema_applicability_status",
  "automation_permission"
];

async function collectSeoEvidence(input = {}, deps = {}) {
  const now = input.collectedAt || new Date().toISOString();
  const host = normalizeHost(input.host || input.site || input.startUrl || input.url || "");
  const crawlEvidence = input.skipCrawl ? emptyCrawlEvidence(host) : await buildCrawlEvidence(input, deps);
  const gscEvidence = buildGscEvidence(input.gscCsv || input.urlInspectionCsv || "", { ...input, host, collectedAt: now });
  const performanceEvidence = buildPerformanceEvidence(input.performanceData || input.pageSpeedData || "", { ...input, host, collectedAt: now });
  const logEvidence = buildLogEvidence(input.logCsv || input.logsCsv || "", { ...input, host, collectedAt: now });
  const componentAudit = buildSeoComponentAudit({
    crawlEvidence,
    gscEvidence,
    performanceEvidence,
    logEvidence,
    input: { ...input, host, collectedAt: now }
  });
  return {
    ok: true,
    id: input.id || `seo_evidence_${Date.now()}`,
    collectedAt: now,
    site: String(input.site || host || ""),
    host,
    evidence: {
      crawl: crawlEvidence,
      gsc: gscEvidence,
      performance: performanceEvidence,
      logs: logEvidence,
      componentAudit
    },
    csv: {
      crawl: toCsv(crawlEvidence.rows, CRAWL_COLUMNS),
      gsc: toCsv(gscEvidence.rows, GSC_COLUMNS),
      performance: toCsv(performanceEvidence.rows, PERFORMANCE_COLUMNS),
      logs: toCsv(logEvidence.rows, LOG_COLUMNS),
      componentAudit: toCsv(componentAudit.rows, COMPONENT_AUDIT_COLUMNS)
    },
    summary: buildEvidenceSummary({ crawlEvidence, gscEvidence, performanceEvidence, logEvidence, componentAudit }),
    integrity: [
      "Crawl evidence is from live public crawl results or explicit URL inputs; blocked/error pages remain evidence rows.",
      "GSC evidence is imported from user-provided exports or URL Inspection CSV, not inferred from public HTML.",
      "Performance evidence is imported from PageSpeed Insights, CrUX, Lighthouse, or equivalent exported data.",
      "Log evidence is imported from server/CDN logs and only treats rows as Googlebot when the user-agent/bot field says so.",
      "Missing evidence stays unavailable; this collector does not fabricate rankings, indexation, field metrics, or bot hits."
      ,"Rendered evidence comes from the recorded local browser and version, not Google's Web Rendering Service. A local raw/rendered delta does not prove an indexing defect, ranking impact, or traffic outcome."
    ]
  };
}

function buildSeoComponentAudit({ crawlEvidence, gscEvidence, performanceEvidence, logEvidence, input = {} } = {}) {
  const rows = [];
  rows.push(...auditTagCoverage(crawlEvidence, input));
  rows.push(...auditHomepageRedirect(crawlEvidence, input));
  rows.push(...auditIndexationAndUniqueness(crawlEvidence, gscEvidence, input));
  rows.push(...auditOrphanAndInternalLinks(crawlEvidence, input));
  rows.push(...auditSitemapQuality(crawlEvidence, gscEvidence, input));
  rows.push(...auditRobotsAndWastefulCrawl(logEvidence, input));
  rows.push(...auditBrokenLinks(crawlEvidence, gscEvidence, logEvidence));
  rows.push(...auditContentAndSchema(crawlEvidence, input));
  rows.push(...auditInternationalSeo(crawlEvidence, gscEvidence, logEvidence, input));
  rows.push(...auditPerformanceCoverage(performanceEvidence, input));
  const normalizedRows = rows.map((row) => normalizeComponentAuditRow(row));
  return {
    status: "available",
    rowCount: normalizedRows.length,
    rows: normalizedRows.sort((a, b) => priorityScore(a.priority) - priorityScore(b.priority) || a.component.localeCompare(b.component) || a.issue.localeCompare(b.issue)),
    summary: {
      rows: normalizedRows.length,
      p0: normalizedRows.filter((row) => row.priority === "P0").length,
      p1: normalizedRows.filter((row) => row.priority === "P1").length,
      p2: normalizedRows.filter((row) => row.priority === "P2").length,
      needsEvidence: normalizedRows.filter((row) => row.status === "needs_evidence").length,
      needsData: normalizedRows.filter((row) => row.decision_state === "needs_data").length,
      manualReview: normalizedRows.filter((row) => row.decision_state === "manual_review").length,
      fail: normalizedRows.filter((row) => row.status === "fail").length,
      warning: normalizedRows.filter((row) => row.status === "warning").length,
      pass: normalizedRows.filter((row) => row.status === "pass").length
    },
    requiredShape: [
      "priority",
      "issue",
      "observed evidence",
      "impact",
      "recommended action",
      "check scope",
      "acceptance criteria",
      "validation method"
    ],
    sourceBenchmark: "website-seo-issues-brief.docx style: core conclusion plus issue detail with phenomenon, impact, recommendation, scope and acceptance criteria."
  };
}

function auditTagCoverage(crawlEvidence = {}, input = {}) {
  const rows = [];
  const tagSignals = normalizeStringList(input.googleTagIds || input.tagIds || []);
  const tagCoverageRows = Array.isArray(input.tagCoverageRows) ? input.tagCoverageRows : [];
  if (!tagSignals.length && !tagCoverageRows.length) {
    rows.push(componentRow({
      priority: "P2",
      component: "tracking",
      issue: "Google Tag coverage is not proven across core templates",
      status: "needs_evidence",
      decision_state: "needs_data",
      observed: "No Tag Assistant, GA4 DebugView, GTM container, source-code, or tag coverage export was provided.",
      impact: "Traffic, conversion, ad learning and SEO performance decisions may be based on incomplete data.",
      recommended_action: "Export tag coverage for homepage, locale homepages, pricing, solution/tool, blog, list/detail, signup, payment and conversion completion pages.",
      check_scope: "homepage; locale homepages; product/tool pages; list/detail pages; signup/payment/conversion paths",
      acceptance_criteria: "Every core template fires the same expected Google tag/container and required conversion events.",
      validation_method: "Tag Assistant, GA4 DebugView, browser source/network inspection, or GTM/GA4 event export.",
      confidence: "missing",
      evidence_class: "local_heuristic",
      automation_permission: "read"
    }));
    return rows;
  }
  if (!tagCoverageRows.length) {
    rows.push(componentRow({
      priority: "P2",
      component: "tracking",
      issue: "Google Tag identifiers are known but template coverage is unproven",
      status: "needs_evidence",
      decision_state: "needs_data",
      observed: `${tagSignals.length} tag/container identifier(s) were provided, but no page-level firing evidence was supplied.`,
      impact: "A configured identifier does not prove that all required templates and conversion paths load or fire it.",
      recommended_action: "Collect page-level Tag Assistant, GA4 DebugView, browser network, or GTM/GA4 export evidence across core templates.",
      check_scope: "homepage; locale homepages; product/tool pages; list/detail pages; signup/payment/conversion paths",
      acceptance_criteria: "Every required template has direct page-level evidence for the expected tag/container and key events.",
      validation_method: "Tag Assistant, GA4 DebugView, browser source/network inspection, or GTM/GA4 event export.",
      confidence: "partial",
      evidence_class: "local_heuristic",
      automation_permission: "read"
    }));
    return rows;
  }
  const interpretedRows = tagCoverageRows.map((row) => ({ row, observed: triStateBoolean(firstPresent(row.hasTag, row.tagDetected, row.fires)) }));
  const missing = interpretedRows.filter((item) => item.observed === false).map((item) => item.row);
  const unknown = interpretedRows.filter((item) => item.observed === null).map((item) => item.row);
  const decisionState = missing.length ? "action_required" : unknown.length ? "needs_data" : "pass";
  rows.push(componentRow({
    priority: missing.length ? "P1" : unknown.length ? "P2" : "P3",
    component: "tracking",
    issue: missing.length ? "Google Tag missing on one or more core pages" : "Google Tag coverage evidence provided",
    status: missing.length ? "fail" : unknown.length ? "needs_evidence" : "pass",
    decision_state: decisionState,
    url: missing[0] && missing[0].url || "",
    observed: missing.length ? `${missing.length} provided tag coverage row(s) explicitly did not show the expected tag; ${unknown.length} row(s) remain unknown.` : unknown.length ? `${unknown.length} provided tag coverage row(s) had blank or unrecognized values; absence is not observed.` : `${tagCoverageRows.length || tagSignals.length} tag coverage signal(s) explicitly showed the expected tag.`,
    impact: "Analytics, conversion attribution and paid-learning data can be incomplete when template coverage is uneven.",
    recommended_action: "Inject Google Tag/GTM from the shared layout layer and re-test all language and conversion templates.",
    check_scope: "all public language and conversion templates",
    acceptance_criteria: "No core URL is missing the expected tag/container; key events appear in GA4 DebugView or Tag Assistant.",
    validation_method: "Imported tag coverage export, Tag Assistant, GA4 DebugView, or browser network evidence.",
    confidence: decisionState === "pass" || missing.length ? "verified" : "missing",
    evidence_class: "local_heuristic",
    automation_permission: "propose"
  }));
  return rows;
}

function auditHomepageRedirect(crawlEvidence = {}, input = {}) {
  const home = findHomeRow(crawlEvidence.rows || [], input);
  if (!home) {
    return [componentRow({
      priority: "P1",
      component: "homepage",
      issue: "Homepage status and redirect behavior not proven",
      status: "needs_evidence",
      observed: "No crawl row for the root homepage was available.",
      impact: "The main domain may not reliably carry brand, product, internal-link and SEO landing-page signals.",
      recommended_action: "Crawl the exact root URL with redirects recorded and compare raw status, final URL, canonical and rendered content.",
      check_scope: "root domain homepage and each locale homepage",
      acceptance_criteria: "Root homepage returns 200 with crawlable landing-page content or has an explicitly documented, SEO-safe locale strategy.",
      validation_method: "Crawler status chain, curl -I, browser fetch, and canonical/hreflang evidence.",
      confidence: "missing"
    })];
  }
  const status = Number(home.status_code);
  const statusKnown = numericEvidence(home.status_code);
  const redirected = status >= 300 && status < 400
    || Number(home.redirect_count || 0) > 0
    || Boolean(home.final_url && home.requested_url && normalizeUrl(home.final_url) !== normalizeUrl(home.requested_url));
  const approvedStrategy = Boolean(input.homepageRedirectApproved || input.localeRedirectStrategyApproved);
  const redirectRisk = redirected && !approvedStrategy;
  return [componentRow({
    priority: redirectRisk ? "P2" : statusKnown && status === 200 || approvedStrategy && statusKnown ? "P3" : "P1",
    component: "homepage",
    issue: redirectRisk ? "Root homepage redirect strategy needs review" : redirected ? "Root homepage redirect strategy is documented" : "Root homepage status is crawlable",
    status: redirectRisk ? "warning" : statusKnown && status === 200 || approvedStrategy && statusKnown ? "pass" : "needs_evidence",
    decision_state: redirectRisk ? "manual_review" : statusKnown && status === 200 || approvedStrategy && statusKnown ? "pass" : "needs_data",
    url: home.url,
    observed: `status=${home.status_code || ""}; requested=${home.requested_url || home.url || ""}; final=${home.final_url || home.url || ""}; redirects=${home.redirect_count || 0}; canonical=${home.canonical || ""}.`,
    impact: "A root redirect may be deliberate and valid, or it may create unstable locale/canonical behavior. Redirect presence alone does not establish SEO harm.",
    recommended_action: redirectRisk ? "Review the redirect target, stability, user choice, canonical and hreflang strategy. Keep it when the policy is intentional and validated; do not add homepage copy, FAQ or schema merely to remove this observation." : "Keep the documented strategy and monitor status, canonical, hreflang and user routing.",
    check_scope: "root homepage; locale selector; homepage canonical; hreflang/x-default",
    acceptance_criteria: "Root behavior is intentional, stable, documented and consistent with canonical/hreflang and user routing; a 200 response is not mandatory when a valid permanent strategy is approved.",
    validation_method: "Crawl status row, curl -I redirect chain, rendered HTML, canonical and hreflang checks.",
    confidence: "verified",
    evidence_class: "local_heuristic",
    automation_permission: "propose"
  })];
}

function auditIndexationAndUniqueness(crawlEvidence = {}, gscEvidence = {}, input = {}) {
  const rows = [];
  const gscRows = gscEvidence.rows || [];
  const gscAvailable = evidenceRowsAvailable(gscEvidence);
  const unknownIndexState = gscRows.filter((row) => row.index_state === "unknown");
  const notIndexed = gscRows.filter((row) => row.index_state === "not_indexed");
  const duplicate = gscRows.filter((row) => truthy(row.duplicate_google_selected_canonical));
  const crawledNotIndexed = gscRows.filter((row) => truthy(row.crawled_not_indexed));
  rows.push(componentRow({
    priority: notIndexed.length ? "P1" : unknownIndexState.length ? "P2" : gscAvailable ? "P3" : "P1",
    component: "indexation",
    issue: notIndexed.length ? "GSC shows pages not indexed" : unknownIndexState.length ? "GSC rows need manual index-state interpretation" : "GSC indexation export missing or clean",
    status: notIndexed.length ? "warning" : unknownIndexState.length ? "needs_evidence" : gscAvailable ? "pass" : "needs_evidence",
    decision_state: notIndexed.length ? "manual_review" : unknownIndexState.length || !gscAvailable ? "needs_data" : "pass",
    url: notIndexed[0] && notIndexed[0].url || "",
    observed: gscAvailable ? `${notIndexed.length} not-indexed row(s); ${duplicate.length} duplicate canonical row(s); ${crawledNotIndexed.length} crawled-not-indexed row(s); ${unknownIndexState.length} unknown row(s).` : "No non-empty GSC URL Inspection/Page Indexing export was provided.",
    impact: "Unindexed or duplicate-selected pages cannot capture organic demand and may indicate thin, duplicate or canonical-confused templates.",
    recommended_action: "Segment by template and reason first; fix confirmed canonical conflicts, then establish page type, demand, intent and duplicate context before proposing any visible title, heading, body, FAQ or internal-link change.",
    check_scope: "indexed pages; not indexed reasons; duplicate not selected canonical; crawled currently not indexed",
    acceptance_criteria: "Priority pages show indexed or deliberate exclusion in GSC; duplicate/crawled-not-indexed clusters have documented fixes.",
    validation_method: "GSC Page Indexing export, URL Inspection export/API, and crawl canonical/title uniqueness evidence.",
    confidence: gscAvailable ? "verified" : "missing"
  }));

  const crawlRows = contentEligibleRows(crawlEvidence.rows || []).map(effectiveContentObservation);
  const titleGroups = duplicateGroups(crawlRows, "title");
  const h1Candidates = crawlRows.filter((row) => numericEvidence(row.h1_count) && Number(row.h1_count) !== 1);
  const unknownWordMethod = crawlRows.filter((row) => wordCountMethod(row) === "unknown");
  const shortCopyCandidates = crawlRows.filter((row) => wordCountComparable(row) && Number(row.word_count) < 120);
  const context = contentDecisionContext(crawlRows, input);
  const heuristicCandidates = h1Candidates.length + shortCopyCandidates.length + unknownWordMethod.length;
  const decisionState = !crawlRowsAvailable(crawlEvidence, crawlRows)
    ? "needs_data"
    : !context.complete
      ? "manual_review"
      : titleGroups.length
      ? "action_required"
      : heuristicCandidates
        ? "manual_review"
        : "pass";
  rows.push(componentRow({
    priority: decisionState === "pass" ? "P3" : "P2",
    component: "content_uniqueness",
    issue: "Page differentiation observations need page-type and demand review",
    status: decisionState === "pass" ? "pass" : decisionState === "needs_data" ? "needs_evidence" : "warning",
    decision_state: decisionState,
    url: titleGroups[0] && titleGroups[0][0] && titleGroups[0][0].url || h1Candidates[0] && h1Candidates[0].url || shortCopyCandidates[0] && shortCopyCandidates[0].url || "",
    observed: ["available", "partial"].includes(crawlEvidence.status)
      ? `${titleGroups.length} duplicate title group(s); ${h1Candidates.length} heading-count candidate(s); ${shortCopyCandidates.length} comparable local short-copy candidate(s); ${unknownWordMethod.length} row(s) with a non-comparable or unknown word-count method. H1 count and the 120-word screen are observations, not search-engine quality rules. Non-200/error rows are excluded. ${context.observed}`
      : "No crawl data for uniqueness checks was available; page type and demand remain unknown.",
    impact: "Duplicate groups can indicate weak differentiation. Heading count and copy length alone do not establish quality, index worthiness, ranking impact, or the need to expand visible content.",
    recommended_action: "Review duplicate groups first. For heading/copy candidates, establish the page type, search demand, intent, task completion and near-duplicate context before proposing any visible-copy, FAQ, schema or internal-link change.",
    check_scope: "product/role pages; collection/list pages; tool pages; blog/detail pages",
    acceptance_criteria: "Duplicate groups have documented page ownership and differentiation decisions; heading/copy observations are resolved through page-type, demand, intent, task-completion and duplicate evidence, with no universal one-H1 or minimum-word-count requirement.",
    validation_method: "Full crawl export, page-type mapping, demand/SERP or first-party query evidence, corpus-relative content distribution, near-duplicate clustering and manual template review.",
    confidence: decisionState === "needs_data" ? "missing" : context.complete ? "contextual" : "partial",
    evidence_class: "local_heuristic",
    rule_id: "rule_topic_coverage_no_word_count_truth",
    page_type_status: context.pageTypeStatus,
    demand_evidence_status: context.demandEvidenceStatus,
    automation_permission: "propose"
  }));
  return rows;
}

function auditOrphanAndInternalLinks(crawlEvidence = {}, input = {}) {
  const rows = crawlEvidence.rows || [];
  const rowsWithInlinkEvidence = rows.filter((row) => numericEvidence(row.inlinks));
  const coverage = crawlCoverageState(crawlEvidence);
  const graphCoverage = crawlGraphCoverageState(crawlEvidence);
  const availableRows = rows.filter((row) => row.fetch_state === "available" && !row.crawl_error);
  const available = evidenceRowsAvailable(crawlEvidence)
    && coverage === "available"
    && graphCoverage === "available"
    && rowsWithInlinkEvidence.length === availableRows.length
    && rowsWithInlinkEvidence.length > 0;
  const orphanRows = rowsWithInlinkEvidence.filter((row) => Number(row.inlinks) === 0 && !isHomeLike(row.url));
  const observedCandidates = available ? orphanRows : [];
  return [componentRow({
    priority: observedCandidates.length ? "P2" : available ? "P3" : "P2",
    component: "internal_links",
    issue: observedCandidates.length ? "Potential orphan pages or JS-only entry points" : "Orphan-page evidence not found or unavailable",
    status: observedCandidates.length ? "warning" : available ? "pass" : "needs_evidence",
    url: observedCandidates[0] && observedCandidates[0].url || "",
    observed: available
      ? `${observedCandidates.length} non-home page(s) have zero inlinks across ${rowsWithInlinkEvidence.length} row(s) with explicit inlink evidence and complete crawl/graph coverage.`
      : `Inlink observations cover ${rowsWithInlinkEvidence.length}/${availableRows.length || "unknown"} available row(s); crawl coverage=${coverage}; graph coverage=${graphCoverage}. Observed zero-inlink rows cannot establish orphan status until the full graph scope is complete.`,
    impact: "Pages discovered only by sitemap receive weaker internal-link signals and may be missed by non-rendering crawlers or AI crawlers.",
    recommended_action: "Expose key navigation, category cards, related items, breadcrumbs and footer links as crawlable HTML.",
    check_scope: "navigation; collection/list pages; detail cards; breadcrumbs; related modules; rendered and raw HTML",
    acceptance_criteria: "Priority pages have crawlable HTML inlinks; orphan count materially drops after recrawl.",
    validation_method: "Crawler inlinks report, raw HTML review with JS disabled, rendered crawl comparison.",
    confidence: available ? "verified" : "missing"
  })];
}

function auditSitemapQuality(crawlEvidence = {}, gscEvidence = {}, input = {}) {
  const crawlRows = crawlEvidence.rows || [];
  const knownStatusRows = crawlRows.filter((row) => numericEvidence(row.status_code));
  const crawlCoverage = crawlCoverageState(crawlEvidence);
  const available = evidenceRowsAvailable(crawlEvidence)
    && crawlCoverage === "available"
    && knownStatusRows.length > 0
    && knownStatusRows.length === crawlRows.filter((row) => row.fetch_state === "available" && !row.crawl_error).length;
  const non200 = knownStatusRows.filter((row) => Number(row.status_code) >= 400);
  const canonicalConflictRows = crawlRows.filter((row) => row.canonical && normalizeUrl(row.canonical) !== normalizeUrl(row.url));
  const sitemapCount = gscEvidence.summary && gscEvidence.summary.sitemapDiscoveredUrls || input.sitemapDiscoveredCount || "";
  const sitemapEvidence = crawlEvidence.sitemapEvidence || crawlEvidence.source && crawlEvidence.source.sitemapEvidence || null;
  const sitemapDirectAvailable = sitemapEvidence && sitemapEvidence.status === "available" && sitemapEvidence.truncated === false;
  const importedSitemapAvailable = input.sitemapEvidenceProvided === true && sitemapCount !== "";
  const comparisonAvailable = available && (sitemapDirectAvailable || importedSitemapAvailable);
  return [componentRow({
    priority: non200.length || canonicalConflictRows.length ? comparisonAvailable ? "P1" : "P2" : comparisonAvailable ? "P3" : "P2",
    component: "sitemap",
    issue: "Sitemap should contain only valid indexable canonical URLs",
    status: non200.length || canonicalConflictRows.length ? comparisonAvailable ? "fail" : "warning" : comparisonAvailable ? "pass" : "needs_evidence",
    decision_state: non200.length || canonicalConflictRows.length ? comparisonAvailable ? "action_required" : "manual_review" : comparisonAvailable ? "pass" : "needs_data",
    url: non200[0] && non200[0].url || canonicalConflictRows[0] && canonicalConflictRows[0].url || "",
    evidence_source: sitemapCount ? `GSC sitemap discovered count=${sitemapCount}` : sitemapEvidence ? `sitemap status=${sitemapEvidence.status}; HTTP=${sitemapEvidence.statusCode ?? "unknown"}` : "",
    observed: comparisonAvailable ? `${non200.length} crawled 4xx/5xx row(s); ${canonicalConflictRows.length} canonical conflict row(s). Crawl coverage=${crawlCoverage}; known HTTP status rows=${knownStatusRows.length}/${crawlRows.length}.` : sitemapEvidence ? `Sitemap collection is ${sitemapEvidence.status}; parsed URLs=${sitemapEvidence.parsedUrlCount ?? "unknown"}; truncated=${sitemapEvidence.truncated ?? "unknown"}; error=${sitemapEvidence.error || "none"}. Crawl coverage=${crawlCoverage}; known HTTP status rows=${knownStatusRows.length}/${crawlRows.length || "unknown"}. No complete sitemap-to-crawl comparison is available.` : `No complete sitemap-to-crawl comparison evidence was available. Crawl coverage=${crawlCoverage}; known HTTP status rows=${knownStatusRows.length}/${crawlRows.length || "unknown"}.`,
    impact: "Invalid sitemap URLs keep sending Google and audit tools to dead, redirected, noindex or duplicate URLs.",
    recommended_action: "Regenerate sitemap from the canonical indexable URL inventory and remove 404, redirected, noindex and parameter duplicates.",
    check_scope: "sitemap index; child sitemaps; submitted sitemap count; URL status; canonical; robots/noindex",
    acceptance_criteria: "Sitemap rows are 200, indexable, self-canonical and match the submitted/discovered GSC count.",
    validation_method: "Sitemap crawl, Sitemap Diagnostics, GSC Sitemaps export/API and URL Inspection sample.",
    confidence: comparisonAvailable ? "verified" : "missing"
  })];
}

function auditRobotsAndWastefulCrawl(logEvidence = {}, input = {}) {
  const summary = logEvidence.summary || {};
  const available = evidenceRowsAvailable(logEvidence);
  const wasteHits = Number(summary.apiGooglebotHits || 0) + Number(summary.mainGooglebotHits || 0) + Number(summary.duplicateUrlGooglebotHits || 0);
  return [componentRow({
    priority: wasteHits ? "P1" : available ? "P3" : "P1",
    component: "robots_crawl_budget",
    issue: wasteHits ? "Googlebot is spending requests on low-value or duplicate paths" : "Robots/log evidence missing or clean",
    status: wasteHits ? "warning" : available ? "pass" : "needs_evidence",
    observed: available ? `api=${summary.apiGooglebotHits || 0}; main=${summary.mainGooglebotHits || 0}; duplicate=${summary.duplicateUrlGooglebotHits || 0}; large_html=${summary.largeHtmlGooglebotHits || 0}.` : "No non-empty server/CDN Googlebot log export or robots rule test evidence was provided.",
    impact: "Crawl budget can be wasted on API, /main, abnormal locale, duplicate URL or large HTML responses.",
    recommended_action: "Test robots.txt path rules, block low-value crawl paths where appropriate, fix duplicate URL generation and reduce excessive HTML.",
    check_scope: "robots.txt; /api/*; /main; abnormal locale paths; duplicate URL variants; large HTML templates",
    acceptance_criteria: "Googlebot logs show reduced hits to blocked/low-value paths while indexable pages remain crawlable.",
    validation_method: "Robots tester, server/CDN Googlebot log export, crawl comparison and URL Inspection.",
    confidence: available ? "verified" : "missing"
  })];
}

function auditBrokenLinks(crawlEvidence = {}, gscEvidence = {}, logEvidence = {}) {
  const crawl404 = (crawlEvidence.rows || []).filter((row) => numericEvidence(row.status_code) && Number(row.status_code) === 404);
  const gsc404 = (gscEvidence.rows || []).filter((row) => truthy(row.not_found_404) || truthy(row.soft_404));
  const googlebot4xx = (logEvidence.rows || []).filter((row) => numericEvidence(row.googlebot_4xx_hits) && Number(row.googlebot_4xx_hits) > 0);
  const count = crawl404.length + gsc404.length + googlebot4xx.length;
  const crawlRows = Array.isArray(crawlEvidence.rows) ? crawlEvidence.rows : [];
  const crawlAvailableRows = crawlRows.filter((row) => row.fetch_state === "available" && !row.crawl_error);
  const knownCrawlStatusRows = crawlAvailableRows.filter((row) => numericEvidence(row.status_code));
  const crawlCoverage = crawlCoverageState(crawlEvidence);
  const crawlComplete = crawlCoverage === "available"
    && crawlAvailableRows.length > 0
    && knownCrawlStatusRows.length === crawlAvailableRows.length;
  const gscRows = Array.isArray(gscEvidence.rows) ? gscEvidence.rows : [];
  const knownGscRows = gscRows.filter((row) => row && row.index_state && row.index_state !== "unknown");
  const gscComplete = gscEvidence.status === "available" && gscRows.length > 0 && knownGscRows.length === gscRows.length;
  const logRows = Array.isArray(logEvidence.rows) ? logEvidence.rows : [];
  const knownLogRows = logRows.filter((row) => numericEvidence(row.googlebot_4xx_hits));
  const logComplete = logEvidence.status === "available" && logRows.length > 0 && knownLogRows.length === logRows.length;
  const cleanAvailable = crawlComplete || gscComplete || logComplete;
  const decisionState = count ? (cleanAvailable ? "action_required" : "manual_review") : cleanAvailable ? "pass" : "needs_data";
  return [componentRow({
    priority: count ? (cleanAvailable ? "P1" : "P2") : cleanAvailable ? "P3" : "P2",
    component: "broken_links",
    issue: count ? "404 or soft-404 evidence needs scoped inlink review" : "404 evidence missing or clean",
    status: count ? (cleanAvailable ? "fail" : "warning") : cleanAvailable ? "pass" : "needs_evidence",
    decision_state: decisionState,
    url: crawl404[0] && crawl404[0].url || gsc404[0] && gsc404[0].url || googlebot4xx[0] && googlebot4xx[0].url || "",
    observed: `Observed subset: crawl_404=${crawl404.length}; gsc_404_or_soft404=${gsc404.length}; googlebot_4xx_urls=${googlebot4xx.length}. Coverage: crawl=${crawlCoverage}, known_status_rows=${knownCrawlStatusRows.length}/${crawlAvailableRows.length || "unknown"}; GSC=${gscEvidence.status || "unavailable"}, known_rows=${knownGscRows.length}/${gscRows.length || "unknown"}; logs=${logEvidence.status || "unavailable"}, known_rows=${knownLogRows.length}/${logRows.length || "unknown"}. ${cleanAvailable ? "At least one declared source scope is complete." : "No source has complete negative coverage, so zero/clean and full-scope severity are unavailable."}`,
    impact: "Broken internal links hurt user experience, waste crawl requests and weaken internal-link quality.",
    recommended_action: "Use inlink reports to identify source pages, then correct links, remove entries, or 301 to the replacement URL.",
    check_scope: "internal 404; soft 404; source inlinks; sitemap entries; collection/list/detail links",
    acceptance_criteria: "Internal 404s are zero or documented external-only cases; sitemap and internal links no longer reference removed URLs.",
    validation_method: "Crawler response-code report, inlinks report, GSC Page Indexing export and server log recrawl evidence.",
    confidence: cleanAvailable ? "verified" : count ? "partial" : "missing"
  })];
}

function auditContentAndSchema(crawlEvidence = {}, input = {}) {
  const rows = contentEligibleRows(crawlEvidence.rows || []).map(effectiveContentObservation);
  const schemaApplicable = schemaReviewApplicable(input);
  const invalidSchema = rows.filter((row) => numericEvidence(row.invalid_schema_count) && Number(row.invalid_schema_count) > 0);
  const noSchema = schemaApplicable ? rows.filter((row) => !row.schema_types) : [];
  const schemaApplicabilityStatus = invalidSchema.length
    ? "action_required"
    : schemaApplicable
      ? noSchema.length ? "manual_review" : "pass"
      : rows.some((row) => row.schema_types) ? "pass" : "not_applicable";
  const missingDescriptions = rows.filter((row) => !row.meta_description);
  const unknownWordMethod = rows.filter((row) => wordCountMethod(row) === "unknown");
  const shortCopyCandidates = rows.filter((row) => wordCountComparable(row) && Number(row.word_count) < 180);
  const context = contentDecisionContext(rows, input);
  const observations = invalidSchema.length + noSchema.length + missingDescriptions.length + shortCopyCandidates.length + unknownWordMethod.length;
  const decisionState = !crawlRowsAvailable(crawlEvidence, rows)
    ? "needs_data"
    : invalidSchema.length
      ? "action_required"
      : observations || !context.complete
      ? "manual_review"
      : "pass";
  return [componentRow({
    priority: decisionState === "pass" || decisionState === "not_applicable" ? "P3" : invalidSchema.length ? "P1" : "P2",
    component: "content_schema",
    issue: "Content and schema observations require applicability review",
    status: decisionState === "pass" ? "pass" : decisionState === "needs_data" ? "needs_evidence" : invalidSchema.length ? "fail" : "warning",
    decision_state: decisionState,
    url: invalidSchema[0] && invalidSchema[0].url || noSchema[0] && noSchema[0].url || missingDescriptions[0] && missingDescriptions[0].url || shortCopyCandidates[0] && shortCopyCandidates[0].url || "",
    observed: ["available", "partial"].includes(crawlEvidence.status)
      ? `schema_applicability=${schemaApplicable ? "declared" : "not_declared"}; ${invalidSchema.length} page(s) with detected invalid schema; ${noSchema.length} applicable page(s) without detected schema types; ${missingDescriptions.length} without meta descriptions; ${shortCopyCandidates.length} comparable local short-copy candidate(s); ${unknownWordMethod.length} row(s) with a non-comparable or unknown word-count method. The 180-word screen is not a Google rule. Non-200/error rows are excluded. ${context.observed}`
      : "No crawl evidence for content/schema review was available; page type and demand remain unknown.",
    impact: "Missing or invalid applicable structured data can affect eligibility for supported search features, and missing descriptions can reduce snippet control. Schema presence and word count do not independently prove content quality, rankings or citation likelihood.",
    recommended_action: "Map page type and demand first, then validate only schema supported by visible page content. Review description and copy against intent, task completion and corpus-relative uniqueness; do not add FAQ, modules, links or words solely to satisfy a count.",
    check_scope: "homepage; pricing; solution/tool; blog; list/detail; comparison; locale variants",
    acceptance_criteria: "Applicable structured data matches visible content and validates; copy decisions are supported by page-type, demand, intent, task-completion and duplicate evidence, without a universal word-count, FAQ or schema requirement.",
    validation_method: "Page-type mapping, demand/SERP or first-party query evidence, crawler schema extraction, applicable rich-result documentation/tests, corpus-relative content distribution and manual review.",
    confidence: decisionState === "needs_data" ? "missing" : context.complete ? "contextual" : "partial",
    evidence_class: invalidSchema.length || schemaApplicable ? "official_guidance" : "local_heuristic",
    rule_id: invalidSchema.length || schemaApplicable ? "rule_interpretation_visible_parity" : "rule_topic_coverage_no_word_count_truth",
    page_type_status: context.pageTypeStatus,
    demand_evidence_status: context.demandEvidenceStatus,
    schema_applicability_status: schemaApplicabilityStatus,
    automation_permission: "propose"
  })];
}

function auditInternationalSeo(crawlEvidence = {}, gscEvidence = {}, logEvidence = {}, input = {}) {
  const rows = crawlEvidence.rows || [];
  const localized = rows.filter((row) => localeFromPath(row.url));
  const hreflangMissing = localized.filter((row) => numericEvidence(row.hreflang_count) && Number(row.hreflang_count) === 0);
  const hreflangUnknown = localized.filter((row) => !numericEvidence(row.hreflang_count));
  const gscHreflang = (gscEvidence.rows || []).filter((row) => truthy(row.hreflang_issue));
  const abnormal = logEvidence.summary && logEvidence.summary.abnormalLocaleGooglebotHits || 0;
  const count = hreflangMissing.length + gscHreflang.length + Number(abnormal || 0);
  return [componentRow({
    priority: count ? "P1" : hreflangUnknown.length ? "P2" : localized.length ? "P3" : "P2",
    component: "international_seo",
    issue: count ? "Locale, hreflang or abnormal-locale evidence needs repair" : "International SEO evidence missing or clean",
    status: count ? "warning" : hreflangUnknown.length ? "needs_evidence" : localized.length ? "pass" : "needs_evidence",
    url: hreflangMissing[0] && hreflangMissing[0].url || gscHreflang[0] && gscHreflang[0].url || "",
    observed: `localized_pages=${localized.length}; missing_hreflang=${hreflangMissing.length}; unknown_hreflang_count=${hreflangUnknown.length}; gsc_hreflang_issues=${gscHreflang.length}; abnormal_locale_googlebot_hits=${abnormal}.`,
    impact: "Language variants may compete with each other, be canonicalized incorrectly, or lose analytics/indexing consistency.",
    recommended_action: "Check each locale for tag coverage, self-canonical, reciprocal hreflang, x-default, localized sitemap and crawlable language entry points.",
    check_scope: "ja/zh/en or configured locales; canonical; hreflang return tags; x-default; locale sitemap; tag coverage",
    acceptance_criteria: "Locale clusters have self-canonical URLs, reciprocal hreflang, no cross-locale canonical mistakes, and all core locales are tag-covered.",
    validation_method: "Full locale crawl, International SEO module, GSC hreflang/Page Indexing export, Tag Assistant and sitemap diagnostics.",
    confidence: count || localized.length && !hreflangUnknown.length ? "verified" : "missing"
  })];
}

function auditPerformanceCoverage(performanceEvidence = {}, input = {}) {
  const rows = performanceEvidence.rows || [];
  const required = normalizeStringList(input.performanceRequiredPageTypes || performanceEvidence.requiredCoverage || ["homepage", "pricing", "solution", "tool", "blog", "lists_detail"]);
  const covered = new Set(rows.map((row) => inferPageType(row.url)));
  const missing = required.filter((type) => !covered.has(type));
  const poorField = rows.filter((row) => row.primary_metric_source === "field" && String(row.cwv_verdict || "").toLowerCase() === "poor");
  const poorLab = rows.filter((row) => row.primary_metric_source === "lab" && (
    String(row.lab_verdict || "").toLowerCase() === "poor"
      || numericEvidence(row.performance_score) && Number(row.performance_score) < 50
  ));
  const ambiguous = rows.filter((row) => !["field", "lab"].includes(String(row.primary_metric_source || "").toLowerCase()));
  const poor = [...poorField, ...poorLab];
  return [componentRow({
    priority: poor.length ? "P1" : missing.length || ambiguous.length ? "P2" : evidenceRowsAvailable(performanceEvidence) ? "P3" : "P2",
    component: "performance",
    issue: poorField.length ? "Field Core Web Vitals risk" : poorLab.length ? "Lighthouse lab performance risk" : "Performance evidence coverage",
    status: poor.length ? "warning" : missing.length || ambiguous.length ? "needs_evidence" : evidenceRowsAvailable(performanceEvidence) ? "pass" : "needs_evidence",
    decision_state: poor.length ? "manual_review" : missing.length || ambiguous.length || !evidenceRowsAvailable(performanceEvidence) ? "needs_data" : "pass",
    url: poor[0] && poor[0].url || "",
    observed: performanceEvidence.status === "available" ? `${rows.length} performance row(s); missing page types=${missing.join("|") || "none"}; poor_field_cwv=${poorField.length}; poor_lab=${poorLab.length}; ambiguous_source=${ambiguous.length}. Empty scores remain unknown and are not converted to zero.` : "No PageSpeed/CrUX/Lighthouse evidence was provided.",
    impact: "Slow or unmeasured core templates can depress crawl/render efficiency, conversion and page experience quality.",
    recommended_action: "Run PageSpeed Insights, CrUX or Lighthouse CI for homepage, pricing, solution, tool, blog and list/detail templates.",
    check_scope: required.join("; "),
    acceptance_criteria: "Every required template has current mobile evidence; field CWV and lab findings remain labeled separately; poor rows have like-for-like before/after proof.",
    validation_method: "PageSpeed Insights API/export, CrUX, Lighthouse CI JSON/CSV and template-level before/after comparison.",
    confidence: evidenceRowsAvailable(performanceEvidence) && !ambiguous.length ? "verified" : "partial"
  })];
}

async function buildCrawlEvidence(input = {}, deps = {}) {
  try {
    const result = await crawlSite({
      startUrl: input.startUrl || input.url || "",
      sitemapUrl: input.sitemapUrl || "",
      urls: input.urls || [],
      host: input.host,
      maxPages: input.maxPages || 100,
      sameHostOnly: input.sameHostOnly,
      renderJavaScript: input.renderJavaScript === true,
      renderMaxPages: input.renderMaxPages,
      renderTimeoutMs: input.renderTimeoutMs,
      renderSettleTimeMs: input.renderSettleTimeMs,
    }, deps);
    const pages = result.snapshot && Array.isArray(result.snapshot.pages) ? result.snapshot.pages : [];
    const rows = pages.map((page) => normalizeCrawlEvidenceRow(page));
    const availableRows = rows.filter((row) => row.fetch_state === "available" && !row.crawl_error);
    const observedRows = rows.filter((row) => ["available", "partial"].includes(row.fetch_state));
    const unavailableRows = rows.filter((row) => row.fetch_state === "unavailable" || row.crawl_error);
    const sourceCoverage = result.crawl || {};
    const status = availableRows.length === 0
      ? "unavailable"
      : sourceCoverage.evidenceStatus === "partial" || unavailableRows.length
        ? "partial"
        : sourceCoverage.evidenceStatus === "available"
          ? "available"
          : "partial";
    const knownStatusRows = observedRows.filter((row) => numericEvidence(row.status_code));
    return {
      status,
      rowCount: rows.length,
      rows,
      source: sourceCoverage,
      sitemapEvidence: result.crawl && result.crawl.sitemapEvidence || null,
      renderingCoverage: result.crawl && result.crawl.renderingCoverage || null,
      summary: {
        pages: rows.length,
        availablePages: availableRows.length,
        unavailablePages: unavailableRows.length,
        non200: knownStatusRows.length ? knownStatusRows.filter((row) => Number(row.status_code) !== 200).length : null,
        knownStatusPages: knownStatusRows.length,
        unknownStatusPages: observedRows.length - knownStatusRows.length,
        missingTitle: availableRows.length ? availableRows.filter((row) => !row.title).length : null,
        missingCanonical: availableRows.length ? availableRows.filter((row) => !row.canonical).length : null,
        missingH1: availableRows.length ? availableRows.filter((row) => Number(row.h1_count) === 0).length : null,
        heavyHtml: availableRows.length ? availableRows.filter((row) => Number(row.html_size) > 600000).length : null,
        renderedAvailable: result.crawl && result.crawl.renderingCoverage ? result.crawl.renderingCoverage.availablePages : null,
        renderedPartial: result.crawl && result.crawl.renderingCoverage ? result.crawl.renderingCoverage.partialPages : null,
        renderedUnavailable: result.crawl && result.crawl.renderingCoverage ? result.crawl.renderingCoverage.unavailablePages : null,
        observedRenderDelta: result.crawl && result.crawl.renderingCoverage ? result.crawl.renderingCoverage.observedDeltaPages : null
      }
    };
  } catch (error) {
    return {
      status: "unavailable",
      rowCount: null,
      rows: [],
      error: error.message || String(error),
      summary: {}
    };
  }
}

function emptyCrawlEvidence(host) {
  return {
    status: "skipped",
    rowCount: null,
    rows: [],
    source: { host },
    summary: {}
  };
}

function normalizeCrawlEvidenceRow(page = {}) {
  const schemaTypes = extractSchemaTypes(page);
  const pageAvailable = (page.fetchState || page.fetch_state || (page.error || page.crawl_error ? "unavailable" : "available")) === "available";
  const links = pageAvailable && Array.isArray(page.links) ? page.links : null;
  const renderedEvidence = page.renderedEvidence && typeof page.renderedEvidence === "object" ? page.renderedEvidence : null;
  const rendered = renderedEvidence && renderedEvidence.snapshot || null;
  const renderState = renderedEvidence && renderedEvidence.captureState || "needs_data";
  const fieldEvidence = renderedEvidence && renderedEvidence.fieldEvidence && typeof renderedEvidence.fieldEvidence === "object"
    ? renderedEvidence.fieldEvidence
    : {};
  const renderedFieldState = (field) => fieldEvidence[field] && fieldEvidence[field].state === "observed" ? "observed" : "unknown";
  const renderedField = (field, format = (value) => value ?? "") => {
    if (renderedFieldState(field) !== "observed" || !rendered) return "";
    return format(rendered[field]);
  };
  return {
    url: page.url || "",
    fetch_state: page.fetchState || page.fetch_state || (page.error || page.crawl_error ? "unavailable" : "available"),
    status_code: page.statusCode ?? page.status_code ?? "",
    title: page.title || "",
    title_length: String(page.title || "").length,
    meta_description: page.description || page.metaDescription || "",
    canonical: page.canonical || "",
    h1_count: page.h1Count ?? page.h1_count ?? "",
    hreflang_count: pageAvailable && Array.isArray(page.hreflangs) ? page.hreflangs.length : page.hreflangCount ?? "",
    schema_types: schemaTypes.join("|"),
    html_size: page.htmlBytes || page.html_size || page.bytes || "",
    word_count: page.wordCount ?? page.word_count ?? "",
    inlinks: page.inlinks ?? "",
    outlinks: page.outlinks ?? (links ? links.length : ""),
    word_count_method: page.wordCountMethod || page.word_count_method || inferWordCountMethod(page),
    content_language: page.contentLanguage || page.content_language || inferContentLanguage(page),
    invalid_schema_count: page.invalidSchemaCount ?? page.invalid_schema_count ?? "",
    crawl_error: page.error || page.crawl_error || "",
    final_url: page.url || page.finalUrl || page.final_url || "",
    requested_url: page.redirectChain && page.redirectChain[0] && page.redirectChain[0].url || page.requestedUrl || page.requested_url || "",
    redirect_count: page.redirectCount ?? page.redirect_count ?? "",
    render_capture_state: renderState,
    render_comparison: page.renderComparison && page.renderComparison.classification || "",
    rendered_dom_hash: renderedEvidence && renderedEvidence.renderedDomHash || "",
    rendered_title: renderedField("title"),
    rendered_meta_description: renderedField("description"),
    rendered_canonical: renderedField("canonical"),
    rendered_robots: renderedField("robots"),
    rendered_h1_count: renderedField("h1Count"),
    rendered_word_count: renderedField("wordCount"),
    rendered_link_count: renderedField("linkCount"),
    rendered_schema_types: renderedField("schemaTypes", (value) => Array.isArray(value) ? value.join("|") : ""),
    rendered_invalid_schema_count: renderedField("invalidSchemaCount"),
    rendered_content_fingerprint: renderedField("contentFingerprint"),
    render_failure_code: renderedEvidence && renderedEvidence.failureCode || "",
    render_requested: renderedEvidence && typeof renderedEvidence.requested === "boolean"
      ? renderedEvidence.requested
      : "",
    render_final_url: renderedEvidence && renderedEvidence.finalUrl || "",
    render_browser_name: renderedEvidence && renderedEvidence.browser && renderedEvidence.browser.name || "",
    render_browser_version: renderedEvidence && renderedEvidence.browser && renderedEvidence.browser.version || "",
    render_started_at: renderedEvidence && renderedEvidence.startedAt || "",
    render_completed_at: renderedEvidence && renderedEvidence.completedAt || "",
    raw_html_hash: page.rawHtmlHash || "",
    render_changed_fields: page.renderComparison && Array.isArray(page.renderComparison.changedFields) ? page.renderComparison.changedFields.join("|") : "",
    render_failure_reason: renderedEvidence && renderedEvidence.failureReason || "",
    rendered_title_evidence_state: renderedFieldState("title"),
    rendered_meta_description_evidence_state: renderedFieldState("description"),
    rendered_canonical_evidence_state: renderedFieldState("canonical"),
    rendered_robots_evidence_state: renderedFieldState("robots"),
    rendered_h1_count_evidence_state: renderedFieldState("h1Count"),
    rendered_word_count_evidence_state: renderedFieldState("wordCount"),
    rendered_link_count_evidence_state: renderedFieldState("linkCount"),
    rendered_schema_types_evidence_state: renderedFieldState("schemaTypes"),
    rendered_invalid_schema_count_evidence_state: renderedFieldState("invalidSchemaCount"),
    rendered_content_fingerprint_evidence_state: renderedFieldState("contentFingerprint")
  };
}

function extractSchemaTypes(page = {}) {
  if (Array.isArray(page.schemaTypes)) return page.schemaTypes.filter(Boolean);
  if (typeof page.schemaTypes === "string") return page.schemaTypes.split(/[|,]/).map((item) => item.trim()).filter(Boolean);
  if (Array.isArray(page.schemas)) return page.schemas.flatMap((schema) => schema && schema["@type"] ? [schema["@type"]] : []);
  return [];
}

function buildGscEvidence(text = "", options = {}) {
  if (!String(text || "").trim()) return unavailableEvidence("GSC CSV not provided", GSC_COLUMNS);
  try {
    const snapshot = parseUrlInspectionCsv(text, options);
    const rows = snapshot.rows.map((row) => normalizeGscEvidenceRow(row, options));
    return {
      status: "available",
      rowCount: rows.length,
      rows,
      source: snapshot.sourceLabel,
      summary: {
        indexed: rows.filter((row) => row.index_state === "indexed").length,
        notIndexed: rows.filter((row) => row.index_state === "not_indexed").length,
        unknown: rows.filter((row) => row.index_state === "unknown").length,
        duplicateNotSelected: rows.filter((row) => row.duplicate_google_selected_canonical).length,
        crawledNotIndexed: rows.filter((row) => row.crawled_not_indexed).length,
        notFound404: rows.filter((row) => row.not_found_404).length,
        soft404: rows.filter((row) => row.soft_404).length,
        hreflangIssues: rows.filter((row) => row.hreflang_issue).length,
        sitemapDiscoveredUrls: sum(rows.map((row) => row.sitemap_discovered_count))
      },
      rawSummary: snapshot.summary
    };
  } catch (error) {
    return unavailableEvidence(error.message || String(error), GSC_COLUMNS);
  }
}

function normalizeGscEvidenceRow(row = {}, options = {}) {
  const text = `${row.coverageState || ""} ${row.verdict || ""} ${row.pageFetch || ""} ${row.notes || ""} ${row.category || ""}`.toLowerCase();
  const indexed = /url is on google|submitted and indexed|indexed/.test(text) && !/not indexed|excluded/.test(text);
  const explicitlyNotIndexed = /not indexed|excluded|noindex|not found|404|soft 404|redirect|duplicate|google chose different canonical|alternate page/.test(text)
    || ["noindex", "not_found", "redirect", "canonical", "indexing_quality", "acceptable_exclusion"].includes(String(row.category || "").toLowerCase());
  const sitemapCount = numberOrBlank(row.sitemapDiscoveredCount || row.sitemapCount || options.sitemapDiscoveredCount || "");
  return {
    url: row.url || "",
    index_state: indexed || row.category === "indexed" ? "indexed" : explicitlyNotIndexed ? "not_indexed" : "unknown",
    not_indexed_reason: row.coverageState || row.reason || row.category || "",
    duplicate_google_selected_canonical: /duplicate|google chose different canonical|alternate page/.test(text) || canonicalConflict(row),
    crawled_not_indexed: /crawled.*not indexed/.test(text),
    not_found_404: /not found|404/.test(text) && !/soft 404/.test(text),
    soft_404: /soft 404/.test(text),
    hreflang_issue: /hreflang|alternate language|return tag/.test(text),
    sitemap_discovered_count: sitemapCount,
    user_canonical: row.userCanonical || "",
    google_canonical: row.googleCanonical || "",
    last_crawl: row.lastCrawl || ""
  };
}

function canonicalConflict(row = {}) {
  if (!row.userCanonical || !row.googleCanonical) return false;
  return normalizeUrl(row.userCanonical) !== normalizeUrl(row.googleCanonical);
}

function buildPerformanceEvidence(text = "", options = {}) {
  if (!String(text || "").trim()) return unavailableEvidence("Performance export not provided", PERFORMANCE_COLUMNS);
  try {
    const snapshot = parsePageSpeedInput(text, options);
    const rows = snapshot.rows.map((row) => ({
      url: row.url,
      strategy: row.strategy,
      source: row.source,
      performance_score: row.performanceScore,
      lcp_ms: row.lcpMs,
      inp_ms: row.inpMs,
      cls: row.cls,
      fcp_ms: row.fcpMs,
      ttfb_ms: row.ttfbMs,
      cwv_verdict: row.cwvVerdict,
      lab_verdict: row.labVerdict || "unavailable",
      primary_metric_source: row.primaryMetricSource || "unknown",
      field_source: row.fieldSource || "unknown"
    }));
    return {
      status: "available",
      rowCount: rows.length,
      rows,
      source: snapshot.sourceLabel,
      summary: snapshot.summary,
      requiredCoverage: [
        "homepage",
        "pricing",
        "solution",
        "tool",
        "blog",
        "lists_detail"
      ]
    };
  } catch (error) {
    return unavailableEvidence(error.message || String(error), PERFORMANCE_COLUMNS);
  }
}

function buildLogEvidence(text = "", options = {}) {
  if (!String(text || "").trim()) return unavailableEvidence("Server/CDN log CSV not provided", LOG_COLUMNS);
  try {
    const snapshot = parseLogAnalysisCsv(text, options);
    const grouped = new Map();
    snapshot.rows.filter((row) => row.isGooglebot).forEach((row) => {
      const current = grouped.get(row.url) || emptyLogRow(row.url);
      current.googlebot_hits += 1;
      current.googlebot_large_html_hits += Number(row.bytes || 0) > Number(options.largeHtmlBytes || 600000) ? 1 : 0;
      current.api_hits += /\/api(?:\/|$)/i.test(row.path || row.url) ? 1 : 0;
      current.main_hits += /\/main(?:\/|$)/i.test(row.path || row.url) ? 1 : 0;
      current.abnormal_locale_hits += abnormalLocalePath(row.path || row.url) ? 1 : 0;
      current.duplicate_url_hits += duplicateSignalPath(row.path || row.url) ? 1 : 0;
      current.googlebot_4xx_hits += Number(row.status) >= 400 && Number(row.status) < 500 ? 1 : 0;
      current.googlebot_5xx_hits += Number(row.status) >= 500 ? 1 : 0;
      current.googlebot_redirect_hits += Number(row.status) >= 300 && Number(row.status) < 400 ? 1 : 0;
      current.max_html_bytes = Math.max(Number(current.max_html_bytes || 0), Number(row.bytes || 0));
      current.sample_user_agent = current.sample_user_agent || row.userAgent || "";
      grouped.set(row.url, current);
    });
    const rows = Array.from(grouped.values()).sort((a, b) => b.googlebot_hits - a.googlebot_hits || a.url.localeCompare(b.url));
    return {
      status: "available",
      rowCount: rows.length,
      rows,
      source: snapshot.sourceLabel,
      summary: {
        ...snapshot.summary,
        apiGooglebotHits: sum(rows.map((row) => row.api_hits)),
        mainGooglebotHits: sum(rows.map((row) => row.main_hits)),
        abnormalLocaleGooglebotHits: sum(rows.map((row) => row.abnormal_locale_hits)),
        duplicateUrlGooglebotHits: sum(rows.map((row) => row.duplicate_url_hits)),
        largeHtmlGooglebotHits: sum(rows.map((row) => row.googlebot_large_html_hits))
      }
    };
  } catch (error) {
    return unavailableEvidence(error.message || String(error), LOG_COLUMNS);
  }
}

function emptyLogRow(url) {
  return {
    url,
    googlebot_hits: 0,
    googlebot_large_html_hits: 0,
    api_hits: 0,
    main_hits: 0,
    abnormal_locale_hits: 0,
    duplicate_url_hits: 0,
    googlebot_4xx_hits: 0,
    googlebot_5xx_hits: 0,
    googlebot_redirect_hits: 0,
    max_html_bytes: 0,
    sample_user_agent: ""
  };
}

function abnormalLocalePath(value) {
  const path = pathFromUrl(value);
  return /^\/(?:de|es|fr|it|ja|ko|pt|ru|zh|zh-tw)\/(?:de|es|fr|it|ja|ko|pt|ru|zh|zh-tw|tr)(?:\/|$)/i.test(path)
    || /^\/tr(?:\/|$)/i.test(path);
}

function duplicateSignalPath(value) {
  const path = pathFromUrl(value);
  return /\/{2,}|\/index\.html$|\/amp\/?$|[?&](?:utm_|fbclid|gclid|ref=)/i.test(path)
    || path !== "/" && /\/$/.test(path);
}

function unavailableEvidence(reason, columns) {
  return {
    status: "unavailable",
    rowCount: 0,
    rows: [],
    columns,
    reason,
    summary: {}
  };
}

function componentRow(row = {}) {
  return row;
}

function normalizeComponentAuditRow(row = {}) {
  return {
    priority: row.priority || "P2",
    component: row.component || "",
    issue: row.issue || "",
    status: row.status || "needs_evidence",
    url: row.url || "",
    evidence_source: row.evidence_source || "",
    observed: row.observed || "",
    impact: row.impact || "",
    recommended_action: row.recommended_action || "",
    check_scope: row.check_scope || "",
    acceptance_criteria: row.acceptance_criteria || "",
    validation_method: row.validation_method || "",
    confidence: row.confidence || "missing",
    decision_state: row.decision_state || legacyDecisionState(row.status || "needs_evidence"),
    evidence_class: row.evidence_class || "",
    rule_id: row.rule_id || "",
    page_type_status: row.page_type_status || "",
    demand_evidence_status: row.demand_evidence_status || "",
    schema_applicability_status: row.schema_applicability_status || "",
    automation_permission: row.automation_permission || ""
  };
}

function contentDecisionContext(rows = [], input = {}) {
  const pageTypeRows = [
    ...(Array.isArray(input.pageTypeRows) ? input.pageTypeRows : []),
    ...(Array.isArray(input.pageTypeAssignments) ? input.pageTypeAssignments : [])
  ];
  const explicitTypes = normalizeStringList(input.pageType || input.pageTypes || []);
  const mappedUrls = new Set(pageTypeRows.map((row) => normalizeUrl(row && row.url || "")).filter(Boolean));
  const relevantUrls = rows.map((row) => normalizeUrl(row && row.url || "")).filter(Boolean);
  const allRowsMapped = relevantUrls.length > 0 && relevantUrls.every((url) => mappedUrls.has(url));
  const pageTypeStatus = explicitTypes.length || allRowsMapped ? "available" : "unknown";
  const demandRows = [
    ...(Array.isArray(input.demandEvidenceRows) ? input.demandEvidenceRows : []),
    ...(Array.isArray(input.serpEvidenceRows) ? input.serpEvidenceRows : []),
    ...(Array.isArray(input.keywordRows) ? input.keywordRows : []),
    ...(Array.isArray(input.gscPerformanceRows) ? input.gscPerformanceRows : [])
  ];
  const explicitDemand = materialDemandEvidence(input.demandEvidence);
  const demandEvidenceStatus = explicitDemand || demandRows.some(materialDemandEvidence) ? "available" : "unknown";
  const complete = pageTypeStatus === "available" && demandEvidenceStatus === "available";
  return {
    complete,
    pageTypeStatus,
    demandEvidenceStatus,
    observed: `page_type=${pageTypeStatus}; demand_evidence=${demandEvidenceStatus}.`
  };
}

function numericEvidence(value) {
  if (value == null || String(value).trim() === "") return false;
  return Number.isFinite(Number(value));
}

function contentEligibleRows(rows = []) {
  return rows.filter((row) => {
    if (!row || !row.url) return false;
    if (!numericEvidence(row.status_code) || Number(row.status_code) !== 200) return false;
    if (row.error || row.crawl_error) return false;
    return true;
  });
}

function effectiveContentObservation(row = {}) {
  const changed = new Set(String(row.render_changed_fields || "").split("|").filter(Boolean));
  const observedRendered = ["available", "partial"].includes(String(row.render_capture_state || ""))
    && row.render_comparison === "observed_render_delta";
  if (!observedRendered) return { ...row, observation_basis: "raw_html" };
  const useRendered = (field, renderedField, changedField = field) => changed.has(changedField)
    && row[renderedField] !== "" && row[renderedField] != null
    ? row[renderedField]
    : row[field];
  return {
    ...row,
    meta_description: useRendered("meta_description", "rendered_meta_description", "description"),
    h1_count: useRendered("h1_count", "rendered_h1_count", "h1Count"),
    word_count: useRendered("word_count", "rendered_word_count", "wordCount"),
    schema_types: useRendered("schema_types", "rendered_schema_types", "schemaTypes"),
    invalid_schema_count: useRendered("invalid_schema_count", "rendered_invalid_schema_count", "invalidSchemaCount"),
    observation_basis: "raw_html_plus_observed_rendered_delta",
    requires_render_manual_review: true
  };
}

function wordCountMethod(row = {}) {
  const declared = String(row.word_count_method || "").trim().toLowerCase();
  if (declared) return declared;
  const language = String(row.content_language || localeFromPath(row.url) || "").toLowerCase();
  if (/^(zh|ja|ko)(?:-|$)/.test(language)) return "unknown";
  return numericEvidence(row.word_count) ? "whitespace_tokens" : "unknown";
}

function wordCountComparable(row = {}) {
  if (!numericEvidence(row.word_count)) return false;
  return ["whitespace_tokens", "whitespace_words", "word_tokens"].includes(wordCountMethod(row));
}

function inferWordCountMethod(page = {}) {
  const language = inferContentLanguage(page);
  if (/^(zh|ja|ko)(?:-|$)/i.test(language)) return "unknown";
  return page.wordCount != null || page.word_count != null ? "whitespace_tokens" : "unknown";
}

function inferContentLanguage(page = {}) {
  const explicit = String(page.lang || page.language || "").trim().toLowerCase();
  return explicit || localeFromPath(page.url || "");
}

function schemaReviewApplicable(input = {}) {
  if (input.schemaApplicable === true || input.structuredDataExpected === true) return true;
  return normalizeStringList(input.requiredSchemaTypes || input.schemaExpectedTypes || []).length > 0;
}

function materialDemandEvidence(value) {
  if (!value || typeof value !== "object") return false;
  const source = String(value.source || value.sourceType || value.kind || "").trim();
  const scope = String(value.scope || value.query || value.keyword || value.page || value.url || value.segment || "").trim();
  const date = String(value.capturedAt || value.date || value.from || value.to || value.window || "").trim();
  const metrics = [value.impressions, value.clicks, value.volume, value.position, value.rank, value.rows]
    .some((item) => item != null && item !== "" && (Array.isArray(item) ? item.length > 0 : true));
  return Boolean(source && (scope || date || metrics));
}

function legacyDecisionState(status) {
  return {
    pass: "pass",
    fail: "action_required",
    warning: "manual_review",
    needs_evidence: "needs_data",
    action_required: "action_required",
    needs_data: "needs_data",
    manual_review: "manual_review",
    not_applicable: "not_applicable"
  }[status] || "needs_data";
}

function findHomeRow(rows = [], input = {}) {
  const start = normalizeUrl(input.startUrl || input.url || input.site || "");
  const host = normalizeHost(input.host || input.site || input.startUrl || "");
  const rootCanonical = rows.find((row) => normalizeHost(row.url) === host && row.canonical && isHomeLike(row.canonical));
  return rows.find((row) => normalizeUrl(row.requested_url) === start)
    || rows.find((row) => row.requested_url && normalizeHost(row.requested_url) === host && isHomeLike(row.requested_url))
    || rows.find((row) => normalizeUrl(row.url) === start)
    || rows.find((row) => normalizeHost(row.url) === host && isHomeLike(row.url))
    || rootCanonical
    || rows.find((row) => isHomeLike(row.url))
    || null;
}

function isHomeLike(value) {
  try {
    const parsed = new URL(value);
    return parsed.pathname === "/" || parsed.pathname === "";
  } catch (_error) {
    return /^\/?$/.test(String(value || ""));
  }
}

function duplicateGroups(rows = [], key) {
  const map = new Map();
  rows.forEach((row) => {
    const value = String(row[key] || "").trim().toLowerCase();
    if (!value) return;
    const group = map.get(value) || [];
    group.push(row);
    map.set(value, group);
  });
  return Array.from(map.values()).filter((group) => group.length > 1);
}

function truthy(value) {
  if (typeof value === "boolean") return value;
  return /^(true|yes|1|y)$/i.test(String(value || ""));
}

function triStateBoolean(value) {
  if (typeof value === "boolean") return value;
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (["true", "yes", "y", "1", "present", "observed", "fires", "fired"].includes(text)) return true;
  if (["false", "no", "n", "0", "missing", "absent", "not observed", "did not fire"].includes(text)) return false;
  return null;
}

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

function evidenceAnyAvailable(...items) {
  return items.some((item) => item && item.status === "available");
}

function evidenceRowsAvailable(item = {}) {
  return item && ["available", "partial"].includes(item.status) && Array.isArray(item.rows) && item.rows.some((row) => !row.crawl_error && row.fetch_state !== "unavailable");
}

function crawlCoverageState(evidence = {}) {
  const declared = String(evidence.source && evidence.source.evidenceStatus || evidence.coverage && evidence.coverage.evidenceStatus || evidence.status || "").toLowerCase();
  return ["available", "partial", "unavailable"].includes(declared) ? declared : "needs_data";
}

function crawlGraphCoverageState(evidence = {}) {
  const declared = String(
    evidence.source && (evidence.source.graphEvidenceStatus || evidence.source.linkGraphEvidenceStatus)
    || evidence.coverage && (evidence.coverage.graphEvidenceStatus || evidence.coverage.linkGraphEvidenceStatus)
    || ""
  ).toLowerCase();
  if (["available", "partial", "unavailable"].includes(declared)) return declared;
  const crawlState = crawlCoverageState(evidence);
  return crawlState === "available" && evidence.graphEvidenceProvided === true ? "available" : crawlState === "unavailable" ? "unavailable" : "needs_data";
}

function crawlRowsAvailable(evidence = {}, eligibleRows = evidence.rows || []) {
  return evidenceRowsAvailable(evidence) && Array.isArray(eligibleRows) && eligibleRows.length > 0;
}

function evidenceAnyRowsAvailable(...items) {
  return items.some((item) => evidenceRowsAvailable(item));
}

function localeFromPath(value) {
  const path = pathFromUrl(value);
  const match = path.match(/^\/([a-z]{2}(?:-[a-z]{2})?)(?:\/|$)/i);
  if (!match) return "";
  const locale = match[1].toLowerCase();
  return /^(en|zh|ja|ko|de|es|fr|it|pt|ru|tr|nl|pl|ar|id|th|vi)(?:-[a-z]{2})?$/.test(locale) ? locale : "";
}

function inferPageType(value) {
  const path = pathFromUrl(value).toLowerCase();
  if (!path || path === "/") return "homepage";
  if (/pricing|price|plans/.test(path)) return "pricing";
  if (/solution|solutions|use-case|usecase/.test(path)) return "solution";
  if (/tool|tools|generator|checker|calculator/.test(path)) return "tool";
  if (/blog|article|post/.test(path)) return "blog";
  if (/list|lists|collection|directory|character|detail/.test(path)) return "lists_detail";
  return "other";
}

function priorityScore(value) {
  return { P0: 0, P1: 1, P2: 2, P3: 3, ok: 4, accepted: 5 }[value] ?? 9;
}

function buildEvidenceSummary({ crawlEvidence, gscEvidence, performanceEvidence, logEvidence, componentAudit }) {
  const componentRows = componentAudit && Array.isArray(componentAudit.rows) ? componentAudit.rows : [];
  return {
    crawlRows: observedRowCount(crawlEvidence),
    gscRows: observedRowCount(gscEvidence),
    performanceRows: observedRowCount(performanceEvidence),
    logRows: observedRowCount(logEvidence),
    componentAuditRows: observedRowCount(componentAudit),
    missingEvidence: [
      evidenceRowsAvailable(crawlEvidence) ? "" : "crawl",
      evidenceRowsAvailable(gscEvidence) ? "" : "gsc",
      evidenceRowsAvailable(performanceEvidence) ? "" : "performance",
      evidenceRowsAvailable(logEvidence) ? "" : "logs"
    ].filter(Boolean),
    p0Signals: {
      crawlNon200: legacyObservedValue(crawlEvidence, "non200"),
      gscNotIndexed: legacyGscNotIndexedValue(gscEvidence),
      poorCwv: legacyObservedValue(performanceEvidence, "poorCwv"),
      googlebot5xx: legacyObservedValue(logEvidence, "googlebotErrors"),
      componentP0: componentAudit && componentAudit.summary ? componentAudit.summary.p0 : null,
      componentP1: componentAudit && componentAudit.summary ? componentAudit.summary.p1 : null,
      boundary: "Legacy alias retained for compatibility. Non-200, not-indexed, CWV and P1 counts are observations, not automatically SEO P0 blockers; null means unknown."
    },
    decisionSignals: {
      directProductionFailures: evidenceSignal(logEvidence, "googlebotErrors"),
      crawlStatusObservations: evidenceSignal(crawlEvidence, "non200"),
      indexCoverageObservations: indexCoverageSignal(gscEvidence),
      fieldCwvPoorObservations: performanceFieldSignal(performanceEvidence),
      componentP0: componentDecisionSignal(componentRows, "P0"),
      componentP1: componentDecisionSignal(componentRows, "P1")
    },
    signalStates: {
      crawlNon200: evidenceSignal(crawlEvidence, "non200"),
      gscNotIndexed: indexCoverageSignal(gscEvidence),
      poorCwv: performanceFieldSignal(performanceEvidence),
      googlebot5xx: evidenceSignal(logEvidence, "googlebotErrors"),
      actionableComponentP0: componentDecisionSignal(componentRows, "P0"),
      actionableComponentP1: componentDecisionSignal(componentRows, "P1")
    }
  };
}

function observedRowCount(evidence) {
  if (!evidence || !["available", "partial"].includes(evidence.status)) return null;
  const value = Number(evidence.rowCount);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function legacyObservedValue(evidence = {}, key) {
  if (!evidenceRowsAvailable(evidence)) return null;
  const raw = evidence.summary && evidence.summary[key];
  return raw == null || raw === "" ? null : Number(raw);
}

function legacyGscNotIndexedValue(evidence = {}) {
  if (!evidenceRowsAvailable(evidence) || Number(evidence.summary && evidence.summary.unknown || 0) > 0) return null;
  return legacyObservedValue(evidence, "notIndexed");
}

function indexCoverageSignal(evidence = {}) {
  const unknown = Number(evidence.summary && evidence.summary.unknown || 0);
  if (!evidenceRowsAvailable(evidence) || unknown > 0) {
    return { status: "needs_data", value: null, source: unknown > 0 ? "import_contains_unknown_index_states" : "missing" };
  }
  return evidenceSignal(evidence, "notIndexed");
}

function evidenceSignal(evidence = {}, key) {
  const available = evidenceRowsAvailable(evidence);
  const raw = evidence.summary && evidence.summary[key];
  return {
    status: available && raw != null && raw !== "" ? "observed" : "needs_data",
    value: available && raw != null && raw !== "" ? Number(raw) : null,
    source: available ? "imported_or_collected_evidence" : "missing"
  };
}

function performanceFieldSignal(evidence = {}) {
  const rows = Array.isArray(evidence.rows) ? evidence.rows : [];
  const fieldRows = rows.filter((row) => row.primary_metric_source === "field");
  return {
    status: evidence.status === "available" && fieldRows.length ? "observed" : "needs_data",
    value: evidence.status === "available" && fieldRows.length ? fieldRows.filter((row) => String(row.cwv_verdict || "").toLowerCase() === "poor").length : null,
    source: fieldRows.length ? "imported_field_performance_evidence" : "missing_field_evidence"
  };
}

function componentDecisionSignal(rows = [], priority) {
  const scoped = rows.filter((row) => row.priority === priority);
  const actionable = scoped.filter((row) => ["action_required", "blocked"].includes(row.decision_state));
  const onlyEvidenceGaps = scoped.length > 0 && actionable.length === 0 && scoped.every((row) => ["needs_data", "manual_review", "not_applicable"].includes(row.decision_state));
  return {
    status: scoped.length && !onlyEvidenceGaps ? "observed" : "needs_data",
    value: scoped.length && !onlyEvidenceGaps ? actionable.length : null,
    source: "component_audit_decision_state",
    totalPriorityRows: scoped.length
  };
}

function toCsv(rows = [], columns = []) {
  return [
    columns.map(csvEscape).join(","),
    ...rows.map((row) => columns.map((column) => csvEscape(row[column])).join(","))
  ].join("\n");
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function numberOrBlank(value) {
  if (value == null || String(value).trim() === "") return "";
  const parsed = Number(String(value).replace(/[,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : "";
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  return String(value || "").split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
}

function sum(values) {
  return values.reduce((total, value) => total + (Number(value) || 0), 0);
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href.replace(/\/$/, "");
  } catch (_error) {
    return String(value || "").split("#", 1)[0].replace(/\/$/, "");
  }
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname;
  } catch (_error) {
    return String(value || "").split("?", 1)[0];
  }
}

export {
  COMPONENT_AUDIT_COLUMNS,
  CRAWL_COLUMNS,
  GSC_COLUMNS,
  LOG_COLUMNS,
  PERFORMANCE_COLUMNS,
  buildCrawlEvidence,
  buildGscEvidence,
  buildLogEvidence,
  buildPerformanceEvidence,
  buildSeoComponentAudit,
  collectSeoEvidence,
  normalizeCrawlEvidenceRow,
  toCsv
};

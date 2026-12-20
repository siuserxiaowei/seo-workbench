import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { auditRenderingEvidenceTruth } from "./seo-workflow-tree.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const rules = JSON.parse(readFileSync(new URL("./references/seo-v2/rules.json", import.meta.url), "utf8")).rules;
const visibilityBranches = ["access", "indexability_canonical", "discovery", "interpretation", "index_worthiness"];
const remainingTrees = [
  ["demand_relevance_tree_v2", "Demand & Relevance Tree"],
  ["experience_conversion_tree_v2", "Experience & Conversion Tree"],
  ["authority_citation_tree_v2", "Authority & Citation Tree"],
  ["experiment_outcome_tree_v2", "Experiment & Outcome Tree"],
  ["governance_research_tree_v2", "Governance & Research Tree"]
];

function normalizeHost(value = "") {
  const text = String(value || "").trim().toLowerCase();
  if (!text) return "";
  try { return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`).hostname; } catch { return text.replace(/^https?:\/\//, "").split("/")[0].split(":")[0]; }
}
function latestForHost(rows = [], host = "") {
  const normalizedHost = normalizeHost(host);
  return rows.filter((row) => !normalizedHost || normalizeHost(row.host || row.site) === normalizedHost).sort((a, b) => String(b.generatedAt || b.createdAt || "").localeCompare(String(a.generatedAt || a.createdAt || "")))[0] || null;
}
function statusGate(status, ruleId, evidenceRefs, reason, nextAction, confidence = "medium", automationPermission = "propose") {
  return { status, ruleIds: [ruleId], evidenceRefs: evidenceRefs.filter(Boolean), reason, nextAction, confidence, automationPermission };
}
function byRule(branchId) { return rules.find((rule) => rule.branchId === branchId)?.ruleId || `unregistered_${branchId}`; }
function directNoindex(audit) {
  if (audit?.evidenceOrigin !== "local_runtime") return [];
  const pages = Array.isArray(audit?.pages) ? audit.pages : [];
  return pages.filter((page) => page.noindex === true || /\bnoindex\b/i.test(String(page.robots || page.metaRobots || "")) || /\bnoindex\b/i.test(String(page.xRobotsTag || page.headers?.["x-robots-tag"] || "")));
}
function directHttpFailures(audit) {
  if (audit?.evidenceOrigin !== "local_runtime") return [];
  const pages = Array.isArray(audit?.pages) ? audit.pages : [];
  return pages.filter((page) => Number.isInteger(page.statusCode) && page.statusCode >= 400 && (page.httpObserved === true || page.httpStatusObserved === true || page.fetchState === "available" || page.fetchState === "partial"));
}

export function buildSeoWorkflowTreeV2(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  // Hostless builds must not turn the newest record from another site into evidence.
  const siteAudit = host ? latestForHost(db.siteAudits, host) : null;
  const urlInventory = host ? latestForHost(db.urlInventories, host) : null;
  const sitemap = host ? latestForHost(db.sitemapDiagnostics, host) : null;
  const pageType = input.pageType || input.pageTypeAssignment?.pageType || "generic";
  const pageTypeSource = input.pageTypeAssignment?.source || "fallback";
  const noindexPages = directNoindex(siteAudit);
  const httpFailurePages = directHttpFailures(siteAudit);
  const renderTruth = siteAudit ? auditRenderingEvidenceTruth(siteAudit) : null;
  const gates = {
    access: !host
      ? statusGate("needs_data", byRule("access"), [], "A target host is required before V2 can select site evidence.", "Provide one normalized host; do not build a cross-site V2 snapshot.", "high")
      : !siteAudit
        ? statusGate("needs_data", byRule("access"), [], "No site-audit evidence exists for this host.", "Run a bounded crawl with raw HTTP evidence; request JavaScript rendering only when it is relevant.", "low")
      : siteAudit.evidenceOrigin !== "local_runtime"
        ? statusGate("needs_data", byRule("access"), [`site_audit:${siteAudit.id || "latest"}`], "The available site audit is imported or unverified, so it cannot support a direct access blocker.", "Run a local bounded crawl or independently verify the cited URLs before proposing production remediation.", "high")
      : httpFailurePages.length
        ? statusGate("action_required", byRule("access"), [`site_audit:${siteAudit.id || "latest"}`, ...httpFailurePages.slice(0, 20).map((page) => `url:${page.url || page.finalUrl || "unknown"}:http_${page.statusCode}`)], `${httpFailurePages.length} directly observed HTTP 4xx/5xx page(s) require production intent review.`, "Confirm the response and intended destination before proposing a restore, redirect, sitemap, or internal-link change.", "high")
        : renderTruth?.requested === true && renderTruth.evidenceStatus !== "available"
        ? statusGate("needs_data", byRule("access"), [`site_audit:${siteAudit.id || "latest"}`, `render_truth:${renderTruth.evidenceStatus}`], "JavaScript rendering was requested but the raw/rendered evidence contract is incomplete.", "Repair or repeat the local capture; do not infer Googlebot behavior from a partial browser run.", "high")
        : statusGate("pass", byRule("access"), [`site_audit:${siteAudit.id || "latest"}`], "Observed crawl evidence has no V2 access blocker in the available scope.", "Continue to indexability evidence; this is not an indexing or ranking conclusion.", "medium", "read"),
    indexability_canonical: !siteAudit
      ? statusGate("needs_data", byRule("indexability_canonical"), [], "No direct page-level indexability/canonical evidence exists.", "Collect raw headers and canonical observations.", "low")
      : siteAudit.evidenceOrigin !== "local_runtime"
        ? statusGate("needs_data", byRule("indexability_canonical"), [`site_audit:${siteAudit.id || "latest"}`], "The available indexability evidence is imported or unverified.", "Capture local raw headers or independently verify the affected URL before proposing a change.", "high")
      : noindexPages.length
      ? statusGate("action_required", byRule("indexability_canonical"), [`site_audit:${siteAudit?.id || "latest"}`, ...noindexPages.slice(0, 20).map((page) => `url:${page.url || page.finalUrl || "unknown"}`)], `${noindexPages.length} directly observed noindex/X-Robots page(s) require intent review.`, "Confirm whether each affected URL is intentionally excluded before proposing any change.", "high")
      : statusGate("manual_review", byRule("indexability_canonical"), [`site_audit:${siteAudit.id || "latest"}`], "No direct noindex evidence was found, but canonical clusters require page-type and duplicate-set context.", "Review canonical evidence against duplicates and selected primary URLs.", "medium"),
    discovery: !sitemap && !urlInventory
      ? statusGate("needs_data", byRule("discovery"), [], "Neither sitemap diagnostics nor URL inventory is available.", "Build both inventories before calling discovery complete.", "low")
      : statusGate("manual_review", byRule("discovery"), [sitemap && `sitemap:${sitemap.id || "latest"}`, urlInventory && `url_inventory:${urlInventory.id || "latest"}`], "Discovery evidence is present but V2 does not yet calculate an index-worthiness decision from partial inventories.", "Review non-200, redirect, orphan and sitemap-only URLs in the supplied inventories.", "medium"),
    interpretation: statusGate("not_applicable", byRule("interpretation"), [], "The V2 interpretation evaluator (schema/locale visible parity) is not implemented in this vertical slice.", "Use the existing schema and international modules as separate evidence; this branch cannot claim completeness.", "high", "read"),
    index_worthiness: pageTypeSource !== "manual"
      ? statusGate("needs_data", byRule("index_worthiness"), [`page_type:${pageType}:${pageTypeSource}`], "Page type is fallback or inferred; unapproved classification cannot authorize a blocker or indexing action.", "Approve a page-type mapping and join demand, uniqueness, internal-link and value evidence.", "high")
      : statusGate("needs_data", byRule("index_worthiness"), [`page_type:${pageType}:manual`], "Manual page type is available, but demand/value/unique-content evidence is not yet joined in V2.", "Supply page ownership, demand, uniqueness and internal discovery evidence.", "high")
  };
  const visibility = { treeId: "visibility_tree_v2", name: "Visibility Tree", implementationState: "vertical_slice", branches: visibilityBranches.map((branchId) => ({ branchId, ...gates[branchId] })) };
  const unavailable = remainingTrees.map(([treeId, name]) => ({ treeId, name, implementationState: "not_implemented", branches: [{ branchId: "not_implemented", ...statusGate("not_applicable", "rule_registry_boundaries", [], "No evaluator is implemented for this tree in the V2 vertical slice.", "Do not infer a pass; use V1 modules only with their own evidence boundaries.", "high", "read") }] }));
  const all = visibility.branches;
  return {
    ok: true, schemaVersion: "2.0", id: input.id || `seo_workflow_tree_v2_${Date.now()}`, host, generatedAt: input.generatedAt || new Date().toISOString(),
    pageTypeAssignment: { pageType, source: pageTypeSource, confidence: input.pageTypeAssignment?.confidence || (pageTypeSource === "manual" ? "high" : "low") },
    trees: [visibility, ...unavailable],
    implementationState: "visibility_vertical_slice",
    legacyFallback: false,
    summary: { evaluatedGates: all.length, actionRequired: all.filter((gate) => gate.status === "action_required").length, needsData: all.filter((gate) => gate.status === "needs_data").length, strongestConclusion: httpFailurePages.length ? "Direct HTTP failure evidence requires review." : noindexPages.length ? "Direct noindex evidence requires review." : "V2 only evaluated the Visibility Tree vertical slice; remaining trees are explicitly not applicable." },
    integrity: ["Only implemented V2 gates are evaluated.", "Unknown and missing evidence remain needs_data.", "A local crawl does not prove Google indexing, ranking, traffic, or outcome.", "No V2 result grants write or publish permission."]
  };
}

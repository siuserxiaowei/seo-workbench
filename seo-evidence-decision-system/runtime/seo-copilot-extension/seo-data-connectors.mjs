const CONNECTORS = Object.freeze({
  local_crawl: { kind: "local_runtime", access: "available", surfaces: ["http", "robots", "sitemap", "canonical", "rendered_dom"], implementation: "site-crawler.mjs", requires: ["target_url"], mcp: null },
  gsc_service_account: { kind: "first_party_api", access: "configured_or_authorized", surfaces: ["gsc_search_analytics"], implementation: "scripts/sync-gsc-service-account.mjs", requires: ["service_account_key_path", "property_permission", "external_network"], mcp: null },
  gsc_csv_import: { kind: "user_import", access: "available", surfaces: ["gsc_search_analytics", "url_inspection"], implementation: "workbench-api.mjs", requires: ["user_export"], mcp: null },
  ga4_csv_import: { kind: "user_import", access: "available", surfaces: ["conversion"], implementation: "conversion-insights.mjs", requires: ["user_export"], mcp: null },
  semrush_csv_import: { kind: "user_import", access: "available", surfaces: ["keywords", "position_tracking", "backlinks"], implementation: "semrush-parsers.mjs", requires: ["licensed_user_export"], mcp: null },
  serp_csv_import: { kind: "user_import", access: "available", surfaces: ["serp_features", "competitor_serp", "ai_overview_presence"], implementation: "serp-evidence.mjs", requires: ["licensed_api_export_or_manual_sample"], mcp: null },
  log_csv_import: { kind: "user_import", access: "available", surfaces: ["server_logs"], implementation: "log-analysis.mjs", requires: ["server_or_cdn_export"], mcp: null },
  pagespeed_import: { kind: "user_import", access: "available", surfaces: ["cwv"], implementation: "pagespeed-insights.mjs", requires: ["psi_or_crux_export"], mcp: null },
  ai_observation_import: { kind: "user_import", access: "available", surfaces: ["ai_visibility"], implementation: "ai-visibility-intelligence.mjs", requires: ["dated_prompt_model_locale_answer_observation"], mcp: null }
});

const PROBLEMS = Object.freeze({
  indexing: { requiredSurfaces: ["http", "robots", "canonical", "sitemap", "url_inspection"], optionalSurfaces: ["rendered_dom", "server_logs"], conclusion: "Locate observed access/indexability evidence; it cannot prove Google indexing without authorized GSC evidence." },
  organic_decline: { requiredSurfaces: ["gsc_search_analytics"], optionalSurfaces: ["conversion", "server_logs", "serp_features"], conclusion: "Segment observed GSC data before attributing a decline." },
  keyword_page_ownership: { requiredSurfaces: ["keywords"], optionalSurfaces: ["gsc_search_analytics", "serp_features", "position_tracking"], conclusion: "Produce ownership candidates; new pages remain disabled unless separately authorized." },
  technical_remediation: { requiredSurfaces: ["http", "robots", "canonical", "sitemap"], optionalSurfaces: ["rendered_dom", "server_logs", "cwv"], conclusion: "Produce bounded proposals; no deploy or target mutation is granted." },
  migration: { requiredSurfaces: ["http", "canonical", "sitemap"], optionalSurfaces: ["server_logs", "gsc_search_analytics"], conclusion: "A redirect map and before/after inventories are still user inputs; no migration evaluator is implemented." },
  specialty: { requiredSurfaces: ["http"], optionalSurfaces: ["rendered_dom", "sitemap", "cwv"], conclusion: "Specialty-specific evaluator availability must be reported separately." },
  ai_visibility: { requiredSurfaces: ["ai_visibility"], optionalSurfaces: ["http"], conclusion: "Observed prompts are not a claim about training, citation, ranking, or broad provider coverage." }
});

function connectorFor(surface) { return Object.entries(CONNECTORS).filter(([, item]) => item.surfaces.includes(surface)).map(([id, item]) => ({ id, ...item })); }
export function buildSeoDataCapabilityMatrix(input = {}) {
  const problem = String(input.problem || "").trim();
  const definition = PROBLEMS[problem];
  if (!definition) return { ok: false, status: "blocked", reason: "Unknown problem type.", problems: Object.keys(PROBLEMS) };
  const configured = new Set(Array.isArray(input.configuredConnectors) ? input.configuredConnectors : []);
  const imported = new Set(Array.isArray(input.availableSurfaces) ? input.availableSurfaces : []);
  const surface = (name, required) => {
    const connectors = connectorFor(name);
    const available = imported.has(name);
    const connectorReady = connectors.some((item) => configured.has(item.id));
    return { surface: name, required, status: available ? "available" : connectorReady ? "connector_ready_needs_collection" : "needs_data", connectors, mcp: { status: "not_configured", reason: "No SEO MCP connector is registered in this runtime; do not claim MCP access." } };
  };
  const required = definition.requiredSurfaces.map((name) => surface(name, true));
  const optional = definition.optionalSurfaces.map((name) => surface(name, false));
  return { ok: true, problem, status: required.every((item) => item.status === "available") ? "ready_for_bounded_analysis" : "needs_data", conclusionBoundary: definition.conclusion, required, optional, availableConnectors: Object.keys(CONNECTORS), integrity: ["Connector configuration is not collected evidence.", "CSV/import surfaces remain user-provided evidence until provenance validation succeeds.", "No MCP is configured by this registry; no result may claim a live MCP query.", "External provider access, ranking, indexing and causal outcomes are never inferred from connector presence."] };
}
export { CONNECTORS, PROBLEMS };

import { buildSeoDataCapabilityMatrix } from "./seo-data-connectors.mjs";

const MODES = Object.freeze({
  quick_page_review: { requiredEvidence: ["active_dom"], allowedTrees: ["visibility_tree_v2"], specialty: null, problem: "technical_remediation" },
  site_audit: { requiredEvidence: ["bounded_crawl"], allowedTrees: ["visibility_tree_v2", "demand_relevance_tree_v2"], specialty: null, problem: "technical_remediation" },
  specialty: { requiredEvidence: ["page_type_assignment"], allowedTrees: ["visibility_tree_v2"], specialty: "required" },
  migration: { requiredEvidence: ["redirect_map", "prelaunch_inventory"], allowedTrees: ["visibility_tree_v2", "experiment_outcome_tree_v2"], specialty: "migration", problem: "migration" },
  international: { requiredEvidence: ["locale_profile", "hreflang_observations"], allowedTrees: ["visibility_tree_v2"], specialty: "international", problem: "specialty" },
  research_ingestion: { requiredEvidence: ["fixed_source", "claim_ledger"], allowedTrees: ["governance_research_tree_v2"], specialty: null },
  outcome_review: { requiredEvidence: ["intervention", "baseline", "metric_window"], allowedTrees: ["experiment_outcome_tree_v2"], specialty: null, problem: "organic_decline" }
});
const SPECIALTIES = Object.freeze({
  international: { requiredEvidence: ["locale_profile", "hreflang_observations"], existingModule: "international-seo.mjs" },
  ecommerce: { requiredEvidence: ["page_type_assignment", "product_or_category_inventory"], existingModule: null },
  migration: { requiredEvidence: ["redirect_map", "prelaunch_inventory"], existingModule: null },
  images: { requiredEvidence: ["image_inventory", "visible_context"], existingModule: "site-crawler.mjs" },
  video: { requiredEvidence: ["video_inventory", "visible_context"], existingModule: null },
  local_service: { requiredEvidence: ["local_profile", "service_area"], existingModule: "local-seo.mjs" },
  publisher_news: { requiredEvidence: ["article_inventory", "publication_timestamps"], existingModule: null },
  ugc: { requiredEvidence: ["page_type_assignment", "template_and_uniqueness_evidence"], existingModule: "content-quality.mjs" }
});

export function routeSeoMode(input = {}) {
  const mode = String(input.mode || "quick_page_review").trim();
  const definition = MODES[mode];
  if (!definition) return { status: "blocked", mode, reason: "Unknown SEO mode.", nextAction: "Choose a registered mode.", requiredEvidence: [] };
  const evidence = new Set(Array.isArray(input.evidenceTypes) ? input.evidenceTypes : []);
  const missing = definition.requiredEvidence.filter((item) => !evidence.has(item));
  const specialty = input.specialty ? SPECIALTIES[input.specialty] : null;
  if (definition.specialty === "required" && !specialty) return { status: "needs_data", mode, reason: "Specialty mode needs an approved specialty index.", nextAction: "Select international, ecommerce, migration, images, video, local_service, publisher_news, or ugc.", requiredEvidence: definition.requiredEvidence };
  const specialtyMissing = specialty ? specialty.requiredEvidence.filter((item) => !evidence.has(item)) : [];
  const collected = input.collectedEvidence === true;
  const dataCapability = definition.problem ? buildSeoDataCapabilityMatrix({ problem: definition.problem, configuredConnectors: input.configuredConnectors, availableSurfaces: collected ? input.availableSurfaces : [] }) : null;
  const dataMissing = dataCapability?.required.filter((item) => item.status !== "available").map((item) => item.surface) || [];
  return { status: missing.length || specialtyMissing.length || dataMissing.length ? "needs_data" : "ready", mode, specialty: input.specialty || null, requiredEvidence: [...definition.requiredEvidence, ...(specialty?.requiredEvidence || [])], missingEvidence: [...new Set([...missing, ...specialtyMissing, ...dataMissing])], allowedTrees: definition.allowedTrees, existingModule: specialty?.existingModule || null, dataCapability, boundary: "Routing trusts availableSurfaces only when a trusted caller sets collectedEvidence=true after host-scoped evidence validation. Routing grants no crawler, provider, apply, publish, indexing, ranking, or outcome capability." };
}

export function sourceFreshnessState(claim, at = new Date().toISOString()) {
  const due = Date.parse(claim?.reviewDueAt || "");
  if (!Number.isFinite(due)) return { status: "needs_data", reason: "reviewDueAt is missing or invalid." };
  return due < Date.parse(at) ? { status: "stale", reason: "Source requires review before active use." } : { status: "current", reason: "Source is within its declared review window." };
}

export { MODES, SPECIALTIES };

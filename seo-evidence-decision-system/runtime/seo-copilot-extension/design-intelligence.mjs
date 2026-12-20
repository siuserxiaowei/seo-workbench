import { createHash } from "node:crypto";

// GLOBAL-02-inspired, local-first source governance. This module deliberately
// plans and records collection; it does not fetch a remote source, bypass
// access controls, or store creative media.
const ACCESS = new Set(["public_no_login", "authorized_api", "paid_license", "policy_hold", "terms_review_required", "robots_disallowed"]);
const COLLECTION = new Set(["metadata_plus_deep_link", "public_api_allowed", "public_accessibility_frame_storage", "authorized_api_required", "paid_license_required", "policy_hold"]);
const ASSET = new Set(["none", "derived_features_only", "bounded_png_frame", "open_svg_with_license"]);
const SAFE_KINDS = new Set(["metadata", "rss", "sitemap", "public_page", "public_api", "open_icon"]);

function nonEmpty(value) { return typeof value === "string" && value.trim().length > 0; }
function sha256(value) { return createHash("sha256").update(String(value)).digest("hex"); }
function cleanUrl(value) { try { const url = new URL(String(value)); return ["http:", "https:"].includes(url.protocol) ? url.toString() : null; } catch { return null; } }
function id(value) { return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

export function validateDesignSource(input = {}) {
  const source = {
    // The popup deliberately asks for the human-readable name rather than an
    // implementation detail.  Keep the registry key deterministic by deriving
    // it from an explicit key, then name, then URL; the API still rejects a
    // duplicate instead of silently changing an existing policy row.
    sourceKey: id(input.sourceKey || input.name || input.url), name: String(input.name || "").trim(), kind: String(input.kind || "metadata").trim(),
    url: cleanUrl(input.url), fetchUrl: cleanUrl(input.fetchUrl || input.url), accessMode: String(input.accessMode || "public_no_login"),
    collectionPolicy: String(input.collectionPolicy || "metadata_plus_deep_link"), assetStoragePolicy: String(input.assetStoragePolicy || "none"),
    licenseUrl: input.licenseUrl ? cleanUrl(input.licenseUrl) : null, allowedUse: String(input.allowedUse || "internal_reference_only").trim(),
    status: String(input.status || "pending_review"), createdAt: input.createdAt || new Date().toISOString()
  };
  const errors = [];
  if (!source.sourceKey) errors.push("sourceKey could not be derived from sourceKey, name, or URL");
  if (!source.name) errors.push("name is required");
  if (!SAFE_KINDS.has(source.kind)) errors.push("kind must be metadata, rss, sitemap, public_page, public_api, or open_icon");
  if (!source.url || !source.fetchUrl) errors.push("url and fetchUrl must be HTTP(S)");
  if (!ACCESS.has(source.accessMode)) errors.push("accessMode is not recognized");
  if (!COLLECTION.has(source.collectionPolicy)) errors.push("collectionPolicy is not recognized");
  if (!ASSET.has(source.assetStoragePolicy)) errors.push("assetStoragePolicy is not recognized");
  if (source.accessMode !== "public_no_login" && source.collectionPolicy !== "policy_hold" && source.collectionPolicy !== "authorized_api_required" && source.collectionPolicy !== "paid_license_required") errors.push("non-public sources must remain policy-held or use their authorized collection lane");
  if (source.assetStoragePolicy === "bounded_png_frame" && source.accessMode !== "public_no_login") errors.push("bounded PNG frames require a public no-login source and separate run-time approval");
  if (source.assetStoragePolicy === "open_svg_with_license" && !source.licenseUrl) errors.push("open SVG storage requires licenseUrl evidence");
  return { ok: errors.length === 0, errors, source: { ...source, sourceHash: `sha256:${sha256(JSON.stringify(source))}` } };
}

export function buildDesignCollectionPlan(sources = [], input = {}) {
  const limit = Math.max(1, Math.min(Number(input.limit) || 20, 50));
  const lane = String(input.lane || "raw_daily");
  const eligible = sources.filter((source) => source.status !== "retired" && source.accessMode === "public_no_login" && ["metadata_plus_deep_link", "public_api_allowed"].includes(source.collectionPolicy));
  const selected = eligible.slice(0, limit).map((source) => ({ sourceKey: source.sourceKey, fetchUrl: source.fetchUrl, collectionPolicy: source.collectionPolicy, assetStoragePolicy: source.assetStoragePolicy }));
  return {
    ok: true, id: `design_collection_plan_${Date.now()}`, lane, generatedAt: new Date().toISOString(), limit,
    selected, skipped: sources.filter((source) => !eligible.includes(source)).map((source) => ({ sourceKey: source.sourceKey, reason: source.accessMode === "public_no_login" ? "policy_not_collectable" : source.accessMode })),
    integrity: ["This is a bounded local collection plan, not a network run.", "No login, paid, policy-held, robots-disallowed, or challenged source is selected.", "The plan permits metadata/deep links only; it does not authorize storing creative media, code, UI kits, datasets, or source archives."]
  };
}

export function buildDesignCollectionReceipt(input = {}) {
  const sourceKey = id(input.sourceKey);
  const bodyHash = String(input.bodyHash || "").replace(/^sha256:/, "");
  const collectedAt = String(input.collectedAt || new Date().toISOString());
  const errors = [];
  if (!sourceKey) errors.push("sourceKey is required");
  if (!/^[a-f0-9]{64}$/.test(bodyHash)) errors.push("bodyHash must be sha256:<64 hex> or 64 hex; do not submit source bodies through this endpoint");
  if (!/^\d{4}-\d{2}-\d{2}T/.test(collectedAt)) errors.push("collectedAt must be ISO date-time");
  return {
    ok: errors.length === 0, errors,
    receipt: errors.length ? null : { id: `design_receipt_${Date.now()}`, sourceKey, collectedAt, bodyHash: `sha256:${bodyHash}`, url: cleanUrl(input.url), responseState: String(input.responseState || "observed"), mediaStored: false, source: "design_intelligence_manual_receipt", boundary: "Hash-bound metadata receipt only; remote body, screenshot, credentials, cookies, and creative media are not stored." }
  };
}

export function buildDesignIntelligenceSnapshot(db = {}) {
  const sources = Array.isArray(db.designSources) ? db.designSources : [];
  const receipts = Array.isArray(db.designCollectionReceipts) ? db.designCollectionReceipts : [];
  const keys = new Map();
  sources.forEach((source) => keys.set(source.sourceKey, (keys.get(source.sourceKey) || 0) + 1));
  const duplicates = [...keys.entries()].filter(([, count]) => count > 1).map(([sourceKey, count]) => ({ sourceKey, count }));
  const policyHold = sources.filter((source) => source.accessMode !== "public_no_login" || source.collectionPolicy === "policy_hold").length;
  const publicEligible = sources.filter((source) => source.accessMode === "public_no_login" && ["metadata_plus_deep_link", "public_api_allowed"].includes(source.collectionPolicy)).length;
  return { ok: true, generatedAt: new Date().toISOString(), sources, receipts, summary: { sources: sources.length, publicEligible, policyHold, receipts: receipts.length, duplicates: duplicates.length }, duplicates, qualityFindings: [...duplicates.map((item) => ({ severity: "warning", type: "duplicate_source_key", ...item })), ...sources.filter((source) => source.assetStoragePolicy === "open_svg_with_license" && !source.licenseUrl).map((source) => ({ severity: "error", type: "missing_license_evidence", sourceKey: source.sourceKey }))], integrity: ["GLOBAL-02 patterns are adapted as source governance, not copied website assets.", "Public metadata and deep links may be planned; collection remains a separately authorized execution.", "No source row proves a design fact, SEO outcome, license grant, or permission to reproduce a third-party interface."] };
}

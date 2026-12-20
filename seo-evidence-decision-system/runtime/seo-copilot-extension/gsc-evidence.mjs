import { createHash } from "node:crypto";

const GSC_PROVENANCE_CONTRACT = "gsc_traffic_provenance";
const GSC_PROVENANCE_SCHEMA_VERSION = "2.0";
const GSC_PROVIDER = "google_search_console";
const GSC_PARSER = Object.freeze({ id: "workbench_gsc_traffic_normalizer", version: "2.0" });
const COLLECTION_MODES = new Set([
  "user_imported_gsc_export",
  "provider_api",
  "verified_local_sqlite"
]);
const TRUSTED_COLLECTION_MODES = new Set(["provider_api", "verified_local_sqlite"]);

function buildGscTrafficProvenance(snapshot = {}, options = {}) {
  const declared = objectValue(snapshot.provenance || snapshot.gscProvenance);
  const trusted = objectValue(options.trustedCollection);
  const collectionMode = normalizeCollectionMode(
    trusted.collectionMode || declared.collectionMode
  );
  if (!collectionMode) return null;

  const provider = GSC_PROVIDER;
  const property = text(trusted.property || declared.property || snapshot.property || snapshot.site || snapshot.host);
  const sourceSnapshotHash = hashGscTrafficSnapshot(snapshot, { provider, property, collectionMode });
  const declaredArtifact = objectValue(declared.sourceArtifact);
  const trustedArtifact = objectValue(trusted.sourceArtifact);
  const sourceArtifact = normalizeSourceArtifact(
    Object.keys(trustedArtifact).length ? trustedArtifact : declaredArtifact,
    sourceSnapshotHash,
    collectionMode,
    snapshot
  );
  const parser = {
    id: text(trusted.parserId || declared.parser?.id) || GSC_PARSER.id,
    version: text(trusted.parserVersion || declared.parser?.version) || GSC_PARSER.version
  };
  const verification = normalizeVerification({
    collectionMode,
    sourceSnapshotHash,
    trusted,
    declared: objectValue(declared.verification),
    sourceArtifact
  });

  return {
    schemaVersion: GSC_PROVENANCE_SCHEMA_VERSION,
    contract: GSC_PROVENANCE_CONTRACT,
    provider,
    property: property || null,
    collectionMode,
    sourceArtifact,
    sourceSnapshotHash,
    parser,
    verification,
    providerVerified: verification.status === "provider_verified",
    evidenceTier: verification.status === "provider_verified"
      ? "provider_verified"
      : collectionMode === "user_imported_gsc_export"
        ? "imported_export"
        : "unverified",
    boundary: verification.status === "provider_verified"
      ? "The artifact proves this Workbench collection path and snapshot binding; it does not prove Google ranking impact, causality, or that the property owner supplied complete data."
      : collectionMode === "user_imported_gsc_export"
        ? "This is a parsed user-supplied export. Its hash and parser receipt prove the normalized local import artifact, not the raw file, provider identity, property ownership, completeness, or a live Google API response."
        : "The declared provider collection did not resolve a valid Workbench verification artifact. It remains unverified and cannot be relabeled as a user import or provider-verified evidence."
  };
}

function normalizeVerification({ collectionMode, sourceSnapshotHash, trusted, declared, sourceArtifact }) {
  if (!TRUSTED_COLLECTION_MODES.has(collectionMode)) {
    return {
      status: "imported_export",
      artifactResolved: true,
      artifactId: `import:${sourceArtifact.sha256.slice(0, 16)}`,
      artifactHash: sourceArtifact.sha256,
      assertions: { total: 1, passed: 1, failed: 0, scope: "local_parse_and_snapshot_hash" },
      binding: { sourceSnapshotHash },
      independence: "same_process"
    };
  }

  const artifact = objectValue(trusted.verificationArtifact);
  const assertions = normalizeAssertions(artifact.assertions || trusted.assertions);
  const artifactHash = normalizeSha256(artifact.sha256 || artifact.artifactHash);
  const artifactId = text(artifact.id || artifact.artifactId);
  const bindingHash = normalizeSha256(artifact.binding?.sourceSnapshotHash || trusted.sourceSnapshotHash || sourceSnapshotHash);
  const trustedIssuer = text(trusted.issuer);
  const resolved = artifact.resolved === true;
  const accepted = trustedIssuer === "workbench_server"
    && resolved
    && Boolean(artifactId)
    && Boolean(artifactHash)
    && bindingHash === sourceSnapshotHash
    && assertions.total > 0
    && assertions.passed === assertions.total
    && assertions.failed === 0;
  return {
    status: accepted ? "provider_verified" : "needs_data",
    artifactResolved: resolved,
    artifactId: artifactId || null,
    artifactHash: artifactHash || null,
    assertions,
    binding: { sourceSnapshotHash: bindingHash || null },
    independence: text(artifact.independence || trusted.independence) || "separate_process",
    issuer: trustedIssuer || null,
    reason: accepted ? null : "Trusted collection requires a resolved, hash-bound Workbench artifact with nonzero passing assertions."
  };
}

function classifyGscTrafficProvenance(snapshot = {}) {
  const provenance = objectValue(snapshot.provenance || snapshot.gscProvenance);
  const base = {
    usable: false,
    providerVerified: false,
    evidenceTier: "unverified",
    collectionMode: null,
    reason: "missing_gsc_provenance"
  };
  if (provenance.schemaVersion !== GSC_PROVENANCE_SCHEMA_VERSION
    || provenance.contract !== GSC_PROVENANCE_CONTRACT
    || provenance.provider !== GSC_PROVIDER
    || !COLLECTION_MODES.has(provenance.collectionMode)) return base;
  const expectedHash = hashGscTrafficSnapshot(snapshot, {
    provider: provenance.provider,
    property: provenance.property || "",
    collectionMode: provenance.collectionMode
  });
  if (normalizeSha256(provenance.sourceSnapshotHash) !== expectedHash) {
    return { ...base, collectionMode: provenance.collectionMode, reason: "source_snapshot_hash_mismatch" };
  }
  const parser = objectValue(provenance.parser);
  if (!text(parser.id) || !text(parser.version)) {
    return { ...base, collectionMode: provenance.collectionMode, reason: "missing_parser_identity" };
  }
  const verification = objectValue(provenance.verification);
  const assertions = normalizeAssertions(verification.assertions);
  const bindingHash = normalizeSha256(verification.binding?.sourceSnapshotHash);
  if (bindingHash !== expectedHash || assertions.total <= 0 || assertions.failed !== 0 || assertions.passed !== assertions.total) {
    return { ...base, collectionMode: provenance.collectionMode, reason: "invalid_verification_binding_or_assertions" };
  }
  if (provenance.collectionMode === "user_imported_gsc_export") {
    const sourceArtifact = objectValue(provenance.sourceArtifact);
    if (verification.status !== "imported_export" || verification.artifactResolved !== true || !normalizeSha256(sourceArtifact.sha256)) {
      return { ...base, collectionMode: provenance.collectionMode, reason: "invalid_import_artifact" };
    }
    return {
      usable: true,
      providerVerified: false,
      evidenceTier: "imported_export",
      collectionMode: provenance.collectionMode,
      reason: "hash_bound_user_import"
    };
  }
  const providerVerified = verification.status === "provider_verified"
    && verification.artifactResolved === true
    && verification.issuer === "workbench_server"
    && Boolean(text(verification.artifactId))
    && Boolean(normalizeSha256(verification.artifactHash));
  return providerVerified
    ? { usable: true, providerVerified: true, evidenceTier: "provider_verified", collectionMode: provenance.collectionMode, reason: "resolved_workbench_collection_artifact" }
    : { ...base, collectionMode: provenance.collectionMode, reason: "provider_artifact_not_resolved" };
}

function hashGscTrafficSnapshot(snapshot = {}, identity = {}) {
  const payload = {
    provider: identity.provider || GSC_PROVIDER,
    property: identity.property || "",
    collectionMode: identity.collectionMode || "",
    capturedAt: snapshot.capturedAt || snapshot.generatedAt || "",
    dateRange: snapshot.dateRange || null,
    host: normalizeHost(snapshot.host || snapshot.site || snapshot.url || ""),
    rows: normalizeRowsForHash(snapshot.rows),
    totals: normalizeTotalsForHash(snapshot.totals)
  };
  return sha256(canonicalJson(payload));
}

function normalizeSourceArtifact(value, sourceSnapshotHash, collectionMode, snapshot) {
  const suppliedHash = normalizeSha256(value.sha256 || value.hash);
  const imported = collectionMode === "user_imported_gsc_export";
  return {
    id: text(value.id) || `${collectionMode}:${sourceSnapshotHash.slice(0, 16)}`,
    kind: imported ? "normalized_import_payload" : text(value.kind) || (collectionMode === "verified_local_sqlite" ? "sqlite_snapshot" : "provider_response"),
    name: text(value.name || value.fileName) || null,
    size: optionalNonnegativeInteger(value.size),
    sha256: imported ? sourceSnapshotHash : suppliedHash || sourceSnapshotHash,
    hashScope: imported ? "normalized_snapshot" : text(value.hashScope) || "resolved_collection_artifact",
    declaredRawFileHash: imported ? suppliedHash || null : null,
    rawFileArtifactResolved: imported ? false : null,
    capturedAt: text(value.capturedAt || snapshot.capturedAt || snapshot.generatedAt) || null
  };
}

function normalizeRowsForHash(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    query: text(row.query || row.keyword),
    page: text(row.page || row.url),
    clicks: metric(row.clicks),
    impressions: metric(row.impressions),
    ctr: metric(row.ctr),
    position: metric(row.position ?? row.avgPosition ?? row.avg_position),
    country: text(row.country),
    device: text(row.device),
    date: text(row.date || row.observed_date || row.captured_at)
  }));
}

function normalizeTotalsForHash(totals = {}) {
  return {
    clicks: metric(totals.clicks),
    impressions: metric(totals.impressions),
    ctr: metric(totals.ctr),
    avgPosition: metric(totals.avgPosition ?? totals.avg_position ?? totals.position)
  };
}

function normalizeAssertions(value = {}) {
  const row = objectValue(value);
  const total = optionalNonnegativeInteger(row.total) ?? 0;
  const failed = optionalNonnegativeInteger(row.failed) ?? 0;
  const passed = optionalNonnegativeInteger(row.passed) ?? Math.max(0, total - failed);
  return { total, passed, failed, scope: text(row.scope) || null };
}

function normalizeCollectionMode(value) {
  const mode = text(value).toLowerCase();
  return COLLECTION_MODES.has(mode) ? mode : "";
}

function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonical JSON cannot contain non-finite numbers");
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  throw new Error(`canonical JSON cannot contain ${typeof value}`);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeSha256(value) {
  const hash = text(value).toLowerCase().replace(/^sha256:/, "");
  return /^[a-f0-9]{64}$/.test(hash) ? hash : "";
}

function normalizeHost(value) {
  return text(value).toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function metric(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function optionalNonnegativeInteger(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function text(value) {
  return String(value == null ? "" : value).trim();
}

export {
  COLLECTION_MODES,
  GSC_PROVENANCE_CONTRACT,
  GSC_PROVENANCE_SCHEMA_VERSION,
  buildGscTrafficProvenance,
  classifyGscTrafficProvenance,
  hashGscTrafficSnapshot
};

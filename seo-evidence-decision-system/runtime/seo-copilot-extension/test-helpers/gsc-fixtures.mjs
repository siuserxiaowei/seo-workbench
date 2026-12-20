import { buildGscTrafficProvenance, classifyGscTrafficProvenance, hashGscTrafficSnapshot } from "../gsc-evidence.mjs";
import { createHash } from "node:crypto";

function gscImportedSnapshot(input = {}) {
  return attachGscProvenance(input, { collectionMode: "user_imported_gsc_export" });
}

function gscImportedSnapshotWithDeclaredRawHash(input = {}, declaredRawFileHash = "f".repeat(64)) {
  return attachGscProvenance({
    ...input,
    sourceArtifact: {
      ...(input.sourceArtifact || {}),
      kind: "client_claimed_raw_file",
      sha256: declaredRawFileHash
    }
  }, { collectionMode: "user_imported_gsc_export" });
}

function gscProviderSnapshot(input = {}, options = {}) {
  const collectionMode = options.collectionMode || "provider_api";
  const property = options.property || input.property || input.site || input.host || "";
  const base = { ...input, property };
  const sourceSnapshotHash = hashGscTrafficSnapshot(base, {
    provider: "google_search_console",
    property,
    collectionMode
  });
  const assertions = { total: 4, passed: 4, failed: 0, scope: "fixture_provider_collection_and_binding" };
  const artifactPayload = JSON.stringify({ collectionMode, property, sourceSnapshotHash, assertions });
  return attachGscProvenance(base, {
    trustedCollection: {
      issuer: "workbench_server",
      collectionMode,
      property,
      parserId: "fixture_gsc_parser",
      parserVersion: "2.0",
      sourceSnapshotHash,
      sourceArtifact: { id: `fixture-source:${sourceSnapshotHash.slice(0, 16)}`, sha256: sourceSnapshotHash },
      assertions,
      verificationArtifact: {
        id: `fixture-verification:${sourceSnapshotHash.slice(0, 16)}`,
        sha256: createHash("sha256").update(artifactPayload).digest("hex"),
        resolved: true,
        independence: "separate_process",
        binding: { sourceSnapshotHash },
        assertions
      }
    }
  });
}

function attachGscProvenance(input, options = {}) {
  const snapshot = {
    status: "available",
    source: "gsc_csv",
    sourceLabel: "GSC fixture",
    ...input
  };
  const provenanceInput = options.collectionMode ? {
    collectionMode: options.collectionMode,
    property: snapshot.property || snapshot.site || snapshot.host || "",
    sourceArtifact: snapshot.sourceArtifact || null
  } : snapshot.provenance;
  snapshot.provenance = provenanceInput;
  snapshot.provenance = buildGscTrafficProvenance(snapshot, options);
  const classification = classifyGscTrafficProvenance(snapshot);
  snapshot.verified = classification.usable;
  snapshot.providerVerified = classification.providerVerified;
  snapshot.evidenceTier = classification.evidenceTier;
  return snapshot;
}

export { gscImportedSnapshot, gscImportedSnapshotWithDeclaredRawHash, gscProviderSnapshot };

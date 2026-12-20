import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  buildSourceVerificationSnapshot,
  classifyHttpObservation,
  compareDoiMetadata,
  sourceFingerprint
} from "./check-seo-v2-sources.mjs";

const claim = {
  claimId: "claim_test_paper",
  statementType: "paraphrase",
  sourceLocator: "Abstract and Section 2: Test method.",
  quotedText: null,
  statement: "The test paper describes a bounded mechanism.",
  supports: "A bounded product mechanism.",
  doesNotSupport: "A ranking guarantee.",
  applicability: ["Test fixtures"],
  limitations: ["Synthetic source"],
  source: {
    title: "A Test Paper",
    authorsOrPublisher: "Test Publisher",
    url: "https://doi.org/10.1000/test",
    doi: "10.1000/test",
    publicationYear: 2024,
    publicationDateType: "published",
    sourceType: "paper"
  }
};

assert.equal(classifyHttpObservation({ status: 200 }).status, "reachable");
assert.equal(classifyHttpObservation({ status: 403 }).status, "restricted");
assert.equal(classifyHttpObservation({ status: 429 }).status, "restricted");
assert.equal(classifyHttpObservation({ status: 500 }).status, "unavailable");
assert.equal(classifyHttpObservation({ error: "timeout" }).status, "unavailable");

assert.deepEqual(compareDoiMetadata(claim, {
  DOI: "10.1000/test",
  title: ["A Test Paper"],
  issued: { "date-parts": [[2024]] }
}), {
  status: "matched",
  doi: "10.1000/test",
  title: "A Test Paper",
  publicationYear: 2024,
  titleSimilarity: 1,
  reasons: []
});

assert.equal(compareDoiMetadata(claim, {
  DOI: "10.1000/other",
  title: ["Another Paper"],
  issued: { "date-parts": [[2023]] }
}).status, "review_required");

assert.deepEqual(compareDoiMetadata({
  ...claim,
  source: { ...claim.source, title: "SimRank: A Measure of Structural-Context Similarity" }
}, {
  DOI: "10.1000/test",
  title: ["SimRank"],
  subtitle: ["A Measure of Structural-Context Similarity"],
  issued: { "date-parts": [[2024]] }
}), {
  status: "matched",
  doi: "10.1000/test",
  title: "SimRank: A Measure of Structural-Context Similarity",
  publicationYear: 2024,
  titleSimilarity: 1,
  reasons: []
});

assert.deepEqual(compareDoiMetadata({
  ...claim,
  source: { ...claim.source, title: "Learning to Estimate Query Difficulty" }
}, {
  DOI: "10.1000/test",
  title: ["Learning to estimate query difficulty"],
  subtitle: ["Including applications to missing content detection and distributed information retrieval"],
  issued: { "date-parts": [[2024]] }
}), {
  status: "matched",
  doi: "10.1000/test",
  title: "Learning to estimate query difficulty: Including applications to missing content detection and distributed information retrieval",
  publicationYear: 2024,
  titleSimilarity: 1,
  reasons: []
});

assert.match(sourceFingerprint(claim), /^[a-f0-9]{64}$/);
assert.notEqual(
  sourceFingerprint(claim),
  sourceFingerprint({ ...claim, statement: "A malicious replacement claiming guaranteed rankings." }),
  "claim semantics must be bound to the verification fingerprint"
);

const snapshot = await buildSourceVerificationSnapshot({
  claimsDoc: { schemaVersion: "2.0", referenceDate: "2026-07-14", claims: [claim] },
  checkedAt: "2026-07-14T12:00:00.000Z",
  fetchImpl: async (url) => {
    if (String(url).startsWith("https://api.crossref.org/works/")) {
      return new Response(JSON.stringify({ message: {
        DOI: "10.1000/test",
        title: ["A Test Paper"],
        issued: { "date-parts": [[2024]] }
      } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("ok", { status: 403 });
  },
  timeoutMs: 1000
});

assert.equal(snapshot.policy.offlineCiRequiresNetwork, false);
assert.equal(snapshot.policy.networkResultsReleaseBlocking, false);
assert.equal(snapshot.summary.total, 1);
assert.equal(snapshot.summary.restricted, 1);
assert.equal(snapshot.summary.doiMatched, 1);
assert.equal(snapshot.results[0].sourceFingerprint, sourceFingerprint(claim));
assert.match(snapshot.results[0].http.responseBodySha256, /^[a-f0-9]{64}$/);
assert.equal(snapshot.results[0].http.responseBytesHashed, 2);
assert.match(snapshot.results[0].doi.metadataSha256, /^[a-f0-9]{64}$/);
assert.match(snapshot.integrity.claimLedgerSha256, /^[a-f0-9]{64}$/);
assert.match(snapshot.integrity.resultsSha256, /^[a-f0-9]{64}$/);
assert.equal(snapshot.integrity.signatureStatus, "unsigned_local_observation");

const governanceSnapshot = await buildSourceVerificationSnapshot({
  claimsDoc: {
    schemaVersion: "2.0",
    referenceDate: "2026-07-14",
    owner: "A different ledger owner",
    reviewPolicy: { paperMonths: 6 },
    claims: [claim]
  },
  checkedAt: "2026-07-14T12:00:00.000Z",
  fetchImpl: async (url) => {
    if (String(url).startsWith("https://api.crossref.org/works/")) {
      return new Response(JSON.stringify({ message: {
        DOI: "10.1000/test",
        title: ["A Test Paper"],
        issued: { "date-parts": [[2024]] }
      } }), { status: 200 });
    }
    return new Response("ok", { status: 403 });
  },
  timeoutMs: 1000
});
assert.notEqual(snapshot.integrity.claimLedgerSha256, governanceSnapshot.integrity.claimLedgerSha256);

const reviewClaim = {
  ...claim,
  source: { ...claim.source, title: "SimRank: A Measure of Structural-Context Similarity", doi: "10.1000/simrank", url: "https://doi.org/10.1000/simrank" }
};
const priorReview = {
  status: "accepted_metadata_variant",
  reviewer: "SEO research owner",
  reviewedAt: "2026-07-14T12:00:00.000Z",
  rationale: "The DOI and year match; the metadata provider returns an abbreviated title.",
  nextAction: "Retain the review warning and recheck on the next source review."
};
const priorSnapshot = await buildSourceVerificationSnapshot({
  claimsDoc: { schemaVersion: "2.0", referenceDate: "2026-07-14", claims: [reviewClaim] },
  checkedAt: "2026-07-14T11:00:00.000Z",
  fetchImpl: async (url) => String(url).startsWith("https://api.crossref.org/works/")
    ? new Response(JSON.stringify({ message: { DOI: "10.1000/simrank", title: ["SimRank"], issued: { "date-parts": [[2024]] } } }), { status: 200 })
    : new Response("restricted", { status: 403 }),
  timeoutMs: 1000
});
priorSnapshot.results[0].doi.manualReview = priorReview;
const refreshedReview = await buildSourceVerificationSnapshot({
  claimsDoc: { schemaVersion: "2.0", referenceDate: "2026-07-14", claims: [reviewClaim] },
  checkedAt: "2026-07-14T13:00:00.000Z",
  previousSnapshot: priorSnapshot,
  fetchImpl: async (url) => String(url).startsWith("https://api.crossref.org/works/")
    ? new Response(JSON.stringify({ message: { DOI: "10.1000/simrank", title: ["SimRank"], issued: { "date-parts": [[2024]] } } }), { status: 200 })
    : new Response("restricted", { status: 403 }),
  timeoutMs: 1000
});
assert.deepEqual(refreshedReview.results[0].doi.manualReview, priorReview);

const fixture = mkdtempSync(resolve(tmpdir(), "seo-v2-source-offline-"));
try {
  const claimsPath = resolve(fixture, "claims.json");
  const protectedOutput = resolve(fixture, "network-snapshot.json");
  writeFileSync(claimsPath, `${JSON.stringify({ schemaVersion: "2.0", referenceDate: "2026-07-14", claims: [claim] })}\n`);
  writeFileSync(protectedOutput, "network evidence must survive\n");
  const cli = spawnSync(process.execPath, [
    resolve(fileURLToPath(new URL("./check-seo-v2-sources.mjs", import.meta.url))),
    "--offline",
    "--claims",
    claimsPath,
    "--output",
    protectedOutput
  ], { encoding: "utf8" });
  assert.notEqual(cli.status, 0, "offline mode must reject overwriting a named network snapshot");
  assert.equal(readFileSync(protectedOutput, "utf8"), "network evidence must survive\n");
} finally {
  rmSync(fixture, { recursive: true, force: true });
}

console.log("SEO V2 source checker unit tests: PASS");

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultClaimsPath = resolve(root, "references/seo-v2/research-claims.json");
const defaultOutputPath = resolve(root, "references/seo-v2/research-source-verification.json");
const CHECKER_VERSION = "2.3.0";
const USER_AGENT = "SEO-Evidence-Reference-Check/2.2";
const MAX_RESPONSE_HASH_BYTES = 1_000_000;

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenSimilarity(left, right) {
  const a = new Set(normalizeText(left).split(/\s+/).filter(Boolean));
  const b = new Set(normalizeText(right).split(/\s+/).filter(Boolean));
  if (!a.size && !b.size) return 1;
  const intersection = [...a].filter((token) => b.has(token)).length;
  const union = new Set([...a, ...b]).size;
  return union ? Number((intersection / union).toFixed(4)) : 0;
}

function sameDoiObservation(left, right) {
  return left?.status === "review_required"
    && right?.status === "review_required"
    && left.doi === right.doi
    && left.title === right.title
    && left.publicationYear === right.publicationYear
    && left.titleSimilarity === right.titleSimilarity
    && canonicalJson(left.reasons || []) === canonicalJson(right.reasons || []);
}

export function sourceFingerprint(claim) {
  const boundClaim = {
    claimId: claim.claimId,
    evidenceClass: claim.evidenceClass || null,
    source: claim.source || null,
    statementType: claim.statementType || null,
    sourceLocator: claim.sourceLocator || null,
    accuracyReview: claim.accuracyReview || null,
    quotedText: claim.quotedText ?? null,
    statement: claim.statement || null,
    supports: claim.supports || null,
    doesNotSupport: claim.doesNotSupport || null,
    applicability: claim.applicability || [],
    limitations: claim.limitations || [],
    status: claim.status || null
  };
  return sha256(canonicalJson(boundClaim));
}

export function classifyHttpObservation({ status = null, finalUrl = null, error = null } = {}) {
  const httpStatus = Number.isInteger(status) ? status : null;
  let resultStatus = "unavailable";
  if (httpStatus && httpStatus >= 200 && httpStatus < 400) resultStatus = "reachable";
  else if ([401, 403, 405, 429].includes(httpStatus)) resultStatus = "restricted";
  return {
    status: resultStatus,
    httpStatus,
    finalUrl: finalUrl || null,
    error: error ? String(error).slice(0, 500) : null
  };
}

export function compareDoiMetadata(claim, metadata = {}) {
  const doi = String(metadata.DOI || "").toLowerCase() || null;
  const mainTitle = String(Array.isArray(metadata.title) ? metadata.title[0] || "" : metadata.title || "");
  const subtitle = String(Array.isArray(metadata.subtitle) ? metadata.subtitle[0] || "" : metadata.subtitle || "");
  const title = [mainTitle, subtitle].filter(Boolean).join(": ") || null;
  const publicationYear = metadata.issued?.["date-parts"]?.[0]?.[0] || null;
  const titleSimilarity = Math.max(
    tokenSimilarity(claim.source?.title, mainTitle),
    tokenSimilarity(claim.source?.title, title)
  );
  const reasons = [];
  if (doi !== String(claim.source?.doi || "").toLowerCase()) reasons.push("doi_mismatch");
  if (publicationYear !== claim.source?.publicationYear) reasons.push("publication_year_mismatch");
  if (titleSimilarity < 0.6) reasons.push("title_mismatch");
  return {
    status: reasons.length ? "review_required" : "matched",
    doi,
    title,
    publicationYear,
    titleSimilarity,
    reasons
  };
}

async function fetchWithTimeout(fetchImpl, url, timeoutMs, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}

async function observeHttp(fetchImpl, url, timeoutMs) {
  try {
    const response = await fetchWithTimeout(fetchImpl, url, timeoutMs, {
      headers: { "user-agent": USER_AGENT }
    });
    const observation = classifyHttpObservation({ status: response.status, finalUrl: response.url || url });
    let responseBodySha256 = null;
    let responseBytesHashed = null;
    try {
      const bytes = new Uint8Array(await response.arrayBuffer());
      const bounded = bytes.subarray(0, MAX_RESPONSE_HASH_BYTES);
      responseBodySha256 = sha256(bounded);
      responseBytesHashed = bounded.byteLength;
    } catch (_error) {
      // Status and redirect evidence remain useful when a body cannot be read.
    }
    return { ...observation, responseBodySha256, responseBytesHashed };
  } catch (error) {
    return {
      ...classifyHttpObservation({ error: error?.name === "AbortError" ? "timeout" : error?.message || String(error) }),
      responseBodySha256: null,
      responseBytesHashed: null
    };
  }
}

async function observeDoi(fetchImpl, claim, timeoutMs) {
  if (!claim.source?.doi) {
    return { status: "not_applicable", doi: null, title: null, publicationYear: null, titleSimilarity: null, reasons: [], metadataSha256: null, manualReview: null };
  }
  try {
    const response = await fetchWithTimeout(fetchImpl, `https://api.crossref.org/works/${encodeURIComponent(claim.source.doi)}`, timeoutMs, {
      headers: { "user-agent": USER_AGENT }
    });
    if (!response.ok) {
      return { status: "unavailable", doi: claim.source.doi, title: null, publicationYear: null, titleSimilarity: null, reasons: [`crossref_http_${response.status}`], metadataSha256: null, manualReview: null };
    }
    const payload = await response.json();
    const metadata = payload.message || {};
    const comparison = compareDoiMetadata(claim, metadata);
    const manualReview = comparison.status === "review_required" ? {
      status: "pending",
      reviewer: null,
      reviewedAt: null,
      rationale: `Automated DOI metadata comparison requires review: ${comparison.reasons.join(", ")}.`,
      nextAction: "A research owner must compare the ledger title, DOI landing page, and metadata provider before recording a disposition."
    } : null;
    return { ...comparison, metadataSha256: sha256(canonicalJson(metadata)), manualReview };
  } catch (error) {
    return { status: "unavailable", doi: claim.source.doi, title: null, publicationYear: null, titleSimilarity: null, reasons: [error?.name === "AbortError" ? "timeout" : "crossref_error"], metadataSha256: null, manualReview: null };
  }
}

export async function buildSourceVerificationSnapshot({ claimsDoc, fetchImpl = globalThis.fetch, checkedAt = new Date().toISOString(), timeoutMs = 15000, offline = false, previousSnapshot = null } = {}) {
  if (!claimsDoc || !Array.isArray(claimsDoc.claims)) throw new Error("claimsDoc.claims is required");
  if (!offline && typeof fetchImpl !== "function") throw new Error("fetch implementation is required for network checks");
  const results = [];
  for (const claim of claimsDoc.claims) {
    const http = offline
      ? { status: "not_checked", httpStatus: null, finalUrl: null, error: null, responseBodySha256: null, responseBytesHashed: null }
      : await observeHttp(fetchImpl, claim.source.url, timeoutMs);
    let doi = offline
      ? { status: claim.source.doi ? "not_checked" : "not_applicable", doi: claim.source.doi || null, title: null, publicationYear: null, titleSimilarity: null, reasons: [], metadataSha256: null, manualReview: null }
      : await observeDoi(fetchImpl, claim, timeoutMs);
    const previous = previousSnapshot?.results?.find((result) => result.claimId === claim.claimId);
    if (previous?.sourceFingerprint === sourceFingerprint(claim)
      && previous.doi?.manualReview
      && sameDoiObservation(previous.doi, doi)) {
      doi = { ...doi, manualReview: previous.doi.manualReview };
    }
    results.push({
      claimId: claim.claimId,
      sourceFingerprint: sourceFingerprint(claim),
      url: claim.source.url,
      http,
      doi
    });
  }
  const count = (field, value) => results.filter((result) => result[field].status === value).length;
  const claimLedgerSha256 = sha256(canonicalJson(claimsDoc));
  const resultsSha256 = sha256(canonicalJson(results));
  return {
    schemaVersion: "2.0",
    checkerVersion: CHECKER_VERSION,
    referenceDate: claimsDoc.referenceDate,
    checkedAt: offline ? null : checkedAt,
    networkConfig: {
      mode: offline ? "offline" : "network",
      timeoutMs,
      userAgent: USER_AGENT,
      doiMetadataProvider: "Crossref REST API"
    },
    policy: {
      offlineCiRequiresNetwork: false,
      networkResultsReleaseBlocking: false,
      interpretation: "HTTP reachability and DOI metadata are source-maintenance evidence only. Restricted or unavailable sources do not invalidate a claim automatically, and reachable sources do not prove the claim interpretation."
    },
    integrity: {
      claimLedgerSha256,
      resultsSha256,
      signatureStatus: "unsigned_local_observation",
      trustBoundary: "Hashes detect accidental or unsynchronized drift only. This local snapshot is not signed or independently attested, and reachability does not prove claim accuracy."
    },
    summary: {
      total: results.length,
      notChecked: count("http", "not_checked"),
      reachable: count("http", "reachable"),
      restricted: count("http", "restricted"),
      unavailable: count("http", "unavailable"),
      doiMatched: count("doi", "matched"),
      doiReviewRequired: count("doi", "review_required"),
      doiUnavailable: count("doi", "unavailable")
    },
    results
  };
}

function parseArgs(argv) {
  const args = { claims: defaultClaimsPath, output: defaultOutputPath, timeoutMs: 15000, offline: false };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--offline") args.offline = true;
    else if (value === "--claims") args.claims = resolve(argv[++index]);
    else if (value === "--output") args.output = resolve(argv[++index]);
    else if (value === "--timeout-ms") args.timeoutMs = Math.max(1000, Number(argv[++index]) || 15000);
    else throw new Error(`Unknown argument: ${value}`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const claimsDoc = JSON.parse(readFileSync(args.claims, "utf8"));
  if (args.offline && existsSync(args.output)) {
    throw new Error("Offline mode refuses to overwrite an existing source-verification snapshot. Pass a new --output path for disposable offline output.");
  }
  let previousSnapshot = null;
  if (!args.offline && existsSync(args.output)) {
    try {
      previousSnapshot = JSON.parse(readFileSync(args.output, "utf8"));
    } catch (_error) {
      previousSnapshot = null;
    }
  }
  const snapshot = await buildSourceVerificationSnapshot({ claimsDoc, timeoutMs: args.timeoutMs, offline: args.offline, previousSnapshot });
  writeFileSync(args.output, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`SEO V2 source verification: total=${snapshot.summary.total} reachable=${snapshot.summary.reachable} restricted=${snapshot.summary.restricted} unavailable=${snapshot.summary.unavailable} doiMatched=${snapshot.summary.doiMatched} doiReviewRequired=${snapshot.summary.doiReviewRequired} doiUnavailable=${snapshot.summary.doiUnavailable}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((error) => {
    console.error(error.stack || error.message || String(error));
    process.exitCode = 1;
  });
}

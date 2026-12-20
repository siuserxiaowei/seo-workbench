#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appendChangeLog } from "../change-log.mjs";
import { runVerifierSuite } from "../workbench-api.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultDbPath = resolve(root, "data/page-audits.json");

function parseArgs(argv) {
  const input = { suite: "full", files: [], includeNetwork: false, requestedBy: "cli_record_verifier_run", db: process.env.SEO_COPILOT_DB || defaultDbPath };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--suite") input.suite = argv[++index] || "";
    else if (arg === "--file") input.files.push(argv[++index] || "");
    else if (arg === "--files") input.files.push(...String(argv[++index] || "").split(",").map((item) => item.trim()).filter(Boolean));
    else if (arg === "--include-network") input.includeNetwork = true;
    else if (arg === "--requested-by") input.requestedBy = argv[++index] || input.requestedBy;
    else if (arg === "--db") input.db = argv[++index] || input.db;
    else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return input;
}

function printHelp() {
  console.log([
    "Usage:",
    "  node scripts/record-verifier-run.mjs --suite full",
    "  node scripts/record-verifier-run.mjs --suite quick",
    "  node scripts/record-verifier-run.mjs --file verify-report-builder.mjs",
    "  node scripts/record-verifier-run.mjs --files verify-static.mjs,verify-prd-coverage.mjs",
    "",
    "Options:",
    "  --include-network   Allow privileged local verifiers such as browser/localhost checks.",
    "  --db PATH           Workbench JSON DB path. Defaults to SEO_COPILOT_DB or data/page-audits.json.",
    "",
    "Safety:",
    "  This script uses the same fixed allowlist runner as the Workbench Verifier Run Center.",
    "  It does not accept arbitrary shell commands or paths.",
    "  Passing verifier runs are implementation proof only, not live SEO outcome proof."
  ].join("\n"));
}

function readDb(path) {
  if (!existsSync(path)) return createEmptyDb();
  try {
    return normalizeDb(JSON.parse(readFileSync(path, "utf8")));
  } catch (_error) {
    return createEmptyDb();
  }
}

function createEmptyDb() {
  return { verifierRuns: [], changeLog: [] };
}

function normalizeDb(db) {
  db = db && typeof db === "object" ? db : {};
  db.verifierRuns = Array.isArray(db.verifierRuns) ? db.verifierRuns : [];
  db.changeLog = Array.isArray(db.changeLog) ? db.changeLog : [];
  return db;
}

function writeDb(path, db) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(db, null, 2));
}

function storeVerifierRun(db, run) {
  db.verifierRuns = Array.isArray(db.verifierRuns) ? db.verifierRuns : [];
  db.verifierRuns.push(run);
  db.verifierRuns = db.verifierRuns.slice(-50);
  appendChangeLog(db, {
    occurredAt: run.finishedAt,
    entityType: "verifier_run",
    entityId: run.id,
    action: run.summary && run.summary.status || "indeterminate",
    title: `CLI verifier ${run.suite} suite ${run.summary && run.summary.status || "indeterminate"}`,
    after: { suite: run.suite, passedFiles: run.passed, failedFiles: run.failed, indeterminateFiles: run.indeterminate, totalFiles: run.total, assertionSummary: run.assertionSummary, durationMs: run.durationMs },
    evidence: { files: run.files, mode: run.mode, cliRecorded: true, noSeoOutcomeProof: true },
    source: "cli_verifier_center"
  });
  return db;
}

try {
  const input = parseArgs(process.argv.slice(2));
  const run = runVerifierSuite({
    suite: input.suite,
    files: input.files,
    includeNetwork: input.includeNetwork,
    requestedBy: input.requestedBy
  });
  const db = storeVerifierRun(readDb(input.db), run);
  writeDb(input.db, db);
  console.log(JSON.stringify({
    ok: run.ok,
    id: run.id,
    suite: run.suite,
    total: run.total,
    passed: run.passed,
    failed: run.failed,
    db: input.db,
    boundary: run.boundary,
    integrity: [
      "Recorded a real allowlist verifier run into the local Workbench JSON DB.",
      "This is implementation evidence only and does not prove live rankings, clicks, indexing, revenue, backlinks, or AI visibility improved."
    ]
  }, null, 2));
  if (!run.ok) process.exitCode = run.summary && run.summary.status === "failed" ? 1 : 2;
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message || String(error) }, null, 2));
  process.exitCode = 1;
}

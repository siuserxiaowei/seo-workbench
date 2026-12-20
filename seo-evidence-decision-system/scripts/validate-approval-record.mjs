#!/usr/bin/env node

import { readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseStrictIsoDateTime } from "./strict-time.mjs";
import { validateSchemaInstance } from "./strict-schema.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCHEMA_PATH = resolve(ROOT, "references/approval-record.schema.json");
const HASH = /^sha256:[a-f0-9]{64}$/i;
const ACTIONS = new Set(["apply_local", "publish_external", "rollback"]);

function isInside(root, candidate) {
  const path = relative(root, candidate);
  return path === "" || (!path.startsWith("..") && !path.startsWith("/"));
}

function artifactRef(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value)
    && String(value.id || "").trim() && String(value.sourceType || "").trim()
    && HASH.test(String(value.artifactHash || "")));
}

function digest(bytes) {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

async function loadRef(base, ref, label, errors) {
  if (!artifactRef(ref) || !String(ref.locator || "").trim()) {
    errors.push(`${label} requires id, sourceType, locator, and sha256:<64 hex>`);
    return null;
  }
  try {
    const root = await realpath(base);
    const path = await realpath(resolve(base, ref.locator));
    if (!isInside(root, path)) throw new Error("locator escapes the approval package directory");
    const bytes = await readFile(path);
    if (digest(bytes).toLowerCase() !== ref.artifactHash.toLowerCase()) throw new Error("hash mismatch");
    return { path, bytes, payload: JSON.parse(bytes.toString("utf8")) };
  } catch (error) {
    errors.push(`${label}: ${error.message || String(error)}`);
    return null;
  }
}

async function main() {
  const input = process.argv[2];
  const registryArg = process.argv.find((item) => item.startsWith("--trusted-approver-registry="));
  if (!input) throw new Error("usage: validate-approval-record.mjs <approval.json> --trusted-approver-registry=<path> [--now=<ISO date-time>]");
  const inputPath = await realpath(resolve(input));
  const base = dirname(inputPath);
  const [record, schema] = await Promise.all([
    readFile(inputPath, "utf8").then((bytes) => JSON.parse(bytes)),
    readFile(SCHEMA_PATH, "utf8").then((bytes) => JSON.parse(bytes))
  ]);
  const errors = [];
  errors.push(...validateSchemaInstance(record, schema, "approval").map((error) => `schema: ${error}`));
  const required = ["schemaVersion", "approvalId", "action", "proposalRef", "scope", "approverRegistryRef", "approvedBy", "approvedAt", "expiresAt", "singleUse", "consumption", "rollbackRef"];
  const missing = required.filter((field) => !Object.prototype.hasOwnProperty.call(record, field));
  if (missing.length) errors.push(`approval record is missing ${missing.join(", ")}`);
  if (record.schemaVersion !== "1.0" || !String(record.approvalId || "").trim() || !ACTIONS.has(record.action) || !String(record.scope || "").trim() || record.singleUse !== true) errors.push("approval record has an invalid identity, action, scope, or single-use contract");
  const approvedAt = parseStrictIsoDateTime(record.approvedAt);
  const expiresAt = parseStrictIsoDateTime(record.expiresAt);
  if (approvedAt === null || expiresAt === null || approvedAt >= expiresAt) errors.push("approval times must be strict ISO date-times with expiresAt after approvedAt");
  const nowArg = process.argv.find((item) => item.startsWith("--now="));
  const now = parseStrictIsoDateTime(nowArg ? nowArg.slice("--now=".length) : new Date().toISOString());
  if (now === null) errors.push("--now must be a strict ISO date-time");
  else if (expiresAt !== null && now >= expiresAt) errors.push("approval is expired");
  const proposal = await loadRef(base, record.proposalRef, "proposalRef", errors);
  const rollback = await loadRef(base, record.rollbackRef, "rollbackRef", errors);
  const registry = await loadRef(base, record.approverRegistryRef, "approverRegistryRef", errors);
  if (!registryArg) errors.push("approval requires an externally pinned --trusted-approver-registry");
  else if (registry && registry.path !== await realpath(resolve(registryArg.slice("--trusted-approver-registry=".length)))) errors.push("approver registry does not match the externally pinned registry");
  const registryPayload = registry?.payload;
  const approver = registryPayload?.approvers?.find((item) => item.approverId === record.approvedBy);
  if (registryPayload?.schemaVersion !== "1.0" || !String(registryPayload?.registryId || "").trim() || !approver || approver.status !== "active" || !approver.actions?.includes(record.action) || !approver.scopes?.includes(record.scope)) errors.push("approvedBy must resolve to an active approver authorized for the exact action and scope");
  if (!proposal?.payload || proposal.payload.proposalId !== record.proposalRef.id || proposal.payload.scope !== record.scope || !Array.isArray(proposal.payload.allowedActions) || !proposal.payload.allowedActions.includes(record.action)) errors.push("proposal artifact must bind its artifact identity, scope, and allowed action");
  if (!rollback?.payload || rollback.payload.proposalRef?.artifactHash !== record.proposalRef.artifactHash || rollback.payload.scope !== record.scope) errors.push("rollback artifact must bind the same proposal hash and scope");
  const consumption = record.consumption;
  if (!consumption || !["unused", "consumed"].includes(consumption.state)) errors.push("consumption must be unused or consumed");
  if (consumption?.state === "unused" && (consumption.consumedAt !== null || consumption.actionReceiptRef !== null)) errors.push("unused approval cannot carry a consumption time or action receipt");
  if (consumption?.state === "consumed") {
    const consumedAt = parseStrictIsoDateTime(consumption.consumedAt);
    if (consumedAt === null || approvedAt !== null && consumedAt < approvedAt || expiresAt !== null && consumedAt >= expiresAt) errors.push("consumed approval needs an in-window strict consumption time");
    const receipt = await loadRef(base, consumption.actionReceiptRef, "consumption.actionReceiptRef", errors);
    if (!receipt?.payload || receipt.payload.approvalId !== record.approvalId || receipt.payload.action !== record.action || receipt.payload.proposalRef?.artifactHash !== record.proposalRef.artifactHash || receipt.payload.scope !== record.scope || receipt.payload.consumedAt !== consumption.consumedAt) errors.push("action receipt must bind the exact approval, action, proposal, scope, and consumption time");
  }
  if (errors.length) {
    errors.forEach((error) => console.error(`FAIL ${error}`));
    console.error(`FAIL ${errors.length} approval-contract violation(s)`);
    process.exit(1);
  }
  console.log(`PASS approval ${record.approvalId} is trusted, scoped, unexpired, proposal-bound, rollback-bound, and ${record.consumption.state}`);
}

main().catch((error) => {
  console.error(`FAIL ${error.message || String(error)}`);
  process.exit(1);
});

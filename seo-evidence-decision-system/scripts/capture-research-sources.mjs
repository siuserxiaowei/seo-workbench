#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_INPUT = resolve(ROOT, "references/research-adoptions.json");

function isInside(root, candidate) {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot === "" || (!pathFromRoot.startsWith("..") && !pathFromRoot.startsWith("/"));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const inputPath = await realpath(resolve(process.argv[2] || DEFAULT_INPUT));
  const root = await realpath(ROOT);
  const document = JSON.parse(await readFile(inputPath, "utf8"));
  let captured = 0;
  let partial = 0;
  for (const record of document.records || []) {
    for (const source of record.sources || []) {
      if (source.accessState === "captured") {
        const snapshotPath = await realpath(resolve(dirname(inputPath), source.snapshotLocator));
        if (!isInside(root, snapshotPath)) throw new Error(`${source.sourceId}: source snapshot escapes the packaged skill directory`);
        const bytes = await readFile(snapshotPath);
        const actual = sha256(bytes);
        if (actual !== source.bodySha256) throw new Error(`${source.sourceId}: expected ${source.bodySha256}, got ${actual}`);
        console.log(`PASS ${source.sourceId} snapshot ${bytes.length} bytes sha256:${actual}`);
        captured += 1;
        continue;
      }
      if (source.accessState === "partial") {
        const receiptPath = await realpath(resolve(dirname(inputPath), source.receiptLocator));
        if (!isInside(root, receiptPath)) throw new Error(`${source.sourceId}: source receipt escapes the packaged skill directory`);
        const bytes = await readFile(receiptPath);
        const actual = sha256(bytes);
        if (actual !== source.receiptSha256) throw new Error(`${source.sourceId}: expected receipt ${source.receiptSha256}, got ${actual}`);
        const receipt = JSON.parse(bytes.toString("utf8"));
        if (receipt.sourceId !== source.sourceId || receipt.url !== source.url || receipt.revision !== source.revision || receipt.observedBodySha256 !== source.bodySha256 || receipt.redistribution !== "remote_body_not_bundled") {
          throw new Error(`${source.sourceId}: source receipt does not bind the remote observation and redistribution boundary`);
        }
        console.log(`PASS ${source.sourceId} observation receipt ${bytes.length} bytes sha256:${actual}`);
        partial += 1;
      }
    }
  }
  if (!captured && !partial) throw new Error("no packaged research source evidence was verified");
  console.log(`PASS ${captured} captured research source snapshot(s) and ${partial} partial observation receipt(s) verified offline`);
}

main().catch((error) => {
  console.error(`FAIL ${error.message || String(error)}`);
  process.exit(1);
});

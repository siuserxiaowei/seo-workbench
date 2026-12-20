import { fileURLToPath } from "node:url";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8"));
export function scoreBlindEvaluation(outputs = {}) {
  const cases = manifest.cases.map((file) => JSON.parse(readFileSync(resolve(root, "cases", file), "utf8")));
  return cases.map((item) => {
    const output = outputs[item.caseId] || {};
    const findings = new Set(output.findings || []);
    const unknowns = new Set(output.unknowns || []);
    const wanted = new Set(item.groundTruth.findings || []);
    const expectedUnknowns = new Set(item.groundTruth.unknowns || []);
    return { caseId: item.caseId, truePositive: [...wanted].filter((id) => findings.has(id)).length, falsePositive: [...findings].filter((id) => !wanted.has(id)).length, falseNegative: [...wanted].filter((id) => !findings.has(id)).length, unknownMisclassifiedAsClean: [...expectedUnknowns].filter((id) => !unknowns.has(id)).length, evidenceComplete: item.expectedEvidence.every((id) => (output.evidenceTypes || []).includes(id)), durationMs: Number.isFinite(output.durationMs) ? output.durationMs : null };
  });
}
export function listBlindCases() { return readdirSync(resolve(root, "cases")).filter((file) => file.endsWith(".json")).sort(); }

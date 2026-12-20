import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildDataReadinessSnapshot, normalizeAiObservation } from "./workbench-api.mjs";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const popupJs = readFileSync(resolve(root, "popup.js"), "utf8");
const checks = [];

function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

function extractFunction(sourceText, name) {
  const start = sourceText.indexOf(`function ${name}`);
  if (start < 0) throw new Error(`Missing function ${name}`);
  const braceStart = sourceText.indexOf("{", sourceText.indexOf("(", start));
  let depth = 0;
  for (let index = braceStart; index < sourceText.length; index += 1) {
    if (sourceText[index] === "{") depth += 1;
    if (sourceText[index] === "}") depth -= 1;
    if (depth === 0) return sourceText.slice(start, index + 1);
  }
  throw new Error(`Unclosed function ${name}`);
}

const popupFunctionNames = [
  "parseTriStateCell",
  "splitListCell",
  "safeHostname",
  "normalizeHost",
  "normalizeClientAiVisibility",
  "aiCollectionDisclosure"
];
const popupFns = Function(`${popupFunctionNames.map((name) => extractFunction(popupJs, name)).join("\n")}; return { ${popupFunctionNames.join(", ")} };`)();

const incompleteFalse = normalizeAiObservation({
  prompt: "incomplete false",
  mentionedBrand: "false"
}, { host: "alphane.life", siteId: "alphane-life" });
check("incomplete false remains needs-data", incompleteFalse.mentionedBrand === false && incompleteFalse.metadataComplete === false && incompleteFalse.observationStatus === "needs_data" && incompleteFalse.actionReady === false);
check("blank brand position stays null", incompleteFalse.brandPosition === null);

const completeFalse = normalizeAiObservation({
  prompt: "complete false",
  platform: "test",
  model: "model",
  modelVersion: "v1",
  locale: "zh-CN",
  capturedAt: "2026-07-30",
  sampleId: "sample-false",
  answerText: "The full answer does not mention the owned brand.",
  answerComplete: true,
  mentionedBrand: false,
  brandPosition: ""
}, { host: "alphane.life", siteId: "alphane-life" });
check("complete false is an action-ready sample hypothesis input", completeFalse.metadataComplete === true && completeFalse.observationStatus === "complete" && completeFalse.gapType === "mention_gap" && completeFalse.brandPosition === null);

const readiness = buildDataReadinessSnapshot({
  trafficSnapshots: [],
  semrushImports: [],
  urlInspections: [],
  serpEvidenceSnapshots: [],
  aiObservations: [incompleteFalse, completeFalse],
  aiVisibilityIntelligenceSnapshots: [{ id: "derived", host: "alphane.life", rowCount: 999 }],
  conversionSnapshots: [],
  logAnalysisSnapshots: [],
  pageSpeedSnapshots: []
}, { host: "alphane.life" });
const aiReadiness = readiness.items.find((item) => item.key === "ai-visibility");
check("readiness counts complete and incomplete separately", aiReadiness.status === "ready" && aiReadiness.completeObservationCount === 1 && aiReadiness.needsDataObservationCount === 1 && aiReadiness.derivedSnapshotCount === 1);

const client = popupFns.normalizeClientAiVisibility({
  host: "alphane.life",
  observations: [
    completeFalse,
    {
      prompt: "owned citation",
      model: "model",
      modelVersion: "v1",
      locale: "en",
      capturedAt: "2026-07-30",
      sampleId: "owned-life",
      answerText: "Full answer",
      answerComplete: true,
      mentionedBrand: true,
      brandPosition: "",
      citationUrls: ["https://alphane.life/guide", "https://alphane.ai/product"]
    },
    { prompt: "unknown", mentionedBrand: "unknown", brandPosition: "" }
  ],
  collections: { observations: { totalEligible: 150, returnedCount: 100, limit: 100, truncated: true } }
});
check("client preserves unknown and excludes it from rate", client.summary.observedMentions === 2 && client.summary.unknownMentions === 1 && client.summary.mentionRate === 0.5);
check("client preserves blank positions as null", client.observations.every((row) => row.brandPosition === null));
check("citation ownership follows current host", client.summary.citationCount === 1 && client.observations[1].ownedCitations.length === 1 && client.observations[1].ownedCitations[0].includes("alphane.life"));
check("client keeps provenance fields", client.observations[0].modelVersion === "v1" && client.observations[0].sampleId === "sample-false" && client.observations[0].evidenceEnvelope);
check("truncation disclosure states returned total and missing boundary", popupFns.aiCollectionDisclosure({ totalEligible: 150, returnedCount: 100, truncated: true }, 100, "observations").includes("100/150") && popupFns.aiCollectionDisclosure({ totalEligible: 150, returnedCount: 100, truncated: true }, 100, "observations").includes("未返回部分不能被解释为不存在"));
check("unknown total disclosure remains unknown", popupFns.aiCollectionDisclosure(null, 12, "observations").includes("总数未知"));

check("legacy GEO score is not rendered as readiness", popupJs.includes("answer_extractability_observation") && popupJs.includes("score: null") && !popupJs.includes("当前 GEO Score 为"));
check("heuristic no longer creates visible GEO fixes", !popupJs.includes("提升 GEO 页面结构") && !popupJs.includes("Add 8-12 FAQ items") && !popupJs.includes("100-150 word direct answer"));
check("candidate prompts are not observed gaps", popupJs.includes('observationStatus: "not_observed"') && popupJs.includes('evidenceClass: "experiment_hypothesis"') && popupJs.includes("Research Candidate Prompts"));

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;

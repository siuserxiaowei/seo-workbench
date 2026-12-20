import { buildPageSpeedTasks, parsePageSpeedCsv, parsePageSpeedJson, parsePageSpeedInput, summarizePageSpeedRows } from "./pagespeed-insights.mjs";
import { importPageSpeedSnapshot } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const csv = `url,strategy,performanceScore,lcpMs,inpMs,cls,fcpMs,ttfbMs,source,capturedAt
/en/ai-roleplay-app,mobile,72,3100,180,0.08,1600,650,crux_csv,2026-06-18
/en/slow-burn-ai-roleplay,mobile,44,5200,620,0.31,2400,980,psi_csv,2026-06-18
/en/unknown,mobile,,,,,,,crux_csv,2026-06-18`;

const snapshot = parsePageSpeedCsv(csv, { host: "alphane.ai", site: "alphane.ai", origin: "https://alphane.ai", importedAt: "2026-06-18T00:00:00Z" });
const goodish = snapshot.rows[0];
const poor = snapshot.rows[1];
const blank = snapshot.rows[2];

check("csv snapshot ok", snapshot.ok === true);
check("csv parses rows", snapshot.rowCount === 3);
check("relative url normalized", goodish.url === "https://alphane.ai/en/ai-roleplay-app");
check("needs improvement verdict", goodish.cwvVerdict === "needs_improvement");
check("ambiguous row preserves raw imported values", poor.lcpMs === 5200 && poor.inpMs === 620 && poor.cls === 0.31);
check("ambiguous CSV source is not mislabeled as field", poor.fieldSource === "unknown" && poor.primaryMetricSource === "unknown");
check("ambiguous CSV cannot produce a CWV verdict", poor.cwvVerdict === "needs_data" && poor.labVerdict === "needs_data" && poor.canonicalVerdict === "needs_data");
check("ambiguous raw metrics never become canonical", poor.canonicalMetrics.lcpMs === "" && poor.canonicalMetrics.inpMs === "" && poor.canonicalMetrics.cls === "" && poor.metricCoverage.status === "needs_data");
check("blank metrics need data", blank.lcpMs === "" && blank.inpMs === "" && blank.cls === "" && blank.cwvVerdict === "needs_data");
check("creates field cwv tasks only from explicit field source", snapshot.tasks.some((task) => task.category === "core_web_vitals" && task.title.includes("LCP")));
check("ambiguous performance rows create no repair tasks", !snapshot.tasks.some((task) => task.url.includes("slow-burn")));
check("tasks require proof", snapshot.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("integrity says browser lcp not crux", snapshot.integrity.join(" ").includes("Browser-session LCP"));

const psiJson = JSON.stringify({
  id: "https://alphane.ai/en/story-driven-ai-roleplay",
  analysisUTCTimestamp: "2026-06-18T00:00:00Z",
  loadingExperience: {
    metrics: {
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 4100 },
      INTERACTION_TO_NEXT_PAINT: { percentile: 260 },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 0.09 }
    }
  },
  lighthouseResult: {
    fetchTime: "2026-06-18T00:00:00Z",
    categories: { performance: { score: 0.61 } },
    audits: {}
  }
});
const jsonSnapshot = parsePageSpeedJson(psiJson, { host: "alphane.ai" });
check("json parses psi row", jsonSnapshot.rowCount === 1 && jsonSnapshot.rows[0].url.includes("story-driven"));
check("json reads field metrics", jsonSnapshot.rows[0].lcpMs === 4100 && jsonSnapshot.rows[0].inpMs === 260);
check("json labels page field source", jsonSnapshot.rows[0].fieldSource === "page" && jsonSnapshot.rows[0].primaryMetricSource === "field");
check("json exposes canonical typed metrics", jsonSnapshot.rows[0].canonicalMetrics.lcpMs === 4100 && jsonSnapshot.rows[0].canonicalMetrics.inpMs === 260 && jsonSnapshot.rows[0].metricCoverage.canonicalSource === "field" && jsonSnapshot.rows[0].metricCoverage.cwvComplete === true);
check("PSI performance score is normalized exactly once", jsonSnapshot.rows[0].performanceScore === 61);

const lowScorePsi = parsePageSpeedJson(JSON.stringify({
  id: "https://alphane.ai/en/low-score",
  lighthouseResult: { categories: { performance: { score: 0.005 } }, audits: {} }
}), { host: "alphane.ai" }).rows[0];
check("fractional PSI score cannot be double-normalized", lowScorePsi.performanceScore === 1 && lowScorePsi.opportunities.includes("low_performance_score"));

for (const invalidScore of [-0.1, 1.1, true, [], {}, "0.2"]) {
  let rejected = false;
  try {
    parsePageSpeedJson(JSON.stringify({ id: "https://alphane.ai/en/invalid-score", lighthouseResult: { categories: { performance: { score: invalidScore } }, audits: {} } }), { host: "alphane.ai" });
  } catch (error) {
    rejected = /Invalid Lighthouse performance score/.test(error.message);
  }
  check(`invalid PSI score is rejected: ${JSON.stringify(invalidScore)}`, rejected);
}

const mixedPsiJson = JSON.stringify({
  id: "https://alphane.ai/en/mixed",
  loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3000 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 0.05 } } },
  lighthouseResult: {
    categories: { performance: { score: 0.7 } },
    audits: {
      "largest-contentful-paint": { numericValue: 1800 },
      "cumulative-layout-shift": { numericValue: 0.12 }
    }
  }
});
const mixedSnapshot = parsePageSpeedJson(mixedPsiJson, { host: "alphane.ai" });
const mixedRow = mixedSnapshot.rows[0];
check("field and lab metrics remain separate", mixedRow.fieldLcpMs === 3000 && mixedRow.labLcpMs === 1800 && mixedRow.lcpMs === 3000);
check("canonical metrics select one evidence layer", mixedRow.canonicalMetrics.lcpMs === 3000 && mixedRow.canonicalMetrics.cls === 0.05 && mixedRow.canonicalMetrics.inpMs === "" && mixedRow.metricCoverage.canonical.status === "partial");
check("divergence is observation not diagnosis", mixedRow.divergence.status === "observed_difference" && mixedRow.divergence.interpretation.includes("not diagnosed causes"));

const labOnlyPsiJson = JSON.stringify({
  id: "https://alphane.ai/en/lab-only",
  lighthouseResult: {
    categories: { performance: { score: 0.5 } },
    audits: {
      "largest-contentful-paint": { numericValue: 5100 },
      "cumulative-layout-shift": { numericValue: 0.2 }
    }
  }
});
const labOnlySnapshot = parsePageSpeedJson(labOnlyPsiJson, { host: "alphane.ai" });
check("lab-only PSI does not create field verdict", labOnlySnapshot.rows[0].fieldSource === "missing" && labOnlySnapshot.rows[0].cwvVerdict === "needs_data" && labOnlySnapshot.rows[0].labVerdict === "poor");
check("lab-only tasks are labeled lab", labOnlySnapshot.tasks.every((task) => task.category === "performance_lab" && task.proof.note.includes("does not prove field CWV")));
check("integrity preserves evidence layers", labOnlySnapshot.integrity.some((line) => line.includes("preserved separately")));

const encodedClsPsi = [9, 10, 11, 25, 26].map((percentile) => ({
  id: `https://alphane.ai/en/cls-${percentile}`,
  loadingExperience: {
    metrics: {
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2000 },
      INTERACTION_TO_NEXT_PAINT: { percentile: 150 },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile }
    }
  }
}));
const encodedClsRows = parsePageSpeedJson(JSON.stringify(encodedClsPsi), { host: "alphane.ai" }).rows;
check("PSI integer CLS percentiles decode by one hundredth", encodedClsRows.map((row) => row.fieldCls).join(",") === "0.09,0.1,0.11,0.25,0.26");
check("decoded CLS boundaries produce correct verdicts", encodedClsRows.map((row) => row.cwvVerdict).join(",") === "good,good,needs_improvement,needs_improvement,poor");

const typedCsv = `url,lcpMs,inpMs,cls,fcpMs,ttfbMs,source
/typed,3.1s,180ms,0.08,1.2s,800 ms,crux_csv`;
const typedRow = parsePageSpeedCsv(typedCsv, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0];
check("typed time parser converts seconds and preserves milliseconds", typedRow.canonicalMetrics.lcpMs === 3100 && typedRow.canonicalMetrics.inpMs === 180 && typedRow.canonicalMetrics.fcpMs === 1200 && typedRow.canonicalMetrics.ttfbMs === 800);
check("typed CLS remains unitless", typedRow.canonicalMetrics.cls === 0.08);

const spoofedSourceRows = ["nonfield_export", "outfield_export", "collaboration", "labyrinth", "crux_lighthouse"].map((source) =>
  parsePageSpeedCsv(`url,lcpMs,inpMs,cls,source\n/spoof-${source},5000,600,0.3,${source}`, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0]
);
check("source substrings cannot impersonate field or lab evidence", spoofedSourceRows.every((row) => row.primaryMetricSource === "unknown" && row.evidenceStatus === "source_ambiguous"));

const conflictingSourceRows = [
  "field,missing",
  "lab,page",
  "FIELD,missing",
  "field,banana"
].map((pair, index) => parsePageSpeedCsv(`url,lcpMs,inpMs,cls,primaryMetricSource,fieldSource\n/conflict-${index},5000,600,0.3,${pair}`, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0]);
check("conflicting explicit source fields fail closed", conflictingSourceRows.every((row) => row.primaryMetricSource === "unknown" && row.canonicalVerdict === "needs_data"));

const conflictingMetrics = parsePageSpeedCsv(`url,lcpMs,inpMs,cls,fieldLcpMs,fieldInpMs,fieldCls,source
/metric-conflict,5000,600,0.3,1000,100,0.01,crux_csv`, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0];
check("generic and typed metric conflicts fail closed", conflictingMetrics.metricConflicts.join(",") === "lcpMs,inpMs,cls" && conflictingMetrics.primaryMetricSource === "unknown" && conflictingMetrics.evidenceStatus === "metric_conflict" && conflictingMetrics.canonicalVerdict === "needs_data");
check("conflicting metrics cannot generate repair tasks", buildPageSpeedTasks([conflictingMetrics], { host: "alphane.ai" }).length === 0);

const equivalentMetrics = parsePageSpeedCsv(`url,lcpMs,inpMs,cls,fieldLcpMs,fieldInpMs,fieldCls,source
/metric-equivalent,3.1s,180ms,0.08,3100,180,0.08,crux_csv`, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0];
check("equivalent generic and typed metrics remain usable", equivalentMetrics.metricConflicts.length === 0 && equivalentMetrics.primaryMetricSource === "field" && equivalentMetrics.canonicalMetrics.lcpMs === 3100);

const fractionalCsvScore = parsePageSpeedCsv(`url,performanceScore,source
/score,0.2,lighthouse`, { host: "alphane.ai", origin: "https://alphane.ai" }).rows[0];
check("fractional CSV performance score keeps documented 0-to-1 support", fractionalCsvScore.performanceScore === 20 && fractionalCsvScore.opportunities.includes("low_performance_score"));

function rejectsCsvMetric(header, value) {
  try {
    parsePageSpeedCsv(`url,${header},source\n/invalid,${value},crux_csv`, { host: "alphane.ai", origin: "https://alphane.ai" });
    return false;
  } catch (error) {
    return /Invalid/.test(error.message);
  }
}

check("bare ms is rejected rather than becoming zero", rejectsCsvMetric("lcpMs", "ms"));
check("malformed time unit is rejected", rejectsCsvMetric("inpMs", "250milliseconds"));
check("negative time is rejected", rejectsCsvMetric("ttfbMs", "-1"));
check("negative CLS is rejected", rejectsCsvMetric("cls", "-0.01"));
check("CLS rejects ms unit", rejectsCsvMetric("cls", "0.1ms"));
check("CLS rejects seconds unit", rejectsCsvMetric("cls", "0.1s"));

const verdictCsv = `url,lcpMs,inpMs,cls,source
/complete-good,2500,200,0.1,crux_csv
/partial-good,2500,,0.1,crux_csv
/partial-needs,2501,,,crux_csv
/partial-poor,,501,,crux_csv`;
const verdictRows = parsePageSpeedCsv(verdictCsv, { host: "alphane.ai", origin: "https://alphane.ai" }).rows;
check("good requires all three CWV metrics", verdictRows[0].cwvVerdict === "good" && verdictRows[0].metricCoverage.cwvComplete === true);
check("partial all-good CWV needs data", verdictRows[1].cwvVerdict === "needs_data" && verdictRows[1].metricCoverage.canonical.cwvMissingMetrics.includes("inpMs"));
check("partial failing CWV can be needs improvement", verdictRows[2].cwvVerdict === "needs_improvement");
check("partial failing CWV can be poor", verdictRows[3].cwvVerdict === "poor");

const isolatedLayersPsi = JSON.stringify({
  id: "https://alphane.ai/en/layer-isolation",
  loadingExperience: {
    metrics: {
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2000 },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 9 }
    }
  },
  lighthouseResult: {
    audits: {
      "largest-contentful-paint": { numericValue: 6000 },
      "cumulative-layout-shift": { numericValue: 0.4 }
    }
  }
});
const isolatedSnapshot = parsePageSpeedJson(isolatedLayersPsi, { host: "alphane.ai" });
const isolatedRow = isolatedSnapshot.rows[0];
check("lab failures cannot fill field coverage", isolatedRow.cwvVerdict === "needs_data" && isolatedRow.canonicalVerdict === "needs_data" && isolatedRow.labVerdict === "poor" && isolatedRow.metricCoverage.field.cwvPresentCount === 2);
check("lab failures cannot create field tasks", isolatedSnapshot.tasks.length === 0 && isolatedRow.opportunities.length === 0);

const canonicalGoodRow = verdictRows[0];
canonicalGoodRow.lcpMs = 9000;
canonicalGoodRow.inpMs = 9000;
canonicalGoodRow.cls = 9;
canonicalGoodRow.cwvVerdict = "poor";
const canonicalOnlyTasks = buildPageSpeedTasks([canonicalGoodRow], { host: "alphane.ai" });
const canonicalOnlySummary = summarizePageSpeedRows([canonicalGoodRow], canonicalOnlyTasks);
check("tasks ignore tampered legacy metrics", canonicalOnlyTasks.length === 0);
check("summary ignores tampered legacy metrics and verdict", canonicalOnlySummary.goodCwv === 1 && canonicalOnlySummary.poorCwv === 0 && canonicalOnlySummary.lcpPoor === 0 && canonicalOnlySummary.clsPoor === 0);

const autoSnapshot = parsePageSpeedInput(csv, { host: "alphane.ai", origin: "https://alphane.ai" });
check("auto parser handles csv", autoSnapshot.rowCount === 3);

const db = { pageSpeedSnapshots: [], tasks: [] };
const imported = importPageSpeedSnapshot(db, { data: csv, host: "alphane.ai", site: "alphane.ai", origin: "https://alphane.ai", sourceLabel: "verify cwv csv" });
check("workbench import stores snapshot", imported.id && db.pageSpeedSnapshots.length === 1);
check("workbench import stores tasks", db.tasks.length === imported.taskCount && db.tasks.every((task) => task.source === "pagespeed_insights"));

let rejectedEmpty = false;
try {
  importPageSpeedSnapshot({ pageSpeedSnapshots: [], tasks: [] }, { data: "url,lcpMs\n", site: "alphane.ai" });
} catch (error) {
  rejectedEmpty = error.message.includes("no URL rows");
}
check("empty pagespeed input rejected", rejectedEmpty);

const placeholderPageSpeed = parsePageSpeedCsv("url,strategy,performanceScore,lcpMs,inpMs,cls,fcpMs,ttfbMs,source,capturedAt\n/page,mobile,,,,,,,,YYYY-MM-DD", { host: "alphane.ai", origin: "https://alphane.ai" });
check("placeholder PageSpeed template ignored", placeholderPageSpeed.rowCount === 0 && placeholderPageSpeed.tasks.length === 0);
let rejectedPlaceholder = false;
try {
  importPageSpeedSnapshot({ pageSpeedSnapshots: [], tasks: [] }, { data: "url,strategy,performanceScore,lcpMs,inpMs,cls,fcpMs,ttfbMs,source,capturedAt\n/page,mobile,,,,,,,,YYYY-MM-DD", site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai" });
} catch (error) {
  rejectedPlaceholder = error.message.includes("no URL rows");
}
check("placeholder PageSpeed import rejected", rejectedPlaceholder);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

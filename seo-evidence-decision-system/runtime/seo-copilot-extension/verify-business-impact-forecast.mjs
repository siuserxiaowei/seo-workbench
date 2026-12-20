import { buildBusinessImpactForecast, conversionRateFromRow, valuePerConversionFromRow } from "./business-impact-forecast.mjs";
import { importConversionSnapshot, buildAndStoreBusinessImpact } from "./workbench-api.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "traffic_1",
      host: "alphane.ai",
      site: "alphane.ai",
      source: "gsc_csv",
      sourceLabel: "GSC CSV",
      rows: [
        { query: "slow burn ai roleplay", page: "https://alphane.ai/en/slow-burn-ai-roleplay", clicks: 10, impressions: 5000, ctr: 0.002, position: 4.1 },
        { query: "story driven ai roleplay", page: "https://alphane.ai/en/story-driven-ai-roleplay", clicks: 8, impressions: 3200, ctr: 0.0025, position: 5.1 },
        { query: "trope based ai roleplay", page: "https://alphane.ai/en/trope-based-ai-roleplay", clicks: 3, impressions: 1800, ctr: 0.0017, position: 6.2 }
      ]
    })
  ],
  conversionSnapshots: [],
  tasks: []
};

const csv = `landingPage,query,sessions,conversions,conversionRate,revenue,conversionValue,sourceMedium
/en/slow-burn-ai-roleplay,slow burn ai roleplay,1000,20,2%,400,20,google / organic
/en/story-driven-ai-roleplay,story driven ai roleplay,500,5,1%,100,,google / organic
/en/trope-based-ai-roleplay,trope based ai roleplay,,,,,,google / organic`;

const imported = importConversionSnapshot(db, { csv, site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai", sourceLabel: "GA4 verify CSV" });
const snapshot = buildBusinessImpactForecast(db, { host: "alphane.ai", site: "alphane.ai", generatedAt: "2026-06-18T00:00:00.000Z" });
const manualOnly = buildBusinessImpactForecast({
  trafficSnapshots: [{ id: "manual_traffic", host: "alphane.ai", source: "manual", verified: false, rows: [{ query: "slow burn ai roleplay", page: "https://alphane.ai/en/slow-burn-ai-roleplay", clicks: 10, impressions: 5000, ctr: 0.002, position: 4.1 }] }],
  conversionSnapshots: db.conversionSnapshots
}, { host: "alphane.ai", site: "alphane.ai", generatedAt: "2026-06-18T00:00:00.000Z" });
const valueRow = snapshot.rows.find((row) => row.query === "slow burn ai roleplay");
const revenueDerivedRow = snapshot.rows.find((row) => row.query === "story driven ai roleplay");
const missingRow = snapshot.rows.find((row) => row.query === "trope based ai roleplay");

check("conversion import keeps conversion value", imported.rows[0].conversionValue === 20);
check("snapshot stays empty without a calibrated click-gain model", snapshot.ok === true && snapshot.rowCount === 0 && snapshot.taskCount === 0);
check("manual traffic does not create business impact", manualOnly.rowCount === 0 && manualOnly.summary.evidenceRows.trafficRows === 0);
check("verified GSC observations do not become lost-click facts", !valueRow && !revenueDerivedRow && !missingRow && snapshot.summary.estimatedClickGain === 0);
check("no conversions or value are extrapolated from a fixed CTR curve", snapshot.summary.estimatedConversions === 0 && snapshot.summary.estimatedValue === 0 && snapshot.summary.valueForecastAvailable === 0);
check("no forecast tasks are created without a calibrated model", snapshot.tasks.length === 0);
check("integrity says no fake revenue", snapshot.integrity.join(" ").includes("does not fabricate revenue"));
check("integrity explains calibrated-model boundary", snapshot.integrity.join(" ").includes("do not estimate lost clicks") && snapshot.integrity.join(" ").includes("uncertainty"));

const noValue = valuePerConversionFromRow({ landingPage: "https://alphane.ai/x", sessions: 100, conversions: 2, conversionRate: 0.02, revenue: "" });
check("blank value remains unavailable", noValue.available === false && noValue.value === "");

const derivedRate = conversionRateFromRow({ sessions: 200, conversions: 4, conversionRate: "" });
check("conversion rate can derive from imported sessions", derivedRate.available === true && derivedRate.value === 0.02);

const storeDb = { ...db, businessImpactForecasts: [], tasks: [] };
const stored = buildAndStoreBusinessImpact(storeDb, { host: "alphane.ai", site: "alphane.ai" });
check("workbench stores business impact snapshot", stored.id && storeDb.businessImpactForecasts.length === 1);
check("workbench stores no forecast tasks without calibrated click gain", storeDb.tasks.length === 0 && stored.taskCount === 0);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

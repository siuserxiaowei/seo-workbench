import { buildDecayFreshnessSnapshot } from "./decay-freshness.mjs";
import { buildAndStoreDecayFreshness } from "./workbench-api.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const gsc = (input) => gscImportedSnapshot(input);

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const oldEvergreen = "https://example.com/evergreen";
const uncertainDrop = "https://example.com/uncertain-drop";
const reviewedDrop = "https://example.com/reviewed-drop";
const timeSensitive = "https://example.com/tax-rates";
const db = {
  trafficSnapshots: [
    gsc({
      id: "traffic_1",
      host: "example.com",
      source: "gsc_csv",
      capturedAt: "2026-05-01",
      rows: [
        { page: uncertainDrop, date: "2026-05-01", clicks: 100, impressions: 1000 },
        { page: reviewedDrop, date: "2026-05-01", clicks: 100, impressions: 1000, minimumSamplePassed: true, seasonalityReviewed: true, algorithmUpdatesReviewed: true, releaseHistoryReviewed: true, queryDeviceCountryReviewed: true, brandNonBrandReviewed: true, temporalIntent: false },
        { page: oldEvergreen, date: "2026-05-01", clicks: 40, impressions: 500, temporalIntent: false },
        { page: timeSensitive, date: "2026-05-01", clicks: 10, impressions: 100, temporalIntent: true, outdatedFactsObserved: true }
      ]
    }),
    gsc({
      id: "traffic_2",
      host: "example.com",
      source: "gsc_csv",
      capturedAt: "2026-06-01",
      annotations: [{ type: "algorithm_update", date: "2026-05-15", page: uncertainDrop }],
      rows: [
        { page: uncertainDrop, date: "2026-06-01", clicks: 40, impressions: 500 },
        { page: reviewedDrop, date: "2026-06-01", clicks: 40, impressions: 500, minimumSamplePassed: true, seasonalityReviewed: true, algorithmUpdatesReviewed: true, releaseHistoryReviewed: true, queryDeviceCountryReviewed: true, brandNonBrandReviewed: true, temporalIntent: false },
        { page: oldEvergreen, date: "2026-06-01", clicks: 42, impressions: 520, temporalIntent: false },
        { page: timeSensitive, date: "2026-06-01", clicks: 11, impressions: 110, temporalIntent: true, outdatedFactsObserved: true }
      ]
    })
  ],
  siteAudits: [{
    host: "example.com",
    pages: [
      { url: oldEvergreen, lastmod: "2020-01-01", temporalIntent: false },
      { url: timeSensitive, lastmod: "2026-01-01", temporalIntent: true, outdatedFactsObserved: true }
    ]
  }],
  decayFreshnessSnapshots: [],
  tasks: []
};

const snapshot = buildDecayFreshnessSnapshot(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
const uncertain = snapshot.rows.find((row) => row.page === uncertainDrop);
const reviewed = snapshot.rows.find((row) => row.page === reviewedDrop);
const evergreen = snapshot.rows.find((row) => row.page === oldEvergreen);
const temporal = snapshot.rows.find((row) => row.page === timeSensitive);

check("snapshot ok", snapshot.ok === true);
check("unreviewed decline is statistically uncertain", uncertain.outcomeStatus === "statistically_uncertain" && uncertain.status === "manual_review");
check("algorithm annotation is preserved", uncertain.annotations.some((item) => item.type === "algorithm_update"));
check("reviewed decline is observed not causal", reviewed.outcomeStatus === "observed_change" && reviewed.reason.includes("not a cause"));
check("old evergreen page is not stale", evergreen.freshnessStatus === "not_applicable" && evergreen.status === "not_applicable" && evergreen.ageDays > 180);
check("temporal outdated facts need manual review", temporal.freshnessStatus === "manual_review" && temporal.status === "manual_review");
check("tasks are P2 investigation proposals", snapshot.tasks.length === 3 && snapshot.tasks.every((task) => task.priority === "P2" && task.priorityCeiling === "P2" && task.automationPermission === "propose" && task.causalClaimAllowed === false));
check("tasks disable new pages and guard visible changes", snapshot.tasks.every((task) => task.allowNewPages === false && task.uxGuardRequired && task.applyApprovalRequired && task.publishApprovalRequired));
check("investigations cannot become outcomes or implementation templates", snapshot.tasks.every((task) => task.outcomeEligible === false && task.implementationTemplateEligible === false && task.stableKey));
check("tasks do not prescribe rewrite", snapshot.tasks.every((task) => !/refresh the page|rewrite title|expand content|build content around|create landing/i.test(`${task.title} ${task.how}`)));
check("integrity rejects age and causal shortcuts", snapshot.integrity.join(" ").includes("Page age") && snapshot.integrity.join(" ").includes("not a causal diagnosis"));

const sparse = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({ id: "traffic_3", host: "example.com", rows: [{ page: "https://example.com/one-point", clicks: 5, impressions: 100 }] })] }, { host: "example.com" });
check("single point awaits followup and keeps freshness unknown", sparse.rows[0].outcomeStatus === "awaiting_followup" && sparse.rows[0].freshnessStatus === "needs_data" && sparse.rows[0].status === "needs_data" && sparse.taskCount === 0);

const duplicatedViews = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({
  id: "same_snapshot",
  host: "example.com",
  source: "gsc_csv",
  capturedAt: "2026-06-01",
  rows: [{ page: "https://example.com/same", date: "2026-06-01", clicks: 100, impressions: 1000, temporalIntent: false }],
  topPages: [{ page: "https://example.com/same", clicks: 20, impressions: 200 }],
  scope: { site: { topPages: [{ page: "https://example.com/same", clicks: 20, impressions: 200 }] } }
})] }, { host: "example.com" });
check("same snapshot derived views are not extra periods", duplicatedViews.rows[0].pointCount === 1 && duplicatedViews.rows[0].outcomeStatus === "awaiting_followup");

const undated = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({ id: "undated", host: "example.com", rows: [
  { page: "https://example.com/undated", clicks: 100, impressions: 1000, temporalIntent: false },
  { page: "https://example.com/undated", clicks: 40, impressions: 400, temporalIntent: false }
] })] }, { host: "example.com" });
check("undated rows cannot form a trend", undated.rows[0].datedPointCount === 0 && undated.rows[0].outcomeStatus === "awaiting_followup" && undated.rows[0].status === "needs_data");

const disjointMetrics = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({ id: "disjoint", host: "example.com", rows: [
  { page: "https://example.com/disjoint", date: "2026-05-01", clicks: 100, impressions: "", temporalIntent: false },
  { page: "https://example.com/disjoint", date: "2026-06-01", clicks: "", impressions: 400, temporalIntent: false }
] })] }, { host: "example.com" });
check("periods need a common known metric", disjointMetrics.rows[0].outcomeStatus === "awaiting_followup" && disjointMetrics.rows[0].clickChangePct === "" && disjointMetrics.rows[0].impressionChangePct === "");

const captureIsNotLastmod = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({ id: "capture", host: "example.com", capturedAt: "2020-01-01", rows: [
  { page: "https://example.com/capture", date: "2026-05-01", clicks: 10, impressions: 100, temporalIntent: false },
  { page: "https://example.com/capture", date: "2026-06-01", clicks: 12, impressions: 120, temporalIntent: false }
] })] }, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("traffic capture time is not content lastmod", captureIsNotLastmod.rows[0].lastmod === "" && captureIsNotLastmod.rows[0].ageDays === "");

const customVerified = buildDecayFreshnessSnapshot({ trafficSnapshots: [{ id: "custom", host: "example.com", source: "custom_import", verified: true, rows: [{ page: uncertainDrop, date: "2026-06-01", clicks: 100, impressions: 1000 }] }] }, { host: "example.com" });
check("self-declared custom verified is not GSC provenance", customVerified.rowCount === 0);

const lowSample = buildDecayFreshnessSnapshot({ trafficSnapshots: [gsc({
  id: "low_sample",
  host: "example.com",
  source: "gsc_csv",
  rows: [
    { page: "https://example.com/low-sample", date: "2026-05-01", clicks: 2, impressions: 10, temporalIntent: false },
    { page: "https://example.com/low-sample", date: "2026-06-01", clicks: 0, impressions: 2, temporalIntent: false }
  ]
})] }, { host: "example.com" });
check("low sample decline cannot become observed", lowSample.rows[0].outcomeStatus === "statistically_uncertain");

const manualOnly = buildDecayFreshnessSnapshot({ trafficSnapshots: [{ id: "manual_traffic", host: "example.com", source: "manual", verified: false, rows: [{ page: uncertainDrop, date: "2026-06-01", clicks: 100, impressions: 1000 }] }] }, { host: "example.com" });
check("manual traffic does not create comparison rows", manualOnly.rowCount === 0 && manualOnly.summary.ready === false);

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreDecayFreshness(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores snapshot", stored.id && storeDb.decayFreshnessSnapshots.length === 1);
check("workbench stores investigation tasks", storeDb.tasks.length === 3 && storeDb.tasks.some((task) => task.category === "traffic_change_investigation") && storeDb.tasks.some((task) => task.category === "freshness_evidence_review"));
buildAndStoreDecayFreshness(storeDb, { host: "example.com", site: "example.com" });
check("repeat build upserts open investigation tasks", storeDb.tasks.length === 3);

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;

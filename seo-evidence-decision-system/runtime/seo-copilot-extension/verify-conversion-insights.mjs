import { parseConversionCsv, summarizeConversionRows } from "./conversion-insights.mjs";
import { importConversionSnapshot } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const csv = `landingPage,query,sessions,users,views,engagedSessions,engagementRate,avgEngagementTime,conversions,conversionRate,revenue,sourceMedium,device,country,date
/en/ai-roleplay-app,ai roleplay app,1200,980,1800,420,35%,00:01:12,18,1.5%,250,google / organic,desktop,US,2026-06-01
/en/slow-burn-ai-roleplay,slow burn ai roleplay,300,260,410,68,22%,00:00:38,0,0%,0,google / organic,mobile,US,2026-06-01
/en/unknown,unknown keyword,,,,,,,,,,google / organic,desktop,US,2026-06-01`;

const snapshot = parseConversionCsv(csv, { site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai", importedAt: "2026-06-18T00:00:00.000Z" });
const strong = snapshot.rows[0];
const gap = snapshot.rows[1];
const blank = snapshot.rows[2];
const summary = summarizeConversionRows(snapshot.rows);

check("snapshot ok", snapshot.ok === true);
check("parses rows", snapshot.rowCount === 3 && snapshot.rows.length === 3);
check("normalizes relative page", strong.landingPage === "https://alphane.ai/en/ai-roleplay-app");
check("parses percent conversion rate", strong.conversionRate === 0.015 && strong.engagementRate === 0.35);
check("keeps real zero conversions", gap.conversions === 0 && gap.revenue === 0 && gap.conversionRate === 0);
check("keeps blank metrics unknown", blank.sessions === "" && blank.conversions === "" && blank.conversionRate === "");
check("summary aggregates numeric rows", summary.sessions === 1500 && summary.conversions === 18);
check("summary exposes known and unknown conversion coverage", summary.knownConversions === 2 && summary.unknownConversions === 1 && summary.conversionRate === "");
check("detects high traffic no conversion", summary.highTrafficNoConversion === 1 && gap.opportunityType === "high_traffic_no_conversion");
check("creates conversion investigation tasks", snapshot.taskCount >= 2 && snapshot.tasks.some((task) => task.category === "conversion_investigation"));
check("creates UX low engagement task", snapshot.tasks.some((task) => task.category === "ux_content_match"));
check("tasks require proof", snapshot.tasks.every((task) => task.proof.required === true && task.proof.status === "missing"));
check("fixed conversion thresholds are P2 local heuristics", snapshot.tasks.every((task) => task.priority === "P2" && task.evidenceClass === "local_heuristic" && task.severityBoundary.includes("P2 local investigation")));
check("visible conversion ideas are governed proposals", snapshot.tasks.every((task) => task.automationPermission === "propose" && task.allowNewPages === false && task.outcomeEligible === false && task.implementationTemplateEligible === false && task.requiresUxGuard === true && task.approvalPolicy.applyLocalRequired === true && task.approvalPolicy.publishExternalRequired === true && task.approvalPolicy.publishApprovalMustBeSeparate === true));
check("conversion tasks do not directly prescribe adding CTA or rewriting", snapshot.tasks.every((task) => !/\badd (?:a |an )?(?:cta|proof|internal link)|\brewrite (?:the )?(?:intro|first screen)/i.test(task.how)));
const blankConversionWithTraffic = parseConversionCsv("landingPage,sessions,conversions,conversionRate,sourceMedium\n/en/blank-conversion,100,,,google / organic", { host: "alphane.ai", origin: "https://alphane.ai" });
check("blank conversion with known sessions stays unknown", blankConversionWithTraffic.rows[0].conversions === "" && blankConversionWithTraffic.rows[0].conversionRate === "" && blankConversionWithTraffic.rows[0].opportunityType === "monitor" && blankConversionWithTraffic.summary.conversions === "" && blankConversionWithTraffic.summary.conversionRate === "" && blankConversionWithTraffic.summary.knownConversions === 0 && blankConversionWithTraffic.summary.unknownConversions === 1 && blankConversionWithTraffic.summary.highTrafficNoConversion === 0 && blankConversionWithTraffic.taskCount === 0);
check("integrity says no fabrication", snapshot.integrity.join(" ").includes("does not estimate or fabricate"));

const db = { conversionSnapshots: [], tasks: [] };
const imported = importConversionSnapshot(db, { csv, site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai", sourceLabel: "verify ga4 csv" });
check("workbench import stores snapshot", imported.id && db.conversionSnapshots.length === 1);
check("workbench import stores tasks", db.tasks.length === imported.taskCount && db.tasks.every((task) => task.source === "conversion_insights"));

let rejectedEmpty = false;
try {
  importConversionSnapshot({ conversionSnapshots: [], tasks: [] }, { csv: "landingPage,sessions\n", site: "alphane.ai" });
} catch (error) {
  rejectedEmpty = error.message.includes("no landing page rows");
}
check("empty conversion CSV rejected", rejectedEmpty);

const placeholderConversion = parseConversionCsv("landingPage,query,sessions,users,views,engagedSessions,engagementRate,avgEngagementTime,conversions,conversionRate,revenue,sourceMedium,device,country,date\n/page,search query,,,,,,,,,,,,,YYYY-MM-DD", { host: "alphane.ai", origin: "https://alphane.ai" });
check("placeholder conversion template ignored", placeholderConversion.rowCount === 0 && placeholderConversion.tasks.length === 0);
let rejectedPlaceholder = false;
try {
  importConversionSnapshot({ conversionSnapshots: [], tasks: [] }, { csv: "landingPage,query,sessions,users,views,engagedSessions,engagementRate,avgEngagementTime,conversions,conversionRate,revenue,sourceMedium,device,country,date\n/page,search query,,,,,,,,,,,,,YYYY-MM-DD", site: "alphane.ai", host: "alphane.ai", origin: "https://alphane.ai" });
} catch (error) {
  rejectedPlaceholder = error.message.includes("no landing page rows");
}
check("placeholder conversion import rejected", rejectedPlaceholder);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

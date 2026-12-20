import { appendChangeLog, buildChangeLogTimeline } from "./change-log.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  jobs: [
    {
      jobId: "job_import_1",
      siteId: "example.com",
      host: "example.com",
      jobType: "conversion_import",
      status: "succeeded",
      createdAt: "2026-06-18T00:00:00Z",
      startedAt: "2026-06-18T00:00:01Z",
      finishedAt: "2026-06-18T00:00:02Z",
      snapshotId: "conversion_1",
      inputRefs: ["ga4.csv"],
      outputRefs: ["conversion:conversion_1", "tasks:2"]
    },
    {
      jobId: "job_fail_1",
      siteId: "example.com",
      host: "example.com",
      jobType: "semrush_import",
      status: "failed",
      createdAt: "2026-06-18T01:00:00Z",
      startedAt: "2026-06-18T01:00:01Z",
      finishedAt: "2026-06-18T01:00:02Z",
      errorCode: "validation_error",
      errorMessage: "Missing Keyword"
    }
  ],
  tasks: [
    {
      id: "task_1",
      host: "example.com",
      source: "keyword_matrix",
      priority: "P1",
      status: "verified",
      createdAt: "2026-06-18T02:00:00Z",
      updatedAt: "2026-06-18T03:00:00Z",
      title: "Rewrite AI roleplay page",
      url: "https://example.com/ai-roleplay",
      keyword: "ai roleplay app",
      evidenceId: "ev_1",
      proof: { required: true, status: "provided", note: "GSC row" }
    },
    {
      id: "task_2",
      host: "example.com",
      source: "pagespeed_insights",
      priority: "P2",
      status: "done",
      createdAt: "2026-06-18T04:00:00Z",
      updatedAt: "2026-06-18T05:00:00Z",
      title: "Improve LCP",
      url: "https://example.com/slow-burn",
      proof: { required: true, status: "missing" }
    }
  ],
  conversionSnapshots: [
    { id: "conversion_1", host: "example.com", importedAt: "2026-06-18T00:00:03Z", rowCount: 2, taskCount: 2, sourceLabel: "GA4 CSV" }
  ],
  impactEffortSnapshots: [
    { id: "impact_1", host: "example.com", createdAt: "2026-06-18T06:00:00Z", cardCount: 3, taskCount: 1 }
  ],
  changeLog: []
};

const explicit = appendChangeLog(db, {
  occurredAt: "2026-06-18T07:00:00Z",
  host: "example.com",
  entityType: "task",
  entityId: "task_2",
  action: "status_changed",
  title: "Improve LCP",
  before: { status: "todo" },
  after: { status: "done", proofStatus: "missing" },
  proofStatus: "missing",
  source: "task_update"
});

const timeline = buildChangeLogTimeline(db, { host: "example.com", generatedAt: "2026-06-18T08:00:00Z" });

check("append creates explicit event", explicit.id && db.changeLog.length === 1);
check("timeline ok", timeline.ok === true);
check("timeline includes explicit event", timeline.events.some((event) => event.id === explicit.id && event.source === "task_update"));
check("timeline infers job events", timeline.events.some((event) => event.entityType === "job" && event.action === "succeeded" && event.entityId === "job_import_1"));
check("timeline infers failed jobs", timeline.summary.failedJobs === 1 && timeline.events.some((event) => event.action === "failed"));
check("timeline infers task verified only with proof", timeline.summary.verifiedTasks === 1 && timeline.summary.proofProvided >= 1);
check("timeline infers snapshots", timeline.events.some((event) => event.entityType === "impact_effort" && event.action === "snapshot_created"));
check("timeline sorted newest first", timeline.events[0].occurredAt >= timeline.events[timeline.events.length - 1].occurredAt);
check("integrity says workflow not outcome proof", timeline.integrity.join(" ").includes("does not prove rankings"));

const otherHost = buildChangeLogTimeline(db, { host: "other.com" });
check("host filter works", otherHost.count === 0);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

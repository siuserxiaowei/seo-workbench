import { appendJob, buildRunManifest, createJob, failJob, filterJobs, finishJob, retryJob, startJob, summarizeJobs } from "./job-center.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const queued = createJob({
  host: "example.com",
  jobType: "site_crawl",
  inputRefs: ["https://example.com"],
  createdAt: "2026-06-18T01:00:00.000Z"
});
check("job starts queued", queued.status === "queued" && queued.host === "example.com" && queued.jobType === "site_crawl");
check("job has prd fields", Boolean(queued.jobId) && queued.siteId === "example.com" && Array.isArray(queued.inputRefs) && Array.isArray(queued.outputRefs));

const running = startJob(queued, { startedAt: "2026-06-18T01:01:00.000Z", progressTotal: 10 });
check("job can start", running.status === "running" && running.progressTotal === 10);

const succeeded = finishJob(running, {
  finishedAt: "2026-06-18T01:02:00.000Z",
  snapshotId: "site_audit_1",
  outputRefs: ["site_audit:site_audit_1"],
  progressCurrent: 10,
  progressTotal: 10
});
check("job can succeed", succeeded.status === "succeeded" && succeeded.snapshotId === "site_audit_1" && succeeded.errorMessage === "");

const failed = failJob(running, new Error("timeout"), { errorCode: "timeout" });
check("job can fail with error", failed.status === "failed" && failed.errorCode === "timeout" && failed.errorMessage === "timeout");

const retry = retryJob(failed, { createdAt: "2026-06-18T01:03:00.000Z" });
check("retry increments count", retry.status === "retrying" && retry.retryCount === 1 && retry.errorMessage === "");

const jobs = [queued, running, succeeded, failed, retry, createJob({ host: "other.com", jobType: "semrush_import" })];
const summary = summarizeJobs(jobs);
check("summary counts statuses", summary.total === 6 && summary.succeeded === 1 && summary.failed === 1 && summary.retrying === 1);
check("filter by host", filterJobs(jobs, { host: "example.com" }).length === 5);
check("filter by job type", filterJobs(jobs, { jobType: "site_crawl" }).length === 5);
check("append caps and keeps job", appendJob([], succeeded)[0].jobId === succeeded.jobId);

const manifest = buildRunManifest(succeeded, { generatedAt: "2026-06-18T01:04:00.000Z" });
check("manifest includes output refs", manifest.jobId === succeeded.jobId && manifest.snapshotId === "site_audit_1" && manifest.outputRefs[0] === "site_audit:site_audit_1");

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

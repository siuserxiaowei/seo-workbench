function createJob(input = {}) {
  const now = input.createdAt || new Date().toISOString();
  const host = normalizeHost(input.host || input.site || "");
  const jobType = String(input.jobType || input.type || "manual_job");
  return {
    jobId: input.jobId || `job_${jobType}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    siteId: String(input.siteId || host || input.site || "default"),
    host,
    jobType,
    status: input.status || "queued",
    priority: input.priority || "normal",
    createdAt: now,
    startedAt: input.startedAt || "",
    finishedAt: input.finishedAt || "",
    progressCurrent: Number(input.progressCurrent || 0),
    progressTotal: Number(input.progressTotal || 0),
    retryCount: Number(input.retryCount || 0),
    errorCode: String(input.errorCode || ""),
    errorMessage: String(input.errorMessage || ""),
    logPath: String(input.logPath || ""),
    inputRefs: normalizeRefs(input.inputRefs),
    outputRefs: normalizeRefs(input.outputRefs),
    snapshotId: String(input.snapshotId || ""),
    createdBy: String(input.createdBy || "seo_copilot_workbench")
  };
}

function startJob(job, input = {}) {
  return {
    ...job,
    status: "running",
    startedAt: input.startedAt || job.startedAt || new Date().toISOString(),
    progressCurrent: Number(input.progressCurrent || job.progressCurrent || 0),
    progressTotal: Number(input.progressTotal || job.progressTotal || 0)
  };
}

function finishJob(job, input = {}) {
  const status = input.status === "failed" ? "failed" : input.status === "canceled" ? "canceled" : "succeeded";
  return {
    ...job,
    status,
    finishedAt: input.finishedAt || new Date().toISOString(),
    progressCurrent: Number(input.progressCurrent ?? job.progressCurrent ?? 0),
    progressTotal: Number(input.progressTotal ?? job.progressTotal ?? 0),
    errorCode: status === "failed" ? String(input.errorCode || "job_failed") : "",
    errorMessage: status === "failed" ? String(input.errorMessage || input.error || "Job failed") : "",
    outputRefs: normalizeRefs(input.outputRefs || job.outputRefs),
    snapshotId: String(input.snapshotId || job.snapshotId || "")
  };
}

function failJob(job, error, input = {}) {
  return finishJob(job, {
    ...input,
    status: "failed",
    errorCode: input.errorCode || "runtime_error",
    errorMessage: error && error.message ? error.message : String(error || "Job failed")
  });
}

function retryJob(job, input = {}) {
  return {
    ...createJob({
      ...job,
      ...input,
      status: "retrying",
      retryCount: Number(job.retryCount || 0) + 1,
      jobId: input.jobId || `job_${job.jobType || "retry"}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    }),
    startedAt: "",
    finishedAt: "",
    errorCode: "",
    errorMessage: ""
  };
}

function appendJob(jobs, job) {
  return [...(Array.isArray(jobs) ? jobs : []), job].slice(-500);
}

function summarizeJobs(jobs = []) {
  return {
    total: jobs.length,
    queued: jobs.filter((job) => job.status === "queued").length,
    running: jobs.filter((job) => job.status === "running").length,
    succeeded: jobs.filter((job) => job.status === "succeeded").length,
    failed: jobs.filter((job) => job.status === "failed").length,
    retrying: jobs.filter((job) => job.status === "retrying").length,
    canceled: jobs.filter((job) => job.status === "canceled").length,
    byType: countBy(jobs, "jobType"),
    byStatus: countBy(jobs, "status")
  };
}

function buildRunManifest(job, extra = {}) {
  return {
    manifestId: extra.manifestId || `manifest_${job.jobId}`,
    generatedAt: extra.generatedAt || new Date().toISOString(),
    jobId: job.jobId,
    siteId: job.siteId,
    host: job.host,
    jobType: job.jobType,
    status: job.status,
    snapshotId: job.snapshotId,
    inputRefs: job.inputRefs,
    outputRefs: job.outputRefs,
    errorCode: job.errorCode,
    errorMessage: job.errorMessage
  };
}

function normalizeRefs(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (value == null || value === "") return [];
  return [String(value)];
}

function filterJobs(jobs, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const status = String(input.status || "");
  const jobType = String(input.jobType || input.type || "");
  return (Array.isArray(jobs) ? jobs : [])
    .filter((job) => !host || job.host === host || normalizeHost(job.siteId) === host)
    .filter((job) => !status || job.status === status)
    .filter((job) => !jobType || job.jobType === jobType)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  appendJob,
  buildRunManifest,
  createJob,
  failJob,
  filterJobs,
  finishJob,
  retryJob,
  startJob,
  summarizeJobs
};

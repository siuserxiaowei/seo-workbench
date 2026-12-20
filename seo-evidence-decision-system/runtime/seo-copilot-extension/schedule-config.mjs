function upsertSchedule(schedules = [], input = {}) {
  const schedule = normalizeSchedule(input);
  const list = Array.isArray(schedules) ? schedules : [];
  const index = list.findIndex((item) => item.id === schedule.id || (item.host === schedule.host && item.frequency === schedule.frequency));
  if (index === -1) return [...list, schedule];
  return list.map((item, itemIndex) => itemIndex === index ? { ...item, ...schedule, createdAt: item.createdAt || schedule.createdAt } : item);
}

function normalizeSchedule(input = {}) {
  const now = input.updatedAt || new Date().toISOString();
  const host = normalizeHost(input.host || input.site || "");
  if (!host) throw new Error("schedule host is required");
  const frequency = normalizeFrequency(input.frequency || input.kind || "weekly");
  const timeLocal = normalizeTime(input.timeLocal || input.time || defaultTime(frequency));
  const timezone = String(input.timezone || "Asia/Shanghai");
  const dayOfWeek = frequency === "weekly" ? normalizeDay(input.dayOfWeek || input.day || "monday") : "";
  const modules = normalizeModules(input.modules || defaultModules(frequency));
  const status = input.status === "paused" || input.status === "PAUSED" ? "paused" : "active";
  return {
    id: input.id || `schedule_${host.replace(/[^a-z0-9]+/gi, "_")}_${frequency}`,
    createdAt: input.createdAt || now,
    updatedAt: now,
    host,
    site: String(input.site || host),
    name: String(input.name || `${host} ${frequency} SEO run`),
    frequency,
    dayOfWeek,
    timeLocal,
    timezone,
    status,
    modules,
    destination: "web_workbench",
    nextRunAt: input.nextRunAt || estimateNextRun({ frequency, dayOfWeek, timeLocal, timezone, now }),
    lastRunAt: input.lastRunAt || "",
    lastRunStatus: input.lastRunStatus || "",
    notes: String(input.notes || "")
  };
}

function buildScheduleState(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const schedules = (Array.isArray(db.schedules) ? db.schedules : [])
    .filter((item) => !host || item.host === host || normalizeHost(item.site) === host)
    .map((item) => normalizeSchedule(item))
    .sort((a, b) => String(a.nextRunAt || "").localeCompare(String(b.nextRunAt || "")));
  return {
    ok: true,
    host,
    count: schedules.length,
    schedules,
    summary: summarizeSchedules(schedules),
    integrity: [
      "Schedules are stored as web workbench configuration and visible run intent.",
      "This module does not install system cron, send XiaoQi/OpenClaw notifications, or claim a run happened without a job record.",
      "A scheduled run is considered executed only when matching job history exists."
    ]
  };
}

function summarizeSchedules(schedules = []) {
  return {
    total: schedules.length,
    active: schedules.filter((item) => item.status === "active").length,
    paused: schedules.filter((item) => item.status === "paused").length,
    daily: schedules.filter((item) => item.frequency === "daily").length,
    weekly: schedules.filter((item) => item.frequency === "weekly").length,
    modules: countModules(schedules)
  };
}

function defaultScheduleSet(input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  return [
    normalizeSchedule({ host, site: input.site || host, frequency: "daily", timeLocal: "08:17", modules: ["traffic", "alerts", "change_log"], notes: "Daily lightweight evidence refresh." }),
    normalizeSchedule({ host, site: input.site || host, frequency: "weekly", dayOfWeek: "monday", timeLocal: "09:41", modules: ["site_audit", "keyword_matrix", "content_quality", "impact_effort", "entity_brand", "report"], notes: "Weekly full SEO snapshot." })
  ];
}

function normalizeFrequency(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "daily" || text === "weekly") return text;
  throw new Error(`unsupported schedule frequency: ${value}`);
}

function normalizeTime(value) {
  const text = String(value || "").trim();
  const match = text.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) throw new Error("schedule timeLocal must be HH:mm");
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function normalizeDay(value) {
  const text = String(value || "").trim().toLowerCase();
  const aliases = { mon: "monday", monday: "monday", tue: "tuesday", tuesday: "tuesday", wed: "wednesday", wednesday: "wednesday", thu: "thursday", thursday: "thursday", fri: "friday", friday: "friday", sat: "saturday", saturday: "saturday", sun: "sunday", sunday: "sunday" };
  if (!aliases[text]) throw new Error(`unsupported schedule day: ${value}`);
  return aliases[text];
}

function normalizeModules(value) {
  const modules = Array.isArray(value) ? value : String(value || "").split(/[,\n;|]+/);
  return modules.map((item) => String(item).trim()).filter(Boolean);
}

function defaultModules(frequency) {
  return frequency === "daily"
    ? ["traffic", "alerts", "change_log"]
    : ["site_audit", "keyword_matrix", "content_quality", "impact_effort", "entity_brand", "report"];
}

function defaultTime(frequency) {
  return frequency === "daily" ? "08:17" : "09:41";
}

function estimateNextRun({ frequency, dayOfWeek, timeLocal, now }) {
  const base = new Date(now || new Date().toISOString());
  if (Number.isNaN(base.getTime())) return "";
  const [hour, minute] = String(timeLocal || "09:00").split(":").map(Number);
  const next = new Date(base);
  next.setHours(hour, minute, 0, 0);
  if (frequency === "daily") {
    if (next <= base) next.setDate(next.getDate() + 1);
    return next.toISOString();
  }
  const targetDay = dayIndex(dayOfWeek || "monday");
  let delta = (targetDay - next.getDay() + 7) % 7;
  if (delta === 0 && next <= base) delta = 7;
  next.setDate(next.getDate() + delta);
  return next.toISOString();
}

function dayIndex(day) {
  return { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }[day] ?? 1;
}

function countModules(schedules) {
  return schedules.reduce((acc, schedule) => {
    (schedule.modules || []).forEach((module) => {
      acc[module] = (acc[module] || 0) + 1;
    });
    return acc;
  }, {});
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

export {
  buildScheduleState,
  defaultScheduleSet,
  normalizeSchedule,
  upsertSchedule
};

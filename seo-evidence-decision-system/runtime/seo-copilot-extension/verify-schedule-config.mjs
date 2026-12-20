import { buildScheduleState, defaultScheduleSet, normalizeSchedule, upsertSchedule } from "./schedule-config.mjs";
import { buildScheduleState as buildScheduleStateFromApi } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const daily = normalizeSchedule({
  host: "example.com",
  frequency: "daily",
  timeLocal: "8:17",
  modules: ["traffic", "alerts"],
  updatedAt: "2026-06-18T00:00:00Z"
});

check("normalizes daily schedule", daily.frequency === "daily" && daily.timeLocal === "08:17" && daily.destination === "web_workbench");
check("sets next run", Boolean(daily.nextRunAt));

const weekly = normalizeSchedule({
  host: "example.com",
  frequency: "weekly",
  dayOfWeek: "mon",
  timeLocal: "09:41",
  updatedAt: "2026-06-18T00:00:00Z"
});
check("normalizes weekly day", weekly.dayOfWeek === "monday");
check("default weekly modules include report", weekly.modules.includes("report"));

let schedules = [];
schedules = upsertSchedule(schedules, daily);
schedules = upsertSchedule(schedules, { ...daily, status: "paused", modules: ["traffic"], updatedAt: "2026-06-18T01:00:00Z" });
schedules = upsertSchedule(schedules, weekly);
check("upsert updates existing schedule", schedules.length === 2 && schedules.find((item) => item.frequency === "daily").status === "paused");

const defaults = defaultScheduleSet({ host: "example.com" });
check("defaults create daily weekly", defaults.length === 2 && defaults.some((item) => item.frequency === "daily") && defaults.some((item) => item.frequency === "weekly"));

const state = buildScheduleState({ schedules }, { host: "example.com" });
check("state ok", state.ok === true);
check("summary counts schedules", state.summary.total === 2 && state.summary.active === 1 && state.summary.paused === 1);
check("integrity says no cron notifications", state.integrity.join(" ").includes("does not install system cron") && state.integrity.join(" ").includes("XiaoQi/OpenClaw"));

const apiState = buildScheduleStateFromApi({ schedules }, { host: "example.com" });
check("workbench export builds schedule state", apiState.ok === true && apiState.count === 2);

let invalidTime = false;
try {
  normalizeSchedule({ host: "example.com", frequency: "daily", timeLocal: "25:00" });
} catch (error) {
  invalidTime = error.message.includes("HH:mm");
}
check("invalid time rejected", invalidTime);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}

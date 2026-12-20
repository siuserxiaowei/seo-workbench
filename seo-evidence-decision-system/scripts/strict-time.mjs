const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/;

function daysInMonth(year, month) {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseStrictIsoDateTime(value) {
  if (typeof value !== "string") return null;
  const match = value.match(ISO_DATE_TIME);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText = "00", , zone] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  if (zone !== "Z") {
    const zoneMatch = zone.match(/^[+-](\d{2}):(\d{2})$/);
    const offsetHour = Number(zoneMatch?.[1]);
    const offsetMinute = Number(zoneMatch?.[2]);
    if (!zoneMatch || offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return null;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function validStrictTimeWindow(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const from = parseStrictIsoDateTime(value.from);
  const to = parseStrictIsoDateTime(value.to);
  return from !== null && to !== null && from < to;
}

export function validNullableStrictTimeWindow(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (value.from === null && value.to === null) return true;
  return validStrictTimeWindow(value);
}

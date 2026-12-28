// The Apps Script validator dates every registration in Phnom Penh, so ages and
// the date-picker range use that calendar day whatever the browser's time zone.
let phnomPenhFormat;
try {
  phnomPenhFormat = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Phnom_Penh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
} catch {
  // Browsers without time zone data: Cambodia keeps UTC+7 all year.
}

// Today's date in Phnom Penh as YYYY-MM-DD.
export function phnomPenhToday(now = new Date()) {
  if (!phnomPenhFormat)
    return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  const parts = Object.fromEntries(
    phnomPenhFormat.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const calendarDay = (today) =>
  today instanceof Date ? phnomPenhToday(today) : today;

// Real YYYY-MM-DD calendar dates only: Date's rollover of invalid days is refused.
export function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T12:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

// Completed years on `today` (a YYYY-MM-DD day, or an instant read in Phnom
// Penh), compared as strings exactly like the backend's registrationAge_.
export function ageOnDate(value, today = new Date()) {
  if (!isCalendarDate(value)) return NaN;
  const day = calendarDay(today);
  return (
    Number(day.slice(0, 4)) -
    Number(value.slice(0, 4)) -
    (day.slice(5) < value.slice(5) ? 1 : 0)
  );
}

// The same month and day `years` earlier. 29 February becomes 28 February in a
// common year instead of rolling over into March.
function yearsBefore(day, years) {
  const year = Number(day.slice(0, 4)) - years;
  const month = Number(day.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = Math.min(Number(day.slice(8, 10)), lastDay);
  return `${String(year).padStart(4, "0")}-${day.slice(5, 7)}-${String(date).padStart(2, "0")}`;
}

const nextDay = (day) =>
  new Date(Date.parse(day + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

// The ages the school teaches.
export const MIN_AGE = 4;
export const MAX_AGE = 100;

// Date-picker range for students of those ages on `today`. It includes the
// children who cannot register online yet (utils/limits.js), so that their
// parents can enter the date and read what to do instead.
export function dobLimits(today = new Date()) {
  const day = calendarDay(today);
  return { min: nextDay(yearsBefore(day, MAX_AGE + 1)), max: yearsBefore(day, MIN_AGE) };
}

const locales = { en: "en-GB", zh: "zh-CN" };
// Chromium ships without Khmer date names and would show English instead.
const khmerMonths = [
  "មករា",
  "កុម្ភៈ",
  "មីនា",
  "មេសា",
  "ឧសភា",
  "មិថុនា",
  "កក្កដា",
  "សីហា",
  "កញ្ញា",
  "តុលា",
  "វិច្ឆិកា",
  "ធ្នូ",
];

// Accepts a timestamp or a YYYY-MM-DD calendar date; anything else is returned as is.
export function formatDate(value, lang, { time = false } = {}) {
  let date = new Date(value);
  if (typeof value === "string") {
    if (!isCalendarDate(value)) return value;
    const [year, month, day] = value.split("-").map(Number);
    date = new Date(year, month - 1, day);
  }
  if (lang === "km") {
    const day = `${date.getDate()} ${khmerMonths[date.getMonth()]} ${date.getFullYear()}`;
    const clock = [date.getHours(), date.getMinutes()]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
    return time ? `${day} ${clock}` : day;
  }
  return new Intl.DateTimeFormat(locales[lang], {
    dateStyle: "long",
    ...(time && { timeStyle: "short" }),
  }).format(date);
}

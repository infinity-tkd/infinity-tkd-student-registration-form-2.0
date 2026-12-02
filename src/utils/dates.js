// Parse local calendar dates without accepting Date's rollover of invalid days.
export function ageOnDate(value, today = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return NaN;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    return NaN;
  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  )
    age--;
  return age;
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
    if (Number.isNaN(ageOnDate(value))) return value;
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

// Registration form rules that must agree with the Apps Script validator.
// Pure helpers, the real backend source in an in-memory harness, and source
// checks of App.jsx: no browser, network or live registration.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ageOnDate, dobLimits, MAX_AGE, MIN_AGE, phnomPenhToday } from "../src/utils/dates.js";
import {
  freeClassLink,
  MAX_WEIGHT,
  MIN_WEIGHT,
  ONLINE_MIN_AGE,
  ONLINE_MIN_WEIGHT,
  tooLightOnline,
  tooYoungOnline,
} from "../src/utils/limits.js";
import { englishNameError, filterFieldInput } from "../src/utils/input.js";
import { alertsNudgeEndpoint, failureOutcome, nudgeRegistrationAlerts, submitRegistration } from "../src/utils/api.js";
import { timeSlotLabel } from "../src/utils/schedule.js";
import { i18n } from "../src/data/translations.js";
import { interfaceCopy } from "../src/data/interface.js";
import { reliabilityCopy } from "../src/data/reliability.js";
import { backendHarness, validRegistration } from "./helpers/backend-harness.mjs";

const app = readFileSync("src/App.jsx", "utf8").replace(/\r\n/g, "\n");
const backendAge = backendHarness().context.registrationAge_;
const backendAccepts = (changes) =>
  backendHarness().request({ ...validRegistration, ...changes });
const shiftDay = (day, days) =>
  new Date(Date.parse(day + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);

// Ages and date limits follow the Phnom Penh calendar, whatever the device's zone.
process.env.TZ = "America/Los_Angeles";
const phnomPenhPastMidnight = new Date("2026-10-15T17:30:00Z");
assert.equal(phnomPenhPastMidnight.getDate(), 15, "test time zone must apply");
assert.equal(phnomPenhToday(phnomPenhPastMidnight), "2026-10-16");
assert.equal(phnomPenhToday(new Date("2026-10-15T16:59:59Z")), "2026-10-15");
assert.equal(ageOnDate("2020-10-16", phnomPenhPastMidnight), 6);
assert.equal(ageOnDate("2009-10-16", phnomPenhPastMidnight), 17); // no parent consent needed
assert.deepEqual(dobLimits(phnomPenhPastMidnight), { min: "1925-10-17", max: "2022-10-16" });
process.env.TZ = "Pacific/Kiritimati";
const phnomPenhEvening = new Date("2026-10-15T11:00:00Z");
assert.equal(phnomPenhEvening.getDate(), 16, "test time zone must apply");
assert.equal(ageOnDate("2020-10-16", phnomPenhEvening), 5);
assert.equal(ageOnDate("2009-10-16", phnomPenhEvening), 16); // parent consent still needed
assert.deepEqual(dobLimits(phnomPenhEvening), { min: "1925-10-16", max: "2022-10-15" });
process.env.TZ = "Asia/Phnom_Penh";
assert.match(app, /const dobRange = dobLimits\(\);/);
assert.match(app, /min: dobRange\.min,\s*max: dobRange\.max,/);
assert.doesNotMatch(app, /getFullYear\(\) - (?:4|6|101)/);
console.log("PASS age, parent-consent age and date-picker range use the Phnom Penh day in any device time zone");

// Date-picker limits on every day of ten years (three leap days) match the backend's age rule.
assert.deepEqual(dobLimits("2028-02-29"), { min: "1927-03-01", max: "2024-02-29" });
assert.deepEqual(dobLimits("2025-02-28"), { min: "1924-02-29", max: "2021-02-28" });
const birthDates = ["2000-02-29", "2004-02-28", "2004-03-01", "1999-12-31", "2018-01-01", "1926-06-15", "2001-02-29", "bad"];
for (let time = Date.UTC(2023, 0, 1, 12); time <= Date.UTC(2032, 11, 31, 12); time += 86400000) {
  const today = new Date(time).toISOString().slice(0, 10);
  const { min, max } = dobLimits(today);
  assert.equal(backendAge(max, today), 4, `max on ${today}`);
  assert.equal(backendAge(shiftDay(max, 1), today), 3, `after max on ${today}`);
  assert.equal(backendAge(min, today), 100, `min on ${today}`);
  assert.equal(backendAge(shiftDay(min, -1), today), 101, `before min on ${today}`);
  for (const dob of birthDates) assert.equal(ageOnDate(dob, today), backendAge(dob, today), `${dob} on ${today}`);
}
console.log("PASS date-picker limits clamp 29 February and equal the backend's age 4-100 boundaries every day");

// The script in this project takes every age and weight the school teaches.
const backend = readFileSync("google_apps_script.js", "utf8").replace(/\r\n/g, "\n");
const newAgeRule = `age < ${MIN_AGE} || age > ${MAX_AGE}`;
const newWeightRule = `["weight", ${MIN_WEIGHT}, ${MAX_WEIGHT}]`;
assert.ok(backend.includes(newAgeRule));
assert.ok(backend.includes(newWeightRule));

// The DEPLOYED script may be older (utils/limits.js). Whatever the form lets through, a script with those older
// limits must save: nobody fills in all five steps and is refused at the end.
const deployed = backend
  .replace(newAgeRule, `age < ${ONLINE_MIN_AGE} || age > ${MAX_AGE}`)
  .replace(newWeightRule, `["weight", ${ONLINE_MIN_WEIGHT}, ${MAX_WEIGHT}]`);
const deployedAnswer = ({ age, ...changes }) =>
  backendHarness({ sourceCode: deployed }).request({
    ...validRegistration,
    ...(age < 17 ? { parentConsent: "Agreed", relationship: "Mother" } : {}),
    ...changes,
    dob: `${2026 - age}-10-30`, // the harness's day is 30 October 2026
  }).status;
assert.ok(ONLINE_MIN_AGE >= MIN_AGE && ONLINE_MIN_WEIGHT >= MIN_WEIGHT);
assert.equal(deployedAnswer({ age: ONLINE_MIN_AGE, height: "110", weight: String(ONLINE_MIN_WEIGHT) }), "success");
if (ONLINE_MIN_AGE > MIN_AGE) assert.equal(deployedAnswer({ age: ONLINE_MIN_AGE - 1, weight: "25" }), "error");
if (ONLINE_MIN_WEIGHT > MIN_WEIGHT) assert.equal(deployedAnswer({ age: 8, weight: String(ONLINE_MIN_WEIGHT - 1) }), "error");
assert.match(app, /return ageNum >= ONLINE_MIN_AGE && ageNum <= MAX_AGE;/);
assert.match(app, /num >= ONLINE_MIN_WEIGHT &&\s*num <= MAX_WEIGHT/);
assert.match(app, /min: ONLINE_MIN_WEIGHT,\s*max: MAX_WEIGHT,/);

// Children the school teaches but the form cannot save yet get the message with the link, and nobody else does.
for (let age = 0; age <= 101; age++)
  assert.equal(tooYoungOnline(age), age >= MIN_AGE && age < ONLINE_MIN_AGE, `age ${age}`);
assert.equal(tooYoungOnline(NaN), false);
for (const weight of [0, 9, 9.9, 10, 14.5, 19.9, 20, 65, NaN])
  assert.equal(tooLightOnline(weight), weight >= MIN_WEIGHT && weight < ONLINE_MIN_WEIGHT, `${weight} kg`);
assert.equal(freeClassLink("en", 5), "https://www.infinitytkd.asia/free-class?age=4-6");
assert.equal(freeClassLink("km", 6), "https://www.infinitytkd.asia/km/free-class?age=4-6");
assert.equal(freeClassLink("zh", 7), "https://www.infinitytkd.asia/free-class?age=7-11");
assert.equal(freeClassLink("en", NaN), "https://www.infinitytkd.asia/free-class");
const digits = (text) => text.replace(/[០-៩]/g, (digit) => String("០១២៣៤៥៦៧៨៩".indexOf(digit)));
for (const language of ["en", "km", "zh"]) {
  assert.match(digits(i18n[language].err_dob_range), new RegExp(`\\b${MIN_AGE}-${MAX_AGE}\\b`), language);
  assert.match(digits(i18n[language].err_weight_range), /10\D+200/, language);
  const hint = digits(interfaceCopy[language].dobHint);
  if (ONLINE_MIN_AGE > MIN_AGE) {
    assert.match(hint, new RegExp(`(?<!\\d)${ONLINE_MIN_AGE}(?!\\d)`), language);
    // "A child of 4 or 5": the ages between the school's and the form's.
    for (const text of [hint, digits(i18n[language].err_dob_online)])
      assert.match(text, new RegExp(`(?<!\\d)${MIN_AGE}\\D+${ONLINE_MIN_AGE - 1}(?!\\d)`), language);
  } else assert.match(hint, new RegExp(`(?<!\\d)${MIN_AGE}\\D+${MAX_AGE}(?!\\d)`), language);
  if (ONLINE_MIN_WEIGHT > MIN_WEIGHT)
    assert.match(digits(i18n[language].err_weight_online), new RegExp(`(?<!\\d)${ONLINE_MIN_WEIGHT}(?!\\d)`), language);
  assert.ok(i18n[language].btn_free_class, language);
}
console.log("PASS the form never accepts an age or weight that the deployed script refuses, and says what to do instead");

// The emergency contact may be written in any script, as the backend allows.
for (const name of ["Nguyễn Thị Hồng", "Nguye\u0302\u0303n", "Hélène", "김민수", "陈 明", "សុខ ដារ៉ា", "O'Brien-Smith Jr.", "O’Brien"]) {
  assert.equal(filterFieldInput("emergencyContact", name), name);
  assert.equal(backendAccepts({ emergencyContact: name }).status, "success", name);
}
assert.equal(filterFieldInput("emergencyContact", "Sok\u200BDara\u2060\uFEFF\u0007"), "SokDara");
assert.equal(filterFieldInput("emergencyContact", "Dara <mother> 012"), "Dara mother ");
assert.match(app, /if \(typeof val === "string"\) val = filterFieldInput\(name, val\);/);
console.log("PASS emergency contact keeps letters and marks of every script, without control or zero-width characters");

// Khmer and full-width digits become 0-9 in both phone fields.
for (const name of ["phone", "emergencyPhone"]) {
  assert.equal(filterFieldInput(name, "០១២ ៣៤៥ ៦៧៨"), "012345678");
  assert.equal(filterFieldInput(name, "０１２３４５６７８９"), "0123456789");
  assert.equal(filterFieldInput(name, "+855 ១២-345 ６７８"), "85512345678");
  assert.equal(filterFieldInput(name, "៩".repeat(20)), "9".repeat(15));
}
assert.equal(backendAccepts({ phone: filterFieldInput("phone", "០១២៣៤៥៦៧៨"), emergencyPhone: filterFieldInput("emergencyPhone", "０９８７６５４３２") }).status, "success");
console.log("PASS Khmer and full-width phone digits are converted instead of removed");

// English name and signature need at least one letter, like the backend.
for (const value of ["-", "'", "- '", "--''"]) {
  assert.equal(filterFieldInput("englishName", value), value);
  assert.equal(englishNameError(value), "err_name_letter");
  assert.equal(backendAccepts({ englishName: value, signature: value }).code, "invalid_fields");
}
for (const value of ["Sok Dara", "O'Neil-Smith"]) {
  assert.equal(englishNameError(value), null);
  assert.equal(backendAccepts({ englishName: value, signature: value }).status, "success");
}
assert.equal(englishNameError("Sok1"), "err_name_format");
for (const language of ["en", "km", "zh"]) assert.ok(i18n[language].err_name_letter, language);
assert.doesNotMatch(app, /\[a-zA-Z\\s'-\]\+\$\//, "App.jsx must use englishNameError for names");
assert.match(app, /if \(name === "englishName"\) \{\s*return !!val && !englishNameError\(val\);/);
assert.match(app, /val &&\s*!englishNameError\(val\) &&/); // signature validity
assert.equal(app.match(/const problem = englishNameError\(val\);/g).length, 3); // both errors + signature toast
console.log("PASS English name and signature made only of punctuation are refused in all three languages");

// After an uncertain attempt, a later "busy" must not tell the family it was not saved.
const endpoint = "https://script.google.com/macros/s/AKfycbFixtureOnlyNotARealDeployment000/exec";
globalThis.fetch = (_url, options) =>
  new Promise((_resolve, reject) =>
    options.signal.addEventListener("abort", () => reject(new DOMException("Timed out", "AbortError"))),
  );
const timedOut = await submitRegistration(endpoint, {}, { timeoutMs: 5 }).catch((error) => error);
let outcome = failureOutcome(timedOut, false);
assert.deepEqual(outcome, { uncertain: true, message: "uncertain" });
globalThis.fetch = async () => ({ ok: true, json: async () => ({ status: "error", code: "busy", uncertain: false }) });
const busy = await submitRegistration(endpoint, {}).catch((error) => error);
assert.equal(busy.uncertain, false);
outcome = failureOutcome(busy, outcome.uncertain);
assert.deepEqual(outcome, { uncertain: true, message: "uncertain" });
for (const serverCode of ["invalid_fields", "rate_limited", "configuration"])
  assert.deepEqual(failureOutcome({ code: "rejected", serverCode, uncertain: false }, true), { uncertain: true, message: "uncertain" });
for (const [error, message] of [
  [busy, "busy"],
  [{ code: "rejected", serverCode: "rate_limited", uncertain: false }, "busy"],
  [{ code: "rejected", serverCode: "invalid_fields", uncertain: false }, "reviewSubmission"],
  [{ code: "rejected", serverCode: "paused", uncertain: false }, "configuration"],
  [{ code: "configuration", uncertain: false }, "configuration"],
  [{ code: "offline", uncertain: false }, "offlineSubmit"],
  [new Error("Submission failed"), "rejected"],
]) {
  assert.deepEqual(failureOutcome(error, false), { uncertain: false, message });
  assert.ok(reliabilityCopy.en[message]);
}
assert.match(app, /const previouslyUncertain = submissionUncertain;/);
assert.match(app, /failureOutcome\(error, previouslyUncertain\)/);
assert.match(app, /message: reliability\[message\],/);
console.log("PASS an uncertain submission stays uncertain until a success, even after a certain busy retry");

// Khmer copy has no stray Chinese characters; Khmer afternoon/evening; TikTok in Chinese.
for (const copy of [i18n.km, interfaceCopy.km, reliabilityCopy.km])
  assert.doesNotMatch(JSON.stringify(copy), /\p{Script=Han}/u);
assert.ok(i18n.km.liability_p1.startsWith("ខ្ញុំ"));
assert.equal(i18n.zh.hear_tiktok, "TikTok");
const slots = [...app.matchAll(/"(\d{1,2}:\d{2} - \d{1,2}:\d{2} [AP]M[^"]*)"/g)].map((match) => match[1]);
assert.ok(slots.length >= 11);
const periods = ["ព្រឹក", "រសៀល", "ល្ងាច"];
for (const slot of slots) {
  const label = timeSlotLabel(slot, "km");
  assert.doesNotMatch(label, /\b[AP]M\b/);
  // Each time is read with the first part-of-day word that follows it.
  for (const time of label.matchAll(/(\d{1,2}):\d{2}/g)) {
    const rest = label.slice(time.index);
    const period = periods
      .map((word) => [rest.indexOf(word), word])
      .filter(([index]) => index >= 0)
      .sort((a, b) => a[0] - b[0])[0][1];
    const expected = slot.includes("AM") ? "ព្រឹក" : Number(time[1]) % 12 < 5 ? "រសៀល" : "ល្ងាច";
    assert.equal(period, expected, `${time[0]} in ${slot}`);
  }
}
assert.equal(timeSlotLabel("1:00 - 3:00 PM (General)", "km"), "1:00 - 3:00 រសៀល (ទូទៅ)");
assert.equal(timeSlotLabel("3:30 - 5:30 PM", "km"), "3:30 រសៀល - 5:30 ល្ងាច");
assert.equal(timeSlotLabel("3:30 - 5:00 PM (Kid Class)", "km"), "3:30 រសៀល - 5:00 ល្ងាច (ថ្នាក់កុមារ)");
assert.equal(timeSlotLabel("6:00 - 8:00 PM", "km"), "6:00 - 8:00 ល្ងាច");
assert.equal(timeSlotLabel("9:00 - 11:00 AM", "km"), "9:00 - 11:00 ព្រឹក");
assert.equal(timeSlotLabel("1:00 - 3:00 PM (General)", "zh"), "下午 1:00 - 3:00 (普通班)");
assert.equal(timeSlotLabel("3:30 - 5:30 PM", "zh"), "下午 3:30 - 5:30");
assert.equal(timeSlotLabel("6:00 - 8:00 PM (General)", "zh"), "晚上 6:00 - 8:00 (普通班)");
assert.equal(timeSlotLabel("7:00 - 8:30 AM (Kid Class)", "zh"), "上午 7:00 - 8:30 (儿童班)");
assert.equal(timeSlotLabel("6:00 - 8:00 PM", "en"), "6:00 - 8:00 PM");
assert.match(app, /const getTimeSlotLabel = \(slot\) => timeSlotLabel\(slot, lang\);/);
console.log("PASS Khmer waiver text, Khmer afternoon/evening class times and the Chinese TikTok label");

// Run App.jsx's real toast effect under React's rule: re-run (after cleanup) when a dependency changes.
const effect = app.match(/\/\/ Toast auto-dismiss[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*useEffect\(\(\) => \{\n([\s\S]*?)\n {2}\}, \[([^\]]*)\]\);/);
assert.ok(effect, "toast auto-dismiss effect found in App.jsx");
const runEffect = new Function("toast", "setToast", "setTimeout", "clearTimeout", effect[1]);
const readDependencies = new Function("toast", `return [${effect[2]}];`);
let clock = 0;
let timerId = 0;
const timers = new Map();
let toast;
let dependencies;
let cleanup;
const setToast = (update) => {
  toast = typeof update === "function" ? update(toast) : update;
  const next = readDependencies(toast);
  if (!dependencies || next.some((value, index) => !Object.is(value, dependencies[index]))) {
    cleanup?.();
    cleanup = runEffect(toast, setToast, (callback, delay) => {
      timers.set(++timerId, { callback, at: clock + delay });
      return timerId;
    }, (id) => timers.delete(id));
  }
  dependencies = next;
};
const wait = (ms) => {
  const until = clock + ms;
  for (;;) {
    const due = [...timers].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    timers.delete(due[0]);
    clock = due[1].at;
    due[1].callback();
  }
  clock = until;
};
setToast({ show: false, message: "", type: "error" });
setToast({ show: true, message: "First", type: "error" });
wait(3000);
setToast({ show: true, message: "Second", type: "warning" });
wait(3000);
assert.equal(toast.show, true, "a new message gets its own 4 seconds");
assert.equal(toast.message, "Second");
wait(1000);
assert.equal(toast.show, false);
console.log("PASS each new toast message restarts the 4-second auto-hide");

// The staff alerts' "check now" request: only after a confirmed save, no data, never in the family's way.
const nudgeUrl = "https://script.google.com/macros/s/AKfycbAlertsFixtureNotARealDeployment0/exec";
assert.equal(alertsNudgeEndpoint(nudgeUrl), nudgeUrl);
assert.equal(alertsNudgeEndpoint("https://script.google.com/a/macros/infinitytkd.asia/s/AKfycbAlertsFixtureNotARealDeployment0/exec"), "https://script.google.com/a/macros/infinitytkd.asia/s/AKfycbAlertsFixtureNotARealDeployment0/exec");
for (const bad of ["", "not a url", "http://script.google.com/macros/s/AKfycbAlertsFixtureNotARealDeployment0/exec", "https://example.com/macros/s/AKfycbAlertsFixtureNotARealDeployment0/exec", `${nudgeUrl}?name=Dara`, `${nudgeUrl}#x`, "https://script.google.com/macros/s/AKfycbAlertsFixtureNotARealDeployment0/dev", "https://user:pw@script.google.com/macros/s/AKfycbAlertsFixtureNotARealDeployment0/exec"])
  assert.equal(alertsNudgeEndpoint(bad), "", bad);
const nudges = [];
globalThis.fetch = (url, options) => { nudges.push({ url, options }); return Promise.resolve({ ok: true }); };
assert.equal(nudgeRegistrationAlerts(nudgeUrl), true);
assert.deepEqual(nudges, [{ url: nudgeUrl, options: { method: "POST", mode: "no-cors", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" } }], "no body: the request carries no data");
assert.equal(nudgeRegistrationAlerts(""), false, "not set: nothing is sent");
assert.equal(nudges.length, 1);
globalThis.fetch = () => { throw new TypeError("blocked"); };
assert.equal(nudgeRegistrationAlerts(nudgeUrl), false, "a failure never reaches the family");
globalThis.fetch = () => Promise.reject(new TypeError("offline"));
assert.equal(nudgeRegistrationAlerts(nudgeUrl), true);
await new Promise((resolve) => setTimeout(resolve, 0)); // the rejected request is caught: no unhandled rejection
const successBranch = app.match(/if \(result\.status === "success"\) \{([\s\S]*?)\} else \{/);
assert.ok(successBranch, "the success branch exists");
assert.match(successBranch[1], /^\s*nudgeRegistrationAlerts\(ALERTS_NUDGE_URL\);/, "nudged first, right after a confirmed save");
assert.equal(app.match(/nudgeRegistrationAlerts\(/g).length, 1, "nowhere else (not on a failed or uncertain attempt)");
assert.match(readFileSync(".github/workflows/deploy.yml", "utf8"), /VITE_ALERTS_NUDGE_URL: \$\{\{ vars\.VITE_ALERTS_NUDGE_URL \}\}/);
console.log("PASS the staff alerts are told to check only after a confirmed save, with no data, and never block the family");

// The publishing steps: every action is fixed to one exact version, and only the last step gets the token that can write.
const publishing = readFileSync(".github/workflows/deploy.yml", "utf8").replace(/\r\n/g, "\n");
const actions = [...publishing.matchAll(/^\s*uses:\s*(\S+)/gm)].map((match) => match[1]);
assert.ok(actions.length >= 3, "the publishing steps are found");
for (const action of actions) assert.match(action, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${action} is fixed to one exact version`);
assert.match(publishing, /uses: actions\/checkout@\S+[^\n]*\n\s+with:\n(?:\s+#[^\n]*\n)*\s+persist-credentials: false/, "the build tools do not get the token");
console.log("PASS every publishing step is fixed to one exact version, and the build tools get no token");

// "Talk to our team" must open an account that can answer. The channel (@infinity_tkd_official) only publishes: nobody
// can write there, so it belongs in the list of social pages and nowhere else.
const telegram = [...app.matchAll(/https:\/\/t\.me\/(infinity_\w+)/g)].map((match) => match[1]);
assert.equal(telegram.filter((name) => name === "infinity_tkd_official").length, 1, "the channel is linked once, among the social pages");
assert.equal(telegram.filter((name) => name === "infinity_taekwondo").length, 2, "both contact links open the account that answers");
assert.doesNotMatch(app, /@infinity_tkd_official/, "the channel is not shown as a contact");
console.log("PASS the contact links open the Telegram account that answers, not the channel");

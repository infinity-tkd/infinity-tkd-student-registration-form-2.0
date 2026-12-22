import assert from "node:assert/strict";
import { backendHarness, validRegistration, event } from "./helpers/backend-harness.mjs";

let cases = 0;
function test(name, run) { run(); cases++; console.log("PASS", name); }

test("health GET is read-only and contains no registration data", () => {
  const h = backendHarness();
  assert.deepEqual(JSON.parse(h.context.doGet()), { status: "ok", service: "infinity-registration", version: "2026-12-22.1", ready: true });
  assert.equal(h.state.calls, 1); assert.equal(h.properties.size, 1); assert.equal(h.state.writes, 0);
  h.rows[0][1] = "Unexpected header";
  assert.equal(JSON.parse(h.context.doGet()).ready, false);
  h.properties.delete("REGISTRATION_SPREADSHEET_ID");
  assert.equal(JSON.parse(h.context.doGet()).ready, false);
  assert.equal(h.request().code, "configuration");
  assert.equal(h.state.writes, 0);
});
test("original 34-field/35-column contract and historic rows retained", () => {
  const h = backendHarness(), original = structuredClone(h.rows);
  assert.deepEqual(Object.keys(validRegistration), Array.from(h.context.REGISTRATION_FIELDS, f => f[0]));
  assert.equal(h.request().status, "success");
  assert.deepEqual(h.rows.slice(0, 2), original);
  assert.equal(h.rows[2].length, 35); assert.equal(h.rows[2][7], 175); assert.equal(h.rows[2][8], 65);
  assert.equal(h.rows[2][22], "Olympic"); assert.equal(h.rows[2][29], "Agreed");
  assert.equal(h.formats.length, 0);
});
test("required fields, lengths, calendar dates, enums, measurements, signatures and consent reject before storage", () => {
  const mutations = [
    { englishName: "" }, { englishName: "---" }, { englishName: 42 }, { school: "a".repeat(241) },
    { dob: "2000-02-31" }, { dob: "2025-01-01" }, { dob: "1900-01-01" }, { gender: "unknown" },
    { height: "NaN" }, { height: "231" }, { weight: "9" }, { weight: "2e2" },
    { email: "bad" }, { phone: "123" }, { emergencyPhone: "123" }, { belt: "invented" },
    { branch: "unknown" }, { schedule: "wrong" }, { relationship: "" }, { howHear: "invented" },
    { liabilityWaiver: "No" }, { privacyPolicy: "true" }, { mediaPrivacy: "No" }, { parentConsent: "bad" },
    { signature: "Other Name" }, { medicalNotes: "private\u0000text" }, { city: "" }, { unknown: "value" },
  ];
  for (const mutation of mutations) {
    const h = backendHarness(); assert.equal(h.request({ ...validRegistration, ...mutation }).status, "error");
    assert.equal(h.state.calls, 0); assert.equal(h.properties.size, 1); assert.equal(h.state.writes, 0);
  }
});
test("duplicate parameters, oversized bodies and unexpected content types are refused", () => {
  for (const mutate of [e => { e.parameters.email.push("second@example.com"); }, e => { e.postData.type = "application/json"; }, e => { e.postData.length = 196609; }, e => { delete e.parameters; }]) {
    const h = backendHarness(), e = event(validRegistration); mutate(e);
    assert.equal(h.raw(e).status, "error"); assert.equal(h.state.calls, 0);
  }
});
test("minor consent, age boundaries, international addresses and canonical schedules work", () => {
  const h = backendHarness();
  assert.equal(h.context.registrationAge_("2020-10-30", "2026-10-30"), 6);
  assert.equal(h.context.registrationAge_("2020-10-31", "2026-10-30"), 5);
  // The youngest student: 4 today (30 October 2026 here) is accepted, 4 tomorrow is not. Many weigh 12 to 18 kg.
  const child = { height: "98", weight: "14", parentConsent: "Agreed", relationship: "Mother" };
  assert.equal(backendHarness().request({ ...validRegistration, ...child, dob: "2022-10-30" }).status, "success");
  assert.equal(backendHarness().request({ ...validRegistration, ...child, dob: "2022-10-31" }).status, "error");
  assert.equal(backendHarness().request({ ...validRegistration, ...child, weight: "9", dob: "2022-10-30" }).status, "error");
  assert.equal(h.context.registrationAge_("1926-10-30", "2026-10-30"), 100);
  for (const changes of [{ parentConsent: "No" }, { parentConsent: "N/A" }])
    assert.equal(h.request({ ...validRegistration, dob: "2015-01-15", ...changes }).status, "error");
  assert.equal(h.request({ ...validRegistration, dob: "2015-01-15", parentConsent: "Agreed" }).status, "success");
  for (const relationship of ["Aunt", "Teacher", "Coach", "Other trusted adult", "亲属", "មីង"])
    assert.equal(backendHarness().request({ ...validRegistration, dob: "2015-01-15", parentConsent: "Agreed", relationship }).status, "success");
  for (const schedule of ["Saturday - Sunday: 9:30 - 11:30 AM", "Tuesday - Wednesday: 6:00 - 8:00 PM (General)"])
    assert.equal(backendHarness().request({ ...validRegistration, country: "China", city: "", district: "", commune: "", branch: "KoukKhleang", schedule }).status, "success");
});
test("formula payloads become literal text; Unicode, medical comparisons and phone zeroes survive", () => {
  for (const medicalNotes of ['=IMPORTXML("https://evil.test")', "+cmd", "-command", "@SUM(1)", "'=formula", "ខ្មែរ 中文 < 5 mg > 2 hours"]) {
    const h = backendHarness(); assert.equal(h.request({ ...validRegistration, medicalNotes }).status, "success");
    const stored = h.rows[2][19]; assert.equal(h.formulas.size, 0);
    assert.equal(stored, medicalNotes);
    assert.equal(h.rows[2][5], "012345678"); assert.equal(h.rows[2][16], "陈 明");
  }
});
test("identical retries append exactly once and metadata contains no raw personal data", () => {
  const h = backendHarness(); assert.equal(h.request().status, "success");
  for (let i = 0; i < 10; i++) assert.equal(h.request().duplicate, true);
  assert.equal(h.rows.length, 3);
  const metadata = JSON.stringify(Object.fromEntries(h.properties));
  for (const text of ["Contract Test", "test@example.com", "012345678", "Example Street"]) assert.ok(!metadata.includes(text));
});
test("simultaneous calls cannot append twice; locks are released", () => {
  const h = backendHarness(); let nested;
  h.state.onWrite = () => { nested = h.request(); };
  assert.equal(h.request().status, "success"); assert.equal(nested.code, "busy");
  assert.equal(h.rows.length, 3); assert.equal(h.state.locked, false);
});
test("failure after writing or during flush recovers the existing row without another write", () => {
  for (const fail of ["after", "flush"]) {
    const h = backendHarness(); h.state.fail = fail;
    assert.equal(h.request().status, "error"); assert.equal(h.rows.length, 3);
    h.state.fail = ""; assert.equal(h.request().duplicate, true); assert.equal(h.rows.length, 3);
  }
});
test("ambiguous pre-write failure never expires or automatically appends on retry", () => {
  const h = backendHarness(); h.state.fail = "before"; assert.equal(h.request().status, "error");
  h.state.fail = ""; h.state.now += 8 * 86400000;
  assert.equal(h.request().code, "write_uncertain"); assert.equal(h.rows.length, 2);
});
test("receipt finalization failure still succeeds and retry checks the written row", () => {
  const h = backendHarness(); h.state.fail = "commit"; assert.equal(h.request().status, "success");
  h.state.fail = ""; assert.equal(h.request().duplicate, true); assert.equal(h.rows.length, 3);
});
test("reservation failure writes no row; missing HMAC key fails closed", () => {
  const h = backendHarness(); h.state.fail = "reserve"; assert.equal(h.request().status, "error"); assert.equal(h.rows.length, 2);
  h.state.fail = ""; assert.equal(h.request().status, "success");
  h.properties.delete("INFINITY_V2_HASH_KEY"); assert.equal(h.request().code, "storage_unavailable"); assert.equal(h.rows.length, 3);
});
test("contact/global throttles, pause switch, schema mismatch and capacity fail without data changes", () => {
  const h = backendHarness();
  for (let i = 0; i < 5; i++) assert.equal(h.request({ ...validRegistration, address: "Street " + i }).status, "success");
  assert.equal(h.request({ ...validRegistration, address: "Street 6" }).code, "rate_limited"); assert.equal(h.rows.length, 7);
  for (const mode of ["pause", "schema", "capacity", "global", "lock"]) {
    const t = backendHarness(), original = structuredClone(t.rows);
    if (mode === "pause") t.properties.set("REGISTRATION_PAUSED", "true");
    if (mode === "schema") { t.rows[0][1] = "Unexpected header"; original[0][1] = "Unexpected header"; }
    if (mode === "capacity") t.properties.set("OTHER_APP", "x".repeat(350001));
    if (mode === "global") t.properties.set("INFINITY_V2_RATE_GLOBAL", JSON.stringify({ count: 60, expires: t.state.now + 10000 }));
    if (mode === "lock") t.state.fail = "lock";
    assert.equal(t.request().status, "error"); assert.deepEqual(t.rows, original); assert.equal(t.state.locked, false);
  }
});
test("first-use initializes only the new registration tab; no sheet deletion API exists", () => {
  const h = backendHarness({ blank: true }); assert.equal(h.request().status, "success");
  assert.equal(h.state.maxColumns, 35);
  assert.equal(h.rows.length, 2); assert.equal(h.rows[0].length, 35); assert.equal(h.state.frozen, 1);
});
test("full sheets grow without rewriting records; expired committed receipts and rate counters are bounded", () => {
  const h = backendHarness(); h.state.maxRows = 2;
  assert.equal(h.request().status, "success"); assert.equal(h.state.maxRows, 3);
  h.properties.set("UNRELATED_SETTING", "keep");
  h.state.now += 8 * 86400000;
  assert.equal(h.request().status, "success"); assert.equal(h.rows.length, 4);
  assert.equal(h.properties.get("UNRELATED_SETTING"), "keep");
});
test("internal exception details never appear in API responses", () => {
  const h = backendHarness(); h.state.fail = "before"; const response = h.request();
  assert.ok(!JSON.stringify(response).includes("Private")); assert.equal(response.code, "unavailable");
});
test("pre-write rejections are certain; attempted writes and old pending receipts remain uncertain", () => {
  const invalid = backendHarness().request({ ...validRegistration, englishName: "" });
  assert.equal(invalid.uncertain, false);
  const format = backendHarness(); format.state.fail = "format";
  assert.equal(format.request().status, "success"); // Typed-column formatting is never invoked.
  assert.equal(format.formats.length, 0);
  const attempted = backendHarness(); attempted.state.fail = "after";
  assert.equal(attempted.request().uncertain, true);
  const pending = backendHarness(); pending.state.fail = "before";
  assert.equal(pending.request().uncertain, true);
  pending.state.fail = ""; assert.equal(pending.request().uncertain, true);
});
test("operator repair releases only old, verified empty reservations and preserves rate limits for exact retry", () => {
  const h = backendHarness(); h.state.fail = "before";
  assert.equal(h.request().uncertain, true);
  h.context.releaseUnwrittenAttempts();
  assert.ok(Array.from(h.properties.values()).some(value => value.includes('"state":"pending"')));
  h.state.now += 11 * 60 * 1000;
  const rowsBefore = structuredClone(h.rows);
  h.context.releaseUnwrittenAttempts();
  assert.deepEqual(h.rows, rowsBefore);
  assert.ok(Array.from(h.properties.values()).some(value => value.includes('"state":"retryable"')));
  for (const [key,value] of h.properties) if (key.includes("RATE_")) {
    const counter = JSON.parse(value); counter.count = 100; h.properties.set(key,JSON.stringify(counter));
  }
  h.state.fail = ""; assert.equal(h.request().status, "success");
  assert.equal(h.request().duplicate, true); assert.equal(h.rows.length,3);
  const occupied = backendHarness(); occupied.state.fail = "after"; occupied.request(); occupied.state.now += 11 * 60 * 1000;
  occupied.context.releaseUnwrittenAttempts();
  assert.ok(Array.from(occupied.properties.values()).some(value => value.includes('"state":"pending"')));
});
const receipts = h => Array.from(h.properties).filter(([key]) => key.startsWith("INFINITY_V2_RECEIPT_")).map(([, value]) => JSON.parse(value));
test("a retry finds its written row after the sheet was sorted, and only that row", () => {
  // The receipt could not be marked committed, then staff sorted the tab: the row moved from 3 to 2.
  const h = backendHarness(); h.state.fail = "commit";
  assert.equal(h.request().status, "success"); assert.equal(receipts(h)[0].state, "pending");
  h.rows.splice(1, 0, h.rows.pop());
  const sorted = h.rows.map(row => row.slice()), writes = h.state.writes; // shallow: the timestamp keeps its sandbox Date type
  h.state.fail = "";
  assert.deepEqual(h.request(), { status: "success", duplicate: true });
  assert.deepEqual(h.rows, sorted); assert.equal(h.state.writes, writes);
  assert.deepEqual([receipts(h)[0].state, receipts(h)[0].row], ["committed", 2]);
  // Two rows with the same values and attempt time: no guess, operator review as before.
  const twice = backendHarness(); twice.state.fail = "commit"; twice.request();
  const written = twice.rows.pop();
  twice.rows.splice(1, 0, written); twice.rows.push(structuredClone(written)); // rows 2 and 4; reserved row 3 is another record
  twice.state.fail = "";
  assert.equal(twice.request().code, "write_uncertain");
});
test("an older identical row is never taken as the written one", () => {
  // Nothing was written for this attempt; an identical registration from a week ago is in the tab.
  const h = backendHarness(); h.state.fail = "before";
  assert.equal(h.request().code, "unavailable"); assert.equal(h.rows.length, 2);
  const old = backendHarness(); old.state.now -= 7 * 86400000; old.request();
  h.rows.push(structuredClone(h.rows[1]), structuredClone(old.rows[2])); // reserved row 3 now holds another record
  h.state.fail = "";
  assert.equal(h.request().code, "write_uncertain"); assert.equal(h.rows.length, 4);
});
test("full receipt storage makes room from the oldest committed receipts; pending receipts and the global counter stay", () => {
  const h = backendHarness(), now = h.state.now;
  for (let i = 0; i < 1400; i++) h.properties.set(`INFINITY_V2_RECEIPT_old${String(i).padStart(4, "0")}`, JSON.stringify({ state: "committed", row: 2, sheet: 42, expires: now + 1000 + i }));
  h.properties.set("INFINITY_V2_RECEIPT_pending", JSON.stringify({ state: "pending", row: 900, sheet: 42, expires: now - 1 }));
  h.properties.set("INFINITY_V2_RATE_GLOBAL", JSON.stringify({ count: 1, expires: now + 60000 }));
  h.properties.set("INFINITY_V2_HASH_KEY", "fixture-hash-key-".repeat(4));
  assert.equal(h.request().status, "success"); assert.equal(h.rows.length, 3);
  const keys = Array.from(h.properties.keys()).filter(key => key.startsWith("INFINITY_V2_"));
  assert.ok(keys.length < 1400 && keys.length > 1300, "room was made, but not much more than needed: " + keys.length);
  assert.ok(h.properties.has("INFINITY_V2_RECEIPT_pending")); assert.ok(h.properties.has("INFINITY_V2_RATE_GLOBAL"));
  assert.ok(!h.properties.has("INFINITY_V2_RECEIPT_old0000") && h.properties.has("INFINITY_V2_RECEIPT_old1399"), "oldest first");
  assert.equal(JSON.parse(h.properties.get("INFINITY_V2_RATE_GLOBAL")).count, 2);
  // Storage full of pending receipts (operator review) or of another app's data: nothing is deleted, the request stops.
  for (const fill of ["pending", "other"]) {
    const t = backendHarness(), before = new Map();
    if (fill === "pending") for (let i = 0; i < 1400; i++) t.properties.set(`INFINITY_V2_RECEIPT_p${i}`, JSON.stringify({ state: "pending", row: 900 + i, sheet: 42, expires: now + 1000 }));
    else { t.properties.set("OTHER_APP", "x".repeat(350001)); t.properties.set("INFINITY_V2_RECEIPT_c", JSON.stringify({ state: "committed", row: 2, sheet: 42, expires: now + 1000 })); }
    t.properties.set("INFINITY_V2_HASH_KEY", "fixture-hash-key-".repeat(4));
    for (const [key, value] of t.properties) before.set(key, value);
    assert.equal(t.request().code, "capacity"); assert.equal(t.rows.length, 2);
    assert.deepEqual(new Map(t.properties), before);
  }
});
test("setup diagnostic reports a missing tab and unreadable receipts instead of stopping", () => {
  const h = backendHarness(); h.state.fail = "before"; h.request();
  h.properties.set("INFINITY_V2_RECEIPT_broken", "not json");
  h.state.sheet = false;
  h.context.checkRegistrationSetup();
  const report = JSON.parse(h.logs.at(-1));
  assert.equal(report.sheetExists, false); assert.deepEqual(report.pendingRows, [{ row: 3, blank: null }]);
  assert.deepEqual(report.receipts, { pending: 1, committed: 0, retryable: 0, unreadable: 1 });
  assert.equal(report.storage.maxKeys, 1400);
  assert.ok(!h.logs.join("").includes("Contract Test"), "no personal data in the log");
});
console.log(`PASS ${cases} backend security scenarios; zero live requests`);

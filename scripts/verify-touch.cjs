// Touch, Back-button and dialog checks against dist. Every POST is intercepted.
// Runs on Chromium (Android Chrome) and WebKit (Safari), where taps differ.
// Optional: CHROMIUM_PATH and WEBKIT_PATH select installed browser executables.
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dist = path.join(process.cwd(), "dist");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const devices = {
  "phone 320": { width: 320, height: 568 },
  "phone 390": { width: 390, height: 664 },
  "phone landscape": { width: 844, height: 340 },
  "tablet portrait": { width: 768, height: 954 },
  "tablet landscape": { width: 1024, height: 698 },
};
const pass = (message) => console.log("PASS", message);

async function open(browser, viewport, touch, draft) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Phnom_Penh",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.posts = [];
  page.failures = [];
  page.on("pageerror", (error) => page.failures.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "POST") {
      page.posts.push(
        Object.fromEntries(new URLSearchParams(request.postData())),
      );
      return route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: { status: "success" },
      });
    }
    if (url.hostname !== "infinity.test") return route.abort();
    const file = path.join(
      dist,
      url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname),
    );
    if (!file.startsWith(dist) || !fs.existsSync(file))
      return route.fulfill({ status: 404, body: "Not found" });
    return route.fulfill({
      path: file,
      contentType: types[path.extname(file)],
    });
  });
  if (draft)
    await page.addInitScript((record) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("infinity-registration-draft-v1", record);
    }, JSON.stringify(draft));
  await page.goto("http://infinity.test/");
  await page.locator(".step-heading h2").waitFor();
  return { context, page };
}

const draftAt = (step) => ({
  version: 1,
  savedAt: Date.now(),
  step,
  lang: "en",
  scheduleGroup: "",
  classTime: "",
  submissionUncertain: false,
  data: {
    englishName: "Sok Dara",
    gender: "Male",
    dob: "2000-01-15",
    phone: "012345678",
    email: "test@example.com",
    address: "1 Street",
    country: "China",
    nationality: "Cambodian",
    height: "170",
    weight: "60",
    emergencyContact: "Sok Chan",
    emergencyPhone: "012345678",
  },
});

async function registerByTouch(browser, name, engine) {
  const { context, page } = await open(browser, devices[name], true);
  const tap = (selector) => page.locator(selector).tap();
  const choose = async (id, query) => {
    await tap("#" + id);
    await page.locator(".select-sheet").waitFor();
    assert.notEqual(
      await page.evaluate(() => document.activeElement.tagName),
      "INPUT",
      "opening a list must not raise the keyboard",
    );
    if (query) await page.locator(".sheet-search input").fill(query);
    const option = page.locator(`#${id}-listbox [role="option"]`).first();
    const label = (await option.innerText()).trim();
    assert.ok((await option.boundingBox()).height >= 44);
    await option.tap();
    assert.equal((await page.locator("#" + id).innerText()).trim(), label);
    assert.equal(await page.locator("dialog").count(), 0);
  };
  const next = async (step) => {
    await tap('.form-navigation button[type="submit"]');
    await page.waitForFunction(
      (text) =>
        document.querySelector(".step-counter").textContent.startsWith(text),
      "0" + step,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
  };
  const fonts = await page
    .locator(".form-input, #langSwitcher")
    .evaluateAll((list) =>
      list.map((el) => parseFloat(getComputedStyle(el).fontSize)),
    );
  assert.ok(Math.min(...fonts) >= 16, "inputs under 16px make iPhone zoom");
  assert.ok(await page.locator("#district-hint").isVisible());
  await page.locator("#englishName").fill("Sok Dara");
  await page.locator("#gender").selectOption("Male");
  await page.locator("#dob").fill("2015-01-15");
  await choose("nationality", "Cambodian");
  await page.locator("#phone").fill("012345678");
  await page.locator("#email").fill("test@example.com");
  await page.locator("#address").fill("1 Street");
  await choose("city", "Phnom Penh");
  await choose("district");
  await choose("commune");
  await choose("school");
  await page.locator("#height").fill("140");
  await page.locator("#weight").fill("40");
  await next(2);
  await page.locator("#emergencyContact").fill("Sok Chan");
  await page.locator("#emergencyPhone").fill("012345678");
  await tap("#relationship");
  await page.locator(".sheet-search input").fill("fath");
  await tap(".select-sheet .icon-button");
  assert.ok(await page.locator("#relationship.is-empty").isVisible());
  await choose("relationship", "Father");
  await next(3);
  await page.locator(".branch-card").nth(1).tap();
  await page.locator("#scheduleGroup").selectOption("Tuesday - Wednesday");
  await page.locator("#classTime").selectOption("6:00 - 8:00 PM (General)");
  await page.locator("#belt").selectOption("White");
  await next(4);
  for (const id of [
    "medicalConditions",
    "medications",
    "pastInjuries",
    "otherSports",
  ])
    await page.locator("#" + id).fill("None");
  await next(5);
  for (const id of [
    "liabilityWaiver",
    "privacyPolicy",
    "mediaPrivacy",
    "parentConsent",
  ])
    await tap("#" + id);
  await page.locator("#howHear").selectOption("Google");
  await page.locator("#signature").fill("Sok Dara");
  assert.ok(
    (await page.locator(".review-section").innerText()).includes("School"),
  );
  await tap('.form-navigation button[type="submit"]');
  await page.locator("dialog .result-symbol.success").waitFor();
  assert.equal(page.posts.length, 1);
  assert.equal(page.posts[0].parentConsent, "Agreed");
  assert.equal(
    page.posts[0].schedule,
    "Tuesday - Wednesday: 6:00 - 8:00 PM (General)",
  );
  await page.waitForFunction(() => history.state?.registrationDepth === 0);
  assert.deepEqual(page.failures, []);
  await context.close();
  pass(`${engine}: complete touch registration, ${name}`);
}

async function workflow(browser, engine) {
  let { context, page } = await open(
    browser,
    devices["phone 390"],
    true,
    draftAt(2),
  );
  await page.locator('[data-action="continue-draft"]').tap();
  const counter = () => page.locator(".step-counter").textContent();
  const at = (step) =>
    page.waitForFunction(
      (text) =>
        document.querySelector(".step-counter").textContent.startsWith(text),
      "0" + step,
    );
  await page.locator("#relationship").tap();
  await page.locator(".sheet-search input").fill("Older cousin");
  await page.keyboard.press("Enter");
  assert.equal(
    (await page.locator("#relationship").innerText()).trim(),
    "Older cousin",
  );
  assert.ok((await counter()).startsWith("02"));
  await page.locator('.form-navigation button[type="submit"]').tap();
  await at(3);
  await page.evaluate(() => history.back());
  await at(2);
  await page.evaluate(() => history.forward());
  await at(3);
  await page.locator(".form-navigation .button-secondary").tap();
  await at(2);
  assert.equal(
    (await page.locator("#relationship").innerText()).trim(),
    "Older cousin",
  );
  await context.close();
  pass(`${engine}: browser Back/Forward walk the steps and keep entries`);

  ({ context, page } = await open(
    browser,
    { width: 1440, height: 900 },
    false,
    draftAt(2),
  ));
  await page.locator("dialog[open]").waitFor();
  for (let index = 0; index < 4; index++) await page.keyboard.press("Escape");
  await page.evaluate(() => document.querySelector("dialog").close());
  await page.locator("dialog[open]").waitFor();
  await page.locator('[data-action="continue-draft"]').click();
  const relationship = page.locator("#relationship");
  await relationship.click();
  await relationship.fill("fath");
  await page.locator("#emergencyPhone").click();
  assert.equal(await relationship.inputValue(), "");
  await relationship.click();
  await relationship.fill("father");
  await page.locator("#emergencyPhone").click();
  assert.equal(await relationship.inputValue(), "Father");
  await relationship.click();
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".select-menu").count(), 0);
  await context.close();
  pass(
    `${engine}: recovery dialog cannot lock the form; partial searches are not stored; Tab leaves the list`,
  );

  ({ context, page } = await open(browser, { width: 1440, height: 900 }, false));
  await page.locator("#country").evaluate((el) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(el, "china");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.equal(await page.locator("#country").inputValue(), "China");
  assert.equal(await page.locator(".select-menu").count(), 0);
  await page.locator("#weight").click();
  const box = await page
    .locator('.form-navigation button[type="submit"]')
    .boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  await page.mouse.up();
  await page.locator(".validation-summary").waitFor();
  await page.waitForFunction(
    () => document.activeElement?.id === "englishName",
  );
  await page.locator("#englishName").fill("Sok Dara");
  await page.locator('.form-navigation button[type="submit"]').click();
  await page.waitForFunction(() => document.activeElement?.id === "gender");
  await context.close();
  pass(
    `${engine}: autofill is stored, Continue works after an invalid field, errors follow page order`,
  );
}

async function resilience(browser, engine) {
  const { countryList, nationalityList } = await import("../src/data/locations.js");
  const { countryNames, nationalityNames } = await import("../src/data/countries.js");
  for (const [lang, script] of [["km", /[\u1780-\u17ff]/], ["zh", /[\u4e00-\u9fff]/]]) {
    for (const name of countryList) assert.match(countryNames[lang][name] || "", script, lang + " " + name);
    for (const name of nationalityList) assert.match(nationalityNames[lang][name] || "", script, lang + " " + name);
  }
  const complete = draftAt(4);
  Object.assign(complete.data, {
    relationship: "Father",
    branch: "Olympic",
    belt: "White",
    medicalConditions: "None",
    medications: "None",
    pastInjuries: "None",
    otherSports: "None",
    howHear: "Google",
    signature: "Sok Dara",
    liabilityWaiver: true,
    privacyPolicy: true,
    mediaPrivacy: true,
  });
  let { context, page } = await open(browser, { width: 1280, height: 800 }, false, complete);
  await page.locator('[data-action="continue-draft"]').click();
  await page.locator('.form-navigation button[type="submit"]').dblclick();
  await page.waitForFunction(() => document.querySelector(".step-counter").textContent.startsWith("05"));
  await page.waitForTimeout(300);
  assert.equal(page.posts.length, 0, "a double-click on Continue must not submit");
  assert.equal((await page.locator(".step-counter").textContent()).slice(0, 2), "05");
  await page.evaluate(() => {
    for (let index = 0; index < 10; index++)
      document.querySelector(".form-navigation .button-secondary").click();
  });
  await page.waitForTimeout(400);
  assert.match(await page.locator(".step-counter").textContent(), /^0[1-5]/);
  await context.close();

  ({ context, page } = await open(browser, { width: 1280, height: 800 }, false, complete));
  await page.locator('[data-action="continue-draft"]').click();
  await page.locator('.form-navigation button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector(".step-counter").textContent.startsWith("05"));
  await page.evaluate(() => {
    for (let index = 0; index < 10; index++)
      document.querySelector('.form-navigation button[type="submit"]').click();
  });
  await page.locator("dialog .result-symbol.success").waitFor();
  assert.equal(page.posts.length, 1, "rapid Submit presses must send once");
  await context.close();

  ({ context, page } = await open(browser, { width: 1280, height: 800 }, false));
  await page.locator('.form-navigation button[type="submit"]').click();
  await page.locator(".toast").waitFor();
  await page.locator("#langSwitcher").selectOption("km");
  assert.equal(await page.locator(".toast").count(), 0, "no message may keep the previous language");
  await page.locator("#nationality").click();
  assert.doesNotMatch(await page.locator("#nationality-listbox").innerText(), /[A-Za-z]/);
  await page.keyboard.press("Escape");
  await page.route("http://framing.test/", (route) =>
    route.fulfill({ contentType: "text/html", body: '<iframe src="http://infinity.test/"></iframe>' }),
  );
  await page.goto("http://framing.test/");
  await page.waitForTimeout(800);
  assert.equal(await page.frames()[1].locator("#englishName").isVisible(), false, "the form must stay hidden in other sites");
  await context.close();
  pass(`${engine}: repeated presses, language switching, full country coverage and framing protection`);
}

// Children the school teaches but the online form cannot save yet (src/utils/limits.js).
async function smallChildren(browser, engine) {
  const { i18n } = await import("../src/data/translations.js");
  const { ONLINE_MIN_AGE, ONLINE_MIN_WEIGHT } = await import("../src/utils/limits.js");
  const { MIN_AGE, phnomPenhToday } = await import("../src/utils/dates.js");
  const born = (age) => `${Number(phnomPenhToday().slice(0, 4)) - age}-01-01`; // that age all year
  if (ONLINE_MIN_AGE === MIN_AGE) {
    for (const lang of ["en", "km", "zh"]) {
      const { context, page } = await open(browser, devices["phone 390"], true);
      await page.locator("#langSwitcher").selectOption(lang);
      const fill = async (age, weight) => {
        await page.locator("#dob").fill(born(age));
        await page.locator("#weight").fill(String(weight));
        await page.locator("#weight").blur();
      };
      await fill(MIN_AGE, ONLINE_MIN_WEIGHT);
      await page.locator("#dob").blur();
      assert.equal(await page.locator("#dob-error, #weight-error, .toast").count(), 0, `${lang}: the smallest child is accepted`);
      await fill(MIN_AGE - 1, ONLINE_MIN_WEIGHT - 1);
      assert.ok((await page.locator("#dob-error").innerText()).startsWith(i18n[lang].err_dob_range), lang);
      assert.ok((await page.locator("#weight-error").innerText()).startsWith(i18n[lang].err_weight_range), lang);
      assert.equal(await page.locator("#dob-error a, #weight-error a").count(), 0);
      assert.deepEqual([page.posts, page.failures], [[], []]);
      await context.close();
    }
    return pass(`${engine}: the form takes every age the school teaches, from ${MIN_AGE} years and ${ONLINE_MIN_WEIGHT} kg, in three languages`);
  }
  const views = [["en", { width: 320, height: 568 }, true], ["km", { width: 390, height: 664 }, true], ["zh", { width: 1440, height: 900 }, false]];
  for (const [lang, viewport, touch] of views) {
    const { context, page } = await open(browser, viewport, touch);
    await page.locator("#langSwitcher").selectOption(lang);
    const home = `https://www.infinitytkd.asia${lang === "km" ? "/km" : ""}/free-class`;
    const message = async (id, text, href) => {
      const error = page.locator(`#${id}-error`);
      await error.waitFor();
      assert.ok((await error.innerText()).startsWith(i18n[lang][text]), `${lang} ${id}`);
      const link = error.locator("a");
      assert.equal(await link.count(), href ? 1 : 0);
      if (!href) return;
      assert.equal(await link.getAttribute("href"), href);
      assert.equal(await link.getAttribute("target"), "_blank", "what the family typed stays in this tab");
      assert.equal((await link.innerText()).trim(), i18n[lang].btn_free_class);
      assert.ok((await link.boundingBox()).height >= (touch ? 44 : 24), "the link is easy to tap");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    };
    // Told as soon as the birthday is in, long before the last step.
    await page.locator("#dob").fill(born(ONLINE_MIN_AGE - 1));
    await page.locator("#dob").blur();
    await message("dob", "err_dob_online", `${home}?age=4-6`);
    assert.equal(await page.locator(".toast").count(), 0, "one message, not two");
    await page.locator("#weight").fill(String(ONLINE_MIN_WEIGHT - 1));
    await page.locator("#weight").blur();
    await message("weight", "err_weight_online", `${home}?age=4-6`);
    await page.locator('.form-navigation button[type="submit"]').click();
    await page.locator(".validation-summary").waitFor();
    assert.ok((await page.locator(".step-counter").textContent()).startsWith("01"));
    // A child below the school's own limits is not sent to a free class.
    await page.locator("#dob").fill(born(MIN_AGE - 1));
    await message("dob", "err_dob_range");
    await page.locator("#weight").fill("9");
    await message("weight", "err_weight_range");
    // The smallest child the form saves.
    await page.locator("#dob").fill(born(ONLINE_MIN_AGE));
    await page.locator("#weight").fill(String(ONLINE_MIN_WEIGHT));
    assert.equal(await page.locator("#dob-error, #weight-error").count(), 0);
    assert.deepEqual([page.posts, page.failures], [[], []]);
    await context.close();
  }

  // Someone who typed everything before this change is told on the last step, and nothing is sent.
  const typedBefore = draftAt(5);
  Object.assign(typedBefore.data, {
    dob: born(ONLINE_MIN_AGE - 1),
    relationship: "Father",
    branch: "Olympic",
    belt: "White",
    medicalConditions: "None",
    medications: "None",
    pastInjuries: "None",
    otherSports: "None",
    howHear: "Google",
    signature: "Sok Dara",
    liabilityWaiver: true,
    privacyPolicy: true,
    mediaPrivacy: true,
    parentConsent: true,
  });
  const { context, page } = await open(browser, devices["phone 390"], true, typedBefore);
  await page.locator('[data-action="continue-draft"]').tap();
  await page.locator('.form-navigation button[type="submit"]').tap();
  await page.locator("#dob-error a").waitFor();
  assert.ok((await page.locator(".step-counter").textContent()).startsWith("01"));
  assert.equal(await page.locator("#englishName").inputValue(), "Sok Dara");
  assert.deepEqual([page.posts, page.failures], [[], []]);
  await context.close();
  pass(`${engine}: families of smaller children read what to do on the first step, in three languages, and nothing is sent`);
}

async function main() {
  const engines = [
    ["Chromium", chromium, process.env.CHROMIUM_PATH, { channel: "chrome" }],
    ["WebKit", webkit, process.env.WEBKIT_PATH, {}],
  ];
  for (const [engine, type, executablePath, fallback] of engines) {
    let browser;
    try {
      browser = await type.launch(
        executablePath ? { executablePath } : fallback,
      );
    } catch (error) {
      if (engine !== "WebKit" || executablePath) throw error;
      console.log("SKIP WebKit is not installed; set WEBKIT_PATH to test it");
      continue;
    }
    try {
      for (const name of Object.keys(devices))
        await registerByTouch(browser, name, engine);
      await workflow(browser, engine);
      await resilience(browser, engine);
      await smallChildren(browser, engine);
    } finally {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

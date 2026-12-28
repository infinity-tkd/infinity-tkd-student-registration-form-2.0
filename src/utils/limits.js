import { MIN_AGE } from "./dates.js";

// What the DEPLOYED Apps Script saves, not what google_apps_script.js in this
// project says: open the web-app address to see its revision. 2026-12-22.1 (live
// since 28 December 2026) saves students from age 4 and from 10 kg. If it is ever
// rolled back to 2026-12-15.1 or older, set these two to 6 and 20 again. Never go
// lower than the deployed script: the family would fill in all five steps and be
// refused at the end.
export const ONLINE_MIN_AGE = 4;
export const ONLINE_MIN_WEIGHT = 10;

export const MIN_WEIGHT = 10;
export const MAX_WEIGHT = 200;

// Children the school teaches but the online form cannot save: nobody while the
// limits above are the school's own. Otherwise they are told to start with a free
// class and register with the coaches.
export const tooYoungOnline = (age) => age >= MIN_AGE && age < ONLINE_MIN_AGE;
export const tooLightOnline = (weight) =>
  weight >= MIN_WEIGHT && weight < ONLINE_MIN_WEIGHT;

// The website's booking page, in Khmer for Khmer readers, with the child's age
// group already chosen. The groups are the ones of that page.
export function freeClassLink(lang, age) {
  const page = `https://www.infinitytkd.asia${lang === "km" ? "/km" : ""}/free-class`;
  const group = age >= 4 && age <= 6 ? "4-6" : age >= 7 && age <= 11 ? "7-11" : "";
  return group ? `${page}?age=${group}` : page;
}

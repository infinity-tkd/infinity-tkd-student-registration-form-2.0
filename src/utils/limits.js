import { MIN_AGE } from "./dates.js";

// What the DEPLOYED Apps Script saves, not what google_apps_script.js in this
// project says: open the web-app address to see its revision. 2026-10-30.2 saves
// students from age 6 and from 20 kg. Once it shows 2026-12-22.1 or later, change
// these two to 4 and 10. Never go lower than the deployed script: the family
// would fill in all five steps and be refused at the end.
export const ONLINE_MIN_AGE = 6;
export const ONLINE_MIN_WEIGHT = 20;

export const MIN_WEIGHT = 10;
export const MAX_WEIGHT = 200;

// Children the school teaches but the online form cannot save yet. They start
// with a free class and register with the coaches, as the website says.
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

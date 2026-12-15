export const fieldLimits = {
  englishName: 160,
  khmerName: 160,
  gender: 20,
  dob: 10,
  phone: 15,
  email: 254,
  height: 6,
  weight: 6,
  nationality: 120,
  address: 500,
  country: 120,
  city: 180,
  district: 180,
  commune: 180,
  school: 240,
  emergencyContact: 160,
  emergencyPhone: 15,
  relationship: 120,
  medicalNotes: 2000,
  allergies: 2000,
  migrationNotes: 2000,
  branch: 40,
  schedule: 180,
  belt: 30,
  medicalConditions: 2000,
  medications: 2000,
  pastInjuries: 2000,
  otherSports: 2000,
  howHear: 80,
  signature: 160,
};

export function normalizeField(name, value) {
  return String(value)
    .replace(/\p{Cc}/gu, (character) =>
      ["\n", "\r", "\t"].includes(character) ? character : "",
    )
    .slice(0, fieldLimits[name] || 240);
}

// Khmer (០–៩) and full-width (０–９) keyboards type their own digits; the
// backend accepts only 0–9.
export const asciiDigits = (value) =>
  String(value).replace(/[\u17E0-\u17E9\uFF10-\uFF19]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0xff10 ? 0xff10 : 0x17e0));
  });

// Typing filters applied before a value is stored. English name and signature
// follow the backend's plain-English rule; the emergency contact may be written
// in any script, keeping letters, combining marks, spaces and name punctuation
// (format characters such as zero-width spaces are dropped).
export function filterFieldInput(name, value) {
  if (name === "phone" || name === "emergencyPhone")
    return normalizeField(name, asciiDigits(value).replace(/\D/g, ""));
  let val = normalizeField(name, value);
  if (name === "height" || name === "weight") {
    val = val.replace(/[^0-9.]/g, "");
    const parts = val.split(".");
    if (parts.length > 2) val = parts[0] + "." + parts.slice(1).join("");
  } else if (name === "englishName" || name === "signature") {
    val = val.replace(/[^a-zA-Z\s'-]/g, "");
  } else if (name === "khmerName") {
    val = val.replace(/[^\u1780-\u17FF\s]/g, "");
  } else if (name === "emergencyContact" || name === "relationship") {
    val = val.replace(/[^\p{L}\p{M}\s'’.-]|\uFEFF/gu, "");
  }
  return val;
}

// Translation key for an English name or signature the backend would refuse:
// English letters, spaces, hyphens and apostrophes, with at least one letter.
export function englishNameError(value) {
  if (!/^[a-zA-Z\s'-]+$/.test(value)) return "err_name_format";
  if (!/[a-zA-Z]/.test(value)) return "err_name_letter";
  return null;
}

// Sheets interprets leading '=' as a formula. Refuse formula-like entries in the UI;
// the API must independently protect writes because browser checks can be bypassed.
export const looksLikeFormula = (value) =>
  typeof value === "string" && /^[\s\uFEFF]*[=+@]/u.test(value);

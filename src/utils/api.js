export class RegistrationError extends Error {
  constructor(code, uncertain = false) {
    super(code);
    this.name = "RegistrationError";
    this.code = code;
    this.uncertain = uncertain;
  }
}

export function registrationEndpoint(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash)
      throw new Error("Invalid endpoint");
    return url.href;
  } catch {
    throw new RegistrationError("configuration");
  }
}

// The staff alerts' "check now" address (an Apps Script web app), or "" when it
// is not set or not such an address.
export function alertsNudgeEndpoint(value) {
  try {
    const url = new URL(value);
    const path = /^\/(?:a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
    return url.protocol === "https:" && url.hostname === "script.google.com" &&
      !url.username && !url.password && !url.search && !url.hash && path.test(url.pathname)
      ? url.href
      : "";
  } catch {
    return "";
  }
}

// After a saved registration: ask the staff Telegram alerts to check the Sheet
// now. It carries no data, the family never waits for it, and if it fails the
// alerts' own timer still sends the message a few minutes later.
export function nudgeRegistrationAlerts(endpoint) {
  const url = alertsNudgeEndpoint(endpoint);
  if (!url || typeof fetch !== "function") return false;
  try {
    Promise.resolve(
      fetch(url, {
        method: "POST",
        mode: "no-cors",
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      }),
    ).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

// What the family sees after a failed attempt: the reliabilityCopy key and
// whether the retry guard stays on. Once any attempt may have been saved, only
// a confirmed success clears the guard. A later certain answer such as "busy"
// is about the retry alone; the earlier attempt may still have reached the school.
export function failureOutcome(error, previouslyUncertain = false) {
  if (previouslyUncertain || error?.uncertain === true)
    return { uncertain: true, message: "uncertain" };
  const serverCode = error?.serverCode;
  const message =
    error?.code === "configuration"
      ? "configuration"
      : error?.code === "offline"
        ? "offlineSubmit"
        : ["invalid_fields", "consent_required", "invalid_request"].includes(serverCode)
          ? "reviewSubmission"
          : ["rate_limited", "busy"].includes(serverCode)
            ? "busy"
            : serverCode
              ? "configuration"
              : "rejected";
  return { uncertain: false, message };
}

export async function submitRegistration(
  endpoint,
  payload,
  { timeoutMs = 20000, onSending = () => {} } = {},
) {
  const url = registrationEndpoint(endpoint);
  if (navigator.onLine === false) throw new RegistrationError("offline");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let sent = false;
  try {
    onSending();
    sent = true;
    const response = await fetch(url, {
      method: "POST",
      body: new URLSearchParams(payload),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new RegistrationError("server", true);
    let result;
    try {
      result = await response.json();
    } catch {
      throw new RegistrationError("response", true);
    }
    if (
      !result ||
      typeof result !== "object" ||
      !["success", "error"].includes(result.status)
    )
      throw new RegistrationError("response", true);
    // Even a hardened backend can lose a response after a durable write.
    // Preserve the explicit retry guard for uncertain submission outcomes.
    if (result.status !== "success") {
      const knownCodes = ["invalid_request", "invalid_fields", "consent_required", "busy", "paused", "configuration", "storage_unavailable", "capacity", "rate_limited", "sheet_schema", "write_uncertain", "unavailable"];
      const serverCode = knownCodes.includes(result.code) ? result.code : undefined;
      const error = new RegistrationError("rejected", !(serverCode && result.uncertain === false && serverCode !== "write_uncertain"));
      error.serverCode = serverCode;
      throw error;
    }
    return result;
  } catch (error) {
    if (error instanceof RegistrationError) throw error;
    throw new RegistrationError(
      error?.name === "AbortError"
        ? "timeout"
        : navigator.onLine === false
          ? "offline"
          : "network",
      sent,
    );
  } finally {
    clearTimeout(timeout);
  }
}

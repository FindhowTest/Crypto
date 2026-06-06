export const TIMEZONE_KEY = "crypto_hunter_timezone_v8";

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Taipei", label: "台灣 UTC+8" },
  { value: "UTC", label: "UTC" },
  { value: "Asia/Tokyo", label: "日本 UTC+9" },
  { value: "Asia/Shanghai", label: "上海 UTC+8" },
  { value: "America/New_York", label: "紐約" },
  { value: "Europe/London", label: "倫敦" },
];

function canUseStorage() {
  return typeof window !== "undefined" && !!window.localStorage;
}

export function guessTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Taipei";
  } catch {
    return "Asia/Taipei";
  }
}

export function getSelectedTimezone() {
  if (!canUseStorage()) return "Asia/Taipei";
  return window.localStorage.getItem(TIMEZONE_KEY) || guessTimezone() || "Asia/Taipei";
}

export function setSelectedTimezone(tz: string) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(TIMEZONE_KEY, tz);
}

export function formatSignalDateTime(ts: number, timezone = getSelectedTimezone()) {
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      timeZone: timezone,
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(ts);
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function formatSignalTimeOnly(ts: number, timezone = getSelectedTimezone()) {
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(ts);
  } catch {
    return new Date(ts).toLocaleTimeString();
  }
}

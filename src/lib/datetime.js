import { speechLanguageTag } from "@/lib/languages";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "08:00" -> "8:00 am". Never throws on odd input; shows it as typed. */
export function formatTime12(value) {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return value || "";
  const [h, m] = value.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/**
 * An ISO instant -> "3:45 pm". `formatTime12` takes a wall-clock "HH:MM" and
 * returns anything else untouched, so a timestamp such as `snoozed_until`
 * needs this instead. Defaults to the device clock, which is what the person
 * holding the phone is reading.
 */
export function formatInstantTime12(value, timeZone) {
  if (!value) return "";
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      ...(timeZone ? { timeZone } : {}),
    })
      .format(at)
      .toLowerCase();
  } catch {
    return formatTime12(`${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`);
  }
}

/** A long, calm date for the patient screen, in the care space's timezone. */
export function formatDateLong(date = new Date(), timeZone = "UTC", language = "en") {
  // The date was pinned to en-GB, so a Marathi patient opening her own Today
  // screen was greeted in Marathi under "Thursday, 10 December 2026". Node and
  // every current browser carry full ICU, so hi-IN and mr-IN render in
  // Devanagari; an unknown code falls back to en through speechLanguageTag.
  return new Intl.DateTimeFormat(speechLanguageTag(language), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);
}

export function formatDateShort(value, language = "en") {
  if (!value) return "";
  const parsed = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(speechLanguageTag(language), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(parsed);
}

export function formatDateTime(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(parsed);
}

export function relativeDay(dateString, todayString) {
  if (!dateString) return "";
  if (dateString === todayString) return "Today";
  const a = new Date(`${dateString}T12:00:00Z`).getTime();
  const b = new Date(`${todayString}T12:00:00Z`).getTime();
  const days = Math.round((a - b) / 86400000);
  if (days === -1) return "Yesterday";
  if (days === 1) return "Tomorrow";
  if (days < 0 && days > -7) return `${Math.abs(days)} days ago`;
  return formatDateShort(dateString);
}

export function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export const TIMEZONES = [
  "UTC",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Paris",
  "Europe/Madrid",
  "Europe/Rome",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Lisbon",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Australia/Perth",
  "Pacific/Auckland",
];
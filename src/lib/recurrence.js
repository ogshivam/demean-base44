/**
 * When a reminder falls due.
 *
 * Everything here is plain calendar arithmetic on `YYYY-MM-DD` strings, worked
 * out in UTC so a daylight-saving change can never shift a reminder onto the
 * wrong day or make one repeat twice. The caller decides *which* calendar day
 * "today" is, in the care space's own time zone; this module never guesses a
 * time zone and never reads the device clock.
 *
 * It has no imports on purpose, so it can be tested on its own.
 */

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * How long before its time a reminder may be marked done. It matches the "Now"
 * window on the Today screen (dayBuckets.js): a reminder shown under "Now" with
 * no way to say it has been done read as a missing button. Anything further off
 * still cannot be acknowledged, so tonight's reminder is never ticked at dawn.
 */
export const ACKNOWLEDGE_EARLY_MINUTES = 45;

export function canAcknowledgeAt(timeOfDay, nowMinutes) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeOfDay || "") || !Number.isFinite(nowMinutes)) return false;
  const [hours, minutes] = timeOfDay.split(":").map(Number);
  return hours * 60 + minutes - ACKNOWLEDGE_EARLY_MINUTES <= nowMinutes;
}

export function reminderInCatchupWindow(timeOfDay, nowMinutes) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeOfDay || "")) return false;
  const [hours, minutes] = timeOfDay.split(":").map(Number);
  const age = nowMinutes - (hours * 60 + minutes);
  return age >= 0 && age <= 120;
}

export function snoozedReminderDue(snoozedUntil, localDate, timeZone, instant = Date.now()) {
  const until = new Date(snoozedUntil).getTime();
  if (!Number.isFinite(until) || instant < until || instant - until > 120 * 60000) return false;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(until);
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}` === localDate;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

export const isDateString = (value) => {
  const date = String(value || "");
  if (!ISO_DATE.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};

const pad = (value) => String(value).padStart(2, "0");
const stamp = (milliseconds) => {
  const date = new Date(milliseconds);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};
const atNoon = (iso) => {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
};

export function addDays(iso, days) {
  return stamp(atNoon(iso) + days * DAY_MS);
}

export function daysBetween(fromISO, toISO) {
  return Math.round((atNoon(toISO) - atNoon(fromISO)) / DAY_MS);
}

export function weekdayOf(iso) {
  return new Date(atNoon(iso)).getUTCDay();
}

export function dayOfMonth(iso) {
  return new Date(atNoon(iso)).getUTCDate();
}

/** February has 28 or 29 days; a 31st reminder lands on the last one. */
export function daysInMonth(iso) {
  const date = new Date(atNoon(iso));
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}

const monthIndex = (iso) => {
  const date = new Date(atNoon(iso));
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

const ordinal = (value) => {
  const suffixes = ["th", "st", "nd", "rd"];
  const remainder = value % 100;
  return `${value}${suffixes[(remainder - 20) % 10] || suffixes[remainder] || suffixes[0]}`;
};

/**
 * Does this reminder fall on `dateISO`?
 *
 * A start date, when present, is a floor: nothing occurs before it. An end date,
 * when present, is an inclusive ceiling: the reminder occurs on that day and
 * never after it. A reminder with no end date repeats for good, which is what
 * every reminder created before end_date existed means. Monthly and
 * monthly-interval reminders clamp to the last day of a shorter month instead of
 * skipping it, and the clamp is per-month, so no day is ever counted twice.
 */
export function occursOn(reminder, dateISO) {
  if (!reminder || !isDateString(dateISO)) return false;

  const recurrence = reminder.recurrence || "daily";
  const start = isDateString(reminder.date) ? reminder.date : "";
  const end = isDateString(reminder.end_date) ? reminder.end_date : "";

  if (start && daysBetween(start, dateISO) < 0) return false;
  if (end && daysBetween(end, dateISO) > 0) return false;

  if (recurrence === "once") return start === dateISO;
  if (recurrence === "daily") return true;
  if (recurrence === "weekly") return weekdayOf(dateISO) === Number(reminder.weekday ?? 1);

  if (recurrence === "monthly") {
    const wanted = Math.min(Number(reminder.month_day || 1), daysInMonth(dateISO));
    return dayOfMonth(dateISO) === wanted;
  }

  if (recurrence === "custom") {
    if (!start) return false;
    const count = Math.max(1, Number(reminder.interval_count || 1));
    const unit = reminder.interval_unit || "days";

    if (unit === "days") return daysBetween(start, dateISO) % count === 0;
    if (unit === "weeks") return daysBetween(start, dateISO) % (7 * count) === 0;
    if (unit === "months") {
      const elapsed = monthIndex(dateISO) - monthIndex(start);
      if (elapsed < 0 || elapsed % count !== 0) return false;
      const wanted = Math.min(dayOfMonth(start), daysInMonth(dateISO));
      return dayOfMonth(dateISO) === wanted;
    }
  }

  return false;
}

/** The next calendar day this reminder occurs on, or "" if it never does again. */
export function nextOccurrence(reminder, fromISO, limitDays = 400) {
  if (!isDateString(fromISO)) return "";
  for (let offset = 0; offset <= limitDays; offset += 1) {
    const candidate = addDays(fromISO, offset);
    if (occursOn(reminder, candidate)) return candidate;
  }
  return "";
}

/** A short, literal description — the words a caregiver reads back. */
export function describeRecurrence(reminder) {
  if (!reminder) return "";
  const recurrence = reminder.recurrence || "daily";
  // "once" carries its own date, so an end date would only repeat it.
  const until = recurrence !== "once" && isDateString(reminder.end_date) ? `, until ${reminder.end_date}` : "";

  if (recurrence === "once") return reminder.date ? `Once, on ${reminder.date}` : "Once";
  if (recurrence === "daily") return `Every day${until}`;
  if (recurrence === "weekly") return `Every ${WEEKDAY_NAMES[Number(reminder.weekday ?? 1)]}${until}`;
  if (recurrence === "monthly") return `Monthly on the ${ordinal(Number(reminder.month_day || 1))}${until}`;

  if (recurrence === "custom") {
    const count = Math.max(1, Number(reminder.interval_count || 1));
    const unit = reminder.interval_unit || "days";
    if (count === 1) return `Every ${unit.slice(0, -1)}${until}`;
    return `Every ${count} ${unit}${until}`;
  }

  return "";
}

/** True while a "later" choice is still in the future. */
export function isSnoozed(reminder, now = new Date()) {
  if (!reminder?.snoozed_until) return false;
  const until = new Date(reminder.snoozed_until).getTime();
  return Number.isFinite(until) && until > now.getTime();
}

/** Has today's occurrence already been put off? */
export function isDismissedToday(reminder, todayISO) {
  return !!reminder?.dismissed_on && reminder.dismissed_on === todayISO;
}

/** One word for where a reminder stands today, so no state relies on colour. */
export function reminderState(reminder, todayISO) {
  if (reminder?.last_acknowledged_on === todayISO) return "done";
  if (isDismissedToday(reminder, todayISO)) return "dismissed";
  if (isSnoozed(reminder)) return "snoozed";
  if (reminder?.last_delivered_on === todayISO) return "delivered";
  return "upcoming";
}

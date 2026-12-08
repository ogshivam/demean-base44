/**
 * Turning what was said into a reminder the person can check.
 *
 * The spoken agent hands over a few structured fields; this decides whether
 * they are enough to propose a reminder, and asks one plain question when they
 * are not. It never invents a time, a day or a repeat: an incomplete request is
 * a question, not a guess. No imports — the rules are tested on their own.
 */

import { isDateString } from "./recurrence.js";

export const SPOKEN_RECURRENCE = ["once", "daily", "weekly", "monthly", "custom"];
export const SPOKEN_PRIORITY = ["low", "normal", "high"];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const text = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");
const ask = (question) => ({ ok: false, question, draft: null });

export function normalizeSpokenReminder(input) {
  const raw = input && typeof input === "object" ? input : {};

  const title = text(raw.title, 120);
  if (!title) return ask("What should I remind you about?");

  const time = text(raw.time_of_day, 5);
  if (!TIME_RE.test(time)) return ask("What time should I remind you?");

  const date = text(raw.date, 10);
  if (!SPOKEN_RECURRENCE.includes(raw.recurrence)) return ask("Should this be once or repeated?");
  const recurrence = raw.recurrence;
  const dated = recurrence === "once" || recurrence === "custom";
  if (dated && !isDateString(date)) return ask("Which day should that be?");

  const validDate = DATE_RE.test(date) && isDateString(date);
  const weekdayRaw = Number(raw.weekday);
  const weekday = Number.isInteger(weekdayRaw) && weekdayRaw >= 0 && weekdayRaw <= 6
    ? weekdayRaw
    : validDate
      ? new Date(`${date}T00:00:00Z`).getUTCDay()
      : null;
  if (recurrence === "weekly" && weekday === null) return ask("Which day of the week?");

  const monthDayRaw = Number(raw.month_day);
  const monthDay = Number.isInteger(monthDayRaw) && monthDayRaw >= 1 && monthDayRaw <= 31
    ? monthDayRaw
    : validDate
      ? Number(date.slice(8, 10))
      : null;
  if (recurrence === "monthly" && !monthDay) return ask("Which day of the month?");

  const intervalRaw = Number(raw.interval_count);
  const intervalCount = Number.isInteger(intervalRaw) && intervalRaw >= 1 && intervalRaw <= 365 ? intervalRaw : null;
  if (recurrence === "custom" && !intervalCount) return ask("How often should that repeat?");
  if (recurrence === "custom" && !["days", "weeks", "months"].includes(raw.interval_unit)) return ask("Should that repeat in days, weeks or months?");

  return {
    ok: true,
    question: "",
    draft: {
      title,
      note: text(raw.note, 300),
      time_of_day: time,
      recurrence,
      weekday: weekday ?? 1,
      month_day: recurrence === "monthly" ? monthDay : 0,
      interval_unit: recurrence === "custom" && ["days", "weeks", "months"].includes(raw.interval_unit)
        ? raw.interval_unit
        : "days",
      interval_count: recurrence === "custom" ? intervalCount : 1,
      date: dated ? date : "",
      priority: SPOKEN_PRIORITY.includes(raw.priority) ? raw.priority : "normal",
    },
  };
}
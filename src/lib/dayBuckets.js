/**
 * How a day's reminders and routines are split into Now, Next and Later.
 * No imports: Today, the home display and the tests all read this one file,
 * so the two screens cannot disagree about what is planned.
 */

export const toMinutes = (value) => {
  const [hours, minutes] = String(value || "09:00").split(":").map(Number);
  return (Number(hours) || 0) * 60 + (Number(minutes) || 0);
};

/**
 * The calendar day and minute-of-day on a clock in `timeZone`.
 *
 * The server sends its own `minutes` with the day's payload, but a screen left
 * open — or an offline copy from this morning — keeps showing that number for
 * hours. The screens ask the device clock instead and keep the server's value
 * only as the fallback for a time zone the browser does not know.
 */
export function zonedClock(instant, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
    const value = (type) => parts.find((part) => part.type === type)?.value;
    return {
      date: `${value("year")}-${value("month")}-${value("day")}`,
      minutes: Number(value("hour")) * 60 + Number(value("minute")),
    };
  } catch {
    return null;
  }
}

/**
 * Where an item sits in the day once "remind me later" is taken into account.
 * A postponed item belongs at the time it comes back, not at the time it was
 * first planned for — otherwise a reminder put off for half an hour is still
 * announced as happening now.
 */
export const effectiveMinutes = (item) =>
  Number.isFinite(item?.effective_minutes) ? item.effective_minutes : toMinutes(item?.time_of_day);

/** Stamp each still-postponed item with the minute of the day it returns at. */
export function withEffectiveTimes(items, minutes, nowMs) {
  return items.map((item) => {
    const until = item.snoozed_until ? new Date(item.snoozed_until).getTime() : NaN;
    if (item.done || !Number.isFinite(until) || until <= nowMs) return item;
    return { ...item, resting: true, effective_minutes: minutes + Math.ceil((until - nowMs) / 60000) };
  });
}

/** "HH:MM" for the time an item is actually expected at. */
export function effectiveTime(item) {
  const at = ((effectiveMinutes(item) % 1440) + 1440) % 1440;
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
}

/** Now, Next, Later today — the order the person actually lives through the day. */
export function bucketDay(items, minutes) {
  const sorted = [...items].sort((a, b) => effectiveMinutes(a) - effectiveMinutes(b));
  const now = [];
  const next = [];
  const later = [];
  let upcoming = 0;

  sorted.forEach((item) => {
    const at = effectiveMinutes(item);
    if (at <= minutes + 45) now.push(item);
    else if (upcoming < 2 && at <= minutes + 240) {
      next.push(item);
      upcoming += 1;
    } else later.push(item);
  });

  return { now, next, later };
}

/**
 * The one thing for "Now" and the one thing for "Next" on a screen that shows
 * a single item for each.
 *
 * "Next" used to look only in the four hours ahead. Just after midnight, with
 * the first reminder at nine, that window is empty, so the screen said nothing
 * was planned for a day that had a full plan. Next is the next thing not yet
 * done, however far off it is. `anything` tells the caller whether the day has
 * a plan at all, so "nothing right now" is never worded as "nothing today".
 *
 * A postponed item is never "now": it is the next thing, at the time it
 * returns.
 */
export function nowAndNext(items, minutes) {
  const { now, next, later } = bucketDay(items, minutes);
  const open = (item) => !item.done;
  // The "now" bucket holds everything due up to 45 minutes ahead, earliest
  // first; its last open entry is the one closest to the present moment.
  const current = [...now].reverse().find((item) => open(item) && !item.resting) || null;
  const upcoming = [...now.filter((item) => item.resting), ...next, ...later].find(open) || null;
  return { current, upcoming, anything: items.length > 0 };
}

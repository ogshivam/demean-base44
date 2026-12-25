/**
 * How a day's reminders and routines are split into Now, Next and Later.
 * No imports: Today, the home display and the tests all read this one file,
 * so the two screens cannot disagree about what is planned.
 */

export const toMinutes = (value) => {
  const [hours, minutes] = String(value || "09:00").split(":").map(Number);
  return (Number(hours) || 0) * 60 + (Number(minutes) || 0);
};

/** Now, Next, Later today — the order the person actually lives through the day. */
export function bucketDay(items, minutes) {
  const sorted = [...items].sort((a, b) => toMinutes(a.time_of_day) - toMinutes(b.time_of_day));
  const now = [];
  const next = [];
  const later = [];
  let upcoming = 0;

  sorted.forEach((item) => {
    const at = toMinutes(item.time_of_day);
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
 */
export function nowAndNext(items, minutes) {
  const { now, next, later } = bucketDay(items, minutes);
  // The "now" bucket holds everything due up to 45 minutes ahead, earliest
  // first; its last open entry is the one closest to the present moment.
  const current = [...now].reverse().find((item) => !item.done) || null;
  const upcoming = [...next, ...later].find((item) => !item.done) || null;
  return { current, upcoming, anything: items.length > 0 };
}

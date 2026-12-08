/**
 * Is an invitation to talk due in this care space right now?
 *
 * Import-free so it can be tested without a platform: the rule decides whether
 * someone's day is interrupted, which is worth a test more than it is worth
 * being inline.
 *
 * The scheduler runs every five minutes and can miss a tick, so the window is
 * fifteen minutes wide rather than an exact match - and it never wraps past
 * the chosen time into the next hour, so a late run invites someone at 10:12,
 * never at 23:50.
 */
export const INVITE_WINDOW_MINUTES = 15;

const clockMinutes = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * Would an invitation at this time land inside quiet hours?
 *
 * The invitation does not bypass quiet hours - a reminder is something the
 * family scheduled, an invitation to chat is not - so a time chosen inside
 * them is a time nothing ever arrives at. Found on the live app: the default
 * quiet hours are 21:00 to 07:00, and the settings screen happily accepted an
 * invitation at 00:20 and said "They will be invited to talk at 00:20".
 *
 * The window may wrap past midnight, and the fifteen-minute window counts: an
 * invitation at 20:55 is half silenced.
 */
export function inviteInQuietHours(inviteTime, quietStart, quietEnd) {
  const at = clockMinutes(inviteTime || "10:00");
  const start = clockMinutes(quietStart || "21:00");
  const end = clockMinutes(quietEnd || "07:00");
  if (at === null || start === null || end === null || start === end) return false;
  const quiet = (minute) => (start < end ? minute >= start && minute < end : minute >= start || minute < end);
  // Any minute of the window inside quiet hours is enough to warn about.
  for (let offset = 0; offset < INVITE_WINDOW_MINUTES; offset += 1) {
    if (quiet((at + offset) % (24 * 60))) return true;
  }
  return false;
}

export function inviteDue(schedule, now) {
  if (!schedule || !now) return false;
  // Three separate consents, all required: the family turned spoken
  // conversations on, the family turned the invitation on, and the person has
  // not asked not to be prompted.
  if (schedule.voice_enabled !== true) return false;
  if (schedule.invite_enabled !== true) return false;
  if (schedule.patient_opt_out === true) return false;

  // Already invited today.
  if (schedule.invite_sent_on === now.date) return false;

  const days = schedule.days_of_week;
  if (Array.isArray(days) && days.length && !days.includes(now.weekday)) return false;

  const at = clockMinutes(schedule.invite_time || "10:00");
  if (at === null) return false;
  return now.minutes >= at && now.minutes < at + INVITE_WINDOW_MINUTES;
}

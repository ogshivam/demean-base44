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

import { occursOn } from "./recurrence.js";

export function reminderDeliveryUnconfirmed(reminder, now, instant = Date.now()) {
  if (!reminder || reminder.active === false || reminder.archived === true || reminder.last_acknowledged_on === now.date || reminder.dismissed_on === now.date || !occursOn(reminder, now.date)) return false;
  if (reminder.snoozed_until) {
    const until = new Date(reminder.snoozed_until).getTime();
    return Number.isFinite(until) && instant - until >= 15 * 60000;
  }
  if (reminder.last_delivery_outcome_on === now.date && ["no_devices", "failed"].includes(reminder.last_delivery_outcome)) return true;
  if (reminder.last_delivered_on === now.date || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(reminder.time_of_day || "")) return false;
  const [hours, minutes] = reminder.time_of_day.split(":").map(Number);
  return now.minutes - (hours * 60 + minutes) >= 15;
}

export function reminderDue(reminder, now, instant = Date.now()) {
  if (!reminder || reminder.active === false || reminder.archived === true) return false;
  if ((!reminder.snoozed_until && reminder.last_delivered_on === now.date) || reminder.last_acknowledged_on === now.date || reminder.dismissed_on === now.date) return false;
  if (!occursOn(reminder, now.date)) return false;
  if (reminder.snoozed_until) {
    const snoozedUntil = new Date(reminder.snoozed_until).getTime();
    if (Number.isFinite(snoozedUntil)) return instant >= snoozedUntil && instant - snoozedUntil < 15 * 60000;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time_of_day || "")) return false;
  const [hours, minutes] = reminder.time_of_day.split(":").map(Number);
  const age = now.minutes - (hours * 60 + minutes);
  return age >= 0 && age < 15;
}

/** How long after a reminder reached the person before the family is told nobody has marked it. */
export const FOLLOW_UP_AFTER_MINUTES = 30;
/** Past this, the moment has gone: a notice hours later is noise, and the overview already shows it. */
export const FOLLOW_UP_WINDOW_MINUTES = 180;

/**
 * Whether the family should be told that a reminder has not been marked done.
 *
 * The clock starts when the reminder was last delivered, which is its own
 * time or — after "remind me later" — the time it came back. So a reminder for
 * 08:00 put off for half an hour is followed up from 08:30, not from 08:00.
 *
 * It says only that nobody has marked it. It is never a claim that the thing
 * was not done, and it stops the moment the reminder is marked done, set aside
 * for today, or put off again.
 */
export function reminderNeedsFollowUp(reminder, now, instant = Date.now()) {
  if (!reminder || reminder.active === false || reminder.archived === true || reminder.requires_ack === false) return false;
  if (reminder.last_delivered_on !== now.date) return false;
  if (reminder.last_acknowledged_on === now.date || reminder.dismissed_on === now.date) return false;
  // Put off, whether or not the time has come round: the dispatcher clears
  // this when it delivers the reminder again, and the wait restarts from then.
  if (reminder.snoozed_until) return false;
  const delivered = new Date(reminder.delivery_claim_at || "").getTime();
  if (!Number.isFinite(delivered)) return false;
  const waited = (instant - delivered) / 60000;
  return waited >= FOLLOW_UP_AFTER_MINUTES && waited < FOLLOW_UP_WINDOW_MINUTES;
}

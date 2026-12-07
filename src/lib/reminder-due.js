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
    if (Number.isFinite(snoozedUntil)) return instant >= snoozedUntil && instant - snoozedUntil <= 120 * 60000;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time_of_day || "")) return false;
  const [hours, minutes] = reminder.time_of_day.split(":").map(Number);
  const age = now.minutes - (hours * 60 + minutes);
  return age >= 0 && age <= 120;
}

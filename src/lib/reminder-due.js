import { occursOn } from "./recurrence.js";

export function reminderDue(reminder, now, instant = Date.now()) {
  if (!reminder || reminder.active === false || reminder.archived === true) return false;
  if (reminder.last_delivered_on === now.date || reminder.last_acknowledged_on === now.date || reminder.dismissed_on === now.date) return false;
  if (reminder.snoozed_until && new Date(reminder.snoozed_until).getTime() > instant) return false;
  if (!occursOn(reminder, now.date)) return false;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time_of_day || "")) return false;
  const [hours, minutes] = reminder.time_of_day.split(":").map(Number);
  const age = now.minutes - (hours * 60 + minutes);
  return age >= 0 && age < 15;
}

/**
 * Whether a routine belongs to a given weekday.
 *
 * An empty or missing `days_of_week` means every day — that is what the
 * routine editor tells the caregiver ("No days chosen — shown every day"), and
 * Today has always read it that way. Counting active routines instead of
 * scheduled ones made Monday-only routines look missed on a Thursday, so the
 * rule lives here once and every counter reads it.
 */
export const isScheduledOn = (routine, weekday) =>
  !routine?.days_of_week?.length || routine.days_of_week.includes(weekday);

/** The routines actually due on `weekday`, from a list of active routines. */
export const scheduledOn = (routines, weekday) =>
  (routines || []).filter((routine) => isScheduledOn(routine, weekday));

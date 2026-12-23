// Turning a planned routine into a Google Calendar event. Nothing here knows
// whose calendar it is or how the account was connected — the caller supplies
// the access token, so the same mapping serves every connection.

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const DURATION_MINUTES = 30;
const EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

const stepLabel = (step) => (typeof step === "string" ? step : step?.label || "");

/** Today's date in the care space's own time zone, as YYYY-MM-DD. */
function todayIn(timeZone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * The event a routine describes: its name, its steps, and a weekly repeat on
 * the days it is planned for. A routine with no days, or all seven, repeats
 * every day — the same reading the Routines screen gives it.
 */
export function calendarEventFor(routine, timeZone) {
  const zone = timeZone || "UTC";
  const [hours, minutes] = String(routine.time_of_day || "09:00")
    .split(":")
    .map((part) => Number(part) || 0);
  const [year, month, day] = todayIn(zone).split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, hours, minutes));
  const end = new Date(start.getTime() + DURATION_MINUTES * 60 * 1000);
  const stamp = (date) => date.toISOString().slice(0, 19);

  const days = [...new Set((routine.days_of_week || []).filter((value) => Number.isInteger(value) && value >= 0 && value <= 6))].sort();
  const recurrence = days.length && days.length < 7
    ? [`RRULE:FREQ=WEEKLY;BYDAY=${days.map((value) => DAY_CODES[value]).join(",")}`]
    : ["RRULE:FREQ=DAILY"];

  const steps = (routine.steps || []).map(stepLabel).filter(Boolean);
  const description = [
    routine.description || "",
    steps.length ? steps.map((label, index) => `${index + 1}. ${label}`).join("\n") : "",
    "Planned in Demean.",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    summary: routine.name,
    description,
    start: { dateTime: `${stamp(start)}`, timeZone: zone },
    end: { dateTime: `${stamp(end)}`, timeZone: zone },
    recurrence,
  };
}

/**
 * Creates the routine's event, or updates the one already on the calendar.
 * Returns the event id to keep on the routine.
 */
export async function upsertCalendarEvent(accessToken, routine, timeZone) {
  const body = JSON.stringify(calendarEventFor(routine, timeZone));
  const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };

  if (routine.calendar_event_id) {
    const patched = await fetch(`${EVENTS}/${encodeURIComponent(routine.calendar_event_id)}`, {
      method: "PATCH",
      headers,
      body,
    });
    if (patched.ok) return { event_id: routine.calendar_event_id };
    // The event was deleted in Google Calendar: make a fresh one.
    if (patched.status !== 404 && patched.status !== 410) throw new Error(`Google Calendar ${patched.status}`);
  }

  const created = await fetch(EVENTS, { method: "POST", headers, body });
  if (!created.ok) throw new Error(`Google Calendar ${created.status}`);
  const event = await created.json();
  return { event_id: event.id };
}

/** Removes the routine's event. One already gone from the calendar is fine. */
export async function deleteCalendarEvent(accessToken, eventId) {
  const removed = await fetch(`${EVENTS}/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!removed.ok && removed.status !== 404 && removed.status !== 410) {
    throw new Error(`Google Calendar ${removed.status}`);
  }
  return { removed: true };
}
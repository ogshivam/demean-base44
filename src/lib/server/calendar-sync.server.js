import { GOOGLE_CALENDAR_CONNECTOR_ID } from "@/lib/calendar-connector";
import { deleteCalendarEvent, upsertCalendarEvent } from "@/lib/server/google-calendar.server";

// Keeping one caregiver's own Google Calendar in step with a care space's
// routines. Every read and write is that caregiver's: their connection, their
// events, their links.

/** The signed-in caregiver's own calendar connection, or null when they have not connected one. */
export async function calendarConnection(base44) {
  if (!GOOGLE_CALENDAR_CONNECTOR_ID) return null;
  return base44.asServiceRole.connectors
    .getCurrentAppUserConnection(GOOGLE_CALENDAR_CONNECTOR_ID)
    .catch((error) => {
      if (error?.status === 404) return null;
      throw error;
    });
}

/** The links this caregiver holds for one care space. */
export async function calendarLinks(base44, space, user) {
  return base44.asServiceRole.entities.CalendarEventLink.filter({
    care_space_id: space.id,
    user_id: user.id,
  });
}

/**
 * Puts one routine in this caregiver's calendar, creating its event or updating
 * the one already there. Returns the event id, or null when they have not
 * connected a calendar.
 */
export async function syncRoutineForUser(base44, { space, user, routine }) {
  const connection = await calendarConnection(base44);
  if (!connection) return null;
  const db = base44.asServiceRole.entities;
  const [link] = await db.CalendarEventLink.filter({
    care_space_id: space.id,
    user_id: user.id,
    routine_id: routine.id,
  });
  const { event_id } = await upsertCalendarEvent(
    connection.accessToken,
    routine,
    space.timezone || "UTC",
    link?.event_id || "",
  );
  const synced_at = new Date().toISOString();
  if (link) await db.CalendarEventLink.update(link.id, { event_id, synced_at });
  else {
    await db.CalendarEventLink.create({
      care_space_id: space.id,
      user_id: user.id,
      routine_id: routine.id,
      event_id,
      synced_at,
    });
  }
  return event_id;
}

/** Takes one routine out of this caregiver's calendar, if it was ever put there. */
export async function removeRoutineForUser(base44, { space, user, routineId }) {
  const db = base44.asServiceRole.entities;
  const links = await db.CalendarEventLink.filter({
    care_space_id: space.id,
    user_id: user.id,
    routine_id: routineId,
  });
  if (!links.length) return;
  const connection = await calendarConnection(base44);
  if (connection) {
    for (const link of links) {
      // A failure here must not stop the link from being forgotten.
      await deleteCalendarEvent(connection.accessToken, link.event_id).catch(() => {});
    }
  }
  await db.CalendarEventLink.deleteMany({ id: { $in: links.map((link) => link.id) } });
}
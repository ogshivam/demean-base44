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
  if (!links.length) return { removed: 0, pending: 0 };
  const connection = await calendarConnection(base44);
  return removeLinks(base44, connection, links);
}

/**
 * Take a set of links off the caregiver's calendar, and say honestly which
 * ones actually went.
 *
 * The earlier version swallowed every delete failure and removed the link
 * regardless, so a refused delete left the event sitting in the caregiver's
 * calendar with nothing left that knew about it - and the call still reported
 * success. A link whose delete fails is kept and marked instead, so the next
 * sync tries again and the screen can say it is still pending.
 *
 * `deleteCalendarEvent` already treats 404/410 as removed: an event the
 * caregiver deleted by hand is not a failure.
 */
export async function removeLinks(base44, connection, links) {
  const db = base44.asServiceRole.entities;
  const removed = [];
  const failed = [];
  for (const link of links) {
    if (!connection) {
      failed.push({ link, reason: "not connected" });
      continue;
    }
    try {
      await deleteCalendarEvent(connection.accessToken, link.event_id);
      removed.push(link.id);
    } catch (error) {
      failed.push({ link, reason: String(error?.message || "removal failed").slice(0, 200) });
    }
  }
  if (removed.length) await db.CalendarEventLink.deleteMany({ id: { $in: removed } });
  if (failed.length) {
    const stamp = new Date().toISOString();
    await db.CalendarEventLink.bulkUpdate(
      failed.map((item) => ({ id: item.link.id, remove_failed_at: stamp, last_error: item.reason })),
    ).catch(() => {});
  }
  return { removed: removed.length, pending: failed.length };
}

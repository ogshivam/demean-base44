import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { GOOGLE_CALENDAR_CONNECTOR_ID } from "@/lib/calendar-connector";
import { requireMember } from "@/lib/server/access.server";
import { calendarConnection, calendarLinks, removeLinks } from "@/lib/server/calendar-sync.server";
import { upsertCalendarEvent } from "@/lib/server/google-calendar.server";

/**
 * Whether this caregiver's own Google Calendar is connected, and which routines
 * Demean has already put in it. Doubles as the connection check: there is no
 * separate status call.
 */
export const getCalendarSync = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "view");
    if (!GOOGLE_CALENDAR_CONNECTOR_ID) return { available: false, connected: false, routine_ids: [], last_synced_at: "" };
    const connection = await calendarConnection(base44);
    const links = connection ? await calendarLinks(base44, access.space, context.user) : [];
    return {
      available: true,
      connected: Boolean(connection),
      routine_ids: links.filter((link) => !link.remove_failed_at).map((link) => link.routine_id),
      // Links kept back because Google refused to delete the event. The
      // caregiver's calendar still holds these, so the screen says so rather
      // than showing a clean slate.
      pending_removal: links.filter((link) => link.remove_failed_at).length,
      last_synced_at: links.reduce((latest, link) => ((link.synced_at || "") > latest ? link.synced_at : latest), ""),
    };
  });

/**
 * Brings the caregiver's calendar in line with the care space's routines: every
 * planned routine gets its event, and events for routines that are no longer
 * planned come off.
 */
export const syncRoutinesToCalendar = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "view");
    const connection = await calendarConnection(base44);
    if (!connection) return { connected: false, synced: 0, removed: 0 };

    const db = base44.asServiceRole.entities;
    const page = await db.Routine.filter(
      { care_space_id: access.space.id, archived: { $ne: true }, active: true },
      { sort: "time_of_day", limit: 100 },
    );
    const routines = page.items || [];
    const links = await calendarLinks(base44, access.space, context.user);
    const byRoutine = new Map(links.map((link) => [link.routine_id, link]));
    const synced_at = new Date().toISOString();
    const updates = [];
    const creates = [];

    for (const routine of routines) {
      const link = byRoutine.get(routine.id);
      const { event_id } = await upsertCalendarEvent(
        connection.accessToken,
        routine,
        access.space.timezone || "UTC",
        link?.event_id || "",
      );
      if (link) updates.push({ id: link.id, event_id, synced_at });
      else creates.push({ care_space_id: access.space.id, user_id: context.user.id, routine_id: routine.id, event_id, synced_at });
    }

    // Routines that are no longer planned, plus anything a previous sync
    // failed to remove: this is the retry.
    const planned = new Set(routines.map((routine) => routine.id));
    const stale = links.filter((link) => !planned.has(link.routine_id) || link.remove_failed_at);
    const removal = await removeLinks(base44, connection, stale);
    if (updates.length) await db.CalendarEventLink.bulkUpdate(updates);
    if (creates.length) await db.CalendarEventLink.bulkCreate(creates);

    return { connected: true, synced: routines.length, removed: removal.removed, pending_removal: removal.pending, synced_at };
  });

/**
 * Stops the syncing: the events Demean added are removed from the caregiver's
 * calendar and their links forgotten. The Google connection itself is revoked
 * from the browser afterwards.
 */
export const clearCalendarSync = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "routines", "view");
    const connection = await calendarConnection(base44);
    const links = await calendarLinks(base44, access.space, context.user);
    // `ok` is not "we tried": it is false while any event is still in the
    // caregiver's calendar, so the screen cannot tell them it is all gone when
    // it is not.
    const removal = await removeLinks(base44, connection, links);
    return { ok: removal.pending === 0, removed: removal.removed, pending_removal: removal.pending };
  });
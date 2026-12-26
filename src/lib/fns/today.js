import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { isScheduledOn } from "@/lib/scheduled-today";
import { fail, requireActiveMember, zonedNow } from "@/lib/server/access.server";
import {
  readCheckIn,
  readCompanionVoiceSetup,
  readNotificationPreferences,
  readReminderDrafts,
} from "@/lib/server/today-payload.server";
import { isSnoozed, occursOn } from "@/lib/recurrence";
import { pickRoutineLog } from "@/lib/routine-log-pick";
import { reminderDeliveryUnconfirmed } from "@/lib/reminder-due";
import { canOpenCaregiverDashboard, canOpenPatientToday } from "@/lib/permissions";
import { isMomentEligible } from "@/lib/moment-eligibility";

// Returns a dictionary key, not words. The patient's own language lives in the
// browser, so the server has no business picking the wording; it only decides
// which part of the day it is, in the care space's time zone.
const greetingFor = (minutes) => {
  const hour = Math.floor(minutes / 60);
  if (hour < 12) return "greetingMorning";
  if (hour < 17) return "greetingAfternoon";
  return "greetingEvening";
};

const dayHash = (value) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 100000;
  }
  return hash;
};

const coverFor = (memoryId, grouped) => (grouped.get(memoryId) || []).filter((asset) => asset.kind !== "audio")[0]?.id || null;

async function groupAssets(db, careSpaceId) {
  const page = await db.MemoryAsset.filter(
    { care_space_id: careSpaceId, archived: { $ne: true } },
    { limit: 400 },
  );
  const grouped = new Map();
  (page.items || []).forEach((asset) => {
    const list = grouped.get(asset.memory_id) || [];
    list.push(asset);
    grouped.set(asset.memory_id, list);
  });
  grouped.forEach((list) => list.sort((a, b) => (a.position || 0) - (b.position || 0)));
  return grouped;
}

/**
 * One aggregated payload for the patient's Today screen, resolved in the
 * patient's own timezone.
 */
export const getToday = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!canOpenPatientToday(access.role)) throw fail(403, "This view is not available.");
    const db = base44.asServiceRole.entities;
    const timezone = access.space.timezone || "UTC";
    const now = zonedNow(timezone);

    const canReminders = access.can("reminders", "view");
    const canMemories = access.can("memories", "view");
    const canRoutines = access.can("routines", "view");

    const [reminderPage, memoryPage, profiles, members, grouped, memoryTotal, routinePage] = await Promise.all([
      canReminders
        ? db.Reminder.filter(
            { care_space_id: access.space.id, active: true, archived: { $ne: true } },
            { sort: "time_of_day", limit: 200 },
          )
        : { items: [] },
      canMemories
        ? db.Memory.filter(
            { care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" } },
            { sort: "-created_date", limit: 60 },
          )
        : { items: [] },
      access.can("contacts", "view") ? db.PatientProfile.filter({ care_space_id: access.space.id }) : [],
      db.Member.filter({ care_space_id: access.space.id, status: "active" }),
      canMemories ? groupAssets(db, access.space.id) : new Map(),
      canMemories ? db.Memory.count({ care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" } }) : 0,
      canRoutines
        ? db.Routine.filter(
            { care_space_id: access.space.id, active: true, archived: { $ne: true } },
            { sort: "time_of_day", limit: 20 },
          )
        : { items: [] },
    ]);

    // Today's own record of what has been done, and what was put off for a while.
    const routineLogs = canRoutines
      ? await db.RoutineLog.filter({ care_space_id: access.space.id, on_date: now.date })
      : [];

    // Delivery is recorded by the scheduled dispatcher when it sends the push —
    // opening this screen must not mark a reminder as delivered.
    // A reminder appears on the day it actually falls due — including monthly
    // and custom repeats — and today's "not today" hides only today.
    const due = (reminderPage.items || []).filter(
      (reminder) => occursOn(reminder, now.date) && reminder.dismissed_on !== now.date,
    );

    const memories = memoryPage.items || [];
    // The routine cue below reads every memory in `memories`, including one a
    // caregiver has kept out of Moments — a routine's own attached cue photo
    // is not "automatic retrieval". The automatic memory-of-the-day pick is:
    // the same exclusion Moments applies (T08), so a memory kept off one
    // screen cannot still surface unasked on the other.
    const eligibleForOfDay = memories.filter(isMomentEligible);
    const ofDay = eligibleForOfDay.length ? eligibleForOfDay[dayHash(now.date) % eligibleForOfDay.length] : null;
    const profile = profiles[0] || null;

    return {
      date: now.date,
      timezone,
      greeting_key: greetingFor(now.minutes),
      weekday: now.weekday,
      minutes: now.minutes,
      patient: {
        // The real name, or an empty string. The stand-in used to be the
        // English word "there", which the browser then printed beside a
        // Marathi greeting: "नमस्कार, there." The wording belongs to whoever
        // knows the reader's language, which is the browser.
        preferred_name: access.can("contacts", "view") && profile?.profile_reviewed_at ? profile.preferred_name || "" : "",
        daily_note: profile?.daily_note || "",
      },
      reminders: due
        .map((reminder) => ({
          id: reminder.id,
          title: reminder.title,
          note: reminder.note || "",
          time_of_day: reminder.time_of_day,
          priority: reminder.priority || "normal",
          requires_ack: reminder.requires_ack !== false,
          acknowledged_today: reminder.last_acknowledged_on === now.date,
          delivered_today: reminder.last_delivered_on === now.date,
          snoozed_until: reminder.snoozed_until || "",
        }))
        .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day)),
      memory: ofDay
        ? {
            id: ofDay.id,
            title: ofDay.title,
            place: ofDay.place || "",
            era: ofDay.era || "",
            cover_asset_id: coverFor(ofDay.id, grouped),
          }
        : null,
      routines: (routinePage.items || [])
        .filter((routine) => isScheduledOn(routine, now.weekday))
        .map((routine) => {
          // Same deterministic winner the write path uses, so a duplicate row
          // from a double tap cannot make "done" flip between reloads.
          const log = pickRoutineLog(routineLogs.filter((entry) => entry.routine_id === routine.id));
          const cue = routine.memory_id ? memories.find((memory) => memory.id === routine.memory_id) : null;
          return {
            id: routine.id,
            name: routine.name,
            description: routine.description || "",
            time_of_day: routine.time_of_day,
            steps: (routine.steps || []).map((step) => step.label).filter(Boolean),
            done_today: log?.status === "done",
            snoozed_until: log?.status === "snoozed" ? log.snoozed_until || "" : "",
            cue: cue ? { id: cue.id, title: cue.title, cover_asset_id: coverFor(cue.id, grouped) } : null,
            // Guided mode is optional per routine, off by default, and changes
            // nothing about `done_today`'s meaning — see guided-steps.js.
            guided: routine.guided === true,
            current_step: Number.isFinite(log?.current_step) ? log.current_step : 0,
          };
        }),
      counts: {
        memories: memoryTotal,
        people: members.filter((member) => member.role !== "patient").length,
      },
      can: {
        acknowledge: access.can("reminders", "acknowledge"),
        routines: access.can("routines", "acknowledge"),
        memories: canMemories,
      },
    };
  });

/**
 * The small things Today shows besides the day itself: today's check-in, this
 * person's notification choices, whether the companion may be offered, and any
 * reminder the companion wrote down.
 *
 * One call, one access resolution. They used to be four separate server
 * functions — each re-resolving access, then reading one collection — so a
 * single screen load cost four times the reads and opening Today a few times in
 * a minute tripped the platform's per-caller collection limit. The four still
 * have their own functions for the screens that need just one of them.
 */
export const getTodayExtras = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!canOpenPatientToday(access.role)) throw fail(403, "This view is not available.");

    const [checkIn, notificationPreferences, companionVoice, reminderDrafts] = await Promise.all([
      readCheckIn(base44, access),
      readNotificationPreferences(base44, access, context.user),
      readCompanionVoiceSetup(base44, access),
      readReminderDrafts(base44, access, context.user),
    ]);

    return {
      checkIn,
      notification_preferences: notificationPreferences,
      companion_voice: companionVoice,
      reminder_drafts: reminderDrafts,
    };
  });

/** Everything the caregiver's overview needs, in one round trip. */
export const getCaregiverDashboard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!canOpenCaregiverDashboard(access.role)) throw fail(403, "This dashboard is for caregivers.");
    const db = base44.asServiceRole.entities;
    const timezone = access.space.timezone || "UTC";
    const now = zonedNow(timezone);

    const canMemories = access.can("memories", "view");
    const canReminders = access.can("reminders", "view");
    const canActivity = access.can("activity", "view") || access.can("audit", "view");
    const canProfile = access.can("contacts", "view");
    const canPeople = access.can("invitations", "view");

    const [profiles, reminderPage, memoryPage, members, grouped, memoryTotal, notifications, auditPage] =
      await Promise.all([
        canProfile ? db.PatientProfile.filter({ care_space_id: access.space.id }) : [],
        canReminders
          ? db.Reminder.filter(
              { care_space_id: access.space.id, archived: { $ne: true } },
              { sort: "time_of_day", limit: 200 },
            )
          : { items: [] },
        canMemories
          ? db.Memory.filter(
              { care_space_id: access.space.id, archived: { $ne: true } },
              { sort: "-created_date", limit: 24 },
            )
          : { items: [] },
        canPeople ? db.Member.filter({ care_space_id: access.space.id, status: "active" }) : [],
        canMemories ? groupAssets(db, access.space.id) : new Map(),
        canMemories ? db.Memory.count({ care_space_id: access.space.id, archived: { $ne: true } }) : 0,
        db.Notification.filter({ care_space_id: access.space.id, user_id: context.user.id, read: false }, { limit: 5 }),
        canActivity
          ? db.AuditLog.filter({ care_space_id: access.space.id }, { sort: "-created_date", limit: 14 })
          : { items: [] },
      ]);

    const profile = profiles[0] || null;
    const reminders = (reminderPage.items || []).filter((reminder) => reminder.active !== false);
    const dueToday = reminders.filter((reminder) => occursOn(reminder, now.date));
    const memories = memoryPage.items || [];
    const ofDay = memories.length ? memories[dayHash(now.date) % memories.length] : null;

    return {
      space: { name: access.space.name || "Care space", timezone },
      today: { date: now.date, weekday: now.weekday },
      role: access.role,
      patient: {
        // Empty rather than "your person", for the same reason.
        preferred_name: profile?.preferred_name || "",
        full_name: profile?.full_name || "",
        home_town: profile?.home_town || "",
        daily_note: profile?.daily_note || "",
        about: profile?.about || "",
      },
      stats: {
        memories: memoryTotal,
        reminders_active: reminders.filter((reminder) => reminder.active !== false).length,
        people: members.filter((member) => member.role !== "patient").length,
        due_today: dueToday.length,
        done_today: dueToday.filter((reminder) => reminder.last_acknowledged_on === now.date).length,
      },
      reminders_today: dueToday
        .map((reminder) => ({
          id: reminder.id,
          title: reminder.title,
          time_of_day: reminder.time_of_day,
          priority: reminder.priority || "normal",
          acknowledged_today: reminder.last_acknowledged_on === now.date,
          // Set aside for today, or put off until a time still ahead: neither
          // is "waiting", and the overview said "waiting" for both.
          dismissed_today: reminder.dismissed_on === now.date,
          snoozed_until: isSnoozed(reminder) ? reminder.snoozed_until : "",
          delivery_unconfirmed: reminderDeliveryUnconfirmed(reminder, now),
        }))
        .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day)),
      memory_of_the_day: ofDay
        ? {
            id: ofDay.id,
            title: ofDay.title,
            place: ofDay.place || "",
            era: ofDay.era || "",
            cover_asset_id: coverFor(ofDay.id, grouped),
          }
        : null,
      recent_memories: memories.slice(0, 4).map((memory) => ({
        id: memory.id,
        title: memory.title,
        place: memory.place || "",
        memory_date: memory.memory_date || "",
        cover_asset_id: coverFor(memory.id, grouped),
      })),
      circle: members
        .filter((member) => member.role !== "patient")
        .map((member) => ({ id: member.id, full_name: member.full_name || member.email, role: member.role })),
      notifications: (notifications.items || []).map((notification) => ({
        id: notification.id,
        title: notification.title,
        body: notification.body || "",
      })),
      activity: (auditPage.items || [])
        .filter((entry) => entry.action !== "media.accessed")
        .slice(0, 6)
        .map((entry) => ({
          id: entry.id,
          summary: entry.summary || entry.action,
          actor_email: entry.actor_email || "",
          created_date: entry.created_date,
        })),
      can: {
        memories_view: canMemories,
        memories_create: access.can("memories", "create"),
        reminders_view: canReminders,
        reminders_create: access.can("reminders", "create"),
        activity_view: canActivity,
        people_view: canPeople,
      },
    };
  });
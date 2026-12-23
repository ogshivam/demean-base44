import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import { zonedNow } from "@/lib/server/access.server";
import { preferredName, scheduleFor } from "@/lib/server/companion-schedule.server";

/**
 * The small reads the patient's Today screen needs alongside the day itself.
 *
 * Each of these used to be its own server function, and every one of them
 * resolved the caller's access again before doing its single collection read.
 * One screen load therefore cost four access resolutions plus four reads, and
 * opening Today a few times in a minute was enough to trip the platform's
 * per-caller collection limit — the refusals recorded against getCheckIn,
 * getNotificationPreferences, getCompanionVoiceSetup and listReminderDrafts.
 *
 * They are kept here as plain readers taking an already-resolved `access`, so
 * the Today payload can ask for all four at once while the screens that need
 * one of them on its own keep their own function.
 */

export const checkInShape = (row) =>
  row
    ? {
        id: row.id,
        on_date: row.on_date || "",
        mood: row.mood || "okay",
        note: row.note || "",
        shared: row.shared !== false,
        created_by_name: row.created_by_name || "",
        created_date: row.created_date,
      }
    : null;

export async function readCheckIn(base44, access) {
  const today = zonedNow(access.space.timezone || "UTC").date;
  const rows = await base44.asServiceRole.entities.CheckIn.filter({
    care_space_id: access.space.id,
    member_id: access.member.id,
    on_date: today,
  });

  return {
    date: today,
    can_check_in: access.can("checkins", "create"),
    entry: checkInShape(rows[0]),
  };
}

const notificationDefaults = {
  enabled: true,
  types: NOTIFICATION_TYPES.map((type) => type.key),
  quiet_start: "21:00",
  quiet_end: "07:00",
  patient_paused: false,
};

export async function readNotificationPreferences(base44, access, user) {
  const rows = await base44.asServiceRole.entities.NotificationPreference.filter(
    { care_space_id: access.space.id, user_id: user.id },
    { limit: 1 },
  );
  const row = rows.items?.[0];
  return {
    role: access.role,
    enabled: row ? row.enabled !== false : notificationDefaults.enabled,
    types: Array.isArray(row?.types) ? row.types : notificationDefaults.types,
    quiet_start: row?.quiet_start || notificationDefaults.quiet_start,
    quiet_end: row?.quiet_end || notificationDefaults.quiet_end,
    patient_paused: row?.patient_paused === true,
    saved: !!row,
  };
}

export async function readCompanionVoiceSetup(base44, access) {
  const [schedule, name] = await Promise.all([
    scheduleFor(base44, access.space.id),
    access.can("contacts", "view") ? preferredName(base44, access.space.id) : "",
  ]);
  const voice = base44.asServiceRole?.voice;
  return {
    caregiver_enabled: schedule.voice_enabled === true,
    invite_enabled: schedule.invite_enabled === true,
    invite_time: schedule.invite_time || "10:00",
    // So the settings screen can say when the chosen time is a time nothing
    // will ever arrive at. The invitation honours quiet hours.
    quiet_start: schedule.quiet_start || "21:00",
    quiet_end: schedule.quiet_end || "07:00",
    patient_opt_out: schedule.patient_opt_out === true,
    enabled: schedule.voice_enabled === true && schedule.patient_opt_out !== true,
    patient_name: name,
    can_manage: access.member.role === "owner" || access.member.role === "caregiver",
    available: typeof voice?.createSession === "function",
  };
}

export async function readReminderDrafts(base44, access, user) {
  const page = await base44.asServiceRole.entities.ReminderDraft.filter(
    { care_space_id: access.space.id, user_id: user.id, status: "proposed" },
    { sort: "-created_date", limit: 5 },
  );

  return {
    can_create: access.can("reminders", "create"),
    items: (page.items || []).map((draft) => ({
      id: draft.id,
      title: draft.title || "",
      note: draft.note || "",
      spoken_text: draft.spoken_text || "",
      time_of_day: draft.time_of_day || "",
      recurrence: draft.recurrence || "once",
      weekday: draft.weekday ?? 1,
      month_day: draft.month_day || 0,
      interval_unit: draft.interval_unit || "days",
      interval_count: draft.interval_count || 1,
      date: draft.date || "",
      priority: draft.priority || "normal",
      source: draft.source || "voice",
      created_date: draft.created_date || "",
    })),
  };
}
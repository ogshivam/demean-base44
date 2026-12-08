import { notifyUserDevices } from "@/lib/server/push.server";
import { KINDS_ADDED_LATER } from "@/lib/notification-types";

/** Minutes since midnight in the care space's own zone. */
export function minutesNow(timeZone = "UTC") {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

export function parseClock(value, fallback) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return fallback;
  return (Number(match[1]) % 24) * 60 + Number(match[2]);
}

/** Quiet hours may wrap past midnight. */
export function inQuietHours(pref, timeZone) {
  const start = parseClock(pref?.quiet_start, 21 * 60);
  const end = parseClock(pref?.quiet_end, 7 * 60);
  if (start === end) return false;
  const now = minutesNow(timeZone);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/**
 * One person, one quiet notification. A person who has never chosen anything
 * still hears from us; only their own stored choices can hold a notification
 * back. Nothing sensitive ever goes in the title or body.
 */
export async function notifyPerson(base44, { careSpaceId, timeZone, userId, kind, title, body, url, relatedId, deduplicate = false, bypassQuietHours = false }) {
  try {
    if (!userId) return { sent: 0, notice: 0, reason: "Nobody to notify." };
    const db = base44.asServiceRole.entities;

    const rows = await db.NotificationPreference.filter(
      { care_space_id: careSpaceId, user_id: userId },
      { limit: 1 },
    );
    const pref = rows.items?.[0];
    if (pref) {
      if (pref.enabled === false) return { sent: 0, notice: 0, reason: "Notifications are paused." };
      if (pref.patient_paused === true) return { sent: 0, notice: 0, reason: "Notifications are paused." };
      if (!bypassQuietHours && inQuietHours(pref, timeZone)) return { sent: 0, notice: 0, reason: "Quiet hours." };
      const types = pref.types || [];
      // Absence only means "switched off" for a kind this person was actually
      // offered when they saved. See KINDS_ADDED_LATER.
      if (kind && Array.isArray(pref.types) && !types.includes(kind) && !KINDS_ADDED_LATER.has(kind)) {
        return { sent: 0, notice: 0, reason: "That kind is switched off." };
      }
    }

    const previous = deduplicate && relatedId
      ? await db.Notification.filter({ care_space_id: careSpaceId, user_id: userId, related_id: relatedId, title }, { limit: 1 })
      : null;
    const notice = previous?.items?.length ? 0 : 1;
    if (notice) await db.Notification.create({
      care_space_id: careSpaceId,
      user_id: userId,
      title,
      body,
      // The stored kind stays "general": the Notification entity's own enum
      // holds four values and none of the preference kinds are among them, so
      // writing the caller's kind here would be refused. The caller's kind is
      // what the preference check above uses.
      kind: "general",
      read: false,
      related_id: relatedId || "",
    });

    const delivery = await notifyUserDevices(base44, careSpaceId, userId, { title, body, url, ...(relatedId ? { tag: `demean-${relatedId}` } : {}) });
    // `sent` counts push devices. A person with no device registered still has
    // the notice waiting in the app, so a caller deciding whether anything
    // reached this person has to be able to tell "nothing happened" from "no
    // phone to buzz". See the invitation, which claims one send a day.
    return { ...delivery, notice };
  } catch {
    return { sent: 0, notice: 0, failed: 1, reason: "Notification delivery unavailable." };
  }
}

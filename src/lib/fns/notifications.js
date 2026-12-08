import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireActiveMember } from "@/lib/server/access.server";

import { NOTIFICATION_TYPES, NOTIFICATION_TYPE_KEYS } from "@/lib/notification-types";

const defaults = {
  enabled: true,
  types: NOTIFICATION_TYPES.map((type) => type.key),
  quiet_start: "21:00",
  quiet_end: "07:00",
  patient_paused: false,
};

export const getNotificationPreferences = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const rows = await base44.asServiceRole.entities.NotificationPreference.filter(
      { care_space_id: access.space.id, user_id: context.user.id },
      { limit: 1 },
    );
    const row = rows.items?.[0];
    return {
      role: access.role,
      enabled: row ? row.enabled !== false : defaults.enabled,
      types: Array.isArray(row?.types) ? row.types : defaults.types,
      quiet_start: row?.quiet_start || defaults.quiet_start,
      quiet_end: row?.quiet_end || defaults.quiet_end,
      patient_paused: row?.patient_paused === true,
      saved: !!row,
    };
  });

export const saveNotificationPreferences = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      enabled: z.boolean(),
      // Derived from the one list. Hand-written, this enum fell behind it: it
      // was missing "invitation" and capped at five while the list offered
      // six, so a person who simply kept every kind switched on could not save
      // their preferences at all.
      types: z.array(z.enum(NOTIFICATION_TYPE_KEYS)).max(NOTIFICATION_TYPE_KEYS.length),
      quiet_start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      quiet_end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      patient_paused: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const record = {
      care_space_id: access.space.id,
      user_id: context.user.id,
      member_id: access.member.id,
      enabled: data.enabled,
      types: data.types,
      quiet_start: data.quiet_start,
      quiet_end: data.quiet_end,
      patient_paused: data.patient_paused === true,
    };

    const rows = await db.NotificationPreference.filter(
      { care_space_id: access.space.id, user_id: context.user.id },
      { limit: 1 },
    );
    const existing = rows.items?.[0];
    if (existing) await db.NotificationPreference.update(existing.id, record);
    else await db.NotificationPreference.create(record);

    await audit(base44, access, {
      action: "notification_preferences_updated",
      resource_type: "notification_preferences",
      resource_id: context.user.id,
      summary: data.enabled ? "Notification preferences saved." : "Notifications paused.",
    });

    return { ok: true };
  });

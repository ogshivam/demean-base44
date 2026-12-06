import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember } from "@/lib/server/access.server";

// Conditions, allergies and medicines are the most personal thing in a care
// space after the address. They are read and written only here, every call
// re-checks the `health` permission, a patient only ever receives what a
// caregiver marked visible, and the audit trail records that a note changed
// without copying the note itself.

const FACT_LIMIT = 60;

const FactInput = z.object({
  kind: z.enum(["condition", "allergy", "medicine", "care_note", "clinician", "other"]).optional(),
  title: z.string().trim().min(1).max(90),
  detail: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(32).optional(),
  patient_visible: z.boolean().optional(),
  position: z.number().optional(),
});

const shape = (row) => ({
  id: row.id,
  kind: row.kind || "condition",
  title: row.title || "",
  detail: row.detail || "",
  phone: row.phone || "",
  patient_visible: row.patient_visible !== false,
  position: typeof row.position === "number" ? row.position : 0,
  reviewed_at: row.reviewed_at || "",
  reviewed_by_name: row.reviewed_by_name || "",
});

/**
 * Returns `allowed: false` rather than throwing when the caller holds no health
 * permission, so a screen can simply leave the section out.
 */
export const getHealthInfo = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("health", "view")) {
      return { allowed: false, is_patient: access.role === "patient", can_edit: false, can_create: false, can_delete: false, facts: [] };
    }

    const db = base44.asServiceRole.entities;
    const page = await db.HealthInfo.filter(
      { care_space_id: access.space.id, archived: { $ne: true } },
      { sort: "position", limit: FACT_LIMIT },
    );

    const isPatient = access.role === "patient";
    return {
      allowed: true,
      is_patient: isPatient,
      can_edit: access.can("health", "edit"),
      can_create: access.can("health", "create"),
      can_delete: access.can("health", "delete"),
      facts: (page.items || [])
        .filter((fact) => !isPatient || (fact.patient_visible !== false && !!fact.reviewed_at))
        .map(shape),
    };
  });

export const saveHealthFact = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(FactInput.extend({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const allowed = data.id ? access.can("health", "edit") : access.can("health", "create");
    if (!allowed) throw fail(403, "You do not have permission to change these notes.");

    const db = base44.asServiceRole.entities;
    const fields = {
      kind: data.kind || "condition",
      title: data.title,
      detail: data.detail || "",
      phone: data.phone || "",
      patient_visible: data.patient_visible !== false,
      position: typeof data.position === "number" ? data.position : 0,
      reviewed_at: new Date().toISOString(),
      reviewed_by_name: access.member.full_name || access.member.email || "",
    };

    if (data.id) {
      const existing = await db.HealthInfo.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That note is no longer here.");
      const updated = await db.HealthInfo.update(data.id, fields);
      await audit(base44, access, {
        action: "health.updated",
        resource_type: "health",
        resource_id: data.id,
        summary: "A health note was checked and updated",
      });
      return shape(updated);
    }

    const created = await db.HealthInfo.create({ ...fields, care_space_id: access.space.id, archived: false });
    await audit(base44, access, {
      action: "health.created",
      resource_type: "health",
      resource_id: created.id,
      summary: "A health note was added",
    });
    return shape(created);
  });

export const removeHealthFact = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("health", "delete")) throw fail(403, "You do not have permission to remove this.");

    const db = base44.asServiceRole.entities;
    const existing = await db.HealthInfo.get(data.id).catch(() => null);
    if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That note is no longer here.");

    await db.HealthInfo.update(data.id, { archived: true });
    await audit(base44, access, {
      action: "health.removed",
      resource_type: "health",
      resource_id: data.id,
      summary: "A health note was removed",
    });
    return { id: data.id };
  });
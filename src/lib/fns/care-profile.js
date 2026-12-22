import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember } from "@/lib/server/access.server";

// The care profile is the person themselves: how they like to be addressed,
// what they speak, what steadies them, and the practical shape of their day.
// It is read and written only here. A patient receives their own profile with
// the care team's private guidance removed, and `caregiver_notes` never leaves
// the care team — not to the patient's screen and not to the companion.
//
// It shares the `contacts` permission with the address and phone numbers: they
// are the same kind of trust, and every call re-checks it.

const LIST_LIMIT = 8;
const ITEM_LIMIT = 60;
const ADDRESS_LIMIT = 12;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const list = z.array(z.string().trim().min(1).max(ITEM_LIMIT)).max(LIST_LIMIT).optional();
const time = z.union([z.string().regex(TIME_RE), z.literal("")]).optional();

const ProfileInput = z.object({
  preferred_name: z.string().trim().min(1).max(60),
  full_name: z.string().trim().max(120).optional(),
  pronunciation: z.string().trim().max(80).optional(),
  birth_year: z.number().int().min(1900).max(2030).optional(),
  home_town: z.string().trim().max(120).optional(),
  languages: list,
  familiar_address: z.string().trim().max(60).optional(),
  communication_notes: z.string().trim().max(600).optional(),
  background: z.string().trim().max(1200).optional(),
  about: z.string().trim().max(1200).optional(),
  important_people: z.string().trim().max(800).optional(),
  familiar_places: list,
  interests: list,
  comforting_topics: list,
  preferred_routine: z.string().trim().max(600).optional(),
  wake_time: time,
  sleep_time: time,
  quiet_start: time,
  quiet_end: time,
  distress_triggers: z.string().trim().max(600).optional(),
  family_help_notes: z.string().trim().max(600).optional(),
  caregiver_notes: z.string().trim().max(1200).optional(),
});

const AddressInput = z.object({
  label: z.string().trim().min(1).max(60),
  address: z.string().trim().min(1).max(240),
  patient_visible: z.boolean().optional(),
  position: z.number().optional(),
});

const cleanList = (values) =>
  (values || [])
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .slice(0, LIST_LIMIT);

const shapeProfile = (row, isPatient) => ({
  preferred_name: row.preferred_name || "",
  full_name: row.full_name || "",
  pronunciation: row.pronunciation || "",
  birth_year: typeof row.birth_year === "number" ? row.birth_year : null,
  home_town: row.home_town || "",
  languages: Array.isArray(row.languages) ? row.languages : [],
  familiar_address: row.familiar_address || "",
  communication_notes: row.communication_notes || "",
  background: row.background || row.about || "",
  about: row.about || "",
  important_people: row.important_people || "",
  familiar_places: Array.isArray(row.familiar_places) ? row.familiar_places : [],
  interests: Array.isArray(row.interests) ? row.interests : [],
  comforting_topics: Array.isArray(row.comforting_topics) ? row.comforting_topics : [],
  preferred_routine: row.preferred_routine || "",
  wake_time: row.wake_time || "",
  sleep_time: row.sleep_time || "",
  quiet_start: row.quiet_start || "",
  quiet_end: row.quiet_end || "",
  // Guidance for the people around them, not for the person to read back.
  distress_triggers: isPatient ? "" : row.distress_triggers || "",
  family_help_notes: isPatient ? "" : row.family_help_notes || "",
  caregiver_notes: isPatient ? "" : row.caregiver_notes || "",
  reviewed_at: row.profile_reviewed_at || "",
  reviewed_by_name: row.profile_reviewed_by_name || "",
});

const REVIEW_STALE_MS = 180 * 24 * 60 * 60 * 1000;

/** A profile a caregiver has not looked at in six months is worth a nudge -
 * someone's interests, triggers or routine drift, and a stale note left
 * unquestioned is worse than no note at all. */
function isStale(reviewedAt) {
  if (!reviewedAt) return false;
  return Date.now() - new Date(reviewedAt).getTime() > REVIEW_STALE_MS;
}

const shapeAddress = (row) => ({
  id: row.id,
  label: row.label || "",
  address: row.address || "",
  patient_visible: row.patient_visible !== false,
  position: typeof row.position === "number" ? row.position : 0,
  reviewed_at: row.reviewed_at || "",
  reviewed_by_name: row.reviewed_by_name || "",
});

/** One read for the caregiver screen and the patient's own "About me" page. */
export const getCareProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "view")) return { allowed: false };

    const db = base44.asServiceRole.entities;
    const isPatient = access.role === "patient";
    const [profilePage, addressPage] = await Promise.all([
      db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 }),
      db.CareAddress.filter(
        { care_space_id: access.space.id, archived: { $ne: true } },
        { sort: "position", limit: ADDRESS_LIMIT },
      ),
    ]);

    const row = profilePage.items?.[0] || {};
    const addresses = (addressPage.items || [])
      .filter((item) => !isPatient || (item.patient_visible !== false && !!item.reviewed_at))
      .map(shapeAddress);

    return {
      allowed: true,
      is_patient: isPatient,
      can_edit: access.can("contacts", "edit"),
      has_profile: !!profilePage.items?.[0] && (!isPatient || !!row.profile_reviewed_at),
      needs_review: !isPatient && isStale(row.profile_reviewed_at),
      profile: shapeProfile(isPatient && !row.profile_reviewed_at ? {} : row, isPatient),
      home_address: isPatient && !row.address_reviewed_at ? "" : row.home_address || "",
      home_address_reviewed_at: row.address_reviewed_at || "",
      home_address_reviewed_by_name: row.address_reviewed_by_name || "",
      addresses,
    };
  });

/** Saving is the review: the profile only reaches the patient once confirmed. */
export const saveCareProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(ProfileInput)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "edit")) throw fail(403, "You do not have permission to change this profile.");

    const db = base44.asServiceRole.entities;
    const page = await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 });
    const existing = page.items?.[0];

    const fields = {
      preferred_name: data.preferred_name,
      full_name: data.full_name || "",
      pronunciation: data.pronunciation || "",
      birth_year: typeof data.birth_year === "number" ? data.birth_year : undefined,
      home_town: data.home_town || "",
      languages: cleanList(data.languages),
      familiar_address: data.familiar_address || "",
      communication_notes: data.communication_notes || "",
      background: data.background || "",
      about: data.about || "",
      important_people: data.important_people || "",
      familiar_places: cleanList(data.familiar_places),
      interests: cleanList(data.interests),
      comforting_topics: cleanList(data.comforting_topics),
      preferred_routine: data.preferred_routine || "",
      wake_time: data.wake_time || "",
      sleep_time: data.sleep_time || "",
      quiet_start: data.quiet_start || "",
      quiet_end: data.quiet_end || "",
      distress_triggers: data.distress_triggers || "",
      family_help_notes: data.family_help_notes || "",
      caregiver_notes: data.caregiver_notes || "",
      profile_reviewed_at: new Date().toISOString(),
      profile_reviewed_by_name: access.member.full_name || access.member.email || "",
    };

    if (!existing) {
      const created = await db.PatientProfile.create({ ...fields, care_space_id: access.space.id, daily_note: "" });
      await audit(base44, access, {
        action: "profile.created",
        resource_type: "profile",
        resource_id: created.id,
        summary: "The care profile was started",
      });
      return shapeProfile(created, false);
    }

    const updated = await db.PatientProfile.update(existing.id, fields);
    // Operational facts only — never the person's background or a private note.
    await audit(base44, access, {
      action: "profile.updated",
      resource_type: "profile",
      resource_id: existing.id,
      summary: "The care profile was checked and saved",
    });
    return shapeProfile(updated, false);
  });

export const saveCareAddress = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(AddressInput.extend({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const allowed = data.id ? access.can("contacts", "edit") : access.can("contacts", "create");
    if (!allowed) throw fail(403, "You do not have permission to change these addresses.");

    const db = base44.asServiceRole.entities;
    const fields = {
      label: data.label,
      address: data.address,
      patient_visible: data.patient_visible !== false,
      position: typeof data.position === "number" ? data.position : 0,
      reviewed_at: new Date().toISOString(),
      reviewed_by_name: access.member.full_name || access.member.email || "",
    };

    if (data.id) {
      const existing = await db.CareAddress.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That address is no longer here.");
      const updated = await db.CareAddress.update(data.id, fields);
      await audit(base44, access, {
        action: "profile.address_updated",
        resource_type: "address",
        resource_id: data.id,
        summary: "An address was checked and saved",
      });
      return shapeAddress(updated);
    }

    const created = await db.CareAddress.create({ ...fields, care_space_id: access.space.id, archived: false });
    await audit(base44, access, {
      action: "profile.address_created",
      resource_type: "address",
      resource_id: created.id,
      summary: "An address was added",
    });
    return shapeAddress(created);
  });

export const removeCareAddress = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "delete")) throw fail(403, "You do not have permission to remove this.");

    const db = base44.asServiceRole.entities;
    const existing = await db.CareAddress.get(data.id).catch(() => null);
    if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That address is no longer here.");

    await db.CareAddress.update(data.id, { archived: true });
    await audit(base44, access, {
      action: "profile.address_removed",
      resource_type: "address",
      resource_id: data.id,
      summary: "An address was removed",
    });
    return { id: data.id };
  });
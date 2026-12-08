import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember } from "@/lib/server/access.server";

// The home address and the phone numbers are the most sensitive thing Demean
// stores: they say where a person lives and how to reach them. They are read
// and written only through this module, every call re-checks the `contacts`
// permission, and no value ever goes into an audit summary.

const CONTACT_LIMIT = 24;
const PHONE_RE = /^[0-9+()\-\s]{3,32}$/;

const ContactInput = z.object({
  name: z.string().trim().min(1).max(80),
  relation: z.string().trim().max(40).optional(),
  phone: z.string().trim().min(3).max(32),
  authority: z.enum(["family", "friend", "clinician", "emergency", "other"]).optional(),
  note: z.string().trim().max(160).optional(),
  patient_visible: z.boolean().optional(),
  position: z.number().optional(),
});

const shape = (row) => ({
  id: row.id,
  name: row.name || "",
  relation: row.relation || "",
  phone: row.phone || "",
  authority: row.authority || "family",
  note: row.note || "",
  patient_visible: row.patient_visible !== false,
  position: typeof row.position === "number" ? row.position : 0,
  reviewed_at: row.reviewed_at || "",
  reviewed_by_name: row.reviewed_by_name || "",
});

const checkPhone = (phone) => {
  if (!PHONE_RE.test(phone)) throw fail(400, "That does not look like a phone number.");
  return phone;
};

/**
 * One read for both screens. A patient only ever receives what a caregiver has
 * marked visible, and an address that has not been reviewed is withheld — an
 * unreviewed draft is never spoken to the person it is about.
 */
export const getHelpAndContacts = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "view")) throw fail(403, "You do not have permission to see these details.");

    const db = base44.asServiceRole.entities;
    const [profilePage, contactPage, addressPage] = await Promise.all([
      db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 }),
      db.TrustedContact.filter(
        { care_space_id: access.space.id, archived: { $ne: true } },
        { sort: "position", limit: CONTACT_LIMIT },
      ),
      db.CareAddress.filter(
        { care_space_id: access.space.id, archived: { $ne: true } },
        { sort: "position", limit: 12 },
      ),
    ]);

    const profile = profilePage.items?.[0] || {};
    const isPatient = access.role === "patient";
    const reviewed = !!profile.address_reviewed_at;

    return {
      is_patient: isPatient,
      can_edit: access.can("contacts", "edit"),
      can_create: access.can("contacts", "create"),
      can_delete: access.can("contacts", "delete"),
      home_address: isPatient && !reviewed ? "" : profile.home_address || "",
      address_reviewed_at: profile.address_reviewed_at || "",
      address_reviewed_by_name: profile.address_reviewed_by_name || "",
      contacts: (contactPage.items || [])
        .filter((contact) => !isPatient || contact.patient_visible !== false)
        .map(shape),
      // A patient sees only an address a caregiver checked and marked visible.
      other_addresses: (addressPage.items || [])
        .filter((item) => !isPatient || (item.patient_visible !== false && !!item.reviewed_at))
        .map((item) => ({
          id: item.id,
          label: item.label || "",
          address: item.address || "",
          reviewed_at: item.reviewed_at || "",
        })),
    };
  });

export const saveHomeAddress = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ home_address: z.string().trim().max(240) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "edit")) throw fail(403, "You do not have permission to change this.");

    const db = base44.asServiceRole.entities;
    const page = await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 });
    const profile = page.items?.[0];
    if (!profile) throw fail(400, "There is no patient profile yet.");

    const cleared = !data.home_address;
    const patch = {
      home_address: data.home_address,
      address_reviewed_at: cleared ? "" : new Date().toISOString(),
      address_reviewed_by_name: cleared ? "" : access.member.full_name || access.member.email || "",
    };
    await db.PatientProfile.update(profile.id, patch);

    await audit(base44, access, {
      action: cleared ? "contacts.address_cleared" : "contacts.address_reviewed",
      resource_type: "profile",
      resource_id: profile.id,
      summary: cleared ? "Home address removed" : "Home address checked and saved",
    });

    return patch;
  });

export const saveContact = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(ContactInput.extend({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const allowed = data.id ? access.can("contacts", "edit") : access.can("contacts", "create");
    if (!allowed) throw fail(403, "You do not have permission to change these details.");

    checkPhone(data.phone);

    const db = base44.asServiceRole.entities;
    const fields = {
      name: data.name,
      relation: data.relation || "",
      phone: data.phone,
      authority: data.authority || "family",
      note: data.note || "",
      patient_visible: data.patient_visible !== false,
      position: typeof data.position === "number" ? data.position : 0,
      reviewed_at: new Date().toISOString(),
      reviewed_by_name: access.member.full_name || access.member.email || "",
    };

    if (data.id) {
      // The record must belong to this care space; an id from anywhere else is
      // treated as missing rather than edited.
      const existing = await db.TrustedContact.get(data.id).catch(() => null);
      if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That contact is no longer here.");
      const updated = await db.TrustedContact.update(data.id, fields);
      await audit(base44, access, {
        action: "contacts.updated",
        resource_type: "contact",
        resource_id: data.id,
        summary: `Updated the contact for ${fields.name}`,
      });
      return shape(updated);
    }

    const created = await db.TrustedContact.create({ ...fields, care_space_id: access.space.id, archived: false });
    await audit(base44, access, {
      action: "contacts.created",
      resource_type: "contact",
      resource_id: created.id,
      summary: `Added the contact for ${fields.name}`,
    });
    return shape(created);
  });

export const removeContact = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("contacts", "delete")) throw fail(403, "You do not have permission to remove this.");

    const db = base44.asServiceRole.entities;
    const existing = await db.TrustedContact.get(data.id).catch(() => null);
    if (!existing || existing.care_space_id !== access.space.id) throw fail(404, "That contact is no longer here.");

    await db.TrustedContact.update(data.id, { archived: true });
    await audit(base44, access, {
      action: "contacts.removed",
      resource_type: "contact",
      resource_id: data.id,
      summary: `Removed the contact for ${existing.name || "someone"}`,
    });
    return { id: data.id };
  });
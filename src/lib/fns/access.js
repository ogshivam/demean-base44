import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  CONTRIBUTOR_GRANTS,
  MAX_OWNED_SPACES,
  RESOURCES,
  canOpenCaregiverDashboard,
  canOwnAnotherSpace,
  sanitizeGrants,
} from "@/lib/permissions";
import {
  audit,
  fail,
  inviteToApp,
  loadAccess,
  notifyMembers,
  requireActiveMember,
  requireMember,
  requireOwner,
  signFiles,
} from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { randomToken, sha256Hex } from "@/lib/server/tokens.server";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const safeUser = (user) => ({
  id: user.id,
  email: user.email || "",
  full_name: user.full_name || "",
  role: user.role || "user",
});

/**
 * Everything the shell needs to know about the signed-in person: who they are,
 * which care space they belong to and exactly which actions are permitted.
 */
export const getBootstrap = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const user = context.user;
    const access = await loadAccess(base44, user);
    if (!access) return { user: safeUser(user), membership: null };

    const db = base44.asServiceRole.entities;
    const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }))[0] || null;

    // A person may belong to more than one care space. The switcher only shows
    // spaces they are still an active member of.
    let spaces = [];
    if (access.memberships.length > 1) {
      const ids = access.memberships.map((member) => member.care_space_id);
      const [spaceRows, profilePage] = await Promise.all([
        Promise.all(ids.map((id) => db.CareSpace.get(id).catch(() => null))),
        db.PatientProfile.filter({ care_space_id: { $in: ids } }, { limit: 20 }),
      ]);
      const byId = new Map(spaceRows.filter(Boolean).map((space) => [space.id, space]));
      const profiles = new Map((profilePage.items || []).map((item) => [item.care_space_id, item]));
      spaces = access.memberships
        .filter((member) => byId.has(member.care_space_id))
        .map((member) => ({
          id: member.care_space_id,
          name: byId.get(member.care_space_id).name || "Care space",
          role: member.role,
          patient_name: profiles.get(member.care_space_id)?.preferred_name || "",
          active: member.care_space_id === access.space.id,
        }));
    }

    const permissions = {};
    Object.keys(RESOURCES).forEach((resource) => {
      permissions[resource] = Object.keys(RESOURCES[resource].actions).filter((action) =>
        access.can(resource, action),
      );
    });

    return {
      user: safeUser(user),
      spaces,
      membership: {
        id: access.member.id,
        role: access.role,
        care_space_id: access.space.id,
        space: {
          id: access.space.id,
          name: access.space.name || "Care space",
          timezone: access.space.timezone || "UTC",
          // The patient's own email address is theirs, and a contributor
          // invited to share one story has no reason to hold it.
          patient_email: access.can("contacts", "view") ? access.space.patient_email || "" : "",
        },
        // Every other read of these fields gates on the same permission
        // (contacts.js, care-profile.js, today.js); this one did not, so a
        // contributor and a caregiver refused the contacts grant both received
        // the patient's full name, home town, birth year, the family's notes
        // about them and today's private note.
        //
        // The preferred name stays either way: the care space is named after
        // them, so the screen already says it, and withholding it here only
        // breaks the heading without protecting anything.
        patient: profile
          ? {
              preferred_name: profile.preferred_name || "",
              ...(access.can("contacts", "view")
                ? {
                    full_name: profile.full_name || "",
                    home_town: profile.home_town || "",
                    birth_year: profile.birth_year || null,
                    about: profile.about || "",
                    daily_note: profile.daily_note || "",
                  }
                : {}),
            }
          : null,
        grants: access.grants,
        permissions,
      },
    };
  });

export const createCareSpace = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      space_name: z.string().min(1).max(80),
      preferred_name: z.string().min(1).max(60),
      full_name: z.string().max(120).optional(),
      birth_year: z.number().int().min(1900).max(2030).optional(),
      home_town: z.string().max(120).optional(),
      about: z.string().max(2000).optional(),
      timezone: z.string().max(60),
      patient_email: z.string().max(160).optional(),
      confirmed_authority: z.boolean(),
      // Set only by "Set up another care space". Without it this stays what it
      // always was: idempotent for someone who already has a care space, so a
      // double submit of first-time onboarding cannot create two.
      additional: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    if (!data.confirmed_authority) {
      throw fail(400, "Please confirm you are authorised to create this care space.");
    }
    const base44 = context.getBase44();
    const user = context.user;
    const db = base44.asServiceRole.entities;

    const existing = await loadAccess(base44, user);
    if (existing && !data.additional) return { care_space_id: existing.space.id, existing: true };
    if (existing && !canOwnAnotherSpace(existing.memberships)) {
      throw fail(400, `One account can own up to ${MAX_OWNED_SPACES} care spaces.`);
    }

    const space = await db.CareSpace.create({
      name: data.space_name,
      timezone: data.timezone || "UTC",
      status: "active",
      created_by_name: user.full_name || user.email || "",
    });

    await db.PatientProfile.create({
      care_space_id: space.id,
      preferred_name: data.preferred_name,
      full_name: data.full_name || data.preferred_name,
      birth_year: data.birth_year,
      home_town: data.home_town || "",
      about: data.about || "",
      daily_note: "",
    });

    const member = await db.Member.create({
      care_space_id: space.id,
      user_id: user.id,
      email: (user.email || "").toLowerCase(),
      full_name: user.full_name || user.email || "",
      role: "owner",
      status: "active",
      joined_at: new Date().toISOString(),
    });

    await db.ConsentRecord.create({
      care_space_id: space.id,
      subject_name: data.full_name || data.preferred_name,
      consented_by_user_id: user.id,
      consented_by_name: user.full_name || user.email || "",
      capacity: "family_representative",
      scope: "Creating and managing this care space",
      granted: true,
      recorded_at: new Date().toISOString(),
      note: "Confirmed authority at care space creation.",
    });

    const patientEmail = (data.patient_email || "").trim().toLowerCase();
    if (patientEmail && EMAIL_RE.test(patientEmail) && patientEmail !== (user.email || "").toLowerCase()) {
      await db.Member.create({
        care_space_id: space.id,
        user_id: "",
        email: patientEmail,
        full_name: data.full_name || data.preferred_name,
        role: "patient",
        status: "pending",
        joined_at: "",
      });
      await db.CareSpace.update(space.id, { patient_email: patientEmail });
      await inviteToApp(base44, patientEmail);
    }

    await audit(
      base44,
      { space, member, role: "owner" },
      {
        action: "care_space.created",
        resource_type: "care_space",
        resource_id: space.id,
        summary: `Care space created for ${data.preferred_name}`,
      },
    );

    // A second care space is only useful if it is the one that opens next;
    // otherwise the account stays on its previous selection and the new space
    // looks as though it was never made.
    if (existing) await base44.auth.updateMe({ active_care_space_id: space.id });

    return { care_space_id: space.id, existing: false };
  });

export const updateCareSpace = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(1).max(80),
      timezone: z.string().max(60),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    await base44.asServiceRole.entities.CareSpace.update(access.space.id, {
      name: data.name,
      timezone: data.timezone,
    });
    await audit(base44, access, {
      action: "care_space.updated",
      resource_type: "care_space",
      resource_id: access.space.id,
      summary: "Care space details updated",
    });
    return { ok: true };
  });

export const updatePatientProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      preferred_name: z.string().min(1).max(60),
      full_name: z.string().max(120).optional(),
      birth_year: z.number().int().min(1900).max(2030).optional(),
      home_town: z.string().max(120).optional(),
      about: z.string().max(2000).optional(),
      daily_note: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }))[0];
    const payload = {
      preferred_name: data.preferred_name,
      full_name: data.full_name || data.preferred_name,
      birth_year: data.birth_year,
      home_town: data.home_town || "",
      about: data.about || "",
      daily_note: data.daily_note || "",
    };
    if (profile) await db.PatientProfile.update(profile.id, payload);
    else await db.PatientProfile.create({ care_space_id: access.space.id, ...payload });

    await audit(base44, access, {
      action: "patient_profile.updated",
      resource_type: "patient_profile",
      resource_id: profile?.id || "",
      summary: "Patient details updated",
    });
    return { ok: true };
  });

export const setPatientLogin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().min(3).max(160) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const email = data.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw fail(400, "Please enter a valid email address.");

    const existingSeat = (await db.Member.filter({ care_space_id: access.space.id, role: "patient" }))[0];
    if (existingSeat) {
      await db.Member.update(existingSeat.id, { email, full_name: existingSeat.full_name });
    } else {
      const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }))[0];
      await db.Member.create({
        care_space_id: access.space.id,
        user_id: "",
        email,
        full_name: profile?.full_name || profile?.preferred_name || "Patient",
        role: "patient",
        status: "pending",
        joined_at: "",
      });
    }
    await db.CareSpace.update(access.space.id, { patient_email: email });
    await inviteToApp(base44, email);

    await audit(base44, access, {
      action: "patient_login.configured",
      resource_type: "member",
      resource_id: existingSeat?.id || "",
      summary: `Patient sign-in configured for ${email}`,
    });
    return { ok: true };
  });

/** Names and roles only — what the patient's "My people" screen may show. */
export const listCircle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    // The patient is not part of their own circle, so the read says so: the
    // rows that would be thrown away never cross the network.
    const people = await base44.asServiceRole.entities.Member.filter({
      care_space_id: access.space.id,
      status: "active",
      role: { $ne: "patient" },
    });
    const photos = await signFiles(
      base44,
      people.filter((member) => member.photo_file_uri).map((member) => ({ key: member.id, uri: member.photo_file_uri })),
    );
    const voices = await signFiles(
      base44,
      people.filter((member) => member.voice_file_uri).map((member) => ({ key: member.id, uri: member.voice_file_uri })),
    );
    // Only memories the patient may see count towards "memories together".
    const memoryPage = await base44.asServiceRole.entities.Memory.filter(
      { care_space_id: access.space.id, archived: { $ne: true }, visibility: { $ne: "caregiver" } },
      { limit: 300 },
    );
    const memories = memoryPage.items || [];

    return people.map((member) => {
      const name = (member.full_name || "").trim().toLowerCase();
      const together = name
        ? memories.filter((memory) =>
            (memory.people || []).some((person) => String(person).trim().toLowerCase().includes(name)),
          ).length
        : 0;
      return {
        id: member.id,
        full_name: member.full_name || "Family member",
        relation: member.relation || "",
        role: member.role,
        // An address is shown to the people who run the care space, nobody
        // else. It used to be blanked for the patient alone, which left a
        // contributor - an outside family member whose whole role is
        // submitting one story - holding every caregiver's email address.
        email: canOpenCaregiverDashboard(access.role) ? member.email || "" : "",
        photo_url: photos[member.id] || "",
        voice_url: voices[member.id] || "",
        memory_count: together,
      };
    });
  });

export const listMembers = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "invitations", "view");
    const db = base44.asServiceRole.entities;
    const members = await db.Member.filter({ care_space_id: access.space.id, status: { $ne: "revoked" } }, { sort: "created_date", limit: 100 });
    const grants = await db.PermissionGrant.filter({ care_space_id: access.space.id, archived: { $ne: true } });
    const rows = members.items || [];
    const photos = await signFiles(
      base44,
      rows.filter((member) => member.photo_file_uri).map((member) => ({ key: member.id, uri: member.photo_file_uri })),
    );
    const voices = await signFiles(
      base44,
      rows.filter((member) => member.voice_file_uri).map((member) => ({ key: member.id, uri: member.voice_file_uri })),
    );
    return {
      isOwner: access.role === "owner",
      members: rows.map((member) => ({
        id: member.id,
        full_name: member.full_name || member.email || "Member",
        email: member.email || "",
        relation: member.relation || "",
        role: member.role,
        status: member.status,
        joined_at: member.joined_at || "",
        photo_url: photos[member.id] || "",
        voice_url: voices[member.id] || "",
        grants: grants
          .filter((grant) => grant.member_id === member.id)
          .map((grant) => ({ resource_type: grant.resource_type, allowed_actions: grant.allowed_actions || [] })),
      })),
    };
  });

/**
 * A face for someone in the circle, so the patient recognises them without
 * reading a name. Only the owner may set one, and the file stays private.
 */
export const setMemberPhoto = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ member_id: z.string().min(1).max(80), file_uri: z.string().max(800).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const member = await db.Member.get(data.member_id).catch(() => null);
    if (!member || member.care_space_id !== access.space.id) throw fail(404, "That person is not in this care space.");
    if (member.role === "patient") throw fail(400, "The patient's own photograph belongs in the patient profile.");

    await db.Member.update(member.id, { photo_file_uri: data.file_uri || "" });

    await audit(base44, access, {
      action: data.file_uri ? "member.photo_set" : "member.photo_removed",
      resource_type: "member",
      resource_id: member.id,
      summary: data.file_uri
        ? `A photograph was added for ${member.full_name || member.email}`
        : `The photograph for ${member.full_name || member.email} was removed`,
    });
    return { ok: true };
  });

/**
 * A voice cue for someone in the circle — the way a relative actually says their
 * name. Owner only; the recording stays in private storage.
 */
export const setMemberVoice = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ member_id: z.string().min(1).max(80), file_uri: z.string().max(800).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const member = await db.Member.get(data.member_id).catch(() => null);
    if (!member || member.care_space_id !== access.space.id) throw fail(404, "That person is not in this care space.");
    if (member.role === "patient") throw fail(400, "The patient's own voice belongs in their recordings, not here.");

    await db.Member.update(member.id, { voice_file_uri: data.file_uri || "" });

    await audit(base44, access, {
      action: data.file_uri ? "member.voice_set" : "member.voice_removed",
      resource_type: "member",
      resource_id: member.id,
      summary: data.file_uri
        ? `A voice note was added for ${member.full_name || member.email}`
        : `The voice note for ${member.full_name || member.email} was removed`,
    });
    return { ok: true };
  });

export const updateMemberGrants = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      member_id: z.string().min(1).max(80),
      grants: z
        .array(
          z.object({
            resource_type: z.string().max(40),
            allowed_actions: z.array(z.string().max(40)).max(8),
          }),
        )
        .max(12),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const member = await db.Member.get(data.member_id).catch(() => null);
    if (!member || member.care_space_id !== access.space.id) throw fail(404, "That person is not in this care space.");
    if (member.role === "owner") throw fail(400, "The owner's access cannot be changed.");

    const grants = sanitizeGrants(data.grants);
    // Grants are archived, never deleted: the history of who could do what stays.
    await db.PermissionGrant.updateMany(
      { member_id: member.id, archived: { $ne: true } },
      { $set: { archived: true, archived_at: new Date().toISOString() } },
    );
    if (grants.length) {
      await db.PermissionGrant.bulkCreate(
        grants.map((grant) => ({
          care_space_id: access.space.id,
          member_id: member.id,
          user_id: member.user_id || "",
          resource_type: grant.resource_type,
          allowed_actions: grant.allowed_actions,
        })),
      );
    }

    await audit(base44, access, {
      action: "permissions.updated",
      resource_type: "member",
      resource_id: member.id,
      summary: `Access changed for ${member.full_name || member.email}`,
    });
    return { ok: true };
  });

export const revokeMember = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ member_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;
    const member = await db.Member.get(data.member_id).catch(() => null);
    if (!member || member.care_space_id !== access.space.id) throw fail(404, "That person is not in this care space.");
    if (member.role === "owner") throw fail(400, "The owner cannot remove their own access.");
    if (member.user_id === access.member.user_id) throw fail(400, "You cannot remove your own access.");

    await db.Member.update(member.id, { status: "revoked" });
    // Grants are archived, never deleted: the history of who could do what stays.
    await db.PermissionGrant.updateMany(
      { member_id: member.id, archived: { $ne: true } },
      { $set: { archived: true, archived_at: new Date().toISOString() } },
    );
    if (member.user_id) {
      await db.Notification.create({
        care_space_id: access.space.id,
        user_id: member.user_id,
        title: "Access removed",
        body: `Your access to ${access.space.name} was removed.`,
        kind: "access_revoked",
        read: false,
      });
    }

    await audit(base44, access, {
      action: "member.revoked",
      resource_type: "member",
      resource_id: member.id,
      summary: `Access revoked for ${member.full_name || member.email}`,
    });
    return { ok: true };
  });

/** A caregiver leaving on their own — never available to the owner. */
export const leaveCareSpace = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (access.role === "owner") throw fail(400, "The owner cannot leave their own care space.");
    const db = base44.asServiceRole.entities;
    await db.Member.update(access.member.id, { status: "revoked" });
    await db.PermissionGrant.updateMany(
      { member_id: access.member.id, archived: { $ne: true } },
      { $set: { archived: true, archived_at: new Date().toISOString() } },
    );
    await audit(base44, access, {
      action: "member.left",
      resource_type: "member",
      resource_id: access.member.id,
      summary: `${access.member.full_name || access.member.email} left the care space`,
    });
    return { ok: true };
  });

export const listInvitations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "invitations", "view");
    const invitations = await base44.asServiceRole.entities.Invitation.filter(
      { care_space_id: access.space.id },
      { sort: "-created_date", limit: 50 },
    );
    return (invitations.items || []).map((invitation) => ({
      id: invitation.id,
      email: invitation.email,
      status: invitation.status || "pending",
      grants: invitation.grants || [],
      role: invitation.role || "caregiver",
      invited_by_name: invitation.invited_by_name || "",
      expires_at: invitation.expires_at || "",
      created_date: invitation.created_date,
      can_revoke: access.can("invitations", "revoke"),
    }));
  });

export const createInvitation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      email: z.string().min(3).max(160),
      role: z.enum(["caregiver", "contributor"]).optional(),
      grants: z
        .array(
          z.object({
            resource_type: z.string().max(40),
            allowed_actions: z.array(z.string().max(40)).max(8),
          }),
        )
        .max(12),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "invitations", "create");
    const db = base44.asServiceRole.entities;
    const email = data.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw fail(400, "Please enter a valid email address.");
    if (email === (access.member.email || "").toLowerCase()) throw fail(400, "You already have access.");

    const alreadyMember = await db.Member.filter({ care_space_id: access.space.id, email, status: "active" });
    if (alreadyMember.length) throw fail(400, "That person already has access to this care space.");

    const token = randomToken();
    const token_hash = await sha256Hex(token);
    const expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const role = data.role === "contributor" ? "contributor" : "caregiver";
    // A contributor's access comes from their role alone, never from the grant editor.
    const grants = role === "contributor" ? CONTRIBUTOR_GRANTS : sanitizeGrants(data.grants);
    if (grants.some((grant) => grant.allowed_actions.some((action) => !access.can(grant.resource_type, action)))) {
      throw fail(403, "You cannot invite someone with permissions you do not have.");
    }

    await db.Invitation.create({
      care_space_id: access.space.id,
      email,
      token_hash,
      role,
      grants,
      invited_by_name: access.member.full_name || access.member.email || "",
      expires_at,
      status: "pending",
    });

    await inviteToApp(base44, email);

    // An invitation is an event, not a schedule: the person hears about it as
    // soon as it is sent. Nothing about the care space or the patient is in the
    // message, and the invite link itself is never carried in a notification.
    const known = await db.User.list().catch(() => []);
    const invitee = (known || []).find((row) => String(row.email || "").toLowerCase() === email);
    if (invitee?.id) {
      await notifyPerson(base44, {
        careSpaceId: access.space.id,
        timeZone: access.space.timezone || "UTC",
        userId: invitee.id,
        kind: "invitation",
        title: "You have an invitation on Demean",
        body: `${access.member.full_name || "Someone"} invited you to a care space. Open Demean to accept it.`,
        url: "/accept-invitation",
        relatedId: email,
      });
    }

    await audit(base44, access, {
      action: "invitation.created",
      resource_type: "invitation",
      resource_id: email,
      summary: `Invitation sent to ${email} as a ${role}`,
    });

    return { token, expires_at, email };
  });

export const revokeInvitation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ invitation_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "invitations", "revoke");
    const db = base44.asServiceRole.entities;
    const invitation = await db.Invitation.get(data.invitation_id).catch(() => null);
    if (!invitation || invitation.care_space_id !== access.space.id) throw fail(404, "Invitation not found.");
    await db.Invitation.update(invitation.id, { status: "revoked", revoked_at: new Date().toISOString() });
    await audit(base44, access, {
      action: "invitation.revoked",
      resource_type: "invitation",
      resource_id: invitation.id,
      summary: `Invitation for ${invitation.email} revoked`,
    });
    return { ok: true };
  });

/**
 * Accepting an invitation. The token is single-use, bound to the invitee's
 * email and expires after seven days; only its hash is ever stored.
 */
export const acceptInvitation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ token: z.string().min(16).max(200) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const user = context.user;
    const db = base44.asServiceRole.entities;

    const token_hash = await sha256Hex(data.token);
    const invitation = (await db.Invitation.filter({ token_hash }))[0];
    if (!invitation) throw fail(404, "This invitation link is not valid.");
    if (invitation.status !== "pending") throw fail(400, "This invitation has already been used or cancelled.");
    if (invitation.expires_at && new Date(invitation.expires_at).getTime() < Date.now()) {
      await db.Invitation.update(invitation.id, { status: "expired" });
      throw fail(400, "This invitation has expired. Please ask for a new one.");
    }
    if ((invitation.email || "").toLowerCase() !== (user.email || "").toLowerCase()) {
      throw fail(403, "This invitation was sent to a different email address.");
    }

    const space = await db.CareSpace.get(invitation.care_space_id).catch(() => null);
    if (!space) throw fail(404, "That care space no longer exists.");

    const existing = await db.Member.filter({
      care_space_id: space.id,
      user_id: user.id,
      status: "active",
    });
    if (existing.length) return { care_space_id: space.id, already: true };

    // Single-use: the first acceptance stamps the record, and only that writer wins.
    const stamp = new Date().toISOString();
    await db.Invitation.update(invitation.id, { status: "accepted", accepted_at: stamp });
    const confirmed = await db.Invitation.get(invitation.id);
    if (confirmed?.accepted_at !== stamp) throw fail(409, "This invitation was just used.");

    const role = invitation.role === "contributor" ? "contributor" : "caregiver";
    const member = await db.Member.create({
      care_space_id: space.id,
      user_id: user.id,
      email: (user.email || "").toLowerCase(),
      full_name: user.full_name || user.email || "",
      role,
      status: "active",
      invited_by_id: "",
      joined_at: stamp,
    });

    const grants = sanitizeGrants(invitation.grants || []);
    if (grants.length) {
      await db.PermissionGrant.bulkCreate(
        grants.map((grant) => ({
          care_space_id: space.id,
          member_id: member.id,
          user_id: user.id,
          resource_type: grant.resource_type,
          allowed_actions: grant.allowed_actions,
        })),
      );
    }

    const access = { space, member, role, can: () => false };
    await audit(base44, access, {
      action: "invitation.accepted",
      resource_type: "member",
      resource_id: member.id,
      summary: `${member.full_name} joined the care space`,
    });
    await notifyMembers(base44, { space, member, role: "owner" }, {
      resource: "invitations",
      action: "view",
      title: "Someone new joined",
      body: `${member.full_name} accepted your invitation to ${space.name}.`,
      kind: "invitation_accepted",
      related_id: member.id,
    });

    return { care_space_id: space.id, already: false, role };
  });

export const listConsent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "consent", "view");
    const records = await base44.asServiceRole.entities.ConsentRecord.filter(
      { care_space_id: access.space.id },
      { sort: "-created_date", limit: 50 },
    );
    // The stored history keeps every event. What the screen shows is the current
    // state, derived from those events rather than written over them.
    const rows = records.items || [];
    const withdrawals = new Map();
    rows.forEach((row) => {
      if (row.supersedes_id) withdrawals.set(row.supersedes_id, row);
    });
    const current = rows
      .filter((row) => !row.supersedes_id)
      .map((row) => {
        const withdrawal = withdrawals.get(row.id);
        return withdrawal
          ? { ...row, granted: false, withdrawn_at: withdrawal.recorded_at || withdrawal.created_date }
          : row;
      });

    return {
      can_manage: access.can("consent", "manage"),
      records: current,
    };
  });

export const recordConsent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      subject_name: z.string().min(1).max(120),
      capacity: z.enum(["self", "family_representative", "attorney", "other"]),
      scope: z.string().min(1).max(300),
      note: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "consent", "manage");
    const record = await base44.asServiceRole.entities.ConsentRecord.create({
      care_space_id: access.space.id,
      subject_name: data.subject_name,
      consented_by_user_id: access.member.user_id,
      consented_by_name: access.member.full_name || access.member.email || "",
      capacity: data.capacity,
      scope: data.scope,
      note: data.note || "",
      granted: true,
      recorded_at: new Date().toISOString(),
    });
    await audit(base44, access, {
      action: "consent.recorded",
      resource_type: "consent",
      resource_id: record.id,
      summary: `Consent recorded (${data.capacity})`,
    });
    return { id: record.id };
  });

export const withdrawConsent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ consent_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "consent", "manage");
    const db = base44.asServiceRole.entities;
    const record = await db.ConsentRecord.get(data.consent_id).catch(() => null);
    if (!record || record.care_space_id !== access.space.id) throw fail(404, "Consent record not found.");
    if (record.granted === false) throw fail(400, "That consent has already been withdrawn.");

    // Withdrawal is its own historical event. The original consent is never
    // edited, so what was granted, by whom and when stays intact.
    const withdrawal = await db.ConsentRecord.create({
      care_space_id: access.space.id,
      subject_name: record.subject_name,
      consented_by_user_id: access.member.user_id,
      consented_by_name: access.member.full_name || access.member.email || "",
      capacity: record.capacity,
      scope: record.scope,
      note: "",
      granted: false,
      recorded_at: new Date().toISOString(),
      withdrawn_at: new Date().toISOString(),
      supersedes_id: record.id,
    });
    await audit(base44, access, {
      action: "consent.withdrawn",
      resource_type: "consent",
      resource_id: record.id,
      summary: `Consent withdrawn (${record.capacity}); withdrawal recorded as ${withdrawal.id}`,
    });
    return { ok: true };
  });

export const listAudit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ limit: z.number().int().min(1).max(200).optional() }).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const canAudit = access.can("audit", "view");
    const canActivity = access.can("activity", "view");
    if (!canAudit && !canActivity) throw fail(403, "You do not have permission to view activity.");

    const page = await base44.asServiceRole.entities.AuditLog.filter(
      { care_space_id: access.space.id },
      { sort: "-created_date", limit: Math.min(data?.limit || (canAudit ? 150 : 25), canAudit ? 200 : 25) },
    );
    return {
      can_view_audit: canAudit,
      entries: (page.items || []).map((entry) => ({
        id: entry.id,
        actor_email: entry.actor_email || "",
        actor_role: entry.actor_role || "",
        action: entry.action || "",
        resource_type: entry.resource_type || "",
        resource_id: entry.resource_id || "",
        summary: entry.summary || "",
        created_date: entry.created_date,
      })),
    };
  });

/** Signed URLs for private photographs, minted only for assets in the caller's space. */
export const getMediaUrls = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ asset_ids: z.array(z.string().max(80)).max(30) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    if (!data.asset_ids.length) return {};
    const db = base44.asServiceRole.entities;
    const candidates = await db.MemoryAsset.filter({
      id: { $in: data.asset_ids },
      care_space_id: access.space.id,
      archived: { $ne: true },
    });
    const parentIds = [...new Set(candidates.map((asset) => asset.memory_id).filter(Boolean))];
    if (!parentIds.length) return {};
    const parents = await db.Memory.filter({
      id: { $in: parentIds },
      care_space_id: access.space.id,
      archived: { $ne: true },
      ...(access.role === "patient" ? { visibility: { $ne: "caregiver" } } : {}),
    });
    const visibleParents = new Set(parents.map((memory) => memory.id));
    const assets = candidates.filter((asset) => visibleParents.has(asset.memory_id));
    if (!assets.length) return {};

    // Opening one photograph is recorded; loading a whole gallery is not, so the
    // audit trail stays readable rather than flooding with every grid render.
    if (data.asset_ids.length === 1) {
      await audit(base44, access, {
        action: "media.accessed",
        resource_type: "memory_asset",
        resource_id: assets[0].id,
        summary:
          assets[0].kind === "audio" ? "A private recording was opened" : "A private photograph was opened",
      });
    }

    return signFiles(
      base44,
      assets.filter((asset) => asset.file_uri).map((asset) => ({ key: asset.id, uri: asset.file_uri })),
    );
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ notification_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const notification = await base44.asServiceRole.entities.Notification.get(data.notification_id).catch(() => null);
    if (!notification || notification.user_id !== context.user.id) throw fail(404, "Notification not found.");
    await base44.asServiceRole.entities.Notification.update(notification.id, { read: true });
    return { ok: true };
  });

/**
 * Switching is a server decision, not a client one: the requested care space is
 * only accepted while the caller is still an active member of it. Every later
 * request resolves through the same membership check, so a revoked membership
 * stops working on the very next call.
 */
export const switchCareSpace = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ care_space_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;
    const page = await db.Member.filter(
      { user_id: context.user.id, care_space_id: data.care_space_id, status: "active" },
      { limit: 1 },
    );
    const member = page.items?.[0];
    if (!member) throw fail(403, "You are not a member of that care space.");

    await base44.auth.updateMe({ active_care_space_id: member.care_space_id });

    // A switch is only real if the account stored it. Reading it back turns a
    // silent no-op into a visible error, so nobody is left looking at the care
    // space they did not choose.
    const confirmed = await base44.auth.me().catch(() => null);
    if (String(confirmed?.active_care_space_id || "") !== member.care_space_id) {
      throw fail(400, "This care space could not be saved as your current one. Please try again.");
    }

    await db.AuditLog.create({
      care_space_id: member.care_space_id,
      actor_user_id: context.user.id,
      actor_email: context.user.email || "",
      actor_role: member.role,
      action: "care_space.opened",
      resource_type: "care_space",
      resource_id: member.care_space_id,
      summary: "Opened this care space",
    });
    return { ok: true, care_space_id: member.care_space_id };
  });

/** Who can do what now, and who could do what before. Grants are never deleted. */
export const listGrantHistory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireOwner(base44, context.user);
    const db = base44.asServiceRole.entities;

    const [grantsPage, membersPage] = await Promise.all([
      db.PermissionGrant.filter({ care_space_id: access.space.id }, { sort: "-created_date", limit: 400 }),
      db.Member.filter({ care_space_id: access.space.id }, { limit: 50 }),
    ]);

    const people = new Map(
      (membersPage.items || []).map((member) => [
        member.id,
        { name: member.full_name || member.email || "", status: member.status || "active", role: member.role },
      ]),
    );

    const rows = (grantsPage.items || []).map((grant) => {
      const person = people.get(grant.member_id);
      return {
        id: grant.id,
        member_name: person?.name || "Former member",
        member_status: person?.status || "removed",
        member_role: person?.role || "",
        resource_type: grant.resource_type,
        allowed_actions: grant.allowed_actions || [],
        archived: grant.archived === true,
        archived_at: grant.archived_at || "",
        created_date: grant.created_date || "",
      };
    });

    return {
      current: rows.filter((row) => !row.archived),
      history: rows.filter((row) => row.archived),
    };
  });
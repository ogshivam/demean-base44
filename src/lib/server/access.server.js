import { canDo } from "@/lib/permissions";
import { withRateLimitRetry } from "@/lib/rateLimit";
import { isAppStorageUrl } from "@/lib/server/storage.server";

/** A typed error the client can show as a calm sentence. */
export function fail(status, message) {
  return Object.assign(new Error(message), { status, code: status === 403 ? "FORBIDDEN" : "BAD_REQUEST" });
}

/**
 * The single source of truth for "who is this, and what may they do".
 * The care space is resolved from the authenticated actor's membership — never
 * from anything the client sends.
 */
export async function loadAccess(base44, user) {
  if (!user?.id) return null;
  const db = base44.asServiceRole.entities;

  // One question, not two. Every server request in the app resolves access
  // through here, and asking the membership list twice - once for this person's
  // own seats, once for a patient seat pre-bound to their email - doubled this
  // app's traffic on the collection the request limit refused first. The two
  // conditions are disjoint, so one $or returns exactly what the two reads did.
  // The first read of every server request in the app, and so the one the
  // per-caller limit refuses first. A refusal here fails a screen for a reason
  // that has nothing to do with that screen, so it waits out the short delay
  // the platform asks for and asks once more. See rateLimit.js.
  const rows = (await withRateLimitRetry(() => db.Member.filter(
    {
      $or: [
        { user_id: user.id, status: "active" },
        ...(user.email ? [{ email: String(user.email).toLowerCase(), status: "pending", role: "patient" }] : []),
      ],
    },
    { sort: "-created_date", limit: 40 },
  ))).items || [];

  let memberships = rows.filter((row) => row.status === "active" && row.user_id === user.id);
  const pendingSeats = rows.filter((row) => row.status === "pending" && row.role === "patient");

  // A patient seat is pre-bound to an email by the owner; it activates the
  // first time that verified account signs in. Belonging to another care space
  // is no bar: a relative who helps in one family can be the person cared for
  // in their own. Only a space they are already a member of is skipped, so a
  // seat can never shadow or duplicate a membership they already hold.
  if (user.email) {
    const held = new Set(memberships.map((item) => item.care_space_id));
    const seats = pendingSeats.filter((row) => !held.has(row.care_space_id));
    const preferred = String(user.active_care_space_id || "");
    const seat = seats.find((row) => row.care_space_id === preferred) || (seats.length === 1 ? seats[0] : null);
    if (seat) {
      const activated = await db.Member.update(seat.id, {
        user_id: user.id,
        status: "active",
        joined_at: new Date().toISOString(),
        full_name: seat.full_name || user.full_name || "",
      });
      // Everything scheduled for this person is delivered by reading
      // `CareSpace.patient_user_id` - reminders, the recovery sweep, the
      // invitation to talk - and until now nothing ever wrote it. The seat
      // activated, the member was real, and every scheduler run skipped the
      // care space while reporting success. See `patient.server.js`.
      await db.CareSpace.update(seat.care_space_id, { patient_user_id: user.id }).catch(() => {});
      await db.AuditLog.create({
        care_space_id: seat.care_space_id,
        actor_user_id: user.id,
        actor_email: user.email || "",
        actor_role: seat.role,
        action: "member.joined",
        resource_type: "member",
        resource_id: activated.id,
        summary: "Patient signed in and activated their seat",
      });
      memberships = [activated, ...memberships];
    }
  }

  if (!memberships.length) return null;

  // The selected care space is read from the account, never from the request,
  // and it is only honoured while it is still an active membership. A stale or
  // revoked selection quietly falls back to a real membership.
  const preferred = String(user.active_care_space_id || "");
  const member = memberships.find((item) => item.care_space_id === preferred) || memberships[0];

  const space = await db.CareSpace.get(member.care_space_id).catch(() => null);
  if (!space) return null;

  // Only a caregiver's permissions come from grants: an owner may do
  // everything, and a patient or contributor is decided by their role alone
  // (see PATIENT_ACTIONS / CONTRIBUTOR_ACTIONS in permissions.js). Reading the
  // grant list for those roles spent a collection read on every request and
  // could never change the answer.
  const grants =
    member.role === "caregiver"
      ? (await withRateLimitRetry(() => db.PermissionGrant.filter({ member_id: member.id, archived: { $ne: true } }))).map((grant) => ({
          resource_type: grant.resource_type,
          allowed_actions: grant.allowed_actions || [],
        }))
      : [];

  const membership = { role: member.role, grants };
  return {
    member,
    space,
    role: member.role,
    grants,
    memberships,
    can: (resource, action) => canDo(membership, resource, action),
  };
}

/** Every care space this person may enter, resolved from their own memberships. */
export async function listMemberships(base44, user) {
  const access = await loadAccess(base44, user);
  if (!access) return [];
  return access.memberships.map((member) => ({
    id: member.care_space_id,
    member_id: member.id,
    role: member.role,
    active: member.care_space_id === access.space.id,
  }));
}

export async function requireActiveMember(base44, user) {
  const access = await loadAccess(base44, user);
  if (!access) throw fail(403, "You do not have access to a care space yet.");
  return access;
}

export async function requireMember(base44, user, resource, action) {
  const access = await requireActiveMember(base44, user);
  if (!access.can(resource, action)) throw fail(403, "You do not have permission to do that.");
  return access;
}

export async function requireOwner(base44, user) {
  const access = await requireActiveMember(base44, user);
  if (access.role !== "owner") throw fail(403, "Only the owner of this care space can do that.");
  return access;
}

export function requireAdmin(user) {
  if (!user || user.role !== "admin") throw fail(403, "This area is for platform administrators only.");
  return user;
}

/** Actor fields always come from the session, never from the request body. */
export async function audit(base44, access, { action, resource_type, resource_id, summary }) {
  await base44.asServiceRole.entities.AuditLog.create({
    care_space_id: access.space.id,
    actor_user_id: access.member.user_id || "",
    actor_email: access.member.email || "",
    actor_role: access.role,
    action,
    resource_type: resource_type || "",
    resource_id: resource_id || "",
    summary: summary || "",
  });
}

export async function signFile(base44, fileUri, expiresIn = 300) {
  if (!fileUri) return null;
  // A full link typed into a file field is only usable when it is our own storage.
  if (/^https?:\/\//i.test(fileUri)) return isAppStorageUrl(fileUri) ? fileUri : null;
  const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
    file_uri: fileUri,
    expires_in: expiresIn,
  });
  return signed_url;
}

export async function signFiles(base44, entries) {
  const pairs = await Promise.all(
    entries.map(async ({ key, uri }) => [key, await signFile(base44, uri).catch(() => null)]),
  );
  return Object.fromEntries(pairs.filter(([, url]) => !!url));
}

/** Server-side "now" for a care space, so schedules follow the patient's day. */
export function zonedNow(timeZone = "UTC") {
  let zone = timeZone || "UTC";
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    });
  } catch {
    zone = "UTC";
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    });
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((part) => [part.type, part.value]));
  const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(parts.hour) % 24;
  return {
    timeZone: zone,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: weekdayIndex[parts.weekday] ?? 0,
    minutes: hour * 60 + Number(parts.minute),
    label: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The platform's own account-invite mail. Best effort by design: the invitation
 * token is what actually grants access, so a mail that cannot be sent must never
 * block the invitation itself.
 *
 * `users` lives on the request-scoped client only. `asServiceRole` exposes
 * entities and integrations, not `users` — calling `asServiceRole.users` is what
 * threw "Cannot read properties of undefined (reading 'inviteUser')".
 */
export async function inviteToApp(base44, email, role = "user") {
  try {
    if (!base44?.users?.inviteUser) return false;
    await base44.users.inviteUser(email, role);
    return true;
  } catch {
    return false;
  }
}

/** Create one in-app notification per member holding a given permission. */
export async function notifyMembers(base44, access, { resource, action, title, body, kind, related_id }) {
  const db = base44.asServiceRole.entities;
  const members = await db.Member.filter({ care_space_id: access.space.id, status: "active" });
  const grants = await db.PermissionGrant.filter({ care_space_id: access.space.id, archived: { $ne: true } });
  const recipients = members.filter((member) => {
    if (member.role === "owner") return true;
    if (member.role === "patient") return false;
    const grant = grants.find((item) => item.member_id === member.id && item.resource_type === resource);
    return !!grant && (grant.allowed_actions || []).includes(action);
  });
  // A notification keyed to an empty user id belongs to nobody: it is written,
  // it is counted, and no screen will ever show it. An invited member who has
  // not signed in yet has no user id, so they are not a recipient - and a
  // caller that promises the message arrived needs to know that.
  const reachable = recipients.filter((member) => member.user_id);
  if (!reachable.length) return 0;
  await db.Notification.bulkCreate(
    reachable.map((member) => ({
      care_space_id: access.space.id,
      user_id: member.user_id,
      title,
      body: body || "",
      kind: kind || "general",
      read: false,
      related_id: related_id || "",
    })),
  );
  return reachable.length;
}
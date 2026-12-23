import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember, requireAdmin } from "@/lib/server/access.server";
import { authorityFor, canCancel, isTerminal, nextActions } from "@/lib/erasure";

/**
 * Erasure is a two-person process on purpose.
 *
 * The person asks; nothing is deleted. An administrator reviews, and only a
 * second, confirmed action carries it out. Deleting a care space removes other
 * people's memories too, so no single click can do it, and an unclear authority
 * blocks approval until a human has confirmed it.
 */

const now = () => new Date().toISOString();

const logEvent = (base44, user, careSpaceId, action, summary, resourceId) =>
  base44.asServiceRole.entities.AuditLog.create({
    care_space_id: careSpaceId,
    actor_user_id: user.id,
    actor_email: user.email || "",
    actor_role: "admin",
    action,
    resource_type: "erasure_request",
    resource_id: resourceId || "",
    summary,
  });

const shape = (record, spaceName) => ({
  id: record.id,
  scope: record.scope || "account",
  status: record.status || "submitted",
  authority: record.authority || "self",
  requester_name: record.requester_name || "",
  requester_email: record.requester_email || "",
  requester_role: record.requester_role || "",
  subject_name: record.subject_name || "",
  reason: record.reason || "",
  status_note: record.status_note || "",
  reviewed_at: record.reviewed_at || "",
  verified_at: record.verified_at || "",
  decided_at: record.decided_at || "",
  completed_at: record.completed_at || "",
  outcome_summary: record.outcome_summary || "",
  deletion_report: record.deletion_report || "",
  created_date: record.created_date || "",
  care_space_name: spaceName || "",
  can_cancel: canCancel(record.status || "submitted"),
  actions: nextActions(record),
});

async function countContents(db, spaceId) {
  const [memories, media, reminders, routines, priority, tags, members, stories, storyMedia, checkins, routineLogs, voiceCheckins, agentSessions, checkinSchedules, notificationPreferences, observations, aiJobs, contacts, health, reminderRequests, careObservations, functioningActivities, functioningLogs, activitySessions, addresses, responsibilities, storyRequests, reminderDrafts, calendarLinks, insights, suggestions, consents, invitations, profiles, grants] =
    await Promise.all([
    db.Memory.count({ care_space_id: spaceId }),
    db.MemoryAsset.count({ care_space_id: spaceId }),
    db.Reminder.count({ care_space_id: spaceId }),
    db.Routine.count({ care_space_id: spaceId }),
    db.PriorityItem.count({ care_space_id: spaceId }),
    db.Tag.count({ care_space_id: spaceId }),
    db.Member.count({ care_space_id: spaceId }),
    db.Story.count({ care_space_id: spaceId }),
    db.StoryAsset.count({ care_space_id: spaceId }),
    db.CheckIn.count({ care_space_id: spaceId }),
    db.RoutineLog.count({ care_space_id: spaceId }),
    db.VoiceCheckIn.count({ care_space_id: spaceId }),
    db.AgentSession.count({ care_space_id: spaceId }),
    db.CheckInSchedule.count({ care_space_id: spaceId }),
    db.NotificationPreference.count({ care_space_id: spaceId }),
    db.EngagementObservation.count({ care_space_id: spaceId }),
    db.AIJob.count({ care_space_id: spaceId }),
    db.TrustedContact.count({ care_space_id: spaceId }),
    db.HealthInfo.count({ care_space_id: spaceId }),
    // The patient's own words asking to be reminded of something. Absent from
    // this list, the completion check could not see them survive.
    db.ReminderRequest.count({ care_space_id: spaceId }),
    // Caregiver-authored: kept content for a care-space erasure, same as
    // Memory and Reminder above, not personal content for an account erasure.
    db.CareObservation.count({ care_space_id: spaceId }),
    db.FunctioningActivity.count({ care_space_id: spaceId }),
    db.FunctioningLog.count({ care_space_id: spaceId }),
    // The activities the person took part in. Absent from this list, an
    // erasure could report "nothing remains" while every session was still
    // readable - the same gap the records above were added to close.
    db.ActivitySession.count({ care_space_id: spaceId }),
    // Added after a coverage audit found them in no erasure path at all.
    // CareAddress is the sharpest of these: it is where the person lives.
    db.CareAddress.count({ care_space_id: spaceId }),
    db.Responsibility.count({ care_space_id: spaceId }),
    db.StoryRequest.count({ care_space_id: spaceId }),
    db.ReminderDraft.count({ care_space_id: spaceId }),
    db.CalendarEventLink.count({ care_space_id: spaceId }),
    db.AIInsight.count({ care_space_id: spaceId }),
    db.AISuggestion.count({ care_space_id: spaceId }),
    db.ConsentRecord.count({ care_space_id: spaceId }),
    db.Invitation.count({ care_space_id: spaceId }),
    db.PatientProfile.count({ care_space_id: spaceId }),
    db.PermissionGrant.count({ care_space_id: spaceId }),
  ]);
  return { memories, media, reminders, routines, priority, tags, members, stories, storyMedia, checkins, routineLogs, voiceCheckins, agentSessions, checkinSchedules, notificationPreferences, observations, aiJobs, contacts, health, reminderRequests, careObservations, functioningActivities, functioningLogs, activitySessions, addresses, responsibilities, storyRequests, reminderDrafts, calendarLinks, insights, suggestions, consents, invitations, profiles, grants };
}

const listOf = (counts) =>
  Object.entries(counts)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => `${value} ${name}`)
    .join(", ");

/** The person's own details, never the shared content. */
async function eraseAccount(base44, request) {
  const db = base44.asServiceRole.entities;
  const stamp = now();

  // Everything below is scoped by this one id. An empty one would widen each
  // `deleteMany` to every row in the care space whose user id is also empty -
  // other people's records, and rows belonging to members who have not signed
  // in. A request is always filed with the signed-in user's id, so this cannot
  // happen through the app; it stops a hand-written row from doing it.
  if (!request.requester_user_id) {
    throw fail(400, "This request does not name whose account it is, so it cannot be erased safely.");
  }
  // "Kept" describes the shared content, so the member count is not part of it.
  const { members: _members, ...kept } = await countContents(db, request.care_space_id);

  const member = request.member_id ? await db.Member.get(request.member_id).catch(() => null) : null;
  if (member && member.care_space_id === request.care_space_id) {
    if (member.role === "owner") {
      throw fail(400, "The owner's account holds this care space, so it cannot be erased on its own.");
    }
    await db.Member.update(member.id, {
      status: "revoked",
      email: "",
      full_name: "Former member",
      photo_file_uri: "",
    });
    await db.PermissionGrant.updateMany(
      { member_id: member.id, archived: { $ne: true } },
      { $set: { archived: true, archived_at: stamp } },
    );
  }

  await db.Notification.deleteMany({
    care_space_id: request.care_space_id,
    user_id: request.requester_user_id,
  });
  await db.PushSubscription.deleteMany({
    care_space_id: request.care_space_id,
    user_id: request.requester_user_id,
  });

  // The things this person said, rather than the things the family wrote about
  // them. A spoken check-in's transcript, a companion session's opening note
  // and a daily check-in's note are their own words, keyed to their user id -
  // none of them were touched before, so an "erase my account" left every one
  // of them readable while reporting itself complete.
  const personal = { care_space_id: request.care_space_id, user_id: request.requester_user_id };
  await db.VoiceCheckIn.deleteMany(personal);
  await db.AgentSession.deleteMany(personal);
  await db.CheckIn.deleteMany(personal);
  await db.NotificationPreference.deleteMany(personal);
  await db.CalendarEventLink.deleteMany(personal);

  // Their email address also sits on the two trails that must survive, because
  // the record *that* something happened is not theirs to erase. So the trails
  // stay and the address goes.
  await scrubActorEmail(db.AuditLog, db, request);
  await scrubActorEmail(db.AIJob, db, request);

  // Counted after the deletes, from the database, rather than asserted. The
  // previous version returned `{}`, which made `completeErasure` compute
  // "nothing remains" and write "Completed and checked." every single time,
  // whatever was actually left behind.
  const remaining = await countPersonal(db, request);

  return {
    summary: `Personal details cleared and access revoked. Shared content was kept: ${listOf(kept)}.`,
    report: [
      `Completed ${stamp}.`,
      "Deleted: the name, email address and photograph on your membership record; your notification messages and your push subscription; your spoken check-ins and their transcripts, your conversations with the companion, your daily check-in notes, and your notification choices for this care space.",
      "Deleted: your email address from the activity trail and from the record of AI work, while the entries themselves were kept - the record that something happened is not yours alone to remove.",
      `Kept: ${listOf(kept)}. These belong to the care space and to the other people in it, so erasing your account does not remove them.`,
      "Kept: the care space's profile of the person it is about. Ask an administrator if that should be removed as well.",
      "Not deleted: your Demean sign-in itself. That account is held by the platform and is removed separately by the operator.",
    ].join("\n"),
    remaining,
  };
}

/**
 * Take one person's email address off a trail that has to survive them.
 *
 * Bounded to 1000 rows a call, like the audit sweep in `eraseCareSpace`. A
 * person with more than that leaves a non-zero `remaining`, which is the
 * honest answer: an operator finishes it rather than the app claiming it did.
 */
async function scrubActorEmail(entity, db, request) {
  const rows = await entity
    .filter({ care_space_id: request.care_space_id, actor_user_id: request.requester_user_id }, { limit: 1000 })
    .catch(() => null);
  const ids = (rows?.items || []).filter((row) => row.actor_email).map((row) => row.id);
  if (!ids.length) return;
  await entity.updateMany({ id: { $in: ids } }, { $set: { actor_email: "" } }).catch(() => {});
}

/** What is still here that carries this person's name, words or address. */
async function countPersonal(db, request) {
  const mine = { care_space_id: request.care_space_id, user_id: request.requester_user_id };
  const actor = { care_space_id: request.care_space_id, actor_user_id: request.requester_user_id, actor_email: { $ne: "" } };
  const [voiceCheckins, agentSessions, checkins, notificationPreferences, calendarLinks, notifications, push, auditEmails, aiJobEmails] =
    await Promise.all([
      db.VoiceCheckIn.count(mine),
      db.AgentSession.count(mine),
      db.CheckIn.count(mine),
      db.NotificationPreference.count(mine),
      db.CalendarEventLink.count(mine),
      db.Notification.count(mine),
      db.PushSubscription.count(mine),
      db.AuditLog.count(actor).catch(() => 0),
      db.AIJob.count(actor).catch(() => 0),
    ]);
  const counts = {
    "spoken check-ins": voiceCheckins,
    "companion conversations": agentSessions,
    "calendar links to your own Google Calendar": calendarLinks,
    "daily check-ins": checkins,
    "notification choices": notificationPreferences,
    notifications,
    "push subscriptions": push,
    "activity entries still holding your email address": auditEmails,
    "AI records still holding your email address": aiJobEmails,
  };
  return Object.fromEntries(Object.entries(counts).filter(([, value]) => value > 0));
}

/** The whole care space, including every member's shared content. */
async function eraseCareSpace(base44, request) {
  const db = base44.asServiceRole.entities;
  const spaceId = request.care_space_id;
  const stamp = now();
  const before = await countContents(db, spaceId);

  const wipe = async (entity, query) => {
    const result = await entity.deleteMany(query);
    return result?.deleted ?? 0;
  };

  const deleted = {};
  deleted.checkins = await wipe(db.CheckIn, { care_space_id: spaceId });
  deleted.routineLogs = await wipe(db.RoutineLog, { care_space_id: spaceId });
  deleted.storyMedia = await wipe(db.StoryAsset, { care_space_id: spaceId });
  deleted.stories = await wipe(db.Story, { care_space_id: spaceId });
  deleted.media = await wipe(db.MemoryAsset, { care_space_id: spaceId });
  deleted.memories = await wipe(db.Memory, { care_space_id: spaceId });
  deleted.reminders = await wipe(db.Reminder, { care_space_id: spaceId });
  deleted.routines = await wipe(db.Routine, { care_space_id: spaceId });
  deleted.priority = await wipe(db.PriorityItem, { care_space_id: spaceId });
  deleted.tags = await wipe(db.Tag, { care_space_id: spaceId });
  deleted.notifications = await wipe(db.Notification, { care_space_id: spaceId });
  deleted.invitations = await wipe(db.Invitation, { care_space_id: spaceId });
  deleted.suggestions = await wipe(db.AISuggestion, { care_space_id: spaceId });
  deleted.insights = await wipe(db.AIInsight, { care_space_id: spaceId });
  deleted.consent = await wipe(db.ConsentRecord, { care_space_id: spaceId });
  deleted.profile = await wipe(db.PatientProfile, { care_space_id: spaceId });
  deleted.contacts = await wipe(db.TrustedContact, { care_space_id: spaceId });
  deleted.health = await wipe(db.HealthInfo, { care_space_id: spaceId });
  deleted.push = await wipe(db.PushSubscription, { care_space_id: spaceId });
  deleted.exports = await wipe(db.ExportRequest, { care_space_id: spaceId });
  // These six were counted by `countContents` and never deleted, so `remaining`
  // could not reach zero and every care-space erasure parked at "in_progress"
  // with "Some records could not be removed" - for good. The first two are the
  // worst of it: a spoken check-in's transcript and a companion session's
  // opening note are the patient's own words.
  deleted.voiceCheckins = await wipe(db.VoiceCheckIn, { care_space_id: spaceId });
  deleted.agentSessions = await wipe(db.AgentSession, { care_space_id: spaceId });
  deleted.checkinSchedules = await wipe(db.CheckInSchedule, { care_space_id: spaceId });
  deleted.notificationPreferences = await wipe(db.NotificationPreference, { care_space_id: spaceId });
  deleted.observations = await wipe(db.EngagementObservation, { care_space_id: spaceId });
  deleted.aiJobs = await wipe(db.AIJob, { care_space_id: spaceId });
  // The patient's own words, asking their family to remind them of something.
  // This was missing from both the wipe and the count, so a space with any
  // request ever filed reported "the checked record categories are empty"
  // while ReminderRequest.wording stayed readable.
  deleted.reminderRequests = await wipe(db.ReminderRequest, { care_space_id: spaceId });
  deleted.careObservations = await wipe(db.CareObservation, { care_space_id: spaceId });
  deleted.functioningActivities = await wipe(db.FunctioningActivity, { care_space_id: spaceId });
  deleted.functioningLogs = await wipe(db.FunctioningLog, { care_space_id: spaceId });
  deleted.activitySessions = await wipe(db.ActivitySession, { care_space_id: spaceId });
  deleted.addresses = await wipe(db.CareAddress, { care_space_id: spaceId });
  deleted.responsibilities = await wipe(db.Responsibility, { care_space_id: spaceId });
  deleted.storyRequests = await wipe(db.StoryRequest, { care_space_id: spaceId });
  deleted.reminderDrafts = await wipe(db.ReminderDraft, { care_space_id: spaceId });
  deleted.calendarLinks = await wipe(db.CalendarEventLink, { care_space_id: spaceId });

  // The history is erased with everything else, except the erasure trail
  // itself: the record that this happened, and why, is kept.
  //
  // Paged until exhausted. This read one page of 1000 and stopped, so a space
  // with more audit rows than that kept the oldest ones - and those summaries
  // carry memory titles, reminder titles and member names. The page is the
  // newest first, so a single pass deleted precisely the wrong end.
  deleted.auditEntries = 0;
  for (let pass = 0; pass < 200; pass += 1) {
    const history = await db.AuditLog.filter({ care_space_id: spaceId }, { limit: 500 });
    const rows = history.items || [];
    const removable = rows
      .filter((row) => !String(row.action || "").startsWith("erasure."))
      .map((row) => row.id);
    if (!removable.length) break;
    deleted.auditEntries += await wipe(db.AuditLog, { id: { $in: removable } });
    // Only the kept erasure trail came back, so there is nothing left to take.
    if (rows.length < 500) break;
  }

  await wipe(db.PermissionGrant, { care_space_id: spaceId });
  deleted.members = await wipe(db.Member, { care_space_id: spaceId });

  await db.CareSpace.update(spaceId, {
    status: "archived",
    name: "Erased care space",
    patient_email: "",
    patient_user_id: "",
    created_by_name: "",
  }).catch(() => {});

  const remaining = await countContents(db, spaceId);
  const leftovers = Object.entries(remaining).filter(([, value]) => value > 0);

  return {
    summary: leftovers.length
      ? `Erasure incomplete: ${listOf(Object.fromEntries(leftovers))} still present.`
      : `Care space content deleted: ${listOf(deleted)}.`,
    report: [
      `Completed ${stamp}.`,
      `Deleted: ${listOf(deleted)} records from the care space.`,
      leftovers.length
        ? `Still present and needing manual follow-up: ${listOf(Object.fromEntries(leftovers))}.`
        : "The checked record categories are empty. Media storage, backups and any uncounted categories require separate operator verification.",
      "Kept: the record of this erasure request and the audit entries describing erasure steps. Any remaining records listed above require operator follow-up.",
      "Not automatically deleted: the original media files in storage, and any backups taken by the platform. The app cannot remove files from storage or from backups, so those need the operator.",
      "Not deleted: the members' Demean sign-in accounts. Those are held by the platform and are handled separately.",
    ].join("\n"),
    remaining,
  };
}

export const requestErasure = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      scope: z.enum(["account", "care_space"]),
      reason: z.string().max(1000).optional(),
      confirmed: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    if (!data.confirmed) throw fail(400, "Please confirm that you understand what this request does.");

    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    if (data.scope === "care_space" && access.role !== "owner" && access.role !== "patient") {
      throw fail(403, "Only the owner or patient can request erasure of the care space.");
    }

    if (data.scope === "account" && access.role === "owner") {
      throw fail(
        400,
        "Your account holds this care space. To erase it, request erasure of the care space itself.",
      );
    }

    const open = await db.ErasureRequest.filter(
      { requester_user_id: context.user.id, care_space_id: access.space.id },
      { sort: "-created_date", limit: 10 },
    );
    if ((open.items || []).some((row) => !isTerminal(row.status || "submitted"))) {
      throw fail(400, "You already have an open request. You can cancel it first.");
    }

    const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 })).items?.[0] || null;
    const authority = authorityFor({ role: access.role, scope: data.scope });

    const record = await db.ErasureRequest.create({
      care_space_id: access.space.id,
      member_id: access.member.id,
      requester_user_id: context.user.id,
      requester_name: access.member.full_name || "",
      requester_email: access.member.email || context.user.email || "",
      requester_role: access.role,
      scope: data.scope,
      subject_name: profile?.preferred_name || profile?.full_name || access.space.name || "",
      authority,
      reason: data.reason || "",
      status: "submitted",
    });

    // The audit trail records that a request was made — never why, and never
    // anything about the memories themselves.
    await audit(base44, access, {
      action: "erasure.requested",
      resource_type: "erasure_request",
      resource_id: record.id,
      summary: data.scope === "account" ? "Erasure requested for their own account" : "Erasure requested for the care space",
    });

    return { id: record.id, status: "submitted" };
  });

export const listMyErasures = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const page = await base44.asServiceRole.entities.ErasureRequest.filter(
      { requester_user_id: context.user.id, care_space_id: access.space.id },
      { sort: "-created_date", limit: 20 },
    );
    return { items: (page.items || []).map((record) => shape(record, access.space.name)) };
  });

export const cancelErasure = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;
    const record = await db.ErasureRequest.get(data.id).catch(() => null);
    if (!record || record.requester_user_id !== context.user.id || record.care_space_id !== access.space.id) {
      throw fail(404, "That request could not be found.");
    }
    if (!canCancel(record.status || "submitted")) {
      throw fail(400, "That request can no longer be cancelled. Contact the administrator reviewing it.");
    }
    await db.ErasureRequest.update(record.id, { status: "cancelled", status_note: "Cancelled by the person who asked." });
    await audit(base44, access, {
      action: "erasure.cancelled",
      resource_type: "erasure_request",
      resource_id: record.id,
      summary: "An erasure request was cancelled",
    });
    return { ok: true };
  });

export const listErasureQueue = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;
    const page = await db.ErasureRequest.filter({}, { sort: "-created_date", limit: 100 });
    const items = page.items || [];

    const spaceIds = [...new Set(items.map((row) => row.care_space_id).filter(Boolean))];
    const spaces = await Promise.all(spaceIds.map((id) => db.CareSpace.get(id).catch(() => null)));
    const names = new Map(spaces.filter(Boolean).map((space) => [space.id, space.name || ""]));

    return {
      items: items.map((record) => shape(record, names.get(record.care_space_id))),
    };
  });

export const decideErasure = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      action: z.enum(["review", "confirm_authority", "verify", "approve", "reject"]),
      note: z.string().max(600).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = requireAdmin(context.user);
    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;
    const record = await db.ErasureRequest.get(data.id).catch(() => null);
    if (!record) throw fail(404, "That request could not be found.");

    const allowed = nextActions(record).map((item) => item.action);
    if (!allowed.includes(data.action)) throw fail(400, "That step is not available for this request.");

    const note = (data.note || "").trim();
    if (["confirm_authority", "verify", "reject"].includes(data.action) && note.length < 5) {
      throw fail(400, "Please write a short note explaining this step. The person will see it.");
    }
    if (data.action === "approve" && record.authority === "unclear" && !record.verified_at) {
      throw fail(400, "Authority has not been confirmed for this request yet.");
    }

    const stamp = now();
    const reviewer = { reviewer_user_id: admin.id, reviewer_name: admin.full_name || admin.email || "Administrator" };

    if (data.action === "review") {
      await db.ErasureRequest.update(record.id, {
        ...reviewer,
        status: "under_review",
        reviewed_at: stamp,
        status_note: note || "Under review.",
      });
    }

    if (data.action === "confirm_authority") {
      await db.ErasureRequest.update(record.id, {
        ...reviewer,
        status: "under_review",
        reviewed_at: record.reviewed_at || stamp,
        verified_at: stamp,
        status_note: note,
      });
    }

    if (data.action === "verify") {
      await db.ErasureRequest.update(record.id, {
        ...reviewer,
        status: "awaiting_verification",
        reviewed_at: record.reviewed_at || stamp,
        status_note: note,
      });
    }

    if (data.action === "reject") {
      await db.ErasureRequest.update(record.id, {
        ...reviewer,
        status: "rejected",
        decided_at: stamp,
        status_note: note,
      });
    }

    if (data.action === "approve") {
      await db.ErasureRequest.update(record.id, {
        ...reviewer,
        status: "approved",
        decided_at: stamp,
        reviewed_at: record.reviewed_at || stamp,
        verified_at: record.verified_at || stamp,
        status_note: note || "Approved. Nothing has been deleted yet.",
      });
    }

    await logEvent(
      base44,
      admin,
      record.care_space_id,
      `erasure.${data.action}`,
      `Erasure request ${data.action.replace("_", " ")}`,
      record.id,
    );

    return { ok: true, status: data.action === "approve" ? "approved" : undefined };
  });

export const completeErasure = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80), confirmation: z.string().max(20) }))
  .handler(async ({ data, context }) => {
    const admin = requireAdmin(context.user);
    if (data.confirmation !== "ERASE") throw fail(400, "Type ERASE to confirm.");

    const base44 = context.getBase44();
    const db = base44.asServiceRole.entities;
    const record = await db.ErasureRequest.get(data.id).catch(() => null);
    if (!record) throw fail(404, "That request could not be found.");
    if (record.status !== "approved") throw fail(400, "This request has not been approved.");

    await db.ErasureRequest.update(record.id, { status: "in_progress" });

    try {
      const outcome = record.scope === "care_space"
        ? await eraseCareSpace(base44, record)
        : await eraseAccount(base44, record);

      const incomplete = Object.values(outcome.remaining || {}).some((value) => value > 0);

      await db.ErasureRequest.update(record.id, {
        status: incomplete ? "in_progress" : "completed",
        completed_at: incomplete ? "" : now(),
        outcome_summary: outcome.summary,
        deletion_report: outcome.report,
        // The request survives as a record of what happened; the personal
        // details it was filed with do not.
        requester_email: "",
        requester_name: "Redacted",
        status_note: incomplete
          ? "Some records could not be removed. An operator must finish this by hand."
          : "Completed and checked.",
      });

      await logEvent(
        base44,
        admin,
        record.care_space_id,
        incomplete ? "erasure.incomplete" : "erasure.completed",
        incomplete ? "Erasure carried out but some records remain" : "Erasure completed and verified",
        record.id,
      );

      return {
        status: incomplete ? "in_progress" : "completed",
        summary: outcome.summary,
        report: outcome.report,
      };
    } catch (error) {
      // Never leave a request claiming to be finished when it is not.
      await db.ErasureRequest
        .update(record.id, {
          status: "approved",
          status_note: `Erasure started but did not finish: ${String(error?.message || "unknown error").slice(0, 200)}`,
        })
        .catch(() => {});
      throw error;
    }
  });

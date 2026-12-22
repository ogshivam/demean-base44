import { zonedNow } from "@/lib/server/access.server";
import { notifyPerson } from "@/lib/server/notify.server";
import { entityPages } from "@/lib/entity-pages";
import { inviteDue } from "@/lib/invite-due";
import { patientUserId } from "@/lib/server/patient.server";
import { translate } from "@/lib/translate";
import { normaliseLanguage } from "@/lib/languages";

/**
 * The patient's own language, read from their account, never from the care
 * space or the caregiver who is reading this code. `User.preferred_language`
 * is what `src/lib/language.jsx` writes on the browser's own language picker;
 * nothing server-side had ever read it back, so this notification - the only
 * text a patient sees before they have opened the app at all - was English
 * regardless of what they had chosen. Best effort: a lookup that fails or
 * finds nothing simply falls back to English, never to a thrown error that
 * would cost this person their one invitation of the day.
 */
async function patientLanguage(base44, userId) {
  if (!userId) return "en";
  // Wrapped around the whole lookup, not just `.catch()` on the call: if
  // `User.get` is not a function, or throws synchronously before returning a
  // promise, `.catch()` never runs and this would abort the caller instead of
  // falling back - costing this person their one invitation of the day,
  // every day it recurs, with the claim already written and never given back.
  try {
    const user = await base44.asServiceRole.entities.User.get(userId);
    return normaliseLanguage(user?.preferred_language);
  } catch {
    return "en";
  }
}

/**
 * "Ada would like to say hello for a minute."
 *
 * Feature B of `docs/PRD-COMPANION-AGENT.md`, which recorded it as blocked on
 * the platform scheduler. The scheduler exists and already delivers reminders
 * every five minutes, so the invitation is no longer blocked - only unbuilt.
 *
 * What it is not: it is not a phone call, it is not a second reminder, and it
 * is not retried. A person who does not open it hears nothing more that day.
 * The copy carries no memory text, no name of a medicine and no transcript, so
 * a notification on a lock screen says nothing about them.
 *
 * Quiet hours are honoured, unlike a reminder: a reminder is something the
 * family deliberately scheduled, and an invitation to chat is not.
 */
export async function sendTalkInvitations(base44) {
  const db = base44.asServiceRole.entities;
  let considered = 0;
  let sent = 0;
  let failed = 0;

  for await (const space of entityPages(db.CareSpace, {})) {
    if (space.status === "archived") continue;
    const patient = await patientUserId(db, space);
    if (!patient) continue;

    const rows = await db.CheckInSchedule.filter({ care_space_id: space.id }, { limit: 1 }).catch(() => null);
    const schedule = rows?.items?.[0];
    if (!schedule) continue;

    const now = zonedNow(space.timezone || "UTC");
    if (!inviteDue(schedule, now)) continue;
    considered += 1;

    // One invitation a day, claimed before it is sent. Two overlapping
    // scheduler runs both see it as due; only one wins this write, so the
    // person is not invited twice. A send that then fails is not retried
    // today, which is the behaviour the PRD asks for.
    const claim = await db.CheckInSchedule.updateMany(
      { id: schedule.id, invite_sent_on: { $ne: now.date } },
      { $set: { invite_sent_on: now.date } },
    ).catch(() => null);
    if (!claim?.updated) continue;

    const language = await patientLanguage(base44, patient);
    const result = await notifyPerson(base44, {
      careSpaceId: space.id,
      timeZone: space.timezone || "UTC",
      userId: patient,
      kind: "companion_invite",
      title: translate(language, "companionInviteTitle"),
      body: translate(language, "companionInviteBody"),
      // Straight into the conversation, not onto a screen where they have to
      // find the button again. The consent step still runs inside the dialog:
      // the tap opens it, it does not start listening.
      url: "/patient/today?call=1",
      relatedId: "",
    });

    // The invitation is delivered if it reached a phone **or** is waiting in
    // the app. Measured against the live app: this care space has no push
    // subscription, so `sent` is 0 while the notice is written - and keying the
    // claim on `sent` alone gave the claim back, so the next tick wrote the
    // notice again. Three invitations in one fifteen-minute window, every day.
    if (result.sent > 0 || result.notice > 0) {
      sent += 1;
      continue;
    }

    // Nothing reached them at all. `notifyPerson` does not throw: quiet hours,
    // paused notifications and a kind switched off all come back as sent: 0
    // with no notice written. Leaving the claim would record a send that never
    // happened and silence this person for the rest of the day - and, if the
    // family set the time inside their quiet hours, for every day after. So the
    // claim is given back. Another tick inside the fifteen-minute window may
    // try again; after that the day simply passes, which is what the PRD asks.
    if (result.failed > 0) failed += 1;
    await db.CheckInSchedule.updateMany(
      { id: schedule.id, invite_sent_on: now.date },
      { $set: { invite_sent_on: schedule.invite_sent_on || "" } },
    ).catch(() => {});
  }

  return { ok: true, considered, sent, failed };
}

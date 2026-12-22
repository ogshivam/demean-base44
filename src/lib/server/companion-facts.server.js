import { occursOn } from "@/lib/recurrence";
import { retrieveMemories } from "@/lib/memory-retrieval";
import { isScheduledOn } from "@/lib/scheduled-today";
import { zonedNow } from "@/lib/server/access.server";
import {
  cleanTopics,
  filterPatientContacts,
  filterPatientHealth,
  filterPatientMemories,
  formatFacts,
  reviewedAddress,
  safePhone,
} from "@/lib/companion-facts";

/**
 * The one authorized retrieval behind both doors of the companion.
 *
 * It never takes a care-space id or a permission from the caller: `access` was
 * resolved from the signed-in user's own membership a moment earlier, and every
 * topic is gated again here on that membership. Only the topics asked about are
 * queried, so a question about the day ahead never carries the address, the
 * health notes or the whole memory book into a model call.
 */

// How far back the companion can remember.
//
// This was 24, which meant the companion could only ever see the 24 newest
// memories: a story written two years ago, fiftieth in the book, did not exist
// as far as it was concerned, and "Who is Meera?" answered "I don't know that
// one" while Meera's memory sat in the library. The relevance pass below is
// word overlap over whatever it is given, so the scan is the reach. 200 is what
// `findSimilarMemories` already reads for the caregiver screen.
const MEMORY_SCAN_CAP = 2000;
const MEMORY_PICK = 4;
const MEMORY_BODY_LIMIT = 400;
const CONTACT_LIMIT = 8;
const HEALTH_LIMIT = 12;
const PEOPLE_LIMIT = 12;
const ROUTINE_LIMIT = 20;
const REMINDER_LIMIT = 100;
const STALE_DAYS = 365;
const DAY = 24 * 60 * 60 * 1000;

const trim = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

const isStale = (iso) => {
  const time = new Date(iso || 0).getTime();
  return !time || Date.now() - time > STALE_DAYS * DAY;
};

export async function buildCompanionFacts(access, db, topics, { question } = {}) {
  const wanted = new Set(cleanTopics(topics));
  const spaceId = access.space.id;
  const timeZone = access.space.timezone || "UTC";
  const now = zonedNow(timeZone);
  const can = (resource) => access.can(resource, "view");

  // The address and the phone numbers share one sensitive permission.
  const wantsAddress = wanted.has("address") && can("contacts");
  const wantsContacts = wanted.has("contacts") && can("contacts");
  const wantsHealth = wanted.has("health") && can("health");
  const wantsReminders = (wanted.has("reminders") || wanted.has("today")) && can("reminders");
  const wantsRoutines = wanted.has("today") && can("routines");
  // Both callers happen to pre-check this permission, so the gap was latent -
  // but it was the only topic deciding for itself what the caller may see, and
  // the next caller that forgets hands over the whole memory book.
  const wantsMemories = wanted.has("memories") && can("memories");
  const wantsPeople = wanted.has("people");

  const [profilePage, contactPage, healthPage, reminderPage, routinePage, memoryRows, memberPage, addressPage] = await Promise.all([
    wantsAddress || (wantsPeople && can("contacts")) ? db.PatientProfile.filter({ care_space_id: spaceId }, { limit: 1 }) : null,
    wantsContacts
      ? db.TrustedContact.filter(
          { care_space_id: spaceId, archived: { $ne: true }, patient_visible: { $ne: false } },
          { sort: "position", limit: CONTACT_LIMIT },
        )
      : null,
    wantsHealth
      ? db.HealthInfo.filter(
          { care_space_id: spaceId, archived: { $ne: true }, patient_visible: { $ne: false } },
          { sort: "position", limit: HEALTH_LIMIT },
        )
      : null,
    wantsReminders ? db.Reminder.filter({ care_space_id: spaceId, active: true }, { sort: "time_of_day", limit: REMINDER_LIMIT }) : null,
    wantsRoutines
      ? db.Routine.filter({ care_space_id: spaceId, archived: { $ne: true }, active: { $ne: false } }, { limit: ROUTINE_LIMIT })
      : null,
    // Ranked against the whole memory book, not the newest 200 rows: a memory
    // written a year ago, or found only by another spelling of a name, used to
    // simply not exist as far as the companion was concerned. The visibility
    // filter is identical to the query this replaces.
    wantsMemories
      ? retrieveMemories(
          db.Memory,
          { care_space_id: spaceId, archived: { $ne: true }, visibility: { $ne: "caregiver" } },
          question,
          { limit: MEMORY_PICK, scanCap: MEMORY_SCAN_CAP },
        )
      : null,
    wantsPeople ? db.Member.filter({ care_space_id: spaceId, status: "active" }, { limit: PEOPLE_LIMIT }) : null,
    wantsAddress ? db.CareAddress.filter({ care_space_id: spaceId, archived: { $ne: true }, patient_visible: { $ne: false } }, { sort: "position", limit: 12 }) : null,
  ]);

  const facts = {};
  const missing = {};

  if (wanted.has("address")) {
    const profile = profilePage?.items?.[0] || null;
    facts.addresses = (addressPage?.items || []).filter((item) => item.reviewed_at && item.patient_visible !== false && item.archived !== true).map((item) => ({ label: trim(item.label, 60), address: trim(item.address, 200), reviewed_at: item.reviewed_at }));
    const reviewed = reviewedAddress(profile);
    if (reviewed) {
      facts.address = { address: trim(reviewed.address, 200), reviewed_at: reviewed.reviewed_at };
      if (isStale(reviewed.reviewed_at)) missing.address = "stale";
    } else {
      if (!facts.addresses.length) missing.address = profile?.home_address ? "unreviewed" : "none";
    }
  }

  if (wanted.has("contacts")) {
    const rows = contactPage?.items || [];
    const allowed = filterPatientContacts(rows);
    if (allowed.length) {
      facts.contacts = allowed.map((contact) => ({
        name: trim(contact.name, 60),
        relation: trim(contact.relation, 40),
        phone: safePhone(contact.phone),
        reviewed_at: contact.reviewed_at || "",
      }));
    } else {
      missing.contacts = rows.length ? "unreviewed" : "none";
    }
  }

  if (wanted.has("health")) {
    const rows = healthPage?.items || [];
    // The same rule the health screen applies: checked and shared, or not at all.
    const allowed = filterPatientHealth(rows);
    if (allowed.length) {
      facts.health = allowed.map((fact) => ({
        kind: trim(fact.kind, 20),
        title: trim(fact.title, 90),
        detail: trim(fact.detail, 200),
        reviewed_at: fact.reviewed_at || "",
      }));
    } else {
      missing.health = rows.length ? "unreviewed" : "none";
    }
  }

  if (wantsReminders) {
    const due = (reminderPage?.items || []).filter(
      (item) => item.archived !== true && occursOn(item, now.date) && item.dismissed_on !== now.date,
    );
    facts.reminders = due.slice(0, 12).map((item) => ({
      // The id is for the app, never for a model: `formatFacts` puts only the
      // time and the title in front of one. It is here so a tool that marks
      // something done can find the row the person just named.
      id: item.id,
      title: trim(item.title, 80),
      time: trim(item.time_of_day, 5),
      done: item.last_acknowledged_on === now.date,
    }));
    if (!facts.reminders.length) missing.reminders = "none";
  }

  if (wantsRoutines) {
    facts.routines = (routinePage?.items || [])
      .filter((routine) => isScheduledOn(routine, now.weekday))
      .sort((a, b) => String(a.time_of_day || "").localeCompare(String(b.time_of_day || "")))
      .map((routine) => ({ id: routine.id, title: trim(routine.name, 80), time: trim(routine.time_of_day, 5) }));
  }

  if (wanted.has("people")) {
    facts.people = (memberPage?.items || [])
      .filter((member) => member.full_name)
      .map((member) => ({ name: trim(member.full_name, 60), relation: trim(member.relation, 40) }));

    // The care profile is the person themselves. Only what is safe to say to
    // them comes through: the family's private guidance and the care team's
    // notes stay out of every conversation.
    const profile = profilePage?.items?.[0] || null;
    if (profile && can("contacts") && profile.profile_reviewed_at) {
      const about = {
        name: trim(profile.preferred_name, 60),
        called: trim(profile.familiar_address, 60),
        pronunciation: trim(profile.pronunciation, 80),
        speaks: (profile.languages || []).map((item) => trim(item, 30)).filter(Boolean).slice(0, 6),
        speak_with: trim(profile.communication_notes, 400),
        background: trim(profile.background || profile.about, 600),
        people: trim(profile.important_people, 600),
        places: (profile.familiar_places || []).map((item) => trim(item, 60)).filter(Boolean).slice(0, 8),
        interests: (profile.interests || []).map((item) => trim(item, 60)).filter(Boolean).slice(0, 8),
        comforting: (profile.comforting_topics || []).map((item) => trim(item, 60)).filter(Boolean).slice(0, 8),
        routine: trim(profile.preferred_routine, 400),
        quiet: [trim(profile.quiet_start, 5), trim(profile.quiet_end, 5)].filter(Boolean).join("–"),
      };
      const filled = Object.fromEntries(
        Object.entries(about).filter(([, value]) => (Array.isArray(value) ? value.length : value)),
      );
      if (Object.keys(filled).length) facts.profile = filled;
    }
  }

  if (wanted.has("memories")) {
    // `retrieveMemories` already ranked and capped these. The patient-visibility
    // filter still runs here, because that rule lives in one place and the
    // retrieval module deliberately applies none of its own.
    facts.memories = filterPatientMemories(memoryRows || []).map((memory) => ({
      id: memory.id,
      title: trim(memory.title, 120),
      when: trim(memory.memory_date, 40),
      place: trim(memory.place, 80),
      people: (memory.people || []).slice(0, 5).map((person) => trim(person, 60)),
      story: trim(memory.body, MEMORY_BODY_LIMIT),
    }));
    if (!facts.memories.length) missing.memories = "none";
  }

  const formatted = formatFacts(facts, missing);
  return { today: now.date, facts, missing, topics: [...wanted], ...formatted };
}
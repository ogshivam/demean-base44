import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireMember, zonedNow } from "@/lib/server/access.server";
import { occursOn } from "@/lib/recurrence";

// The one tool the spoken companion may call. It returns the bounded set of
// facts this person is already allowed to see, and nothing else: no caregiver-
// only memories, no other care space, no transcripts, no free text from a
// request. The answer is small on purpose — it is spoken, not read.
const MEMORY_LIMIT = 8;
const MEMORY_BODY_LIMIT = 400;
const PEOPLE_LIMIT = 12;
const ROUTINE_LIMIT = 12;

const trim = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

export const Route = createFileRoute("/api/companion/context")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        const base44 = context.getBase44();
        let access;
        try {
          access = await requireMember(base44, context.user, "memories", "view");
        } catch (error) {
          return Response.json({ error: "not_allowed" }, { status: error?.status === 401 ? 401 : 403 });
        }

        const db = base44.asServiceRole.entities;
        const timeZone = access.space.timezone || "UTC";

        const [profilePage, memoryPage, routinePage, memberPage, reminderPage, contactPage, healthPage] = await Promise.all([
          db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 }),
          db.Memory.filter(
            {
              care_space_id: access.space.id,
              archived: { $ne: true },
              // Caregiver-only memories are never spoken to the patient.
              visibility: { $ne: "caregiver" },
            },
            { sort: "-created_date", limit: MEMORY_LIMIT },
          ),
          access.can("routines", "view")
            ? db.Routine.filter(
                { care_space_id: access.space.id, archived: { $ne: true }, active: { $ne: false } },
                { limit: ROUTINE_LIMIT },
              )
            : { items: [] },
          db.Member.filter(
            { care_space_id: access.space.id, status: "active" },
            { limit: PEOPLE_LIMIT },
          ),
          access.can("reminders", "view")
            ? db.Reminder.filter({ care_space_id: access.space.id, active: true }, { sort: "time_of_day", limit: 100 })
            : { items: [] },
          // Only numbers a caregiver has chosen to show the patient, and only
          // where the care team holds the contacts permission at all.
          access.can("contacts", "view")
            ? db.TrustedContact.filter(
                {
                  care_space_id: access.space.id,
                  archived: { $ne: true },
                  patient_visible: { $ne: false },
                },
                { sort: "position", limit: 8 },
              )
            : { items: [] },
          // Recorded facts only, and only ones a caregiver marked visible.
          // The companion reads them out; it never interprets them.
          access.can("health", "view")
            ? db.HealthInfo.filter(
                {
                  care_space_id: access.space.id,
                  archived: { $ne: true },
                  patient_visible: { $ne: false },
                },
                { sort: "position", limit: 12 },
              )
            : { items: [] },
        ]);

        const profile = profilePage.items?.[0] || {};

        return Response.json({
          today: zonedNow(timeZone).date,
          patient_name: trim(profile.preferred_name || profile.full_name, 60),
          // An address is only spoken once it has been reviewed, and only to
          // someone allowed to hold the contacts permission.
          home_address:
            access.can("contacts", "view") && profile.address_reviewed_at
              ? trim(profile.home_address, 200)
              : "",
          contacts: access.can("contacts", "view")
            ? (contactPage.items || []).map((contact) => ({
                name: trim(contact.name, 60),
                relation: trim(contact.relation, 40),
                phone: trim(contact.phone, 32),
              }))
            : [],
          health: access.can("health", "view")
            ? (healthPage.items || []).map((fact) => ({
                kind: trim(fact.kind, 20),
                note: trim(fact.title, 90),
                detail: trim(fact.detail, 200),
              }))
            : [],
          people: (memberPage.items || [])
            .filter((member) => member.full_name)
            .map((member) => ({ name: trim(member.full_name, 60), relation: trim(member.relation, 40) })),
          reminders: (reminderPage.items || [])
            .filter((item) => item.archived !== true && occursOn(item, zonedNow(timeZone).date) && item.dismissed_on !== zonedNow(timeZone).date)
            .slice(0, 12)
            .map((item) => ({ title: trim(item.title, 80), time: trim(item.time_of_day, 5), done: item.last_acknowledged_on === zonedNow(timeZone).date })),
          routines: (routinePage.items || [])
            .sort((a, b) => String(a.time_of_day || "").localeCompare(String(b.time_of_day || "")))
            .map((routine) => ({ title: trim(routine.name, 80), time: trim(routine.time_of_day, 5) })),
          memories: (memoryPage.items || []).map((memory) => ({
            title: trim(memory.title, 120),
            when: trim(memory.memory_date, 40),
            place: trim(memory.place, 80),
            people: (memory.people || []).slice(0, 5).map((person) => trim(person, 60)),
            story: trim(memory.body, MEMORY_BODY_LIMIT),
          })),
        });
      },
    },
  },
});
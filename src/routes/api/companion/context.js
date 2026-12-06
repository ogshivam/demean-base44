import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireMember } from "@/lib/server/access.server";
import { buildCompanionFacts } from "@/lib/server/companion-facts.server";
import { topicsForQuestion } from "@/lib/companion-facts";

/**
 * The one tool the spoken companion may call.
 *
 * It returns the bounded set of records this caller is already allowed to see
 * and nothing else: no caregiver-only memory, no unchecked draft, no other care
 * space, no transcript, no free text from a request. Access is resolved from
 * the signed-in user's own membership on every call — a care-space id or a
 * permission in the query string is ignored.
 *
 * `?topic=` (comma separated) or `?query=` narrows the read to what the
 * question is about. With neither, a small default bundle is returned: today's
 * plan, the reviewed address and contacts, the shared health notes, the family
 * and a few memories — each bounded, and all of it checked and visible.
 */

const trim = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

export const Route = createFileRoute("/api/companion/context")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context, request }) => {
        const base44 = context.getBase44();
        let access;
        try {
          access = await requireMember(base44, context.user, "memories", "view");
        } catch (error) {
          return Response.json({ error: "not_allowed" }, { status: error?.status === 401 ? 401 : 403 });
        }

        const db = base44.asServiceRole.entities;
        const url = new URL(request.url);
        const requested = (url.searchParams.get("topic") || "")
          .split(",")
          .map((topic) => topic.trim())
          .filter(Boolean);
        const question = trim(url.searchParams.get("query"), 300);
        const topics = requested.length ? requested : question ? topicsForQuestion(question) : undefined;

        let bundle;
        try {
          bundle = await buildCompanionFacts(access, db, topics, { question });
        } catch {
          // Never leak a query or a record in a failure message.
          return Response.json({ error: "context_unavailable" }, { status: 500 });
        }

        const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 })).items?.[0] || {};

        return Response.json({
          today: bundle.today,
          patient_name: trim(profile.preferred_name || profile.full_name, 60),
          // Only records a caregiver checked and chose to share appear below.
          home_address: bundle.facts.address?.address || "",
          home_address_checked: bundle.facts.address?.reviewed_at || "",
          contacts: bundle.facts.contacts || [],
          health: bundle.facts.health || [],
          people: bundle.facts.people || [],
          reminders: bundle.facts.reminders || [],
          routines: bundle.facts.routines || [],
          memories: bundle.facts.memories || [],
          missing: bundle.missing,
          note: "Everything here was written by the family, checked by a caregiver and shared with this person. Nothing else may be said.",
        });
      },
    },
  },
});
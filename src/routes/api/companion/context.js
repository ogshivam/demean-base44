import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { requireMember } from "@/lib/server/access.server";
import { buildCompanionFacts } from "@/lib/server/companion-facts.server";
import { FACT_TOPICS, contextTopicFrom } from "@/lib/companion-facts";

/**
 * The one tool the spoken companion may call.
 *
 * It returns the bounded set of records this caller is already allowed to see
 * and nothing else: no caregiver-only memory, no unchecked draft, no other care
 * space, no transcript, no free text from a request. Access is resolved from
 * the signed-in user's own membership on every call — a care-space id or a
 * permission in the query string is ignored.
 *
 * A single valid `?topic=` is required to avoid returning unrelated records.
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
        // The platform passes a GET tool's arguments as query parameters; a JSON
        // body is accepted too, so a client that sends them that way is not
        // silently refused. Either way exactly one valid topic is required.
        const queryTopic = url.searchParams.get("topic");
        const body = queryTopic ? null : await request.json().catch(() => null);
        const topic = contextTopicFrom(queryTopic ?? body);
        if (!topic) {
          return Response.json({ error: "valid_topic_required", topics: FACT_TOPICS }, { status: 400 });
        }
        const topics = [topic];

        let bundle;
        try {
          bundle = await buildCompanionFacts(access, db, topics);
        } catch {
          // Never leak a query or a record in a failure message.
          return Response.json({ error: "context_unavailable" }, { status: 500 });
        }

        const profile = (await db.PatientProfile.filter({ care_space_id: access.space.id }, { limit: 1 })).items?.[0] || {};

        return Response.json({
          today: bundle.today,
          patient_name: access.can("contacts", "view") && profile.profile_reviewed_at ? trim(profile.preferred_name || profile.full_name, 60) : "",
          // Only records a caregiver checked and chose to share appear below.
          home_address: bundle.facts.address?.address || "",
          home_address_checked: bundle.facts.address?.reviewed_at || "",
          addresses: bundle.facts.addresses || [],
          contacts: bundle.facts.contacts || [],
          health: bundle.facts.health || [],
          people: bundle.facts.people || [],
          profile: bundle.facts.profile || null,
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
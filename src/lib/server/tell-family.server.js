import { audit, notifyMembers } from "@/lib/server/access.server";

/**
 * "Tell my family."
 *
 * The Today screen's "ask for help" button and the spoken companion both reach
 * the same people the same way, so the wording and the audit trail cannot drift
 * apart. It notifies and audits; it writes nothing into a care record, because
 * what a person says in a conversation is theirs to keep or not.
 */
export async function tellFamily(base44, access, { label, kind = "routine" }) {
  const who = access.member.full_name || "Someone";
  const said = String(label || "").trim().slice(0, 160);
  if (!said) return { ok: false };

  await notifyMembers(base44, access, {
    resource: "reminders",
    action: "view",
    title: "Help asked for",
    body: `${who} asked for help with “${said}”.`,
    kind: "general",
    related_id: "",
  });

  await audit(base44, access, {
    action: "help.requested",
    resource_type: kind,
    resource_id: "",
    summary: `${who} asked for help with “${said}”`,
  });

  return { ok: true };
}

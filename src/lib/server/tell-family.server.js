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

  // The count matters: the companion says "I've let your family know" out loud
  // on the strength of it. A care space whose only other member has been
  // invited but never signed in has nobody to tell, and saying it anyway is a
  // promise to someone who is relying on us to keep it.
  const told = await notifyMembers(base44, access, {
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

  return { ok: told > 0, told };
}

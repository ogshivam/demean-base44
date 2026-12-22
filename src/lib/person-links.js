/**
 * A memory's people are plain named references by default — a relative in a
 * memory never needs an account. `person_links` layers an optional, reviewable
 * link from one of those names to an existing `Member` record, for the names
 * that do turn out to belong to someone with a seat in this care space.
 *
 * A link only ever becomes "confirmed" through a caregiver's own action
 * (`confirmPersonLink` in `src/lib/fns/memories.js`); nothing here, and
 * nothing a suggestion proposes, sets it on creation. That is the "reviewable
 * before accepted" rule: a proposed link starts unconfirmed and stays that way
 * until a person says so.
 */

const MAX_LINKS = 20;

/** Trims, dedupes by member_id, drops anything with neither a name nor a member. */
export function sanitizePersonLinks(links) {
  const seen = new Set();
  const out = [];
  for (const raw of links || []) {
    const name = String(raw?.name || "").trim().slice(0, 60);
    const memberId = String(raw?.member_id || "").trim().slice(0, 80);
    if (!name && !memberId) continue;
    const key = memberId || `name:${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, member_id: memberId, confirmed: memberId ? raw?.confirmed === true : false });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

/** A link counts as confirmed only when it names a member AND has been confirmed. */
export function isConfirmedLink(link) {
  return !!link && !!link.member_id && link.confirmed === true;
}

export function confirmedLinks(links) {
  return (links || []).filter(isConfirmedLink);
}

export const MAX_PERSON_LINKS = MAX_LINKS;

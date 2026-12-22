/**
 * What "excluded from automatic retrieval" means, in one place.
 *
 * Finding T08: a caregiver could keep a memory out of the patient's Moments,
 * but Today's own "memory of the day" picked from an unfiltered list and
 * could still surface the very same memory the caregiver had just hidden.
 * Two call sites decided this independently and drifted. This is the one
 * predicate both call: Moments (`src/lib/fns/moments.js`) applies it to the
 * whole set it rotates through, and Today's automatic pick
 * (`src/lib/fns/today.js`) applies it when choosing the memory of the day —
 * never by filtering the page that routine cues also read from, since a
 * routine's own attached cue photo is not "automatic retrieval" and must
 * keep working even for an excluded memory.
 */
export function isMomentEligible(memory) {
  if (!memory) return false;
  if (memory.archived === true) return false;
  if (memory.visibility === "caregiver") return false;
  if (memory.moment_excluded === true) return false;
  return true;
}

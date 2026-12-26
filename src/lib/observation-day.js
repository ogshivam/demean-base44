/**
 * One caregiver observation per care space per day. No imports, so the rules
 * can be tested on their own.
 */

export const OBSERVATION_TEXT_FIELDS = [
  "memory_concern",
  "communication",
  "mood",
  "sleep",
  "appetite",
  "mobility",
  "functioning",
  "assistance_needed",
  "context",
];

const stamp = (row) => String(row?.updated_date || row?.created_date || "");

/**
 * The row that stands for a day. Earlier saves created a new row every time, so
 * a day can hold several; the most recently written one is the day's record and
 * the others are left untouched as history.
 */
export function pickObservation(rows) {
  return (
    [...(rows || [])].sort((a, b) => stamp(b).localeCompare(stamp(a)) || String(b?.id).localeCompare(String(a?.id)))[0] ||
    null
  );
}

/**
 * Only the fields that were sent are written. A field left out keeps what was
 * already recorded, so saving from a form that never loaded cannot blank a day.
 */
export function observationChanges(data) {
  const changes = {};
  for (const field of OBSERVATION_TEXT_FIELDS) {
    if (typeof data?.[field] === "string") changes[field] = data[field].trim();
  }
  return changes;
}

/** True when the day's record changed after the form in hand was loaded. */
export function observationChangedSince(existing, loadedStamp) {
  if (!existing || !loadedStamp) return false;
  return stamp(existing) !== String(loadedStamp);
}

/**
 * One routine, one day, one log — but the entity API offers no unique index
 * and no compare-and-swap, so a double tap can race two creates through the
 * read-then-write in `fns/routine-log.js`. Rather than pretend that cannot
 * happen, both the read and write paths resolve duplicates the same way.
 *
 * "done" beats "snoozed": marking a routine complete is the stronger, later
 * statement, and silently downgrading it to snoozed would tell the family a
 * finished routine is still outstanding. Within one status the newest wins.
 *
 * Kept free of the `@/` alias and of any server import so it stays unit
 * testable under plain `node --test`.
 */

const rank = (row) => (row?.status === "done" ? 2 : 1);
const stamp = (row) => String(row?.done_at || row?.updated_date || row?.created_date || "");

/** The one row that decides what the screen shows. Order-independent. */
export function pickRoutineLog(rows) {
  return (
    (rows || [])
      .slice()
      .sort((a, b) => rank(b) - rank(a) || stamp(b).localeCompare(stamp(a)) || String(a?.id).localeCompare(String(b?.id)))[0] ||
    null
  );
}

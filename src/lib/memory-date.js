/**
 * What a memory's date is allowed to mean for a timeline.
 *
 * `memory_date` is free text a family typed: "1975-06-02", "1975", "summer",
 * or nothing at all. `new Date("1975")` parses as midnight UTC on 1 January —
 * an estimated year silently becomes an exact day, and the UTC-parse then
 * local-render path can even shift an exact date back by one. Neither
 * `new Date` nor any date library touches a memory date here; everything is
 * string shape and string comparison, so "exact" and "year" and "unknown"
 * stay exactly as certain as the family actually wrote them.
 */

const EXACT = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR = /^(\d{4})$/;

/**
 * Classifies one memory_date string.
 *  - "exact": a real YYYY-MM-DD the family entered.
 *  - "year": only a year is known; the day within it is not.
 *  - "unknown": anything else — blank, "summer", a typo. Never guessed into
 *    a date; the memory simply has no place on an ordered timeline.
 *
 * `sort_key` orders exact and year entries together (a year sorts before any
 * exact date later that year, and after any exact date earlier that year, by
 * padding the missing month/day to the start of the year) without ever
 * claiming the day is known.
 */
export function classifyMemoryDate(value) {
  const raw = String(value || "").trim();
  const exact = EXACT.exec(raw);
  if (exact) {
    return { kind: "exact", year: Number(exact[1]), display: raw, sort_key: raw };
  }
  const year = YEAR.exec(raw);
  if (year) {
    return { kind: "year", year: Number(year[1]), display: raw, sort_key: `${raw}-00-00` };
  }
  return { kind: "unknown", year: null, display: "", sort_key: "" };
}

/**
 * Orders memories with a real recorded date oldest-first, grouped by year;
 * anything unknown is returned separately so it is never placed on the line
 * by a guess.
 */
export function buildTimeline(rows, dateOf = (row) => row.memory_date) {
  const dated = [];
  const undated = [];
  for (const row of rows || []) {
    const classified = classifyMemoryDate(dateOf(row));
    if (classified.kind === "unknown") undated.push(row);
    else dated.push({ row, ...classified });
  }
  dated.sort((a, b) => a.sort_key.localeCompare(b.sort_key));

  const years = [];
  let currentYear = null;
  for (const item of dated) {
    if (!currentYear || currentYear.year !== item.year) {
      currentYear = { year: item.year, items: [] };
      years.push(currentYear);
    }
    currentYear.items.push({ ...item.row, timeline_kind: item.kind, timeline_display: item.display });
  }

  return { years, undated };
}

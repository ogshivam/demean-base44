/**
 * C5: one evidence-linked sentence per activity — a fact, its source and its
 * date, never a trend word. A day nobody logged is simply absent from the
 * denominator; it is never counted as a missed or declined day. `not_observed`
 * rows are excluded from the count for the same reason: an explicit
 * "not observed" is still not a recorded status.
 *
 * No `@/` imports on purpose: `care-observations.js` and
 * `export-build.server.js` both need this, and so does the plain-node test
 * suite, which cannot resolve that alias outside the app's own bundler.
 */
export function describeFunctioning(activities, logs, { from, to } = {}) {
  const byActivity = new Map();
  for (const log of logs) {
    const list = byActivity.get(log.activity_id) || [];
    list.push(log);
    byActivity.set(log.activity_id, list);
  }
  const range = from && to ? ` between ${from} and ${to}` : "";

  return activities.map((activity) => {
    const recorded = (byActivity.get(activity.id) || []).filter((log) => log.status !== "not_observed");
    if (!recorded.length) {
      return {
        activity_id: activity.id,
        name: activity.name,
        text: `${activity.name}: no recorded observations${range}.`,
        records: [],
      };
    }
    const counts = { independent: 0, reminder: 0, assistance: 0 };
    for (const log of recorded) counts[log.status] = (counts[log.status] || 0) + 1;
    const parts = [];
    if (counts.independent) parts.push(`independent on ${counts.independent}`);
    if (counts.reminder) parts.push(`needed a reminder on ${counts.reminder}`);
    if (counts.assistance) parts.push(`needed assistance on ${counts.assistance}`);
    const text = `${activity.name}: ${recorded.length} observation${recorded.length === 1 ? "" : "s"} recorded${range} — ${parts.join(", ")}.`;
    return {
      activity_id: activity.id,
      name: activity.name,
      text,
      records: recorded.map((log) => ({ date: log.on_date, status: log.status })),
    };
  });
}

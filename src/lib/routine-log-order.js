/** Pick one stable latest record if concurrent writes created duplicate day logs. */
export function latestRoutineLog(logs, routineId) {
  return (logs || []).filter((log) => log.routine_id === routineId).sort((a, b) =>
    String(b.created_date || "").localeCompare(String(a.created_date || "")) || String(b.id || "").localeCompare(String(a.id || "")),
  )[0] || null;
}

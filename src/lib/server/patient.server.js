/**
 * Who, in this care space, is the person being cared for?
 *
 * `CareSpace.patient_user_id` is what every scheduled delivery reads, and
 * nothing in this app ever writes it. A patient seat is pre-bound to an email
 * and activates on first sign-in (`access.server.js`), which sets
 * `Member.user_id` and stops there. So a care space can have an active patient
 * member and an empty `patient_user_id` - which is exactly what the live app
 * had on 9 December 2026:
 *
 *   CareSpace.patient_user_id: null
 *   Member: { role: "patient", status: "active", user_id: "6b127a68..." }
 *
 * Every path that delivers something to the person reads that field and skips
 * the space when it is empty - `reminder-dispatch.server.js`,
 * `recover-notices.js`, `talk-invite.server.js`. The scheduler then reports a
 * successful run having done nothing, every five minutes, forever. A family
 * watching the Reminders screen sees the reminder they scheduled, and the
 * person is never told.
 *
 * So the member seat is the fallback, and the field is backfilled when it is
 * found empty, so the care space heals itself on the first tick rather than
 * needing someone to notice.
 */
export async function patientUserId(db, space) {
  if (!space?.id) return "";
  if (space.patient_user_id) return space.patient_user_id;

  const seats = await db.Member.filter(
    { care_space_id: space.id, role: "patient", status: "active" },
    { limit: 2 },
  ).catch(() => null);
  const rows = seats?.items || [];
  // Two active patient seats is not a thing this app creates, and guessing
  // between them would be worse than doing nothing.
  if (rows.length !== 1) return "";
  const userId = rows[0].user_id;
  if (!userId) return "";

  // Best effort: the delivery matters, the backfill is a convenience.
  await db.CareSpace.update(space.id, { patient_user_id: userId }).catch(() => {});
  return userId;
}

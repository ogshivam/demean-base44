import { fail } from "@/lib/server/access.server";

export async function claimReminderRequest(db, access, user, requestId, idempotencyId) {
  if (!requestId) return null;
  if (access.role === "patient" || !idempotencyId) throw fail(403, "A caregiver must confirm the request.");
  const request = await db.ReminderRequest.get(requestId).catch(() => null);
  if (!request || request.care_space_id !== access.space.id) throw fail(404, "Request not found.");
  if (request.status === "accepted" && request.reminder_id) return request.reminder_id;
  if (request.status === "pending") {
    const claim = await db.ReminderRequest.updateMany({ id: request.id, status: "pending" }, { $set: { status: "reviewing", reviewer_user_id: user.id, review_request_id: idempotencyId } });
    if (!claim?.updated) throw fail(409, "This request is no longer pending.");
  } else if (request.status !== "reviewing" || request.reviewer_user_id !== user.id || request.review_request_id !== idempotencyId) {
    throw fail(409, "This request is no longer available to review.");
  }
  return null;
}

export async function completeReminderRequest(db, requestId, userId, reminderId) {
  if (!requestId) return;
  const result = await db.ReminderRequest.updateMany(
    { id: requestId, status: "reviewing", reviewer_user_id: userId },
    { $set: { status: "accepted", reminder_id: reminderId, resolved_at: new Date().toISOString() } },
  );
  if (!result?.updated) throw fail(409, "The reminder was saved, but the request status could not be updated.");
}

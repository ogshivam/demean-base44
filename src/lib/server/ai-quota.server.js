/** Best-effort rolling limit, scoped to one caller and care space. */
export async function reserveAiAttempt(base44, access, user, operation) {
  const jobs = base44.asServiceRole.entities.AIJob;
  const used = await jobs.count({
    care_space_id: access.space.id,
    actor_user_id: user.id,
    job_type: "quota_reservation",
    created_date: { $gte: new Date(Date.now() - 60 * 60 * 1000).toISOString() },
  });
  if (used >= 30) {
    throw Object.assign(new Error("You've reached the assistant's hourly limit. Please try again later."), { status: 429 });
  }
  // A reservation counts even when the provider fails. Count and create are
  // separate operations: concurrent requests can exceed this best-effort cap.
  await jobs.create({
    care_space_id: access.space.id,
    actor_user_id: user.id,
    job_type: "quota_reservation",
    status: "succeeded",
    model: "quota",
    input_summary: operation,
  });
}

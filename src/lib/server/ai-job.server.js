/**
 * Best-effort record of an AI job. Telemetry must never break the feature that
 * produced it, so a failed write is swallowed deliberately.
 */
export async function recordAiJob(base44, access, job) {
  try {
    await base44.asServiceRole.entities.AIJob.create({
      care_space_id: access?.space?.id || "",
      actor_user_id: access?.member?.user_id || "",
      actor_email: access?.member?.email || "",
      job_type: job.job_type,
      status: job.status,
      model: job.model || "automatic",
      input_summary: String(job.input_summary || "").slice(0, 200),
      output_summary: String(job.output_summary || "").slice(0, 300),
      error: String(job.error || "").slice(0, 200),
      source_references: (job.source_references || []).slice(0, 8),
    });
  } catch {
    // Intentionally ignored: an audit trail of AI use must not block the answer.
  }
}
const HOUR = 60 * 60 * 1000;

/**
 * How many AI requests of one kind one person may make in an hour.
 *
 * One number for everything was too blunt, and twenty was too mean for the
 * things a person does repeatedly by ordinary use. A patient browsing her own
 * memories and pressing "listen" on each one reaches twenty in a quiet
 * afternoon; being told to come back later in her own life is a worse outcome
 * than the credits it saves. So the cap is per kind of work, set to a number
 * nobody reaches honestly but a loop reaches in seconds.
 *
 * These bound abuse and runaway loops. They are not a billing control.
 */
export const AI_HOURLY_LIMITS = {
  // Listening to your own memories, one after another. The gentlest thing in
  // the app and the easiest to do many times.
  narration: 60,
  // Writing down a recording. Deliberate, one per recording.
  transcription: 40,
  // Drafting a memory's text, and the companion's own answers.
  elaboration: 40,
  companion_answer: 40,
  // Organising suggestions and reminder parsing, both caregiver-initiated.
  suggestion: 40,
  // The daily briefing and routine advice are cached, so a person asking
  // again usually costs nothing at all.
  briefing: 40,
  routine_advice: 30,
};

/** For a kind of work not named above. */
export const AI_HOURLY_DEFAULT = 40;

export const limitForJob = (jobType) => AI_HOURLY_LIMITS[jobType] ?? AI_HOURLY_DEFAULT;

/**
 * Has this person already spent their hour's worth of AI credits?
 *
 * Every one of these endpoints spends the app owner's credits, and the written
 * companion (`src/lib/fns/companion.js`) has counted its own calls per caller
 * since it was built. The organising, summarising and reminder-parsing
 * endpoints did not: any caregiver holding an ordinary edit permission could
 * call them in a loop and empty the owner's balance. The permission to edit a
 * memory is not a permission to spend the family's money.
 *
 * Counted per care space *and* per person, so one heavy user cannot lock the
 * rest of the family out, and a shared budget is still bounded by the number of
 * people in the space. Fails open: a counting error must not take away a
 * feature the family paid for.
 */
export async function overAiLimit(base44, access, userId, jobType, limit = limitForJob(jobType)) {
  try {
    const used = await base44.asServiceRole.entities.AIJob.count({
      care_space_id: access?.space?.id || "",
      actor_user_id: userId,
      job_type: jobType,
      created_date: { $gte: new Date(Date.now() - HOUR).toISOString() },
    });
    return used >= limit;
  } catch {
    return false;
  }
}

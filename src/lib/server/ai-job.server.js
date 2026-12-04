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
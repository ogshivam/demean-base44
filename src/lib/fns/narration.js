import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireMember } from "@/lib/server/access.server";
import { overAiLimit, recordAiJob } from "@/lib/server/ai-job.server";

/**
 * Read one approved memory aloud with the app's speech service.
 *
 * Only the title and the written body are spoken — never tags, caregiver
 * notes, review notes or audit history — and the script is capped so one
 * request can never spend an unbounded amount.
 */
export const narrateMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    const memory = await db.Memory.get(data.memory_id).catch(() => null);
    const visible =
      memory &&
      memory.care_space_id === access.space.id &&
      memory.archived !== true &&
      (access.role !== "patient" || memory.visibility !== "caregiver");
    if (!visible) throw fail(404, "That memory could not be found.");

    const title = (memory.title || "").trim().slice(0, 120);
    const body = (memory.body || "").trim().slice(0, 780);
    const place = (memory.place || "").trim().slice(0, 60);
    const script = [title, body, place ? `From ${place}.` : ""].filter(Boolean).join(". ");

    if (!script.trim()) throw fail(400, "There is nothing written here to read aloud yet.");

    // Reading aloud spends the owner's credits, and the only gate above is
    // "may view memories" - which a patient has, on every memory, from the
    // page they spend most of their time on. Counted in the same per-person
    // bucket as writing a recording down: both are speech work, and nobody
    // does twenty of either in an hour by honest use.
    //
    // ponytail: shares the "transcription" job type because the AIJob enum
    // lives in base44/entities/AIJob.jsonc, which this repo must not edit.
    // Add a "narration" value there and switch this line if the two ever
    // need separate budgets.
    if (await overAiLimit(base44, access, context.user.id, "transcription")) {
      throw fail(429, "A good many memories have been read aloud in the last hour. Please try again a little later.");
    }

    try {
      const speech = await base44.asServiceRole.integrations.Core.GenerateSpeech({
        text: script.slice(0, 900),
        voice: "honey",
      });
      await recordAiJob(base44, access, {
        job_type: "transcription",
        status: "succeeded",
        input_summary: `Read aloud: ${title}`,
        output_summary: "Speech generated",
      });
      return { url: speech.url, script, kind: "speech" };
    } catch {
      // No speech service configured: the page falls back to the device voice.
      return { url: "", script, kind: "none" };
    }
  });
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireMember } from "@/lib/server/access.server";
import { reserveAiAttempt } from "@/lib/server/ai-quota.server";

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

    await reserveAiAttempt(base44, access, context.user, "memory narration");
    try {
      const speech = await base44.asServiceRole.integrations.Core.GenerateSpeech({
        text: script.slice(0, 900),
        voice: "honey",
      });
      return { url: speech.url, script, kind: "speech" };
    } catch {
      // No speech service configured: the page falls back to the device voice.
      return { url: "", script, kind: "none" };
    }
  });

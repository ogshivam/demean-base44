import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireMember, zonedNow } from "@/lib/server/access.server";
import { recordAiJob } from "@/lib/server/ai-job.server";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const RECURRENCE = ["once", "daily", "weekly"];
const PRIORITY = ["low", "normal", "high"];

/**
 * Turns one sentence into a proposed reminder. It never saves anything: the
 * caregiver reads the proposal and confirms it. When the sentence does not say
 * enough — no time, or no date for a one-off — it asks instead of guessing.
 */
export const parseReminderRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ text: z.string().min(3).max(300) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "create");
    const now = zonedNow(access.space.timezone || "UTC");
    const today = `${WEEKDAY_NAMES[now.weekday]} ${now.date}`;

    const prompt = [
      "You turn one sentence into a reminder for a family caring for someone living with dementia.",
      `Today is ${today}. The care space's time zone is ${now.timeZone}. "Tomorrow" means the day after ${now.date}.`,
      "",
      "Rules:",
      "- Use only what the sentence says. Never invent a person, place, time or detail.",
      "- title: what to be reminded of, at most 60 characters, plain words, with no time or date inside it.",
      "- note: extra context taken from the sentence, at most 200 characters. Otherwise an empty string.",
      "- time_of_day: 24-hour HH:MM. If the sentence gives no time of day, return an empty string and set understood to false.",
      "- date: for a one-off, YYYY-MM-DD worked out from today (for example \"tomorrow\", \"on Friday\", \"next week\").",
      "  If no date can be worked out for a one-off, return an empty string and set understood to false.",
      "- recurrence: \"once\", \"daily\" or \"weekly\". \"Every day\" is daily; \"every Monday\" is weekly.",
      "- weekday: 0 for Sunday through 6 for Saturday when weekly, otherwise -1.",
      "- priority: \"high\" only if the sentence says it is urgent or important, \"low\" if it says it is minor, otherwise \"normal\".",
      "- question: when understood is false, ONE short plain question that would supply the missing detail,",
      "  for example \"What time should I remind you?\". Otherwise an empty string.",
      "",
      "Return only the JSON.",
      "",
      `The sentence: ${data.text.trim()}`,
    ].join("\n");

    let result;
    try {
      result = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: {
          type: "object",
          properties: {
            understood: { type: "boolean" },
            title: { type: "string" },
            note: { type: "string" },
            time_of_day: { type: "string" },
            recurrence: { type: "string" },
            weekday: { type: "integer" },
            date: { type: "string" },
            priority: { type: "string" },
            question: { type: "string" },
          },
          required: ["understood", "title", "note", "time_of_day", "recurrence", "weekday", "date", "priority", "question"],
        },
      });
    } catch (error) {
      await recordAiJob(base44, access, {
        job_type: "suggestion",
        status: "failed",
        input_summary: data.text,
        error: error?.message,
      });
      throw fail(503, "The reminder helper could not be reached just now. You can still add the reminder by hand.");
    }

    const title = String(result?.title || "").trim().slice(0, 120);
    const note = String(result?.note || "").trim().slice(0, 300);
    const time = String(result?.time_of_day || "").trim();
    const date = String(result?.date || "").trim();
    const recurrence = RECURRENCE.includes(result?.recurrence) ? result.recurrence : "once";
    const priority = PRIORITY.includes(result?.priority) ? result.priority : "normal";
    const weekdayRaw = Number(result?.weekday);
    const weekday = Number.isInteger(weekdayRaw) && weekdayRaw >= 0 && weekdayRaw <= 6 ? weekdayRaw : 1;

    // The model's own "understood" is only trusted as far as the shape allows.
    const complete =
      result?.understood === true &&
      !!title &&
      TIME_RE.test(time) &&
      (recurrence !== "once" || DATE_RE.test(date));

    await recordAiJob(base44, access, {
      job_type: "suggestion",
      status: "succeeded",
      input_summary: data.text,
      output_summary: complete ? `${title} at ${time}` : "asked for more detail",
    });

    if (!complete) {
      return {
        understood: false,
        reminder: null,
        question:
          String(result?.question || "").trim().slice(0, 160) || "What time should I remind you, and on which day?",
      };
    }

    await audit(base44, access, {
      action: "ai.reminder_proposed",
      resource_type: "reminder",
      resource_id: "",
      summary: `A reminder was proposed from a sentence: ${title}`,
    });

    return {
      understood: true,
      question: "",
      reminder: { title, note, time_of_day: time, recurrence, weekday, date, priority },
    };
  });
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireMember, zonedNow } from "@/lib/server/access.server";
import { overAiLimit, recordAiJob } from "@/lib/server/ai-job.server";
import { isDateString } from "@/lib/recurrence";
import { LANGUAGES, answerInLanguage, understandAnyLanguage } from "@/lib/languages";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const RECURRENCE = ["once", "daily", "weekly", "monthly", "custom"];
const INTERVAL_UNITS = ["days", "weeks", "months"];
const PRIORITY = ["low", "normal", "high"];

/**
 * Turns one sentence into a proposed reminder. It never saves anything: the
 * caregiver reads the proposal and confirms it. When the sentence does not say
 * enough — no time, or no date for a one-off — it asks instead of guessing.
 */
export const parseReminderRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ text: z.string().min(3).max(300), language: z.enum(LANGUAGES).default("en") }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "reminders", "create");

    // This one already recorded its jobs; it just never counted them.
    if (await overAiLimit(base44, access, context.user.id, "suggestion")) {
      throw fail(429, "A few reminders have been worked out in the last hour. Please try again a little later.");
    }

    const now = zonedNow(access.space.timezone || "UTC");
    const today = `${WEEKDAY_NAMES[now.weekday]} ${now.date}`;
    // Relative requests ("in two hours") can only be worked out from the time
    // it is now, in the care space's own time zone.
    const clock = `${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`;

    const prompt = [
      "You turn one sentence into a reminder for a family caring for someone living with dementia.",
      understandAnyLanguage(),
      // The title and note are read back on the patient's own Today screen, so
      // they have to be in the language that screen is in - not the language
      // the caregiver happened to dictate in. The clarifying question goes to
      // the caregiver, in the same language, because it is a question about
      // what they just said.
      answerInLanguage(data.language),
      `Today is ${today}. The care space's time zone is ${now.timeZone}. "Tomorrow" means the day after ${now.date}.`,
      `The current local time is ${clock}.`,
      "",
      "Rules:",
      "- Use only what the sentence says. Never invent a person, place, time or detail.",
      "- title: what to be reminded of, at most 60 characters, plain words, with no time or date inside it.",
      "  If the sentence never says what to be reminded of, set understood to false and ask what the reminder is for —",
      "  never make a title up.",
      "- note: extra context taken from the sentence, at most 200 characters. Otherwise an empty string.",
      "- time_of_day: 24-hour HH:MM. If the sentence gives no time of day, return an empty string and set understood to false.",
      "- \"In two hours\" means the time that many hours from now, moving on to the next day if it passes midnight.",
      "- date: for a one-off or a custom repeat, YYYY-MM-DD worked out from today",
      "  (for example \"tomorrow\", \"on Friday\", \"next week\"). For a custom repeat this is the day it starts",
      "  counting from — \"every second Sunday\" starts on the next Sunday.",
      "  If no date can be worked out for one of those, return an empty string and set understood to false.",
      "- end_date: for a repeat that the sentence says stops (\"for the next ten days\", \"until Friday\",",
      "  \"for a week\"), the last day it should fire, YYYY-MM-DD worked out from today. If the sentence",
      "  does not say it stops, return an empty string. Never return an end date for a one-off.",
      "- recurrence: \"once\", \"daily\", \"weekly\", \"monthly\" or \"custom\".",
      "  \"Every day\" is daily; \"every Monday\" is weekly; \"on the 15th of each month\" is monthly;",
      "  \"every second Sunday\" or \"every three days\" is custom.",
      "- weekday: 0 for Sunday through 6 for Saturday when weekly, otherwise -1.",
      "- month_day: 1 to 31 when monthly, otherwise 0.",
      "- interval_unit: \"days\", \"weeks\" or \"months\" when custom, otherwise \"days\".",
      "- interval_count: how many of that unit when custom (\"every second Sunday\" is 2), otherwise 1.",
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
            month_day: { type: "integer" },
            interval_unit: { type: "string" },
            interval_count: { type: "integer" },
            date: { type: "string" },
            end_date: { type: "string" },
            priority: { type: "string" },
            question: { type: "string" },
          },
          required: [
            "understood",
            "title",
            "note",
            "time_of_day",
            "recurrence",
            "weekday",
            "month_day",
            "interval_unit",
            "interval_count",
            "date",
            "end_date",
            "priority",
            "question",
          ],
        },
      });
    } catch (error) {
      await recordAiJob(base44, access, {
        job_type: "suggestion",
        status: "failed",
        input_summary: "Reminder proposal requested",
        error: error?.message,
      });
      throw fail(503, "The reminder helper could not be reached just now. You can still add the reminder by hand.");
    }

    const title = String(result?.title || "").trim().slice(0, 120);
    const note = String(result?.note || "").trim().slice(0, 300);
    const time = String(result?.time_of_day || "").trim();
    const date = String(result?.date || "").trim();
    const endDateRaw = String(result?.end_date || "").trim();
    const recurrence = RECURRENCE.includes(result?.recurrence) ? result.recurrence : "once";
    const priority = PRIORITY.includes(result?.priority) ? result.priority : "normal";
    const weekdayRaw = Number(result?.weekday);
    const weekday = Number.isInteger(weekdayRaw) && weekdayRaw >= 0 && weekdayRaw <= 6 ? weekdayRaw : 1;
    const monthDayRaw = Number(result?.month_day);
    const monthDay = Number.isInteger(monthDayRaw) && monthDayRaw >= 1 && monthDayRaw <= 31 ? monthDayRaw : 1;
    const intervalUnit = INTERVAL_UNITS.includes(result?.interval_unit) ? result.interval_unit : "days";
    const intervalRaw = Number(result?.interval_count);
    const intervalCount = Number.isInteger(intervalRaw) && intervalRaw >= 1 && intervalRaw <= 365 ? intervalRaw : 1;

    // A one-off and a custom repeat both need a day to stand on.
    const dated = recurrence === "once" || recurrence === "custom";

    // A date already past can never come round again: occursOn is false for
    // every future day, so the reminder would be saved, listed as active and
    // never fire. Treat it as not understood and ask rather than guess which
    // year or month the person meant.
    const datePast = dated && DATE_RE.test(date) && date < now.date;

    // An end date is only kept when it is a real date, not on a one-off, not
    // already gone and not before the day the repeat starts. Anything else is
    // dropped rather than questioned: "no end date" means the reminder keeps
    // going, which is the safe reading of a sentence that never mentioned one.
    const endDate =
      recurrence !== "once" &&
      DATE_RE.test(endDateRaw) &&
      isDateString(endDateRaw) &&
      endDateRaw >= now.date &&
      (!DATE_RE.test(date) || endDateRaw >= date)
        ? endDateRaw
        : "";

    // The model's own "understood" is only trusted as far as the shape allows.
    const complete =
      result?.understood === true && !!title && TIME_RE.test(time) && (!dated || DATE_RE.test(date)) && !datePast;

    await recordAiJob(base44, access, {
      job_type: "suggestion",
      status: "succeeded",
      input_summary: "Reminder proposal requested",
      output_summary: complete ? "Reminder draft prepared" : "More detail requested",
    });

    if (!complete) {
      return {
        understood: false,
        reminder: null,
        question: datePast
          ? `That date (${date}) has already passed, so the reminder would never come round. Which day did you mean?`
          : String(result?.question || "").trim().slice(0, 160) || "What time should I remind you, and on which day?",
      };
    }

    await audit(base44, access, {
      action: "ai.reminder_proposed",
      resource_type: "reminder",
      resource_id: "",
      summary: "A reminder was proposed",
    });

    return {
      understood: true,
      question: "",
      reminder: {
        title,
        note,
        time_of_day: time,
        recurrence,
        weekday,
        month_day: monthDay,
        interval_unit: intervalUnit,
        interval_count: intervalCount,
        date,
        end_date: endDate,
        priority,
      },
    };
  });
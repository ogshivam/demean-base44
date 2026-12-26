import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listReminderDrafts, resolveReminderDraft } from "@/lib/fns/reminder-drafts";
import { saveReminder } from "@/lib/fns/reminders";
import { forgetReminderRequest, reminderRequestId } from "@/lib/reminder-request-id";
import { useLanguage } from "@/lib/language";
import { speechLanguageTag } from "@/lib/languages";
import QueryError from "@/components/common/QueryError";

// Native Intl, not a hand-rolled weekday-name table: it already knows the
// Hindi and Marathi weekday names, and stays correct if a fourth language
// joins without another translation key.
const weekdayName = (language, weekday) =>
  new Intl.DateTimeFormat(speechLanguageTag(language), { weekday: "long" }).format(
    new Date(Date.UTC(2024, 0, 7 + (Number(weekday) || 0))), // 2024-01-07 is a Sunday
  );

const UNIT_KEY = { days: "unitDays", weeks: "unitWeeks", months: "unitMonths" };

function repeatWords(draft, t, language) {
  if (draft.recurrence === "daily") return t("everyDay");
  if (draft.recurrence === "weekly") return t("repeatEveryWeekday", { weekday: weekdayName(language, draft.weekday) });
  if (draft.recurrence === "monthly") return t("repeatEveryMonthDay", { day: draft.month_day || 1 });
  if (draft.recurrence === "custom")
    return t("repeatEveryInterval", { count: draft.interval_count, unit: t(UNIT_KEY[draft.interval_unit] || "unitDays") });
  return draft.date ? t("repeatOnceOn", { date: draft.date }) : t("repeatOnce");
}

/**
 * A reminder the companion wrote down while talking. It is a draft and nothing
 * more: the person edits what is wrong and saves it themselves, or puts it
 * away. Saving goes through the same server path as any other reminder, with a
 * request id, so a retry cannot create it twice.
 */
export default function CompanionReminderDraftCard({ initial }) {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  // Today brings any draft with the rest of the day; on other screens the card
  // still asks for itself.
  const { data, isError, error: loadFailure, refetch } = useQuery({
    queryKey: ["reminder-drafts"],
    queryFn: () => listReminderDrafts(),
    initialData: initial,
  });
  const draft = data?.items?.[0] || null;

  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!draft) return;
    setTitle(draft.title);
    setTime(draft.time_of_day);
    setDate(draft.date);
    setError("");
  }, [draft?.id]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["reminder-drafts"] });
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
    queryClient.invalidateQueries({ queryKey: ["today"] });
  };

  const resolve = useMutation({
    mutationFn: (payload) => resolveReminderDraft({ data: payload }),
    onSuccess: refresh,
    // "Not now" used to fail silently: the card stayed on screen with no word
    // about why, so the person pressed it again and again.
    onError: () => setError(t("reminderDraftSaveFailed")),
  });

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        title: title.trim(),
        note: draft.note || "",
        time_of_day: time,
        recurrence: draft.recurrence,
        weekday: draft.weekday,
        month_day: draft.month_day,
        interval_unit: draft.interval_unit,
        interval_count: draft.interval_count,
        date: draft.recurrence === "once" || draft.recurrence === "custom" ? date : "",
        priority: draft.priority,
        requires_ack: true,
        active: true,
      };
      const { requestId, storageKey } = await reminderRequestId(fields);
      const saved = await saveReminder({ data: { ...fields, request_id: requestId } });
      forgetReminderRequest(storageKey);
      await resolveReminderDraft({ data: { draft_id: draft.id, outcome: "saved", reminder_id: saved.id } });
      return saved;
    },
    onSuccess: refresh,
    onError: () => setError(t("reminderDraftSaveFailed")),
  });

  if (isError) return <QueryError error={loadFailure} retry={refetch} />;

  if (!data?.can_create || !draft) return null;

  const ready = title.trim().length > 0 && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);


  return (
    <section
      aria-labelledby="companion-draft"
      className="rounded-3xl border border-primary/25 bg-card px-5 py-6 shadow-soft"
    >
      <div className="flex items-start gap-3">
        <CalendarClock className="mt-1 h-5 w-5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden="true" />
        <div>
          <h2 id="companion-draft" className="text-xl font-semibold text-foreground">
            {t("adaWroteThisDown")}
          </h2>
          <p className="mt-1 text-base leading-relaxed text-muted-foreground">
            {t("nothingSavedUntilYouSave")}
          </p>
          {draft.spoken_text ? (
            <p className="mt-2 text-base italic text-muted-foreground">“{draft.spoken_text}”</p>
          ) : null}
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="draft-title">{t("remindMeTo")}</Label>
          <Input
            id="draft-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            className="h-14 rounded-2xl text-lg"
          />
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="draft-time">{t("draftAtLabel")}</Label>
            <Input
              id="draft-time"
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className="h-14 w-36 rounded-2xl text-lg"
            />
          </div>
          {draft.recurrence === "once" || draft.recurrence === "custom" ? (
            <div className="space-y-2">
              <Label htmlFor="draft-date">{t("draftOnLabel")}</Label>
              <Input
                id="draft-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-14 w-48 rounded-2xl text-lg"
              />
            </div>
          ) : null}
          <p className="pb-4 text-base text-muted-foreground">{repeatWords(draft, t, language)}</p>
        </div>

        {error ? (
          <p role="alert" className="text-base text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            className="min-h-[3.5rem] flex-1 rounded-2xl text-lg"
            disabled={!ready || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? t("saving") : t("saveThisReminder")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-[3.5rem] flex-1 rounded-2xl text-lg"
            disabled={resolve.isPending || save.isPending}
            onClick={() => resolve.mutate({ draft_id: draft.id, outcome: "dismissed" })}
          >
            {t("notNow")}
          </Button>
        </div>
      </div>
    </section>
  );
}
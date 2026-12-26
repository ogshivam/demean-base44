import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Images, Mic, MonitorSmartphone, Puzzle, Sparkles } from "lucide-react";
import CheckInCard from "@/components/patient/CheckInCard";
import CompanionCallCard from "@/components/patient/CompanionCallCard";
import CompanionReminderDraftCard from "@/components/patient/CompanionReminderDraftCard";
import DayTimeline from "@/components/patient/DayTimeline";
import LiveStatus from "@/components/patient/LiveStatus";
import NotificationSetup from "@/components/patient/NotificationSetup";
import NotificationPreferences from "@/components/notifications/NotificationPreferences";
import ReminderNudge from "@/components/patient/ReminderNudge";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/AuthContext";
import { formatDateLong } from "@/lib/datetime";
import { acknowledgeReminder, dismissReminder, snoozeReminder } from "@/lib/fns/reminders";
import { withEffectiveTimes, zonedClock } from "@/lib/dayBuckets";
import GuidedRoutineView from "@/components/patient/routines/GuidedRoutineView";
import { askForHelp, completeRoutine, saveGuidedStep, snoozeRoutine } from "@/lib/fns/routine-log";
import { getToday, getTodayExtras } from "@/lib/fns/today";
import { useCareSpace } from "@/lib/useCareSpace";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useOfflineCopy } from "@/lib/useOfflineCopy";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/today")({
  head: () => ({ meta: [{ title: "Today — Demean" }] }),
  // `?call=1` is what the "A minute to talk?" notification links to, so a tap
  // on the notice opens the conversation itself. Anything else in `call` is
  // dropped rather than rejected: a mangled link should still show Today.
  //
  // `true` has to be accepted alongside "1" and 1, and that is not belt and
  // braces. The router validates its own serialised output again: ?call=1
  // became {call: true}, which was written back as ?call=true and validated a
  // second time, and without this clause that second pass turned the flag off
  // and the notification opened a screen with nothing happening on it.
  validateSearch: (search) => ({
    call: search?.call === "1" || search?.call === 1 || search?.call === true,
  }),
  component: PatientTodayPage,
});

function PatientTodayPage() {
  const { call } = Route.useSearch();
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: bootstrap } = useCareSpace();
  const {
    data: live,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["today"],
    queryFn: () => getToday(),
    // A resting reminder has to come back on its own: this screen is often
    // left open all day and the patient will not think to reload it. Five
    // minutes, not one: every tick re-runs the whole screen's reads, and a
    // minute's worth of them was enough to trip the request limit.
    refetchInterval: 300_000,
    // Coming back to this screen within two minutes reuses the day already
    // loaded instead of re-reading all of it; every action still invalidates
    // it, and the interval above keeps a resting screen fresh.
    staleTime: 120_000,
  });
  // The check-in, notification choices, the companion card's setup and any
  // reminder the companion wrote down arrive together, in one call. As four
  // separate calls they re-resolved access four times per screen load, and
  // opening Today a few times in a minute was enough to be refused.
  const extras = useQuery({
    queryKey: ["today-extras"],
    queryFn: () => getTodayExtras(),
    staleTime: 120_000,
  });

  // The saved copy belongs to one account in one care space; until both are
  // known it is neither read nor written.
  const scope =
    user?.id && bootstrap?.membership ? `${user.id}:${bootstrap.membership.care_space_id}` : null;
  const saved = useOfflineCopy("demean:today", live, scope);
  const data = live || saved?.data || null;

  const coverIds = [
    data?.memory?.cover_asset_id,
    ...(data?.routines || []).map((routine) => routine.cue?.cover_asset_id),
  ].filter(Boolean);
  const urls = useMediaUrls(coverIds);

  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(null);
  const [guidedRoutine, setGuidedRoutine] = useState(null);
  // A caregiver opening this screen is looking at it, not using it. Their
  // account may mark things done, so every button here used to work for them
  // and a tap while showing someone the screen recorded a tablet as taken.
  // The preview is read-only until they say, in so many words, that they are
  // acting for the person; what they then do is recorded under their own name.
  const preview = !!bootstrap?.membership && bootstrap.membership.role !== "patient";
  const [onBehalf, setOnBehalf] = useState(false);
  const mayAct = !preview || onBehalf;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["today"] });

  // "Done" only appears once the server has confirmed it, and a failure says so
  // plainly and offers the very same action again.
  const done = useMutation({
    mutationFn: (item) =>
      item.kind === "routine"
        ? completeRoutine({ data: { routine_id: item.id } })
        : acknowledgeReminder({ data: { reminder_id: item.id } }),
    onSuccess: (_result, item) => {
      setFailed(null);
      setNote(`${item.title} — ${t("markedDone")}`);
      refresh();
    },
    onError: (_error, item) => {
      setNote("");
      setFailed({ item, action: "done" });
    },
  });

  const snooze = useMutation({
    mutationFn: (item) =>
      item.kind === "routine"
        ? snoozeRoutine({ data: { routine_id: item.id, minutes: 30 } })
        : snoozeReminder({ data: { reminder_id: item.id, minutes: 30 } }),
    onSuccess: (_result, item) => {
      setFailed(null);
      setNote(`${item.title} — ${t("backInHalfHour")}`);
      refresh();
    },
    onError: (_error, item) => {
      setNote("");
      setFailed({ item, action: "snooze" });
    },
  });

  const notToday = useMutation({
    mutationFn: (item) => dismissReminder({ data: { reminder_id: item.id } }),
    onSuccess: (_result, item) => {
      setFailed(null);
      setNote(`${item.title} — ${t("setAsideForToday")}`);
      refresh();
    },
    onError: () => setNote(t("thatCouldNotBeSetAside")),
  });

  const help = useMutation({
    mutationFn: (item) => askForHelp({ data: { label: item.title, kind: item.kind } }),
    // A 200 is not the same as somebody having been told. When the care space
    // has nobody reachable, say so plainly instead of leaving them waiting for
    // help that is not coming.
    onSuccess: (result) => setNote(result?.ok ? t("helpAsked") : t("helpNobodyToTell")),
    onError: () => setNote(t("helpFailed")),
  });

  const saveStep = useMutation({
    mutationFn: ({ routine_id, step }) => saveGuidedStep({ data: { routine_id, step } }),
  });

  const completeGuided = useMutation({
    mutationFn: ({ routine_id, assistance_level }) =>
      completeRoutine({ data: { routine_id, assistance_level, completion_source: "guided" } }),
    onSuccess: (_result, variables) => {
      setGuidedRoutine(null);
      setNote(`${variables.title} — ${t("markedDone")}`);
      refresh();
    },
    onError: () => setNote(t("notSaved")),
  });

  if (isLoading && !data) {
    return (
      <div className="space-y-5 pt-2" aria-busy="true">
        <LiveStatus>{t("opening")}</LiveStatus>
        <Skeleton className="h-12 w-64 rounded-xl" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6 pt-2">
        <h1 className="font-display text-4xl leading-tight text-foreground">{t("today")}</h1>
        <p className="rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
          {isError ? t("todayUnreachable") : t("nothingHere")}
        </p>
        {isError ? (
          <Button
            className="min-h-[3.5rem] w-full rounded-2xl text-lg"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["today"] })}
          >
            {t("retry")}
          </Button>
        ) : null}
      </div>
    );
  }

  const now = Date.now();
  // The device clock, read in the care space's time zone. The payload's own
  // `minutes` is the moment it was loaded, which on a screen left open all day
  // — or an offline copy — is hours ago.
  const clock = zonedClock(now, data.timezone);
  const minutes = clock?.minutes ?? data.minutes ?? 0;
  // A saved copy from another day is not today's plan.
  const outdated = !!clock && !!data.date && clock.date !== data.date;
  const timeline = withEffectiveTimes([
    ...data.reminders.map((reminder) => ({
      key: `reminder-${reminder.id}`,
      kind: "reminder",
      id: reminder.id,
      title: reminder.title,
      note: reminder.note,
      time_of_day: reminder.time_of_day,
      done: reminder.acknowledged_today,
      priority: reminder.priority,
      actionable: reminder.requires_ack !== false,
      canAct: mayAct && !!data.can.acknowledge,
      snoozed_until: reminder.snoozed_until || "",
      steps: [],
      cue: null,
    })),
    ...(data.routines || []).map((routine) => ({
      key: `routine-${routine.id}`,
      kind: "routine",
      id: routine.id,
      title: routine.name,
      note: routine.description,
      time_of_day: routine.time_of_day,
      done: routine.done_today,
      actionable: true,
      canAct: mayAct && !!data.can.routines,
      snoozed_until: routine.snoozed_until || "",
      steps: routine.steps,
      cue: routine.cue,
      guided: routine.guided === true,
      current_step: routine.current_step || 0,
    })),
  // A snoozed item used to be dropped from the list entirely, so "remind me
  // later" made the card vanish with nothing in its place. It stays, marked,
  // showing when it comes back, and sorted to the time it comes back at.
  ], minutes, now);

  const busy = done.isPending || snooze.isPending || help.isPending || notToday.isPending;

  return (
    <div className="space-y-8 pt-2">
      {live ? null : (
        <p role="status" className="rounded-2xl border border-accent/40 bg-accent/[0.08] px-5 py-3 text-base leading-relaxed text-foreground/80">
          {t(outdated ? "savedFromAnotherDay" : "offlineNotice")}
        </p>
      )}
      {preview ? (
        <div role="status" data-preview={onBehalf ? "acting" : "read-only"} className="rounded-2xl border border-border bg-secondary/50 px-5 py-4">
          <p className="text-base leading-relaxed text-foreground">
            {t(onBehalf ? "previewActingOnBehalf" : "previewReadOnly", { name: data.patient.preferred_name || t("yourPersonFallback") })}
          </p>
          <Button variant="outline" className="mt-3 min-h-11 rounded-xl" onClick={() => setOnBehalf((value) => !value)}>
            {t(onBehalf ? "previewStopActing" : "previewActOnBehalf")}
          </Button>
        </div>
      ) : null}
      <header>
        <p className="text-lg font-medium text-muted-foreground">{formatDateLong(new Date(), data.timezone, language)}</p>
        <h1 className="mt-2 font-display text-3xl leading-tight text-foreground sm:text-4xl">
          {t(data.greeting_key)}, {data.patient.preferred_name || t("friendFallback")}.
        </h1>
        {data.patient.daily_note ? (
          <p className="mt-3 text-xl leading-relaxed text-foreground/80">{data.patient.daily_note}</p>
        ) : null}
      </header>

      {/* One column on a phone, in the order it has always been in. From
          1024px up — a tablet turned sideways, a laptop — the day keeps the
          wide column and the supporting things that used to be a long scroll
          below it (today's memory, the three doors out) move alongside it, so
          the whole screen is visible without scrolling at all. The column is
          never merely stretched: `minmax(0,…)` keeps the day from growing
          past a comfortable measure. */}
      <div className="space-y-8 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-8">
      <section aria-labelledby="today-plan">
        <h2 id="today-plan" className="text-lg font-semibold text-foreground">
          {t("yourDay")}
        </h2>
        <DayTimeline
          items={timeline}
          minutes={minutes}
          urls={urls}
          busy={busy}
          onDone={(item) => done.mutate(item)}
          onSnooze={(item) => snooze.mutate(item)}
          onHelp={(item) => help.mutate(item)}
          onNotToday={mayAct && data.can.acknowledge ? (item) => notToday.mutate(item) : undefined}
          onGuided={(item) => { help.reset(); setGuidedRoutine(item); }}
        />

        {failed ? (
          <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-5 py-4">
            <p className="text-lg font-medium text-foreground">{t("notSaved")}</p>
            <p className="mt-1 text-base leading-relaxed text-muted-foreground">
              “{failed.item.title}” {t(failed.action === "snooze" ? "notSnoozed" : "notDone")}
            </p>
            <Button
              onClick={() => failed.action === "snooze" ? snooze.mutate(failed.item) : done.mutate(failed.item)}
              disabled={done.isPending || snooze.isPending}
              className="mt-4 min-h-[3.5rem] w-full rounded-2xl text-lg"
            >
              {t("retry")}
            </Button>
          </div>
        ) : null}

        <LiveStatus>{note}</LiveStatus>
      </section>

      {guidedRoutine ? (
        <GuidedRoutineView
          open={!!guidedRoutine}
          onOpenChange={(value) => { if (!value) setGuidedRoutine(null); }}
          routine={{ id: guidedRoutine.id, name: guidedRoutine.title, steps: guidedRoutine.steps, cue: guidedRoutine.cue }}
          url={guidedRoutine.cue?.cover_asset_id ? urls[guidedRoutine.cue.cover_asset_id] : ""}
          initialStep={guidedRoutine.current_step}
          busy={saveStep.isPending || help.isPending || completeGuided.isPending}
          helpStatus={
            help.isPending
              ? t("helpAsking")
              : help.isSuccess
                ? help.data?.ok
                  ? t("helpAsked")
                  : t("helpNobodyToTell")
                : help.isError
                  ? t("helpFailed")
                  : ""
          }
          onSaveStep={(step) => saveStep.mutate({ routine_id: guidedRoutine.id, step })}
          onHelp={() => help.mutate(guidedRoutine)}
          onComplete={(assistance_level) =>
            completeGuided.mutate({ routine_id: guidedRoutine.id, assistance_level, title: guidedRoutine.title })
          }
        />
      ) : null}

      {/* Held until the one call that carries them answers, so no card opens a
          request of its own on the way in. If that call fails, they fall back
          to asking for themselves. */}
      {extras.isLoading ? null : (
        <>
          <CompanionCallCard autoStart={call} initial={extras.data?.companion_voice} />

          <CompanionReminderDraftCard initial={extras.data?.reminder_drafts} />

          <CheckInCard initial={extras.data?.checkIn} />
        </>
      )}
        </div>

        <aside className="space-y-8">
      {data.can.memories ? (
        <section aria-labelledby="today-memory">
          <h2 id="today-memory" className="text-lg font-semibold text-foreground">
            {t("memoryToday")}
          </h2>
          {data.memory ? (
            <Link
              to="/patient/memories/$memoryId"
              params={{ memoryId: data.memory.id }}
              className="mt-4 block overflow-hidden rounded-3xl border border-border bg-card transition-shadow hover:shadow-soft"
            >
              <div className="aspect-[4/3] w-full bg-secondary">
                {urls[data.memory.cover_asset_id] ? (
                  <Image src={urls[data.memory.cover_asset_id]} alt={data.memory.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
                    <Images className="h-10 w-10" strokeWidth={1.2} />
                  </div>
                )}
              </div>
              <div className="px-6 py-5">
                <p className="font-display text-2xl leading-snug text-foreground">{data.memory.title}</p>
                <p className="mt-1.5 text-lg text-muted-foreground">
                  {[data.memory.place, data.memory.era].filter(Boolean).join(" · ") || t("tapToLook")}
                </p>
              </div>
            </Link>
          ) : (
            <p className="mt-4 rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
              {t("noMemories")}
            </p>
          )}
        </section>
      ) : null}

      {/* Memories and People live in the bottom navigation on every screen, so
          the tiles for them were a second door to the same two rooms. The two
          that remain are the only route to them from here. */}
      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/patient/moments"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30 sm:col-span-2"
        >
          <Sparkles className="h-7 w-7 text-primary" strokeWidth={1.6} />
          {t("moments")}
        </Link>
        <Link
          to="/patient/activities"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30 sm:col-span-2"
        >
          <Puzzle className="h-7 w-7 text-primary" strokeWidth={1.6} />
          {t("activities")}
        </Link>
        <Link
          to="/patient/voice-checkin"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30 sm:col-span-2"
        >
          <Mic className="h-7 w-7 text-accent" strokeWidth={1.6} />
          {t("shortChat")}
        </Link>
        <Link
          to="/patient/home-display"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30 sm:col-span-2"
        >
          <MonitorSmartphone className="h-7 w-7 text-primary" strokeWidth={1.6} />
          {t("homeDisplay")}
        </Link>
      </section>
        </aside>
      </div>

      {/* Settings are prose and controls, not a grid, so they stay at reading
          width even where the two columns above them run to 1152px. */}
      <div className="max-w-3xl space-y-8">
        <NotificationSetup />
        <NotificationPreferences initial={extras.data?.notification_preferences} />
        <ReminderNudge reminders={data.reminders} timezone={data.timezone} />
      </div>
    </div>
  );
}
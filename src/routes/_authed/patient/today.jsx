import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Heart, Images, MessageCircle, Sun, Sunrise } from "lucide-react";
import LiveStatus from "@/components/patient/LiveStatus";
import NotificationSetup from "@/components/patient/NotificationSetup";
import ReminderNudge from "@/components/patient/ReminderNudge";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/AuthContext";
import { formatDateLong, formatTime12 } from "@/lib/datetime";
import { acknowledgeReminder } from "@/lib/fns/reminders";
import { getToday } from "@/lib/fns/today";
import { useCareSpace } from "@/lib/useCareSpace";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useOfflineCopy } from "@/lib/useOfflineCopy";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/patient/today")({
  head: () => ({ meta: [{ title: "Today — Demean" }] }),
  component: PatientTodayPage,
});

function PatientTodayPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: bootstrap } = useCareSpace();
  const { data: live, isLoading, isError } = useQuery({ queryKey: ["today"], queryFn: () => getToday() });
  // The saved copy belongs to one account in one care space; until both are
  // known it is neither read nor written.
  const scope =
    user?.id && bootstrap?.membership ? `${user.id}:${bootstrap.membership.care_space_id}` : null;
  const saved = useOfflineCopy("demean:today", live, scope);
  const data = live || saved?.data || null;
  const urls = useMediaUrls(data?.memory?.cover_asset_id ? [data.memory.cover_asset_id] : []);

  const [ackNote, setAckNote] = useState("");
  const [ackFailed, setAckFailed] = useState(null);

  // "Done" only appears once the server has confirmed it, and a failure says so
  // plainly and offers the very same action again.
  const done = useMutation({
    mutationFn: (reminder) => acknowledgeReminder({ data: { reminder_id: reminder.id } }),
    onSuccess: (_result, reminder) => {
      setAckFailed(null);
      setAckNote(`${reminder.title} is marked as done.`);
      queryClient.invalidateQueries({ queryKey: ["today"] });
    },
    onError: (_error, reminder) => {
      setAckNote("");
      setAckFailed(reminder);
    },
  });

  if (isLoading && !data) {
    return (
      <div className="space-y-5 pt-2" aria-busy="true">
        <LiveStatus>Opening today.</LiveStatus>
        <Skeleton className="h-12 w-64 rounded-xl" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6 pt-2">
        <h1 className="font-display text-4xl leading-tight text-foreground">Today</h1>
        <p className="rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
          {isError
            ? "Today couldn't be reached. Check the connection, then try again."
            : "There is nothing here yet."}
        </p>
        {isError ? (
          <Button
            className="min-h-[3.5rem] w-full rounded-2xl text-lg"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["today"] })}
          >
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-8 pt-2">
      {live ? null : (
        <p className="rounded-2xl border border-accent/40 bg-accent/[0.08] px-5 py-3 text-base leading-relaxed text-foreground/80">
          Showing what was saved on this device earlier. It may be out of date.
        </p>
      )}
      <header>
        <p className="text-lg font-medium text-muted-foreground">{formatDateLong(new Date(), data.timezone)}</p>
        <h1 className="mt-2 font-display text-4xl leading-tight text-foreground sm:text-5xl">
          {data.greeting}, {data.patient.preferred_name}.
        </h1>
        {data.patient.daily_note ? (
          <p className="mt-3 text-xl leading-relaxed text-foreground/80">{data.patient.daily_note}</p>
        ) : null}
      </header>

      <section aria-labelledby="today-reminders">
        <h2 id="today-reminders" className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Sun className="h-5 w-5 text-accent" strokeWidth={1.8} />
          Today
        </h2>

        {data.reminders.length ? (
          <ul className="mt-4 space-y-4">
            {data.reminders.map((reminder) => (
              <li
                key={reminder.id}
                className={cn(
                  "rounded-3xl border bg-card p-6",
                  reminder.acknowledged_today ? "border-primary/25 bg-primary/[0.04]" : "border-border",
                )}
              >
                <p className="text-lg font-semibold tabular-nums text-primary">{formatTime12(reminder.time_of_day)}</p>
                <p className="mt-1 text-2xl font-medium leading-snug text-foreground">{reminder.title}</p>
                {reminder.note ? <p className="mt-1.5 text-lg leading-relaxed text-muted-foreground">{reminder.note}</p> : null}

                {reminder.requires_ack ? (
                  reminder.acknowledged_today ? (
                    <p className="mt-4 flex items-center gap-2 text-lg font-medium text-primary">
                      <Check className="h-6 w-6" strokeWidth={2.2} />
                      Done
                    </p>
                  ) : data.can.acknowledge ? (
                    <button
                      type="button"
                      onClick={() => done.mutate(reminder)}
                      disabled={done.isPending}
                      aria-label={`I have done this: ${reminder.title}`}
                      className="mt-5 flex min-h-[4rem] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
                      I’ve done this
                    </button>
                  ) : null
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
            Nothing is planned for today.
          </p>
        )}

        {ackFailed ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-5 py-4"
          >
            <p className="text-lg font-medium text-foreground">That didn't save</p>
            <p className="mt-1 text-base leading-relaxed text-muted-foreground">
              “{ackFailed.title}” is still not marked as done. Please try again.
            </p>
            <Button
              onClick={() => done.mutate(ackFailed)}
              disabled={done.isPending}
              className="mt-4 min-h-[3.5rem] w-full rounded-2xl text-lg"
            >
              Try again
            </Button>
          </div>
        ) : null}

        <LiveStatus>{ackNote}</LiveStatus>
      </section>

      {data.routines?.length ? (
        <section aria-labelledby="today-routines">
          <h2 id="today-routines" className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <Sunrise className="h-5 w-5 text-accent" strokeWidth={1.8} />
            Your routine
          </h2>
          <div className="mt-4 space-y-4">
            {data.routines.map((routine) => (
              <article key={routine.id} className="rounded-3xl border border-border bg-card p-6">
                <p className="text-lg font-semibold tabular-nums text-primary">{formatTime12(routine.time_of_day)}</p>
                <p className="mt-1 text-2xl font-medium leading-snug text-foreground">{routine.name}</p>
                {routine.description ? (
                  <p className="mt-1.5 text-lg leading-relaxed text-muted-foreground">{routine.description}</p>
                ) : null}
                {routine.steps.length ? (
                  <ol className="mt-4 space-y-2">
                    {routine.steps.map((step, index) => (
                      <li key={`${step}-${index}`} className="flex gap-3 text-xl leading-relaxed text-foreground">
                        <span className="w-6 shrink-0 text-right tabular-nums text-muted-foreground">{index + 1}</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {data.can.memories ? (
        <section aria-labelledby="today-memory">
          <h2 id="today-memory" className="text-lg font-semibold text-foreground">
            A memory for today
          </h2>
          {data.memory ? (
            <Link
              to="/patient/memories/$memoryId"
              params={{ memoryId: data.memory.id }}
              className="mt-4 block overflow-hidden rounded-3xl border border-border bg-card transition-shadow hover:shadow-[0_24px_50px_-32px_rgba(60,45,30,0.55)]"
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
                  {[data.memory.place, data.memory.era].filter(Boolean).join(" · ") || "Tap to look again"}
                </p>
              </div>
            </Link>
          ) : (
            <p className="mt-4 rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
              No memories have been added yet.
            </p>
          )}
        </section>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/patient/memories"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30"
        >
          <Images className="h-7 w-7 text-primary" strokeWidth={1.6} />
          My memories
          <span className="ml-auto text-lg text-muted-foreground">{data.counts.memories}</span>
        </Link>
        <Link
          to="/patient/people"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30"
        >
          <Heart className="h-7 w-7 text-accent" strokeWidth={1.6} />
          My people
          <span className="ml-auto text-lg text-muted-foreground">{data.counts.people}</span>
        </Link>
        <Link
          to="/patient/companion"
          className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground transition-colors hover:border-primary/30 sm:col-span-2"
        >
          <MessageCircle className="h-7 w-7 text-primary" strokeWidth={1.6} />
          Ask about your life
        </Link>
      </section>

      <NotificationSetup />
      <ReminderNudge reminders={data.reminders} timezone={data.timezone} />
    </div>
  );
}
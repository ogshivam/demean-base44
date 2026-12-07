import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, Images, Plus, Sparkles, Users, X } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import BriefingCard from "@/components/insights/BriefingCard";
import MemoryFormDialog from "@/components/memories/MemoryFormDialog";
import ReminderDialog from "@/components/reminders/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateLong, formatDateTime, formatTime12, initials } from "@/lib/datetime";
import { markNotificationRead } from "@/lib/fns/access";
import { getCaregiverDashboard } from "@/lib/fns/today";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/caregiver/dashboard")({
  head: () => ({ meta: [{ title: "Overview — Demean" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => getCaregiverDashboard() });
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);

  const dismiss = useMutation({
    mutationFn: (id) => markNotificationRead({ data: { notification_id: id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const mediaIds = [
    data?.memory_of_the_day?.cover_asset_id,
    ...(data?.recent_memories || []).map((memory) => memory.cover_asset_id),
  ].filter(Boolean);
  const urls = useMediaUrls(mediaIds);

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72 rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  const { stats, patient } = data;

  return (
    <div className="space-y-9">
      <PageHeader
        title={`${patient.preferred_name}’s day`}
        description={formatDateLong(new Date(), data.space.timezone)}
        actions={
          <>
            {data.can.memories_create ? (
              <Button className="rounded-full" onClick={() => setMemoryOpen(true)}>
                <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
                Add memory
              </Button>
            ) : null}
            {data.can.reminders_create ? (
              <Button variant="outline" className="rounded-full" onClick={() => setReminderOpen(true)}>
                Add reminder
              </Button>
            ) : null}
          </>
        }
      />

      {data.profile_review_state ? (
        <div className="rounded-2xl border border-accent/30 bg-accent/[0.07] px-5 py-4 text-sm text-foreground">
          {data.profile_review_state === "missing"
            ? "The care profile could not be found. Please check the care profile."
            : "Please review and save the care profile so their name can appear on Today."}{" "}
          <Link to="/caregiver/profile" className="font-semibold text-primary underline">Open care profile</Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Memories kept" value={stats.memories} icon={Images} />
        <StatTile
          label="Done today"
          value={`${stats.done_today} of ${stats.due_today}`}
          icon={Check}
          hint="Marked done — not a medical record"
        />
        <StatTile label="People close by" value={stats.people} icon={Users} />
      </div>

      {data.notifications.length ? (
        <div className="rounded-2xl border border-accent/30 bg-accent/[0.07] px-5 py-4">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.8} />
            <div className="min-w-0 flex-1 space-y-2">
              {data.notifications.map((notification) => (
                <div key={notification.id} className="flex items-start gap-3">
                  <p className="min-w-0 flex-1 text-sm leading-relaxed text-foreground">
                    <span className="font-medium">{notification.title}.</span> {notification.body}
                  </p>
                  <button
                    type="button"
                    onClick={() => dismiss.mutate(notification.id)}
                    className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent/20 hover:text-foreground"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <BriefingCard />

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-3xl border border-border/70 bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Today’s reminders</h2>
            <Link to="/caregiver/reminders" className="text-xs font-medium text-primary hover:underline">
              All reminders
            </Link>
          </div>
          {data.reminders_today.length ? (
            <ul className="mt-5 divide-y divide-border/70">
              {data.reminders_today.map((reminder) => (
                <li key={reminder.id} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                  <span className="w-16 shrink-0 text-sm font-medium tabular-nums text-foreground">
                    {formatTime12(reminder.time_of_day)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{reminder.title}</span>
                  {reminder.acknowledged_today ? (
                    <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                      <Check className="h-3 w-3" strokeWidth={2.4} />
                      Done
                    </span>
                  ) : (
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      {reminder.delivery_unconfirmed ? "Delivery not confirmed" : reminder.priority === "high" ? "Important" : "Waiting"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              Nothing scheduled for today. Reminders you add will appear here and on {patient.preferred_name}’s Today
              screen.
            </p>
          )}
        </section>

        <section className="overflow-hidden rounded-3xl border border-border/70 bg-card">
          <div className="flex items-center justify-between px-6 pt-6">
            <h2 className="font-display text-xl text-foreground">Memory of the day</h2>
            <BellRing className="h-4 w-4 text-muted-foreground" strokeWidth={1.6} />
          </div>
          {data.memory_of_the_day ? (
            <Link
              to="/caregiver/memories/$memoryId"
              params={{ memoryId: data.memory_of_the_day.id }}
              className="mt-4 block"
            >
              <div className="aspect-[16/10] w-full bg-secondary">
                {urls[data.memory_of_the_day.cover_asset_id] ? (
                  <Image
                    src={urls[data.memory_of_the_day.cover_asset_id]}
                    alt={data.memory_of_the_day.title}
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="px-6 py-5">
                <p className="font-display text-lg leading-snug text-foreground">{data.memory_of_the_day.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {[data.memory_of_the_day.place, data.memory_of_the_day.era].filter(Boolean).join(" · ") ||
                    "Shown to " + patient.preferred_name + " today"}
                </p>
              </div>
            </Link>
          ) : (
            <div className="px-6 pb-6 pt-4">
              <EmptyState
                icon={Images}
                title="No memories yet"
                body="Add the first photograph or story — it will be the one shown today."
                action={
                  data.can.memories_create ? (
                    <Button className="rounded-full" onClick={() => setMemoryOpen(true)}>
                      Add the first memory
                    </Button>
                  ) : null
                }
                className="border-0 bg-transparent px-0 py-6"
              />
            </div>
          )}
        </section>
      </div>

      {data.recent_memories.length ? (
        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Recently added</h2>
            <Link to="/caregiver/memories" className="text-xs font-medium text-primary hover:underline">
              Open the library
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {data.recent_memories.map((memory) => (
              <Link
                key={memory.id}
                to="/caregiver/memories/$memoryId"
                params={{ memoryId: memory.id }}
                className="group overflow-hidden rounded-2xl border border-border/70 bg-card transition-shadow hover:shadow-soft"
              >
                <div className="aspect-[4/3] bg-secondary">
                  {urls[memory.cover_asset_id] ? (
                    <Image
                      src={urls[memory.cover_asset_id]}
                      alt={memory.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : null}
                </div>
                <p className="truncate px-3.5 py-3 text-sm text-foreground">{memory.title}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <section className="rounded-3xl border border-border/70 bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Your circle</h2>
            {data.can.people_view ? (
              <Link to="/caregiver/permissions" className="text-xs font-medium text-primary hover:underline">
                Manage access
              </Link>
            ) : null}
          </div>
          <ul className="mt-5 space-y-3.5">
            {data.circle.map((person) => (
              <li key={person.id} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">
                  {initials(person.full_name)}
                </span>
                <span className="min-w-0 flex-1 text-sm text-foreground"><span className="block truncate">{person.full_name}</span>{person.email && person.email !== person.full_name ? <span className="block truncate text-xs text-muted-foreground">{person.email}</span> : null}</span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                  {person.role}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-border/70 bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Recent activity</h2>
            {data.can.activity_view ? (
              <Link to="/caregiver/activity" className="text-xs font-medium text-primary hover:underline">
                Full history
              </Link>
            ) : null}
          </div>
          {data.activity.length ? (
            <ul className="mt-5 space-y-4">
              {data.activity.map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <div className="min-w-0">
                    <p className="text-sm leading-snug text-foreground">{entry.summary}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {entry.actor_email} · {formatDateTime(entry.created_date)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">Nothing has happened yet in this care space.</p>
          )}
        </section>
      </div>

      <MemoryFormDialog open={memoryOpen} onOpenChange={setMemoryOpen} />
      <ReminderDialog open={reminderOpen} onOpenChange={setReminderOpen} />
    </div>
  );
}

function StatTile({ label, value, icon: Icon, hint }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-primary/60" strokeWidth={1.7} />
      </div>
      <p className={cn("mt-2 font-display text-3xl leading-none text-foreground")}>{value}</p>
      {hint ? <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

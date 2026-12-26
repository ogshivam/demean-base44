import QueryError from "@/components/common/QueryError";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, CalendarX, Clock, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import NaturalReminderDialog from "@/components/reminders/NaturalReminderDialog";
import ReminderRequests from "@/components/reminders/ReminderRequests";
import ReminderDialog from "@/components/reminders/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatTime12 } from "@/lib/datetime";
import { describeRecurrence } from "@/lib/recurrence";
import { deleteReminder, dismissReminder, listReminders, saveReminder, snoozeReminder } from "@/lib/fns/reminders";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/reminders")({
  head: () => ({ meta: [{ title: "Reminders — Demean" }] }),
  component: RemindersPage,
});



function RemindersPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [describeOpen, setDescribeOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["reminders"], queryFn: () => listReminders() });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["today"] });
  };

  const toggleActive = useMutation({
    mutationFn: (reminder) =>
      saveReminder({
        data: {
          id: reminder.id,
          title: reminder.title,
          note: reminder.note,
          time_of_day: reminder.time_of_day,
          recurrence: reminder.recurrence,
          weekday: reminder.weekday,
          month_day: reminder.month_day,
          interval_unit: reminder.interval_unit,
          interval_count: reminder.interval_count,
          date: reminder.date,
          priority: reminder.priority,
          requires_ack: reminder.requires_ack,
          active: !reminder.active,
        },
      }),
    onSuccess: () => {
      refresh();
      toast.success(t("reminderUpdated"));
    },
    onError: (error) => toast.error(error?.message || t("saveError")),
  });

  const removal = useMutation({
    mutationFn: (id) => deleteReminder({ data: { reminder_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success(t("reminderArchived"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeArchived")),
  });

  // "Later" and "not today" change only where today's occurrence stands: the
  // reminder itself, its history and its repeat are left alone.
  const snooze = useMutation({
    mutationFn: ({ id, minutes }) => snoozeReminder({ data: { reminder_id: id, minutes } }),
    onSuccess: () => {
      refresh();
      toast.success(t("putOffForAnHour"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBePutOff")),
  });

  const dismiss = useMutation({
    mutationFn: (id) => dismissReminder({ data: { reminder_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success(t("setAsideForToday"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeSetAside")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;
  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const active = data.items.filter((reminder) => reminder.active);
  const paused = data.items.filter((reminder) => !reminder.active);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (reminder) => {
    setEditing(reminder);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("reminders")}
        description={t("reminderIntro")}
        actions={
          data.can_create ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => setDescribeOpen(true)}>
                <Sparkles className="mr-2 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                {t("describeIt")}
              </Button>
              <Button className="rounded-full" onClick={openNew}>
                <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
                {t("newReminder")}
              </Button>
            </div>
          ) : null
        }
      />

      {data.can_create ? <ReminderRequests patient={false} /> : null}

      {data.items.length ? (
        <>
          <ReminderGroup
            title={t("activeRoutines")}
            reminders={active}
            data={data}
            onEdit={openEdit}
            onDelete={setPendingDelete}
            onToggle={(reminder) => toggleActive.mutate(reminder)}
            onSnooze={(reminder) => snooze.mutate({ id: reminder.id, minutes: 60 })}
            onDismiss={(reminder) => dismiss.mutate(reminder.id)}
          />
          {paused.length ? (
            <ReminderGroup
              title={t("paused")}
              reminders={paused}
              data={data}
              onEdit={openEdit}
              onDelete={setPendingDelete}
              onToggle={(reminder) => toggleActive.mutate(reminder)}
            />
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={BellRing}
          title={t("noReminders")}
          body={t("noRemindersBody")}
          action={
            data.can_create ? (
              <Button className="rounded-full" onClick={openNew}>
                {t("firstReminder")}
              </Button>
            ) : null
          }
        />
      )}

      <ReminderDialog open={dialogOpen} onOpenChange={setDialogOpen} reminder={editing} />
      <NaturalReminderDialog open={describeOpen} onOpenChange={setDescribeOpen} />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t("archiveThisReminder")}
        description={t("itStopsAppearingOnTheToday")}
        confirmLabel={t("archiveReminder")}
        onConfirm={() => removal.mutateAsync(pendingDelete.id)}
      />
    </div>
  );
}

function ReminderGroup({ title, reminders, data, onEdit, onDelete, onToggle, onSnooze, onDismiss }) {
  const { t } = useLanguage();
  if (!reminders.length) return null;
  return (
    <section>
      <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{title}</h2>
      <div className="mt-3 divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card">
        {reminders.map((reminder) => (
          <div key={reminder.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="w-16 shrink-0">
              <p className="text-sm font-medium tabular-nums text-foreground">{formatTime12(reminder.time_of_day)}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-sm font-medium text-foreground", !reminder.active && "text-muted-foreground")}>
                {reminder.title}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {[describeRecurrence(reminder), reminder.note].filter(Boolean).join(" · ")}
              </p>
              {reminder.linked_priority_title ? (
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {t("fromThePriorityBoard", { title: reminder.linked_priority_title })}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {reminder.priority === "high" ? (
                <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">{t("important")}</span>
              ) : null}
              {reminder.acknowledged_today ? (
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">{t("doneToday")}</span>
              ) : null}
              {reminder.snoozed ? (
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">{t("later2")}</span>
              ) : null}
              {reminder.dismissed_today ? (
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">{t("vcNotToday")}</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {data.can_acknowledge && reminder.active && !reminder.acknowledged_today ? (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="rounded-full"
                    onClick={() => onSnooze(reminder)}
                    aria-label={t("putOffTitleForHour", { title: reminder.title })}
                    title={t("putOffForAnHour")}
                  >
                    <Clock className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="rounded-full text-muted-foreground"
                    onClick={() => onDismiss(reminder)}
                    aria-label={t("setAsideTitleToday", { title: reminder.title })}
                    title={t("vcNotToday")}
                  >
                    <CalendarX className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </Button>
                </>
              ) : null}
              {data.can_edit ? (
                <Switch
                  checked={reminder.active}
                  onCheckedChange={() => onToggle(reminder)}
                  aria-label={reminder.active ? t("pauseReminder") : t("activateReminder")}
                />
              ) : null}
              {data.can_edit ? (
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => onEdit(reminder)} aria-label={t("editReminder")}>
                  <Pencil className="h-4 w-4" strokeWidth={1.8} />
                </Button>
              ) : null}
              {data.can_delete ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(reminder)}
                  aria-label={t("archiveReminder")}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

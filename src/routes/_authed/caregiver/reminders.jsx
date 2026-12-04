import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import NaturalReminderDialog from "@/components/reminders/NaturalReminderDialog";
import ReminderDialog from "@/components/reminders/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { WEEKDAYS, formatDateShort, formatTime12 } from "@/lib/datetime";
import { deleteReminder, listReminders, saveReminder } from "@/lib/fns/reminders";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/caregiver/reminders")({
  head: () => ({ meta: [{ title: "Reminders — Demean" }] }),
  component: RemindersPage,
});

const recurrenceLabel = (reminder) => {
  if (reminder.recurrence === "daily") return "Every day";
  if (reminder.recurrence === "weekly") return `Every ${WEEKDAYS[reminder.weekday] ?? "week"}`;
  return `Once · ${formatDateShort(reminder.date) || "no date"}`;
};

function RemindersPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [describeOpen, setDescribeOpen] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ["reminders"], queryFn: () => listReminders() });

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
          date: reminder.date,
          priority: reminder.priority,
          requires_ack: reminder.requires_ack,
          active: !reminder.active,
        },
      }),
    onSuccess: () => {
      refresh();
      toast.success("Reminder updated");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const removal = useMutation({
    mutationFn: (id) => deleteReminder({ data: { reminder_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success("Reminder archived");
    },
    onError: (error) => toast.error(error?.message || "That could not be archived."),
  });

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
        title="Reminders"
        description="Routines for the day. They appear on the Today screen at their time — a reminder is never treated as proof that something was done."
        actions={
          data.can_create ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => setDescribeOpen(true)}>
                <Sparkles className="mr-2 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Describe it
              </Button>
              <Button className="rounded-full" onClick={openNew}>
                <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
                New reminder
              </Button>
            </div>
          ) : null
        }
      />

      {data.items.length ? (
        <>
          <ReminderGroup
            title="Active routines"
            reminders={active}
            data={data}
            onEdit={openEdit}
            onDelete={setPendingDelete}
            onToggle={(reminder) => toggleActive.mutate(reminder)}
          />
          {paused.length ? (
            <ReminderGroup
              title="Paused"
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
          title="No reminders yet"
          body="Add the small anchors of the day — morning tablets, a walk after lunch, tea at four."
          action={
            data.can_create ? (
              <Button className="rounded-full" onClick={openNew}>
                Add the first reminder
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
        title="Archive this reminder?"
        description="It stops appearing on the Today screen and is never sent to a phone again. Its history is kept and you can restore it from Archived."
        confirmLabel="Archive reminder"
        onConfirm={() => removal.mutateAsync(pendingDelete.id)}
      />
    </div>
  );
}

function ReminderGroup({ title, reminders, data, onEdit, onDelete, onToggle }) {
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
                {[recurrenceLabel(reminder), reminder.note].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {reminder.priority === "high" ? (
                <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">Important</span>
              ) : null}
              {reminder.acknowledged_today ? (
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">Done today</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {data.can_edit ? (
                <Switch
                  checked={reminder.active}
                  onCheckedChange={() => onToggle(reminder)}
                  aria-label={reminder.active ? "Pause reminder" : "Activate reminder"}
                />
              ) : null}
              {data.can_edit ? (
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => onEdit(reminder)} aria-label="Edit reminder">
                  <Pencil className="h-4 w-4" strokeWidth={1.8} />
                </Button>
              ) : null}
              {data.can_delete ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(reminder)}
                  aria-label="Archive reminder"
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
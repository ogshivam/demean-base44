import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import PriorityCard from "@/components/priority/PriorityCard";
import PriorityDialog from "@/components/priority/PriorityDialog";
import ReminderDialog from "@/components/reminders/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { archivePriority, listPriority, setPriorityStatus } from "@/lib/fns/priority";

export const Route = createFileRoute("/_authed/caregiver/priority")({
  head: () => ({ meta: [{ title: "Priority board — Demean" }] }),
  component: PriorityPage,
});

const QUADRANTS = [
  { key: "urgent-important", title: "Urgent & important", urgent: true, important: true },
  { key: "important", title: "Important, not urgent", urgent: false, important: true },
  { key: "urgent", title: "Urgent, not important", urgent: true, important: false },
  { key: "neither", title: "Neither urgent nor important", urgent: false, important: false },
];

function PriorityPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [reminderFor, setReminderFor] = useState(null);

  const { data, isLoading } = useQuery({ queryKey: ["priority"], queryFn: () => listPriority() });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["priority"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["briefing"] });
  };

  const toggle = useMutation({
    mutationFn: (item) =>
      setPriorityStatus({ data: { id: item.id, status: item.status === "done" ? "open" : "done" } }),
    onSuccess: refresh,
    onError: (error) => toast.error(error?.message || "That could not be updated."),
  });

  const removal = useMutation({
    mutationFn: (id) => archivePriority({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Item archived");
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

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Priority board"
        description="What needs a caregiver's attention, kept in one calm place. Nothing here is a clinical assessment."
        actions={
          data.can_create ? (
            <Button className="rounded-full" onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
              Add item
            </Button>
          ) : null
        }
      />

      {data.items.length ? (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            {QUADRANTS.map((quadrant) => {
            const items = data.items.filter(
              (item) => item.status !== "done" && item.is_urgent === quadrant.urgent && item.is_important === quadrant.important,
            );
            return (
              <section key={quadrant.key} className="rounded-3xl border border-border/70 bg-secondary/25 p-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{quadrant.title}</h2>
                  <span className="text-[11px] tabular-nums text-muted-foreground">{items.length}</span>
                </div>
                <div className="mt-3 space-y-3">
                  {items.length ? (
                    items.map((item) => (
                      <PriorityCard
                        key={item.id}
                        item={item}
                        data={data}
                        onToggle={(target) => toggle.mutate(target)}
                        onEdit={(target) => {
                          setEditing(target);
                          setDialogOpen(true);
                        }}
                        onDelete={setPendingDelete}
                        onCreateReminder={setReminderFor}
                      />
                    ))
                  ) : (
                    <p className="px-1 py-6 text-center text-xs text-muted-foreground">Nothing here</p>
                  )}
                </div>
              </section>
            );
            })}
          </div>
          {data.items.some((item) => item.status === "done") ? (
          <section className="rounded-3xl border border-border/70 bg-secondary/25 p-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Completed</h2>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {data.items.filter((item) => item.status === "done").length}
              </span>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {data.items
                .filter((item) => item.status === "done")
                .map((item) => (
                  <PriorityCard
                    key={item.id}
                    item={item}
                    data={data}
                    onToggle={(target) => toggle.mutate(target)}
                    onEdit={(target) => {
                      setEditing(target);
                      setDialogOpen(true);
                    }}
                    onDelete={setPendingDelete}
                    onCreateReminder={setReminderFor}
                  />
                ))}
            </div>
          </section>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={ListChecks}
          title="The board is empty"
          body="Keep the few things that matter in view — a call to make, an appointment to arrange, a photograph to find."
          action={
            data.can_create ? (
              <Button className="rounded-full" onClick={openNew}>
                Add the first item
              </Button>
            ) : null
          }
        />
      )}

      <PriorityDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editing} owners={data.owners} />
      <ReminderDialog
        open={!!reminderFor}
        onOpenChange={(open) => !open && setReminderFor(null)}
        defaults={
          reminderFor
            ? { title: reminderFor.title, note: reminderFor.detail, priority: reminderFor.is_urgent ? "high" : "normal" }
            : null
        }
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Archive this item?"
        description="It leaves the board but is kept in the care space's history."
        confirmLabel="Archive item"
        onConfirm={() => removal.mutateAsync(pendingDelete.id)}
      />
    </div>
  );
}

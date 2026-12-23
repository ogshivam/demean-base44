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
import PriorityList from "@/components/priority/PriorityList";
import QuadrantColumn from "@/components/priority/QuadrantColumn";
import ReminderDialog from "@/components/reminders/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { archivePriority, listPriority, movePriority, setPriorityStatus } from "@/lib/fns/priority";
import { QUADRANTS } from "@/lib/priority-quadrants";
import QueryError from "@/components/common/QueryError";
import { useViewport } from "@/lib/useViewport";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/priority")({
  head: () => ({ meta: [{ title: "Priority board — Demean" }] }),
  component: PriorityPage,
});

function PriorityPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { isPhone, ready } = useViewport();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [reminderFor, setReminderFor] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverQuadrant, setDragOverQuadrant] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["priority"], queryFn: () => listPriority() });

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

  // The card lands where it was dropped straight away; the server confirms, and
  // a refusal puts the whole board back exactly as it was.
  const move = useMutation({
    mutationFn: ({ item, quadrant }) =>
      movePriority({
        data: {
          id: item.id,
          is_urgent: quadrant.urgent,
          is_important: quadrant.important,
          position: Date.now(),
        },
      }),
    onMutate: async ({ item, quadrant }) => {
      await queryClient.cancelQueries({ queryKey: ["priority"] });
      const previous = queryClient.getQueryData(["priority"]);
      queryClient.setQueryData(["priority"], (current) =>
        current
          ? {
              ...current,
              items: current.items.map((entry) =>
                entry.id === item.id
                  ? { ...entry, is_urgent: quadrant.urgent, is_important: quadrant.important, position: Date.now() }
                  : entry,
              ),
            }
          : current,
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["priority"], context.previous);
      toast.error(
        error?.message || "That move could not be saved. The card is back where it was — please try again.",
      );
    },
    onSuccess: (_result, { item, quadrant }) => {
      toast.success(t("movedItemToQuadrant", { item: item.title, quadrant: t(quadrant.titleKey) }));
    },
    onSettled: refresh,
  });

  const moveItem = (item, quadrant) => {
    if (!data?.can_edit) return;
    if (item.status === "done") return;
    if (item.is_urgent === quadrant.urgent && item.is_important === quadrant.important) return;
    move.mutate({ item, quadrant });
  };

  const handleDrop = (id, quadrant) => {
    setDraggingId(null);
    setDragOverQuadrant(null);
    const item = data?.items?.find((entry) => entry.id === id);
    if (item) moveItem(item, quadrant);
  };

  if (isError) return <QueryError retry={refetch} />;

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

  const cardProps = {
    data,
    onToggle: (target) => toggle.mutate(target),
    onEdit: (target) => {
      setEditing(target);
      setDialogOpen(true);
    },
    onDelete: setPendingDelete,
    onCreateReminder: setReminderFor,
  };

  // SSR renders at `mobile`, so an unready viewport gets the list - the safest
  // first paint, and the one that matches the server's markup.
  const asList = !ready || isPhone;

  const boardCardProps = {
    ...cardProps,
    onMove: moveItem,
    onDragStart: setDraggingId,
    onDragEnd: () => {
      setDraggingId(null);
      setDragOverQuadrant(null);
    },
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("priority")}
        description={t("priorityIntro")}
        actions={
          data.can_create ? (
            <Button className="rounded-full" onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
              {t("addItem")}
            </Button>
          ) : null
        }
      />

      {data.can_edit && !asList ? (
        <p className="text-xs text-muted-foreground">
          {t("dragACardIntoAnotherColumn")} <span className="font-medium">{t("moveTo")}</span> on the card. Only its
          place on the board changes.
        </p>
      ) : null}

      {data.items.length ? (
        <>
          {asList ? (
            // A phone gets the same items as one list, most pressing first. The
            // 2x2 board needs two axes of space and a 360px screen has one.
            <PriorityList
              items={data.items.filter((item) => item.status !== "done")}
              // onMove, not plain cardProps: PriorityCard hides "Move to" when
              // onMove is missing, and without it a phone had no drag and no
              // menu - nothing on the board could be re-prioritised at all.
              // moveItem still refuses when data.can_edit is false.
              cardProps={{ ...cardProps, onMove: moveItem }}
            />
          ) : (
          <div className="grid grid-cols-2 gap-5">
            {QUADRANTS.map((quadrant) => (
              <QuadrantColumn
                key={quadrant.key}
                quadrant={quadrant}
                data={data}
                draggingId={draggingId}
                isOver={dragOverQuadrant === quadrant.key}
                onDragEnter={setDragOverQuadrant}
                onDragLeave={() => setDragOverQuadrant(null)}
                onDrop={handleDrop}
                cardProps={boardCardProps}
                items={data.items
                  .filter(
                    (item) =>
                      item.status !== "done" &&
                      item.is_urgent === quadrant.urgent &&
                      item.is_important === quadrant.important,
                  )
                  .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))}
              />
            ))}
          </div>
          )}

          {data.items.some((item) => item.status === "done") ? (
            <section className="rounded-3xl border border-border/70 bg-secondary/25 p-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("completed")}</h2>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {data.items.filter((item) => item.status === "done").length}
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {data.items
                  .filter((item) => item.status === "done")
                  .map((item) => (
                    <PriorityCard key={item.id} item={item} {...cardProps} />
                  ))}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={ListChecks}
          title={t("theBoardIsEmpty")}
          body={t("keepTheFewThingsThatMatter")}
          action={
            data.can_create ? (
              <Button className="rounded-full" onClick={openNew}>
                {t("addTheFirstItem")}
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
            ? {
                title: reminderFor.title,
                note: reminderFor.detail,
                priority: reminderFor.is_urgent ? "high" : "normal",
                source_priority_id: reminderFor.id,
              }
            : null
        }
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t("archiveThisItem")}
        description={t("itLeavesTheBoardButIs")}
        confirmLabel="Archive item"
        onConfirm={() => removal.mutateAsync(pendingDelete.id)}
      />
    </div>
  );
}
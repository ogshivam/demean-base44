import QueryError from "@/components/common/QueryError";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Sunrise, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import RoutineAdviceCard from "@/components/insights/RoutineAdviceCard";
import CalendarSyncCard from "@/components/routines/CalendarSyncCard";
import RoutineDialog from "@/components/routines/RoutineDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { WEEKDAYS, formatTime12 } from "@/lib/datetime";
import { archiveRoutine, listRoutines } from "@/lib/fns/routines";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/routines")({
  head: () => ({ meta: [{ title: "Routines — Demean" }] }),
  component: RoutinesPage,
});

const daysLabel = (days) =>
  !days?.length
    ? "Every day"
    : days.length === 7
      ? "Every day"
      : days.map((day) => WEEKDAYS[day]?.slice(0, 3)).join(", ");

function RoutinesPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["routines"], queryFn: () => listRoutines() });

  const removal = useMutation({
    mutationFn: (id) => archiveRoutine({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      toast.success(t("routineArchived"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeArchived")),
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

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("routines")}
        description={t("theFamiliarShapeOfTheDay")}
        actions={
          data.can_create ? (
            <Button className="rounded-full" onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
              {t("newRoutine")}
            </Button>
          ) : null
        }
      />

      <CalendarSyncCard />

      <RoutineAdviceCard />

      {data.items.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((routine) => (
            <article key={routine.id} className="rounded-3xl border border-border/70 bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    {formatTime12(routine.time_of_day)} · {daysLabel(routine.days_of_week)}
                  </p>
                  <h2 className="mt-1.5 font-display text-xl leading-snug text-foreground">{routine.name}</h2>
                  {routine.description ? (
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{routine.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {data.can_edit ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="rounded-full"
                      onClick={() => {
                        setEditing(routine);
                        setDialogOpen(true);
                      }}
                      aria-label={t("editRoutine")}
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.8} />
                    </Button>
                  ) : null}
                  {data.can_delete ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="rounded-full text-muted-foreground hover:text-destructive"
                      onClick={() => setPendingDelete(routine)}
                      aria-label={t("archiveRoutine")}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                    </Button>
                  ) : null}
                </div>
              </div>

              {routine.steps.length ? (
                <ol className="mt-4 space-y-1.5">
                  {routine.steps.map((step, index) => (
                    <li key={`${step}-${index}`} className="flex gap-2.5 text-sm text-foreground">
                      <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                      <span className="min-w-0 flex-1">{step}</span>
                    </li>
                  ))}
                </ol>
              ) : null}

              {!routine.active ? (
                <p className="mt-4 rounded-full bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground">{t("paused")}</p>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Sunrise}
          title={t("noRoutinesYet")}
          body={t("writeDownHowTheMorningUsually")}
          action={
            data.can_create ? (
              <Button className="rounded-full" onClick={openNew}>
                {t("addTheFirstRoutine")}
              </Button>
            ) : null
          }
        />
      )}

      <RoutineDialog open={dialogOpen} onOpenChange={setDialogOpen} routine={editing} />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t("archiveThisRoutine")}
        description={t("itStopsAppearingOnTodayIts")}
        confirmLabel={t("archiveRoutine")}
        onConfirm={() => removal.mutateAsync(pendingDelete.id)}
      />
    </div>
  );
}
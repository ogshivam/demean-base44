import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ArchivedRow from "@/components/archive/ArchivedRow";
import {
  listArchived,
  restoreMemory,
  restorePriority,
  restoreReminder,
  restoreRoutine,
} from "@/lib/fns/archive";
import { formatDateTime } from "@/lib/datetime";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/archived")({
  head: () => ({ meta: [{ title: "Archived — Demean" }] }),
  component: ArchivedPage,
});

function ArchivedPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["archived"], queryFn: () => listArchived() });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["archived"] });
    queryClient.invalidateQueries({ queryKey: ["memories"] });
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  const restoreMem = useMutation({
    mutationFn: (id) => restoreMemory({ data: { memory_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success(t("memoryRestored"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRestored")),
  });

  const restoreRem = useMutation({
    mutationFn: (id) => restoreReminder({ data: { reminder_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success(t("reminderRestored"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRestored")),
  });

  const restoreRout = useMutation({
    mutationFn: (id) => restoreRoutine({ data: { routine_id: id } }),
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      toast.success(t("routineRestored"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRestored")),
  });

  const restorePrio = useMutation({
    mutationFn: (id) => restorePriority({ data: { item_id: id } }),
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ["priority"] });
      toast.success(t("itemRestored"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRestored")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const nothing =
    !data.memories.length && !data.reminders.length && !data.routines.length && !data.priorities.length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("archived")}
        description={t("nothingInDemeanIsDeletedArchiving")}
      />

      {nothing ? (
        <EmptyState icon={Archive} title={t("nothingIsArchived")} body={t("whenYouArchiveAMemoryOr")} />
      ) : null}

      {data.memories.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-2xl">{t("caregiverMemories")}</h2>
          <ul className="space-y-3">
            {data.memories.map((memory) => (
              <li key={memory.id} className="rounded-2xl border border-border bg-card px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-medium text-foreground">{memory.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Archived {formatDateTime(memory.archived_at)}
                      {memory.archived_by_name ? ` by ${memory.archived_by_name}` : ""}
                    </p>
                    {memory.archive_reason ? (
                      <p className="mt-1 text-sm text-muted-foreground">Reason: {memory.archive_reason}</p>
                    ) : null}
                    <p className="mt-1 text-sm text-muted-foreground">
                      Added {formatDateTime(memory.created_date)}
                      {memory.created_by_name ? ` by ${memory.created_by_name}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    className="min-h-[2.75rem] rounded-full px-4"
                    onClick={() => restoreMem.mutate(memory.id)}
                    disabled={restoreMem.isPending}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" strokeWidth={1.8} />
                    {t("restore")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.reminders.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-2xl">{t("reminders")}</h2>
          <ul className="space-y-3">
            {data.reminders.map((reminder) => (
              <li key={reminder.id} className="rounded-2xl border border-border bg-card px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-medium text-foreground">
                      {reminder.title}
                      {reminder.time_of_day ? <span className="text-muted-foreground"> · {reminder.time_of_day}</span> : null}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Archived {formatDateTime(reminder.archived_at)}
                      {reminder.archived_by_name ? ` by ${reminder.archived_by_name}` : ""}
                    </p>
                    {reminder.archive_reason ? (
                      <p className="mt-1 text-sm text-muted-foreground">Reason: {reminder.archive_reason}</p>
                    ) : null}
                  </div>
                  <Button
                    variant="outline"
                    className="min-h-[2.75rem] rounded-full px-4"
                    onClick={() => restoreRem.mutate(reminder.id)}
                    disabled={restoreRem.isPending}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" strokeWidth={1.8} />
                    {t("restore")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.routines.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-2xl">{t("routines")}</h2>
          <ul className="space-y-3">
            {data.routines.map((routine) => (
              <ArchivedRow
                key={routine.id}
                record={routine}
                onRestore={(id) => restoreRout.mutate(id)}
                pending={restoreRout.isPending}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {data.priorities.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-2xl">{t("priority")}</h2>
          <ul className="space-y-3">
            {data.priorities.map((item) => (
              <ArchivedRow
                key={item.id}
                record={item}
                onRestore={(id) => restorePrio.mutate(id)}
                pending={restorePrio.isPending}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
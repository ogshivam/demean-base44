import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { HeartPulse, Plus } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import HealthFactDialog from "@/components/health/HealthFactDialog";
import HealthFactRow from "@/components/health/HealthFactRow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getHealthInfo, removeHealthFact } from "@/lib/fns/health";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/health")({
  head: () => ({ meta: [{ title: "Health information — Demean" }] }),
  component: CaregiverHealthPage,
});

function CaregiverHealthPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const remove = useServerFn(removeHealthFact);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["health-facts"],
    queryFn: () => getHealthInfo(),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["health-facts"] });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (fact) => {
    setEditing(fact);
    setDialogOpen(true);
  };

  const confirmRemove = async () => {
    if (!pendingRemove) return;
    await remove({ data: { id: pendingRemove.id } });
    await refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("healthInformation")}
        description={t("whatTheFamilyHasRecordedAnd")}
        actions={
          data?.can_create ? (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              {t("addANote")}
            </Button>
          ) : null
        }
      />

      {data && data.allowed === false ? (
        <div role="status" className="rounded-2xl border border-border bg-card px-5 py-6">
          <p className="text-sm text-foreground">{t("youDoNotHavePermissionTo")}</p>
        </div>
      ) : isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-border bg-card px-5 py-6">
          <p className="text-sm text-foreground">{t("thisCouldNotBeLoadedRight")}</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : data?.facts?.length ? (
        <ul className="space-y-3">
          {data.facts.map((fact) => (
            <HealthFactRow
              key={fact.id}
              fact={fact}
              canEdit={!!data.can_edit}
              canRemove={!!data.can_delete}
              onEdit={() => openEdit(fact)}
              onRemove={() => setPendingRemove(fact)}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={HeartPulse}
          title={t("nothingRecordedYet")}
          body={t("addWhatTheFamilyAlreadyKnows")}
          action={
            data?.can_create ? (
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" />
                {t("addANote")}
              </Button>
            ) : null
          }
        />
      )}

      <HealthFactDialog open={dialogOpen} onOpenChange={setDialogOpen} fact={editing} onSaved={refresh} />

      <ConfirmDialog
        open={!!pendingRemove}
        onOpenChange={(open) => !open && setPendingRemove(null)}
        title={t("removeThisNote")}
        description={`"${pendingRemove?.title || t("thisNote")}" will be taken off the patient's screen and out of the care team's list. The change is recorded in the care space history.`}
        confirmLabel="Remove"
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  );
}
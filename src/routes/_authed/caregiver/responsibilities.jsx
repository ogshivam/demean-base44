import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandHeart, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import QueryError from "@/components/common/QueryError";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/lib/language";
import ResponsibilityCard from "@/components/responsibilities/ResponsibilityCard";
import ResponsibilityDialog from "@/components/responsibilities/ResponsibilityDialog";
import {
  assignResponsibility,
  completeResponsibility,
  handOffResponsibility,
  listResponsibilities,
  respondToResponsibility,
} from "@/lib/fns/responsibilities";

export const Route = createFileRoute("/_authed/caregiver/responsibilities")({
  head: () => ({ meta: [{ title: "Responsibilities — Demean" }] }),
  component: ResponsibilitiesPage,
});

function ResponsibilitiesPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["responsibilities"],
    queryFn: () => listResponsibilities(),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["responsibilities"] });

  const assign = useMutation({
    mutationFn: (payload) => assignResponsibility({ data: payload }),
    onSuccess: (result) => {
      refresh();
      setDialogOpen(false);
      toast.success(result.notified ? "Asked, and they were notified." : "Asked — but they were not notified. They will still see it next time they open Demean.");
    },
    onError: (error) => toast.error(error?.message || "That could not be sent."),
  });

  const respond = useMutation({
    mutationFn: ({ id, action }) => respondToResponsibility({ data: { id, action } }),
    onSuccess: (result, variables) => {
      refresh();
      if (variables.action === "accept" && !result.notified) {
        toast.message("Accepted — but they were not notified yet.");
      }
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const complete = useMutation({
    mutationFn: (id) => completeResponsibility({ data: { id } }),
    onSuccess: refresh,
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const handOff = useMutation({
    mutationFn: ({ id, to_member_id }) => handOffResponsibility({ data: { id, to_member_id } }),
    onSuccess: (result) => {
      refresh();
      toast.success(result.notified ? "Handed off, and they were notified." : "Handed off — but they were not notified yet.");
    },
    onError: (error) => toast.error(error?.message || "That could not be handed off."),
  });

  if (isError) return <QueryError retry={refetch} />;

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("responsibilities")}
        description={
          data.mine_only
            ? t("whatHasBeenAskedOfYou")
            : t("caringTasksAndWhereTheyStand")
        }
        actions={
          data.can_assign ? (
            <Button className="rounded-full" onClick={() => setDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
              {t("askHelp")}
            </Button>
          ) : null
        }
      />

      {data.items.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {data.items.map((item) => (
            <ResponsibilityCard
              key={item.id}
              item={item}
              myMemberId={data.my_member_id}
              members={data.members}
              onAccept={() => respond.mutate({ id: item.id, action: "accept" })}
              onDecline={() => respond.mutate({ id: item.id, action: "decline" })}
              onComplete={() => complete.mutate(item.id)}
              onHandOff={(toMemberId) => handOff.mutate({ id: item.id, to_member_id: toMemberId })}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={HandHeart}
          title={t("nothingAskedYet")}
          body={data.mine_only ? t("askedOfYouShowsUpHere") : t("askARelativeAndTrackIt")}
          action={
            data.can_assign ? (
              <Button className="rounded-full" onClick={() => setDialogOpen(true)}>
                {t("askTheFirstPerson")}
              </Button>
            ) : null
          }
        />
      )}

      <ResponsibilityDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        members={data.members}
        busy={assign.isPending}
        onSubmit={(payload) => assign.mutateAsync(payload)}
      />
    </div>
  );
}

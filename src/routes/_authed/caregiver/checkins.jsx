import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import CheckInList from "@/components/checkins/CheckInList";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { listCheckIns } from "@/lib/fns/checkins";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/checkins")({
  head: () => ({ meta: [{ title: "Check-ins — Demean" }] }),
  component: CheckInsPage,
});

function CheckInsPage() {
  const { t } = useLanguage();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["checkins"], queryFn: () => listCheckIns() });

  if (error) {
    if (error.status !== 403) return <QueryError error={error} retry={refetch} />;
    return (
      <div className="space-y-6">
        <PageHeader title={t("checkins")} />
        <EmptyState
          icon={Heart}
          title={t("youCannotSeeCheckIns")}
          body={t("readingDailyCheckInsIsA")}
        />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("checkins")}
        description={t("howTheDayIsGoingIn")}
      />

      {isLoading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : (
        <CheckInList items={data.items} />
      )}
    </div>
  );
}

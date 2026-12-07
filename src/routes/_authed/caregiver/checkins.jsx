import QueryError from "@/components/common/QueryError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import CheckInList from "@/components/checkins/CheckInList";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { listCheckIns } from "@/lib/fns/checkins";

export const Route = createFileRoute("/_authed/caregiver/checkins")({
  head: () => ({ meta: [{ title: "Check-ins — Demean" }] }),
  component: CheckInsPage,
});

function CheckInsPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["checkins"], queryFn: () => listCheckIns() });

  if (error && error.status !== 403) return <QueryError retry={refetch} />;

  if (error?.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Check-ins" />
        <EmptyState
          icon={Heart}
          title="You cannot see check-ins"
          body="Reading daily check-ins is a separate permission. Ask the owner of this care space for it."
        />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        title="Check-ins"
        description="How the day is going, in the patient's own words — only the days they chose to share. Nothing here is scored or interpreted."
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
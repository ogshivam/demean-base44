import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, TrendingUp } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import TrendChart from "@/components/trends/TrendChart";
import WeekRow from "@/components/trends/WeekRow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCareTrends } from "@/lib/fns/trends";
import QueryError from "@/components/common/QueryError";

export const Route = createFileRoute("/_authed/caregiver/trends")({
  head: () => ({ meta: [{ title: "Care trends — Demean" }] }),
  component: CareTrendsPage,
});

function CareTrendsPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["trends"], queryFn: () => getCareTrends() });
  const who = data?.who || "The person you care for";

  if (isError) return <QueryError retry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Care trends"
        description="Six weeks of the same few counts, so a change is easy to notice and easy to check."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/caregiver/engagement">
              <Activity className="mr-2 h-4 w-4" aria-hidden="true" />
              Care engagement
            </Link>
          </Button>
        }
      />

      <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-base leading-relaxed text-muted-foreground">
        These are counts of things that happened in this care space, nothing more. They are not a score, not a
        measure of memory or thinking, and not medical advice. Only check-ins {who} chose to share are included.
      </p>

      {isLoading ? (
        <>
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </>
      ) : data?.has_any ? (
        <>
          <TrendChart weeks={data.weeks} />

          <section className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Week by week</h2>
              <p className="text-xs text-muted-foreground">Tap a week to see the records</p>
            </div>
            {data.weeks.map((week, index) => (
              <WeekRow key={week.start} week={week} isCurrent={index === 0} />
            ))}
          </section>
        </>
      ) : (
        <EmptyState
          icon={TrendingUp}
          title="Not enough to show yet"
          body="When routines are marked done or check-ins are shared, six weeks of counts appear here."
        />
      )}
    </div>
  );
}
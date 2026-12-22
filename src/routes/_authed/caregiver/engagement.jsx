import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Mic } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ObservationCard from "@/components/engagement/ObservationCard";
import { getEngagement } from "@/lib/fns/engagement";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/engagement")({
  head: () => ({ meta: [{ title: "Care engagement — Demean" }] }),
  component: CareEngagementPage,
});

function CareEngagementPage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["engagement"], queryFn: () => getEngagement() });
  const [showDismissed, setShowDismissed] = useState(false);
  const dismissedCount = (data?.observations || []).filter((observation) => observation.dismissed).length;
  const visible = (data?.observations || []).filter((observation) => showDismissed || !observation.dismissed);

  if (isError) return <QueryError retry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("engagement")}
        description={t("plainCountsOfWhatHappenedCompared")}
        actions={
          <>
            <Button asChild variant="outline" className="rounded-full">
              <Link to="/caregiver/voice-checkins">
                <Mic className="mr-2 h-4 w-4" aria-hidden="true" />
                {t("chats")}
              </Link>
            </Button>
            {/* Caregiver-reported observations, daily functioning and the
                consultation report — never the patient's own check-ins. */}
            <Button asChild variant="outline" className="rounded-full">
              <Link to="/caregiver/care-observations">Observations</Link>
            </Button>
          </>
        }
      />

      <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-base leading-relaxed text-muted-foreground">
        This is an activity observation, not medical advice. Nothing here measures memory, thinking or health, and
        nothing is sent automatically to anyone.
      </p>
      {dismissedCount ? <Button variant="outline" onClick={() => setShowDismissed(!showDismissed)}>{showDismissed ? "Hide dismissed" : `Show dismissed (${dismissedCount})`}</Button> : null}

      {isLoading ? (
        <>
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </>
      ) : visible.length ? (
        <section className="space-y-3">
          {visible.map((observation) => (
            <ObservationCard key={observation.key} observation={observation} />
          ))}
        </section>
      ) : (
        <EmptyState
          icon={Activity}
          title={t("nothingToNoteThisWeek")}
          body={t("whenThereAreCheckInsOr")}
        />
      )}
    </div>
  );
}

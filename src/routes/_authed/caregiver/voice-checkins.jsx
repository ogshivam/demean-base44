import QueryError from "@/components/common/QueryError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, HeartHandshake } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import CheckInScheduleEditor from "@/components/voice-checkins/CheckInScheduleEditor";
import VoiceCheckInRow from "@/components/voice-checkins/VoiceCheckInRow";
import { getVoiceCheckInSetup, listVoiceCheckIns } from "@/lib/fns/voice-checkins";

export const Route = createFileRoute("/_authed/caregiver/voice-checkins")({
  head: () => ({ meta: [{ title: "Check-in chats — Demean" }] }),
  component: CaregiverVoiceCheckInsPage,
});

function CaregiverVoiceCheckInsPage() {
  const setup = useQuery({ queryKey: ["voice-checkin-setup"], queryFn: () => getVoiceCheckInSetup() });
  const list = useQuery({ queryKey: ["voice-checkins"], queryFn: () => listVoiceCheckIns() });

  const items = list.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Check-in chats"
        description="Short conversations the person chose to record, shown exactly as they said them."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/caregiver/engagement">
              <Activity className="mr-2 h-4 w-4" aria-hidden="true" />
              Care engagement
            </Link>
          </Button>
        }
      />

      {setup.data?.schedule?.patient_opt_out ? (
        <p className="rounded-2xl border border-warm/40 bg-warm/10 px-5 py-4 text-base leading-relaxed text-foreground">
          The person has switched these chats off. Their choice stands, and nothing will be offered until they turn them
          back on.
        </p>
      ) : null}

      {setup.isError ? <QueryError retry={setup.refetch} message="The check-in schedule could not be loaded." /> : null}
      {setup.data ? <CheckInScheduleEditor schedule={setup.data.schedule} /> : null}

      <section className="space-y-3">
        <h2 className="font-display text-xl text-foreground">Recent check-ins</h2>
        {list.isError ? (
          <QueryError retry={list.refetch} />
        ) : list.isLoading ? (
          <>
            <Skeleton className="h-28 rounded-3xl" />
            <Skeleton className="h-28 rounded-3xl" />
          </>
        ) : items.length ? (
          items.map((entry) => <VoiceCheckInRow key={entry.id} entry={entry} canReview={list.data?.can_review} />)
        ) : (
          <EmptyState
            icon={HeartHandshake}
            title="No check-ins yet"
            body="When the person records a short chat, it appears here with their own words. Nothing is written for them."
          />
        )}
      </section>
    </div>
  );
}
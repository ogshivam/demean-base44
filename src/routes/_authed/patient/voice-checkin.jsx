import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";
import QueryError from "@/components/common/QueryError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import LiveStatus from "@/components/patient/LiveStatus";
import VoiceCheckInFlow from "@/components/patient/VoiceCheckInFlow";
import { getVoiceCheckInSetup, setVoiceCheckInOptOut } from "@/lib/fns/voice-checkins";

export const Route = createFileRoute("/_authed/patient/voice-checkin")({
  head: () => ({ meta: [{ title: "A short chat — Demean" }] }),
  component: PatientVoiceCheckInPage,
});

function PatientVoiceCheckInPage() {
  const { language, t } = useLanguage();
  const tr = (text) => patientText(language, text);
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["voice-checkin-setup"],
    queryFn: () => getVoiceCheckInSetup(),
  });

  const optOut = useMutation({
    mutationFn: (opted_out) => setVoiceCheckInOptOut({ data: { opted_out } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["voice-checkin-setup"] }),
  });

  if (isError) return <QueryError retry={refetch} />;

  if (isLoading || !data) {
    return (
      <div className="space-y-5 pt-2" aria-busy="true">
        <LiveStatus>{tr('Opening your chat.')}</LiveStatus>
        <Skeleton className="h-10 w-40 rounded-lg" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-7 pt-2">
      <Link
        to="/patient/today"
        className="inline-flex min-h-[2.75rem] items-center gap-2 text-lg font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        {t("today")}
      </Link>

      {data.schedule.patient_opt_out ? (
        <section className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="font-display text-2xl text-foreground">{tr('These chats are switched off.')}</p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {tr('You asked us not to ask. Nothing will appear until you say otherwise.')}
          </p>
          <Button
            className="mt-5 min-h-[3rem] rounded-2xl text-base"
            onClick={() => optOut.mutate(false)}
            disabled={optOut.isPending}
          >
            {optOut.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {tr('Turn them back on')}
          </Button>
        </section>
      ) : !data.can_check_in ? (
        <section className="rounded-3xl border border-border bg-card px-6 py-8">
          <p className="font-display text-2xl text-foreground">{tr('Only the person can record this.')}</p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {tr('Check-ins belong to the person whose care space this is. They can start one from their own Today screen.')}
          </p>
        </section>
      ) : (
        <VoiceCheckInFlow
          setup={data}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ["voice-checkin-setup"] })}
        />
      )}

      {!data.schedule.patient_opt_out ? (
        <div className="border-t border-border pt-5">
          <Button
            variant="ghost"
            className="min-h-[3rem] rounded-2xl text-base text-muted-foreground"
            onClick={() => optOut.mutate(true)}
            disabled={optOut.isPending || data.role !== "patient"}
          >
            {tr('Stop asking me about these chats')}
          </Button>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {tr('This turns them off for you. Your family is told, without any reason being guessed.')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
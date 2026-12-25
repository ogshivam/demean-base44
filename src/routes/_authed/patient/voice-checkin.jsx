import { useState } from "react";
import QueryError from "@/components/common/QueryError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import LiveStatus from "@/components/patient/LiveStatus";
import VoiceCheckInFlow from "@/components/patient/VoiceCheckInFlow";
import { getVoiceCheckInSetup, setVoiceCheckInOptOut } from "@/lib/fns/voice-checkins";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/voice-checkin")({
  head: () => ({ meta: [{ title: "A short chat — Demean" }] }),
  component: PatientVoiceCheckInPage,
});

function PatientVoiceCheckInPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["voice-checkin-setup"],
    queryFn: () => getVoiceCheckInSetup(),
  });

  const [optOutError, setOptOutError] = useState("");
  const optOut = useMutation({
    mutationFn: (opted_out) => setVoiceCheckInOptOut({ data: { opted_out } }),
    onSuccess: () => {
      setOptOutError("");
      queryClient.invalidateQueries({ queryKey: ["voice-checkin-setup"] });
    },
    // Without this the toggle silently stayed where it was: the person pressed
    // "stop asking me about chats", nothing changed, and nothing said why.
    onError: () => setOptOutError(t("chatCouldNotBeChanged")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;
  if (isLoading || !data) {
    return (
      <div className="space-y-5 pt-2" aria-busy="true">
        <LiveStatus>{t("openingYourChat")}</LiveStatus>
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
          <p className="font-display text-2xl text-foreground">{t("chatsSwitchedOff")}</p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {t("youAskedUsNotTo")}
          </p>
          <Button
            className="mt-5 min-h-[3rem] rounded-2xl text-base"
            onClick={() => optOut.mutate(false)}
            disabled={optOut.isPending}
          >
            {optOut.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {t("turnThemBackOn")}
          </Button>
          {optOutError ? <p role="alert" className="mt-3 text-base text-destructive">{optOutError}</p> : null}
        </section>
      ) : !data.can_check_in ? (
        <section className="rounded-3xl border border-border bg-card px-6 py-8">
          <p className="font-display text-2xl text-foreground">{t("onlyThePersonCanRecord")}</p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {t("checkinsBelongToPerson")}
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
            {t("stopAskingAboutChats")}
          </Button>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t("turnsThemOffForYou")}
          </p>
          {optOutError ? <p role="alert" className="mt-2 text-base text-destructive">{optOutError}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
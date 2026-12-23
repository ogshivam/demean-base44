import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import ActivityCard from "@/components/patient/ActivityCard";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getActivityOptions } from "@/lib/fns/activities";
import { DIFFICULTIES } from "@/lib/activities";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/activities/")({
  head: () => ({ meta: [{ title: "Activities — Demean" }] }),
  component: PatientActivitiesPage,
});

const DIFFICULTY_LABEL_KEYS = { easier: "activityDifficultyEasier", usual: "activityDifficultyUsual", more: "activityDifficultyMore" };

function PatientActivitiesPage() {
  const { t } = useLanguage();
  const [difficulty, setDifficulty] = useState("usual");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["activity-options"],
    queryFn: () => getActivityOptions(),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl leading-tight text-foreground">{t("activities")}</h1>
        <p className="mt-2 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("activitiesIntro")}</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : isError ? (
        <div className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="text-lg text-foreground">{t("loadError")}</p>
          <Button onClick={() => refetch()} className="mt-4 min-h-[3rem] rounded-2xl text-base">
            {t("retry")}
          </Button>
        </div>
      ) : !data?.can_participate ? (
        <EmptyState icon={Sparkles} title={t("activitiesNotAvailable")} body={t("activitiesAskFamily")} />
      ) : !data.consent_confirmed ? (
        <EmptyState icon={Sparkles} title={t("activitiesNeedConsent")} body={t("activitiesNeedConsentBody")} />
      ) : (
        <>
          <div role="group" aria-label={t("activityDifficulty")} className="flex flex-wrap gap-2">
            {DIFFICULTIES.map((level) => (
              <Button
                key={level}
                variant={level === difficulty ? "default" : "outline"}
                className="min-h-[3rem] rounded-2xl text-base"
                aria-pressed={level === difficulty}
                onClick={() => setDifficulty(level)}
              >
                {t(DIFFICULTY_LABEL_KEYS[level])}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
            {data.items.map((activity) => (
              <ActivityCard key={activity.key} activity={activity} difficulty={difficulty} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

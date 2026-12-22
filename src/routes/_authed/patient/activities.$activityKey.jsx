import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import ActivityPlayer from "@/components/patient/ActivityPlayer";
import { getActivityType } from "@/lib/activities";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/activities/$activityKey")({
  validateSearch: z.object({ difficulty: z.enum(["easier", "usual", "more"]).catch("usual") }),
  head: () => ({ meta: [{ title: "Activity — Demean" }] }),
  component: PatientActivityPage,
});

function PatientActivityPage() {
  const { t } = useLanguage();
  const { activityKey } = Route.useParams();
  const { difficulty } = Route.useSearch();
  const activity = getActivityType(activityKey);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl leading-tight text-foreground">{activity ? activity.label : t("activities")}</h1>
      </div>
      <ActivityPlayer activityKey={activityKey} difficulty={difficulty} />
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import PersonCard from "@/components/patient/PersonCard";
import LiveStatus from "@/components/patient/LiveStatus";
import { Skeleton } from "@/components/ui/skeleton";
import { listCircle } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/people")({
  head: () => ({ meta: [{ title: "My people — Demean" }] }),
  component: PatientPeoplePage,
});

function PatientPeoplePage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["circle"], queryFn: () => listCircle() });

  return (
    <div className="space-y-7 pt-2">
      <h1 className="font-display text-4xl leading-tight text-foreground">{t("people")}</h1>

      {isLoading ? (
        <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0" aria-busy="true">
          <LiveStatus>{t("loadingPeople")}</LiveStatus>
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-3xl border border-border bg-card px-6 py-8 text-center"><p className="text-lg text-foreground">{t("loadError")}</p><button type="button" onClick={() => refetch()} className="mt-4 min-h-12 rounded-xl bg-primary px-6 text-primary-foreground">{t("retry")}</button></div>
      ) : data?.length ? (
        <ul className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
          {data.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </ul>
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-12 text-center">
          <Heart className="mx-auto h-8 w-8 text-muted-foreground/50" strokeWidth={1.4} />
          <p className="mt-4 text-xl text-muted-foreground">{t("noPeople")}</p>
        </div>
      )}
    </div>
  );
}

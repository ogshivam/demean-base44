import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import AboutMe from "@/components/patient/AboutMe";
import LiveStatus from "@/components/patient/LiveStatus";
import { Skeleton } from "@/components/ui/skeleton";
import { getCareProfile } from "@/lib/fns/care-profile";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/about")({
  head: () => ({ meta: [{ title: "About me — Demean" }] }),
  component: PatientAboutPage,
});

function PatientAboutPage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["care-profile"],
    queryFn: () => getCareProfile(),
  });

  if (isLoading) {
    return (
      <div className="space-y-4 pt-2" aria-busy="true">
        <LiveStatus>{t("openingYourPage")}</LiveStatus>
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
      </div>
    );
  }

  if (isError || !data?.allowed) {
    return (
      <div className="space-y-6 pt-2">
        <h1 className="font-display text-4xl leading-tight text-foreground">{t("aboutMe")}</h1>
        <div role="alert" className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="text-lg text-foreground">{t("couldNotOpen")}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 min-h-12 rounded-xl bg-primary px-6 text-primary-foreground"
          >
            {t("retry")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-2">
      <Link to="/patient/contacts" className="inline-flex min-h-11 items-center gap-2 text-lg text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        {t("vcBack")}
      </Link>

      {data.has_profile ? <AboutMe profile={data.profile} /> : (
        <div className="rounded-3xl border border-border bg-card px-6 py-8 text-lg text-foreground">
          {t("notReviewedYet")}
        </div>
      )}

      <p className="text-base leading-relaxed text-muted-foreground">
        {t("familyKeepsPageUpToDate")}
      </p>
    </div>
  );
}
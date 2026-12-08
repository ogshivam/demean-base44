import { requireArea } from "@/lib/area-access";
import { useEffect } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import LoadingScreen from "@/components/app/LoadingScreen";
import PatientShell from "@/components/app/PatientShell";
import { useCareSpace } from "@/lib/useCareSpace";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient")({
  beforeLoad: requireArea("patient"),
  component: PatientLayout,
});

function PatientLayout() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !data?.membership) navigate({ to: "/onboarding", replace: true });
  }, [data, isLoading, navigate]);

  if (isLoading) return <LoadingScreen label={t("openingToday")} />;
  if (!data?.membership) return <LoadingScreen label={t("findingYourPlace")} />;

  return (
    <PatientShell role={data.membership.role} spaces={data.spaces || []}>
      <Outlet />
    </PatientShell>
  );
}
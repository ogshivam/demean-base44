import { requireArea } from "@/lib/area-access";
import { useEffect } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import AppShell from "@/components/app/AppShell";
import LoadingScreen from "@/components/app/LoadingScreen";
import { useCareSpace } from "@/lib/useCareSpace";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver")({
  beforeLoad: requireArea("caregiver"),
  component: CaregiverLayout,
});

function CaregiverLayout() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;
    if (!data?.membership) {
      navigate({ to: "/onboarding", replace: true });
      return;
    }
    if (data.membership.role === "patient") {
      navigate({ to: "/patient/today", replace: true });
    }
    if (data.membership.role === "contributor") {
      navigate({ to: "/contribute", replace: true });
    }
  }, [data, isLoading, navigate]);

  if (isLoading) return <LoadingScreen label={t("openingYourCareSpace")} />;
  if (!data?.membership || data.membership.role === "patient" || data.membership.role === "contributor") {
    return <LoadingScreen label={t("findingYourPlace")} />;
  }

  return (
    <AppShell membership={data.membership} user={data.user} spaces={data.spaces || []}>
      <Outlet />
    </AppShell>
  );
}
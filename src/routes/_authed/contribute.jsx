import { useEffect } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import ContributorShell from "@/components/contributor/ContributorShell";
import LoadingScreen from "@/components/app/LoadingScreen";
import { useCareSpace } from "@/lib/useCareSpace";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/contribute")({
  component: ContributorLayout,
});

function ContributorLayout() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();
  const role = data?.membership?.role;

  useEffect(() => {
    if (isLoading) return;
    if (!data?.membership) {
      navigate({ to: "/onboarding", replace: true });
      return;
    }
    if (role === "patient") navigate({ to: "/patient/today", replace: true });
    else if (role !== "contributor") navigate({ to: "/caregiver/dashboard", replace: true });
  }, [data, isLoading, navigate, role]);

  if (isLoading || !data?.membership || role !== "contributor") {
    return <LoadingScreen label={t("openingYourCareSpace")} />;
  }

  return (
    <ContributorShell membership={data.membership} user={data.user} spaces={data.spaces || []}>
      <Outlet />
    </ContributorShell>
  );
}
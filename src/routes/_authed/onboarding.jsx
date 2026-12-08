import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import LoadingScreen from "@/components/app/LoadingScreen";
import OnboardingForm from "@/components/onboarding/OnboardingForm";
import { useCareSpace } from "@/lib/useCareSpace";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/onboarding")({
  head: () => ({ meta: [{ title: "Set up your care space — Demean" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();

  useEffect(() => {
    if (!data?.membership) return;
    navigate({
      to: data.membership.role === "patient" ? "/patient/today" : "/caregiver/dashboard",
      replace: true,
    });
  }, [data, navigate]);

  if (isLoading) return <LoadingScreen label={t("checkingYourAccount")} />;
  if (data?.membership) return <LoadingScreen label={t("openingYourCareSpace")} />;
  return <OnboardingForm user={data?.user} />;
}
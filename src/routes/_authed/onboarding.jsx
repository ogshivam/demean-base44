import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import LoadingScreen from "@/components/app/LoadingScreen";
import OnboardingForm from "@/components/onboarding/OnboardingForm";
import { useCareSpace } from "@/lib/useCareSpace";

export const Route = createFileRoute("/_authed/onboarding")({
  head: () => ({ meta: [{ title: "Set up your care space — Demean" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();

  useEffect(() => {
    if (!data?.membership) return;
    navigate({
      to: data.membership.role === "patient" ? "/patient/today" : "/caregiver/dashboard",
      replace: true,
    });
  }, [data, navigate]);

  if (isLoading) return <LoadingScreen label="Checking your account" />;
  if (data?.membership) return <LoadingScreen label="Opening your care space" />;
  return <OnboardingForm user={data?.user} />;
}
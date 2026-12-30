import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import LoadingScreen from "@/components/app/LoadingScreen";
import OnboardingForm from "@/components/onboarding/OnboardingForm";
import { useCareSpace } from "@/lib/useCareSpace";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/onboarding")({
  head: () => ({ meta: [{ title: "Set up your care space — Demean" }, { name: "robots", content: "noindex" }] }),
  // `another` is the difference between "I have no care space yet" and "I have
  // one and want a second". Without it an existing member is sent home, which
  // is right for the first case and made the second impossible.
  validateSearch: (search) => (search.another === true || search.another === "true" ? { another: true } : {}),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();
  const { another } = Route.useSearch();

  useEffect(() => {
    if (!data?.membership || another) return;
    navigate({
      to: data.membership.role === "patient" ? "/patient/today" : "/caregiver/dashboard",
      replace: true,
    });
  }, [data, navigate, another]);

  if (isLoading) return <LoadingScreen label={t("checkingYourAccount")} />;
  if (data?.membership && !another) return <LoadingScreen label={t("openingYourCareSpace")} />;
  return <OnboardingForm user={data?.user} additional={Boolean(another && data?.membership)} />;
}
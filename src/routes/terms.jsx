import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, FileText, Scale, UserCog } from "lucide-react";
import MarketingShell, { MarketingSections } from "@/components/marketing/MarketingShell";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of use — Demean" },
      {
        name: "description",
        content:
          "The terms for using Demean: what the service is, what it is not, who owns what is written in a care space, and how an account ends.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  const { t } = useLanguage();

  const sections = [
    { icon: FileText, title: t("termsServiceTitle"), body: t("termsServiceBody") },
    { icon: AlertCircle, title: t("termsNotMedicalTitle"), body: t("termsNotMedicalBody") },
    { icon: UserCog, title: t("termsYourContentTitle"), body: t("termsYourContentBody") },
    { icon: Scale, title: t("termsEndingTitle"), body: t("termsEndingBody") },
  ];

  return (
    <MarketingShell eyebrow={t("termsEyebrow")} title={t("termsTitle")} intro={t("termsIntro")}>
      <MarketingSections sections={sections} />
    </MarketingShell>
  );
}

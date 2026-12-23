import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList, HeartHandshake, UserPlus, Sunrise } from "lucide-react";
import MarketingShell, { MarketingSections } from "@/components/marketing/MarketingShell";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Demean works — three steps" },
      {
        name: "description",
        content:
          "Create a private care space, invite the people you trust, and build familiar routines. A short walk through setting up Demean for someone living with dementia.",
      },
    ],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  const { t } = useLanguage();

  const sections = [
    { icon: ClipboardList, title: t("hiwStep1Title"), body: t("hiwStep1Body") },
    { icon: UserPlus, title: t("hiwStep2Title"), body: t("hiwStep2Body") },
    { icon: Sunrise, title: t("hiwStep3Title"), body: t("hiwStep3Body") },
    { icon: HeartHandshake, title: t("hiwStep4Title"), body: t("hiwStep4Body") },
  ];

  return (
    <MarketingShell eyebrow={t("hiwEyebrow")} title={t("hiwTitle")} intro={t("hiwIntro")}>
      <MarketingSections sections={sections} />
    </MarketingShell>
  );
}

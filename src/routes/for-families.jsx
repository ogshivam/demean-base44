import { createFileRoute } from "@tanstack/react-router";
import { HandHeart, Inbox, MailCheck, Users } from "lucide-react";
import MarketingShell, { MarketingSections } from "@/components/marketing/MarketingShell";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/for-families")({
  head: () => ({
    meta: [
      { title: "Demean for the whole family — share the care" },
      {
        name: "description",
        content:
          "Relatives anywhere can add a story or a photograph, take on a caring task, and keep up with the week. You decide what each person can see and do.",
      },
    ],
  }),
  component: ForFamiliesPage,
});

function ForFamiliesPage() {
  const { t } = useLanguage();

  const sections = [
    { icon: Users, title: t("famInviteTitle"), body: t("famInviteBody") },
    { icon: Inbox, title: t("famContributeTitle"), body: t("famContributeBody") },
    { icon: HandHeart, title: t("famResponsibilitiesTitle"), body: t("famResponsibilitiesBody") },
    { icon: MailCheck, title: t("famUpdateTitle"), body: t("famUpdateBody") },
  ];

  return (
    <MarketingShell eyebrow={t("famEyebrow")} title={t("famTitle")} intro={t("famIntro")}>
      <MarketingSections sections={sections} />
    </MarketingShell>
  );
}

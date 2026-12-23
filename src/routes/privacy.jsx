import { createFileRoute } from "@tanstack/react-router";
import { Download, Eye, Lock, ShieldCheck, Trash2, UserCheck } from "lucide-react";
import MarketingShell, { MarketingSections } from "@/components/marketing/MarketingShell";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — what Demean keeps, and who can see it" },
      {
        name: "description",
        content:
          "What a care space holds, who can read it, how long it is kept, and how to take a copy out or have it erased. Demean does not sell data or show advertising.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { t } = useLanguage();

  const sections = [
    { icon: Lock, title: t("privWhatWeKeepTitle"), body: t("privWhatWeKeepBody") },
    { icon: Eye, title: t("privWhoSeesTitle"), body: t("privWhoSeesBody") },
    { icon: UserCheck, title: t("privPatientTitle"), body: t("privPatientBody") },
    { icon: ShieldCheck, title: t("privNoSellingTitle"), body: t("privNoSellingBody") },
    { icon: Download, title: t("privExportTitle"), body: t("privExportBody") },
    { icon: Trash2, title: t("privErasureTitle"), body: t("privErasureBody") },
  ];

  return (
    <MarketingShell eyebrow={t("navPrivacy")} title={t("privTitle")} intro={t("privIntro")}>
      <MarketingSections sections={sections} />
      <div className="mt-12 border-t border-border/70 pt-8">
        <p className="max-w-prose text-[15px] leading-relaxed text-muted-foreground sm:text-sm">{t("privContact")}</p>
      </div>
    </MarketingShell>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { AudioLines, CalendarHeart, Heart, Images, Download, Sparkles } from "lucide-react";
import MarketingShell, { MarketingSections } from "@/components/marketing/MarketingShell";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "What's inside Demean — memories, routines and a voice companion" },
      {
        name: "description",
        content:
          "Photographs and recordings kept with the words behind them, reminders and routines for the day, and a voice companion that only ever speaks from what the family wrote down.",
      },
    ],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  const { t } = useLanguage();

  const sections = [
    { icon: Images, title: t("featMemoriesTitle"), body: t("featMemoriesBody") },
    { icon: CalendarHeart, title: t("featRoutinesTitle"), body: t("featRoutinesBody") },
    { icon: AudioLines, title: t("featVoiceTitle"), body: t("featVoiceBody") },
    { icon: Heart, title: t("featCheckinsTitle"), body: t("featCheckinsBody") },
    { icon: Sparkles, title: t("featActivitiesTitle"), body: t("featActivitiesBody") },
    { icon: Download, title: t("featExportTitle"), body: t("featExportBody") },
  ];

  return (
    <MarketingShell eyebrow={t("navWhatsInside")} title={t("featTitle")} intro={t("featIntro")}>
      <MarketingSections sections={sections} />
    </MarketingShell>
  );
}

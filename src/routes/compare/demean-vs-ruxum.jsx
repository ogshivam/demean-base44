import { createFileRoute } from "@tanstack/react-router";
import ComparisonPage from "@/components/marketing/ComparisonPage";
import { competitorBySlug } from "@/lib/compare/competitors";

const OTHER = competitorBySlug("ruxum");

export const Route = createFileRoute("/compare/demean-vs-ruxum")({
  head: () => ({
    meta: [
      { title: "Demean vs Ruxum: a free dementia care app compared" },
      {
        name: "description",
        content: `How Demean and Ruxum differ on the patient's own screen, family coordination, memories, reminders, AI, languages and price. Published by Demean, from Ruxum's own pages on ${OTHER.lastVerified}.`,
      },
      { property: "og:title", content: "Demean vs Ruxum" },
      { property: "og:description", content: "A side-by-side comparison of two dementia care apps, with sources and the date each claim was read." },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://demean.online/compare/demean-vs-ruxum" },
    ],
    links: [{ rel: "canonical", href: "https://demean.online/compare/demean-vs-ruxum" }],
  }),
  component: () => <ComparisonPage other={OTHER} />,
});

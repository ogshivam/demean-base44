import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import MarketingShell from "@/components/marketing/MarketingShell";
import { Breadcrumb, Sources } from "@/components/marketing/ComparisonPage";
import { COMPARED, COMPETITORS, DEMEAN } from "@/lib/compare/competitors";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/compare/")({
  head: () => ({
    meta: [
      { title: "Compare dementia care apps — Demean and the alternatives" },
      {
        name: "description",
        content:
          "Side-by-side comparisons of Demean and other dementia care apps, on the patient's own screen, family coordination, memories, reminders, AI, languages and price. Published by Demean, with sources and the date each claim was read.",
      },
      { property: "og:title", content: "Compare dementia care apps" },
      { property: "og:description", content: "What each app says it does, read from its own pages, with every source linked." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://demean.online/compare" },
    ],
    links: [{ rel: "canonical", href: "https://demean.online/compare" }],
  }),
  component: CompareHub,
});

function CompareHub() {
  const { t } = useLanguage();
  const roundups = [
    { to: "/compare/free-dementia-care-apps-india", title: t("cmpIndiaCardTitle"), body: t("cmpIndiaCardBody") },
  ];

  return (
    <MarketingShell eyebrow={t("navCompare")} title={t("cmpHubTitle")} intro={t("cmpHubIntro")}>
      <Breadcrumb />

      <section className="mt-8 border-t border-border/70 pt-10">
        <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpHubSideBySide")}</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {COMPARED.map((other) => (
            <Link
              key={other.slug}
              to={`/compare/demean-vs-${other.slug}`}
              className="rounded-[1.5rem] border border-border/70 bg-card p-6 transition-colors hover:border-primary/40"
            >
              <h3 className="font-display text-xl leading-tight text-foreground">
                {t("cmpBreadcrumbVs", { name: other.name })}
              </h3>
              <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{other.summary}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                {t("cmpReadComparison")}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpHubRoundups")}</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {roundups.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-[1.5rem] border border-border/70 bg-card p-6 transition-colors hover:border-primary/40"
            >
              <h3 className="font-display text-xl leading-tight text-foreground">{item.title}</h3>
              <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{item.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-14 rounded-[1.5rem] border border-border/70 p-6">
        <h2 className="font-display text-xl leading-tight text-foreground">{t("cmpHowWeCompare")}</h2>
        <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{t("cmpHowWeCompareBody")}</p>
        <Link to="/features" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {t("cmpWhatDemeanDoes")}
        </Link>
      </section>

      <Sources products={[DEMEAN, ...COMPETITORS]} />
    </MarketingShell>
  );
}

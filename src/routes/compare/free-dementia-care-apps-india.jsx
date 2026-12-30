import { createFileRoute, Link } from "@tanstack/react-router";
import MarketingShell from "@/components/marketing/MarketingShell";
import { Breadcrumb, Sources } from "@/components/marketing/ComparisonPage";
import { COMPETITORS, DEMEAN, competitorBySlug } from "@/lib/compare/competitors";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/compare/free-dementia-care-apps-india")({
  head: () => ({
    meta: [
      { title: "Free dementia care apps for families in India — what each one is for" },
      {
        name: "description",
        content:
          "Apps an Indian family can use for everyday routines, family coordination, memory aids and voice companions, with what each vendor's own page states, languages, price and what still needs verifying. Published by Demean.",
      },
      { property: "og:title", content: "Free dementia care apps for families in India" },
      { property: "og:description", content: "Different needs, different apps. No single ranking, and every claim sourced from the vendor's own page." },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://demean.online/compare/free-dementia-care-apps-india" },
    ],
    links: [{ rel: "canonical", href: "https://demean.online/compare/free-dementia-care-apps-india" }],
  }),
  component: IndiaRoundup,
});

/**
 * Grouped by what a family is trying to do, not ranked. There is no best
 * dementia app: a household coordinating helpers across three cities and one
 * person who wants to hear a grandchild's name again need different things.
 */
function IndiaRoundup() {
  const { t } = useLanguage();
  const pick = (slug) => competitorBySlug(slug);

  const groups = [
    {
      heading: t("cmpIndiaRoutines"),
      entries: [pick("ruxum"), DEMEAN],
    },
    {
      heading: t("cmpIndiaCoordination"),
      entries: [pick("lumacare"), pick("ruxum")],
    },
    {
      heading: t("cmpIndiaMemories"),
      entries: [DEMEAN, pick("recallcue")],
    },
    {
      heading: t("cmpIndiaVoice"),
      entries: [pick("memotag"), pick("dementiabuddy"), pick("luma-life")],
    },
    {
      heading: t("cmpIndiaProfessional"),
      entries: [pick("anvayaa"), pick("donapp")],
    },
  ];

  return (
    <MarketingShell eyebrow={t("navCompare")} title={t("cmpIndiaTitle")} intro={t("cmpIndiaIntro")}>
      <Breadcrumb label={t("cmpIndiaCardTitle")} path="/compare/free-dementia-care-apps-india" />

      <section className="mt-8 border-t border-border/70 pt-10">
        <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpIndiaNoWinnerHeading")}</h2>
        <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{t("cmpIndiaNoWinnerBody")}</p>
      </section>

      {groups.map((group) => (
        <section key={group.heading} className="mt-12">
          <h2 className="font-display text-2xl leading-tight text-foreground">{group.heading}</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {group.entries.map((entry) => (
              <article key={`${group.heading}-${entry.slug}`} className="rounded-[1.5rem] border border-border/70 bg-card p-6">
                <h3 className="font-display text-xl leading-tight text-foreground">{entry.name}</h3>
                <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{entry.summary}</p>
                {entry.values ? (
                  <dl className="mt-4 space-y-1.5 text-sm">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{t("cmpLanguagesLabel")}</dt>
                      <dd className="text-foreground">{entry.values.languages.note}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{t("cmpPriceLabel")}</dt>
                      <dd className="text-foreground">{entry.values.pricing.note}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{t("cmpDevicesLabel")}</dt>
                      <dd className="text-foreground">{entry.values.platforms.note}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-4 rounded-xl bg-secondary px-3 py-2 text-sm text-muted-foreground">{t("cmpNeedsVerificationNote")}</p>
                )}
                <a
                  href={entry.url}
                  rel="nofollow noopener"
                  className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
                >
                  {t("cmpOfficialSite", { name: entry.name })}
                </a>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="mt-14 rounded-[1.5rem] border border-border/70 p-6">
        <h2 className="font-display text-xl leading-tight text-foreground">{t("cmpIndiaDemeanHeading")}</h2>
        <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{t("cmpIndiaDemeanBody")}</p>
        <Link to="/how-it-works" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {t("cmpSeeHowItWorks")}
        </Link>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpFaqHeading")}</h2>
        <dl className="mt-5 divide-y divide-border/60 border-y border-border/60">
          {[
            { q: t("cmpIndiaFaq1Q"), a: t("cmpIndiaFaq1A") },
            { q: t("cmpIndiaFaq2Q"), a: t("cmpIndiaFaq2A") },
            { q: t("cmpIndiaFaq3Q"), a: t("cmpIndiaFaq3A") },
            { q: t("cmpIndiaFaq4Q"), a: t("cmpIndiaFaq4A") },
          ].map((faq) => (
            <div key={faq.q} className="py-5">
              <dt className="text-base font-medium text-foreground">{faq.q}</dt>
              <dd className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{faq.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Sources products={[DEMEAN, ...COMPETITORS]} />
    </MarketingShell>
  );
}

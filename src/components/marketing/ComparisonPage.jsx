import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import MarketingShell from "@/components/marketing/MarketingShell";
import { COMPARED, DEMEAN, DIMENSIONS } from "@/lib/compare/competitors";
import { useLanguage } from "@/lib/language";

/**
 * The shape every comparison page shares.
 *
 * One component, because a second competitor must not mean a second copy of
 * this markup — and because the honesty has to be structural: the publisher
 * disclosure, the date each claim was read, the note that a vendor's page can
 * change and the link to that page are part of the layout, not something an
 * author remembers to add.
 *
 * What a reader sees and what a crawler receives are the same HTML. Nothing
 * here is hidden, and nothing is written for a machine.
 */

const STATUS_KEYS = {
  available: "cmpStatusAvailable",
  limited: "cmpStatusLimited",
  notDocumented: "cmpStatusNotDocumented",
  notOffered: "cmpStatusNotOffered",
  needsVerification: "cmpStatusNeedsVerification",
};

const STATUS_TONE = {
  available: "bg-primary/10 text-primary",
  limited: "bg-accent/15 text-accent-foreground",
  notDocumented: "bg-secondary text-muted-foreground",
  notOffered: "bg-secondary text-muted-foreground",
  needsVerification: "bg-secondary text-muted-foreground",
};

function Status({ status }) {
  const { t } = useLanguage();
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_TONE[status] || STATUS_TONE.notDocumented}`}>
      {t(STATUS_KEYS[status] || STATUS_KEYS.notDocumented)}
    </span>
  );
}

/** Home → Compare → this page. A real trail of links, and the matching JSON-LD. */
export function Breadcrumb({ label, path }) {
  const { t } = useLanguage();
  const trail = [
    { name: t("homeLabel"), to: "/", url: "https://demean.online/" },
    { name: t("navCompare"), to: "/compare", url: "https://demean.online/compare" },
    ...(path ? [{ name: label, to: path, url: `https://demean.online${path}` }] : []),
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.name,
      item: step.url,
    })),
  };
  return (
    <nav aria-label={t("cmpBreadcrumb")} className="pt-2 text-xs text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {trail.map((step, index) => (
          <li key={step.to} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {index === trail.length - 1 ? (
              <span aria-current="page" className="text-foreground">{step.name}</span>
            ) : (
              <Link to={step.to} className="inline-flex min-h-6 items-center hover:text-foreground">{step.name}</Link>
            )}
          </li>
        ))}
      </ol>
      {/* Only the trail above, restated. No ratings, no reviews, no credentials. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </nav>
  );
}

function SummaryCard({ product, heading }) {
  const { t } = useLanguage();
  return (
    <section className="rounded-[1.5rem] border border-border/70 bg-card p-6">
      <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{heading}</p>
      <h3 className="mt-2 font-display text-2xl leading-tight text-foreground">{product.name}</h3>
      <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{product.summary}</p>
      <a
        href={product.url}
        rel="nofollow noopener"
        className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        {t("cmpOfficialSite", { name: product.name })}
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
}

/**
 * The table. A real `<table>` with row headers, inside a container that scrolls
 * sideways on a narrow phone rather than a second stacked copy of the same
 * facts: one set of rows in the HTML, whoever is reading.
 */
function ComparisonTable({ other }) {
  const { t } = useLanguage();
  return (
    <div className="mt-5 overflow-x-auto rounded-[1.5rem] border border-border/70">
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <caption className="sr-only">{t("cmpTableCaption", { name: other.name })}</caption>
        <thead>
          <tr className="border-b border-border/70 bg-secondary/40">
            <th scope="col" className="px-4 py-3 font-medium text-muted-foreground">{t("cmpDimension")}</th>
            <th scope="col" className="px-4 py-3 font-medium text-foreground">{DEMEAN.name}</th>
            <th scope="col" className="px-4 py-3 font-medium text-foreground">{other.name}</th>
          </tr>
        </thead>
        <tbody>
          {DIMENSIONS.map((dimension) => {
            const mine = DEMEAN.values[dimension.key];
            const theirs = other.values[dimension.key];
            return (
              <tr key={dimension.key} className="border-b border-border/50 align-top last:border-0">
                <th scope="row" className="px-4 py-4 font-medium text-foreground">{dimension.label}</th>
                {[mine, theirs].map((value, index) => (
                  <td key={index} className="px-4 py-4">
                    <Status status={value.status} />
                    <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">{value.note}</p>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Faqs({ faqs }) {
  const { t } = useLanguage();
  if (!faqs?.length) return null;
  return (
    <section className="mt-14">
      <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpFaqHeading")}</h2>
      <dl className="mt-5 divide-y divide-border/60 border-y border-border/60">
        {faqs.map((faq) => (
          <div key={faq.q} className="py-5">
            <dt className="text-base font-medium text-foreground">{faq.q}</dt>
            <dd className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{faq.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Who published this, when each claim was read, and where it came from. */
export function Sources({ products }) {
  const { t } = useLanguage();
  return (
    <section className="mt-14 rounded-[1.5rem] bg-secondary/40 p-6 text-sm text-muted-foreground">
      <h2 className="font-display text-xl leading-tight text-foreground">{t("cmpSourcesHeading")}</h2>
      <ul className="mt-4 space-y-2">
        {products.map((product) => (
          <li key={product.slug}>
            <a href={product.url} rel="nofollow noopener" className="inline-flex min-h-11 items-center text-primary hover:underline lg:min-h-6">
              {product.url}
            </a>
            <span className="ml-2">{t("cmpVerifiedOn", { date: product.lastVerified })}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-prose leading-relaxed">{t("cmpVendorReported")}</p>
      <p className="mt-2 max-w-prose leading-relaxed">{t("cmpPublisherDisclosure")}</p>
      <p className="mt-2 max-w-prose leading-relaxed">{t("cmpNotMedical")}</p>
    </section>
  );
}

export default function ComparisonPage({ other }) {
  const { t } = useLanguage();
  const path = `/compare/demean-vs-${other.slug}`;
  return (
    <MarketingShell
      eyebrow={t("navCompare")}
      title={t("cmpPageTitle", { name: other.name })}
      intro={t("cmpPageIntro")}
    >
      <Breadcrumb label={t("cmpBreadcrumbVs", { name: other.name })} path={path} />

      <div className="mt-8 grid gap-5 border-t border-border/70 pt-10 md:grid-cols-2">
        <SummaryCard product={DEMEAN} heading={t("cmpThisApp")} />
        <SummaryCard product={other} heading={t("cmpTheOtherApp")} />
      </div>

      <section className="mt-14">
        <h2 className="font-display text-2xl leading-tight text-foreground">{t("cmpTableHeading")}</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{t("cmpAbsenceNote")}</p>
        <ComparisonTable other={other} />
      </section>

      <section className="mt-14 grid gap-5 md:grid-cols-3">
        {[
          { heading: t("cmpWhereDemean"), body: other.demeanFits },
          { heading: t("cmpWhereOther", { name: other.name }), body: other.otherFits },
          { heading: t("cmpWhereNeither"), body: other.neitherFits },
        ].map((block) => (
          <section key={block.heading} className="rounded-[1.5rem] border border-border/70 p-6">
            <h3 className="font-display text-xl leading-tight text-foreground">{block.heading}</h3>
            <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{block.body}</p>
          </section>
        ))}
      </section>

      <section className="mt-14 rounded-[1.5rem] border border-border/70 p-6">
        <h2 className="font-display text-xl leading-tight text-foreground">{t("cmpBestForHeading", { name: other.name })}</h2>
        <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{other.bestFor}</p>
        <h3 className="mt-5 text-base font-medium text-foreground">{t("cmpBestForDemean")}</h3>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{DEMEAN.bestFor}</p>
        <Link to="/how-it-works" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {t("cmpSeeHowItWorks")}
        </Link>
      </section>

      <Faqs faqs={other.faqs} />

      {/* The other comparisons, so no page is a dead end and a reader who
          picked the wrong one is one link from the right one. */}
      <section className="mt-14 border-t border-border/70 pt-8">
        <h2 className="font-display text-xl leading-tight text-foreground">{t("cmpOtherComparisons")}</h2>
        <nav aria-label={t("cmpOtherComparisons")} className="mt-3 flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-6">
          {COMPARED.filter((entry) => entry.slug !== other.slug).map((entry) => (
            <Link
              key={entry.slug}
              to={`/compare/demean-vs-${entry.slug}`}
              className="inline-flex min-h-11 items-center text-sm text-primary hover:underline lg:min-h-8"
            >
              {t("cmpBreadcrumbVs", { name: entry.name })}
            </Link>
          ))}
          <Link to="/compare/free-dementia-care-apps-india" className="inline-flex min-h-11 items-center text-sm text-primary hover:underline lg:min-h-8">
            {t("cmpIndiaCardTitle")}
          </Link>
        </nav>
      </section>

      <Sources products={[DEMEAN, other]} />
    </MarketingShell>
  );
}

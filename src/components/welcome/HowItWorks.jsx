import { useLanguage } from "@/lib/language";

/** Three restrained columns explaining who Demean is for. */
export default function HowItWorks() {
  const { t } = useLanguage();
  // Built inside the component, not at module scope: these are translated, and
  // a module-level array would freeze whichever language loaded first.
  const steps = [
    { key: "patient", label: t("forThePersonYouCareFor"), title: t("oneCalmScreen"), body: t("aLargeQuietTodayView") },
    { key: "caregiver", label: t("forYou"), title: t("aPlaceToKeepItAll"), body: t("photographsStoriesNamesAndPlaces") },
    { key: "family", label: t("forYourFamily"), title: t("onlyWhoYouInvite"), body: t("eachPersonGetsExactlyTheAccess") },
  ];

  return (
    <section className="border-t border-border/70 pt-10 sm:pt-14">
      {/* Three columns need about 240px each before the display headings start
          breaking mid-word, so they wait for `md` rather than `sm`. */}
      <div className="grid gap-8 sm:grid-cols-2 sm:gap-x-10 md:grid-cols-3 md:gap-8">
        {steps.map((step) => (
          <div key={step.key}>
            <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{step.label}</p>
            <h2 className="mt-3 font-display text-2xl leading-tight text-foreground">{step.title}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

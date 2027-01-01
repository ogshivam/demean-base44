import { useEffect } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, AudioLines, CalendarHeart, Download, HeartHandshake, Images, Languages, Lock, ShieldCheck, UsersRound } from "lucide-react";
import Brand from "@/components/Brand";
import WelcomeHero from "@/components/welcome/WelcomeHero";
import HowItWorks from "@/components/welcome/HowItWorks";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { bootstrapQuery } from "@/lib/useCareSpace";
import { useHydrated } from "@/lib/useHydrated";
import { loadGoogleAds } from "@/lib/google-ads";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Demean — a quiet place for memories" },
      {
        name: "description",
        content:
          "A memory and daily-life companion for people living with dementia and the family who care for them. Calm by design, private by default.",
      },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const { t } = useLanguage();
  const { navigateToLogin, isLoadingAuth, isAuthenticated } = useAuth();
  const signedIn = useHydrated() && isAuthenticated;

  // Advertising measurement belongs on the pages advertising pays for.
  useEffect(() => loadGoogleAds(), []);
  const navigate = useNavigate();
  const { data } = useQuery({ ...bootstrapQuery, enabled: isAuthenticated });

  // Someone already signed in goes straight to their own space.
  useEffect(() => {
    if (!data) return;
    if (data.membership) {
      navigate({
        to: data.membership.role === "patient"
          ? "/patient/today"
          : data.membership.role === "contributor"
            ? "/contribute"
            : "/caregiver/dashboard",
        replace: true,
      });
      return;
    }
    navigate({ to: data.user.role === "admin" ? "/admin/platform" : "/onboarding", replace: true });
  }, [data, navigate]);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[42rem] bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--accent)/0.14),transparent_70%)]"
      />

      {/* Horizontal padding carries the landscape notch inset: `px-safe` would
          replace the padding rather than add to it. */}
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3 gutter-safe py-3 sm:[--gutter:1.5rem] sm:py-7">
        <Brand />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            className="min-h-11 rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-0"
            onClick={navigateToLogin}
          >
            {t("signIn")}
          </Button>
          {signedIn ? (
            <Button className="hidden rounded-full px-5 sm:inline-flex" onClick={navigateToLogin} disabled={isLoadingAuth}>
              {t("openDemean")}
            </Button>
          ) : null}
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl gutter-safe pb-16 sm:[--gutter:1.5rem] sm:pb-20">
        {/* On a phone this is one column that leads with the headline and the
            single action that matters; the product preview follows underneath
            rather than fighting it for the fold. The two-column composition
            returns at `lg`, where there is room for both at once. */}
        <section className="grid items-center gap-10 pb-16 pt-2 sm:gap-14 sm:pb-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:pb-24 lg:pt-16">
          <div className="max-w-xl">
            <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
              {t("heroEyebrowDementia")}
            </p>
            <h1 className="mt-3 font-display text-[1.75rem] leading-[1.08] tracking-[-0.01em] text-foreground min-[375px]:text-[2.375rem] sm:mt-6 sm:text-5xl lg:text-6xl">
              {t("heroHeadlineDementia")}
            </h1>
            <p className="mt-3 max-w-prose text-[15px] leading-6 text-muted-foreground min-[375px]:mt-4 min-[375px]:text-base min-[375px]:leading-relaxed sm:mt-7 sm:max-w-md sm:text-[17px]">
              {t("heroSubheadDementia")}
            </p>

            <div className="mt-5 flex flex-col gap-3 min-[375px]:mt-6 sm:mt-10 sm:flex-row sm:items-center">
              <Button
                size="lg"
                className="h-12 w-full rounded-full px-7 text-[15px] shadow-soft sm:w-auto"
                onClick={navigateToLogin}
                disabled={isLoadingAuth}
              >
                {signedIn ? t("openYourCareSpace") : t("createACareSpaceFree")}
                <ArrowRight className="ml-2 h-4 w-4" strokeWidth={1.8} />
              </Button>
              {signedIn ? null : (
                <button
                  type="button"
                  className="min-h-11 text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground sm:ml-2"
                  onClick={navigateToLogin}
                  disabled={isLoadingAuth}
                >
                  {t("alreadyHaveACareSpaceSignIn")}
                </button>
              )}
            </div>

            {/* Two tidy rows on a phone rather than four ragged ones, which is
                what pushed the preview a whole screen further down. */}
            <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] text-muted-foreground sm:mt-10 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
              <li className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                {t("proofNoAdsNoSelling")}
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                {t("proofAccessPerPerson")}
              </li>
              <li className="flex items-center gap-2">
                <Languages className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                {t("proofThreeLanguages")}
              </li>
              <li className="flex items-center gap-2">
                <Download className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                {t("proofTakeYourCopy")}
              </li>
            </ul>
          </div>

          <WelcomeHero />
        </section>

        <HowItWorks />

        <section className="mt-16 rounded-[1.75rem] border border-border bg-card p-6 shadow-soft sm:mt-24 sm:rounded-[2rem] sm:p-12" aria-labelledby="features-heading">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{t("madeForEverydayCare")}</p>
          <h2 id="features-heading" className="mt-4 max-w-2xl font-display text-[1.75rem] leading-tight text-foreground sm:text-4xl">{t("familiarMomentsSharedByThePeople")}</h2>
          <div className="mt-8 grid gap-7 sm:mt-10 sm:grid-cols-2 sm:gap-8 lg:grid-cols-4">
            {[
              { icon: Images, title: t("keepTheirStories"), text: t("gatherMemoriesPhotographsAndRecordings") },
              { icon: CalendarHeart, title: t("findADailyRhythm"), text: t("organiseRoutinesAndRemindersAround") },
              { icon: UsersRound, title: t("bringFamilyCloser"), text: t("inviteRelativesToShareStories") },
              { icon: AudioLines, title: t("listenAndConnect"), text: t("playMemoriesAloudAndMake") },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="space-y-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <h3 className="font-display text-lg text-foreground">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="mt-16 grid items-center gap-8 sm:mt-20 sm:gap-10 lg:grid-cols-2" aria-labelledby="together-heading">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{t("forFamiliesTogether")}</p>
            <h2 id="together-heading" className="mt-4 font-display text-[1.75rem] leading-tight sm:text-4xl">{t("careFeelsLighterWhenTheLittle")}</h2>
            <p className="mt-5 max-w-prose text-base leading-relaxed text-muted-foreground lg:max-w-xl">{t("whetherFamilyIsNearbyOrIn")}</p>
            <ol className="mt-7 space-y-4 text-sm leading-relaxed text-foreground">
              <li><strong>{t("homeStep1")}</strong> {t("setUpASharedPlaceAround")}</li>
              <li><strong>{t("homeStep2")}</strong> {t("chooseWhoCanContributeAndWhat")}</li>
              <li><strong>{t("homeStep3")}</strong> {t("addRemindersPhotographsAndStoriesOver")}</li>
            </ol>
          </div>
          <div className="[perspective:900px]" aria-label={t("anExampleOfAFamilyCare")}>
            <div className="rounded-3xl border border-border bg-card p-6 shadow-lift motion-safe:transition-transform motion-safe:duration-500 lg:[transform:rotateY(7deg)_rotateX(3deg)] lg:hover:[transform:rotateY(0deg)_rotateX(0deg)]">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{t("aDayTogether")}</p>
              <p className="mt-3 font-display text-2xl">{t("aLittleMoreFamiliar")}</p>
              <div className="mt-6 space-y-3">
                <div className="rounded-2xl bg-secondary p-4"><p className="text-xs uppercase text-muted-foreground">{t("homeMorningLabel")}</p><p className="mt-1 font-medium">{t("teaAndAFamiliarRoutine")}</p></div>
                <div className="rounded-2xl bg-accent/10 p-4"><p className="text-xs text-muted-foreground">{t("aFamilyMemory")}</p><p className="mt-1 font-medium">{t("storiesWorthHearingAgain")}</p></div>
                <div className="rounded-2xl border border-border p-4"><p className="text-xs text-muted-foreground">{t("familyCircle")}</p><p className="mt-1 font-medium">{t("aSharedPlaceForLovedOnes")}</p></div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">{t("illustrativeExample")}</p>
            </div>
          </div>
        </section>
        <section className="mt-12 flex flex-col items-start justify-between gap-6 rounded-[1.75rem] bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:rounded-[2rem] sm:p-12">
          <div><HeartHandshake className="h-7 w-7" aria-hidden="true" /><h2 className="mt-4 font-display text-2xl sm:text-3xl">{t("makeRoomForTheStoriesYou")}</h2><p className="mt-2 max-w-prose text-sm leading-relaxed text-primary-foreground/85 sm:max-w-xl">{t("startACareSpaceForYour")}</p></div>
          <Button variant="secondary" size="lg" className="min-h-11 w-full shrink-0 rounded-full sm:w-auto" onClick={navigateToLogin} disabled={isLoadingAuth}>{t("getStarted")} <ArrowRight className="ml-2 h-4 w-4" /></Button>
        </section>

        <footer className="mt-16 border-t border-border/70 pt-8 text-xs text-muted-foreground">
          {/* Footer links help readers reach the other public
              pages on a phone, so they get touch-sized rows rather than a
              dense wrap. */}
          <nav className="flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
            <Link to="/how-it-works" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navHowItWorks")}</Link>
            <Link to="/features" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navWhatsInside")}</Link>
            <Link to="/for-families" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navForFamilies")}</Link>
            <Link to="/privacy" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navPrivacy")}</Link>
            <Link to="/compare" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navCompare")}</Link>
            <Link to="/blog" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navResources")}</Link>
            <Link to="/terms" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">{t("navTerms")}</Link>
          </nav>
          <div className="mt-5 flex flex-col gap-2 pb-safe sm:flex-row sm:items-center sm:justify-between">
            <p>{t("demeanIsACompanionNotA")}</p>
            <p className="text-muted-foreground">© Demean</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

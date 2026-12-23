import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import Brand from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { useHydrated } from "@/lib/useHydrated";
import { loadGoogleAds } from "@/lib/google-ads";
import { useLanguage } from "@/lib/language";

/**
 * The frame every public page outside the home screen sits in.
 *
 * It exists because the five pages below it are real destinations, not
 * anchors: an advert that promises "how it works" and lands on the home page
 * with a scroll offset is the same page three times over, and both the reader
 * and the ad review notice. Header, footer and the closing call stay in one
 * place so the pages differ in what they say, never in how they are built.
 */
export default function MarketingShell({ eyebrow, title, intro, children }) {
  const { t } = useLanguage();
  const { navigateToLogin, isLoadingAuth, isAuthenticated } = useAuth();
  const signedIn = useHydrated() && isAuthenticated;

  // Advertising measurement belongs on the pages advertising pays for.
  useEffect(() => loadGoogleAds(), []);

  // Built inside the component: these are translated, and a module-level array
  // would freeze whichever language happened to load first.
  const pages = [
    { to: "/how-it-works", label: t("navHowItWorks") },
    { to: "/features", label: t("navWhatsInside") },
    { to: "/for-families", label: t("navForFamilies") },
    { to: "/privacy", label: t("navPrivacy") },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--accent)/0.12),transparent_70%)]"
      />

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-7">
        <Brand />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            className="rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground"
            onClick={navigateToLogin}
          >
            {t("signIn")}
          </Button>
          <Button className="hidden rounded-full px-5 sm:inline-flex" onClick={navigateToLogin} disabled={isLoadingAuth}>
            {signedIn ? t("openDemean") : t("getStarted")}
          </Button>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-6 pb-20">
        <section className="max-w-2xl pb-10 pt-6">
          <p className="text-[10px] uppercase tracking-[0.28em] text-accent">{eyebrow}</p>
          <h1 className="mt-4 font-display text-4xl leading-[1.1] text-foreground sm:text-5xl">{title}</h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground">{intro}</p>
        </section>

        {children}

        <section className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[2rem] bg-primary p-8 text-primary-foreground sm:flex-row sm:items-center sm:p-12">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl">{t("startACareSpaceToday")}</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-primary-foreground/85">{t("itTakesAFewMinutesAndNothing")}</p>
          </div>
          <Button
            variant="secondary"
            size="lg"
            className="shrink-0 rounded-full"
            onClick={navigateToLogin}
            disabled={isLoadingAuth}
          >
            {t("getStarted")} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </section>

        <footer className="mt-14 border-t border-border/70 pt-8 text-xs text-muted-foreground">
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            {pages.map((page) => (
              <Link key={page.to} to={page.to} className="hover:text-foreground">
                {page.label}
              </Link>
            ))}
            <Link to="/terms" className="hover:text-foreground">
              {t("navTerms")}
            </Link>
          </nav>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>{t("demeanIsACompanionNotA")}</p>
            <p className="text-muted-foreground/80">© Demean</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

/** A plain stack of headed paragraphs — the shape four of the five pages need. */
export function MarketingSections({ sections }) {
  return (
    <div className="grid gap-10 border-t border-border/70 pt-12 sm:grid-cols-2 sm:gap-x-12 sm:gap-y-12">
      {sections.map((section) => (
        <section key={section.title}>
          {section.icon ? <section.icon className="h-6 w-6 text-accent" aria-hidden="true" /> : null}
          <h2 className="mt-3 font-display text-2xl leading-tight text-foreground">{section.title}</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{section.body}</p>
        </section>
      ))}
    </div>
  );
}

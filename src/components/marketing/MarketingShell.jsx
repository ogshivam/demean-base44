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
    { to: "/compare", label: t("navCompare") },
    { to: "/blog", label: t("navResources") },
  ];

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--accent)/0.12),transparent_70%)]"
      />

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-2 gutter-safe py-4 sm:[--gutter:1.5rem] sm:py-7">
        <Brand />
        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            variant="ghost"
            className="min-h-11 rounded-full px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground sm:min-h-0 sm:px-4"
            onClick={navigateToLogin}
          >
            {t("signIn")}
          </Button>
          {/* These are advertised landing pages: the action they are paid to
              offer cannot be the one control hidden on a phone. */}
          <Button className="min-h-11 rounded-full px-4 sm:min-h-0 sm:px-5" onClick={navigateToLogin} disabled={isLoadingAuth}>
            {signedIn ? t("openDemean") : t("getStarted")}
          </Button>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-5xl gutter-safe pb-16 sm:[--gutter:1.5rem] sm:pb-20">
        <section className="max-w-2xl pb-8 pt-2 sm:pb-10 sm:pt-6">
          <p className="text-[10px] uppercase tracking-[0.28em] text-accent">{eyebrow}</p>
          <h1 className="mt-3 font-display text-[2rem] leading-[1.1] text-foreground min-[375px]:text-[2.25rem] sm:mt-4 sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-prose text-base leading-relaxed text-muted-foreground sm:mt-5">{intro}</p>
        </section>

        {children}

        <section className="mt-14 flex flex-col items-start justify-between gap-6 rounded-[1.75rem] bg-primary p-6 text-primary-foreground sm:mt-16 sm:flex-row sm:items-center sm:rounded-[2rem] sm:p-12">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl">{t("startACareSpaceToday")}</h2>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-primary-foreground/85 sm:max-w-xl">{t("itTakesAFewMinutesAndNothing")}</p>
          </div>
          <Button
            variant="secondary"
            size="lg"
            className="min-h-11 w-full shrink-0 rounded-full sm:w-auto"
            onClick={navigateToLogin}
            disabled={isLoadingAuth}
          >
            {t("getStarted")} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </section>

        <footer className="mt-14 border-t border-border/70 pt-8 text-xs text-muted-foreground">
          {/* The footer is how a reader moves between the five public pages on
              a phone, so each link is a row they can hit, not a word in a wrap. */}
          <nav className="flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
            {pages.map((page) => (
              <Link key={page.to} to={page.to} className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">
                {page.label}
              </Link>
            ))}
            <Link to="/terms" className="inline-flex min-h-11 min-w-6 items-center hover:text-foreground lg:min-h-6">
              {t("navTerms")}
            </Link>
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

/**
 * A plain stack of headed paragraphs — the shape all five pages need.
 *
 * One column on a phone with a ruled gap between sections, so a reader
 * scrolling a privacy page can tell where one answer ends and the next
 * begins; two columns from `md`, where a column is still wide enough to read.
 * Each body is capped at a prose measure rather than at the container, which
 * is what kept 100-character lines off a 1920 monitor.
 */
export function MarketingSections({ sections }) {
  return (
    <div className="grid border-t border-border/70 pt-10 sm:pt-12 md:grid-cols-2 md:gap-x-12 md:gap-y-12">
      {sections.map((section) => (
        <section
          key={section.title}
          className="border-b border-border/50 py-7 first:pt-0 last:border-0 last:pb-0 md:border-0 md:py-0 md:first:pt-0 md:last:pb-0"
        >
          {section.icon ? <section.icon className="h-6 w-6 text-accent" aria-hidden="true" /> : null}
          <h2 className="mt-3 font-display text-2xl leading-tight text-foreground">{section.title}</h2>
          <p className="mt-2.5 max-w-prose text-[15px] leading-relaxed text-muted-foreground sm:text-sm">{section.body}</p>
        </section>
      ))}
    </div>
  );
}

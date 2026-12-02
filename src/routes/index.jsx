import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import Brand from "@/components/Brand";
import WelcomeHero from "@/components/welcome/WelcomeHero";
import HowItWorks from "@/components/welcome/HowItWorks";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { bootstrapQuery } from "@/lib/useCareSpace";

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
  const { navigateToLogin, isLoadingAuth, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { data } = useQuery({ ...bootstrapQuery, enabled: isAuthenticated });

  // Someone already signed in goes straight to their own space.
  useEffect(() => {
    if (!data) return;
    if (data.membership) {
      navigate({
        to: data.membership.role === "patient" ? "/patient/today" : "/caregiver/dashboard",
        replace: true,
      });
      return;
    }
    navigate({ to: data.user.role === "admin" ? "/admin/platform" : "/onboarding", replace: true });
  }, [data, navigate]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[42rem] bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--accent)/0.14),transparent_70%)]"
      />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-7">
        <Brand />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            className="rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground"
            onClick={navigateToLogin}
          >
            Sign in
          </Button>
          <Button
            className="hidden rounded-full px-5 sm:inline-flex"
            onClick={navigateToLogin}
            disabled={isLoadingAuth}
          >
            {isAuthenticated ? "Open Demean" : "Get started"}
          </Button>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-6 pb-20">
        <section className="grid items-center gap-16 pb-24 pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:pt-16">
          <div className="max-w-xl">
            <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
              Memory &amp; daily-life companion
            </p>
            <h1 className="mt-6 font-display text-[2.75rem] leading-[1.04] tracking-[-0.01em] text-foreground sm:text-6xl">
              A quiet place for the memories that hold a family together.
            </h1>
            <p className="mt-7 max-w-md text-[17px] leading-relaxed text-muted-foreground">
              Demean keeps photographs, stories and everyday routines in one calm place — so the person you care for
              always knows what today holds, and who is close by.
            </p>

            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                className="h-12 rounded-full px-7 text-[15px] shadow-[0_16px_36px_-20px_rgba(40,60,50,0.8)]"
                onClick={navigateToLogin}
                disabled={isLoadingAuth}
              >
                {isAuthenticated ? "Open your care space" : "Sign in to your care space"}
                <ArrowRight className="ml-2 h-4 w-4" strokeWidth={1.8} />
              </Button>
              <Button
                variant="ghost"
                size="lg"
                className="h-12 rounded-full px-5 text-[15px] text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                onClick={navigateToLogin}
                disabled={isLoadingAuth}
              >
                Create a care space
              </Button>
            </div>

            <ul className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-[13px] text-muted-foreground">
              <li className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                Private by default
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.8} />
                Only the people you invite
              </li>
            </ul>
          </div>

          <WelcomeHero />
        </section>

        <HowItWorks />

        <footer className="mt-16 flex flex-col gap-3 border-t border-border/70 pt-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Demean is a companion, not a medical device. It never diagnoses or advises on care.</p>
          <p className="text-muted-foreground/80">© Demean</p>
        </footer>
      </main>
    </div>
  );
}
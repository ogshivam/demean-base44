import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, AudioLines, CalendarHeart, HeartHandshake, Lock, ShieldCheck, UsersRound, Images } from "lucide-react";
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
              Demean brings photographs, family stories and daily routines together in one calm place, helping families stay connected through the moments that matter.
            </p>

            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                className="h-12 rounded-full px-7 text-[15px] shadow-soft"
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

        <section className="mt-24 rounded-[2rem] border border-border bg-card p-7 shadow-soft sm:p-12" aria-labelledby="features-heading">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Made for everyday care</p>
          <h2 id="features-heading" className="mt-4 max-w-2xl font-display text-3xl text-foreground sm:text-4xl">Familiar moments, shared by the people who care.</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Images, title: "Keep their stories", text: "Gather memories, photographs and recordings in a shared family space." },
              { icon: CalendarHeart, title: "Find a daily rhythm", text: "Organise routines and reminders around the person’s day." },
              { icon: UsersRound, title: "Bring family closer", text: "Invite relatives to share stories for a caregiver to review." },
              { icon: AudioLines, title: "Listen and connect", text: "Play memories aloud and make space for gentle check-ins." },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="space-y-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <h3 className="font-display text-lg text-foreground">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="mt-20 grid items-center gap-10 lg:grid-cols-2" aria-labelledby="together-heading">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">For families, together</p>
            <h2 id="together-heading" className="mt-4 font-display text-3xl leading-tight sm:text-4xl">Care feels lighter when the little details are shared.</h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">Whether family is nearby or in another city, bring their stories together and give caregivers a clearer picture of the day.</p>
            <ol className="mt-7 space-y-4 text-sm leading-relaxed text-foreground">
              <li><strong>1. Create a care space.</strong> Set up a shared place around the person you care for.</li>
              <li><strong>2. Invite trusted people.</strong> Choose who can contribute and what they can access.</li>
              <li><strong>3. Build familiar routines.</strong> Add reminders, photographs and stories over time.</li>
            </ol>
          </div>
          <div className="[perspective:900px]" aria-label="An example of a family care space">
            <div className="rounded-3xl border border-border bg-card p-6 shadow-lift motion-safe:transition-transform motion-safe:duration-500 lg:[transform:rotateY(7deg)_rotateX(3deg)] lg:hover:[transform:rotateY(0deg)_rotateX(0deg)]">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">A day, together</p>
              <p className="mt-3 font-display text-2xl">A little more familiar</p>
              <div className="mt-6 space-y-3">
                <div className="rounded-2xl bg-secondary p-4"><p className="text-xs text-muted-foreground">MORNING</p><p className="mt-1 font-medium">Tea and a familiar routine</p></div>
                <div className="rounded-2xl bg-accent/10 p-4"><p className="text-xs text-muted-foreground">A FAMILY MEMORY</p><p className="mt-1 font-medium">Stories worth hearing again</p></div>
                <div className="rounded-2xl border border-border p-4"><p className="text-xs text-muted-foreground">FAMILY CIRCLE</p><p className="mt-1 font-medium">A shared place for loved ones</p></div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Illustrative example</p>
            </div>
          </div>
        </section>
        <section className="mt-12 flex flex-col items-start justify-between gap-6 rounded-[2rem] bg-primary p-8 text-primary-foreground sm:flex-row sm:items-center sm:p-12">
          <div><HeartHandshake className="h-7 w-7" aria-hidden="true" /><h2 className="mt-4 font-display text-2xl sm:text-3xl">Make room for the stories you share.</h2><p className="mt-2 max-w-xl text-sm leading-relaxed text-primary-foreground/85">Start a care space for your family and build it together, at your own pace.</p></div>
          <Button variant="secondary" size="lg" className="shrink-0 rounded-full" onClick={navigateToLogin} disabled={isLoadingAuth}>Get started <ArrowRight className="ml-2 h-4 w-4" /></Button>
        </section>

        <footer className="mt-16 flex flex-col gap-3 border-t border-border/70 pt-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Demean is a companion, not a medical device. It never diagnoses or advises on care.</p>
          <p className="text-muted-foreground/80">© Demean</p>
        </footer>
      </main>
    </div>
  );
}

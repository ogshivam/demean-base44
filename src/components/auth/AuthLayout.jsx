import { HeartHandshake, ShieldCheck, Sparkles } from "lucide-react";
import Brand from "@/components/Brand";

// Shared by the app's sign-in, registration and account-recovery pages.
export function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <main className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(26rem,0.9fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar px-12 py-12 text-sidebar-foreground lg:flex lg:flex-col xl:px-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-1/4 h-80 w-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 top-1/3 h-80 w-80 rounded-full border border-white/10" />
        <Brand size="lg" tone="sidebar" />
        <div className="relative my-auto max-w-lg py-20">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/75">A place for care, together</p>
          <h2 className="font-display text-4xl leading-tight xl:text-5xl">Keep the moments that matter close.</h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-sidebar-foreground/80">A calm space for memories, everyday routines and the people who care for one another.</p>
          <div className="mt-10 flex items-start gap-3 text-sm leading-relaxed text-sidebar-foreground/80">
            <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Made for families and people living with memory changes.</span>
          </div>
        </div>
        <p className="relative flex items-center gap-2 text-sm text-sidebar-foreground/70"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Your care space, shared with the people you choose.</p>
      </aside>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:px-12" aria-labelledby="auth-title">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden"><Brand size="md" /></div>
          <div className="mb-7">
            <span className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-6 w-6" aria-hidden="true" /></span>
            <h1 id="auth-title" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            {subtitle ? <p className="mt-2 text-base text-muted-foreground">{subtitle}</p> : null}
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-8">{children}</div>
          {footer ? <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p> : null}
          <p className="mt-7 flex items-center justify-center gap-2 text-xs text-muted-foreground"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> A little more ease, every day.</p>
        </div>
      </section>
    </main>
  );
}

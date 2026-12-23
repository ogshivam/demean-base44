import { HeartHandshake, ShieldCheck, Sparkles } from "lucide-react";
import Brand from "@/components/Brand";
import { useLanguage } from "@/lib/language";

// Shared by the app's sign-in, registration and account-recovery pages.
export function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  const { t } = useLanguage();
  return (
    <main className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(26rem,0.9fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar px-12 py-12 text-sidebar-foreground lg:flex lg:flex-col xl:px-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-1/4 h-80 w-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 top-1/3 h-80 w-80 rounded-full border border-white/10" />
        <Brand size="lg" tone="sidebar" />
        <div className="relative my-auto max-w-lg py-20">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/75">{t("authTagline")}</p>
          <h2 className="font-display text-4xl leading-tight xl:text-5xl">{t("authHeroTitle")}</h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-sidebar-foreground/80">{t("authHeroBody")}</p>
          <div className="mt-10 flex items-start gap-3 text-sm leading-relaxed text-sidebar-foreground/80">
            <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t("authHeroFamilies")}</span>
          </div>
        </div>
        <p className="relative flex items-center gap-2 text-sm text-sidebar-foreground/70"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> {t("authShieldLine")}</p>
      </aside>

      {/* `items-start` on a phone, not `items-center`: a centred column is
          pushed off the top of the window when the keyboard opens and the
          visual viewport halves. `min-h-dvh` rather than `vh` so the last
          control is not left under the browser's own address bar. */}
      <section
        className="flex min-h-dvh flex-col items-stretch justify-start px-[max(1.25rem,env(safe-area-inset-left))] pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:items-center sm:px-8 sm:py-10 lg:justify-center lg:px-12"
        aria-labelledby="auth-title"
      >
        <div className="w-full max-w-md">
          <div className="mb-7 lg:hidden"><Brand size="md" /></div>
          <div className="mb-6 sm:mb-7">
            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary sm:mb-5"><Icon className="h-6 w-6" aria-hidden="true" /></span>
            <h1 id="auth-title" className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight min-[375px]:text-3xl sm:text-4xl">{title}</h1>
            {subtitle ? <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground sm:text-base">{subtitle}</p> : null}
          </div>
          <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm min-[375px]:p-5 sm:p-8">{children}</div>
          {footer ? <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p> : null}
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground sm:mt-7"><Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t("authFooterLine")}</p>
        </div>
      </section>
    </main>
  );
}

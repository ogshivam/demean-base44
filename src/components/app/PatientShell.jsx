import { Link, useRouterState } from "@tanstack/react-router";
import { Heart, Images, Phone, Puzzle, Sparkles, Sun } from "lucide-react";
import Brand from "@/components/Brand";
import PatientDisplaySettings from "@/components/patient/PatientDisplaySettings";
import PatientSpaceSwitcher from "@/components/patient/PatientSpaceSwitcher";
import { PatientDisplayProvider } from "@/lib/PatientDisplayContext";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const DESTINATIONS = [
  { to: "/patient/today", label: "today", icon: Sun },
  { to: "/patient/memories", label: "memories", icon: Images },
  { to: "/patient/moments", label: "moments", icon: Sparkles },
  { to: "/patient/activities", label: "activities", icon: Puzzle },
  { to: "/patient/people", label: "people", icon: Heart },
  { to: "/patient/contacts", label: "help", icon: Phone },
];

/**
 * The patient's shell: three destinations, very large touch targets, no
 * management controls and no system chrome to interpret. The display
 * preferences are provided here so every patient screen shares them.
 */
export default function PatientShell({ children, role, spaces = [] }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { t } = useLanguage();
  const isCaregiverPreview = role && role !== "patient";

  return (
    <PatientDisplayProvider>
      <div className="patient-shell min-h-screen bg-background pb-32">
        <a
          href="#patient-main"
          // focus:min-h-11 and the inline-flex apply once it is visible: while
          // sr-only it is a 1px box by design, and only its focused size is a
          // target anyone can hit.
          className="sr-only fixed left-4 top-4 z-50 rounded-2xl bg-primary px-5 py-3 text-base font-semibold text-primary-foreground focus:not-sr-only focus:inline-flex focus:min-h-11 focus:items-center focus:outline-none focus:ring-4 focus:ring-ring"
        >
          {t("skipToTodaySContent")}
        </a>
        <header className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-5 pb-2 pt-6">
          <Brand size="sm" to="/patient/today" />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <PatientSpaceSwitcher spaces={spaces} />
            <Link
              to="/data"
              className="flex min-h-[3rem] items-center px-1 text-base font-medium text-muted-foreground hover:text-foreground"
            >
              {t("data")}
            </Link>
            <PatientDisplaySettings />
            {isCaregiverPreview ? (
              <Link
                to="/caregiver/dashboard"
                className="flex min-h-[3rem] items-center px-1 text-base font-medium text-muted-foreground hover:text-foreground"
              >
                {t("backCare")}
              </Link>
            ) : null}
          </div>
        </header>

        <main id="patient-main" tabIndex="-1" className="mx-auto w-full max-w-3xl px-5 pb-6 pt-2">
          {children}
        </main>

        <nav aria-label={t("patientSections")} className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-border bg-card">
          <div className="mx-auto flex w-full max-w-3xl items-stretch">
            {DESTINATIONS.map((item) => {
              const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[5.25rem] flex-1 flex-col items-center justify-center gap-1.5 px-2 py-3 text-[0.95rem] transition-colors",
                    active ? "bg-primary/[0.06] text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="h-7 w-7" strokeWidth={1.7} aria-hidden="true" />
                  <span className={cn("text-center leading-tight", active ? "font-semibold" : "font-medium")}>
                    {t(item.label)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn("h-1 w-8 rounded-full", active ? "bg-primary" : "bg-transparent")}
                  />
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </PatientDisplayProvider>
  );
}
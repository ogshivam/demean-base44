import { Link, useRouterState } from "@tanstack/react-router";
import { Heart, Images, Sun } from "lucide-react";
import Brand from "@/components/Brand";
import PatientSpaceSwitcher from "@/components/patient/PatientSpaceSwitcher";
import { cn } from "@/lib/utils";

const DESTINATIONS = [
  { to: "/patient/today", label: "Today", icon: Sun },
  { to: "/patient/memories", label: "My memories", icon: Images },
  { to: "/patient/people", label: "My people", icon: Heart },
];

/**
 * The patient's shell: three destinations, very large touch targets, no
 * management controls and no system chrome to interpret.
 */
export default function PatientShell({ children, role, spaces = [] }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isCaregiverPreview = role && role !== "patient";

  return (
    <div className="patient-shell min-h-screen bg-background pb-28">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 pb-2 pt-6">
        <Brand size="sm" to="/patient/today" />
        <div className="flex items-center gap-3">
          <PatientSpaceSwitcher spaces={spaces} />
          {isCaregiverPreview ? (
            <Link to="/caregiver/dashboard" className="text-sm font-medium text-muted-foreground hover:text-foreground">
              Back to care space
            </Link>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-6 pt-2">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-card/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-stretch">
          {DESTINATIONS.map((item) => {
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-[5.25rem] flex-1 flex-col items-center justify-center gap-1.5 px-2 py-3 text-[0.95rem] transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon className={cn("h-7 w-7", active && "text-primary")} strokeWidth={1.7} />
                <span className={cn("leading-tight", active ? "font-semibold" : "font-medium")}>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
import { Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import Brand from "@/components/Brand";
import PatientSpaceSwitcher from "@/components/patient/PatientSpaceSwitcher";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/lib/useSignOut";
import { useLanguage } from "@/lib/language";

/**
 * The whole of a contributor's world: share a story, read back what happened to
 * it. No care-space administration is reachable from here.
 */
export default function ContributorShell({ membership, user, spaces = [], children }) {
  const { t } = useLanguage();
  const signOut = useSignOut();

  return (
    <div className="min-h-dvh bg-background">
      {/* A relative who opened an invitation in WhatsApp should see a care
          space and a way out, nothing resembling the caregiver app. On a phone
          the sign-out label drops to its icon so the space name can stay. */}
      <header className="border-b border-border/70 bg-card/70">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-[max(1.25rem,env(safe-area-inset-left))] py-3 sm:gap-4 sm:py-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Brand size="sm" to="/contribute" />
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              {membership?.space?.name || "Care space"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <PatientSpaceSwitcher spaces={spaces} to="/" />
            <span className="hidden max-w-[14rem] truncate text-xs text-muted-foreground lg:inline">{user.email}</span>
            <Button variant="ghost" size="sm" className="h-10 rounded-full px-2.5 sm:px-3" onClick={signOut}>
              <LogOut className="h-4 w-4 sm:mr-1.5" strokeWidth={1.7} />
              <span className="sr-only sm:not-sr-only">{t("signout")}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-[max(1.25rem,env(safe-area-inset-left))] py-6 sm:py-10">{children}</main>

      <footer className="mx-auto w-full max-w-3xl px-[max(1.25rem,env(safe-area-inset-left))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-xs text-muted-foreground">
        Your name appears on what you share.{" "}
        <Link to="/data" className="underline underline-offset-2 hover:text-foreground">
          {t("data")}
        </Link>
      </footer>
    </div>
  );
}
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
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/70 bg-card/70">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <Brand size="sm" to="/contribute" />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {membership?.space?.name || "Care space"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PatientSpaceSwitcher spaces={spaces} to="/" />
            <span className="hidden max-w-[14rem] truncate text-xs text-muted-foreground sm:inline">{user.email}</span>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={signOut}>
              <LogOut className="mr-1.5 h-4 w-4" strokeWidth={1.7} />
              {t("signout")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:py-10">{children}</main>

      <footer className="mx-auto w-full max-w-3xl px-5 pb-10 text-xs text-muted-foreground">
        Your name appears on what you share.{" "}
        <Link to="/data" className="underline underline-offset-2 hover:text-foreground">
          {t("data")}
        </Link>
      </footer>
    </div>
  );
}
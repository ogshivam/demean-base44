import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";

// Root notFoundComponent and the router's defaultNotFoundComponent: see DefaultCatchBoundary.jsx
// for why useLanguage() (not a second mechanism) is still correct for the root-level case.
export function NotFound({ children }) {
  const { t } = useLanguage();
  return (
    <div data-not-found className="mx-auto flex max-w-lg flex-col items-center gap-4 py-24 text-center">
      <p className="text-6xl font-semibold tracking-tight">404</p>
      <p className="text-muted-foreground">{children ?? t("pageNotFoundBody")}</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => window.history.back()}>
          {t("goBackLabel")}
        </Button>
        <Button asChild>
          <Link to="/">{t("startOverLabel")}</Link>
        </Button>
      </div>
    </div>
  );
}

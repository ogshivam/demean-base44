import { ErrorComponent, Link, rootRouteId, useMatch, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";

// This is both the root route's errorComponent and the router's defaultErrorComponent
// (src/router.jsx): a root-level failure renders it outside RootComponent, so outside
// LanguageProvider. useLanguage()'s context has a built-in default — translate("en", ...) —
// for exactly that case, so this reads the device language when a provider is mounted
// (every other error, e.g. _authed's AuthGateError) and falls back to English only for a
// root-level failure, without a second translation mechanism.
export function DefaultCatchBoundary({ error }) {
  const router = useRouter();
  const isRoot = useMatch({ strict: false, select: (state) => state.id === rootRouteId });
  const { t } = useLanguage();

  return (
    <div data-error-boundary className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-24">
      <ErrorComponent error={error} />
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => router.invalidate()}>
          {t("retry")}
        </Button>
        <Button asChild>{isRoot ? <Link to="/">{t("homeLabel")}</Link> : <Link to="/" onClick={(e) => { e.preventDefault(); window.history.back(); }}>{t("goBackLabel")}</Link>}</Button>
      </div>
    </div>
  );
}

import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";
import { failureKind, keepsLoadedData } from "@/lib/errorStatus";

export const REFRESH_FAILED_EVENT = "demean:refresh-failed";

// One client per router: on the server getRouter() runs per request, so a shared
// client would render one visitor's cached query data into another visitor's page.
export const createQueryClient = () => {
  let redirecting = false;
  let client;
  const onError = (error) => {
    if (typeof window === "undefined" || error?.status !== 401 || redirecting) return;
    redirecting = true;
    clearOfflineCopies();
    client.setQueryData(["auth", "me"], { user: null, error: null });
    const { pathname, search, hash } = window.location;
    if (pathname === "/login") return;
    window.location.replace(`/login?returnTo=${encodeURIComponent(`${pathname}${search}${hash}`)}`);
  };
  // A refresh that fails must not take away what was already on the screen.
  // Every screen swaps its content for an error panel the moment a query is in
  // error, so one refused background refetch - a rate limit while moving
  // quickly between screens - blanked a page that had loaded perfectly well.
  // The loaded data stays, marked stale so the next visit asks again, and the
  // person is told once that it could not be refreshed. A refusal (401, 403,
  // 404) is never kept: that data may no longer be theirs to see.
  const onQueryError = (error, query) => {
    onError(error);
    if (typeof window === "undefined" || query.state.data === undefined || !keepsLoadedData(error)) return;
    query.setState({ ...query.state, status: "success", error: null, fetchStatus: "idle", isInvalidated: true });
    window.dispatchEvent(new CustomEvent(REFRESH_FAILED_EVENT, { detail: { kind: failureKind(error) } }));
  };
  client = new QueryClient({
    queryCache: new QueryCache({ onError: onQueryError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // One minute. Moving between a few screens and back re-used nothing at
        // thirty seconds, and every re-read re-resolves access on the server;
        // ordinary quick navigation was enough to be refused. Every action
        // still invalidates what it changed.
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        // A refused request is refused again. Retrying a 4xx - a rate limit, a
        // permission, a record that is gone - only multiplies the load that
        // tripped it, and every retry re-runs the server function's own reads.
        // Only a connection or server failure is worth trying again.
        retry: (failureCount, error) =>
          error?.status >= 400 && error?.status < 500 ? false : failureCount < 3,
      },
    },
  });
  return client;
};
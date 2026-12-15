import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";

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
  client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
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
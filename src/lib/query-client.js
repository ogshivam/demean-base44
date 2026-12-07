import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { clearOfflineCopies } from "./useOfflineCopy.js";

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
    const returnTo = `${pathname}${search}${hash}`;
    window.location.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  };
  client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: { staleTime: 30_000, refetchOnWindowFocus: false },
    },
  });
  return client;
};

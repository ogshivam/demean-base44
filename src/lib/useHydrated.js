import { useEffect, useState } from "react";

/**
 * True only after hydration.
 *
 * The server renders every page anonymously — `AuthProvider`'s query does not
 * run there — while the first client render may already hold the session from
 * the router's QueryClient. Anything that changes the markup for a signed-in
 * visitor must therefore wait one paint, or React hydrates a header with a
 * button where the server sent none and throws the whole tree away.
 *
 * Use it for structure. A `disabled` flag or a label can keep reading
 * `isLoadingAuth` directly.
 */
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

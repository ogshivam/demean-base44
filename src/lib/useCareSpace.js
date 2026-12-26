import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBootstrap } from "@/lib/fns/access";

export const bootstrapQuery = queryOptions({
  queryKey: ["bootstrap"],
  queryFn: () => getBootstrap(),
  // Every screen mounts this. It changes when a membership, a grant or the
  // chosen care space changes - and switching care space resets every query -
  // so it is re-read every five minutes, not on every other navigation. The
  // server checks access on each call regardless of what this copy says.
  staleTime: 300_000,
});

export function useCareSpace() {
  return useQuery(bootstrapQuery);
}

/** Mirror of the server check — used only to hide controls that would fail. */
export function can(membership, resource, action) {
  return !!membership?.permissions?.[resource]?.includes(action);
}
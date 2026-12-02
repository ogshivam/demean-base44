import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBootstrap } from "@/lib/fns/access";

export const bootstrapQuery = queryOptions({
  queryKey: ["bootstrap"],
  queryFn: () => getBootstrap(),
  staleTime: 30_000,
});

export function useCareSpace() {
  return useQuery(bootstrapQuery);
}

/** Mirror of the server check — used only to hide controls that would fail. */
export function can(membership, resource, action) {
  return !!membership?.permissions?.[resource]?.includes(action);
}
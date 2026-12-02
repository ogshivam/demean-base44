import { useQuery } from "@tanstack/react-query";
import { getMediaUrls } from "@/lib/fns/access";

/**
 * Private photographs are never public URLs: the browser asks the server for
 * short-lived signed links, and only for assets in the caller's care space.
 */
export function useMediaUrls(assetIds = []) {
  const ids = [...new Set(assetIds.filter(Boolean))].sort();
  const { data } = useQuery({
    queryKey: ["media", ids],
    queryFn: () => getMediaUrls({ data: { asset_ids: ids } }),
    enabled: ids.length > 0,
    staleTime: 25 * 60 * 1000,
  });
  return data || {};
}
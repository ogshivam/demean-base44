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
    queryFn: async () => {
      const batches = [];
      for (let start = 0; start < ids.length; start += 30) {
        batches.push(getMediaUrls({ data: { asset_ids: ids.slice(start, start + 30) } }));
      }
      return Object.assign({}, ...(await Promise.all(batches)));
    },
    enabled: ids.length > 0,
    staleTime: 4 * 60 * 1000,
    refetchInterval: 4 * 60 * 1000,
  });
  return data || {};
}

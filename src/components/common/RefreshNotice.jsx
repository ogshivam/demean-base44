import { useEffect } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/language";
import { REFRESH_FAILED_EVENT } from "@/lib/query-client";

/**
 * Says, once, that what is on screen could not be refreshed. The query client
 * keeps already-loaded data in place when a refresh is refused or the
 * connection drops (see query-client.js); this is the half that tells the
 * person so, in their language, instead of showing stale data as current.
 */
export default function RefreshNotice() {
  const { t } = useLanguage();
  useEffect(() => {
    const notice = (event) =>
      toast(t(event.detail?.kind === "limited" ? "refreshPaused" : "refreshFailedShowingEarlier"), {
        id: "refresh-failed",
        duration: 8000,
      });
    window.addEventListener(REFRESH_FAILED_EVENT, notice);
    return () => window.removeEventListener(REFRESH_FAILED_EVENT, notice);
  }, [t]);
  return null;
}

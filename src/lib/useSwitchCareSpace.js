import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { switchCareSpace } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";

/**
 * Opening a different care space. The server decides whether the caller is
 * still an active member of it; on success every cached screen and on-device
 * copy is discarded before the new space is rendered, so nothing from the
 * previous space can be shown inside the new one.
 *
 * Shared by the caregiver and patient switchers so both clear state identically.
 */
export function useSwitchCareSpace(to) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: (careSpaceId) => switchCareSpace({ data: { care_space_id: careSpaceId } }),
    onSuccess: async () => {
      clearOfflineCopies();
      // `clear()` drops the cache but tells no mounted screen: a caregiver who
      // switches while already on the dashboard kept reading the previous care
      // space until they navigated or reloaded. `resetQueries` empties every
      // query and refetches the ones on screen, so the name in the switcher and
      // the content under it change together. The toast waits for that.
      await queryClient.resetQueries();
      navigate({ to, replace: true });
      toast.success(t("careSpaceChanged"));
    },
    onError: (error) => toast.error(error?.message || t("careSpaceNotOpened")),
  });
}
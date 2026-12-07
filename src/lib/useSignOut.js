import { useAuth } from "@/lib/AuthContext";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";
import { removePushSubscription } from "@/lib/fns/push";

/**
 * Signing out also removes the copies of the patient's day kept on this device,
 * so the next person to use it never finds the last one's screen.
 */
export function useSignOut() {
  const { logout } = useAuth();
  return async () => {
    clearOfflineCopies();
    try {
      const cleanup = async () => {
        const registrations = await navigator.serviceWorker?.getRegistrations() || [];
        await Promise.all(registrations.filter((registration) => {
          const worker = registration.active || registration.waiting || registration.installing;
          return worker && new URL(worker.scriptURL).pathname === "/api/push-sw";
        }).map(async (registration) => {
          const subscription = await registration.pushManager.getSubscription();
          if (subscription) {
            await Promise.allSettled([
              removePushSubscription({ data: { endpoint: subscription.endpoint } }),
              subscription.unsubscribe(),
            ]);
          }
          await registration.unregister();
        }));
      };
      await Promise.race([cleanup(), new Promise((resolve) => setTimeout(resolve, 3000))]);
    } catch {
      // Sign out even if this device is offline or its browser rejects cleanup.
    } finally {
      logout();
    }
  };
}

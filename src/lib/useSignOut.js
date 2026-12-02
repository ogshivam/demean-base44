import { useAuth } from "@/lib/AuthContext";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";

/**
 * Signing out also removes the copies of the patient's day kept on this device,
 * so the next person to use it never finds the last one's screen.
 */
export function useSignOut() {
  const { logout } = useAuth();
  return () => {
    clearOfflineCopies();
    logout();
  };
}
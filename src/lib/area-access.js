import { redirect } from "@tanstack/react-router";
import { bootstrapQuery } from "@/lib/useCareSpace";
import { canOpenCaregiverDashboard, canOpenPatientToday } from "@/lib/permissions";

/**
 * UI routing guard; every data operation still authorizes on the server.
 *
 * The two predicates come from `permissions.js`, which exports them for
 * exactly this. They used to be re-inlined here as a ternary, so the role list
 * existed in two places: add a role, and the server could deny while the
 * router still routed - the kind of split that is invisible until someone
 * lands on a screen with no data and no explanation.
 */
export const requireArea = (area) => async ({ context }) => {
  const data = await context.queryClient.ensureQueryData(bootstrapQuery);
  const role = data?.membership?.role;
  const allowed = area === "admin" ? data?.user?.role === "admin"
    : area === "caregiver" ? canOpenCaregiverDashboard(role)
      : canOpenPatientToday(role);
  if (allowed) return;
  const to = !role ? "/onboarding" : role === "patient" ? "/patient/today" : role === "contributor" ? "/contribute" : "/caregiver/dashboard";
  throw redirect({ to, replace: true });
};

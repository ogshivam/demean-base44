import { redirect } from "@tanstack/react-router";
import { bootstrapQuery } from "@/lib/useCareSpace";

/** UI routing guard; every data operation still authorizes on the server. */
export const requireArea = (area) => async ({ context }) => {
  const data = await context.queryClient.ensureQueryData(bootstrapQuery);
  const role = data?.membership?.role;
  const allowed = area === "admin" ? data?.user?.role === "admin"
    : area === "caregiver" ? role === "owner" || role === "caregiver"
      : role === "patient" || role === "owner" || role === "caregiver";
  if (allowed) return;
  const to = !role ? "/onboarding" : role === "patient" ? "/patient/today" : role === "contributor" ? "/contribute" : "/caregiver/dashboard";
  throw redirect({ to, replace: true });
};

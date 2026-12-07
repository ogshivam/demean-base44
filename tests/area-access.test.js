import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-router": `export const redirect=(value)=>value`,
    "@/lib/useCareSpace": `export const bootstrapQuery={}`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const { requireArea } = await import("../src/lib/area-access.js");
const ctx = (role, platformRole = "user") => ({ context: { queryClient: { ensureQueryData: async () => ({ user: { role: platformRole }, membership: role ? { role } : null }) } } });
test("area gate denies contributor patient area and non-admin admin area", async () => {
  await assert.rejects(requireArea("patient")(ctx("contributor")), { to: "/contribute" });
  await assert.rejects(requireArea("admin")(ctx("caregiver")), { to: "/caregiver/dashboard" });
  await assert.rejects(requireArea("caregiver")(ctx("patient")), { to: "/patient/today" });
  await requireArea("patient")(ctx("owner"));
  await requireArea("admin")(ctx("caregiver", "admin"));
});

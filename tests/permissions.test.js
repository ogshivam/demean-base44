import test from "node:test";
import assert from "node:assert/strict";
import { canDo, sanitizeGrants, canOpenCaregiverDashboard, canOpenPatientToday } from "../src/lib/permissions.js";

test("caregiver dashboards exclude patient, contributor and unknown roles", () => {
  for (const role of ["owner", "caregiver"]) assert.equal(canOpenCaregiverDashboard(role), true);
  for (const role of ["patient", "contributor", "unknown", undefined]) assert.equal(canOpenCaregiverDashboard(role), false);
  assert.equal(canOpenPatientToday("patient"), true);
  assert.equal(canOpenPatientToday("contributor"), false);
});

test("check-in management is restricted to owners and specifically granted caregivers", () => {
  assert.equal(canDo({ role: "owner" }, "checkins", "update"), true);
  assert.equal(canDo({ role: "patient" }, "checkins", "update"), false);
  assert.equal(canDo({ role: "contributor" }, "checkins", "update"), false);
  assert.equal(canDo({ role: "caregiver", grants: [] }, "checkins", "update"), false);
  assert.equal(canDo({ role: "caregiver", grants: [{ resource_type: "checkins", allowed_actions: ["update"] }] }, "checkins", "update"), true);
  assert.deepEqual(sanitizeGrants([{ resource_type: "checkins", allowed_actions: ["update", "invented"] }]), [{ resource_type: "checkins", allowed_actions: ["update"] }]);
});

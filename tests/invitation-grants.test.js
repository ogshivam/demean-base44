import { test } from "node:test";
import assert from "node:assert/strict";
import { canDelegateGrants, CONTRIBUTOR_GRANTS } from "../src/lib/permissions.js";

test("invitations cannot delegate access the inviter does not hold", () => {
  const access = { can: (resource, action) => resource === "invitations" && action === "create" };
  assert.equal(canDelegateGrants(access, [{ resource_type: "export", allowed_actions: ["create"] }]), false);
  assert.equal(canDelegateGrants(access, CONTRIBUTOR_GRANTS), false);
  assert.equal(canDelegateGrants({ can: () => true }, CONTRIBUTOR_GRANTS), true);
});

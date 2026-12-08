import test from "node:test";
import assert from "node:assert/strict";
import { listEnabledPushSubscriptions } from "../src/lib/push-subscriptions.js";

test("push delivery reads scoped devices from the paginated entity result", async () => {
  let query;
  const db = { PushSubscription: { filter: async (filter, options) => {
    query = { filter, options };
    return { items: [{ id: "device-1" }] };
  } } };
  assert.deepEqual(await listEnabledPushSubscriptions(db, "space-1", "user-1"), [{ id: "device-1" }]);
  assert.deepEqual(query.filter, { care_space_id: "space-1", user_id: "user-1", enabled: true });
});

import test from "node:test";
import assert from "node:assert/strict";
import { createQueryClient } from "../src/lib/query-client.js";

test("a server 401 clears cached identity and returns an authenticated page to sign in", async () => {
  let destination;
  globalThis.window = { location: { pathname: "/caregiver/reminders", search: "", hash: "", replace: (value) => { destination = value; } } };
  try {
    const client = createQueryClient();
    client.setQueryData(["auth", "me"], { user: { id: "person" }, error: null });
    await assert.rejects(client.fetchQuery({ queryKey: ["protected"], retry: false, queryFn: async () => { throw Object.assign(new Error("expired"), { status: 401 }); } }));
    assert.equal(client.getQueryData(["auth", "me"])?.user, null);
    assert.match(destination, /^\/login\?/);
    assert.match(decodeURIComponent(destination), /\/caregiver\/reminders/);
    client.clear();
  } finally { delete globalThis.window; }
});

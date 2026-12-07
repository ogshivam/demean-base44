import test from "node:test";
import assert from "node:assert/strict";
import { requireOwnedUploads } from "../src/lib/server/private-upload.server.js";

const access = { space: { id: "space-a" } };
const user = { id: "user-a" };
const records = [
  { care_space_id: "space-a", user_id: "user-a", purpose: "memory", file_uri: "mine" },
  { care_space_id: "space-b", user_id: "user-a", purpose: "memory", file_uri: "other-space" },
  { care_space_id: "space-a", user_id: "user-b", purpose: "memory", file_uri: "other-user" },
  { care_space_id: "space-a", user_id: "user-a", purpose: "story", file_uri: "other-purpose" },
];
const db = { PrivateUpload: { filter: async (query) => ({ items: records.filter((r) => r.care_space_id === query.care_space_id && r.user_id === query.user_id && r.purpose === query.purpose && query.file_uri.$in.includes(r.file_uri)) }) } };

test("only uploads registered by the current caller in this care space and purpose are accepted", async () => {
  await requireOwnedUploads(db, access, user, "memory", ["mine"]);
  for (const uri of ["other-space", "other-user", "other-purpose", "not-registered"]) {
    await assert.rejects(requireOwnedUploads(db, access, user, "memory", ["mine", uri]), (error) => error.status === 403);
  }
});

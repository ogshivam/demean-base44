import test from "node:test";
import assert from "node:assert/strict";
import { scoreRelatedMemory, rankRelatedMemories } from "../src/lib/related-memories.js";

const subject = {
  id: "s",
  place: "Goa",
  memory_date: "1980-05-01",
  tags: ["wedding", "family"],
  person_links: [{ name: "Tom", member_id: "m1", confirmed: true }],
};

test("a confirmed shared person outweighs a shared tag", () => {
  const byPerson = { id: "p", person_links: [{ name: "Tom", member_id: "m1", confirmed: true }] };
  const byTag = { id: "t", tags: ["wedding"] };
  assert.ok(scoreRelatedMemory(subject, byPerson) > scoreRelatedMemory(subject, byTag));
});

test("an unconfirmed link to the same person never counts", () => {
  const unconfirmed = { id: "u", person_links: [{ name: "Tom", member_id: "m1", confirmed: false }] };
  assert.equal(scoreRelatedMemory(subject, unconfirmed), 0);
});

test("place and date each contribute, case-insensitively for place", () => {
  const byPlace = { id: "pl", place: "GOA" };
  const byDate = { id: "d", memory_date: "1980-05-01" };
  assert.ok(scoreRelatedMemory(subject, byPlace) > 0);
  assert.ok(scoreRelatedMemory(subject, byDate) > 0);
});

test("an unrelated memory scores zero and is dropped from ranking", () => {
  const unrelated = { id: "x", place: "Elsewhere", tags: ["unrelated"] };
  assert.equal(scoreRelatedMemory(subject, unrelated), 0);
  assert.deepEqual(rankRelatedMemories(subject, [unrelated]), []);
});

test("rankRelatedMemories orders by score and respects the limit", () => {
  const candidates = [
    { id: "low", tags: ["family"] },
    { id: "high", person_links: [{ name: "Tom", member_id: "m1", confirmed: true }] },
    { id: "mid", place: "Goa", memory_date: "1980-05-01" },
  ];
  const ranked = rankRelatedMemories(subject, candidates, 2);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, "high");
});

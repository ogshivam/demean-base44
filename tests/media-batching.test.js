import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-query": "export const useQuery = (options) => { globalThis.__mediaQuery = options; return {}; }",
    "@/lib/fns/access": "export const getMediaUrls = (...args) => globalThis.__getMediaUrls(...args)",
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const { useMediaUrls } = await import("../src/lib/useMediaUrls.js");

test("a library with more than 30 photos loads every signed URL in bounded batches", async () => {
  const ids = Array.from({ length: 61 }, (_, index) => `photo-${index}`);
  const calls = [];
  globalThis.__getMediaUrls = async ({ data }) => {
    calls.push(data.asset_ids);
    if (data.asset_ids.length > 30) throw new Error("asset_ids exceeds 30");
    return Object.fromEntries(data.asset_ids.map((id) => [id, `signed:${id}`]));
  };
  useMediaUrls([...ids, ids[0]]);
  const urls = await globalThis.__mediaQuery.queryFn();
  assert.deepEqual(calls.map((batch) => batch.length), [30, 30, 1]);
  assert.equal(Object.keys(urls).length, 61);
  for (const id of ids) assert.equal(urls[id], `signed:${id}`);
});

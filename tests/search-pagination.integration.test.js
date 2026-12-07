import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": "export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:(fn)=>fn};return c}",
    zod: "const p=new Proxy(()=>p,{get:()=>p,apply:()=>p});export const z=p",
    "@/lib/auth-middleware": "export const requireUser={}",
    "@/lib/server/access.server": "export const escapeRegex=(x)=>x;export const requireActiveMember=async()=>({space:{id:'space'},role:'patient',can:(r)=>r==='memories'})",
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const { searchEverything } = await import("../src/lib/fns/search.js");

test("patient search advances cursors without removing space or visibility filters", async () => {
  const calls = [];
  const db = { Memory: { filter: async (filter, options) => {
    calls.push({ filter, options });
    return options.cursor ? { items: [{ id: "second", title: "Second" }], has_more: false } : { items: [{ id: "first", title: "First" }], has_more: true, next_cursor: "next" };
  } } };
  const context = { user: { id: "patient" }, getBase44: () => ({ asServiceRole: { entities: db } }) };
  const first = await searchEverything({ data: { query: "a", limit: 8 }, context });
  const second = await searchEverything({ data: { query: "a", limit: 30, group: "memories", cursor: first.groups[0].next_cursor }, context });
  assert.equal(second.groups[0].items[0].id, "second");
  assert.equal(calls[1].options.cursor, "next");
  assert.equal(calls[1].filter.care_space_id, "space");
  assert.deepEqual(calls[1].filter.visibility, { $ne: "caregiver" });
});

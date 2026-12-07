import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:(fn)=>fn};return c}`,
    zod: `const p=new Proxy(()=>p,{get:()=>p,apply:()=>p});export const z=p`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireMember=async()=>globalThis.__companionAccess;export const zonedNow=()=>({date:'2026-12-06',minutes:600});export const audit=async()=>{}`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });
const { getCompanion } = await import("../src/lib/fns/companion.js");
const { buildCompanionFacts } = await import("../src/lib/server/companion-facts.server.js");
const access = { role: "patient", space: { id: "space", timezone: "UTC" }, can: (resource) => resource === "memories" };
globalThis.__companionAccess = access;
const rows = [{ id: "visible", title: "A picnic", body: "A good day", visibility: "patient" }, { id: "hidden", title: "Private family matter", body: "Private details", visibility: "caregiver" }];

test("patient suggestions and grounded facts exclude caregiver-only memories", async () => {
  const filters = [];
  const db = {
    Memory: { filter: async (query) => { filters.push(query); return { items: query.visibility ? rows.filter((r) => r.visibility !== "caregiver") : rows }; } },
    Member: { filter: async () => ({ items: [] }) },
  };
  const context = { user: { id: "patient" }, getBase44: () => ({ asServiceRole: { entities: db } }) };
  const suggestions = await getCompanion({ context });
  const bundle = await buildCompanionFacts(access, db, ["memories"], { question: "Tell me about memories" });
  assert.ok(suggestions.prompts.some((prompt) => prompt.includes("A picnic")));
  assert.doesNotMatch(JSON.stringify({ suggestions, bundle }), /Private family matter|Private details/);
  assert.ok(filters.every((filter) => filter.visibility?.$ne === "caregiver"));
});

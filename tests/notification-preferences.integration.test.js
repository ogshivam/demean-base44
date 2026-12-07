import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{let schema;const c={middleware:()=>c,validator:(value)=>(schema=value,c),handler:(fn)=>(args)=>fn({...args,data:schema?schema.parse(args.data):args.data})};return c}`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireActiveMember=async()=>({space:{id:'s'},member:{id:'m'},role:'patient'});export const audit=async()=>{}`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });
const { saveNotificationPreferences } = await import("../src/lib/fns/notifications.js");
test("saving all notification categories preserves an existing patient pause", async () => {
  let saved;
  const db = { NotificationPreference: { filter: async () => ({ items: [{ id: "pref", patient_paused: true }] }), update: async (_id, value) => { saved = value; } } };
  await saveNotificationPreferences({ data: { enabled: true, types: ["routine", "now_prompt", "memory_prompt", "followup", "story_review", "invitation"], quiet_start: "21:00", quiet_end: "07:00" }, context: { user: { id: "p" }, getBase44: () => ({ asServiceRole: { entities: db } }) } });
  assert.equal(saved.patient_paused, true);
  assert.ok(saved.types.includes("invitation"));
});

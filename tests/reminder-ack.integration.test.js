import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{const chain={middleware:()=>chain,validator:()=>chain,handler:(fn)=>fn};return chain}`,
    zod: `const p=new Proxy(()=>p,{get:()=>p,apply:()=>p});export const z=p`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireMember=async()=>({space:{id:'s',timezone:'UTC'}});export const zonedNow=()=>({date:'2026-12-06',minutes:440});export const fail=(status,message)=>Object.assign(new Error(message),{status});export const audit=async()=>{};export const notifyMembers=async()=>{}`,
    "@/lib/server/notify.server": `export const notifyPerson=async()=>{}`,
    "@/lib/server/reminder-creation.server": `export const createReminderOnce=async()=>{}`,
    "@/lib/server/reminder-request-claim.server": `export const claimReminderRequest=async()=>{};export const completeReminderRequest=async()=>{}`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });
const { acknowledgeReminder } = await import("../src/lib/fns/reminders.js");
test("a patient cannot acknowledge a future reminder through the server endpoint", async () => {
  let updated = false;
  const base44 = { asServiceRole: { entities: { Reminder: { get: async () => ({ id: "r", care_space_id: "s", time_of_day: "08:00", recurrence: "daily" }), update: async () => { updated = true; } } } } };
  await assert.rejects(() => acknowledgeReminder({ data: { reminder_id: "r" }, context: { user: { id: "p" }, getBase44: () => base44 } }), /not due/i);
  assert.equal(updated, false);
});

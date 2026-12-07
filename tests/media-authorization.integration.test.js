import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:fn=>fn};return c}`,
    zod: `const p=new Proxy(()=>p,{get:()=>p,apply:()=>p});export const z=p`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireMember=async(_b,_u,r,a)=>{if(!globalThis.mediaAccess.can(r,a))throw Object.assign(new Error('forbidden'),{status:403});return globalThis.mediaAccess};export const audit=async()=>{};export const signFiles=async(_b,files)=>Object.fromEntries(files.map(f=>[f.key,f.uri]));export const fail=()=>{};export const inviteToApp=()=>{};export const loadAccess=()=>{};export const notifyMembers=()=>{};export const requireActiveMember=()=>{};export const requireOwner=()=>{}`,
    "@/lib/server/notify.server": `export const notifyPerson=()=>{}`,
    "@/lib/server/tokens.server": `export const randomToken=()=>{};export const sha256Hex=()=>{}`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });

const { getMediaUrls } = await import("../src/lib/fns/access.js");
const assets = [
  { id: "visible", memory_id: "m1", care_space_id: "s", file_uri: "visible-uri" },
  { id: "hidden", memory_id: "m2", care_space_id: "s", file_uri: "hidden-uri" },
  { id: "archived", memory_id: "m3", care_space_id: "s", file_uri: "archived-uri" },
];
const memories = [
  { id: "m1", care_space_id: "s", visibility: "patient" },
  { id: "m2", care_space_id: "s", visibility: "caregiver" },
  { id: "m3", care_space_id: "s", archived: true },
];
const filter = (rows, query) => rows.filter(row => Object.entries(query).every(([key, value]) => {
  if (value && typeof value === "object") return value.$in ? value.$in.includes(row[key]) : row[key] !== value.$ne;
  return row[key] === value;
}));
const context = { user: { id: "u" }, getBase44: () => ({ asServiceRole: { entities: {
  MemoryAsset: { filter: async (query, options) => { assert.equal(options.limit, 30); return { items: filter(assets, query) }; } },
  Memory: { filter: async (query, options) => { assert.equal(options.limit, 30); return { items: filter(memories, query) }; } },
} } }) };

test("media signing enforces permissions, parent visibility and archival", async () => {
  globalThis.mediaAccess = { role: "patient", space: { id: "s" }, can: () => true };
  assert.deepEqual(await getMediaUrls({ context, data: { asset_ids: assets.map(a => a.id) } }), { visible: "visible-uri" });
  globalThis.mediaAccess.can = () => false;
  await assert.rejects(getMediaUrls({ context, data: { asset_ids: ["visible"] } }), { status: 403 });
});

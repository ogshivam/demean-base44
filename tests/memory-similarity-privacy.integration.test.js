import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:(fn)=>fn};return c}`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireMember=async()=>({space:{id:'s'},role:'patient'});export const audit=async()=>{};export const escapeRegex=s=>s;export const fail=(s,m)=>Object.assign(new Error(m),{status:s})`,
  };
  if (stubs[specifier]) return {url:`data:text/javascript,${encodeURIComponent(stubs[specifier])}`,shortCircuit:true};
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`,import.meta.url).href,context);
  return nextResolve(specifier,context);
} });
const { findSimilarMemories } = await import("../src/lib/fns/memories.js");
test("patient duplicate suggestions cannot reveal caregiver-only memories", async () => {
  let filter;
  const db = {Memory:{filter:async (query)=>{filter=query;return {items:query.visibility ? [] : [{id:'hidden',title:'Secret family story',body:'Secret family story',visibility:'caregiver'}]};}}};
  const result = await findSimilarMemories({data:{title:'Secret family story'},context:{user:{id:'p'},getBase44:()=>({asServiceRole:{entities:db}})}});
  assert.equal(filter.visibility.$ne,"caregiver");
  assert.deepEqual(result.items,[]);
});

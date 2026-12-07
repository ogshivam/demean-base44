import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    '@tanstack/react-start': `export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:(fn)=>fn};return c}`,
    zod: `const p=new Proxy(()=>p,{get:()=>p,apply:()=>p});export const z=p`,
    '@/lib/auth-middleware': `export const requireUser={}`,
    '@/lib/server/access.server': `export const audit=async()=>{};export const fail=(s,m)=>Object.assign(new Error(m),{status:s});export const requireActiveMember=async()=>{};export const requireAdmin=()=>{}`,
  };
  if (stubs[specifier]) return { url:`data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit:true };
  if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier,context);
} });
const { eraseCareSpace } = await import('../src/lib/fns/erasure.js');
test('care-space erasure counts and removes memory revision records', async () => {
  let revisions = 2;
  let uploads = 1;
  const calls = [];
  const generic = { count: async () => 0, deleteMany: async () => ({deleted:0}), filter: async () => ({items:[]}), update: async () => ({}) };
  const entities = new Proxy({ MemoryRevision: { count: async () => revisions, deleteMany: async (query) => { calls.push(query); const deleted = revisions; revisions = 0; return { deleted }; } }, PrivateUpload: { count: async () => uploads, deleteMany: async (query) => { assert.equal(query.care_space_id, 'space-one'); const deleted = uploads; uploads = 0; return { deleted }; } } }, {get: (target, key) => target[key] || generic});
  const result = await eraseCareSpace({ asServiceRole:{ entities } }, {care_space_id:'space-one'});
  assert.deepEqual(calls, [{care_space_id:'space-one'}]);
  assert.equal(result.remaining.memoryRevisions, 0);
  assert.equal(result.remaining.privateUploads, 0);
  assert.match(result.report, /2 memoryRevisions/);
});

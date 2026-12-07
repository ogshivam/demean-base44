import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === '@/lib/server/access.server') return {url:'data:text/javascript,export const signFile=async()=>%22%22',shortCircuit:true};
  if (specifier === '@/lib/server/storage.server') return {url:'data:text/javascript,export const isAppStorageUrl=()=>true',shortCircuit:true};
  if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
  return nextResolve(specifier,context);
} });
const { buildExport } = await import('../src/lib/server/export-build.server.js');
test('complete care-space export includes revision history scoped to the care space', async () => {
  const seen = [];
  const empty = { filter: async () => ({items:[]}) };
  const entities = new Proxy({MemoryRevision: {filter: async (query) => { seen.push(query); return {items:[{id:'r1',memory_id:'m1',saved_at:'2026-12-06',snapshot:{title:'An earlier title'}}]}; }}}, {get:(target,key)=>target[key]||empty});
  const result = await buildExport({asServiceRole:{entities}}, {space:{id:'s',name:'Test',timezone:'UTC'}, member:{full_name:'Test'}, role:'owner'});
  const archive = new TextDecoder().decode(result.bytes);
  assert.deepEqual(seen, [{care_space_id:'s'}]);
  assert.match(archive, /memory-revisions\.json/);
  assert.match(archive, /An earlier title/);
});

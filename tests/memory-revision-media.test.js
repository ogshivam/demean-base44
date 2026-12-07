import test from "node:test";
import assert from "node:assert/strict";
import { snapshotMemoryAssets, restoreMemoryAssets } from "../src/lib/server/memory-revision-media.server.js";
function fixture() {
  const rows = [
    {id:"old",care_space_id:"s",memory_id:"m",archived:true},
    {id:"current",care_space_id:"s",memory_id:"m",archived:false},
    {id:"other",care_space_id:"other",memory_id:"m",archived:false},
  ];
  const entity = { filter:async(query)=>({items:rows.filter(r=>r.care_space_id===query.care_space_id&&r.memory_id===query.memory_id)}), bulkUpdate:async(updates)=>{for(const patch of updates)Object.assign(rows.find(r=>r.id===patch.id),patch);} };
  return {rows,entity};
}
test("a revision snapshots active scoped assets and explicitly restores its media",async()=>{
  const {rows,entity}=fixture();
  assert.deepEqual(await snapshotMemoryAssets(entity,"s","m"),["current"]);
  await restoreMemoryAssets(entity,"s","m",["old"]);
  assert.equal(rows.find(r=>r.id==="old").archived,false);
  assert.equal(rows.find(r=>r.id==="current").archived,true);
  assert.equal(rows.find(r=>r.id==="other").archived,false);
});
test("a missing or cross-space asset aborts before any media is changed",async()=>{
  const {rows,entity}=fixture();
  await assert.rejects(restoreMemoryAssets(entity,"s","m",["other"]),/not available/i);
  assert.equal(rows.find(r=>r.id==="current").archived,false);
});

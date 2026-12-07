import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:(fn)=>fn};return c}`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireMember=async()=>globalThis.__memoryAccess||({space:{id:'s'},member:{full_name:'Carer'},role:'caregiver'});export const audit=async()=>{};export const escapeRegex=s=>s;export const fail=(s,m)=>Object.assign(new Error(m),{status:s})`,
    "@/lib/server/tags.server": `export const ensureTags=async()=>{}`,
    "@/lib/server/private-upload.server": `export const requireOwnedUploads=async()=>{}`,
  };
  if(stubs[specifier])return {url:`data:text/javascript,${encodeURIComponent(stubs[specifier])}`,shortCircuit:true};
  if(specifier.startsWith("@/"))return nextResolve(new URL(`../src/${specifier.slice(2)}.js`,import.meta.url).href,context);
  return nextResolve(specifier,context);
}});
const {restoreMemoryRevision,addVoiceNote,deleteVoiceNote,saveOwnTranscript}=await import("../src/lib/fns/memories.js");
test("explicit media restoration saves the current version and changes only this memory's assets",async()=>{
  const assets=[{id:"old",care_space_id:"s",memory_id:"m",archived:true},{id:"new",care_space_id:"s",memory_id:"m",archived:false}];
  let saved; let updated;
  const db={
    Memory:{get:async()=>({id:"m",care_space_id:"s",title:"Current"}),update:async(_id,data)=>{updated=data;}},
    MemoryRevision:{get:async()=>({care_space_id:"s",memory_id:"m",snapshot:{title:"Earlier"},asset_ids:["old"]}),create:async(row)=>{saved=row;}},
    MemoryAsset:{filter:async()=>({items:assets.map(a=>({...a}))}),bulkUpdate:async(rows)=>{for(const row of rows)Object.assign(assets.find(a=>a.id===row.id),row);}},
  };
  await restoreMemoryRevision({data:{memory_id:"m",revision_id:"v",restore_media:true},context:{user:{id:"u"},getBase44:()=>({asServiceRole:{entities:db}})}});
  assert.equal(updated.title,"Earlier");
  assert.deepEqual(saved.asset_ids,["new"]);
  assert.equal(assets[0].archived,false);
  assert.equal(assets[1].archived,true);
});

test("adding and removing voice notes preserves the previous media selection",async()=>{
  const rows=[{id:"old",care_space_id:"s",memory_id:"m",kind:"audio",archived:false}];
  const revisions=[];
  const db={
    Memory:{get:async()=>({id:"m",care_space_id:"s",title:"Memory"})},
    MemoryRevision:{create:async(row)=>revisions.push(row)},
    MemoryAsset:{filter:async()=>({items:rows.map(row=>({...row}))}),get:async(id)=>rows.find(row=>row.id===id),create:async(row)=>{const asset={...row,id:"new"};rows.push(asset);return asset;},update:async(id,patch)=>Object.assign(rows.find(row=>row.id===id),patch)},
  };
  const context={user:{id:"u"},getBase44:()=>({asServiceRole:{entities:db}})};
  await addVoiceNote({data:{memory_id:"m",file_uri:"owned"},context});
  assert.deepEqual(revisions[0].asset_ids,["old"]);
  await deleteVoiceNote({data:{asset_id:"old"},context});
  assert.deepEqual(revisions[1].asset_ids,["old","new"]);
  assert.equal(rows[0].archived,true);
});
test("a failed text update attempts to restore the previous media selection",async()=>{
  const assets=[{id:"old",care_space_id:"s",memory_id:"m",archived:true},{id:"new",care_space_id:"s",memory_id:"m",archived:false}];
  const db={
    Memory:{get:async()=>({id:"m",care_space_id:"s",title:"Current"}),update:async()=>{throw new Error("write failed");}},
    MemoryRevision:{get:async()=>({care_space_id:"s",memory_id:"m",snapshot:{title:"Earlier"},asset_ids:["old"]}),create:async()=>{}},
    MemoryAsset:{filter:async()=>({items:assets.map(a=>({...a}))}),bulkUpdate:async(rows)=>{for(const row of rows)Object.assign(assets.find(a=>a.id===row.id),row);}},
  };
  await assert.rejects(restoreMemoryRevision({data:{memory_id:"m",revision_id:"v",restore_media:true},context:{user:{id:"u"},getBase44:()=>({asServiceRole:{entities:db}})}}),/write failed/);
  assert.equal(assets[0].archived,true);
  assert.equal(assets[1].archived,false);
});
test("the voice-note removal endpoint refuses photographs",async()=>{
  let updated=false;
  const db={MemoryAsset:{get:async()=>({id:"photo",care_space_id:"s",memory_id:"m",kind:"image"}),update:async()=>{updated=true;}}};
  await assert.rejects(deleteVoiceNote({data:{asset_id:"photo"},context:{user:{id:"u"},getBase44:()=>({asServiceRole:{entities:db}})}}),/only a recording/i);
  assert.equal(updated,false);
});
test("a patient cannot change a hidden or archived recording",async()=>{
  globalThis.__memoryAccess={space:{id:"s"},member:{},role:"patient",can:()=>true};
  let updated=false;
  const db={MemoryAsset:{get:async()=>({id:"voice",care_space_id:"s",memory_id:"m",kind:"audio"}),update:async()=>{updated=true;}},Memory:{get:async()=>({id:"m",care_space_id:"s",visibility:"caregiver",created_by_id:"p"})}};
  try {
    await assert.rejects(saveOwnTranscript({data:{asset_id:"voice",transcript:"private"},context:{user:{id:"p"},getBase44:()=>({asServiceRole:{entities:db}})}}),error=>error.status===404);
    db.MemoryAsset.get=async()=>({id:"voice",care_space_id:"s",memory_id:"m",kind:"audio",archived:true});
    await assert.rejects(saveOwnTranscript({data:{asset_id:"voice",transcript:"private"},context:{user:{id:"p"},getBase44:()=>({asServiceRole:{entities:db}})}}),error=>error.status===404);
    assert.equal(updated,false);
  } finally { delete globalThis.__memoryAccess; }
});

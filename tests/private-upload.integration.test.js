import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "@tanstack/react-start": `export const createServerFn=()=>{let validate;const c={middleware:()=>c,validator:(v)=>(validate=v,c),handler:(fn)=>(args)=>fn({...args,data:validate?validate(args.data):args.data})};return c}`,
    "@/lib/auth-middleware": `export const requireUser={}`,
    "@/lib/server/access.server": `export const requireActiveMember=async()=>({space:{id:'s'},role:'caregiver',can:(resource,action)=>resource==='memories'&&action==='create'});export const fail=(status,message)=>Object.assign(new Error(message),{status})`,
  };
  if (stubs[specifier]) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const { uploadPrivateOwnedFile } = await import("../src/lib/fns/private-upload.js");
test("server upload binds the platform-returned URI to authenticated user and care space", async () => {
  let registry;
  const base44 = { asServiceRole: { integrations: { Core: { UploadPrivateFile: async ({file}) => { assert.equal(file.type, "image/png"); return {file_uri:"private/platform-file"}; } } }, entities: { PrivateUpload: { create: async (data) => { registry=data; } } } } };
  const form = new FormData(); form.set("file", new File(["image"], "test.png", { type: "image/png" })); form.set("purpose", "memory");
  const result = await uploadPrivateOwnedFile({ data: form, context: { user: {id:"user"}, getBase44: () => base44 } });
  assert.equal(result.file_uri, "private/platform-file");
  assert.deepEqual(registry, {care_space_id:"s",user_id:"user",purpose:"memory",file_uri:"private/platform-file"});
});

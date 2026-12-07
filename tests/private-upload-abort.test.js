import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,nextResolve){
  const stubs={
    "@tanstack/react-start":`export const createServerFn=()=>{const c={middleware:()=>c,validator:()=>c,handler:()=>args=>args};return c}`,
    "@/lib/auth-middleware":`export const requireUser={}`,
    "@/lib/server/access.server":`export const fail=()=>{};export const requireActiveMember=()=>{}`,
  };
  if(stubs[specifier])return {url:`data:text/javascript,${encodeURIComponent(stubs[specifier])}`,shortCircuit:true};
  return nextResolve(specifier,context);
}});
const {uploadOwnedFile}=await import("../src/lib/fns/private-upload.js");
test("the client passes its abort signal to the upload request",()=>{
  const controller=new AbortController();
  const result=uploadOwnedFile(new File(["x"],"photo.png",{type:"image/png"}),"memory",{signal:controller.signal});
  assert.equal(result.signal,controller.signal);
  controller.abort();
  assert.equal(result.signal.aborted,true);
});

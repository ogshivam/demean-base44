import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,nextResolve) {
  if (specifier === "@/lib/server/notify.server") return {url:`data:text/javascript,export const notifyPerson=(...args)=>globalThis.__storyNotify(...args)`,shortCircuit:true};
  return nextResolve(specifier,context);
}});
const { sendStoryReviewNotice } = await import("../src/lib/server/story-review-delivery.server.js");
const space = {id:"s",timezone:"Asia/Kolkata"};
const story = {id:"r",contributor_user_id:"u",review_notice_key:"review-1"};
const app = {asServiceRole:{entities:{Member:{filter:async () => ({items:[{id:"member"}]})}}}};
test("story notices use the review occurrence and respect opt-outs", async () => {
  let args;
  globalThis.__storyNotify = async (_base44, input) => { args = input; return {sent:0,reason:"Notifications are paused."}; };
  assert.equal(await sendStoryReviewNotice(app,space,story),"suppressed");
  assert.equal(args.occurrenceKey,"review-1");
  assert.equal(args.userId,"u");
  globalThis.__storyNotify = async () => ({sent:0,reason:"Quiet hours."});
  await assert.rejects(sendStoryReviewNotice(app,space,story));
  globalThis.__storyNotify = async () => ({sent:0,reason:"No registered devices."});
  assert.equal(await sendStoryReviewNotice(app,space,story),"sent");
});
test("a revoked contributor does not receive a recovered notice", async () => {
  let sent = false;
  globalThis.__storyNotify = async () => { sent = true; return {sent:1}; };
  const revoked = {asServiceRole:{entities:{Member:{filter:async () => ({items:[]})}}}};
  assert.equal(await sendStoryReviewNotice(revoked,space,story),"suppressed");
  assert.equal(sent,false);
});

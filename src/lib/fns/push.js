import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireActiveMember } from "@/lib/server/access.server";
import { ensurePushConfig, sendToSubscriptions } from "@/lib/server/push.server";

/** The public half of the app's key pair — safe to hand to the browser. */
export const getPushSetup = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await requireActiveMember(base44, context.user);
    const config = ensurePushConfig();
    return { public_key: config.public_key };
  });

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      endpoint: z.string().min(10).max(600),
      p256dh: z.string().min(10).max(200),
      auth: z.string().min(6).max(100),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    if (!/^https:\/\//.test(data.endpoint)) throw fail(400, "That subscription is not usable.");

    const record = {
      care_space_id: access.space.id,
      user_id: context.user.id,
      endpoint: data.endpoint,
      p256dh: data.p256dh,
      auth: data.auth,
      enabled: true,
      last_error: "",
    };

    const existing = await db.PushSubscription.filter({ endpoint: data.endpoint });
    if (existing.some((subscription) => subscription.user_id !== context.user.id)) {
      throw fail(403, "This notification subscription belongs to another account.");
    }
    if (existing[0]) await db.PushSubscription.update(existing[0].id, record);
    else await db.PushSubscription.create(record);

    return { ok: true };
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ endpoint: z.string().min(10).max(600) }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44().asServiceRole.entities;
    await db.PushSubscription.updateMany(
      { endpoint: data.endpoint, user_id: context.user.id },
      { $set: { enabled: false } },
    );
    return { ok: true };
  });

export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await requireActiveMember(base44, context.user);
    const db = base44.asServiceRole.entities;

    const subscriptions = await db.PushSubscription.filter({ user_id: context.user.id, enabled: true });
    if (!subscriptions.length) throw fail(400, "This phone is not set up for notifications yet.");

    const config = ensurePushConfig();
    return await sendToSubscriptions(base44, config, subscriptions, {
      title: "Demean",
      body: "This is how a reminder will appear on this phone.",
      url: "/patient/today",
    });
  });

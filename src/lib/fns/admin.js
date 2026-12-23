import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireAdmin } from "@/lib/server/access.server";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// The admin screens read the same small sets on every visit. Holding the result
// for a minute keeps that read from repeating for each visit; the admin check
// itself still runs for every caller, before anything cached is touched.
const CACHE_MS = 60_000;
const readCache = new Map();

async function cachedRead(key, read) {
  const hit = readCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await read();
  readCache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Platform health only. Deliberately counts records — never reads a memory,
 * a photograph or a reminder, so an administrator has no patient content.
 */
export const getPlatformOverview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const db = context.getBase44().asServiceRole.entities;
    const [spaces, members, memories, reminders, invitations] = await Promise.all([
      db.CareSpace.count({}),
      db.Member.count({ status: "active" }),
      db.Memory.count({}),
      db.Reminder.count({ active: true }),
      db.Invitation.count({ status: "pending" }),
    ]);
    return {
      spaces,
      members,
      memories,
      reminders,
      invitations,
      generated_at: new Date().toISOString(),
    };
  });

/** Accounts and roles. No care space, memory or reminder data is ever returned. */
export const listPlatformUsers = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const users = await cachedRead("platform_users", () =>
      context.getBase44().asServiceRole.entities.User.list(),
    );
    return (users || []).slice(0, 300).map((user) => ({
      id: user.id,
      email: user.email || "",
      full_name: user.full_name || "",
      role: user.role || "user",
      created_date: user.created_date,
    }));
  });

export const provisionAdmin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().min(3).max(160) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const email = data.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      throw Object.assign(new Error("Please enter a valid email address."), { status: 400 });
    }
    await context.getBase44().users.inviteUser(email, "admin");
    await context.getBase44().asServiceRole.entities.AuditLog.create({
      care_space_id: "",
      actor_user_id: context.user.id,
      actor_email: context.user.email || "",
      actor_role: "admin",
      action: "admin.provisioned",
      resource_type: "user",
      resource_id: email,
      summary: `Administrator invited: ${email}`,
    });
    return { ok: true, email };
  });

/**
 * Platform-level events only — the provisioning trail. Care-space records are
 * never returned here, so an administrator still cannot read a family's history.
 */
export const listPlatformEvents = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const page = await cachedRead("platform_events", () =>
      context.getBase44().asServiceRole.entities.AuditLog.filter(
        { care_space_id: "" },
        { sort: "-created_date", limit: 100 },
      ),
    );
    return (page.items || []).map((entry) => ({
      id: entry.id,
      action: entry.action,
      summary: entry.summary || entry.action,
      actor_email: entry.actor_email || "",
      created_date: entry.created_date,
    }));
  });
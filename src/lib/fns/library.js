/**
 * The Care Library's endpoints.
 *
 * Every server function is a public HTTP endpoint, so the administrator check
 * is the first thing each editorial handler does — not the route that renders
 * the editor, which protects nothing. The one function an anonymous visitor may
 * call returns published snapshots and cannot be made to return anything else:
 * it takes no arguments that could widen it.
 *
 * None of this touches a care space, a member, a patient or a reminder. The
 * library entities have no `care_space_id` for exactly that reason.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireAdmin } from "@/lib/server/access.server";
import {
  approveRevision,
  importArticles,
  publishArticle,
  readPublished,
  toRecord,
  unpublishArticle,
  saveArticle,
} from "@/lib/server/library.server";
import { CATEGORIES, REVIEWER_CREDENTIALS, STATUSES, todayUtc } from "@/lib/library/schema";

const SLUG = z.string().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Bounded everywhere. A body is the only large field and 60 000 characters is
// several times the longest article anybody has written for this library.
const articleInput = z.object({
  slug: SLUG,
  category: z.enum(CATEGORIES),
  title: z.string().min(1).max(110),
  description: z.string().min(50).max(200),
  author: z.string().min(1).max(120),
  body: z.string().min(400).max(60_000),
  published_on: DATE,
  updated_on: DATE.optional(),
  reading_minutes: z.number().int().min(1).max(120).optional(),
  related: z.array(SLUG).max(6).optional(),
  sources: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        url: z.string().url().max(500),
        publisher: z.string().min(1).max(120),
        retrievedOn: DATE,
      }),
    )
    .min(1)
    .max(20),
  claims: z.array(z.object({ claim: z.string().min(1).max(500), sourceUrl: z.string().url().max(500) })).max(30).optional(),
  image: z
    .object({
      src: z.string().min(1).max(500),
      alt: z.string().min(1).max(300),
      width: z.number().int().min(1).max(10_000),
      height: z.number().int().min(1).max(10_000),
      srcSet: z.string().max(2_000).optional(),
    })
    .optional(),
});

const entities = (context) => context.getBase44().asServiceRole.entities;
const actorOf = (user) => ({ id: user?.id || "", email: user?.email || "" });

/** Everything, for the editor. Administrators only: this returns draft text. */
export const listLibraryArticles = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ status: z.enum(STATUSES).optional() }).optional())
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const page = await entities(context).LibraryArticle.filter(data?.status ? { status: data.status } : {}, { limit: 200 });
    return {
      articles: (page.items || []).map((row) => ({
        ...toRecord(row),
        id: row.id,
        contentHash: row.content_hash,
        publishedHash: row.published_hash,
        // The one thing the list has to show: whether the sign-off on file
        // still covers the text as it stands.
        approvalStale: Boolean(row.approval?.contentHash) && row.approval.contentHash !== row.content_hash,
        updatedAt: row.updated_date,
      })),
    };
  });

/** One article, working copy included. Administrators only, for the same reason. */
export const getLibraryArticle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ slug: SLUG }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const page = await entities(context).LibraryArticle.filter({ slug: data.slug }, { limit: 2 });
    const row = (page.items || [])[0];
    if (!row) throw fail(404, "No such article.");
    return { article: { ...toRecord(row), id: row.id, contentHash: row.content_hash, approval: row.approval || null } };
  });

export const saveLibraryArticle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(articleInput)
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const { article, changed } = await saveArticle(entities(context), data, { actorEmail: context.user.email });
    return { slug: article.slug, revision: article.revision, changed };
  });

export const approveLibraryRevision = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      slug: SLUG,
      reviewerName: z.string().min(1).max(120),
      reviewerCredential: z.enum(REVIEWER_CREDENTIALS),
      reviewerAffiliation: z.string().min(1).max(200),
      reviewedOn: DATE.optional(),
      notes: z.string().max(2_000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const row = await approveRevision(entities(context), { slug: data.slug, reviewer: data }, { actor: actorOf(context.user) });
    return { slug: row.slug, revision: row.revision, approvedAt: row.approval?.reviewedOn };
  });

export const publishLibraryArticle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ slug: SLUG }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const row = await publishArticle(entities(context), data);
    return { slug: row.slug, publishedAt: row.published_at };
  });

export const unpublishLibraryArticle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ slug: SLUG, reason: z.string().max(500).optional() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const row = await unpublishArticle(entities(context), data);
    return { slug: row.slug, unpublishedAt: row.unpublished_at };
  });

/**
 * A batch manifest. Capped at twenty rows, because an import is reviewed by a
 * person afterwards and a hundred-row batch is not reviewed by anybody.
 */
export const importLibraryArticles = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ idempotencyKey: z.string().min(8).max(120), records: z.array(articleInput.passthrough()).min(1).max(20) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const { run, replayed } = await importArticles(
      entities(context),
      {
        idempotencyKey: data.idempotencyKey,
        records: data.records.map((record) => ({
          ...record,
          publishedOn: record.published_on,
          updatedOn: record.updated_on,
          readingMinutes: record.reading_minutes,
        })),
      },
      { actor: actorOf(context.user) },
    );
    return { runId: run.id, replayed, counts: run.counts || {}, results: run.results || [] };
  });

export const getLibrarySettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const page = await entities(context).LibrarySettings.filter({}, { limit: 1 });
    const row = (page.items || [])[0] || null;
    return {
      scheduledPublishingEnabled: Boolean(row?.scheduled_publishing_enabled),
      dailyPublishCap: row?.daily_publish_cap ?? 2,
      pausedReason: row?.paused_reason || "",
    };
  });

export const saveLibrarySettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ scheduledPublishingEnabled: z.boolean(), dailyPublishCap: z.number().int().min(0).max(10), pausedReason: z.string().max(300).optional() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const db = entities(context).LibrarySettings;
    const page = await db.filter({}, { limit: 1 });
    const row = (page.items || [])[0];
    const payload = {
      scheduled_publishing_enabled: data.scheduledPublishingEnabled,
      daily_publish_cap: data.dailyPublishCap,
      paused_reason: data.pausedReason || "",
      updated_by_email: context.user.email || "",
    };
    const saved = row ? await db.update(row.id, payload) : await db.create(payload);
    return { scheduledPublishingEnabled: Boolean(saved.scheduled_publishing_enabled), dailyPublishCap: saved.daily_publish_cap };
  });

/** The last pass, for the administrator who wants to know what happened. */
export const getLibraryRuns = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const page = await entities(context).LibraryRun.filter({}, "-created_date", 20);
    return { runs: (page.items || page || []).map((row) => ({ id: row.id, kind: row.kind, status: row.status, counts: row.counts || {}, finishedAt: row.finished_at, attempts: row.attempts })) };
  });

/**
 * The reader's endpoint. Anonymous, and takes nothing: there is no argument
 * that could be sent to make it return a draft, because there is no argument.
 */
export const listPublishedLibraryArticles = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const articles = await readPublished(entities(context), { today: todayUtc() });
  return { articles };
});

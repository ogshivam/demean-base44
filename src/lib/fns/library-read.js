/**
 * The Care Library's public reads.
 *
 * Two deliberate differences from every other server function in this app.
 *
 * They are anonymous, because a library nobody can read without an account is
 * not a library. And they read through `context.getBase44()` — the visitor's
 * own client — rather than `asServiceRole`. That matters: `LibraryArticle` is
 * closed to every client and these functions cannot reach it, while
 * `LibraryPublishedArticle` holds only a whitelisted public projection and is
 * open for reading. Row-level security is what permits the read, not a bypass
 * of it, so there is no service-role call an anonymous caller can reach.
 *
 * They also set `X-Robots-Tag: all`. `base44RequestMiddleware` marks every
 * document outside the twelve fixed public pages `noindex`, which covers every
 * `/blog/…` address including a 404 and a withdrawn article. A published
 * article lifts that for its own URL, once the record has been found and
 * verified — so exactly the URLs that are published are the URLs that are
 * indexable, with no rule matching `/blog/*` in advance.
 */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { readPublishedOne, readPublishedPage, readPublishedPaths } from "@/lib/server/library.server";
import { leakedFields } from "@/lib/library/dto";

const reader = (context) => context.getBase44().entities;

/**
 * The last gate before anything is serialized into HTML or a hydration payload.
 * The DTO is a whitelist, so this should never fire; it fires as an error
 * rather than as a leak if somebody widens the projection without meaning to.
 */
function assertPublic(payload) {
  const leaked = leakedFields(payload);
  if (leaked.length) throw new Error(`Library payload carries non-public fields: ${leaked.join(", ")}`);
  return payload;
}

/** Only on a document request, and only when there is really something there. */
function allowIndexing() {
  try {
    setResponseHeader("X-Robots-Tag", "all");
  } catch {
    // Client-side navigation has no response to set a header on. The header
    // only matters for the cold render a crawler receives.
  }
}

export const getLibraryPage = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).max(500).optional() }).optional())
  .handler(async ({ data, context }) => {
    const result = await readPublishedPage(reader(context), { page: data?.page || 1 });
    // An empty hub is a thin page and stays `noindex`.
    if (result.total > 0) allowIndexing();
    return assertPublic(result);
  });

export const getLibraryArticlePublic = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const found = await readPublishedOne(reader(context), { slug: data.slug });
    // A draft, a withdrawn article and a typo are one case here, and none of
    // them lifts the `noindex` the middleware has already set.
    if (!found) return null;
    allowIndexing();
    return assertPublic(found);
  });

export const getLibrarySitemapEntries = createServerFn({ method: "GET" }).handler(async ({ context }) =>
  assertPublic({ entries: await readPublishedPaths(reader(context)) }),
);

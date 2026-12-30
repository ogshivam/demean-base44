import { withRateLimitRetry } from "./rateLimit.js";

/** Stream every entity page without treating a partial page as a complete list. */
export async function* entityPages(entity, query, pageSize = 200, options = {}) {
  let cursor;
  const seen = new Set();
  do {
    const page = await withRateLimitRetry(() =>
      entity.filter(query, { ...options, limit: pageSize, ...(cursor ? { cursor } : {}) }),
    );
    if (!Array.isArray(page?.items)) throw new Error("Entity returned an invalid page.");
    yield* page.items;
    if (!page.has_more) return;
    const next = page.next_cursor;
    if (!next || seen.has(next)) throw new Error("Entity pagination did not advance.");
    seen.add(next);
    cursor = next;
  } while (cursor);
}

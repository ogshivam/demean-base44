/**
 * The reader's view of the Care Library.
 *
 * Education-first writing about dementia, everyday care, family relationships
 * and caregiver wellbeing. Demean publishes it; Demean is not its subject. An
 * article mentions the app only where a reader would actually be helped by
 * knowing it exists, and never as the point of the piece.
 *
 * This module is client-safe by construction: it holds labels, the list of
 * organisations that are not us, and functions over the published snapshot. It
 * contains no unpublished text, and importing it cannot pull any in.
 */
import { PUBLISHED_ARTICLES } from "./published.js";
import { isPublishable, todayUtc, validateArticle } from "./schema.js";

/**
 * Support that is not us, for a reader who needs more than an article.
 *
 * These are entry points, not citations: a helpline's own page where there is
 * one, an organisation's front door where the helpline lives behind a menu. The
 * rule that a *source* must link the exact evidence page is about checking a
 * claim, and it does not apply to "here is who to ring".
 */
export const SUPPORT_RESOURCES = [
  {
    name: "Alzheimer's Association 24/7 helpline (US)",
    url: "https://www.alz.org/help-support/resources/helpline",
    note: "Free, around the clock, in more than 200 languages.",
  },
  {
    name: "Alzheimer's Society (UK)",
    url: "https://www.alzheimers.org.uk/",
    note: "Guides, the Dementia Connect support line and local services.",
  },
  {
    name: "Alzheimer's and Related Disorders Society of India",
    url: "https://ardsi.org/",
    note: "Chapters, day care and caregiver support across India.",
  },
  {
    name: "NHS: dementia",
    url: "https://www.nhs.uk/conditions/dementia/",
    note: "Symptoms, diagnosis and what support is available in the UK.",
  },
  {
    name: "National Institute on Aging: caregiving",
    url: "https://www.nia.nih.gov/health/caregiving",
    note: "Plain-language guidance on the practical side of caring.",
  },
  {
    name: "World Health Organization: dementia",
    url: "https://www.who.int/news-room/fact-sheets/detail/dementia",
    note: "International figures and public-health guidance.",
  },
];

export const CATEGORY_LABELS = {
  "understanding-dementia": "Understanding dementia",
  "everyday-care": "Everyday care",
  "family-and-relationships": "Family and relationships",
  "caregiver-wellbeing": "Caregiver wellbeing",
};

/** Newest first. Validated again here: a snapshot is trusted, not assumed. */
export function publishedArticles({ today = todayUtc() } = {}) {
  return PUBLISHED_ARTICLES.filter((article) => isPublishable(article, { today })).sort((a, b) =>
    b.publishedOn.localeCompare(a.publishedOn),
  );
}

/** One article, or null. A draft, a withdrawn piece and a typo are all null. */
export function publishedArticle(slug, options = {}) {
  if (typeof slug !== "string" || !slug) return null;
  return publishedArticles(options).find((article) => article.slug === slug) || null;
}

export function relatedArticles(article, options = {}) {
  const slugs = Array.isArray(article?.related) ? article.related : [];
  return slugs.map((slug) => publishedArticle(slug, options)).filter(Boolean);
}

export function publishedCategories(options = {}) {
  const articles = publishedArticles(options);
  return Object.keys(CATEGORY_LABELS)
    .map((key) => ({ key, label: CATEGORY_LABELS[key], articles: articles.filter((article) => article.category === key) }))
    .filter((group) => group.articles.length > 0);
}

/**
 * The paths a crawler may index. The hub is only one of them while there is
 * something on it: an empty hub is a thin page and has no business in an index.
 */
export function publishedPaths(options = {}) {
  const articles = publishedArticles(options);
  if (articles.length === 0) return [];
  return ["/blog", ...articles.map((article) => `/blog/${article.slug}`)];
}

/**
 * When the hub itself last changed, which is not the same as the newest
 * article's date. Re-stating the latest publication date as the hub's `lastmod`
 * tells a crawler the hub changed when only a linked page did; the hub changes
 * when the set of articles it lists changes, or when one of their summaries
 * does. The newest of those is the honest answer.
 */
export function hubLastModified(options = {}) {
  const dates = publishedArticles(options).map((article) => article.updatedOn || article.publishedOn);
  return dates.length ? dates.sort().at(-1) : null;
}

/** Everything wrong with the snapshot, for the test that must find nothing. */
export function registryProblems(options = {}) {
  const problems = [];
  const slugs = new Set();

  for (const article of PUBLISHED_ARTICLES) {
    for (const problem of validateArticle(article, options)) problems.push(`${article?.slug || "(no slug)"}: ${problem}`);
    if (slugs.has(article.slug)) problems.push(`${article.slug}: appears twice in the snapshot.`);
    slugs.add(article.slug);
    if (article.status !== "published") problems.push(`${article.slug}: the published snapshot must only hold published records.`);
  }

  for (const article of PUBLISHED_ARTICLES) {
    for (const slug of article.related || []) {
      if (!slugs.has(slug)) problems.push(`${article.slug}: related slug "${slug}" is not in the published snapshot.`);
    }
  }

  return problems;
}

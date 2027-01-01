/**
 * A synthetic record, for tests only.
 *
 * It lives under `tests/` rather than in the content directory so that no
 * import path, manifest glob or publication step can reach it: a record whose
 * entire job is to be unpublishable should not sit next to the records that are
 * waiting to be published.
 *
 * It is not health content. It carries no advice. It must never be published.
 */
export default {
  slug: "synthetic-demo-article-do-not-publish",
  status: "draft",
  category: "understanding-dementia",
  title: "Synthetic demo article, for testing only",
  description:
    "A placeholder record used by the Care Library tests. It is not health information, it carries no advice, and it must never be published.",
  author: "The Demean editorial team",
  revision: 1,
  publishedOn: "2027-01-01",
  readingMinutes: 1,
  sources: [
    {
      name: "Care Library engineering notes",
      url: "https://demean.online/blog/this-fixture-is-not-a-real-source",
      publisher: "Demean",
      retrievedOn: "2027-01-01",
    },
  ],
  body: `This record exists so the tests have a valid draft to work with. It says nothing about dementia, care or health, and nothing here should be read as advice of any kind.

## Why it is here

The reader side of the Care Library must treat unpublished material as absent: it must not appear on the hub, in any category, in the related reading of another article, in a client bundle, in the server-rendered HTML, in the hydration payload or in the sitemap, and its own URL must answer 404 rather than render it. A record that is valid in every respect except its status is the only way to test that the status is what is doing the work.

## What it is not

It is not a template for real articles, it is not sample copy, and it is not to be flipped to published. If this text is ever visible to a reader, something has gone wrong with the publication rules and the tests that guard them.`,
};

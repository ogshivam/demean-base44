import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import LibraryShell, { ArticleBody, SupportResources } from "@/components/library/ArticleLayout";
import { CATEGORY_LABELS } from "@/lib/library/articles";
import { getLibraryArticlePublic } from "@/lib/fns/library-read";
import { safeJsonLd } from "@/lib/library/jsonld";
import { isRenderableImageSrc } from "@/lib/library/schema";
import { formatDateShort } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

/**
 * One article.
 *
 * An unknown slug and a draft are the same thing here: `publishedArticle`
 * returns null for both and the route answers 404, so a draft has no address a
 * reader can reach and nothing about its existence leaks.
 *
 * The only structured data is `Article`. The platform already emits WebSite,
 * Organization and BreadcrumbList on every public page — authoring a second
 * BreadcrumbList is the duplicate that had to be removed from the comparison
 * pages, and it is not repeated here.
 */
/** A relative asset needs an absolute URL in a social card and in JSON-LD. */
const absoluteAssetUrl = (src) => (src.startsWith("/") ? `https://demean.online${src}` : src);

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    // The authoritative read: `LibraryPublishedArticle`, through the visitor's
    // own client. A draft, a withdrawn article and an unknown slug all come
    // back null and all answer 404, so nothing about an unpublished record
    // leaks — not its existence, not its title, not a different status code.
    //
    // It fails closed. If the entity read throws, the error propagates and the
    // page does not render; there is no committed copy to fall back to, which
    // is the point: the copy would be the article somebody just withdrew.
    const found = await getLibraryArticlePublic({ data: { slug: params.slug } });
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData }) => {
    const article = loaderData?.article;
    if (!article) return {};
    const url = `https://demean.online/blog/${article.slug}`;
    return {
      meta: [
        { title: `${article.title} — Demean Care Library` },
        { name: "description", content: article.description },
        { property: "og:title", content: article.title },
        { property: "og:description", content: article.description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        { property: "article:published_time", content: article.publishedOn },
        { property: "article:section", content: CATEGORY_LABELS[article.category] },
        // The article's own picture, so a shared link shows this piece rather
        // than the site's default card.
        ...(article.image
          ? [
              { property: "og:image", content: absoluteAssetUrl(article.image.src) },
              { property: "og:image:alt", content: article.image.alt },
              { property: "og:image:width", content: String(article.image.width) },
              { property: "og:image:height", content: String(article.image.height) },
            ]
          : []),
        ...(article.updatedOn ? [{ property: "article:modified_time", content: article.updatedOn }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: safeJsonLd({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: article.title,
            description: article.description,
            datePublished: article.publishedOn,
            ...(article.updatedOn ? { dateModified: article.updatedOn } : {}),
            author: { "@type": "Organization", name: article.author },
            publisher: { "@type": "Organization", name: "Demean" },
            inLanguage: "en",
            isAccessibleForFree: true,
            mainEntityOfPage: { "@type": "WebPage", "@id": url },
            ...(article.image ? { image: [absoluteAssetUrl(article.image.src)] } : {}),
          }),
        },
      ],
    };
  },
  component: ArticlePage,
});

function ArticlePage() {
  const { article, related } = Route.useLoaderData();
  const { t, language } = useLanguage();

  return (
    <LibraryShell eyebrow={CATEGORY_LABELS[article.category]} title={article.title} intro={article.description}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-border/60 py-4 text-xs text-muted-foreground">
        <span>{article.author}</span>
        <span aria-hidden="true">·</span>
        <span>{t("libPublishedOn", { date: formatDateShort(article.publishedOn, language) })}</span>
        {article.updatedOn ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{t("libUpdatedOn", { date: formatDateShort(article.updatedOn, language) })}</span>
          </>
        ) : null}
        {article.reviewerCredit ? (
          <>
            <span aria-hidden="true">·</span>
            {/* Shown only where the reviewer agreed to be named. */}
            <span>{t("libReviewedBy", { name: article.reviewerCredit.name, credential: article.reviewerCredit.credential.replace(/-/g, " ") })}</span>
          </>
        ) : null}
        {article.readingMinutes ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{t("libReadingMinutes", { count: article.readingMinutes })}</span>
          </>
        ) : null}
      </div>

      {/* Validated again at render. The record was checked on the way in, but
          the renderer is the last place a bad `src` can do anything, and a
          picture is not worth trusting a chain of earlier checks for. A hero
          image is the one thing above the fold, so it loads eagerly and carries
          its dimensions to stop the text reflowing under the reader. */}
      {article.image && isRenderableImageSrc(article.image.src, article.slug) ? (
        <img
          src={article.image.src}
          srcSet={article.image.srcSet}
          sizes={article.image.srcSet ? "(min-width: 48rem) 48rem, 100vw" : undefined}
          alt={article.image.alt}
          width={article.image.width}
          height={article.image.height}
          fetchPriority="high"
          decoding="async"
          className="mt-8 h-auto w-full rounded-[1.5rem]"
        />
      ) : null}

      <div className="mt-2">
        <ArticleBody markdown={article.body} slug={article.slug} />
      </div>

      <section className="mt-12 border-t border-border/70 pt-6">
        <h2 className="font-display text-xl leading-tight text-foreground">{t("libSourcesHeading")}</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {article.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} rel="nofollow noopener" className="text-primary hover:underline">
                {source.name}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {related.length ? (
        <section className="mt-12">
          <h2 className="font-display text-xl leading-tight text-foreground">{t("libRelatedHeading")}</h2>
          <ul className="mt-4 space-y-4">
            {related.map((entry) => (
              <li key={entry.slug}>
                <Link to="/blog/$slug" params={{ slug: entry.slug }} className="font-display text-lg text-foreground hover:text-primary">
                  {entry.title}
                </Link>
                <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">{entry.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <SupportResources />
    </LibraryShell>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import LibraryShell, { SupportResources } from "@/components/library/ArticleLayout";
import { CATEGORY_LABELS, publishedArticles, publishedCategories } from "@/lib/library/articles";
import { formatDateShort } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/blog/")({
  head: () => ({
    meta: [
      { title: "Care Library — reading on dementia, everyday care and caregiving" },
      {
        name: "description",
        content:
          "Plain-language reading for families supporting someone with dementia: what to say, how to shape a day, and looking after yourself while you look after somebody else.",
      },
      { property: "og:title", content: "Demean Care Library" },
      { property: "og:description", content: "Education-first reading on dementia, everyday care, family relationships and caregiver wellbeing." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://demean.online/blog" },
    ],
    links: [{ rel: "canonical", href: "https://demean.online/blog" }],
  }),
  component: LibraryHub,
});

function ArticleCard({ article }) {
  const { t, language } = useLanguage();
  return (
    <article className="border-b border-border/60 py-6 first:pt-0 last:border-0">
      <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{CATEGORY_LABELS[article.category]}</p>
      <h3 className="mt-2 font-display text-2xl leading-tight text-foreground">
        <Link to="/blog/$slug" params={{ slug: article.slug }} className="hover:text-primary">
          {article.title}
        </Link>
      </h3>
      <p className="mt-2 max-w-prose text-[1.0625rem] leading-relaxed text-muted-foreground">{article.description}</p>
      <p className="mt-3 text-xs text-muted-foreground">
        {formatDateShort(article.publishedOn, language)}
        {article.readingMinutes ? <> · {t("libReadingMinutes", { count: article.readingMinutes })}</> : null}
      </p>
    </article>
  );
}

function LibraryHub() {
  const { t } = useLanguage();
  const articles = publishedArticles();
  const categories = publishedCategories();

  return (
    <LibraryShell eyebrow={t("navResources")} title={t("libHubTitle")} intro={t("libHubIntro")}>
      {categories.length > 1 ? (
        <nav aria-label={t("libCategories")} className="flex flex-wrap gap-2 border-t border-border/70 pt-8">
          {categories.map((group) => (
            <a
              key={group.key}
              href={`#${group.key}`}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground lg:min-h-9"
            >
              {group.label}
            </a>
          ))}
        </nav>
      ) : null}

      {articles.length ? (
        categories.map((group) => (
          <section key={group.key} id={group.key} className="mt-12 scroll-mt-8">
            <h2 className="font-display text-xl leading-tight text-foreground">{group.label}</h2>
            <div className="mt-4">
              {group.articles.map((article) => (
                <ArticleCard key={article.slug} article={article} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <p className="mt-10 border-t border-border/70 pt-10 text-lg leading-relaxed text-muted-foreground">{t("libEmpty")}</p>
      )}

      <SupportResources />
    </LibraryShell>
  );
}

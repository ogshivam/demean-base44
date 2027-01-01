import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import QueryError from "@/components/common/QueryError";
import { Skeleton } from "@/components/ui/skeleton";
import LibraryShell, { ArticleBody } from "@/components/library/ArticleLayout";
import { CATEGORY_LABELS } from "@/lib/library/articles";
import { getLibraryArticle } from "@/lib/fns/library";
import { useLanguage } from "@/lib/language";

/**
 * A draft, rendered exactly as a reader would see it.
 *
 * Under `_authed/admin/`, so it renders with `ssr: false` and the server
 * function behind it checks `requireAdmin`: an anonymous request gets no HTML
 * and no data. The route also declares `noindex`, which costs nothing and
 * covers the case where that ever changes.
 */
export const Route = createFileRoute("/_authed/admin/library/preview/$slug")({
  head: () => ({ meta: [{ title: "Preview — Demean" }, { name: "robots", content: "noindex" }] }),
  component: PreviewPage,
});

function PreviewPage() {
  const { slug } = Route.useParams();
  const { t } = useLanguage();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["library-article", slug],
    queryFn: () => getLibraryArticle({ data: { slug } }),
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError) return <QueryError error={error} onRetry={refetch} />;

  const article = data.article;
  return (
    <LibraryShell eyebrow={CATEGORY_LABELS[article.category]} title={article.title} intro={article.description}>
      <p className="mt-2 rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">
        {t("libAdminPreviewNotice")} {article.status} · r{article.revision}
      </p>
      <ArticleBody markdown={article.body} slug={article.slug} />
    </LibraryShell>
  );
}

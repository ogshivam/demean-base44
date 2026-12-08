import QueryError from "@/components/common/QueryError";
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Images, Plus, Search } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import MemoryFormDialog from "@/components/memories/MemoryFormDialog";
import MemoryTile from "@/components/memories/MemoryTile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { listMemories } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/memories/")({
  head: () => ({ meta: [{ title: "Memories — Demean" }] }),
  component: MemoryLibraryPage,
});

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function MemoryLibraryPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [open, setOpen] = useState(false);
  const query = useDebounced(search);

  const { data: pages, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["memories", query, tag],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => listMemories({ data: { query: query || undefined, tag: tag || undefined, cursor: pageParam } }),
    getNextPageParam: (page) => page.next_cursor || undefined,
  });
  const data = pages ? { ...pages.pages[0], items: pages.pages.flatMap((page) => page.items) } : undefined;

  const urls = useMediaUrls((data?.items || []).map((memory) => memory.cover_asset_id));

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("caregiverMemories")}
        description={t("photographsStoriesAndTheDetailsThat")}
        actions={
          data?.can_create ? (
            <Button className="rounded-full" onClick={() => setOpen(true)}>
              <Plus className="mr-2 h-4 w-4" strokeWidth={1.9} />
              {t("addMemory2")}
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-sm sm:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.8} />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t("searchMemoriesByNamePlaceOr")}
            placeholder={t("searchANamePlaceOrWord")}
            className="h-11 rounded-full pl-10"
            maxLength={120}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {isLoading ? "Searching…" : `${data?.total ?? 0} ${data?.total === 1 ? "memory" : "memories"} in this space`}
        </p>
      </div>

      {data?.tags?.length ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTag("")}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs transition-colors",
              !tag ? "border-primary/30 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            Everything
          </button>
          {data.tags.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => setTag(tag === label ? "" : label)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs transition-colors",
                tag === label
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : isError ? <QueryError retry={refetch} /> : data?.items?.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((memory) => (
            <MemoryTile
              key={memory.id}
              memory={memory}
              url={urls[memory.cover_asset_id]}
              to="/caregiver/memories/$memoryId"
              params={{ memoryId: memory.id }}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Images}
          title={query || tag ? "Nothing matches that yet" : "The library is empty"}
          body={
            query || tag
              ? "Try a different word, or clear the filter to see everything."
              : "Start with one photograph and the story around it. You can add more detail later."
          }
          action={
            data?.can_create && !query && !tag ? (
              <Button className="rounded-full" onClick={() => setOpen(true)}>
                {t("addTheFirstMemory")}
              </Button>
            ) : null
          }
        />
      )}

      {hasNextPage ? <Button variant="outline" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{t("loadMoreMemories")}</Button> : null}

      <MemoryFormDialog open={open} onOpenChange={setOpen} tagSuggestions={data?.tags || []} />
    </div>
  );
}

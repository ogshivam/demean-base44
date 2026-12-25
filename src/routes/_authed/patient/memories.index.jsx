import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Images, Plus, Search } from "lucide-react";
import MemoryTile from "@/components/memories/MemoryTile";
import LiveStatus from "@/components/patient/LiveStatus";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { listMemories } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/memories/")({
  head: () => ({ meta: [{ title: "My memories — Demean" }] }),
  component: PatientMemoriesPage,
});

function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const ERA_ORDER = ["Childhood", "School days", "Work", "Family", "Celebrations", "Places", "Recent"];

/** The shape of a life, in the order it happened rather than the order it was added. */
function groupByEra(items) {
  const groups = new Map();
  items.forEach((memory) => {
    const key = (memory.era || "").trim() || "Moments";
    const list = groups.get(key) || [];
    list.push(memory);
    groups.set(key, list);
  });

  return [...groups.entries()].sort(([a], [b]) => {
    if (a === "Moments") return 1;
    if (b === "Moments") return -1;
    const left = ERA_ORDER.indexOf(a);
    const right = ERA_ORDER.indexOf(b);
    if (left !== -1 && right !== -1) return left - right;
    if (left !== -1) return -1;
    if (right !== -1) return 1;
    return a.localeCompare(b);
  });
}

function PatientMemoriesPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const query = useDebounced(search);

  const { data: pages, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["memories", query, ""],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => listMemories({ data: { query: query || undefined, cursor: pageParam } }),
    getNextPageParam: (page) => page.next_cursor || undefined,
  });
  const data = pages ? { ...pages.pages[0], items: pages.pages.flatMap((page) => page.items) } : undefined;
  const urls = useMediaUrls((data?.items || []).map((memory) => memory.cover_asset_id));
  const groups = groupByEra(data?.items || []);

  return (
    <div className="space-y-6 pt-2">
      <h1 className="font-display text-4xl leading-tight text-foreground">{t("memories")}</h1>

      {data?.can_create ? (
        <Link
          to="/patient/memories/new"
          className="flex min-h-[4.5rem] w-full max-w-xl items-center justify-center gap-3 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          {t("addMemory")}
        </Link>
      ) : null}

      {/* The field stays at reading width even where the tiles get a third
          column: a search box as wide as a laptop is a worse target, not a
          better one. */}
      <div className="relative max-w-xl">
        <label htmlFor="patient-memory-search" className="sr-only">
          {t("searchMemory")}
        </label>
        <Search
          className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <Input
          id="patient-memory-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchMemory")}
          className="h-14 rounded-2xl text-lg"
          style={{ paddingLeft: "3.25rem" }}
          maxLength={120}
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-3xl border border-border bg-card px-6 py-8 text-center"><p className="text-lg text-foreground">{t("loadError")}</p><button type="button" onClick={() => refetch()} className="mt-4 min-h-12 rounded-xl bg-primary px-6 text-primary-foreground">{t("retry")}</button></div>
      ) : groups.length ? (
        <div className="space-y-9">
          {groups.map(([era, memories]) => (
            <section key={era} aria-label={era === "Moments" ? t("moments") : era}>
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">{era === "Moments" ? t("moments") : era}</h2>
              <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {memories.map((memory) => (
                  <MemoryTile
                    key={memory.id}
                    memory={memory}
                    url={urls[memory.cover_asset_id]}
                    to="/patient/memories/$memoryId"
                    params={{ memoryId: memory.id }}
                    large
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-12 text-center">
          <Images className="mx-auto h-8 w-8 text-muted-foreground/50" strokeWidth={1.4} aria-hidden="true" />
          <p className="mt-4 text-xl leading-relaxed text-muted-foreground">
            {t(query ? "noMatches" : "noMemories")}
          </p>
        </div>
      )}

      {hasNextPage ? <button type="button" className="min-h-12 rounded-xl border border-border px-6 text-lg" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{t("loadMoreMemories")}</button> : null}

      <LiveStatus>
        {isLoading
          ? t("loadingMemories")
          : isError ? t("loadError")
          : data?.items?.length
            ? ""
            : query
              ? t("noMatches")
              : t("noMemories")}
      </LiveStatus>
    </div>
  );
}

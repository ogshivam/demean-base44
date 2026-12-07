import QueryError from "@/components/common/QueryError";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { BellRing, Images, Search as SearchIcon, Sunrise, Users } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { searchEverything } from "@/lib/fns/search";

export const Route = createFileRoute("/_authed/caregiver/search")({
  head: () => ({ meta: [{ title: "Search — Demean" }] }),
  component: SearchPage,
});

const GROUP_ICON = { memories: Images, reminders: BellRing, routines: Sunrise, people: Users };

const GROUP_LINK = {
  memories: (item) => ({ to: "/caregiver/memories/$memoryId", params: { memoryId: item.id } }),
  reminders: () => ({ to: "/caregiver/reminders" }),
  routines: () => ({ to: "/caregiver/routines" }),
  people: () => ({ to: "/caregiver/permissions" }),
};

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function SearchPage() {
  const [term, setTerm] = useState("");
  const query = useDebounced(term.trim());

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["search", query],
    queryFn: () => searchEverything({ data: { query } }),
    enabled: query.length >= 1,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Search"
        description="One place to look across memories, reminders, routines and people in this care space."
      />

      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="A name, a place, a word from a story"
          aria-label="Search this care space"
          className="h-12 rounded-2xl pl-9 text-base"
          autoFocus
        />
      </div>

      {query.length < 1 ? (
        <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-sm leading-relaxed text-muted-foreground">
          Type a letter or word. Only what you are allowed to see in this care space is searched.
        </p>
      ) : isFetching ? (
        <>
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </>
      ) : isError ? (
        <QueryError retry={refetch} message="Search could not be completed. Please try again." />
      ) : data?.total ? (
        <div className="space-y-6">
          {data.groups.map((group) => <SearchGroup key={`${query}:${group.key}`} initialGroup={group} query={query} />)}
        </div>
      ) : (
        <EmptyState
          icon={SearchIcon}
          title="Nothing matches that"
          body="Try a shorter word, or a name the family would have used."
        />
      )}
    </div>
  );
}
function SearchGroup({ initialGroup, query }) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
    queryKey: ["search-group", query, initialGroup.key],
    initialPageParam: null,
    initialData: { pages: [initialGroup], pageParams: [null] },
    queryFn: async ({ pageParam }) => {
      const result = await searchEverything({ data: { query, group: initialGroup.key, cursor: pageParam || undefined, limit: 30 } });
      return result.groups[0] || { items: [], next_cursor: null };
    },
    getNextPageParam: (page) => page.next_cursor || undefined,
    staleTime: Infinity,
  });
  const Icon = GROUP_ICON[initialGroup.key];
  const items = data.pages.flatMap((page) => page.items);
  return <section className="space-y-2">
    <div className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" /><h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{initialGroup.label}</h2></div>
    <ul className="space-y-2">{items.map((item) => <li key={item.id}><Link {...GROUP_LINK[initialGroup.key](item)} className="block rounded-2xl border border-border bg-card px-4 py-3 hover:border-accent/40"><p className="text-sm font-medium text-foreground">{item.title}</p>{item.detail ? <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p> : null}</Link></li>)}</ul>
    {isFetchNextPageError ? <p role="alert" className="text-sm">More matches could not be loaded. Please try again.</p> : null}
    {hasNextPage ? <button type="button" disabled={isFetchingNextPage} className="min-h-11 text-sm text-primary underline" onClick={() => fetchNextPage()}>{isFetchingNextPage ? "Loading…" : "Show more matches"}</button> : null}
  </section>;
}

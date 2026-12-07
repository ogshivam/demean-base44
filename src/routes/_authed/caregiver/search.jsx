import QueryError from "@/components/common/QueryError";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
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
  const [limit, setLimit] = useState(8);
  const query = useDebounced(term.trim());

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["search", query, limit],
    queryFn: () => searchEverything({ data: { query, limit } }),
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
          onChange={(event) => { setTerm(event.target.value); setLimit(8); }}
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
          {data.groups.map((group) => {
            const Icon = GROUP_ICON[group.key];
            return (
              <section key={group.key} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
                  <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{group.label}</h2>
                </div>
                <ul className="space-y-2">
                  {group.items.map((item) => (
                    <li key={`${group.key}-${item.id}`}>
                      <Link
                        {...GROUP_LINK[group.key](item)}
                        className="block rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:border-accent/40 hover:bg-secondary/40"
                      >
                        <p className="text-sm font-medium text-foreground">{item.title}</p>
                        {item.detail ? <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
                {group.has_more ? (limit < 200 ? <button type="button" className="min-h-11 text-sm text-primary underline" onClick={() => setLimit((current) => Math.min(200, current + 16))}>Show more matches</button> : <p className="text-sm text-muted-foreground">More matches exist. Try a more specific search.</p>) : null}
              </section>
            );
          })}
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
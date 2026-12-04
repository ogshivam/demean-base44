import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Images, Plus, Search } from "lucide-react";
import MemoryTile from "@/components/memories/MemoryTile";
import LiveStatus from "@/components/patient/LiveStatus";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { listMemories } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";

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

function PatientMemoriesPage() {
  const [search, setSearch] = useState("");
  const query = useDebounced(search);

  const { data, isLoading } = useQuery({
    queryKey: ["memories", query, ""],
    queryFn: () => listMemories({ data: { query: query || undefined } }),
  });
  const urls = useMediaUrls((data?.items || []).map((memory) => memory.cover_asset_id));

  return (
    <div className="space-y-6 pt-2">
      <h1 className="font-display text-4xl leading-tight text-foreground">My memories</h1>

      {data?.can_create ? (
        <Link
          to="/patient/memories/new"
          className="flex min-h-[4.5rem] w-full items-center justify-center gap-3 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          Add a memory
        </Link>
      ) : null}

      <div className="relative">
        <label htmlFor="patient-memory-search" className="sr-only">
          Look for a name or a place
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
          placeholder="Look for a name or a place"
          className="h-14 rounded-2xl text-lg"
          style={{ paddingLeft: "3.25rem" }}
          maxLength={120}
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : data?.items?.length ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {data.items.map((memory) => (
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
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-12 text-center">
          <Images className="mx-auto h-8 w-8 text-muted-foreground/50" strokeWidth={1.4} aria-hidden="true" />
          <p className="mt-4 text-xl leading-relaxed text-muted-foreground">
            {query ? "Nothing matches that. Try another word." : "There are no memories here yet."}
          </p>
        </div>
      )}

      <LiveStatus>
        {isLoading
          ? "Looking for memories."
          : data?.items?.length
            ? ""
            : query
              ? "Nothing matches that. Try another word."
              : "There are no memories here yet."}
      </LiveStatus>
    </div>
  );
}
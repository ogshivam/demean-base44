import QueryError from "@/components/common/QueryError";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { toast } from "sonner";
import StoryForm from "@/components/contributor/StoryForm";
import StorySubmissionRow from "@/components/contributor/StorySubmissionRow";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { createStory, listStories } from "@/lib/fns/stories";

export const Route = createFileRoute("/_authed/contribute/")({
  head: () => ({ meta: [{ title: "Share a story — Demean" }] }),
  component: ContributePage,
});

function ContributePage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["stories"], queryFn: () => listStories(), refetchInterval: 4 * 60 * 1000 });

  const create = useMutation({
    mutationFn: (payload) => createStory({ data: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stories"] });
      toast.success("Sent for review — a caregiver will read it soon.");
    },
  });

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-2xl text-foreground">Share a story</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          A memory you would tell at the table: who was there, where it happened, the detail everyone remembers. A
          caregiver reads it before it is added to the care space.
        </p>
      </header>

      <StoryForm onSubmit={(payload) => create.mutateAsync(payload)} busy={create.isPending} />

      <section className="space-y-3">
        <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">What you have shared</h2>
        {isError ? (
        <QueryError retry={refetch} />
      ) : isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : data?.items?.length ? (
          <ul className="space-y-3">
            {data.items.map((story) => (
              <StorySubmissionRow key={story.id} story={story} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={PenLine}
            title="Nothing shared yet"
            body="When you send a story, you will see it here — and what the caregiver said about it."
          />
        )}
      </section>
    </div>
  );
}

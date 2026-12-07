import QueryError from "@/components/common/QueryError";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import EditStoryDialog from "@/components/stories/EditStoryDialog";
import ReturnStoryDialog from "@/components/stories/ReturnStoryDialog";
import ReviewCard from "@/components/stories/ReviewCard";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listStories, reviewStory } from "@/lib/fns/stories";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/caregiver/review")({
  head: () => ({ meta: [{ title: "Stories to review — Demean" }] }),
  component: ReviewPage,
});

const REVIEWED_STYLE = {
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/10 text-destructive",
};

function ReviewPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [returning, setReturning] = useState(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["stories"], queryFn: () => listStories(), refetchInterval: 4 * 60 * 1000 });

  const review = useMutation({
    mutationFn: (payload) => reviewStory({ data: payload }),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["stories"] });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (variables.action === "approve") toast.success("Published to the memory library.");
      else if (variables.action === "return") toast.success("Sent back with your note.");
      else toast.success("Story closed. Your note explains why.");
    },
    onError: (mutationError) => toast.error(mutationError?.message || "That could not be saved."),
  });

  if (error && error.status !== 403) return <QueryError retry={refetch} />;

  if (error?.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Stories to review" />
        <EmptyState
          icon={Inbox}
          title="You cannot review stories"
          body="Reviewing family stories is a separate permission. Ask the owner of this care space for it."
        />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const waiting = data.items.filter((story) => story.status === "needs_review" || story.status === "returned");
  const reviewed = data.items.filter((story) => story.status === "approved" || story.status === "rejected");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Stories to review"
        description="What relatives have shared. Nothing here is visible to the patient until you publish it, and what you publish keeps their words."
      />

      {waiting.length ? (
        <div className="space-y-4">
          {waiting.map((story) => (
            <ReviewCard
              key={story.id}
              story={story}
              busy={review.isPending}
              onApprove={(item) => review.mutate({ id: item.id, action: "approve" })}
              onEdit={setEditing}
              onReturn={(item, action) => setReturning({ story: item, action })}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Inbox}
          title="Nothing waiting"
          body="When a relative shares a story it arrives here for you to read first."
        />
      )}

      {reviewed.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Already reviewed</h2>
          <ul className="space-y-2">
            {reviewed.map((story) => (
              <li key={story.id} className="rounded-2xl border border-border/70 bg-card px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm text-foreground">{story.title}</p>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                      REVIEWED_STYLE[story.status] || "bg-secondary text-muted-foreground",
                    )}
                  >
                    {story.status === "approved" ? "Published" : "Rejected"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {story.contributor_name || "A relative"} ·{" "}
                  {formatDateTime(story.reviewed_at || story.created_date)}
                </p>
                {story.review_note ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">“{story.review_note}”</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <EditStoryDialog
        story={editing}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        busy={review.isPending}
        onApprove={(story, edits) =>
          review.mutate({ id: story.id, action: "approve", edits }, { onSuccess: () => setEditing(null) })
        }
      />

      <ReturnStoryDialog
        story={returning?.story || null}
        action={returning?.action || "return"}
        open={!!returning}
        onOpenChange={(open) => !open && setReturning(null)}
        busy={review.isPending}
        onConfirm={(story, note) =>
          review.mutate(
            { id: story.id, action: returning?.action || "return", note },
            { onSuccess: () => setReturning(null) },
          )
        }
      />
    </div>
  );
}

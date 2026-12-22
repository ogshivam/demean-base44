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
import StoryRequestDialog from "@/components/stories/StoryRequestDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { createStoryRequest, listStories, listStoryRequests, reviewStory } from "@/lib/fns/stories";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/review")({
  head: () => ({ meta: [{ title: "Stories to review — Demean" }] }),
  component: ReviewPage,
});

const REVIEWED_STYLE = {
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/10 text-destructive",
};

function ReviewPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [returning, setReturning] = useState(null);
  const [requesting, setRequesting] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["stories"], queryFn: () => listStories() });
  const { data: requests } = useQuery({ queryKey: ["story-requests"], queryFn: () => listStoryRequests() });

  const askFor = useMutation({
    mutationFn: (payload) => createStoryRequest({ data: payload }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["story-requests"] });
      setRequesting(false);
      toast.success(result.notified ? "Asked, and they were notified." : "Asked — they'll see it next time they open Demean.");
    },
    onError: (mutationError) => toast.error(mutationError?.message || "That could not be sent."),
  });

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

  if (error) {
    if (error.status !== 403) return <QueryError retry={refetch} />;
    return (
      <div className="space-y-6">
        <PageHeader title={t("stories")} />
        <EmptyState
          icon={Inbox}
          title={t("youCannotReviewStories")}
          body={t("reviewingFamilyStoriesIsASeparate")}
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
        title={t("stories")}
        description={t("whatRelativesHaveSharedNothingHere")}
        actions={
          requests?.can_request ? (
            <Button className="rounded-full" onClick={() => setRequesting(true)}>
              Ask for a story
            </Button>
          ) : null
        }
      />

      {requests?.items?.length ? (
        <section className="space-y-2">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("askedFor")}</h2>
          <ul className="space-y-2">
            {requests.items.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {request.title} <span className="text-muted-foreground">— {t("askedOf", { name: request.target_name })}</span>
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                  {request.status === "open" ? t("waiting") : request.status === "fulfilled" ? t("shared") : t("declined")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
          title={t("nothingWaiting")}
          body={t("whenARelativeSharesAStory")}
        />
      )}

      {reviewed.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("alreadyReviewed")}</h2>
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

      <StoryRequestDialog
        open={requesting}
        onOpenChange={setRequesting}
        members={requests?.members || []}
        busy={askFor.isPending}
        onSubmit={(payload) => askFor.mutateAsync(payload)}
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
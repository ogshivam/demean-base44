import { useState } from "react";
import QueryError from "@/components/common/QueryError";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { toast } from "sonner";
import StoryForm from "@/components/contributor/StoryForm";
import StorySubmissionRow from "@/components/contributor/StorySubmissionRow";
import EmptyState from "@/components/common/EmptyState";
import ResponsibilityCard from "@/components/responsibilities/ResponsibilityCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { createStory, declineStoryRequest, listStories, listStoryRequests } from "@/lib/fns/stories";
import { completeResponsibility, handOffResponsibility, listResponsibilities, respondToResponsibility } from "@/lib/fns/responsibilities";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/contribute/")({
  head: () => ({ meta: [{ title: "Share a story — Demean" }] }),
  component: ContributePage,
});

function ContributePage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [answering, setAnswering] = useState(null);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["stories"], queryFn: () => listStories() });
  const { data: responsibilities } = useQuery({ queryKey: ["responsibilities"], queryFn: () => listResponsibilities() });
  const { data: requests } = useQuery({ queryKey: ["story-requests"], queryFn: () => listStoryRequests() });
  const openRequests = (requests?.items || []).filter((request) => request.status === "open");

  const decline = useMutation({
    mutationFn: (id) => declineStoryRequest({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["story-requests"] });
      toast.success("Let them know you can't help with this one.");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const create = useMutation({
    mutationFn: (payload) => createStory({ data: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stories"] });
      queryClient.invalidateQueries({ queryKey: ["story-requests"] });
      toast.success("Sent for review — a caregiver will read it soon.");
      setAnswering(null);
    },
  });

  const refreshResponsibilities = () => queryClient.invalidateQueries({ queryKey: ["responsibilities"] });
  const respond = useMutation({
    mutationFn: ({ id, action }) => respondToResponsibility({ data: { id, action } }),
    onSuccess: (result, variables) => {
      refreshResponsibilities();
      if (variables.action === "accept" && !result.notified) {
        toast.message("Accepted — but they were not notified yet.");
      }
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });
  const complete = useMutation({
    mutationFn: (id) => completeResponsibility({ data: { id } }),
    onSuccess: refreshResponsibilities,
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });
  const handOff = useMutation({
    mutationFn: ({ id, to_member_id }) => handOffResponsibility({ data: { id, to_member_id } }),
    onSuccess: refreshResponsibilities,
    onError: (error) => toast.error(error?.message || "That could not be handed off."),
  });

  return (
    <div className="space-y-7 sm:space-y-8">
      <header>
        <h1 className="font-display text-2xl text-foreground sm:text-3xl">{t("shareAStory")}</h1>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
          A memory you would tell at the table: who was there, where it happened, the detail everyone remembers. A
          caregiver reads it before it is added to the care space.
        </p>
      </header>

      {openRequests.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("aFamilyMemberAskedFor")}</h2>
          <ul className="space-y-2">
            {openRequests.map((request) => (
              /* A stacked card on a phone: the ask reads in full rather than
                 being truncated to make room for two buttons beside it. */
              <li key={request.id} className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="min-w-0 sm:flex-1">
                  <p className="text-sm font-medium text-foreground sm:truncate">{request.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t("askedBy", { name: request.requested_by_name || t("aFamilyMember") })}
                    {request.note ? ` — ${request.note}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button className="h-11 flex-1 rounded-full sm:h-9 sm:flex-none" onClick={() => setAnswering(request)}>
                    {t("illShareThis")}
                  </Button>
                  <Button variant="ghost" className="h-11 flex-1 rounded-full sm:h-9 sm:flex-none" onClick={() => decline.mutate(request.id)}>
                    {t("cantHelp")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {responsibilities?.items?.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("askedOfYou")}</h2>
          <div className="grid gap-3">
            {responsibilities.items.map((item) => (
              <ResponsibilityCard
                key={item.id}
                item={item}
                myMemberId={responsibilities.my_member_id}
                members={responsibilities.members}
                onAccept={() => respond.mutate({ id: item.id, action: "accept" })}
                onDecline={() => respond.mutate({ id: item.id, action: "decline" })}
                onComplete={() => complete.mutate(item.id)}
                onHandOff={(toMemberId) => handOff.mutate({ id: item.id, to_member_id: toMemberId })}
              />
            ))}
          </div>
        </section>
      ) : null}

      <StoryForm
        key={answering?.id || "blank"}
        onSubmit={(payload) => create.mutateAsync(payload)}
        busy={create.isPending}
        defaultTitle={answering?.title || ""}
        requestId={answering?.id || ""}
      />

      <section className="space-y-3">
        <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("whatYouHaveShared")}</h2>
        {isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : isError ? <QueryError retry={refetch} /> : data?.items?.length ? (
          <ul className="space-y-3">
            {data.items.map((story) => (
              <StorySubmissionRow key={story.id} story={story} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={PenLine}
            title={t("nothingSharedYet")}
            body={t("whenYouSendAStoryYou")}
          />
        )}
      </section>
    </div>
  );
}
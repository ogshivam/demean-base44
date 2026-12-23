import { formatDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateStory } from "@/lib/fns/stories";
import { useLanguage } from "@/lib/language";

const STATUS = {
  needs_review: { labelKey: "statusWaitingForReview", style: "bg-warm/25 text-warm-foreground" },
  returned: { labelKey: "statusSentBackWithNote", style: "bg-secondary text-foreground" },
  approved: { labelKey: "statusPublishedMemories", style: "bg-success/15 text-success" },
  rejected: { labelKey: "statusNotTakenForward", style: "bg-destructive/10 text-destructive" },
};

/** One of the contributor's own submissions, with the note a caregiver left. */
export default function StorySubmissionRow({ story }) {
  const { t } = useLanguage();
  const status = STATUS[story.status] || STATUS.needs_review;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(story.title);
  const [body, setBody] = useState(story.body);
  const queryClient = useQueryClient();
  const submit = useMutation({ mutationFn: () => updateStory({ data: { id: story.id, title, body } }), onSuccess: () => { setEditing(false); queryClient.invalidateQueries({ queryKey: ["stories"] }); } });

  return (
    <li className="rounded-2xl border border-border/70 bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium text-foreground">{story.title}</p>
        <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", status.style)}>{t(status.labelKey)}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Sent {formatDateTime(story.created_date)}
        {story.reviewed_by_name ? ` · read by ${story.reviewed_by_name}` : ""}
      </p>
      {story.review_note ? (
        <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2 text-xs leading-relaxed text-foreground/90">
          “{story.review_note}”
        </p>
      ) : null}
      {/* A story sent back with a note is reworked on the same phone it was
          written on: 16px fields so iOS does not zoom, touch-height controls,
          and the two actions side by side rather than a text link beside a
          button. */}
      {story.status === "returned" ? editing ? (
        <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); submit.mutate(); }}>
          <label className="block text-sm font-medium text-foreground">{t("storyTitleLabel")}<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 h-12 w-full scroll-mt-24 rounded-lg border border-border bg-transparent px-3 text-base font-normal sm:h-11 md:text-sm" /></label>
          <label className="block text-sm font-medium text-foreground">{t("theStory")}<textarea required maxLength={6000} rows={6} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1.5 min-h-40 w-full scroll-mt-24 rounded-lg border border-border bg-transparent p-3 text-base font-normal md:text-sm" /></label>
          {submit.isError ? <p role="alert" className="text-sm text-destructive">{t("couldNotResubmitPleaseTryAgain")}</p> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={submit.isPending} className="h-11 flex-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:flex-none">{t("sendForReview")}</button>
            <button type="button" className="h-11 flex-1 rounded-full border border-border px-4 text-sm sm:flex-none" onClick={() => setEditing(false)}>{t("cancel")}</button>
          </div>
        </form>
      ) : <button type="button" className="mt-3 h-11 w-full rounded-full border border-border px-4 text-sm sm:w-auto" onClick={() => setEditing(true)}>{t("editAndResend")}</button> : null}
    </li>
  );
}

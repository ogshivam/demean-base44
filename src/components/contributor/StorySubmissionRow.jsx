import { formatDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateStory } from "@/lib/fns/stories";
import { useLanguage } from "@/lib/language";

const STATUS = {
  needs_review: { label: "Waiting for review", style: "bg-warm/25 text-warm-foreground" },
  returned: { label: "Sent back with a note", style: "bg-secondary text-foreground" },
  approved: { label: "Published to memories", style: "bg-success/15 text-success" },
  rejected: { label: "Not taken forward", style: "bg-destructive/10 text-destructive" },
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
        <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", status.style)}>{status.label}</span>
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
      {story.status === "returned" ? editing ? (
        <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); submit.mutate(); }}>
          <label className="block text-sm">Title<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-border p-2" /></label>
          <label className="block text-sm">Story<textarea required maxLength={6000} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1 min-h-32 w-full rounded-lg border border-border p-2" /></label>
          {submit.isError ? <p role="alert">{t("couldNotResubmitPleaseTryAgain")}</p> : null}
          <button type="submit" disabled={submit.isPending} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">{t("sendForReview")}</button>
          <button type="button" className="ml-3 px-3 py-2" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : <button type="button" className="mt-3 rounded-lg border border-border px-4 py-2" onClick={() => setEditing(true)}>{t("editAndResend")}</button> : null}
    </li>
  );
}

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resubmitStory } from "@/lib/fns/stories";
import { formatDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";

const STATUS = {
  needs_review: { label: "Waiting for review", style: "bg-warm/25 text-warm-foreground" },
  returned: { label: "Sent back with a note", style: "bg-secondary text-foreground" },
  approved: { label: "Published to memories", style: "bg-success/15 text-success" },
  rejected: { label: "Not taken forward", style: "bg-destructive/10 text-destructive" },
};

/** One of the contributor's own submissions, with the note a caregiver left. */
export default function StorySubmissionRow({ story }) {
  const status = STATUS[story.status] || STATUS.needs_review;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(story.title);
  const [body, setBody] = useState(story.body);
  const queryClient = useQueryClient();
  const resubmit = useMutation({ mutationFn: () => resubmitStory({ data: { id: story.id, title, body } }), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["stories"] }); setEditing(false); } });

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
      {story.status === "returned" ? (editing ? (
        <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); resubmit.mutate(); }}>
          <label className="block text-sm">Title<input className="mt-1 w-full rounded-lg border p-2" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label className="block text-sm">Story<textarea className="mt-1 w-full rounded-lg border p-2" required maxLength={6000} rows={5} value={body} onChange={(event) => setBody(event.target.value)} /></label>
          {resubmit.isError ? <p role="alert">{resubmit.error?.message || "Could not resend the story. Please try again."}</p> : null}
          <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={resubmit.isPending}>Send again</button>{" "}
          <button type="button" className="min-h-11 px-4" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : <button type="button" className="mt-3 min-h-11 text-primary underline" onClick={() => setEditing(true)}>Edit and send again</button>) : null}
      {story.review_note ? (
        <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2 text-xs leading-relaxed text-foreground/90">
          “{story.review_note}”
        </p>
      ) : null}
    </li>
  );
}
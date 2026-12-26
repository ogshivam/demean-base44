import { Check, CornerUpLeft, Pencil, X } from "lucide-react";
import { Image } from "@/components/ui/image";
import { Button } from "@/components/ui/button";
import { formatDateShort } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

/** One submission awaiting a caregiver's decision, with its private media. */
export default function ReviewCard({ story, busy, onApprove, onEdit, onReturn, onReject }) {
  const { t } = useLanguage();
  const images = (story.assets || []).filter((asset) => asset.kind !== "audio" && asset.url);
  const recordings = (story.assets || []).filter((asset) => asset.kind === "audio" && asset.url);

  return (
    <article className="rounded-3xl border border-border/70 bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg text-foreground">{story.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("sharedByName", { name: story.contributor_name || t("aRelative") })}
            {story.memory_date ? ` · ${formatDateShort(story.memory_date)}` : ""}
            {story.place ? ` · ${story.place}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-warm/25 px-2.5 py-0.5 text-[11px] font-medium text-warm-foreground">
          {story.status === "returned" ? t("sentBack") : t("needsReview")}
        </span>
      </div>

      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{story.body}</p>

      {story.people?.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {story.people.map((person) => (
            <span key={person} className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
              {person}
            </span>
          ))}
        </div>
      ) : null}

      {images.length ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((asset) => (
            <Image
              key={asset.id}
              src={asset.url}
              alt={asset.caption || t("aPhotographSharedWithTheStory")}
              className="h-28 w-full rounded-xl object-cover"
            />
          ))}
        </div>
      ) : null}

      {recordings.length ? (
        <div className="mt-3 space-y-2">
          {recordings.map((asset) => (
            <audio key={asset.id} controls preload="none" src={asset.url} className="w-full" />
          ))}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button className="rounded-full" disabled={busy} onClick={() => onApprove(story)}>
          <Check className="mr-1.5 h-4 w-4" strokeWidth={2.2} />
          Approve &amp; publish
        </Button>
        <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => onEdit(story)}>
          <Pencil className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
          {t("editBeforePublishing")}
        </Button>
        <Button variant="ghost" className="rounded-full" disabled={busy} onClick={() => onReturn(story, "return")}>
          <CornerUpLeft className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
          {t("returnWithANote")}
        </Button>
        <Button
          variant="ghost"
          className="rounded-full text-destructive hover:text-destructive"
          disabled={busy}
          onClick={() => onReturn(story, "reject")}
        >
          <X className="mr-1.5 h-4 w-4" strokeWidth={2} />
          {t("reject")}
        </Button>
      </div>
    </article>
  );
}
import QueryError from "@/components/common/QueryError";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, MapPin, Mic, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import MemoryFormDialog from "@/components/memories/MemoryFormDialog";
import MomentToggle from "@/components/memories/MomentToggle";
import VoiceNotePlayer from "@/components/memories/VoiceNotePlayer";
import VoiceNoteRecorder from "@/components/memories/VoiceNoteRecorder";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import SuggestionPanel from "@/components/memories/SuggestionPanel";
import { deleteMemory, getMemory } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/memories/$memoryId")({
  head: () => ({ meta: [{ title: "Memory — Demean" }] }),
  component: MemoryDetailPage,
});

function MemoryDetailPage() {
  const { t } = useLanguage();
  const { memoryId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["memory", memoryId],
    queryFn: () => getMemory({ data: { memory_id: memoryId } }),
  });

  const urls = useMediaUrls((data?.assets || []).map((asset) => asset.id));

  const removal = useMutation({
    mutationFn: () => deleteMemory({ data: { memory_id: memoryId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["memories"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(t("memoryArchived"));
      navigate({ to: "/caregiver/memories" });
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRemoved")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;
  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const { memory } = data;
  const photos = data.assets.filter((asset) => asset.kind !== "audio");
  const recordings = data.assets.filter((asset) => asset.kind === "audio");

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/caregiver/memories" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
          {t("allMemories")}
        </Link>
        <div className="flex items-center gap-2">
          {data.can_edit ? (
            <Button variant="outline" className="rounded-full" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-2 h-4 w-4" strokeWidth={1.8} />
              {t("edit")}
            </Button>
          ) : null}
          {data.can_delete ? (
            <Button
              variant="ghost"
              className="rounded-full text-destructive hover:bg-destructive/10"
              aria-label={t("archiveThisMemory")}
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.8} />
              {t("archive")}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          {photos.length ? (
            photos.map((asset, index) => (
              <figure key={asset.id} className="overflow-hidden rounded-3xl border border-border/70 bg-secondary">
                {urls[asset.id] ? (
                  <Image
                    src={urls[asset.id]}
                    alt={asset.caption || memory.title}
                    className="h-full w-full object-cover"
                    aspectRatio="4 / 3"
                  />
                ) : (
                  <div className="aspect-[4/3] w-full" />
                )}
                {asset.caption ? (
                  <figcaption className="border-t border-border/70 bg-card px-5 py-3 text-xs text-muted-foreground">
                    {asset.caption}
                  </figcaption>
                ) : null}
              </figure>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-card/40 px-6 py-16 text-center text-sm text-muted-foreground">
              {t("thisMemoryHasNoPhotographsYet")}
            </div>
          )}
        </div>

        <article className="space-y-6">
          <div>
            <h1 className="font-display text-3xl leading-tight text-foreground">{memory.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {[memory.memory_date, memory.era].filter(Boolean).join(" · ") || t("noDateRecorded")}
            </p>
          </div>

          {memory.body ? (
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{memory.body}</p>
          ) : (
            <p className="text-sm italic text-muted-foreground">{t("noStoryWrittenForThisMemory")}</p>
          )}

          <div className="space-y-3 border-t border-border/70 pt-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("voices")}</h2>
              {data.can_edit ? (
                <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setRecorderOpen(true)}>
                  <Mic className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />
                  {t("addAVoiceNote")}
                </Button>
              ) : null}
            </div>
            {recordings.length ? (
              <div className="space-y-3">
                {recordings.map((asset) => (
                  <VoiceNotePlayer key={asset.id} asset={asset} src={urls[asset.id]} canEdit={data.can_edit} />
                ))}
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t("noRecordingsYetAFamiliarVoice")}
              </p>
            )}
          </div>

          <dl className="space-y-4 border-t border-border/70 pt-5 text-sm">
            {memory.place ? (
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("where")}</dt>
                  <dd className="mt-0.5 text-foreground">{memory.place}</dd>
                </div>
              </div>
            ) : null}
            {memory.people?.length ? (
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("caregiverPeople")}</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-foreground">
                    {memory.people.map((name, index) => {
                      // A confirmed link to a real Member is marked; a plain
                      // named reference (the common case) renders exactly as
                      // it always has — a name needs no account to be here.
                      const confirmed = (memory.person_links || []).some(
                        (link) => link.confirmed && link.member_id && link.name?.toLowerCase() === name.toLowerCase(),
                      );
                      return (
                        <span key={`${name}-${index}`} className="inline-flex items-center gap-1">
                          {name}
                          {confirmed ? (
                            <BadgeCheck
                              className="h-3.5 w-3.5 text-primary"
                              strokeWidth={1.8}
                              aria-label={t("confirmedToFamilyAccount")}
                            />
                          ) : null}
                          {index < memory.people.length - 1 ? "," : ""}
                        </span>
                      );
                    })}
                  </dd>
                </div>
              </div>
            ) : null}
          </dl>

          {memory.tags?.length ? (
            <div className="flex flex-wrap gap-2">
              {memory.tags.map((label) => (
                <span key={label} className="rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground">
                  {label}
                </span>
              ))}
            </div>
          ) : null}

          {data.can_edit ? (
            <MomentToggle
              memoryId={memoryId}
              pinned={memory.moment_pinned === true}
              excluded={memory.moment_excluded === true}
            />
          ) : null}

          <SuggestionPanel memoryId={memoryId} canEdit={data.can_edit} />

          <p className="border-t border-border/70 pt-5 text-xs leading-relaxed text-muted-foreground">
            {t("addedByName", { name: memory.created_by_name || t("aCaregiverLower") })}{" "}
            {memory.ai_generated ? t("thisEntryIncludesAiGeneratedText") : t("everythingHereWasWrittenByHand")}
          </p>
        </article>
      </div>

      <MemoryFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        memory={memory}
        assets={photos}
        tagSuggestions={memory.tags}
      />

      <VoiceNoteRecorder memoryId={memoryId} open={recorderOpen} onOpenChange={setRecorderOpen} />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("archiveThisMemory2")}
        description={t("itWillBeHiddenFromToday")}
        confirmLabel={t("archiveMemory")}
        destructive
        onConfirm={() => removal.mutateAsync()}
      />
    </div>
  );
}
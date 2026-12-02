import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MapPin, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import MemoryFormDialog from "@/components/memories/MemoryFormDialog";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteMemory, getMemory } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";

export const Route = createFileRoute("/_authed/caregiver/memories/$memoryId")({
  head: () => ({ meta: [{ title: "Memory — Demean" }] }),
  component: MemoryDetailPage,
});

function MemoryDetailPage() {
  const { memoryId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["memory", memoryId],
    queryFn: () => getMemory({ data: { memory_id: memoryId } }),
  });

  const urls = useMediaUrls((data?.assets || []).map((asset) => asset.id));

  const removal = useMutation({
    mutationFn: () => deleteMemory({ data: { memory_id: memoryId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["memories"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Memory removed");
      navigate({ to: "/caregiver/memories" });
    },
    onError: (error) => toast.error(error?.message || "That could not be removed."),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const { memory } = data;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/caregiver/memories" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
          All memories
        </Link>
        <div className="flex items-center gap-2">
          {data.can_edit ? (
            <Button variant="outline" className="rounded-full" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-2 h-4 w-4" strokeWidth={1.8} />
              Edit
            </Button>
          ) : null}
          {data.can_delete ? (
            <Button variant="ghost" className="rounded-full text-destructive hover:bg-destructive/10" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          {data.assets.length ? (
            data.assets.map((asset, index) => (
              <figure key={asset.id} className="overflow-hidden rounded-3xl border border-border/70 bg-secondary">
                {urls[asset.id] ? (
                  <Image
                    src={urls[asset.id]}
                    alt={asset.caption || memory.title}
                    className={index === 0 ? "w-full object-cover" : "w-full object-cover"}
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
              This memory has no photographs yet.
            </div>
          )}
        </div>

        <article className="space-y-6">
          <div>
            <h1 className="font-display text-3xl leading-tight text-foreground">{memory.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {[memory.memory_date, memory.era].filter(Boolean).join(" · ") || "No date recorded"}
            </p>
          </div>

          {memory.body ? (
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{memory.body}</p>
          ) : (
            <p className="text-sm italic text-muted-foreground">No story written for this memory yet.</p>
          )}

          <dl className="space-y-4 border-t border-border/70 pt-5 text-sm">
            {memory.place ? (
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Where</dt>
                  <dd className="mt-0.5 text-foreground">{memory.place}</dd>
                </div>
              </div>
            ) : null}
            {memory.people?.length ? (
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">People</dt>
                  <dd className="mt-0.5 text-foreground">{memory.people.join(", ")}</dd>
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

          <p className="border-t border-border/70 pt-5 text-xs leading-relaxed text-muted-foreground">
            Added by {memory.created_by_name || "a caregiver"}.{" "}
            {memory.ai_generated ? "This entry includes AI-generated text." : "Everything here was written by hand."}
          </p>
        </article>
      </div>

      <MemoryFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        memory={memory}
        assets={data.assets}
        tagSuggestions={memory.tags}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Remove this memory?"
        description="The memory and its photographs will be removed from this care space. This cannot be undone."
        confirmLabel="Remove memory"
        destructive
        onConfirm={() => removal.mutateAsync()}
      />
    </div>
  );
}
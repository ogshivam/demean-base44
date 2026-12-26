import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import DictateButton from "@/components/voice/DictateButton";
import { createMemory, draftMemoryText, findSimilarMemories, updateMemory } from "@/lib/fns/memories";
import { compressImage } from "@/lib/imageCompression";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";

const toList = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const emptyForm = {
  title: "",
  body: "",
  memory_date: "",
  era: "",
  place: "",
  people: "",
  visibility: "patient",
  tags: "",
};

/**
 * Adding or editing one memory. Photographs are compressed in the browser and
 * uploaded to private storage; the record only keeps the private reference.
 */
export default function MemoryFormDialog({ open, onOpenChange, memory = null, assets = [], tagSuggestions = [] }) {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const [form, setForm] = useState(emptyForm);
  const [photos, setPhotos] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [similar, setSimilar] = useState([]);
  const [checkingSimilar, setCheckingSimilar] = useState(false);

  const existingUrls = useMediaUrls(assets.map((asset) => asset.id));

  useEffect(() => {
    if (!open) return;
    setError("");
    setPhotos([]);
    setRemoved([]);
    setDraft("");
    setDraftError("");
    setDrafting(false);
    setSimilar([]);
    setCheckingSimilar(false);
    setForm(
      memory
        ? {
            title: memory.title || "",
            body: memory.body || "",
            memory_date: memory.memory_date || "",
            era: memory.era || "",
            place: memory.place || "",
            visibility: memory.visibility || "patient",
            people: (memory.people || []).join(", "),
            tags: (memory.tags || []).join(", "),
          }
        : emptyForm,
    );
  }, [open, memory]);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const runDraft = async () => {
    setDraftError("");
    setDrafting(true);
    try {
      const result = await draftMemoryText({
        data: {
          title: form.title.trim(),
          notes: form.body.trim(),
          place: form.place.trim(),
          era: form.era.trim(),
          memory_date: form.memory_date.trim(),
          people: toList(form.people),
          language,
        },
      });
      if (!result.draft) {
        setDraftError("There isn't enough here yet to write from. Add a few details first.");
      } else {
        setDraft(result.draft);
      }
    } catch {
      setDraftError("A draft could not be written just now. Please try again.");
    } finally {
      setDrafting(false);
    }
  };

  const handleFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const prepared = [];
      for (const file of files) {
        const compressed = await compressImage(file);
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: compressed });
        prepared.push({ file_uri, preview: URL.createObjectURL(compressed) });
      }
      setPhotos((current) => [...current, ...prepared]);
    } catch {
      setError(t("thatPhotographCouldNotBeUploaded2"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        memory_date: form.memory_date.trim(),
        era: form.era.trim(),
        place: form.place.trim(),
        visibility: form.visibility === "caregiver" ? "caregiver" : "patient",
        people: toList(form.people),
        tags: toList(form.tags),
        assets: photos.map((photo) => ({ file_uri: photo.file_uri, kind: "image" })),
      };
      if (memory) {
        return updateMemory({ data: { ...payload, memory_id: memory.id, removed_asset_ids: removed } });
      }
      return createMemory({ data: payload });
    },
    onSuccess: () => {
      // Marketing count only: a new memory, never an edit, and nothing about
      // its content, its people or who saved it.
      if (!memory) base44.analytics.track({ eventName: "caregiver_memory_created" });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["memory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      toast.success(memory ? t("memoryUpdated") : t("memorySaved"));
      onOpenChange(false);
    },
    onError: (mutationError) => setError(mutationError?.message || t("saveError")),
  });

  const submit = async () => {
    if (!form.title.trim()) {
      setError(t("pleaseGiveThisMemoryAName"));
      return;
    }
    setError("");

    // A new memory is compared with what is already here first, so a family is
    // never nudged into writing the same story twice. Nothing is blocked and
    // nothing is merged: the matches are shown and the person decides.
    if (!memory) {
      setCheckingSimilar(true);
      try {
        const found = await findSimilarMemories({
          data: { title: form.title.trim(), body: form.body.trim() },
        });
        if (found.items.length) {
          setSimilar(found.items);
          return;
        }
      } catch {
        // If the check cannot run, saving must still be possible.
      } finally {
        setCheckingSimilar(false);
      }
    }

    mutation.mutate();
  };

  const visibleExisting = assets.filter((asset) => !removed.includes(asset.id));

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!uploading || next) onOpenChange(next); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{memory ? t("editMemory") : t("addMemory")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("onlyTheDetailsYouEnterAre")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="memory-title">{t("whatIsThisMemory")}</Label>
            <Input id="memory-title" value={form.title} onChange={set("title")} placeholder={t("theBenchYourFatherBuilt")} maxLength={160} />

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">{t("showThisToThePatient")}</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                  {t("offKeepsItForCaregiversOnly")}
                </p>
              </div>
              <Switch
                checked={form.visibility !== "caregiver"}
                onCheckedChange={(checked) =>
                  setForm((current) => ({ ...current, visibility: checked ? "patient" : "caregiver" }))
                }
                aria-label={t("showThisMemoryToThePatient")}
              />
            </div>
            <DictateButton
              label={t("sayTheNameInstead")}
              onTranscript={(text) =>
                setForm((current) => ({
                  ...current,
                  title: [current.title, text].filter(Boolean).join(" ").slice(0, 160),
                }))
              }
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="memory-body">{t("theStory")}</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full text-muted-foreground"
                onClick={runDraft}
                disabled={drafting || !form.title.trim()}
              >
                {drafting ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />
                )}
                {t("helpMeFindTheWords")}
              </Button>
            </div>
            <Textarea
              id="memory-body"
              value={form.body}
              onChange={set("body")}
              placeholder={t("writeItTheWayYouWould")}
              rows={5}
              maxLength={6000}
            />
            <DictateButton
              label={t("sayTheStoryInstead")}
              onTranscript={(text) =>
                setForm((current) => ({
                  ...current,
                  body: [current.body, text].filter(Boolean).join(" ").slice(0, 6000),
                }))
              }
            />
            {draftError ? <p className="text-sm text-destructive">{draftError}</p> : null}
            {draft ? (
              <div className="rounded-2xl border border-accent/40 bg-accent/[0.06] px-4 py-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  {t("aDraftFromWhatYouEntered")}
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{draft}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setForm((current) => ({ ...current, body: draft }));
                      setDraft("");
                    }}
                  >
                    {t("useThisDraft")}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => setDraft("")}>
                    {t("discard")}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{t("nothingIsSavedUnlessYouUse")}</p>
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="memory-date">{t("columnWhen")}</Label>
              <Input id="memory-date" value={form.memory_date} onChange={set("memory_date")} placeholder={t("summer")} maxLength={40} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memory-era">{t("era")}</Label>
              <Input id="memory-era" value={form.era} onChange={set("era")} placeholder="1970s" maxLength={40} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memory-place">{t("where")}</Label>
              <Input id="memory-place" value={form.place} onChange={set("place")} placeholder={t("theGardenAtHome")} maxLength={120} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="memory-people">{t("caregiverPeople")}</Label>
              <Input id="memory-people" value={form.people} onChange={set("people")} placeholder={t("margaretTom")} />
              <p className="text-xs text-muted-foreground">{t("separateNamesWithCommas")}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="memory-tags">{t("tags")}</Label>
              <Input id="memory-tags" value={form.tags} onChange={set("tags")} placeholder={t("gardenFamily")} />
              {tagSuggestions.length ? (
                <p className="truncate text-xs text-muted-foreground">{t("usedBeforeList", { list: tagSuggestions.slice(0, 6).join(", ") })}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-3">
            <Label>{t("photographs")}</Label>
            <div className="flex flex-wrap gap-3">
              {visibleExisting.map((asset) => (
                <div key={asset.id} className="relative h-24 w-24 overflow-hidden rounded-xl border border-border bg-secondary">
                  {existingUrls[asset.id] ? (
                    <img src={existingUrls[asset.id]} alt={asset.caption || t("photograph")} className="h-full w-full object-cover" />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setRemoved((current) => [...current, asset.id])}
                    className="absolute right-1 top-1 rounded-full bg-black/55 p-1 text-white hover:bg-black/75"
                    aria-label={t("removePhotograph")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {photos.map((photo, index) => (
                <div key={`${photo.file_uri}-${index}`} className="relative h-24 w-24 overflow-hidden rounded-xl border border-border bg-secondary">
                  <img src={photo.preview} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((current) => current.filter((_, position) => position !== index))}
                    className="absolute right-1 top-1 rounded-full bg-black/55 p-1 text-white hover:bg-black/75"
                    aria-label={t("removePhotograph")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={uploading}
                className="flex h-24 w-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                )}
                {uploading ? "Adding" : t("addPhoto")}
              </button>
              <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
            </div>
            <p className="text-xs text-muted-foreground">{t("photographsAreStoredPrivatelyStoredPriva")}</p>
          </div>

          {similar.length ? (
            <div className="rounded-2xl border border-warm/60 bg-warm/15 px-4 py-4">
              <p className="text-sm font-semibold text-foreground">{t("thisMayAlreadyBeHere")}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t("theseMemoriesLookCloseToWhat")}
              </p>
              <ul className="mt-3 space-y-2">
                {similar.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        navigate({ to: "/caregiver/memories/$memoryId", params: { memoryId: item.id } });
                      }}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40"
                    >
                      <span className="block text-sm font-medium text-foreground">{item.title}</span>
                      {item.excerpt ? (
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.excerpt}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" className="rounded-full" onClick={() => mutation.mutate()}>
                  {t("addItAnyway")}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setSimilar([])}>
                  {t("goBackAndChangeMine")}
                </Button>
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={mutation.isPending || uploading}>
            {t("cancel")}
          </Button>
          <Button className="rounded-full px-6" onClick={submit} disabled={mutation.isPending || uploading || checkingSimilar}>
            {mutation.isPending || checkingSimilar ? (
              <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : null}
            {memory ? t("saveChanges") : t("saveMemory")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
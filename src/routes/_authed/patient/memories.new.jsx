import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import DictateButton from "@/components/voice/DictateButton";
import LiveStatus from "@/components/patient/LiveStatus";
import PatientVoiceRecorder from "@/components/patient/PatientVoiceRecorder";
import { Image } from "@/components/ui/image";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { base44 } from "@/api/base44Client";
import { compressImage } from "@/lib/imageCompression";
import { createMemory } from "@/lib/fns/memories";
import { useLanguage } from "@/lib/language";
import { useCareSpace } from "@/lib/useCareSpace";
import { MEMORY_DRAFT_FIELDS, canPersist, clearDraft, deviceStorage, readDraft, sweepDrafts, writeDraft } from "@/lib/localDraft";

export const Route = createFileRoute("/_authed/patient/memories/new")({
  head: () => ({ meta: [{ title: "Add a memory — Demean" }] }),
  component: PatientNewMemoryPage,
});

/** A name taken from the person's own words, so nothing has to be decided. */
function nameFor(title, story, fallback) {
  const given = title.trim();
  if (given) return given.slice(0, 160);
  const words = story.trim().split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
  return words ? words.slice(0, 160) : fallback;
}

function PatientNewMemoryPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInput = useRef(null);

  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [clip, setClip] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [restored, setRestored] = useState(false);

  const { data: bootstrap } = useCareSpace();
  const scope =
    bootstrap?.user?.id && bootstrap?.membership?.care_space_id ? `${bootstrap.user.id}:${bootstrap.membership.care_space_id}` : null;
  const spaceIds = bootstrap?.spaces?.length ? bootstrap.spaces.map((space) => space.id) : bootstrap?.membership ? [bootstrap.membership.care_space_id] : null;
  const spaceList = spaceIds ? spaceIds.join(",") : "";

  // The words are kept on the device while they are being written: a phone
  // call, a closed tab or a tap on the wrong button must not cost someone a
  // story they may not be able to tell twice. Only the text is kept, for a
  // week, under this account and this care space (src/lib/localDraft.js). A
  // recording and a photograph are never stored here.
  //
  // `loadedScope` names the scope whose draft is on screen. It is state, not a
  // ref, so the persisting effect below cannot run with it set until the
  // restored words have rendered: the first, empty render never writes over a
  // saved draft, and the render in which the account or care space changes
  // never writes the old words under the new scope.
  const [loadedScope, setLoadedScope] = useState(null);
  const previousScope = useRef(null);
  useEffect(() => {
    const storage = deviceStorage();
    if (bootstrap?.user?.id) sweepDrafts(storage, { userId: bootstrap.user.id, spaceIds: spaceList ? spaceList.split(",") : null });
    const changed = previousScope.current !== null && previousScope.current !== scope;
    previousScope.current = scope;
    if (!scope) {
      setLoadedScope(null);
      return;
    }
    const draft = readDraft(storage, "memory", scope, MEMORY_DRAFT_FIELDS);
    if (draft) {
      setTitle(draft.title);
      setStory(draft.story);
    } else if (changed) {
      setTitle("");
      setStory("");
    }
    if (changed) {
      // Nothing chosen in one care space follows the person into another.
      setClip(null);
      setPhoto(null);
      setError("");
    }
    setRestored(Boolean(draft));
    setLoadedScope(scope);
  }, [scope, bootstrap?.user?.id, spaceList]);
  useEffect(() => {
    if (canPersist(loadedScope, scope)) writeDraft(deviceStorage(), "memory", scope, MEMORY_DRAFT_FIELDS, { title, story });
  }, [loadedScope, scope, title, story]);

  // A preview is a blob URL, which the browser holds until it is told to let go.
  useEffect(() => () => { if (photo?.preview) URL.revokeObjectURL(photo.preview); }, [photo]);

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const compressed = await compressImage(file);
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: compressed });
      setPhoto({ file_uri, preview: URL.createObjectURL(compressed) });
    } catch {
      setError(t("photographNotAdded"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      const assets = [];
      if (photo) assets.push({ file_uri: photo.file_uri, kind: "image" });
      if (clip) {
        const extension = clip.blob.type.includes("mp4") ? "m4a" : "webm";
        const file = new File([clip.blob], `my-memory.${extension}`, { type: clip.blob.type });
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        assets.push({ file_uri, kind: "audio" });
      }
      return createMemory({
        data: { title: nameFor(title, story, t("memoryDefaultTitle")), body: story.trim(), assets },
      });
    },
    onSuccess: (created) => {
      clearDraft(deviceStorage(), "memory", scope);
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(t("yourMemoryIsSaved"));
      navigate({ to: "/patient/memories/$memoryId", params: { memoryId: created.id } });
    },
    onError: (saveError) => {
      setNote("");
      // English server copy has no place on the patient's own screen.
      setError(t("memoryNotSaved"));
    },
  });

  const submit = () => {
    setError("");
    if (!title.trim() && !story.trim() && !clip && !photo) {
      setError(t("nothingToSaveYet"));
      return;
    }
    setNote(t("savingYourMemory"));
    save.mutate();
  };

  return (
    <div className="space-y-6 pt-2">
      <Link
        to="/patient/memories"
        className="inline-flex min-h-[3rem] items-center gap-2 text-lg font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        {t("memories")}
      </Link>

      <header>
        <h1 className="font-display text-4xl leading-tight text-foreground sm:text-5xl">{t("addMemory")}</h1>
        <p className="mt-2 text-xl leading-relaxed text-muted-foreground">
          {t("sayTypeOrPhoto")}
        </p>
      </header>

      {restored ? (
        <div role="status" className="rounded-3xl border-2 border-border bg-card px-5 py-4">
          <p className="text-lg leading-relaxed text-foreground">{t("memoryDraftRestored")}</p>
          <button
            type="button"
            onClick={() => {
              clearDraft(deviceStorage(), "memory", scope);
              setTitle("");
              setStory("");
              setRestored(false);
            }}
            className="mt-3 flex min-h-[3.5rem] w-full items-center justify-center rounded-2xl border-2 border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-primary/40"
          >
            {t("memoryDraftClear")}
          </button>
        </div>
      ) : null}

      <PatientVoiceRecorder clip={clip} onChange={setClip} />

      <div className="space-y-3">
        <Label htmlFor="patient-memory-title" className="text-lg font-semibold text-foreground">
          {t("whatIsItCalled")}
        </Label>
        <input
          id="patient-memory-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          placeholder={t("placeExample")}
          className="min-h-[4rem] w-full rounded-2xl border-2 border-input bg-card px-5 text-xl text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none"
        />
        <DictateButton label={t("sayTheNameInstead")} onTranscript={(text) => setTitle((current) => [current, text].filter(Boolean).join(" ").slice(0, 160))} />
        <p className="text-base leading-relaxed text-muted-foreground">
          {t("emptyTitleHint")}
        </p>
      </div>

      <div className="space-y-3">
        <Label htmlFor="patient-memory-story" className="text-lg font-semibold text-foreground">
          {t("tellTheStory")}
        </Label>
        <Textarea
          id="patient-memory-story"
          value={story}
          onChange={(event) => setStory(event.target.value)}
          rows={7}
          maxLength={6000}
          placeholder={t("storyExample")}
          className="min-h-[12rem] rounded-2xl border-2 border-input bg-card px-5 py-4 text-xl leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-primary"
        />
        <DictateButton
          label={t("sayTheStoryInstead")}
          onTranscript={(text) => setStory((current) => [current, text].filter(Boolean).join(" ").slice(0, 6000))}
        />
        <p className="text-base leading-relaxed text-muted-foreground">
          {t("readBackBeforeSaving")} {t("memoryDraftKept")}
        </p>
      </div>

      <div className="rounded-3xl border border-border bg-card px-5 py-5">
        <p className="text-lg font-semibold text-foreground">{t("aPhotograph")}</p>
        <p className="mt-1 text-base leading-relaxed text-muted-foreground">{t("ifYouHaveOne")}</p>

        {photo ? (
          <div className="mt-4 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-border">
              <Image src={photo.preview} alt={t("thePhotographYouChose")} className="h-56 w-full object-cover" fittingType="fill" />
            </div>
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="flex min-h-[3.5rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-destructive/40"
            >
              <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              {t("removeThePhotograph")}
            </button>
          </div>
        ) : (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              onChange={handlePhoto}
              className="sr-only"
              id="patient-memory-photo"
            />
            <label
              htmlFor="patient-memory-photo"
              className="mt-4 flex min-h-[4rem] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-input px-6 text-xl font-semibold text-foreground transition-colors hover:border-primary/40"
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
              )}
              {uploading ? t("addingThePhotograph") : t("addAPhotograph")}
            </label>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">
              {t("photosStoredPrivately")}
            </p>
          </>
        )}
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-5 py-4 text-lg leading-relaxed text-foreground">
          {error}
        </p>
      ) : null}

      <LiveStatus>{note}</LiveStatus>

      <div className="space-y-3 pb-4">
        <button
          type="button"
          onClick={submit}
          disabled={save.isPending || uploading}
          className="flex min-h-[4.25rem] w-full items-center justify-center gap-3 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {save.isPending ? (
            <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          )}
          {save.isPending ? t("saving") : t("saveMyMemory")}
        </button>
        <Link
          to="/patient/memories"
          className="flex min-h-[3.5rem] w-full items-center justify-center rounded-2xl px-6 text-lg font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("notNow")}
        </Link>
      </div>
    </div>
  );
}
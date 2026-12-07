import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";
import { useRef, useState } from "react";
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
import { uploadOwnedFile } from "@/lib/fns/private-upload";
import { compressImage } from "@/lib/imageCompression";
import { createMemory } from "@/lib/fns/memories";

export const Route = createFileRoute("/_authed/patient/memories/new")({
  head: () => ({ meta: [{ title: "Add a memory — Demean" }] }),
  component: PatientNewMemoryPage,
});

/** A name taken from the person's own words, so nothing has to be decided. */
function nameFor(title, story) {
  const given = title.trim();
  if (given) return given.slice(0, 160);
  const words = story.trim().split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
  return words ? words.slice(0, 160) : "A memory I recorded";
}

function PatientNewMemoryPage() {
  const { language, t } = useLanguage();
  const tr = (text) => patientText(language, text);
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

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const compressed = await compressImage(file);
      const { file_uri } = await uploadOwnedFile(compressed, "memory");
      setPhoto({ file_uri, preview: URL.createObjectURL(compressed) });
    } catch (error) {
      setError(error?.code === "IMAGE_PREPARATION_FAILED" ? error.message : tr('That photograph could not be added. Please try again.'));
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
        const { file_uri } = await uploadOwnedFile(file, "memory");
        assets.push({ file_uri, kind: "audio" });
      }
      return createMemory({
        data: { title: nameFor(title, story), body: story.trim(), assets },
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(tr('Your memory is saved'));
      navigate({ to: "/patient/memories/$memoryId", params: { memoryId: created.id } });
    },
    onError: (saveError) => {
      setNote("");
      setError(saveError?.message || tr('That memory could not be saved. Please try again.'));
    },
  });

  const submit = () => {
    setError("");
    if (!title.trim() && !story.trim() && !clip && !photo) {
      setError(tr('There is nothing to save yet. Say something, type something, or add a photograph.'));
      return;
    }
    setNote(tr('Saving your memory.'));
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
        <h1 className="font-display text-4xl leading-tight text-foreground sm:text-5xl">{tr('Add a memory')}</h1>
        <p className="mt-2 text-xl leading-relaxed text-muted-foreground">
          {tr('Say it, type it, or add a photograph. Take your time.')}
        </p>
      </header>

      <PatientVoiceRecorder clip={clip} onChange={setClip} />

      <div className="space-y-3">
        <Label htmlFor="patient-memory-title" className="text-lg font-semibold text-foreground">
          {tr('What is it called?')}
        </Label>
        <input
          id="patient-memory-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          placeholder={tr('The bench in the garden')}
          className="min-h-[4rem] w-full rounded-2xl border-2 border-input bg-card px-5 text-xl text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none"
        />
        <DictateButton label={tr('Say the name instead')} onTranscript={(text) => setTitle((current) => [current, text].filter(Boolean).join(" ").slice(0, 160))} />
        <p className="text-base leading-relaxed text-muted-foreground">
          {tr('If you leave this empty, the first words of your story become the name.')}
        </p>
      </div>

      <div className="space-y-3">
        <Label htmlFor="patient-memory-story" className="text-lg font-semibold text-foreground">
          {tr('Tell the story')}
        </Label>
        <Textarea
          id="patient-memory-story"
          value={story}
          onChange={(event) => setStory(event.target.value)}
          rows={7}
          maxLength={6000}
          placeholder={tr('We built it together one summer, and sanded it by hand.')}
          className="min-h-[12rem] rounded-2xl border-2 border-input bg-card px-5 py-4 text-xl leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary"
        />
        <DictateButton
          label={tr('Say the story instead')}
          onTranscript={(text) => setStory((current) => [current, text].filter(Boolean).join(" ").slice(0, 6000))}
        />
        <p className="text-base leading-relaxed text-muted-foreground">
          {tr('You can read it back and change anything before saving.')}
        </p>
      </div>

      <div className="rounded-3xl border border-border bg-card px-5 py-5">
        <p className="text-lg font-semibold text-foreground">{tr('A photograph')}</p>
        <p className="mt-1 text-base leading-relaxed text-muted-foreground">{tr('If you have one to go with it.')}</p>

        {photo ? (
          <div className="mt-4 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-border">
              <Image src={photo.preview} alt={tr('The photograph you chose')} className="h-56 w-full object-cover" fittingType="fill" />
            </div>
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="flex min-h-[3.5rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-destructive/40"
            >
              <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              {tr('Remove the photograph')}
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
              {tr(uploading ? "Adding the photograph…" : "Add a photograph")}
            </label>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">
              {tr('Photographs are stored privately, and only people in this care space can see them.')}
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
          {tr(save.isPending ? "Saving…" : "Save my memory")}
        </button>
        <Link
          to="/patient/memories"
          className="flex min-h-[3.5rem] w-full items-center justify-center rounded-2xl px-6 text-lg font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {tr('Not now')}
        </Link>
      </div>
    </div>
  );
}
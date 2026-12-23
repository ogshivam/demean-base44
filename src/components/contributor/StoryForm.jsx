import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Mic, Music4, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { base44 } from "@/api/base44Client";
import { useLanguage } from "@/lib/language";

/**
 * A short, genuine voice message recorded in the browser, with no file picker.
 *
 * `error` is a locale key, never English: the contributor page renders it with
 * t(), so a relative recording in Hindi is not told in English why the
 * microphone did not open.
 */
function useVoiceRecorder(onRecorded) {
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setError("");
    if (typeof window === "undefined" || !window.MediaRecorder) {
      setError("browserCannotRecordAudio");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) =>
        window.MediaRecorder.isTypeSupported?.(type),
      );
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const extension = blob.type.includes("mp4") ? "m4a" : "webm";
        onRecorded(new File([blob], `voice-message.${extension}`, { type: blob.type }));
        setRecording(false);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError("couldNotReachMicrophone");
      setRecording(false);
    }
  };

  const stop = () => recorderRef.current?.state !== "inactive" && recorderRef.current?.stop();

  return { recording, start, stop, error };
}

/**
 * A relative's story. Photographs and recordings are uploaded privately and only
 * the file reference travels to the server; a caregiver reads the story before
 * anything is shown to the patient.
 */
export default function StoryForm({ onSubmit, busy = false, defaultTitle = "", requestId = "" }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ title: defaultTitle, body: "", memory_date: "", people: "", place: "" });
  const [photos, setPhotos] = useState([]);
  const [audio, setAudio] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const voice = useVoiceRecorder(setAudio);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const working = busy || uploading;

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      setError("Please add a title and the story itself.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const assets = [];
      for (const file of photos) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        assets.push({ file_uri, kind: "image" });
      }
      if (audio) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: audio });
        assets.push({ file_uri, kind: "audio" });
      }

      await onSubmit({
        title: form.title.trim(),
        body: form.body.trim(),
        memory_date: form.memory_date,
        people: form.people
          .split(",")
          .map((person) => person.trim())
          .filter(Boolean),
        place: form.place.trim(),
        assets,
        ...(requestId ? { request_id: requestId } : {}),
      });

      // Marketing count only: a story sent for review, never a failed upload,
      // and nothing about what was written or who wrote it.
      base44.analytics.track({ eventName: "story_submitted" });

      setForm({ title: "", body: "", memory_date: "", people: "", place: "" });
      setPhotos([]);
      setAudio(null);
      event.target.reset();
    } catch (uploadError) {
      toast.error(uploadError?.message || "That could not be sent. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-border/70 bg-card p-6">
      <div className="space-y-2">
        <Label htmlFor="story-title">{t("whatIsTheStoryCalled")}</Label>
        <Input id="story-title" value={form.title} onChange={set("title")} maxLength={120} placeholder={t("theSummerWePaintedTheBoat")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="story-body">{t("tellItTheWayYouWould")}</Label>
        <Textarea
          id="story-body"
          value={form.body}
          onChange={set("body")}
          rows={7}
          maxLength={6000}
          placeholder={t("whoWasThereWhereItHappened")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="story-date">{t("roughlyWhen")}</Label>
          <Input id="story-date" type="date" value={form.memory_date} onChange={set("memory_date")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="story-place">Where?</Label>
          <Input id="story-place" value={form.place} onChange={set("place")} maxLength={120} placeholder={t("brighton")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="story-people">{t("whoIsInIt")}</Label>
        <Input id="story-people" value={form.people} onChange={set("people")} maxLength={300} placeholder={t("mumIainTheNeighbours")} />
        <p className="text-xs text-muted-foreground">{t("separateNamesWithCommas")}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground hover:border-primary/50">
          <ImagePlus className="h-4 w-4" strokeWidth={1.8} />
          <span className="min-w-0 flex-1 truncate">
            {photos.length ? `${photos.length} photograph${photos.length > 1 ? "s" : ""} ready` : "Add photographs"}
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(event) => setPhotos(Array.from(event.target.files || []).slice(0, 6))}
          />
        </label>

        <div className="flex items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
          {audio ? (
            <>
              <Music4 className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span className="min-w-0 flex-1 truncate">{audio.name}</span>
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setAudio(null)}>
                {t("clear")}
              </Button>
            </>
          ) : voice.recording ? (
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={voice.stop}>
              <Square className="mr-1.5 h-3.5 w-3.5 animate-pulse text-destructive" strokeWidth={2} />
              {t("stopRecording")}
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={voice.start}>
              <Mic className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />
              {t("recordAVoiceMessage")}
            </Button>
          )}
        </div>
      </div>
      {voice.error ? <p className="text-xs text-destructive">{t(voice.error)}</p> : null}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Photographs and recordings are stored privately, with the rest of this care space. A caregiver reads your story
        before it appears anywhere.
      </p>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <Button type="submit" className="w-full rounded-full" disabled={working}>
        <Send className="mr-2 h-4 w-4" strokeWidth={1.9} />
        {uploading ? "Uploading…" : busy ? "Sending…" : "Send for review"}
      </Button>
    </form>
  );
}
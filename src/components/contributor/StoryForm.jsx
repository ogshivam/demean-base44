import { useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Music4, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { base44 } from "@/api/base44Client";
import { useLanguage } from "@/lib/language";

/**
 * A relative's story. Photographs and recordings are uploaded privately and only
 * the file reference travels to the server; a caregiver reads the story before
 * anything is shown to the patient.
 */
export default function StoryForm({ onSubmit, busy = false }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ title: "", body: "", memory_date: "", people: "", place: "" });
  const [photos, setPhotos] = useState([]);
  const [audio, setAudio] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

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
      });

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

        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground hover:border-primary/50">
          <Music4 className="h-4 w-4" strokeWidth={1.8} />
          <span className="min-w-0 flex-1 truncate">{audio ? audio.name : "Add a voice recording"}</span>
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(event) => setAudio(event.target.files?.[0] || null)}
          />
        </label>
      </div>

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
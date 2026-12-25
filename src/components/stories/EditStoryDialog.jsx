import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/language";

/**
 * A caregiver may tidy a relative's story before publishing it. What they save
 * here is exactly what the patient sees — nothing is added on their behalf.
 */
export default function EditStoryDialog({ story, open, onOpenChange, onApprove, busy }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ title: "", body: "", memory_date: "", people: "", place: "" });

  useEffect(() => {
    if (!story) return;
    setForm({
      title: story.title || "",
      body: story.body || "",
      memory_date: story.memory_date || "",
      people: (story.people || []).join(", "),
      place: story.place || "",
    });
  }, [story]);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display">{t("editBeforePublishing")}</DialogTitle>
          <DialogDescription>
            {t("keepTheRelativeSOwnWords")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-story-title">{t("storyTitleLabel")}</Label>
            <Input id="edit-story-title" value={form.title} onChange={set("title")} maxLength={120} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-story-body">{t("story")}</Label>
            <Textarea id="edit-story-body" value={form.body} onChange={set("body")} rows={8} maxLength={6000} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-story-date">{t("columnWhen")}</Label>
              <Input id="edit-story-date" type="date" value={form.memory_date} onChange={set("memory_date")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-story-place">{t("where")}</Label>
              <Input id="edit-story-place" value={form.place} onChange={set("place")} maxLength={120} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-story-people">{t("caregiverPeople")}</Label>
            <Input id="edit-story-people" value={form.people} onChange={set("people")} maxLength={300} />
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button
            className="rounded-full"
            disabled={busy}
            onClick={() =>
              onApprove(story, {
                title: form.title.trim(),
                body: form.body.trim(),
                memory_date: form.memory_date,
                place: form.place.trim(),
                people: form.people
                  .split(",")
                  .map((person) => person.trim())
                  .filter(Boolean),
              })
            }
          >
            {busy ? "Publishing…" : t("approvePublish")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
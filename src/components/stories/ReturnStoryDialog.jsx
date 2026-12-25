import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/language";

const COPY = {
  return: {
    title: "returnThisStory",
    description:
      "theyWillSeeYourNoteAnd",
    label: "yourNote",
    placeholder: "thisIsLovelyCouldYouAdd",
    confirm: "returnWithThisNote",
  },
  reject: {
    title: "rejectThisStory",
    description: "itWillBeClosedWithoutBeing",
    label: "whyIsItNotBeingTaken",
    placeholder: "This isn't one we can verify, so we won't publish it.",
    confirm: "rejectThisStory",
  },
};

/** A short, kind note is required for both returning and rejecting. */
export default function ReturnStoryDialog({ story, action = "return", open, onOpenChange, onConfirm, busy }) {
  const { t } = useLanguage();
  const copy = COPY[action] || COPY.return;
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setNote("");
      setError("");
    }
  }, [open, story?.id, action]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">{t(copy.title)}</DialogTitle>
          <DialogDescription>{t(copy.description)}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="review-note">{t(copy.label)}</Label>
          <Textarea
            id="review-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder={t(copy.placeholder)}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button
            variant={action === "reject" ? "destructive" : "default"}
            className="rounded-full"
            disabled={busy}
            onClick={() => {
              if (!note.trim()) {
                setError(t("pleaseAddAShortNoteFirst"));
                return;
              }
              onConfirm(story, note.trim());
            }}
          >
            {busy ? t("saving") : t(copy.confirm)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
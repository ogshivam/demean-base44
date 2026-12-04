import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const COPY = {
  return: {
    title: "Return this story",
    description:
      "They will see your note and can share the story again. Say what would help — a date, a name, a clearer beginning.",
    label: "Your note",
    placeholder: "This is lovely — could you add roughly which year this was, and who the little girl is?",
    confirm: "Return with this note",
  },
  reject: {
    title: "Reject this story",
    description: "It will be closed without being published. Your note explains why, and the record of it stays.",
    label: "Why is it not being taken forward?",
    placeholder: "This isn't one we can verify, so we won't publish it.",
    confirm: "Reject this story",
  },
};

/** A short, kind note is required for both returning and rejecting. */
export default function ReturnStoryDialog({ story, action = "return", open, onOpenChange, onConfirm, busy }) {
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
          <DialogTitle className="font-display">{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="review-note">{copy.label}</Label>
          <Textarea
            id="review-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder={copy.placeholder}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={action === "reject" ? "destructive" : "default"}
            className="rounded-full"
            disabled={busy}
            onClick={() => {
              if (!note.trim()) {
                setError("Please add a short note first.");
                return;
              }
              onConfirm(story, note.trim());
            }}
          >
            {busy ? "Saving…" : copy.confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
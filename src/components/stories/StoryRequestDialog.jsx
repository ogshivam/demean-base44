import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const blank = { title: "", note: "", kind: "story", target_member_id: "" };
const KIND_LABEL = { story: "A story", photograph: "A photograph", voice_message: "A voice message" };

/** Asking one specific relative for a particular story, photograph or voice message. */
export default function StoryRequestDialog({ open, onOpenChange, members = [], busy = false, onSubmit }) {
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm({ ...blank, target_member_id: members[0]?.id || "" });
  }, [open, members]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    if (!form.title.trim()) return setError("Say what you'd love to have.");
    if (!form.target_member_id) return setError("Choose who to ask.");
    setError("");
    await onSubmit({ ...form, title: form.title.trim(), note: form.note.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Ask for a story</DialogTitle>
          <DialogDescription className="leading-relaxed">
            They will see this as a request on their own page. Nothing they send reaches the patient until you review it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="req-title">What would you love to have?</Label>
            <Input
              id="req-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder="The story about the fishing trip"
              maxLength={140}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>From whom</Label>
              <Select value={form.target_member_id} onValueChange={set("target_member_id")}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a family member" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>What kind</Label>
              <Select value={form.kind} onValueChange={set("kind")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="req-note">A note (optional)</Label>
            <Textarea id="req-note" value={form.note} onChange={(event) => set("note")(event.target.value)} maxLength={400} rows={3} />
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button className="rounded-full px-6" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Send the ask
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

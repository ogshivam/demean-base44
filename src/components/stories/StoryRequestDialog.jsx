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
import { useLanguage } from "@/lib/language";

const blank = { title: "", note: "", kind: "story", target_member_id: "" };
// Locale key names, not English: rendered with t() at the point of use.
const KIND_LABEL = { story: "aStory", photograph: "aPhotograph", voice_message: "aVoiceMessage" };

/** Asking one specific relative for a particular story, photograph or voice message. */
export default function StoryRequestDialog({ open, onOpenChange, members = [], busy = false, onSubmit }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm({ ...blank, target_member_id: members[0]?.id || "" });
  }, [open, members]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    if (!form.title.trim()) return setError(t("sayWhatYoudLoveToHave"));
    if (!form.target_member_id) return setError(t("chooseWhoToAsk"));
    setError("");
    await onSubmit({ ...form, title: form.title.trim(), note: form.note.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{t("askForAStory")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("storyRequestReviewedFirst")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="req-title">{t("whatWouldYouLoveToHave")}</Label>
            <Input
              id="req-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder={t("storyRequestExample")}
              maxLength={140}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("fromWhom")}</Label>
              <Select value={form.target_member_id} onValueChange={set("target_member_id")}>
                <SelectTrigger>
                  <SelectValue placeholder={t("chooseAFamilyMember")} />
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
              <Label>{t("whatKind")}</Label>
              <Select value={form.kind} onValueChange={set("kind")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {t(label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="req-note">{t("aNoteOptional")}</Label>
            <Textarea id="req-note" value={form.note} onChange={(event) => set("note")(event.target.value)} maxLength={400} rows={3} />
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("cancel")}
          </Button>
          <Button className="rounded-full px-6" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {t("sendTheAsk")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

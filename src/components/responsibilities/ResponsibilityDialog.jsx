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

const blank = { title: "", detail: "", due_date: "", assigned_member_id: "" };

/** Asking a named family member for help with something. */
export default function ResponsibilityDialog({ open, onOpenChange, members = [], busy = false, onSubmit }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm({ ...blank, assigned_member_id: members[0]?.id || "" });
  }, [open, members]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    if (!form.title.trim()) return setError(t("sayWhatYouNeedHelpWith"));
    if (!form.assigned_member_id) return setError(t("chooseWhoToAsk"));
    setError("");
    await onSubmit({
      title: form.title.trim(),
      detail: form.detail.trim(),
      due_date: form.due_date,
      assigned_member_id: form.assigned_member_id,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{t("askHelp")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("theyCanAcceptOrDecline")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="resp-title">{t("whatIsItFor")}</Label>
            <Input
              id="resp-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder={t("askExamplePrescription")}
              maxLength={140}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="resp-detail">{t("aNoteOptional")}</Label>
            <Textarea
              id="resp-detail"
              value={form.detail}
              onChange={(event) => set("detail")(event.target.value)}
              maxLength={600}
              rows={3}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("whoToAsk")}</Label>
              <Select value={form.assigned_member_id} onValueChange={set("assigned_member_id")}>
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
              <Label htmlFor="resp-due">{t("byOptional")}</Label>
              <Input id="resp-due" type="date" value={form.due_date} onChange={(event) => set("due_date")(event.target.value)} />
            </div>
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

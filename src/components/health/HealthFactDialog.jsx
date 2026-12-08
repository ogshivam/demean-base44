import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveHealthFact } from "@/lib/fns/health";
import { useLanguage } from "@/lib/language";

const KINDS = [
  { value: "condition", label: "A condition" },
  { value: "allergy", label: "An allergy" },
  { value: "medicine", label: "A medicine" },
  { value: "care_note", label: "A care note" },
  { value: "clinician", label: "A doctor or clinic" },
  { value: "other", label: "Something else" },
];

const blank = { kind: "condition", title: "", detail: "", phone: "", patient_visible: true };

export default function HealthFactDialog({ open, onOpenChange, fact, onSaved }) {
  const { t } = useLanguage();
  const save = useServerFn(saveHealthFact);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      fact
        ? {
            kind: fact.kind || "condition",
            title: fact.title || "",
            detail: fact.detail || "",
            phone: fact.phone || "",
            patient_visible: fact.patient_visible !== false,
          }
        : blank,
    );
  }, [open, fact]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save({
        data: {
          id: fact?.id,
          kind: form.kind,
          title: form.title.trim(),
          detail: form.detail.trim(),
          phone: form.phone.trim(),
          patient_visible: form.patient_visible,
          position: fact?.position ?? 0,
        },
      });
      onSaved();
      onOpenChange(false);
    } catch (problem) {
      setError(problem?.message || "That could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{fact ? "Edit this note" : "Add a health note"}</DialogTitle>
          <DialogDescription>
            Record only what the family knows and has confirmed. This is a note, not medical advice, and no one
            in Demean diagnoses anything from it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>{t("whatKindOfNote")}</Label>
            <Select value={form.kind} onValueChange={set("kind")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="fact-title">{t("inAFewWords")}</Label>
            <Input
              id="fact-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder={t("allergicToPenicillin")}
              maxLength={90}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="fact-detail">{t("theDetailIfItHelps")}</Label>
            <Textarea
              id="fact-detail"
              value={form.detail}
              onChange={(event) => set("detail")(event.target.value)}
              rows={2}
              maxLength={200}
              placeholder={t("metforminMgAfterBreakfast")}
            />
          </div>

          {form.kind === "clinician" ? (
            <div className="space-y-2">
              <Label htmlFor="fact-phone">{t("phoneNumber")}</Label>
              <Input
                id="fact-phone"
                type="tel"
                value={form.phone}
                onChange={(event) => set("phone")(event.target.value)}
                maxLength={32}
                placeholder="+91 98765 43210"
              />
            </div>
          ) : null}

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
            <div className="min-w-0">
              <Label htmlFor="fact-visible" className="text-sm font-medium">
                {t("showThisToThePatient")}
              </Label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When off, the note stays with the care team and is never shown on their screen or spoken in a
                conversation.
              </p>
            </div>
            <Switch id="fact-visible" checked={form.patient_visible} onCheckedChange={set("patient_visible")} />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !form.title.trim()}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
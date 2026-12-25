import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveContact } from "@/lib/fns/contacts";
import { useLanguage } from "@/lib/language";

const AUTHORITIES = [
  { value: "family", label: "navGroupFamily" },
  { value: "friend", label: "friend" },
  { value: "clinician", label: "kindClinician" },
  { value: "emergency", label: "emergencyNumber" },
  { value: "other", label: "someoneElse" },
];

const blank = { name: "", relation: "", phone: "", authority: "family", note: "", patient_visible: true };

export default function ContactDialog({ open, onOpenChange, contact, onSaved }) {
  const { t } = useLanguage();
  const save = useServerFn(saveContact);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      contact
        ? {
            name: contact.name || "",
            relation: contact.relation || "",
            phone: contact.phone || "",
            authority: contact.authority || "family",
            note: contact.note || "",
            patient_visible: contact.patient_visible !== false,
          }
        : blank,
    );
  }, [open, contact]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save({
        data: {
          id: contact?.id,
          name: form.name.trim(),
          relation: form.relation.trim(),
          phone: form.phone.trim(),
          authority: form.authority,
          note: form.note.trim(),
          patient_visible: form.patient_visible,
          position: contact?.position ?? 0,
        },
      });
      onSaved();
      onOpenChange(false);
    } catch (problem) {
      setError(problem?.message || t("saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? t("editThisContact") : t("addATrustedContact")}</DialogTitle>
          <DialogDescription>
            {t("onlyAPhoneNumberTheCare")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="contact-name">{t("name")}</Label>
            <Input
              id="contact-name"
              value={form.name}
              onChange={(event) => set("name")(event.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="contact-relation">{t("whoTheyAre")}</Label>
              <Input
                id="contact-relation"
                value={form.relation}
                onChange={(event) => set("relation")(event.target.value)}
                placeholder={t("daughter")}
                maxLength={40}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-phone">{t("phoneNumber")}</Label>
              <Input
                id="contact-phone"
                type="tel"
                value={form.phone}
                onChange={(event) => set("phone")(event.target.value)}
                placeholder="+91 98765 43210"
                maxLength={32}
                required
              />
              {!form.phone.trim() ? (
                <button
                  type="button"
                  onClick={() => set("phone")("+91 ")}
                  className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  {t("phoneStartHint")}
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("whatKindOfContact")}</Label>
            <Select value={form.authority} onValueChange={set("authority")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUTHORITIES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {t(item.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="contact-note">{t("whatToSayIfItHelps")}</Label>
            <Textarea
              id="contact-note"
              value={form.note}
              onChange={(event) => set("note")(event.target.value)}
              rows={2}
              maxLength={160}
              placeholder={t("callMeeraIfYouFeelUnsteady")}
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
            <div className="min-w-0">
              <Label htmlFor="contact-visible" className="text-sm font-medium">
                {t("showThisToThePatient")}
              </Label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t("whenOffTheNumberStaysWith")}
              </p>
            </div>
            <Switch
              id="contact-visible"
              checked={form.patient_visible}
              onCheckedChange={set("patient_visible")}
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={saving || !form.name.trim() || !form.phone.trim()}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
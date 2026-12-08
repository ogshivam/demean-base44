import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveCareAddress } from "@/lib/fns/care-profile";
import { useLanguage } from "@/lib/language";

const blank = { label: "", address: "", patient_visible: true };

/** One other useful address — the clinic, a day centre, a son's home. */
export default function AddressDialog({ open, onOpenChange, address, onSaved }) {
  const { t } = useLanguage();
  const save = useServerFn(saveCareAddress);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      address
        ? { label: address.label || "", address: address.address || "", patient_visible: address.patient_visible !== false }
        : blank,
    );
  }, [open, address]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save({
        data: {
          id: address?.id,
          label: form.label.trim(),
          address: form.address.trim(),
          patient_visible: form.patient_visible,
          position: address?.position ?? 0,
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
          <DialogTitle>{address ? "Edit this address" : "Add another address"}</DialogTitle>
          <DialogDescription>
            {t("aPlaceThePersonMayNeed")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="address-label">{t("whatIsThisPlace")}</Label>
            <Input
              id="address-label"
              value={form.label}
              onChange={(event) => set("label")(event.target.value)}
              placeholder={t("theClinic")}
              maxLength={60}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address-value">{t("theAddress")}</Label>
            <Textarea
              id="address-value"
              value={form.address}
              onChange={(event) => set("address")(event.target.value)}
              rows={3}
              maxLength={240}
              placeholder={t("drKulkarniSClinicFcRoad")}
              required
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
            <div className="min-w-0">
              <Label htmlFor="address-visible" className="text-sm font-medium">
                {t("showThisToThePatient")}
              </Label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When off, the address stays with the care team and is never shown on their screen or spoken in a
                conversation.
              </p>
            </div>
            <Switch id="address-visible" checked={form.patient_visible} onCheckedChange={set("patient_visible")} />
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
            <Button type="submit" disabled={saving || !form.label.trim() || !form.address.trim()}>
              {saving ? "Saving…" : "Save and confirm"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
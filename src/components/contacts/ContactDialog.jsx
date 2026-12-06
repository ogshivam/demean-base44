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

const AUTHORITIES = [
  { value: "family", label: "Family" },
  { value: "friend", label: "Friend" },
  { value: "clinician", label: "Doctor or clinic" },
  { value: "emergency", label: "Emergency number" },
  { value: "other", label: "Someone else" },
];

const blank = { name: "", relation: "", phone: "", authority: "family", note: "", patient_visible: true };

export default function ContactDialog({ open, onOpenChange, contact, onSaved }) {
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
      setError(problem?.message || "That could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? "Edit this contact" : "Add a trusted contact"}</DialogTitle>
          <DialogDescription>
            Only a phone number the care team has checked should go here. The patient can call it from their own screen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="contact-name">Name</Label>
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
              <Label htmlFor="contact-relation">Who they are</Label>
              <Input
                id="contact-relation"
                value={form.relation}
                onChange={(event) => set("relation")(event.target.value)}
                placeholder="Daughter"
                maxLength={40}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-phone">Phone number</Label>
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
                  Start with +91
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label>What kind of contact</Label>
            <Select value={form.authority} onValueChange={set("authority")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUTHORITIES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="contact-note">What to say, if it helps</Label>
            <Textarea
              id="contact-note"
              value={form.note}
              onChange={(event) => set("note")(event.target.value)}
              rows={2}
              maxLength={160}
              placeholder="Call Meera if you feel unsteady."
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
            <div className="min-w-0">
              <Label htmlFor="contact-visible" className="text-sm font-medium">
                Show this to the patient
              </Label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When off, the number stays with the care team and never appears on their screen or in a conversation.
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
              Cancel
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
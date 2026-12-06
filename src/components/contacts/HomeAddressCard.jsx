import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveHomeAddress } from "@/lib/fns/contacts";
import { formatDateTime } from "@/lib/datetime";

/**
 * The home address, with the moment it was last checked. Saving is the review:
 * an address only reaches the patient once a caregiver has confirmed it.
 */
export default function HomeAddressCard({ address, reviewedAt, reviewedByName, onSaved, canEdit }) {
  const save = useServerFn(saveHomeAddress);
  const [value, setValue] = useState(address || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setValue(address || "");
  }, [address]);

  const submit = async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await save({ data: { home_address: value.trim() } });
      setSaved(true);
      onSaved();
    } catch (problem) {
      setError(problem?.message || "That could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-primary">
            <MapPin className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg text-foreground">Home address</h2>
            <p className="text-xs text-muted-foreground">
              {reviewedAt
                ? `Last checked ${formatDateTime(reviewedAt)}${reviewedByName ? ` by ${reviewedByName}` : ""}`
                : "Not checked yet — the patient cannot see it until you confirm it"}
            </p>
          </div>
        </div>
      </div>

      {canEdit ? (
        <>
          <Textarea
            className="mt-4"
            rows={3}
            maxLength={240}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Flat 4B, Sunrise Apartments, Baner Road, Pune 411045"
            aria-label="Home address"
          />
          <div className="mt-3 flex items-center gap-3">
            <Button onClick={submit} disabled={saving}>
              {saving ? "Saving…" : "Save and confirm"}
            </Button>
            {saved ? <p className="text-sm text-success">Saved. This is now the address the patient sees.</p> : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Only put an address here that the family has confirmed. Clearing it removes it from the patient's screen.
          </p>
        </>
      ) : (
        <p className="mt-4 whitespace-pre-line text-sm text-foreground">{address || "No address saved."}</p>
      )}
    </section>
  );
}
import { Type } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import NotificationPreferences from "@/components/notifications/NotificationPreferences";
import PatientSpaceSwitcher from "@/components/patient/PatientSpaceSwitcher";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { LanguageSelect, useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";
import { usePatientDisplay } from "@/lib/PatientDisplayContext";
import { cn } from "@/lib/utils";

const SIZES = [
  { value: "standard", label: "Standard", preview: "text-lg" },
  { value: "large", label: "Large", preview: "text-xl" },
  { value: "xlarge", label: "Extra large", preview: "text-2xl" },
];

/**
 * The one place the patient changes how the screen looks. It lives in the
 * header of every patient screen, and the choice is remembered on this device.
 */
export default function PatientDisplaySettings({ spaces = [] }) {
  const { textSize, setTextSize, contrast, setContrast } = usePatientDisplay();
  const { language } = useLanguage();
  const tr = (text) => patientText(language, text);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex min-h-[3rem] items-center gap-2 rounded-full border border-border bg-card px-4 text-base font-medium text-foreground transition-colors hover:border-primary/40"
        >
          <Type className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
          {tr("Text size & settings")}
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl leading-tight">{tr("Your settings")}</DialogTitle>
          <DialogDescription className="text-base leading-relaxed">
            {tr("Choose what is easiest to read. It stays this way on every screen.")}
          </DialogDescription>
        </DialogHeader>

        <div role="group" aria-label={tr("Text size")} className="space-y-3">
          {SIZES.map((size) => {
            const selected = textSize === size.value;
            return (
              <button
                key={size.value}
                type="button"
                onClick={() => setTextSize(size.value)}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-[3.75rem] w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left text-lg font-medium text-foreground transition-colors",
                  selected ? "border-primary bg-primary/[0.06]" : "border-border bg-card hover:border-primary/40",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                    selected ? "border-primary" : "border-muted-foreground/50",
                  )}
                >
                  {selected ? <span className="h-3 w-3 rounded-full bg-primary" /> : null}
                </span>
                <span className="flex-1">{tr(size.label)}</span>
                <span className={cn("font-display text-muted-foreground", size.preview)} aria-hidden="true">
                  Aa
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4">
          <div className="min-w-0">
            <Label htmlFor="patient-contrast" className="text-lg font-medium text-foreground">
              {tr("Higher contrast")}
            </Label>
            <p className="mt-1 text-base leading-relaxed text-muted-foreground">{tr("Darker words and stronger outlines.")}</p>
          </div>
          <Switch
            id="patient-contrast"
            aria-label={tr("Higher contrast")}
            checked={contrast}
            onCheckedChange={setContrast}
            className="mt-1 shrink-0"
          />
        </div>

        <div className="rounded-2xl border border-border bg-card px-5 py-4">
          <LanguageSelect />
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4">
          <PatientSpaceSwitcher spaces={spaces} />
          <DialogClose asChild><Link to="/data" className="min-h-11 content-center text-base font-medium text-primary">{tr("Your data")}</Link></DialogClose>
        </div>

        <NotificationPreferences />

        <DialogClose asChild>
          <Button className="min-h-[3.5rem] w-full rounded-2xl text-lg">{tr("Done")}</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

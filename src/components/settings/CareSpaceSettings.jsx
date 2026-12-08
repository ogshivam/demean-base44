import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TIMEZONES } from "@/lib/datetime";
import { updateCareSpace, updatePatientProfile } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";

/** The care space's own details, and the person it belongs to. */
export default function CareSpaceSettings({ membership }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [space, setSpace] = useState({
    name: membership.space.name || "",
    timezone: membership.space.timezone || "UTC",
  });
  const [patient, setPatient] = useState({
    preferred_name: membership.patient?.preferred_name || "",
    full_name: membership.patient?.full_name || "",
    birth_year: membership.patient?.birth_year ? String(membership.patient.birth_year) : "",
    home_town: membership.patient?.home_town || "",
    about: membership.patient?.about || "",
    daily_note: membership.patient?.daily_note || "",
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["today"] });
  };

  const saveSpace = useMutation({
    mutationFn: () => updateCareSpace({ data: { name: space.name.trim(), timezone: space.timezone } }),
    onSuccess: () => {
      refresh();
      toast.success("Care space updated");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const savePatient = useMutation({
    mutationFn: () =>
      updatePatientProfile({
        data: {
          preferred_name: patient.preferred_name.trim(),
          full_name: patient.full_name.trim() || undefined,
          birth_year: patient.birth_year ? Number(patient.birth_year) : undefined,
          home_town: patient.home_town.trim() || undefined,
          about: patient.about.trim() || undefined,
          daily_note: patient.daily_note.trim() || undefined,
        },
      }),
    onSuccess: () => {
      refresh();
      toast.success("Patient details updated");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        className="space-y-4 rounded-3xl border border-border/70 bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!space.name.trim()) return toast.error("Please give this care space a name.");
          saveSpace.mutate();
        }}
      >
        <h2 className="font-display text-xl text-foreground">{t("theCareSpace")}</h2>
        <div className="space-y-2">
          <Label htmlFor="space-name">Name</Label>
          <Input id="space-name" value={space.name} onChange={(event) => setSpace((c) => ({ ...c, name: event.target.value }))} maxLength={80} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="care-space-timezone">Timezone</Label>
          <Select value={space.timezone} onValueChange={(value) => setSpace((c) => ({ ...c, timezone: value }))}>
            <SelectTrigger id="care-space-timezone">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {TIMEZONES.map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {zone.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Reminders and “today” follow this timezone for everyone.</p>
        </div>
        <Button type="submit" className="rounded-full" disabled={saveSpace.isPending}>
          {saveSpace.isPending ? "Saving…" : "Save care space"}
        </Button>
      </form>

      <form
        className="space-y-4 rounded-3xl border border-border/70 bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!patient.preferred_name.trim()) return toast.error("Please add the name they like to be called.");
          savePatient.mutate();
        }}
      >
        <h2 className="font-display text-xl text-foreground">{t("thePerson")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="preferred">Called</Label>
            <Input
              id="preferred"
              value={patient.preferred_name}
              onChange={(event) => setPatient((c) => ({ ...c, preferred_name: event.target.value }))}
              maxLength={60}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="birth">{t("yearOfBirth")}</Label>
            <Input
              id="birth"
              inputMode="numeric"
              value={patient.birth_year}
              onChange={(event) => setPatient((c) => ({ ...c, birth_year: event.target.value }))}
              maxLength={4}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="full">{t("fullName")}</Label>
          <Input id="full" value={patient.full_name} onChange={(event) => setPatient((c) => ({ ...c, full_name: event.target.value }))} maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="town">{t("whereIsHome")}</Label>
          <Input id="town" value={patient.home_town} onChange={(event) => setPatient((c) => ({ ...c, home_town: event.target.value }))} maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="about">{t("aLittleAboutThem")}</Label>
          <Textarea
            id="about"
            rows={3}
            value={patient.about}
            onChange={(event) => setPatient((c) => ({ ...c, about: event.target.value }))}
            maxLength={2000}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="note">{t("aLineForToday")}</Label>
          <Input
            id="note"
            value={patient.daily_note}
            onChange={(event) => setPatient((c) => ({ ...c, daily_note: event.target.value }))}
            placeholder={t("yourDaughterSarahIsVisitingAt")}
            maxLength={400}
          />
          <p className="text-xs text-muted-foreground">{t("shownUnderTheGreetingOnThe")}</p>
        </div>
        <Button type="submit" className="rounded-full" disabled={savePatient.isPending}>
          {savePatient.isPending ? "Saving…" : "Save details"}
        </Button>
      </form>
    </div>
  );
}
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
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
import { base44 } from "@/api/base44Client";
import { WEEKDAYS } from "@/lib/datetime";
import { listMemories } from "@/lib/fns/memories";
import { saveRoutine } from "@/lib/fns/routines";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const blank = {
  name: "",
  description: "",
  time_of_day: "08:00",
  days_of_week: [],
  steps: [],
  memory_id: "",
  guided: false,
  active: true,
};

/** A routine is a familiar sequence, written the way the family would say it. */
export default function RoutineDialog({ open, onOpenChange, routine = null }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(blank);
  const [stepDraft, setStepDraft] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setStepDraft("");
    setForm(
      routine
        ? {
            name: routine.name || "",
            description: routine.description || "",
            time_of_day: routine.time_of_day || "08:00",
            days_of_week: routine.days_of_week || [],
            steps: routine.steps || [],
            memory_id: routine.memory_id || "",
            guided: routine.guided === true,
            active: routine.active !== false,
          }
        : blank,
    );
  }, [open, routine]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const memories = useQuery({
    queryKey: ["memories", "", ""],
    queryFn: () => listMemories({ data: {} }),
    enabled: open,
    retry: false,
  });

  const toggleDay = (day) =>
    setForm((current) => ({
      ...current,
      days_of_week: current.days_of_week.includes(day)
        ? current.days_of_week.filter((value) => value !== day)
        : [...current.days_of_week, day].sort(),
    }));

  const addStep = () => {
    const label = stepDraft.trim();
    if (!label || form.steps.length >= 12) return;
    setForm((current) => ({ ...current, steps: [...current.steps, label] }));
    setStepDraft("");
  };

  const mutation = useMutation({
    mutationFn: () =>
      saveRoutine({
        data: {
          ...(routine ? { id: routine.id } : {}),
          name: form.name.trim(),
          description: form.description.trim(),
          time_of_day: form.time_of_day,
          days_of_week: form.days_of_week,
          steps: form.steps,
          memory_id: form.memory_id || "",
          guided: form.guided,
          active: form.active,
        },
      }),
    onSuccess: () => {
      // Marketing count only: a new routine, never an edit, and nothing about
      // its steps, its name or who added it.
      if (!routine) base44.analytics.track({ eventName: "routine_created" });
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(routine ? t("routineUpdated") : t("routineAdded"));
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || t("saveError")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{routine ? t("editThisRoutine") : t("addARoutine")}</DialogTitle>
          <DialogDescription>
            {t("theFamiliarShapeOfADay")}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label htmlFor="routine-name">{t("name")}</Label>
            <Input
              id="routine-name"
              value={form.name}
              onChange={(event) => set("name")(event.target.value)}
              placeholder={t("morningRoutine")}
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="routine-description">{t("aShortDescriptionOptional")}</Label>
            <Textarea
              id="routine-description"
              value={form.description}
              onChange={(event) => set("description")(event.target.value)}
              rows={2}
              maxLength={400}
              placeholder={t("teaTheRadioThenAWash")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="routine-time">{t("aroundWhatTime")}</Label>
            <Input
              id="routine-time"
              type="time"
              value={form.time_of_day}
              onChange={(event) => set("time_of_day")(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("whichDays")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day, index) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(index)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-colors",
                    form.days_of_week.includes(index)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground hover:border-primary/50",
                  )}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {form.days_of_week.length ? t("onlyTheseDays") : t("noDaysChosenShownEveryDay")}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="routine-cue">{t("aFamiliarPictureOptional")}</Label>
            <Select
              value={form.memory_id || "none"}
              onValueChange={(value) => set("memory_id")(value === "none" ? "" : value)}
            >
              <SelectTrigger id="routine-cue">
                <SelectValue placeholder={t("noPicture")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("noPicture")}</SelectItem>
                {memories.isError ? (
                  <div role="alert" className="px-2 py-1.5 text-[11px] text-muted-foreground">
                    {t("thePicturesCouldNotBeLoaded")}
                  </div>
                ) : null}
                {(memories.data?.items || []).map((memory) => (
                  <SelectItem key={memory.id} value={memory.id}>
                    {memory.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {t("shownBesideThisRoutineOnToday")}
            </p>
          </div>

          <div className="space-y-2">
            <Label>{t("stepsOptional")}</Label>
            {form.steps.length ? (
              <ul className="space-y-1.5">
                {form.steps.map((step, index) => (
                  <li key={`${step}-${index}`} className="flex items-center gap-2 rounded-xl bg-secondary/60 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{step}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((current) => ({ ...current, steps: current.steps.filter((_, i) => i !== index) }))
                      }
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("removeStep")}
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex gap-2">
              <Input
                value={stepDraft}
                onChange={(event) => setStepDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addStep();
                  }
                }}
                placeholder={t("fillTheKettle")}
                maxLength={120}
              />
              <Button type="button" variant="outline" onClick={addStep} disabled={!stepDraft.trim()}>
                <Plus className="h-4 w-4" strokeWidth={2} />
              </Button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl bg-secondary/60 px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              checked={form.guided}
              onChange={(event) => set("guided")(event.target.checked)}
              className="h-4 w-4"
            />
            {t("guidedModeToggle")}
          </label>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={!form.name.trim() || mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {routine ? "Save" : t("addRoutine")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
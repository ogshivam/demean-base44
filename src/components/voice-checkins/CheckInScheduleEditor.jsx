import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { WEEKDAYS } from "@/lib/datetime";
import { saveCheckInSchedule } from "@/lib/fns/voice-checkins";
import { useLanguage } from "@/lib/language";

/** When check-ins are offered, and when nothing at all should arrive. */
export default function CheckInScheduleEditor({ schedule }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    enabled: schedule.enabled === true,
    time_of_day: schedule.time_of_day || "10:00",
    days_of_week: schedule.days_of_week || [0, 1, 2, 3, 4, 5, 6],
    quiet_start: schedule.quiet_start || "21:00",
    quiet_end: schedule.quiet_end || "07:00",
  });

  const save = useMutation({
    mutationFn: () => saveCheckInSchedule({ data: form }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["voice-checkin-setup"] });
      toast.success("Check-in schedule saved");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const toggleDay = (day) =>
    setForm((current) => ({
      ...current,
      days_of_week: current.days_of_week.includes(day)
        ? current.days_of_week.filter((item) => item !== day)
        : [...current.days_of_week, day].sort(),
    }));

  return (
    <section className="rounded-3xl border border-border bg-card px-5 py-5">
      <p className="font-display text-xl text-foreground">{t("whenTheChatIsOffered")}</p>
      <p className="mt-1 text-base leading-relaxed text-muted-foreground">
        Nothing is ever forced: the person can always choose "Not today", and their own opt-out always wins.
      </p>

      <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-secondary/50 px-4 py-3">
        <div>
          <p className="text-base font-medium text-foreground">{t("offerADailyChat")}</p>
          <p className="text-sm text-muted-foreground">{t("aQuietPromptAtTheTime")}</p>
        </div>
        <Switch
          checked={form.enabled}
          onCheckedChange={(checked) => setForm((current) => ({ ...current, enabled: checked }))}
          aria-label={t("offerADailyChat")}
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="checkin-time">At</Label>
          <Input
            id="checkin-time"
            type="time"
            value={form.time_of_day}
            onChange={(event) => setForm((current) => ({ ...current, time_of_day: event.target.value }))}
            className="min-h-[2.75rem] text-base"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="checkin-quiet-start">{t("quietFrom")}</Label>
          <Input
            id="checkin-quiet-start"
            type="time"
            value={form.quiet_start}
            onChange={(event) => setForm((current) => ({ ...current, quiet_start: event.target.value }))}
            className="min-h-[2.75rem] text-base"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="checkin-quiet-end">{t("quietUntil")}</Label>
          <Input
            id="checkin-quiet-end"
            type="time"
            value={form.quiet_end}
            onChange={(event) => setForm((current) => ({ ...current, quiet_end: event.target.value }))}
            className="min-h-[2.75rem] text-base"
          />
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-muted-foreground">Days</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEEKDAYS.map((label, day) => (
            <button
              key={label}
              type="button"
              onClick={() => toggleDay(day)}
              aria-pressed={form.days_of_week.includes(day)}
              className={`min-h-[2.75rem] rounded-full border px-4 text-sm font-medium transition-colors ${
                form.days_of_week.includes(day)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <Button className="mt-4 min-h-[3rem] rounded-2xl px-6 text-base font-semibold" onClick={() => save.mutate()} disabled={save.isPending}>
        {save.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
        Save schedule
      </Button>
    </section>
  );
}
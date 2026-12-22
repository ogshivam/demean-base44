import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { WEEKDAYS } from "@/lib/datetime";
import { saveReminder } from "@/lib/fns/reminders";
import { useLanguage } from "@/lib/language";

const blank = {
  title: "",
  note: "",
  time_of_day: "08:00",
  recurrence: "daily",
  weekday: 1,
  month_day: 1,
  interval_unit: "weeks",
  interval_count: 2,
  date: "",
  end_date: "",
  priority: "normal",
  requires_ack: true,
  active: true,
};

/** Creating or changing one reminder. Times follow the care space's timezone. */
export default function ReminderDialog({ open, onOpenChange, reminder = null, defaults = null }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      reminder
        ? {
            title: reminder.title || "",
            note: reminder.note || "",
            time_of_day: reminder.time_of_day || "08:00",
            recurrence: reminder.recurrence || "daily",
            weekday: reminder.weekday ?? 1,
            month_day: reminder.month_day || 1,
            interval_unit: reminder.interval_unit || "weeks",
            interval_count: reminder.interval_count || 2,
            date: reminder.date || "",
            end_date: reminder.end_date || "",
            priority: reminder.priority || "normal",
            requires_ack: reminder.requires_ack !== false,
            active: reminder.active !== false,
          }
        : { ...blank, ...(defaults || {}) },
    );
  }, [open, reminder, defaults]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const mutation = useMutation({
    mutationFn: () =>
      saveReminder({
        data: {
          ...(reminder ? { id: reminder.id } : {}),
          title: form.title.trim(),
          note: form.note.trim(),
          time_of_day: form.time_of_day,
          recurrence: form.recurrence,
          weekday: Number(form.weekday),
          month_day: Number(form.month_day),
          interval_unit: form.interval_unit,
          interval_count: Number(form.interval_count),
          date: form.date,
          priority: form.priority,
          requires_ack: form.requires_ack,
          active: form.active,
          ...(!reminder && defaults?.source_priority_id ? { source_priority_id: defaults.source_priority_id } : {}),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      // The priority board shows the link on its own card once this lands.
      queryClient.invalidateQueries({ queryKey: ["priority"] });
      toast.success(reminder ? "Reminder updated" : "Reminder added");
      onOpenChange(false);
    },
    onError: (mutationError) => setError(mutationError?.message || "That could not be saved."),
  });

  const submit = () => {
    if (!form.title.trim()) return setError("Please give this reminder a name.");
    if (form.recurrence === "once" && !form.date) return setError("Choose the date for this one-off reminder.");
    if (form.recurrence === "custom" && !form.date) return setError("Choose the date it should start from.");
    if (form.recurrence !== "once" && form.end_date && form.date && form.end_date < form.date) {
      return setError("The last day cannot come before the day it starts.");
    }
    setError("");
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{reminder ? "Edit reminder" : "New reminder"}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("aReminderShowsOnTheToday")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="reminder-title">{t("whatIsItFor")}</Label>
            <Input
              id="reminder-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder={t("morningTablets")}
              maxLength={120}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="reminder-note">{t("aGentleNoteOptional")}</Label>
            <Input
              id="reminder-note"
              value={form.note}
              onChange={(event) => set("note")(event.target.value)}
              placeholder={t("afterBreakfastWithWater")}
              maxLength={500}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="reminder-time">Time</Label>
              <Input
                id="reminder-time"
                type="time"
                value={form.time_of_day}
                onChange={(event) => set("time_of_day")(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("howOften")}</Label>
              <Select value={form.recurrence} onValueChange={set("recurrence")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">{t("everyDay")}</SelectItem>
                  <SelectItem value="weekly">{t("onceAWeek")}</SelectItem>
                  <SelectItem value="monthly">{t("onceAMonth")}</SelectItem>
                  <SelectItem value="custom">{t("atMyOwnInterval")}</SelectItem>
                  <SelectItem value="once">{t("justOnce")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {form.recurrence === "weekly" ? (
            <div className="space-y-2">
              <Label>{t("whichDay")}</Label>
              <Select value={String(form.weekday)} onValueChange={(value) => set("weekday")(Number(value))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAYS.map((day, index) => (
                    <SelectItem key={day} value={String(index)}>
                      {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {form.recurrence === "monthly" ? (
            <div className="space-y-2">
              <Label htmlFor="reminder-month-day">{t("whichDayOfTheMonth")}</Label>
              <Input
                id="reminder-month-day"
                type="number"
                min={1}
                max={31}
                value={form.month_day}
                onChange={(event) => set("month_day")(Number(event.target.value))}
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("inAShorterMonthTheSt")}
              </p>
            </div>
          ) : null}

          {form.recurrence === "custom" ? (
            <div className="space-y-2">
              <Label>{t("howOften")}</Label>
              <div className="grid grid-cols-[6rem_1fr] gap-3">
                <Input
                  type="number"
                  min={1}
                  max={365}
                  aria-label={t("howMany")}
                  value={form.interval_count}
                  onChange={(event) => set("interval_count")(Number(event.target.value))}
                />
                <Select value={form.interval_unit} onValueChange={set("interval_unit")}>
                  <SelectTrigger aria-label={t("daysWeeksOrMonthsApart")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="days">days apart</SelectItem>
                    <SelectItem value="weeks">weeks apart</SelectItem>
                    <SelectItem value="months">months apart</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Counted from the starting date — every second Sunday is two weeks from a Sunday.
              </p>
            </div>
          ) : null}

          {form.recurrence === "once" || form.recurrence === "custom" ? (
            <div className="space-y-2">
              <Label htmlFor="reminder-date">{form.recurrence === "once" ? "Date" : "Starting from"}</Label>
              <Input id="reminder-date" type="date" value={form.date} onChange={(event) => set("date")(event.target.value)} />
            </div>
          ) : null}

          {form.recurrence === "once" ? null : (
            <div className="space-y-2">
              <Label htmlFor="reminder-end-date">{t("lastDayOptional")}</Label>
              <Input
                id="reminder-end-date"
                type="date"
                min={form.date || undefined}
                value={form.end_date}
                onChange={(event) => set("end_date")(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {form.end_date
                  ? `This reminder stops after ${form.end_date}.`
                  : "Leave this empty and the reminder keeps going. Set it for a course of medicine that ends."}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>Priority</Label>
            <Select value={form.priority} onValueChange={set("priority")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Gentle</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="high">Important</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">{t("askToConfirmWhenDone")}</p>
              <p className="text-xs text-muted-foreground">Shows a large “I’ve done this” button.</p>
            </div>
            <Switch checked={form.requires_ack} onCheckedChange={set("requires_ack")} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Active</p>
              <p className="text-xs text-muted-foreground">{t("pausedRemindersStaySavedButAre")}</p>
            </div>
            <Switch checked={form.active} onCheckedChange={set("active")} />
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button className="rounded-full px-6" onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {reminder ? "Save changes" : "Add reminder"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

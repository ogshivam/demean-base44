import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import { getNotificationPreferences, saveNotificationPreferences } from "@/lib/fns/notifications";

/** What this person hears about, and when non-reminder notifications are quiet. */
export default function NotificationPreferences({ className = "" }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: () => getNotificationPreferences(),
  });

  const [form, setForm] = useState({ enabled: true, types: [], quiet_start: "21:00", quiet_end: "07:00" });

  useEffect(() => {
    if (!data) return;
    setForm({
      enabled: data.enabled !== false,
      types: data.types || [],
      quiet_start: data.quiet_start || "21:00",
      quiet_end: data.quiet_end || "07:00",
    });
  }, [data]);

  const save = useMutation({
    mutationFn: () => saveNotificationPreferences({ data: form }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-preferences"] });
      toast.success("Your notification choices are saved");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const toggleType = (key) =>
    setForm((current) => ({
      ...current,
      types: current.types.includes(key) ? current.types.filter((item) => item !== key) : [...current.types, key],
    }));

  if (isLoading) return null;
  if (isError || !data) return <div role="alert" className="rounded-2xl border border-border p-4 text-base">Notification choices could not be loaded. <Button variant="outline" onClick={() => refetch()}>Try again</Button></div>;

  return (
    <section className={`rounded-3xl border border-border bg-card px-5 py-5 ${className}`}>
      <p className="flex items-center gap-3 text-lg font-semibold text-foreground">
        <BellRing className="h-5 w-5 text-accent" strokeWidth={1.8} aria-hidden="true" />
        What this phone tells me
      </p>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        Notifications only arrive after this phone is set up, and a quiet copy never shows a memory, a name or a message.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">Scheduled reminders can still arrive during quiet hours. Turn off Allow notifications to pause them.</p>

      <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-secondary/50 px-4 py-3">
        <div>
          <p className="text-base font-medium text-foreground">Allow notifications</p>
          <p className="text-sm text-muted-foreground">Turn this off to pause everything, quietly.</p>
        </div>
        <Switch
          checked={form.enabled}
          onCheckedChange={(checked) => setForm((current) => ({ ...current, enabled: checked }))}
          className="min-h-11 min-w-11"
          aria-label="Allow notifications"
        />
      </div>

      <fieldset className="mt-4 space-y-2" disabled={!form.enabled}>
        <legend className="text-sm font-medium text-muted-foreground">What to tell me about</legend>
        {NOTIFICATION_TYPES.map((type) => (
          <label key={type.key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 text-base text-foreground">
            <input
              type="checkbox"
              className="h-6 w-6 shrink-0 rounded border-input"
              checked={form.types.includes(type.key)}
              onChange={() => toggleType(type.key)}
            />
            {type.label}
          </label>
        ))}
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quiet-start">Quiet from</Label>
          <Input
            id="quiet-start"
            type="time"
            value={form.quiet_start}
            onChange={(event) => setForm((current) => ({ ...current, quiet_start: event.target.value }))}
            className="min-h-[2.75rem] text-base"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quiet-end">Quiet until</Label>
          <Input
            id="quiet-end"
            type="time"
            value={form.quiet_end}
            onChange={(event) => setForm((current) => ({ ...current, quiet_end: event.target.value }))}
            className="min-h-[2.75rem] text-base"
          />
        </div>
      </div>

      <Button
        className="mt-4 min-h-[3rem] rounded-2xl px-6 text-base font-semibold"
        onClick={() => save.mutate()}
        disabled={save.isPending}
      >
        {save.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
        Save these choices
      </Button>
    </section>
  );
}

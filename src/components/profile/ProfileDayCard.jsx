import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** The shape of a familiar day, and the hours that should stay quiet. */
export default function ProfileDayCard({ form, set, disabled }) {
  const time = (key) => ({
    type: "time",
    value: form[key] ?? "",
    onChange: (event) => set(key)(event.target.value),
    disabled,
  });

  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-foreground">Their day</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Shared with the patient. The companion uses this to keep its questions and suggestions gentle and well timed.
      </p>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-routine">The usual routine</Label>
          <Textarea
            id="profile-routine"
            rows={3}
            maxLength={600}
            placeholder="Tea and the newspaper at seven, a short walk before lunch, rest in the afternoon."
            value={form.preferred_routine ?? ""}
            onChange={(event) => set("preferred_routine")(event.target.value)}
            disabled={disabled}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="profile-wake">Wakes</Label>
            <Input id="profile-wake" {...time("wake_time")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-sleep">Sleeps</Label>
            <Input id="profile-sleep" {...time("sleep_time")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-quiet-start">Quiet from</Label>
            <Input id="profile-quiet-start" {...time("quiet_start")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-quiet-end">Quiet until</Label>
            <Input id="profile-quiet-end" {...time("quiet_end")} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Quiet hours are a guide for the care team. Each person can also pause their own notifications.
        </p>
      </div>
    </section>
  );
}
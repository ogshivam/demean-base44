import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Who they are, how they are named, and how to speak with them. */
export default function ProfileBasicsCard({ form, set, disabled }) {
  const field = (key) => ({
    value: form[key] ?? "",
    onChange: (event) => set(key)(event.target.value),
    disabled,
  });

  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-foreground">The person</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Shown to the patient and used by the companion. Keep names exactly as the family writes them.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-preferred">What they like to be called</Label>
          <Input id="profile-preferred" maxLength={60} placeholder="Margaret" {...field("preferred_name")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-familiar">What the family calls them</Label>
          <Input id="profile-familiar" maxLength={60} placeholder="Nani" {...field("familiar_address")} />
          <p className="text-xs text-muted-foreground">A familiar name the companion may use.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-full">Full name</Label>
          <Input id="profile-full" maxLength={120} placeholder="Margaret Ellis" {...field("full_name")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-pronunciation">How to say the name</Label>
          <Input id="profile-pronunciation" maxLength={80} placeholder="MAR-grit" {...field("pronunciation")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-birth">Year of birth</Label>
          <Input id="profile-birth" inputMode="numeric" maxLength={4} placeholder="1943" {...field("birth_year")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-town">Where is home</Label>
          <Input id="profile-town" maxLength={120} placeholder="Pune" {...field("home_town")} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-languages">Languages they speak</Label>
          <Input id="profile-languages" maxLength={240} placeholder="Marathi, Hindi, English" {...field("languages")} />
          <p className="text-xs text-muted-foreground">Separate with commas. The companion answers in these.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-speak">How to speak with them</Label>
          <Input
            id="profile-speak"
            maxLength={600}
            placeholder="Speak slowly, one question at a time, use her first name."
            {...field("communication_notes")}
          />
        </div>
      </div>
    </section>
  );
}
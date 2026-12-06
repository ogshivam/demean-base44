import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** The story of a life, in the family's own words. */
export default function ProfileBackgroundCard({ form, set, disabled }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-foreground">Their life</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Shared with the patient and read by the companion when they ask about themselves. Keep it to what the family knows.
      </p>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-background">A short background</Label>
          <Textarea
            id="profile-background"
            rows={3}
            maxLength={1200}
            placeholder="Grew up in Kolhapur, taught primary school for thirty years, moved to Pune after retiring."
            value={form.background ?? ""}
            onChange={(event) => set("background")(event.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-people">Important people and relationships</Label>
          <Textarea
            id="profile-people"
            rows={3}
            maxLength={800}
            placeholder="Meera is her elder daughter; Arjun her son in Bengaluru; Sunita her closest friend from school."
            value={form.important_people ?? ""}
            onChange={(event) => set("important_people")(event.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="profile-places">Familiar places</Label>
            <Input
              id="profile-places"
              maxLength={240}
              placeholder="Kolhapur, the temple, the garden"
              value={form.familiar_places ?? ""}
              onChange={(event) => set("familiar_places")(event.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-interests">Interests</Label>
            <Input
              id="profile-interests"
              maxLength={240}
              placeholder="Gardening, bhajans, cooking"
              value={form.interests ?? ""}
              onChange={(event) => set("interests")(event.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-comforting">Comforting topics</Label>
            <Input
              id="profile-comforting"
              maxLength={240}
              placeholder="Her grandchildren, the monsoon"
              value={form.comforting_topics ?? ""}
              onChange={(event) => set("comforting_topics")(event.target.value)}
              disabled={disabled}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Separate these lists with commas.</p>
      </div>
    </section>
  );
}
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Brand from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TIMEZONES } from "@/lib/datetime";
import { createCareSpace } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";

const initial = {
  space_name: "",
  preferred_name: "",
  full_name: "",
  birth_year: "",
  home_town: "",
  about: "",
  timezone: "UTC",
  patient_email: "",
  confirmed_authority: false,
};

/** Creating the first (and only) care space for one person. */
export default function OnboardingForm({ user }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && TIMEZONES.includes(zone)) {
      setForm((current) => (current.timezone === "UTC" ? { ...current, timezone: zone } : current));
    }
  }, []);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const mutation = useMutation({
    mutationFn: () =>
      createCareSpace({
        data: {
          space_name: form.space_name.trim() || `${form.preferred_name.trim()}'s care space`,
          preferred_name: form.preferred_name.trim(),
          full_name: form.full_name.trim() || undefined,
          birth_year: form.birth_year ? Number(form.birth_year) : undefined,
          home_town: form.home_town.trim() || undefined,
          about: form.about.trim() || undefined,
          timezone: form.timezone,
          patient_email: form.patient_email.trim() || undefined,
          confirmed_authority: form.confirmed_authority,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate({ to: "/caregiver/dashboard", replace: true });
    },
    onError: (mutationError) => setError(mutationError?.message || "That could not be saved."),
  });

  const submit = (event) => {
    event.preventDefault();
    if (!form.preferred_name.trim()) return setError("Please add the name this person likes to be called.");
    if (!form.confirmed_authority) return setError("Please confirm you are authorised to create this care space.");
    setError("");
    mutation.mutate();
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto w-full max-w-4xl px-6 py-7">
        <Brand />
      </header>

      <main className="mx-auto w-full max-w-4xl px-6 pb-20">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="max-w-sm">
            <p className="text-[10px] uppercase tracking-[0.26em] text-muted-foreground">{t("firstSteps")}</p>
            <h1 className="mt-5 font-display text-4xl leading-[1.1] text-foreground">
              {t("letSSetUpOneCalm")}
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground">
              A care space holds one person’s memories, routines and the people close to them. You will be its owner,
              and you can invite family whenever you are ready.
            </p>
            <div className="mt-8 space-y-4 text-sm leading-relaxed text-muted-foreground">
              <p className="border-l-2 border-accent/60 pl-4">
                Nothing is shared until you invite someone. Every change is recorded, and you can remove access at any
                time.
              </p>
              <p className="text-xs text-muted-foreground/80">
                Signed in as {user?.email || "your account"}.
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-7 rounded-3xl border border-border/70 bg-card p-6 shadow-lift sm:p-8">
            <div className="space-y-4">
              <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{t("thePersonYouCareFor")}</p>
              <div className="space-y-2">
                <Label htmlFor="preferred_name">{t("whatDoTheyLikeToBe")}</Label>
                <Input
                  id="preferred_name"
                  value={form.preferred_name}
                  onChange={set("preferred_name")}
                  placeholder={t("margaret")}
                  maxLength={60}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="full_name">{t("fullName")}</Label>
                  <Input id="full_name" value={form.full_name} onChange={set("full_name")} placeholder={t("margaretEllis")} maxLength={120} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="birth_year">{t("yearOfBirth")}</Label>
                  <Input
                    id="birth_year"
                    inputMode="numeric"
                    value={form.birth_year}
                    onChange={set("birth_year")}
                    placeholder="1943"
                    maxLength={4}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="home_town">{t("whereIsHome")}</Label>
                <Input id="home_town" value={form.home_town} onChange={set("home_town")} placeholder={t("whitby")} maxLength={120} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="about">{t("aLittleAboutThem")}</Label>
                <Textarea
                  id="about"
                  value={form.about}
                  onChange={set("about")}
                  rows={3}
                  placeholder={t("lovesTheGardenStrongTeaAnd")}
                  maxLength={2000}
                />
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-6">
              <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{t("theCareSpace")}</p>
              <div className="space-y-2">
                <Label htmlFor="space_name">{t("nameOfThisSpace")}</Label>
                <Input
                  id="space_name"
                  value={form.space_name}
                  onChange={set("space_name")}
                  placeholder={t("margaretSCareSpace")}
                  maxLength={80}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("theirTimezone")}</Label>
                <Select value={form.timezone} onValueChange={(value) => setForm((current) => ({ ...current, timezone: value }))}>
                  <SelectTrigger>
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
                <p className="text-xs text-muted-foreground">{t("remindersFollowThisTimezoneNotThe")}</p>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/70 pt-6">
              <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{t("theirSignIn")}</p>
              <div className="space-y-2">
                <Label htmlFor="patient_email">{t("theirEmailOptional")}</Label>
                <Input
                  id="patient_email"
                  type="email"
                  value={form.patient_email}
                  onChange={set("patient_email")}
                  placeholder="margaret@example.com"
                  maxLength={160}
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  We will send them an invitation. Their screen stays simple — they only ever see Today, their memories
                  and their people.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-secondary/60 p-4">
              <Checkbox
                id="authority"
                checked={form.confirmed_authority}
                onCheckedChange={(checked) => setForm((current) => ({ ...current, confirmed_authority: checked === true }))}
                className="mt-0.5"
              />
              <Label htmlFor="authority" className="text-sm font-normal leading-relaxed text-foreground">
                I am authorised to create this care space for this person, and I have their agreement or that of whoever
                speaks for them. I understand this is recorded as a consent record.
              </Label>
            </div>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <Button type="submit" className="h-12 w-full rounded-full text-[15px]" disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create the care space
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
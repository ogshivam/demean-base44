import { useEffect, useRef, useState } from "react";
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
import { LanguageSelect, useLanguage } from "@/lib/language";
import { OFFLINE_PREFIX } from "@/lib/useOfflineCopy";
import { useSignOut } from "@/lib/useSignOut";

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

// What is kept on the device if this form is interrupted. The agreement is
// deliberately not one of them: consent is given by a person looking at the
// sentence, not restored from storage.
const DRAFT_FIELDS = ["space_name", "preferred_name", "full_name", "birth_year", "home_town", "about", "patient_email"];

// Under the shared prefix so signing out sweeps it with every other local
// copy, and keyed by account so a second person on the same device never
// opens the first one's half-written form.
const draftKey = (userId) => `${OFFLINE_PREFIX}onboarding-draft:${userId}`;

function readDraft(userId) {
  if (!userId) return null;
  try {
    const saved = JSON.parse(window.localStorage.getItem(draftKey(userId)) || "null");
    if (!saved || typeof saved !== "object") return null;
    const draft = Object.fromEntries(DRAFT_FIELDS.map((key) => [key, typeof saved[key] === "string" ? saved[key] : ""]));
    return Object.values(draft).some((value) => value.trim()) ? draft : null;
  } catch {
    return null;
  }
}

function writeDraft(userId, form) {
  if (!userId) return;
  try {
    const draft = Object.fromEntries(DRAFT_FIELDS.map((key) => [key, form[key]]));
    if (Object.values(draft).some((value) => value.trim())) window.localStorage.setItem(draftKey(userId), JSON.stringify(draft));
    else window.localStorage.removeItem(draftKey(userId));
  } catch {
    // Storage is optional: a private window still gets a working form.
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Creating the first care space for one person. */
export default function OnboardingForm({ user }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [restored, setRestored] = useState(false);
  const formRef = useRef(null);
  const userId = user?.id;

  // Read in an effect, never during render: the page must match what the
  // server would have produced, and storage only exists in the browser.
  useEffect(() => {
    const draft = readDraft(userId);
    if (draft) {
      setForm((current) => ({ ...current, ...draft }));
      setRestored(true);
    }
  }, [userId]);

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && TIMEZONES.includes(zone)) {
      setForm((current) => (current.timezone === "UTC" ? { ...current, timezone: zone } : current));
    }
  }, []);

  const update = (next) => {
    setForm(next);
    writeDraft(userId, next);
  };
  const set = (key) => (event) => {
    update({ ...form, [key]: event.target.value });
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };

  const mutation = useMutation({
    mutationFn: () =>
      createCareSpace({
        data: {
          space_name: form.space_name.trim() || t("onbDefaultSpaceName", { name: form.preferred_name.trim() }),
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
      writeDraft(userId, initial);
      await queryClient.invalidateQueries();
      navigate({ to: "/caregiver/dashboard", replace: true });
    },
    // What was typed stays on screen and in the draft, so a failed save costs
    // one more press, not the whole form.
    onError: (mutationError) => setErrors({ form: mutationError?.message || t("saveError") }),
  });

  const submit = (event) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const found = {};
    if (!form.preferred_name.trim()) found.preferred_name = t("onbNameRequired");
    const year = form.birth_year.trim();
    if (year && !(/^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= new Date().getFullYear())) found.birth_year = t("onbYearInvalid");
    const email = form.patient_email.trim();
    if (email && !EMAIL.test(email)) found.patient_email = t("onbEmailInvalid");
    if (!form.confirmed_authority) found.authority = t("onbAuthorityRequired");
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      // Take the person to the field that needs them, rather than leaving a
      // message at the bottom of a long form on a phone.
      formRef.current?.querySelector(`#${first}`)?.focus();
      return;
    }
    mutation.mutate();
  };

  const field = (key) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
  });
  const fieldError = (key) =>
    errors[key] ? (
      <p id={`${key}-error`} role="alert" className="text-sm text-destructive">
        {errors[key]}
      </p>
    ) : null;
  const optional = <span className="font-normal text-muted-foreground"> · {t("onbOptional")}</span>;
  const inputClass = "h-12 scroll-mt-24 sm:h-11";

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex w-full max-w-4xl flex-wrap items-end justify-between gap-3 gutter-safe pb-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] sm:[--gutter:1.5rem] sm:pb-7">
        <Brand />
        {/* The first screen a family sees: the language is chosen here, not
            after they have filled in a form they could not comfortably read. */}
        <LanguageSelect />
      </header>

      <main className="mx-auto w-full max-w-4xl gutter-safe pb-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:[--gutter:1.5rem]">
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
          <div className="max-w-prose lg:max-w-sm">
            <p className="text-[10px] uppercase tracking-[0.26em] text-muted-foreground">{t("firstSteps")}</p>
            <h1 className="mt-4 font-display text-[2rem] leading-[1.1] text-foreground sm:mt-5 sm:text-4xl">
              {t("letSSetUpOneCalm")}
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:mt-5">{t("onbIntro")}</p>
            <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-foreground sm:mt-8">
              <p className="border-l-2 border-accent/60 pl-4">{t("onbNothingShared")}</p>
              {user?.email ? (
                <p className="text-xs text-muted-foreground">
                  <span className="break-all">{t("onbSignedInAs", { email: user.email })}</span>{" "}
                  <button type="button" onClick={signOut} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-6">
                    {t("onbWrongAccount")}
                  </button>
                </p>
              ) : null}
            </div>
          </div>

          <form ref={formRef} onSubmit={submit} noValidate className="space-y-7 rounded-3xl border border-border/70 bg-card p-5 shadow-lift sm:p-8">
            {restored ? (
              <p role="status" className="rounded-2xl bg-secondary/60 p-4 text-sm leading-relaxed text-foreground">
                {t("onbDraftRestored")}{" "}
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-6"
                  onClick={() => {
                    update({ ...initial, timezone: form.timezone });
                    setRestored(false);
                    setErrors({});
                  }}
                >
                  {t("startAgain")}
                </button>
              </p>
            ) : null}

            <fieldset className="space-y-4">
              <legend className="text-[10px] uppercase tracking-[0.22em] text-accent">{t("thePersonYouCareFor")}</legend>
              <div className="space-y-2">
                <Label htmlFor="preferred_name">{t("whatDoTheyLikeToBe")}</Label>
                <Input
                  id="preferred_name"
                  className={inputClass}
                  value={form.preferred_name}
                  onChange={set("preferred_name")}
                  placeholder={t("margaret")}
                  maxLength={60}
                  required
                  autoComplete="off"
                  autoCapitalize="words"
                  {...field("preferred_name")}
                />
                {fieldError("preferred_name")}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="full_name">{t("fullName")}{optional}</Label>
                  <Input id="full_name" className={inputClass} value={form.full_name} onChange={set("full_name")} placeholder={t("margaretEllis")} maxLength={120} autoComplete="off" autoCapitalize="words" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="birth_year">{t("yearOfBirth")}{optional}</Label>
                  <Input
                    id="birth_year"
                    className={inputClass}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={form.birth_year}
                    onChange={set("birth_year")}
                    placeholder="1943"
                    maxLength={4}
                    autoComplete="off"
                    {...field("birth_year")}
                  />
                  {fieldError("birth_year")}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="home_town">{t("whereIsHome")}{optional}</Label>
                <Input id="home_town" className={inputClass} value={form.home_town} onChange={set("home_town")} placeholder={t("whitby")} maxLength={120} autoComplete="off" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="about">{t("aLittleAboutThem")}{optional}</Label>
                <Textarea
                  id="about"
                  className="scroll-mt-24 text-base md:text-sm"
                  value={form.about}
                  onChange={set("about")}
                  rows={3}
                  placeholder={t("lovesTheGardenStrongTeaAnd")}
                  maxLength={2000}
                />
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t border-border/70 pt-6">
              <legend className="float-left w-full text-[10px] uppercase tracking-[0.22em] text-accent">{t("theCareSpace")}</legend>
              <div className="clear-both space-y-2 pt-4">
                <Label htmlFor="space_name">{t("nameOfThisSpace")}{optional}</Label>
                <Input
                  id="space_name"
                  className={inputClass}
                  value={form.space_name}
                  onChange={set("space_name")}
                  placeholder={form.preferred_name.trim() ? t("onbDefaultSpaceName", { name: form.preferred_name.trim() }) : t("margaretSCareSpace")}
                  maxLength={80}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label id="timezone-label" htmlFor="timezone">{t("theirTimezone")}</Label>
                <Select value={form.timezone} onValueChange={(value) => update({ ...form, timezone: value })}>
                  <SelectTrigger id="timezone" aria-labelledby="timezone-label" className={inputClass}>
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
            </fieldset>

            <fieldset className="space-y-4 border-t border-border/70 pt-6">
              <legend className="float-left w-full text-[10px] uppercase tracking-[0.22em] text-accent">{t("theirSignIn")}</legend>
              <div className="clear-both space-y-2 pt-4">
                <Label htmlFor="patient_email">{t("theirEmailOptional")}</Label>
                <Input
                  id="patient_email"
                  className={inputClass}
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="off"
                  value={form.patient_email}
                  onChange={set("patient_email")}
                  placeholder="margaret@example.com"
                  maxLength={160}
                  {...field("patient_email")}
                />
                {fieldError("patient_email")}
                <p className="text-xs leading-relaxed text-muted-foreground">{t("onbPatientEmailHelp")}</p>
              </div>
            </fieldset>

            <div className="space-y-2">
              <div className="flex items-start gap-3 rounded-2xl bg-secondary/60 p-4">
                <Checkbox
                  id="authority"
                  checked={form.confirmed_authority}
                  onCheckedChange={(checked) => {
                    setForm((current) => ({ ...current, confirmed_authority: checked === true }));
                    setErrors((current) => ({ ...current, authority: undefined }));
                  }}
                  className="mt-0.5 h-6 w-6 shrink-0"
                  {...field("authority")}
                />
                <Label htmlFor="authority" className="py-0.5 text-sm font-normal leading-relaxed text-foreground">
                  {t("onbAuthority")}
                </Label>
              </div>
              {fieldError("authority")}
            </div>

            {errors.form ? <p role="alert" className="text-sm text-destructive">{errors.form}</p> : null}

            <Button type="submit" className="h-12 w-full rounded-full text-[15px]" disabled={mutation.isPending} aria-busy={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {mutation.isPending ? t("onbCreating") : t("onbCreate")}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}

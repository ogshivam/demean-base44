import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ShieldCheck, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/datetime";
import { listConsent, recordConsent, withdrawConsent } from "@/lib/fns/access";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

const CAPACITY_LABEL = {
  self: "thePersonThemselves",
  family_representative: "familyRepresentative",
  attorney: "lastingPowerOfAttorney",
  other: "kindOther",
};

/** Who agreed to what — and the ability to withdraw it. */
export default function ConsentSection({ patientName }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ subject_name: patientName || "", capacity: "family_representative", scope: "", note: "" });
  const [error, setError] = useState("");

  const { data, isLoading, isError, error: loadFailure, refetch } = useQuery({ queryKey: ["consent"], queryFn: () => listConsent() });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["consent"] });
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  const save = useMutation({
    mutationFn: () =>
      recordConsent({
        data: {
          subject_name: form.subject_name.trim(),
          capacity: form.capacity,
          scope: form.scope.trim(),
          note: form.note.trim() || undefined,
        },
      }),
    onSuccess: () => {
      refresh();
      setForm((current) => ({ ...current, scope: "", note: "" }));
      toast.success(t("consentRecorded"));
    },
    onError: (mutationError) => setError(mutationError?.message || t("couldNotBeRecorded")),
  });

  const withdraw = useMutation({
    mutationFn: (id) => withdrawConsent({ data: { consent_id: id } }),
    onSuccess: () => {
      refresh();
      toast.success(t("consentWithdrawn"));
    },
    onError: (mutationError) => toast.error(mutationError?.message || t("couldNotBeChanged")),
  });

  const submit = (event) => {
    event.preventDefault();
    if (!form.subject_name.trim()) return setError(t("whoseConsentIsThis"));
    if (!form.scope.trim()) return setError(t("pleaseDescribeWhatIsBeingAgreed"));
    setError("");
    save.mutate();
  };

  if (isError) return <QueryError error={loadFailure} retry={refetch} />;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} />
        <div>
          <h2 className="font-display text-xl text-foreground">Consent &amp; sharing</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t("aFamilyRelationshipIsNotLegal")}
          </p>
        </div>
      </div>

      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">{t("loadingConsentRecords")}</p>
      ) : (
        <ul className="mt-5 space-y-3">
          {(data?.records || []).map((record) => (
            <li key={record.id} className="rounded-2xl bg-secondary/50 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">
                  {record.subject_name} · {CAPACITY_LABEL[record.capacity] ? t(CAPACITY_LABEL[record.capacity]) : record.capacity}
                </p>
                <span
                  className={
                    record.granted
                      ? "rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                      : "rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                  }
                >
                  {record.granted ? t("inPlace") : "Withdrawn"}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{record.scope}</p>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {t("recordedByAt", { name: record.consented_by_name || t("aCaregiverLower"), when: formatDateTime(record.recorded_at) })}
                {record.withdrawn_at ? ` · ${t("withdrawnAt", { when: formatDateTime(record.withdrawn_at) })}` : ""}
              </p>
              {record.granted && data?.can_manage ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2 h-7 rounded-full px-2 text-[11px] text-muted-foreground hover:text-destructive"
                  onClick={() => withdraw.mutate(record.id)}
                  disabled={withdraw.isPending}
                >
                  <Undo2 className="mr-1 h-3 w-3" strokeWidth={1.8} />
                  {t("withdraw")}
                </Button>
              ) : null}
            </li>
          ))}
          {!(data?.records || []).length ? (
            <li className="text-sm text-muted-foreground">{t("noConsentHasBeenRecordedYet")}</li>
          ) : null}
        </ul>
      )}

      {data?.can_manage ? (
        <form onSubmit={submit} className="mt-6 space-y-4 border-t border-border/70 pt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="consent-subject">{t("whoseConsent")}</Label>
              <Input
                id="consent-subject"
                value={form.subject_name}
                onChange={(event) => setForm((current) => ({ ...current, subject_name: event.target.value }))}
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("inWhatCapacity")}</Label>
              <Select value={form.capacity} onValueChange={(value) => setForm((current) => ({ ...current, capacity: value }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CAPACITY_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="consent-scope">{t("agreedTo")}</Label>
            <Input
              id="consent-scope"
              value={form.scope}
              onChange={(event) => setForm((current) => ({ ...current, scope: event.target.value }))}
              placeholder={t("keepingMemoriesAndPhotographsInDemean")}
              maxLength={300}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="consent-note">{t("noteOptional")}</Label>
            <Textarea
              id="consent-note"
              rows={2}
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
              maxLength={500}
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" size="sm" className="rounded-full px-4" disabled={save.isPending}>
            <Check className="mr-1.5 h-3.5 w-3.5" strokeWidth={2.2} />
            {save.isPending ? "Recording…" : t("recordConsent")}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, Mail, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import ConsentSection from "@/components/access/ConsentSection";
import PatientLoginCard from "@/components/access/PatientLoginCard";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import CareSpaceSettings from "@/components/settings/CareSpaceSettings";
import CompanionVoiceCard from "@/components/settings/CompanionVoiceCard";
import { Button } from "@/components/ui/button";
import { leaveCareSpace } from "@/lib/fns/access";
import { sendWeeklyFamilyUpdate } from "@/lib/fns/family-update";
import { useSignOut } from "@/lib/useSignOut";
import { useCareSpace } from "@/lib/useCareSpace";
import { LanguageSelect, useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/settings")({
  head: () => ({ meta: [{ title: "Care space — Demean" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const signOut = useSignOut();
  const queryClient = useQueryClient();
  const membership = data?.membership;
  const [updateResults, setUpdateResults] = useState(null);

  const sendUpdate = useMutation({
    mutationFn: () => sendWeeklyFamilyUpdate(),
    onSuccess: (result) => {
      setUpdateResults(result.results);
      const landed = result.results.filter((row) => row.sent).length;
      toast.success(`Sent to ${landed} of ${result.results.length} family member${result.results.length === 1 ? "" : "s"}.`);
    },
    onError: (error) => toast.error(error?.message || "That could not be sent."),
  });

  const leave = useMutation({
    mutationFn: () => leaveCareSpace(),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("You have left this care space");
      signOut();
    },
    onError: (error) => toast.error(error?.message || "That could not be done."),
  });

  if (isLoading || !membership) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  const isOwner = membership.role === "owner";

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("space")}
        description={
          isOwner
            ? "The details that shape what everyone sees — including the name and timezone used on the Today screen."
            : "What this care space contains. Only the owner can change these details."
        }
      />

      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="mb-4 font-display text-xl">{t("personalPreferences")}</h2>
        <LanguageSelect />
      </section>

      <CompanionVoiceCard />

      {isOwner ? (
        <>
          <CareSpaceSettings membership={membership} />
          <PatientLoginCard currentEmail={membership.space.patient_email || ""} />
          <ConsentSection patientName={membership.patient?.preferred_name || ""} />

          <section className="rounded-3xl border border-border bg-card p-6">
            <h2 className="font-display text-xl">{t("weeklyFamilyUpdate")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Sends each family member their own slice of the week — only what their own permissions let
              them see. Someone whose permissions cover nothing new this week is skipped, not told "nothing
              happened".
            </p>
            <Button
              className="mt-4 rounded-full"
              onClick={() => sendUpdate.mutate()}
              disabled={sendUpdate.isPending}
            >
              <Mail className="mr-2 h-4 w-4" strokeWidth={1.8} />
              {sendUpdate.isPending ? t("sending") : t("sendThisWeeksUpdate")}
            </Button>
            {updateResults ? (
              <ul className="mt-4 space-y-1.5 text-sm">
                {updateResults.map((row) => (
                  <li key={row.member_id} className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span className="text-foreground">{row.name}</span>
                    <span>{row.sent ? t("delivered") : row.reason}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </>
      ) : (
        <>
          <div className="rounded-3xl border border-border/70 bg-card p-6">
            <h2 className="font-display text-xl text-foreground">{membership.space.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              For {membership.patient?.preferred_name || "the person you care for"} · {membership.space.timezone}
            </p>
            {membership.patient?.about ? (
              <p className="mt-4 text-sm leading-relaxed text-foreground/90">{membership.patient.about}</p>
            ) : null}
          </div>
          <EmptyState
            icon={ShieldAlert}
            title={t("changingTheseDetailsIsTheOwner")}
            body={t("ifSomethingNeedsUpdatingAskThe")}
          />
          <div className="rounded-3xl border border-border/70 bg-card p-6">
            <h2 className="font-display text-lg text-foreground">{t("leaveThisCareSpace")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              You will lose access immediately. The owner can invite you again later. The memories,
              photographs and reminders in this care space stay where they are — they belong to
              everyone in it.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              If you also want your own name and email removed from this care space, ask for that
              first from <span className="font-medium text-foreground">{t("data")}</span>: once you
              leave, that page is no longer open to you.
            </p>
            <Button
              variant="outline"
              className="mt-4 rounded-full text-destructive"
              onClick={() => leave.mutate()}
              disabled={leave.isPending}
            >
              <LogOut className="mr-2 h-4 w-4" strokeWidth={1.8} />
              Leave
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

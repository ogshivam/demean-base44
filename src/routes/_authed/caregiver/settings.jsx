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
import NotificationPreferences from "@/components/notifications/NotificationPreferences";
import NotificationSetup from "@/components/patient/NotificationSetup";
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
  // One sentence with the page's name styled inside it; each language puts it where it belongs.
  const leaveNote = t("leaveRemoveData", { page: "\u0000" }).split("\u0000");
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
      toast.success(t("sentToFamilyCount", { sent: landed, total: result.results.length }));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeSent")),
  });

  const leave = useMutation({
    mutationFn: () => leaveCareSpace(),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success(t("youHaveLeftThisCareSpace"));
      signOut();
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeDone")),
  });

  if (isLoading || !membership) {
    return <p className="text-sm text-muted-foreground">{t("loadingEllipsis")}</p>;
  }

  const isOwner = membership.role === "owner";

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("space")}
        description={
          isOwner
            ? t("theDetailsThatShapeWhatEveryone")
            : t("whatThisCareSpaceContainsOnly")
        }
      />

      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="mb-4 font-display text-xl">{t("personalPreferences")}</h2>
        <LanguageSelect />
      </section>

      {/* A caregiver's own phone. Help requests and "marked done" notices were
          only ever sent to devices that had been set up, and the only place to
          set one up was the patient's Today screen. */}
      <NotificationSetup />
      <NotificationPreferences />

      <CompanionVoiceCard />

      {isOwner ? (
        <>
          <CareSpaceSettings membership={membership} />
          <PatientLoginCard currentEmail={membership.space.patient_email || ""} />
          <ConsentSection patientName={membership.patient?.preferred_name || ""} />

          <section className="rounded-3xl border border-border bg-card p-6">
            <h2 className="font-display text-xl">{t("weeklyFamilyUpdate")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {t("sendsEachFamilyMemberTheirOwn")}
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
              {t("youWillLoseAccessImmediatelyThe")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {leaveNote[0]}<span className="font-medium text-foreground">{t("data")}</span>{leaveNote[1]}
            </p>
            <Button
              variant="outline"
              className="mt-4 rounded-full text-destructive"
              onClick={() => leave.mutate()}
              disabled={leave.isPending}
            >
              <LogOut className="mr-2 h-4 w-4" strokeWidth={1.8} />
              {t("leave")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

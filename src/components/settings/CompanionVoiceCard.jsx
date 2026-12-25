import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getCompanionVoiceSetup, setCompanionInvite, setCompanionVoiceEnabled } from "@/lib/fns/companion-call";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { inviteInQuietHours } from "@/lib/invite-due";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

/**
 * The family's consent for spoken conversations. Turning this on is the one
 * gate that puts the talking card on the patient's Today screen; the person can
 * still turn it away from their own side, and that always wins.
 */
export default function CompanionVoiceCard() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["companion-voice"], queryFn: () => getCompanionVoiceSetup() });

  const toggle = useMutation({
    mutationFn: (enabled) => setCompanionVoiceEnabled({ data: { enabled } }),
    onSuccess: (_result, enabled) => {
      queryClient.invalidateQueries({ queryKey: ["companion-voice"] });
      toast.success(enabled ? t("spokenCompanionOn") : t("spokenCompanionOff"));
    },
    onError: (error) => toast.error(error?.message || t("couldNotBeChanged")),
  });

  const invite = useMutation({
    mutationFn: ({ enabled, time }) => setCompanionInvite({ data: { enabled, time } }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["companion-voice"] });
      toast.success(result.enabled ? t("invitedToTalkAt", { time: result.time }) : t("inviteTalkOff"));
    },
    onError: (error) => toast.error(error?.message || t("couldNotBeChanged")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading || !data) return null;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl text-foreground">{t("talkingWithName", { name: COMPANION_NAME })}</h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
            {t("spokenConversationIntro", { name: COMPANION_NAME })}
          </p>
        </div>
        {data.can_manage ? (
          <Switch
            checked={data.caregiver_enabled}
            disabled={toggle.isPending}
            onCheckedChange={(value) => toggle.mutate(value)}
            aria-label={t("talkingWithName", { name: COMPANION_NAME })}
          />
        ) : null}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t("turnOnOnceAgreed")} {data.patient_opt_out ? t("askedNotPrompted") : ""}
      </p>

      {/* A second switch, because being glad for someone to talk when they
          choose to is not the same as wanting their day interrupted by a
          notification asking them to. One a day, never retried, and quiet
          hours are honoured. */}
      {data.can_manage && data.caregiver_enabled ? (
        <div className="mt-5 border-t border-border/70 pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-medium text-foreground">{t("inviteThemToTalk")}</h3>
              <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
                {t("onceADayNotification", { name: COMPANION_NAME })}
              </p>
            </div>
            <Switch
              checked={data.invite_enabled}
              disabled={invite.isPending}
              onCheckedChange={(value) => invite.mutate({ enabled: value, time: data.invite_time })}
              aria-label={t("inviteThemToTalk")}
            />
          </div>

          {data.invite_enabled ? (
            <div className="mt-4 flex items-center gap-3">
              <label htmlFor="companion-invite-time" className="text-sm text-muted-foreground">
                {t("draftAtLabel")}
              </label>
              <Input
                id="companion-invite-time"
                type="time"
                defaultValue={data.invite_time}
                disabled={invite.isPending}
                onBlur={(event) =>
                  event.target.value && event.target.value !== data.invite_time
                    ? invite.mutate({ enabled: true, time: event.target.value })
                    : null
                }
                className="h-11 w-32 rounded-xl"
              />
              <span className="text-sm text-muted-foreground">{t("inCareSpaceTimezone")}</span>
            </div>
          ) : null}

          {data.invite_enabled && inviteInQuietHours(data.invite_time, data.quiet_start, data.quiet_end) ? (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {t("nothingWillArriveQuietHours", { time: data.invite_time, start: data.quiet_start, end: data.quiet_end })}
            </p>
          ) : null}
        </div>
      ) : null}

      {!data.can_manage ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {data.caregiver_enabled ? t("turnedOnByFamily") : t("notTurnedOnYet")}
        </p>
      ) : null}
    </section>
  );
}
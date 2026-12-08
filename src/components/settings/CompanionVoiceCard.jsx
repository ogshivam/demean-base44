import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getCompanionVoiceSetup, setCompanionInvite, setCompanionVoiceEnabled } from "@/lib/fns/companion-call";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { inviteInQuietHours } from "@/lib/invite-due";
import QueryError from "@/components/common/QueryError";

/**
 * The family's consent for spoken conversations. Turning this on is the one
 * gate that puts the talking card on the patient's Today screen; the person can
 * still turn it away from their own side, and that always wins.
 */
export default function CompanionVoiceCard() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["companion-voice"], queryFn: () => getCompanionVoiceSetup() });

  const toggle = useMutation({
    mutationFn: (enabled) => setCompanionVoiceEnabled({ data: { enabled } }),
    onSuccess: (_result, enabled) => {
      queryClient.invalidateQueries({ queryKey: ["companion-voice"] });
      toast.success(enabled ? "Spoken companion turned on" : "Spoken companion turned off");
    },
    onError: (error) => toast.error(error?.message || "That could not be changed."),
  });

  const invite = useMutation({
    mutationFn: ({ enabled, time }) => setCompanionInvite({ data: { enabled, time } }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["companion-voice"] });
      toast.success(result.enabled ? `They will be invited to talk at ${result.time}` : "Invitation to talk turned off");
    },
    onError: (error) => toast.error(error?.message || "That could not be changed."),
  });

  if (isError) return <QueryError retry={refetch} />;

  if (isLoading || !data) return null;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl text-foreground">Talking with {COMPANION_NAME}</h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
            A spoken conversation on the Today screen: {COMPANION_NAME} greets them by name, listens, and only
            answers from what this care space already holds. Nothing is recorded, and a conversation is only
            kept if the person chooses to keep it.
          </p>
        </div>
        {data.can_manage ? (
          <Switch
            checked={data.caregiver_enabled}
            disabled={toggle.isPending}
            onCheckedChange={(value) => toggle.mutate(value)}
            aria-label={`Talking with ${COMPANION_NAME}`}
          />
        ) : null}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Turn this on only once the family has agreed to it. Calls use the workspace's voice minutes and AI
        credits. {data.patient_opt_out ? "They have asked not to be prompted to talk, so the card stays hidden." : ""}
      </p>

      {/* A second switch, because being glad for someone to talk when they
          choose to is not the same as wanting their day interrupted by a
          notification asking them to. One a day, never retried, and quiet
          hours are honoured. */}
      {data.can_manage && data.caregiver_enabled ? (
        <div className="mt-5 border-t border-border/70 pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-medium text-foreground">Invite them to talk</h3>
              <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
                Once a day, at the time you choose, they get a quiet notification saying {COMPANION_NAME} would like
                to say hello. If they do not open it, nothing more is sent that day.
              </p>
            </div>
            <Switch
              checked={data.invite_enabled}
              disabled={invite.isPending}
              onCheckedChange={(value) => invite.mutate({ enabled: value, time: data.invite_time })}
              aria-label="Invite them to talk"
            />
          </div>

          {data.invite_enabled ? (
            <div className="mt-4 flex items-center gap-3">
              <label htmlFor="companion-invite-time" className="text-sm text-muted-foreground">
                At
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
              <span className="text-sm text-muted-foreground">in this care space's time zone</span>
            </div>
          ) : null}

          {data.invite_enabled && inviteInQuietHours(data.invite_time, data.quiet_start, data.quiet_end) ? (
            <p role="alert" className="mt-3 text-sm text-destructive">
              Nothing will arrive at {data.invite_time}: it falls inside this care space's quiet hours,
              {" "}{data.quiet_start} to {data.quiet_end}, and an invitation to talk never breaks them. Choose a
              time outside them, or change the quiet hours.
            </p>
          ) : null}
        </div>
      ) : null}

      {!data.can_manage ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {data.caregiver_enabled ? "Turned on by the family." : "Not turned on yet."}
        </p>
      ) : null}
    </section>
  );
}
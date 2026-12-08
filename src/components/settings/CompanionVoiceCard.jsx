import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { getCompanionVoiceSetup, setCompanionVoiceEnabled } from "@/lib/fns/companion-call";
import { COMPANION_NAME } from "@/lib/companion-persona";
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

      {!data.can_manage ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {data.caregiver_enabled ? "Turned on by the family." : "Not turned on yet."}
        </p>
      ) : null}
    </section>
  );
}
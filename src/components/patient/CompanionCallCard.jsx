import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import CompanionCallPanel from "@/components/patient/CompanionCallPanel";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { getCompanionVoiceSetup } from "@/lib/fns/companion-call";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

/**
 * The one tap that starts a conversation. It is only on screen when the family
 * has agreed to spoken conversations, the person has not turned them away, and
 * the platform's voice session is actually available — so a person never meets
 * a button that cannot work.
 */
export default function CompanionCallCard({ question = "", heading = "", autoStart = false, initial }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  // Today brings the setup with the rest of the day, so whether the card shows
  // at all is known without a request of its own.
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["companion-voice"],
    queryFn: () => getCompanionVoiceSetup(),
    initialData: initial,
  });

  // Tapping the "A minute to talk?" notification should land on the
  // conversation, not on a screen with a button to find. The dialog is opened
  // once and only once: `started` means a person who closes it is not dragged
  // back in by the same notification, and the consent step inside the panel is
  // untouched - nothing starts listening until they say so.
  //
  // Guarded on `data` because the card renders nothing until the platform
  // confirms a call is possible, so opening earlier would open an empty dialog.
  useEffect(() => {
    if (!autoStart || started) return;
    if (!data?.enabled || !data.available) return;
    setStarted(true);
    setOpen(true);
  }, [autoStart, started, data?.enabled, data?.available]);

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (!data?.enabled || !data.available) return null;

  return (
    <section aria-labelledby="companion-talk">
      <h2 id="companion-talk" className="text-lg font-semibold text-foreground">
        {heading || t("togetherMinutes")}
      </h2>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex min-h-[7rem] w-full items-center gap-5 rounded-3xl border-2 border-accent/40 bg-accent/[0.06] px-6 py-6 text-left transition-colors hover:border-accent/60 hover:bg-accent/[0.1]"
      >
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Mic className="h-8 w-8" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <span>
          <span className="block font-display text-2xl leading-snug text-foreground">
            {t("talkWith")} {COMPANION_NAME}
          </span>
          <span className="mt-1 block text-lg leading-relaxed text-muted-foreground">
            {t("talkOutLoud")}
          </span>
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-3xl p-6">
          <DialogTitle className="sr-only">{t("talkWith")} {COMPANION_NAME}</DialogTitle>
          <CompanionCallPanel
            openingQuestion={question}
            patientName={data.patient_name}
            onClose={() => setOpen(false)}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ["voice-checkins"] })}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}
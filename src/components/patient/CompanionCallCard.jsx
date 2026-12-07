import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import CompanionCallPanel from "@/components/patient/CompanionCallPanel";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { getCompanionVoiceSetup } from "@/lib/fns/companion-call";
import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";

/**
 * The one tap that starts a conversation. It is only on screen when the family
 * has agreed to spoken conversations, the person has not turned them away, and
 * the platform's voice session is actually available — so a person never meets
 * a button that cannot work.
 */
export default function CompanionCallCard() {
  const { language } = useLanguage();
  const tr = (text, params) => patientText(language, text, params);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({ queryKey: ["companion-voice"], queryFn: () => getCompanionVoiceSetup() });

  if (!data?.enabled || !data.available) return null;

  return (
    <section aria-labelledby="companion-talk">
      <h2 id="companion-talk" className="text-lg font-semibold text-foreground">
        {tr("A few minutes together")}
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
            {tr("Talk with {{name}}", { name: COMPANION_NAME })}
          </span>
          <span className="mt-1 block text-lg leading-relaxed text-muted-foreground">
            {tr("Out loud, for as long as you like.")}
          </span>
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-3xl p-6">
          <DialogTitle className="sr-only">{tr("Talk with {{name}}", { name: COMPANION_NAME })}</DialogTitle>
          <CompanionCallPanel
            patientName={data.patient_name}
            onClose={() => setOpen(false)}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ["voice-checkins"] })}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

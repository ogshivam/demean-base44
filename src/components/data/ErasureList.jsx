import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import RequestStatus from "@/components/data/RequestStatus";
import { Button } from "@/components/ui/button";
import { statusOf } from "@/lib/erasure";
import { cancelErasure } from "@/lib/fns/erasure";
import { useLanguage } from "@/lib/language";

const when = (value) => (value ? new Date(value).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC" : "");

/** What happened to each request this person has made. */
export default function ErasureList({ items }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const cancel = useMutation({
    mutationFn: (id) => cancelErasure({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["erasures"] });
      toast.success("Request cancelled. Nothing was deleted.");
    },
    onError: (error) => toast.error(error?.message || "That could not be cancelled."),
  });

  if (!items.length) {
    return <p className="text-sm text-muted-foreground">{t("youHaveNotMadeAnErasure")}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const copy = statusOf(item.status);
        return (
          <div key={item.id} className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <RequestStatus status={item.status} />
              <span className="text-xs text-muted-foreground">
                {item.scope === "account" ? "Your account only" : "The whole care space"} ·{" "}
                {when(item.created_date)}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-foreground/90">{copy.explanation}</p>

            {item.status_note ? (
              <p className="mt-2 rounded-xl bg-secondary px-3 py-2 text-sm text-secondary-foreground">
                {item.status_note}
              </p>
            ) : null}

            {item.outcome_summary ? (
              <p className="mt-2 rounded-xl bg-success/10 px-3 py-2 text-sm text-success">
                {item.outcome_summary}
              </p>
            ) : null}

            {item.deletion_report && item.status === "completed" ? (
              <details className="mt-2 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-medium text-foreground/80">
                  {t("whatWasDeletedAndWhatWas")}
                </summary>
                <div className="mt-2 space-y-1 whitespace-pre-line">{item.deletion_report}</div>
              </details>
            ) : null}

            {item.can_cancel ? (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 rounded-full text-muted-foreground"
                onClick={() => cancel.mutate(item.id)}
                disabled={cancel.isPending}
              >
                <X className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
                {t("cancelThisRequest")}
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
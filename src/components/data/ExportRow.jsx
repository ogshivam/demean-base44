import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Download, FileArchive, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getExportDownload } from "@/lib/fns/exports";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const size = (bytes) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const when = (value) => (value ? new Date(value).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC" : "");

const STATE = {
  ready: { label: "Ready to download", tone: "text-success" },
  preparing: { label: "Being prepared", tone: "text-muted-foreground" },
  failed: { label: "Did not finish", tone: "text-destructive" },
};

/** One prepared export: what it holds, and the only way to open it. */
export default function ExportRow({ item }) {
  const { t } = useLanguage();
  const [showNotes, setShowNotes] = useState(false);
  const state = STATE[item.status] || STATE.preparing;

  const download = useMutation({
    mutationFn: () => getExportDownload({ data: { id: item.id } }),
    onSuccess: ({ url }) => {
      // A fresh, short-lived link each time — never a permanent public address.
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: (error) => toast.error(error?.message || "That export could not be opened."),
  });

  return (
    <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <FileArchive className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {item.file_name || "An export of this care space"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              item.memory_count ? `${item.memory_count} memories` : "",
              item.media_count ? `${item.media_count} media files` : "",
              size(item.byte_size),
              when(item.completed_at || item.started_at),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className={cn("text-xs font-medium", state.tone)}>{state.label}</span>
        {item.status === "ready" ? (
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => download.mutate()}
            disabled={download.isPending}
          >
            {download.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" strokeWidth={1.8} />
            ) : (
              <Download className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
            )}
            Download
          </Button>
        ) : null}
      </div>

      {item.status === "preparing" ? (
        <p className="mt-3 text-xs text-muted-foreground">
          {item.stalled
            ? "This export did not finish. Start a new one — nothing was left half-accessible."
            : "Collecting memories, photographs and recordings. A large care space can take a minute."}
        </p>
      ) : null}

      {item.status === "failed" ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{item.error || "The export could not be prepared."} Nothing was left behind.</span>
        </p>
      ) : null}

      {item.media_skipped > 0 ? (
        <div className="mt-3 rounded-xl bg-warm/15 px-3 py-2 text-xs text-warm-foreground">
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => setShowNotes((value) => !value)}
            aria-expanded={showNotes}
          >
            {item.media_skipped} item(s) could not be included
          </button>
          <p className="mt-1">{t("theyAreStillStoredHereOnly")}</p>
          {showNotes ? (
            <ul className="mt-2 space-y-1">
              {(item.warnings || "").split("\n").filter(Boolean).map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
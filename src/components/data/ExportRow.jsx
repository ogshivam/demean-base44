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

// label holds a locale key name; render with t(state.label).
const STATE = {
  ready: { label: "exportStateReady", tone: "text-success" },
  preparing: { label: "exportStateBeingPrepared", tone: "text-muted-foreground" },
  failed: { label: "exportStateFailed", tone: "text-destructive" },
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
    onError: (error) => toast.error(error?.message || t("exportOpenFailed")),
  });

  return (
    <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <FileArchive className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {item.file_name || t("exportFileNameFallback")}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              item.memory_count ? t("memoriesCountLabel", { count: item.memory_count }) : "",
              item.media_count ? t("mediaFilesCountLabel", { count: item.media_count }) : "",
              size(item.byte_size),
              when(item.completed_at || item.started_at),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className={cn("text-xs font-medium", state.tone)}>{t(state.label)}</span>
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
            {t("downloadAction")}
          </Button>
        ) : null}
      </div>

      {item.status === "preparing" ? (
        <p className="mt-3 text-xs text-muted-foreground">
          {item.stalled ? t("exportDidNotFinishRestart") : t("collectingLargeSpace")}
        </p>
      ) : null}

      {item.status === "failed" ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{item.error || t("exportFailedNotice")} {t("nothingLeftBehind")}</span>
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
            {t("itemsCouldNotBeIncluded", { count: item.media_skipped })}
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
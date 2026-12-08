import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import ExportRow from "@/components/data/ExportRow";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { listExports, requestExport } from "@/lib/fns/exports";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

/**
 * Preparing an export. The work happens on the server, inside this person's own
 * care space, and the archive it produces is private to them.
 */
export default function ExportSection() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["exports"], queryFn: () => listExports() });

  const start = useMutation({
    mutationFn: () => requestExport(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["exports"] });
      if (result.status === "failed") {
        toast.error(result.error || "The export could not be prepared.");
      } else {
        toast.success("Your export is ready to download");
      }
    },
    onError: (error) => toast.error(error?.message || "That could not be started."),
  });

  const items = data?.items || [];

  if (isError) return <QueryError retry={refetch} />;

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-border/70 bg-card p-6">
        <h2 className="font-display text-xl text-foreground">{t("downloadACopy")}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Everything in this care space, in folders you can open without Demean: memories in full,
          the original photographs and voice recordings, their transcripts, reminders, routines,
          people and places. An index explains how it is organised.
        </p>

        <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
          <li>· Photographs and recordings are the original files, not compressed previews.</li>
          <li>· The archive is private to you and is not a link that expires.</li>
          <li>· Anything that could not be included is listed inside the archive, with the reason.</li>
        </ul>

        <Button
          className="mt-5 rounded-full"
          onClick={() => start.mutate()}
          disabled={start.isPending}
        >
          {start.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.8} />
          ) : (
            <Download className="mr-2 h-4 w-4" strokeWidth={1.8} />
          )}
          {start.isPending ? "Preparing your export…" : "Prepare an export"}
        </Button>
        {start.isPending ? (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            {t("collectingMemoriesPhotographsAndRecordin")}
          </p>
        ) : null}
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Loading your exports…</p> : null}

      {!isLoading && items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={t("noExportsYet")}
          body={t("whenYouPrepareOneItAppears")}
        />
      ) : null}

      {items.length ? (
        <div className="space-y-3">
          <h3 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("yourExports")}</h3>
          {items.map((item) => (
            <ExportRow key={item.id} item={item} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
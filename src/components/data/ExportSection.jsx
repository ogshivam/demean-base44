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
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["exports"], queryFn: () => listExports() });

  const start = useMutation({
    mutationFn: () => requestExport(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["exports"] });
      if (result.status === "failed") {
        toast.error(result.error || t("exportFailedNotice"));
      } else {
        toast.success(t("exportReady"));
      }
    },
    onError: (error) => toast.error(error?.message || t("exportStartFailed")),
  });

  const items = data?.items || [];

  if (isError) return <QueryError error={error} retry={refetch} />;

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-border/70 bg-card p-6">
        <h2 className="font-display text-xl text-foreground">{t("downloadACopy")}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("exportIntroBody")}
        </p>

        <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
          <li>· {t("exportBullet1")}</li>
          <li>· {t("exportBullet2")}</li>
          <li>· {t("exportBullet3")}</li>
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
          {start.isPending ? t("preparingExport") : t("prepareExport")}
        </Button>
        {start.isPending ? (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            {t("collectingMemoriesPhotographsAndRecordin")}
          </p>
        ) : null}
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">{t("loadingExportsEllipsis")}</p> : null}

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
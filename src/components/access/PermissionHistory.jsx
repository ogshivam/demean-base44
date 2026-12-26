import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listGrantHistory } from "@/lib/fns/access";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

const label = (resource) => resource.charAt(0).toUpperCase() + resource.slice(1);

function GrantLine({ row }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2">
      <span className="text-sm font-medium text-foreground">{row.member_name}</span>
      <span className="text-sm text-muted-foreground">
        {label(row.resource_type)} · {row.allowed_actions.join(", ") || "nothing"}
      </span>
    </li>
  );
}

/**
 * The permission ledger: what is in force now, and every grant that has since
 * been replaced or revoked. Archived grants are never read by any check, so a
 * revoked permission cannot quietly come back.
 */
export default function PermissionHistory() {
  const { t } = useLanguage();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["grant-history"], queryFn: () => listGrantHistory() });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading || !data) return <Skeleton className="h-32 rounded-2xl" />;
  if (!data.current.length && !data.history.length) return null;

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        <History className="h-3.5 w-3.5" strokeWidth={2} />
        {t("permissionLedger")}
      </h2>

      {data.current.length ? (
        <div className="rounded-2xl border border-border/70 bg-card px-5 py-3">
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("inForce")}</p>
          <ul className="mt-1 divide-y divide-border/60">
            {data.current.map((row) => (
              <GrantLine key={row.id} row={row} />
            ))}
          </ul>
        </div>
      ) : null}

      {data.history.length ? (
        <details className="rounded-2xl border border-border/70 bg-secondary/30 px-5 py-3">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            {t("previousPermissionsCount", { count: data.history.length })}
          </summary>
          <ul className="mt-2 divide-y divide-border/60">
            {data.history.map((row) => (
              <li key={row.id} className="py-2">
                <GrantLine row={row} />
                <p className="text-[11px] text-muted-foreground">
                  Replaced {formatDateTime(row.archived_at || row.created_date)}
                  {row.member_status === "revoked" ? " · access removed" : ""}
                </p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {t("aPreviousPermissionIsKeptFor")}
      </p>
    </section>
  );
}
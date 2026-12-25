import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

/** One archived record, with the provenance of its archiving kept visible. */
export default function ArchivedRow({ record, onRestore, pending }) {
  const { t } = useLanguage();
  return (
    <li className="rounded-2xl border border-border bg-card px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-medium text-foreground">
            {record.title}
            {record.time_of_day ? <span className="text-muted-foreground"> · {record.time_of_day}</span> : null}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Archived {formatDateTime(record.archived_at)}
            {record.archived_by_name ? ` by ${record.archived_by_name}` : ""}
          </p>
          {record.archive_reason ? (
            <p className="mt-1 text-sm text-muted-foreground">Reason: {record.archive_reason}</p>
          ) : null}
        </div>
        <Button
          variant="outline"
          className="min-h-[2.75rem] rounded-full px-4"
          onClick={() => onRestore(record.id)}
          disabled={pending}
        >
          <RotateCcw className="mr-2 h-4 w-4" strokeWidth={1.8} />
          {t("restore")}
        </Button>
      </div>
    </li>
  );
}
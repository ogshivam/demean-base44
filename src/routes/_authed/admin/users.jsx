import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import RecordTable from "@/components/admin/RecordTable";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listPlatformUsers } from "@/lib/fns/admin";
import { cn } from "@/lib/utils";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin/users")({
  head: () => ({ meta: [{ title: "Accounts — Demean" }] }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["platform-users"], queryFn: () => listPlatformUsers() });

  const users = (data || []).filter((user) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (user.email || "").toLowerCase().includes(term) || (user.full_name || "").toLowerCase().includes(term);
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("accounts")}
        description={t("applicationAccountsAndTheirPlatformRole")}
      />

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.8} />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchByNameOrEmail")}
          className="h-11 rounded-full pl-10"
          maxLength={120}
        />
      </div>

      {isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <RecordTable
          rows={users}
          rowKey={(user) => user.id}
          empty={
            <p className="rounded-2xl border border-border/70 bg-card px-5 py-10 text-center text-sm text-muted-foreground">
              {t("noAccountsMatchThatSearch")}
            </p>
          }
          columns={[
            {
              header: t("columnPerson"),
              cell: (user) => (
                <>
                  <p className="font-medium text-foreground">{user.full_name || t("noName")}</p>
                  {/* An email is the thing an administrator is here to read: it
                      wraps rather than being clipped on a narrow screen. */}
                  <p className="break-all text-xs text-muted-foreground">{user.email}</p>
                </>
              ),
            },
            {
              header: t("columnJoined"),
              cell: (user) => <span className="text-xs text-muted-foreground">{formatDateTime(user.created_date)}</span>,
            },
            {
              header: t("columnRole"),
              align: "right",
              cell: (user) => (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium",
                    user.role === "admin" ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground",
                  )}
                >
                  {user.role === "admin" ? <ShieldCheck className="h-3 w-3" strokeWidth={2.2} /> : null}
                  {user.role}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
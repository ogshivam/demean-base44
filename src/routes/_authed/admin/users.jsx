import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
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
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["platform-users"], queryFn: () => listPlatformUsers() });

  const users = (data || []).filter((user) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (user.email || "").toLowerCase().includes(term) || (user.full_name || "").toLowerCase().includes(term);
  });

  if (isError) return <QueryError retry={refetch} />;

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
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/60 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">Person</th>
                <th className="hidden px-5 py-3 font-medium sm:table-cell">Joined</th>
                <th className="px-5 py-3 text-right font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-foreground">{user.full_name || "No name"}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </td>
                  <td className="hidden px-5 py-3.5 text-xs text-muted-foreground sm:table-cell">
                    {formatDateTime(user.created_date)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium",
                        user.role === "admin" ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {user.role === "admin" ? <ShieldCheck className="h-3 w-3" strokeWidth={2.2} /> : null}
                      {user.role}
                    </span>
                  </td>
                </tr>
              ))}
              {!users.length ? (
                <tr>
                  <td colSpan={3} className="px-5 py-10 text-center text-sm text-muted-foreground">
                    {t("noAccountsMatchThatSearch")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
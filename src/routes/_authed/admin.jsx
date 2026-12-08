import { requireArea } from "@/lib/area-access";
import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { History, LayoutGrid, LogOut, ShieldAlert, UserPlus, Users } from "lucide-react";
import Brand from "@/components/Brand";
import LoadingScreen from "@/components/app/LoadingScreen";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/lib/useSignOut";
import { useCareSpace } from "@/lib/useCareSpace";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin")({
  beforeLoad: requireArea("admin"),
  component: AdminLayout,
});

const NAV = [
  { to: "/admin/platform", label: "Platform", icon: LayoutGrid },
  { to: "/admin/users", label: "Accounts", icon: Users },
  { to: "/admin/provisioning", label: "Provisioning", icon: UserPlus },
  { to: "/admin/activity", label: "Activity", icon: History },
  { to: "/admin/erasure", label: "Erasure", icon: ShieldAlert },
];

function AdminLayout() {
  const { t } = useLanguage();
  const { data, isLoading } = useCareSpace();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const isAdmin = data?.user?.role === "admin";

  useEffect(() => {
    if (isLoading || isAdmin) return;
    if (!data) return;
    if (data.membership) {
      navigate({ to: data.membership.role === "patient" ? "/patient/today" : "/caregiver/dashboard", replace: true });
    } else {
      navigate({ to: "/onboarding", replace: true });
    }
  }, [data, isLoading, isAdmin, navigate]);

  if (isLoading) return <LoadingScreen label={t("checkingYourAccess")} />;
  if (!isAdmin) return <LoadingScreen label={t("thisAreaIsForAdministrators")} />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/70 bg-card/60">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-4 px-6 py-4">
          <Brand size="sm" to="/admin/platform" />
          <nav className="flex flex-1 items-center gap-1">
            {NAV.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors",
                    active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4" strokeWidth={1.7} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">{data.user.email}</span>
            <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={signOut}>
              <LogOut className="mr-1.5 h-4 w-4" strokeWidth={1.7} />
              {t("signout")}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}
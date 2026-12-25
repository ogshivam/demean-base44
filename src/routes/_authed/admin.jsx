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
  { to: "/admin/platform", label: "platform", icon: LayoutGrid },
  { to: "/admin/users", label: "accounts", icon: Users },
  { to: "/admin/provisioning", label: "provisioning", icon: UserPlus },
  { to: "/admin/activity", label: "activity", icon: History },
  { to: "/admin/erasure", label: "erasure", icon: ShieldAlert },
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

  // `/admin` itself has no page: it rendered the navigation over an empty
  // main. Platform is where every other entry point already sends an admin.
  useEffect(() => {
    if (isAdmin && pathname.replace(/\/$/, "") === "/admin") navigate({ to: "/admin/platform", replace: true });
  }, [isAdmin, pathname, navigate]);

  if (isLoading) return <LoadingScreen label={t("checkingYourAccess")} />;
  if (!isAdmin) return <LoadingScreen label={t("thisAreaIsForAdministrators")} />;

  return (
    <div className="min-h-dvh bg-background">
      {/* Five sections with icons do not fit one phone-width row. Rather than
          dropping labels — an administrator needs to know which section is
          which — the nav becomes its own scrollable strip under the brand and
          rejoins the header row at `md`. */}
      <header className="border-b border-border/70 bg-card/60">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 gutter-safe py-3 md:flex-row md:flex-wrap md:items-center md:gap-4 md:[--gutter:1.5rem] md:py-4">
          <div className="flex items-center justify-between gap-2">
            <Brand size="sm" to="/admin/platform" />
            <div className="flex items-center gap-2 md:hidden">
              <Button variant="ghost" size="sm" className="h-10 rounded-full px-3 text-muted-foreground" onClick={signOut}>
                <LogOut className="mr-1.5 h-4 w-4" strokeWidth={1.7} />
                {t("signout")}
              </Button>
            </div>
          </div>
          <nav className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-1 md:overflow-visible md:pb-0">
            {NAV.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-sm transition-colors md:py-1.5",
                    active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4" strokeWidth={1.7} />
                  {t(item.label)}
                </Link>
              );
            })}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <span className="hidden max-w-[16rem] truncate text-xs text-muted-foreground lg:inline">{data.user.email}</span>
            <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={signOut}>
              <LogOut className="mr-1.5 h-4 w-4" strokeWidth={1.7} />
              {t("signout")}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl gutter-safe py-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:[--gutter:1.5rem] sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
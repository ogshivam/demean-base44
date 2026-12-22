import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Archive, BellRing, Download, Eye, HandHeart, Heart, HeartPulse, History, Images, Inbox, LayoutDashboard, ListChecks, LogOut, Mail, Menu, Mic, PhoneCall, Search, Settings, Sunrise, TrendingUp, UserRound, Users } from "lucide-react";
import Brand from "@/components/Brand";
import SpaceSwitcher from "@/components/app/SpaceSwitcher";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useSignOut } from "@/lib/useSignOut";
import { can } from "@/lib/useCareSpace";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

function navItemsFor(membership) {
  return [
    { to: "/caregiver/dashboard", label: "Overview", icon: LayoutDashboard, show: true },
    { to: "/caregiver/search", label: "Search", icon: Search, show: can(membership, "memories", "view") },
    { to: "/caregiver/memories", label: "Memories", icon: Images, show: can(membership, "memories", "view") },
    { to: "/caregiver/review", label: "Stories to review", icon: Inbox, show: can(membership, "stories", "review") },
    { to: "/caregiver/reminders", label: "Reminders", icon: BellRing, show: can(membership, "reminders", "view") },
    { to: "/caregiver/routines", label: "Routines", icon: Sunrise, show: can(membership, "routines", "view") },
    { to: "/caregiver/priority", label: "Priority board", icon: ListChecks, show: can(membership, "priority", "view") },
    { to: "/caregiver/responsibilities", label: "Responsibilities", icon: HandHeart, show: true },
    { to: "/caregiver/checkins", label: "Check-ins", icon: Heart, show: can(membership, "checkins", "view") },
    { to: "/caregiver/voice-checkins", label: "Check-in chats", icon: Mic, show: can(membership, "checkins", "view") },
    { to: "/caregiver/engagement", label: "Care engagement", icon: Activity, show: can(membership, "checkins", "view") },
    { to: "/caregiver/trends", label: "Care trends", icon: TrendingUp, show: can(membership, "checkins", "view") },
    { to: "/caregiver/profile", label: "Care profile", icon: UserRound, show: can(membership, "contacts", "view") },
    { to: "/caregiver/contacts", label: "Help & contacts", icon: PhoneCall, show: can(membership, "contacts", "view") },
    { to: "/caregiver/health", label: "Health information", icon: HeartPulse, show: can(membership, "health", "view") },
    { to: "/caregiver/permissions", label: "People & access", icon: Users, show: can(membership, "invitations", "view") },
    { to: "/caregiver/invitations", label: "Invitations", icon: Mail, show: can(membership, "invitations", "view") },
    {
      to: "/caregiver/activity",
      label: "Activity",
      icon: History,
      show: can(membership, "activity", "view") || can(membership, "audit", "view"),
    },
    { to: "/caregiver/archived", label: "Archived", icon: Archive, show: membership?.role === "owner" },
    { to: "/caregiver/settings", label: "Care space", icon: Settings, show: true },
    { to: "/data", label: "Your data", icon: Download, show: true },
  ].filter((item) => item.show);
}

function NavList({ membership, onNavigate }) {
  const { t } = useLanguage();
  const labels = { Overview: "overview", Search: "search", Memories: "memories", "Stories to review": "stories", Reminders: "reminders", Routines: "routines", "Priority board": "priority", "Responsibilities": "responsibilities", "Check-ins": "checkins", "Check-in chats": "chats", "Care engagement": "engagement", "Care trends": "trends", "Care profile": "careProfile", "Help & contacts": "help", "Health information": "myHealth", "People & access": "access", Invitations: "invitations", Activity: "activity", Archived: "archived", "Care space": "space", "Your data": "data" };
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const items = navItemsFor(membership);

  return (
    <nav aria-label={t("careSpaceSections")} className="space-y-1">
      {items.map((item) => {
        const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.7} />
            {t(labels[item.label]) || item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The caregiver's working environment: a steady sidebar, dense but calm
 * typography, and no decoration competing with the work.
 */
export default function AppShell({ membership, user, spaces = [], children }) {
  const { t } = useLanguage();
  const signOut = useSignOut();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#caregiver-main"
        className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:outline-none focus:ring-4 focus:ring-ring"
      >
        {t("skipToMainContent")}
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <div className="px-6 py-6">
          <Brand size="sm" tone="sidebar" to="/caregiver/dashboard" />
        </div>
        <SpaceSwitcher membership={membership} spaces={spaces} />
        <div className="mt-6 flex-1 overflow-y-auto px-3">
          <NavList membership={membership} />
        </div>
        <div className="border-t border-sidebar-border p-4">
          <div className="mb-3 px-1">
            <p className="truncate text-sm font-medium text-sidebar-foreground">{user.full_name || "Signed in"}</p>
            <p className="truncate text-xs text-sidebar-foreground/75">{user.email}</p>
          </div>
          <Link
            to="/patient/today"
            className="mb-1 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <Eye className="h-4 w-4" strokeWidth={1.7} />
            {t("preview")}
          </Link>
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 rounded-xl px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={signOut}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.7} />
            {t("signout")}
          </Button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border/70 bg-background/90 px-5 py-3 backdrop-blur lg:hidden">
          <Brand size="sm" to="/caregiver/dashboard" />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full" aria-label={t("openMenu")}>
                <Menu className="h-5 w-5" strokeWidth={1.7} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col overflow-y-auto border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="px-6 py-6">
                <Brand size="sm" tone="sidebar" to="/caregiver/dashboard" />
              </div>
              <SpaceSwitcher membership={membership} spaces={spaces} />
              <div className="mt-6 px-3">
                <NavList membership={membership} onNavigate={() => setMenuOpen(false)} />
              </div>
              <div className="mt-8 border-t border-sidebar-border p-4">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2 rounded-xl px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  onClick={signOut}
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.7} />
                  {t("signout")}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </header>

        <main id="caregiver-main" tabIndex="-1" className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
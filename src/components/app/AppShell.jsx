import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Archive, BellRing, Download, Eye, HandHeart, Heart, HeartPulse, History, Images, Inbox, LayoutDashboard, ListChecks, LogOut, Mail, Menu, Mic, PhoneCall, Search, Settings, Sunrise, TrendingUp, UserRound, Users } from "lucide-react";
import Brand from "@/components/Brand";
import SpaceSwitcher from "@/components/app/SpaceSwitcher";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useSignOut } from "@/lib/useSignOut";
import { can } from "@/lib/useCareSpace";
import { pendingLabel } from "@/components/common/pendingLabel";
import { useViewport } from "@/lib/useViewport";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

/**
 * The six headings the destinations are bucketed under. Grouping is presentation
 * only: `navItemsFor` still decides what exists, with the same `can()` calls it
 * always made, and a group with nothing in it is not rendered at all - so a
 * caregiver with a narrow grant never sees an empty "Manage" heading hinting at
 * something they cannot reach.
 *
 * labelKey/fallback rather than a literal t() key: these four headings are not in
 * en.json yet (docs/pending-keys-caregiver.json), and reading them through a
 * variable keeps the literal-key coverage test honest about what it can see.
 */
const GROUPS = [
  { key: "overview", labelKey: "overview", fallback: "Overview" },
  { key: "daily", labelKey: "navGroupDailyCare", fallback: "Daily care" },
  { key: "memories", labelKey: "caregiverMemories", fallback: "Memories" },
  { key: "family", labelKey: "navGroupFamily", fallback: "Family" },
  { key: "insights", labelKey: "navGroupInsights", fallback: "Insights" },
  { key: "manage", labelKey: "navGroupManage", fallback: "Manage" },
];

function navItemsFor(membership) {
  return [
    { to: "/caregiver/dashboard", label: "Overview", labelKey: "overview", group: "overview", icon: LayoutDashboard, show: true },
    { to: "/caregiver/search", label: "Search", labelKey: "search", group: "memories", icon: Search, show: can(membership, "memories", "view") },
    { to: "/caregiver/memories", label: "Memories", labelKey: "memories", group: "memories", icon: Images, show: can(membership, "memories", "view") },
    { to: "/caregiver/review", label: "Stories to review", labelKey: "stories", group: "memories", icon: Inbox, show: can(membership, "stories", "review") },
    { to: "/caregiver/reminders", label: "Reminders", labelKey: "reminders", group: "daily", icon: BellRing, show: can(membership, "reminders", "view") },
    { to: "/caregiver/routines", label: "Routines", labelKey: "routines", group: "daily", icon: Sunrise, show: can(membership, "routines", "view") },
    { to: "/caregiver/priority", label: "Priority board", labelKey: "priority", group: "daily", icon: ListChecks, show: can(membership, "priority", "view") },
    { to: "/caregiver/responsibilities", label: "Responsibilities", labelKey: "responsibilities", group: "daily", icon: HandHeart, show: true },
    { to: "/caregiver/checkins", label: "Check-ins", labelKey: "checkins", group: "daily", icon: Heart, show: can(membership, "checkins", "view") },
    { to: "/caregiver/voice-checkins", label: "Check-in chats", labelKey: "chats", group: "daily", icon: Mic, show: can(membership, "checkins", "view") },
    { to: "/caregiver/engagement", label: "Care engagement", labelKey: "engagement", group: "insights", icon: Activity, show: can(membership, "checkins", "view") },
    { to: "/caregiver/trends", label: "Care trends", labelKey: "trends", group: "insights", icon: TrendingUp, show: can(membership, "checkins", "view") },
    { to: "/caregiver/profile", label: "Care profile", labelKey: "careProfile", group: "family", icon: UserRound, show: can(membership, "contacts", "view") },
    { to: "/caregiver/contacts", label: "Help & contacts", labelKey: "help", group: "family", icon: PhoneCall, show: can(membership, "contacts", "view") },
    { to: "/caregiver/health", label: "Health information", labelKey: "myHealth", group: "insights", icon: HeartPulse, show: can(membership, "health", "view") },
    { to: "/caregiver/permissions", label: "People & access", labelKey: "access", group: "family", icon: Users, show: can(membership, "invitations", "view") },
    { to: "/caregiver/invitations", label: "Invitations", labelKey: "invitations", group: "family", icon: Mail, show: can(membership, "invitations", "view") },
    {
      to: "/caregiver/activity",
      label: "Activity",
      labelKey: "activity",
      group: "manage",
      icon: History,
      show: can(membership, "activity", "view") || can(membership, "audit", "view"),
    },
    { to: "/caregiver/archived", label: "Archived", labelKey: "archived", group: "manage", icon: Archive, show: membership?.role === "owner" },
    { to: "/caregiver/settings", label: "Care space", labelKey: "space", group: "manage", icon: Settings, show: true },
    { to: "/data", label: "Your data", labelKey: "data", group: "manage", icon: Download, show: true },
  ].filter((item) => item.show);
}

function useActivePath() {
  return useRouterState({ select: (state) => state.location.pathname });
}

const isActive = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

/**
 * The full-width list, grouped. Used by the desktop sidebar and by the phone
 * drawer: both have room for words, so both get the same thing.
 */
function NavList({ membership, onNavigate }) {
  const { t } = useLanguage();
  const pathname = useActivePath();
  const items = navItemsFor(membership);

  return (
    <nav aria-label={t("careSpaceSections")} className="space-y-5">
      {GROUPS.map((group) => {
        const groupItems = items.filter((item) => item.group === group.key);
        if (!groupItems.length) return null;
        const heading = pendingLabel(t, group.labelKey, group.fallback);
        return (
          <div key={group.key} className="space-y-1" role="group" aria-labelledby={`nav-group-${group.key}`}>
            <h2
              id={`nav-group-${group.key}`}
              className="px-3 pb-1 text-[10px] font-medium uppercase tracking-[0.18em] text-sidebar-foreground/55"
            >
              {heading}
            </h2>
            {groupItems.map((item) => {
              const active = isActive(pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                    active
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

/**
 * The tablet rail: 600-839px, where a 256px sidebar eats the page but a drawer
 * hides twenty destinations behind a tap. Every destination stays on screen,
 * labelled, in the same groups, with the group heading as a divider. The label
 * is real text rather than a tooltip because this width is touched, not hovered.
 */
function NavRail({ membership }) {
  const { t } = useLanguage();
  const pathname = useActivePath();
  const items = navItemsFor(membership);

  return (
    <nav aria-label={t("careSpaceSections")} className="space-y-3 px-1.5">
      {GROUPS.map((group) => {
        const groupItems = items.filter((item) => item.group === group.key);
        if (!groupItems.length) return null;
        const heading = pendingLabel(t, group.labelKey, group.fallback);
        return (
          <div key={group.key} role="group" aria-labelledby={`rail-group-${group.key}`}>
            <h2
              id={`rail-group-${group.key}`}
              className="border-t border-sidebar-border pt-2 text-center text-[9px] font-medium uppercase tracking-[0.12em] text-sidebar-foreground/55"
            >
              {heading}
            </h2>
            <div className="mt-1 space-y-0.5">
              {groupItems.map((item) => {
                const active = isActive(pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    title={t(item.labelKey)}
                    className={cn(
                      "flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center transition-colors",
                      active
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <item.icon className="h-5 w-5 shrink-0" strokeWidth={1.7} />
                    <span className="w-full text-[10px] leading-tight">
                      {t(item.labelKey)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function AccountFooter({ user, signOut, compact = false }) {
  const { t } = useLanguage();
  if (compact) {
    return (
      <div className="space-y-1 border-t border-sidebar-border p-1.5">
        <Link
          to="/patient/today"
          title={t("preview")}
          className="flex min-h-[2.75rem] flex-col items-center justify-center gap-0.5 rounded-xl text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <Eye className="h-5 w-5" strokeWidth={1.7} />
          <span className="text-[10px] leading-tight">{t("preview")}</span>
        </Link>
        <button
          type="button"
          onClick={signOut}
          title={t("signout")}
          className="flex min-h-[2.75rem] w-full flex-col items-center justify-center gap-0.5 rounded-xl text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-5 w-5" strokeWidth={1.7} />
          <span className="text-[10px] leading-tight">{t("signout")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-sidebar-border p-4">
      <div className="mb-3 px-1">
        <p className="truncate text-sm font-medium text-sidebar-foreground">{user.full_name || "Signed in"}</p>
        <p className="truncate text-xs text-sidebar-foreground/75">{user.email}</p>
      </div>
      <Link
        to="/patient/today"
        className="mb-1 flex min-h-[2.75rem] items-center gap-2 rounded-xl px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <Eye className="h-4 w-4" strokeWidth={1.7} />
        {t("preview")}
      </Link>
      <Button
        variant="ghost"
        className="min-h-[2.75rem] w-full justify-start gap-2 rounded-xl px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        onClick={signOut}
      >
        <LogOut className="h-4 w-4" strokeWidth={1.7} />
        {t("signout")}
      </Button>
    </div>
  );
}

/**
 * The caregiver's working environment. Three shapes, not two:
 *
 *   phone    (<600)      a top bar and a drawer - there is no room for anything else
 *   tablet   (600-839)   a labelled rail, every destination on screen, touch-sized
 *   large+   (840+)      the full grouped sidebar
 *
 * `ready` gates the swap: the server renders the phone shape, so without the
 * gate a tablet would flash a drawer before settling on a rail.
 */
export default function AppShell({ membership, user, spaces = [], children }) {
  const { t } = useLanguage();
  const signOut = useSignOut();
  const [menuOpen, setMenuOpen] = useState(false);
  const { name, ready } = useViewport();

  const rail = ready && name === "tablet";
  const sidebar = ready && (name === "large" || name === "desktop" || name === "wide");
  const drawer = !rail && !sidebar;

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#caregiver-main"
        className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:outline-none focus:ring-4 focus:ring-ring"
      >
        {t("skipToMainContent")}
      </a>

      {sidebar ? (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
          <div className="px-6 py-6">
            <Brand size="sm" tone="sidebar" to="/caregiver/dashboard" />
          </div>
          <SpaceSwitcher membership={membership} spaces={spaces} />
          <div className="mt-6 flex-1 overflow-y-auto px-3 pb-4">
            <NavList membership={membership} />
          </div>
          <AccountFooter user={user} signOut={signOut} />
        </aside>
      ) : null}

      {rail ? (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-24 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
          <div className="flex justify-center px-1 py-3">
            {/* The wordmark does not fit an 80px rail. Brand has no icon-only
                mode and lives outside this workstream, so the second span -
                the name and tagline - is hidden here rather than forked. */}
            <Brand
              size="sm"
              tone="sidebar"
              to="/caregiver/dashboard"
              className="gap-0 [&>span:nth-child(2)]:hidden"
            />
          </div>
          <div className="flex-1 overflow-y-auto pb-2 pt-1">
            <NavRail membership={membership} />
          </div>
          <AccountFooter user={user} signOut={signOut} compact />
        </aside>
      ) : null}

      <div className={cn(sidebar && "pl-64", rail && "pl-24")}>
        {/* The rail has no room for the switcher, and a caregiver who helps in
            two care spaces must still be able to leave this one. It sits above
            the page instead of in the rail. */}
        {rail ? (
          <div className="border-b border-border/70 bg-sidebar/40 py-3">
            <SpaceSwitcher membership={membership} spaces={spaces} />
          </div>
        ) : null}
        {drawer ? (
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border/70 bg-background/90 px-5 py-3 backdrop-blur pt-safe">
            <Brand size="sm" to="/caregiver/dashboard" />
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" aria-label={t("openMenu")}>
                  <Menu className="h-5 w-5" strokeWidth={1.7} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="flex w-72 max-w-[85vw] flex-col overflow-y-auto border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <div className="px-6 py-6">
                  <Brand size="sm" tone="sidebar" to="/caregiver/dashboard" />
                </div>
                <SpaceSwitcher membership={membership} spaces={spaces} />
                <div className="mt-6 px-3">
                  <NavList membership={membership} onNavigate={() => setMenuOpen(false)} />
                </div>
                <div className="mt-8 border-t border-sidebar-border p-4 pb-safe">
                  <Button
                    variant="ghost"
                    className="min-h-[2.75rem] w-full justify-start gap-2 rounded-xl px-3 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    onClick={signOut}
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.7} />
                    {t("signout")}
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </header>
        ) : null}

        <main
          id="caregiver-main"
          tabIndex="-1"
          className="mx-auto w-full max-w-6xl px-4 py-6 pb-safe px-safe sm:px-8 sm:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

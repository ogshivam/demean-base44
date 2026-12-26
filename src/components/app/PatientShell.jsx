import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Heart, Images, MessageCircle, Phone, Sun } from "lucide-react";
import Brand from "@/components/Brand";
import PatientDisplaySettings from "@/components/patient/PatientDisplaySettings";
import PatientSpaceSwitcher from "@/components/patient/PatientSpaceSwitcher";
import { PatientDisplayProvider } from "@/lib/PatientDisplayContext";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const DESTINATIONS = [
  { to: "/patient/today", label: "today", icon: Sun },
  { to: "/patient/memories", label: "memories", icon: Images },
  { to: "/patient/companion", label: "navTalkToAda", icon: MessageCircle },
  { to: "/patient/people", label: "people", icon: Heart },
];

/**
 * The screens that have something real to do with more room: a second column
 * of supporting content (Today) or a grid of cards that gains a column
 * (memories, people, activities). The home display is wider still and has
 * its own branch below.
 *
 * Everything else — a single memory, help and contacts, about me, writing a
 * memory, a voice check-in, an activity in progress — stays at reading width
 * at every size. A stretched paragraph is harder to read, not better used, so
 * those screens are deliberately not listed here. `/patient/memories/new` and
 * `/patient/memories/$memoryId` sit under `/patient/memories`, so the match
 * is on the exact path rather than a prefix.
 */
const WIDE_ROUTES = [
  "/patient/today",
  "/patient/memories",
  "/patient/people",
  "/patient/activities",
];

/**
 * The patient's shell: six destinations, very large touch targets, no
 * management controls and no system chrome to interpret. The display
 * preferences are provided here so every patient screen shares them.
 *
 * Two device facts are handled here rather than per screen:
 *
 * - Six destinations in one row do not fit on a phone. Measured in Chrome at
 *   390px, `flex-1` does not even divide the row evenly: a flex item's
 *   `min-width` is `auto`, so "My memories" refuses to shrink below 86px and
 *   the six together come to 421px in a 390px bar — the row overflows and
 *   Help is left 49px. The Marathi label for memories ("माझ्या आठवणी") is one
 *   unbreakable word and is wider still. So below 600px the bar is two rows
 *   of three: 107px a label at 320px, 125px+ on a normal phone, and nothing
 *   hidden — Today and Help keep their places, always, one tap away. From
 *   600px up all six sit in one row with room to spare.
 *
 *   This is a media query rather than `useViewport` because the server
 *   renders at `mobile`: branching in JS would show the six-across bar for
 *   one paint on exactly the devices that cannot take it.
 * - The bar is fixed, so it sits over the home indicator unless it carries
 *   `pb-safe` itself and the content above it is pushed clear with `pb-nav`.
 *
 * The home display is the one screen that drops the chrome. Measured on a
 * tablet on its side (1180x820), the header and the bar together take 240px
 * of an 820px screen and push the photograph and the people to call below
 * the fold — and on a screen propped up in a room that nobody is holding,
 * below the fold is the same as absent. It keeps one large labelled way back
 * to Today so nobody is stranded on it.
 */
export default function PatientShell({ children, role, spaces = [] }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { t } = useLanguage();
  const isCaregiverPreview = role && role !== "patient";
  const route = pathname.replace(/\/+$/, "");
  const wide = WIDE_ROUTES.includes(route);
  const container = wide ? "max-w-3xl lg:max-w-6xl" : "max-w-3xl";
  const gutter = "gutter-safe";

  // The bar's height is not a constant. It is two rows on a phone and one on
  // a tablet, and it grows with the patient's own text size and with a longer
  // Hindi or Marathi label. A fixed spacer was right for one of those cases
  // and left the last button of a page under the bar in the others, so the
  // content is pushed clear by what the bar actually measures.
  const navRef = useRef(null);
  const [navHeight, setNavHeight] = useState(0);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => setNavHeight(nav.offsetHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    measure();
    return () => observer.disconnect();
  }, [route]);
  // Keyboard focus and "scroll into view" must stop above the bar too, or a
  // focused control lands underneath it.
  useEffect(() => {
    if (!navHeight) return undefined;
    const root = document.documentElement;
    root.style.scrollPaddingBottom = `${navHeight + 16}px`;
    return () => { root.style.scrollPaddingBottom = ""; };
  }, [navHeight]);

  if (route === "/patient/home-display") {
    return (
      <PatientDisplayProvider>
        <div className="patient-shell min-h-dvh bg-background">
          <main
            id="patient-main"
            tabIndex="-1"
            className={cn(
              "mx-auto w-full max-w-6xl pt-[calc(0.5rem+env(safe-area-inset-top,0px))]",
              "pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]",
              gutter,
            )}
          >
            {/* The one control on an ambient screen, and it is at the top
                rather than after the content: measured on a tablet on its
                side the page still runs past the fold, and a way back that
                has to be scrolled to is a way back nobody finds. */}
            <div className="flex justify-end">
              <Link
                to="/patient/today"
                className="flex min-h-14 items-center gap-3 rounded-2xl border-2 border-border bg-card px-6 text-lg font-semibold text-foreground transition-colors hover:border-primary/40"
              >
                <Sun className="h-6 w-6 text-primary" strokeWidth={1.7} aria-hidden="true" />
                {t("today")}
              </Link>
            </div>
            {children}
          </main>
        </div>
      </PatientDisplayProvider>
    );
  }

  return (
    <PatientDisplayProvider>
      <div className="patient-shell min-h-dvh bg-background">
        <a
          href="#patient-main"
          // focus:min-h-11 and the inline-flex apply once it is visible: while
          // sr-only it is a 1px box by design, and only its focused size is a
          // target anyone can hit.
          className="sr-only fixed left-4 top-4 z-50 rounded-2xl bg-primary px-5 py-3 text-base font-semibold text-primary-foreground focus:not-sr-only focus:inline-flex focus:min-h-11 focus:items-center focus:outline-none focus:ring-4 focus:ring-ring"
        >
          {t("skipToTodaySContent")}
        </a>
        <header
          className={cn(
            // `px-safe`/`pt-safe` set padding outright, so they would wipe out
            // the gutter rather than add to it. These keep the gutter and only
            // grow it where the device actually intrudes — a notch beside the
            // screen in landscape, the status bar in a standalone window.
            "mx-auto flex w-full flex-wrap items-center justify-between gap-3 pb-2",
            gutter,
            "pt-[calc(1.5rem+env(safe-area-inset-top,0px))]",
            container,
          )}
        >
          <Brand size="sm" to="/patient/today" />
          {/* Help is not one destination among several. It is on every screen,
              in the same corner, and looks like what it is. Moments and
              Activities are reached from Today. */}
          <Link
            to="/patient/contacts"
            aria-current={route === "/patient/contacts" ? "page" : undefined}
            className="order-last flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-primary/40 bg-primary/[0.06] px-5 text-lg font-semibold text-foreground transition-colors hover:border-primary min-[600px]:order-none min-[600px]:w-auto"
          >
            <Phone className="h-6 w-6 text-primary" strokeWidth={1.8} aria-hidden="true" />
            {t("askHelp")}
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <PatientSpaceSwitcher spaces={spaces} />
            <Link
              to="/data"
              className="flex min-h-[3rem] items-center px-1 text-base font-medium text-muted-foreground hover:text-foreground"
            >
              {t("data")}
            </Link>
            <PatientDisplaySettings />
            {isCaregiverPreview ? (
              <Link
                to="/caregiver/dashboard"
                className="flex min-h-[3rem] items-center px-1 text-base font-medium text-muted-foreground hover:text-foreground"
              >
                {t("backCare")}
              </Link>
            ) : null}
          </div>
        </header>

        <main
          id="patient-main"
          tabIndex="-1"
          className={cn(
            "mx-auto w-full pb-nav pt-2",
            gutter,
            container,
          )}
          style={navHeight ? { paddingBottom: navHeight + 24 } : undefined}
        >
          {children}
          {/* Until the bar has been measured (the server render and the first
              paint) this spacer stands in for it: the two-row bar is about
              150px against the 88px `pb-nav` clears. */}
          {navHeight ? null : <div aria-hidden="true" className="h-16 min-[600px]:h-2" />}
        </main>

        <nav
          ref={navRef}
          aria-label={t("patientSections")}
          className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-border bg-card pb-safe pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
        >
          <div className="mx-auto grid w-full max-w-3xl grid-cols-4 min-[600px]:flex min-[600px]:items-stretch">
            {DESTINATIONS.map((item) => {
              const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-1 py-2 text-[0.95rem] transition-colors",
                    "min-[600px]:min-h-[5.25rem] min-[600px]:flex-1 min-[600px]:gap-1.5 min-[600px]:px-2 min-[600px]:py-3",
                    active ? "bg-primary/[0.06] text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="h-7 w-7 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  <span
                    className={cn(
                      "text-center text-[0.9rem] leading-tight min-[600px]:text-[0.95rem]",
                      active ? "font-semibold" : "font-medium",
                    )}
                  >
                    {t(item.label)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn("h-1 w-8 rounded-full", active ? "bg-primary" : "bg-transparent")}
                  />
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </PatientDisplayProvider>
  );
}
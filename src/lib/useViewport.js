import { useEffect, useState } from "react";

/**
 * Which device this is being used on, as a thing components can branch on.
 *
 * Tailwind's classes already handle most layout. This exists for the cases
 * where the *structure* differs rather than the arrangement: a dialog that
 * must be a bottom sheet on a phone and a centred card on a laptop, a table
 * that becomes cards, a navigation bar that becomes a rail. Those cannot be
 * expressed as class names on one tree.
 *
 * The ranges are the ones in docs/responsive-design-system.md:
 *
 *   compact   320–374   a small phone, one thumb, no room to spare
 *   mobile    375–599   the common phone
 *   tablet    600–839   a small tablet, or a phone in landscape
 *   large     840–1199  an iPad held in two hands - touch, but roomy
 *   desktop   1200–1599 a laptop with a pointer
 *   wide      1600+     a monitor; stop the text from running away
 *
 * SSR renders at `mobile` and the first client render matches it, so this
 * never causes a hydration mismatch: the real width arrives on the effect,
 * one paint later. Anything that must not shift should read `ready`.
 */

export const BREAKPOINTS = {
  compact: 320,
  mobile: 375,
  tablet: 600,
  large: 840,
  desktop: 1200,
  wide: 1600,
};

function nameFor(width) {
  if (width >= BREAKPOINTS.wide) return "wide";
  if (width >= BREAKPOINTS.desktop) return "desktop";
  if (width >= BREAKPOINTS.large) return "large";
  if (width >= BREAKPOINTS.tablet) return "tablet";
  if (width >= BREAKPOINTS.mobile) return "mobile";
  return "compact";
}

export function useViewport() {
  // The server has no width. It renders the phone layout, which is also the
  // safest thing to show for one paint on a slow device.
  const [state, setState] = useState({ width: 390, height: 844, name: "mobile", ready: false });

  useEffect(() => {
    const read = () =>
      setState({
        width: window.innerWidth,
        height: window.innerHeight,
        name: nameFor(window.innerWidth),
        ready: true,
      });
    read();
    window.addEventListener("resize", read);
    // Rotating a tablet fires resize on every browser worth supporting, but
    // orientationchange lands earlier on iOS and the difference is visible
    // mid-routine.
    window.addEventListener("orientationchange", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, []);

  const { width, height, name, ready } = state;
  return {
    width,
    height,
    name,
    ready,
    /** One thumb on a small phone. Nothing optional belongs on screen. */
    isCompact: name === "compact",
    /** Any phone. */
    isPhone: name === "compact" || name === "mobile",
    /** Touch, but with room: a tablet, or a phone turned sideways. */
    isTablet: name === "tablet" || name === "large",
    /** A pointer and a keyboard. */
    isDesktop: name === "desktop" || name === "wide",
    /** Landscape matters for the home display and for guided routines. */
    isLandscape: width > height,
  };
}

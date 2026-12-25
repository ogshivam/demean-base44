import { useEffect } from "react";
import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import { trackSignupConversion } from "@/lib/google-ads";
import { deviceStorage, sweepDrafts } from "@/lib/localDraft";

export const Route = createFileRoute("/_authed")({
  ssr: false,
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  const { user } = Route.useRouteContext();

  // Google Ads signup conversion. Base44 finishes signup off this app's own pages
  // (the OTP flow and Google/social sign-in both land back here authenticated), so
  // this is the first place a new account is visible - and the only conversion that
  // belongs in an effect. The 24h window keeps returning logins from being counted.
  useEffect(() => {
    if (typeof window === 'undefined' || !user || !user.id) return;
    // brand-new signup, not a returning login: created_date within the
    // delayed OTP/resend window (Google/social signups are near-instant)
    const createdDate = String(user.created_date || '');
    const createdDateUtc = /(?:Z|[+-]\d{2}:?\d{2})$/.test(createdDate)
      ? createdDate
      : createdDate + 'Z';
    const createdAtMs = Date.parse(createdDateUtc);
    const isNewSignup = Number.isFinite(createdAtMs) &&
      Date.now() - createdAtMs < 24 * 60 * 60 * 1000;
    const key = '_aw_signup_fired_' + user.id;
    if (!isNewSignup || localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    // The tag is loaded here and only here inside the care space: one event
    // when an account first appears, never a tag that follows the family
    // around their own screens. The key stays local - it is a deduplication
    // guard, not something that is sent anywhere.
    trackSignupConversion();
  }, [user]);

  // Unfinished forms kept on this device (src/lib/localDraft.js) are swept on
  // every signed-in load, not only when their own form is opened: expired
  // ones go, and so does anything a previous account left behind.
  useEffect(() => {
    if (user?.id) sweepDrafts(deviceStorage(), { userId: user.id });
  }, [user?.id]);

  return <Outlet />;
}
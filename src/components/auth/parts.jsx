import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoogleIcon } from "./GoogleIcon";
import { AppleIcon, FacebookIcon, MicrosoftIcon } from "./ProviderIcons";
import { signInWithProvider } from "@/lib/authMfaFlow";
import { returnToSearch } from "@/lib/authReturnTo";
import { useLanguage } from "@/lib/language";

// Small pieces the auth pages share.

export function AuthError({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
      {children}
    </div>
  );
}

export function SubmitButton({ busy, busyLabel, children, ...props }) {
  return (
    <Button type="submit" className="h-12 w-full font-medium" disabled={busy} {...props}>
      {busy ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

// Every provider sign-in goes through signInWithProvider, which hands an app
// that requires MFA back through /mfa instead of signing straight in.
const PROVIDERS = [
  { id: "google", labelKey: "continueWithGoogle", failedKey: "googleSignInFailed", Icon: GoogleIcon },
  { id: "apple", labelKey: "continueWithApple", failedKey: "appleSignInFailed", Icon: AppleIcon },
  { id: "facebook", labelKey: "continueWithFacebook", failedKey: "facebookSignInFailed", Icon: FacebookIcon },
  { id: "microsoft", labelKey: "continueWithMicrosoft", failedKey: "microsoftSignInFailed", Icon: MicrosoftIcon },
];

// All four stay on a phone, tighter rather than fewer: one of them is the only
// account a given relative has, and which one is not ours to guess.
export function ProviderButtons({ returnTo, onError }) {
  const { t } = useLanguage();
  return (
    <div className="mb-5 space-y-2 sm:mb-6 sm:space-y-3">
      {PROVIDERS.map(({ id, labelKey, failedKey, Icon }) => (
        <Button
          key={id}
          type="button"
          variant="outline"
          className="h-12 w-full text-sm font-medium"
          onClick={() => signInWithProvider(id, returnTo).catch((err) => onError(err.message || t(failedKey)))}
        >
          <Icon className="mr-2 h-5 w-5" />
          {t(labelKey)}
        </Button>
      ))}
    </div>
  );
}

export function OrDivider() {
  const { t } = useLanguage();
  return (
    <div className="relative mb-5 sm:mb-6">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card px-3 text-muted-foreground">{t("orDivider")}</span>
      </div>
    </div>
  );
}

// A link between auth screens that carries the way back (?returnTo=) along.
export function AuthLink({ to, returnTo, className = "font-medium text-primary hover:underline", children }) {
  return (
    <Link to={to} search={returnToSearch(returnTo)} className={className}>
      {children}
    </Link>
  );
}
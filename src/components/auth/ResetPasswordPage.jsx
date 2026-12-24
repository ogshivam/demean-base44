import { Link } from "@tanstack/react-router";
import { AlertTriangle, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/language";

// The /reset-password page; the reset email links here with ?token=.
export function ResetPasswordPage() {
  const { t } = useLanguage();
  // Read raw: the router's search parser would turn an all-digit token into a number.
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token"));
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("token")) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError(t("passwordsMismatch"));
      return;
    }
    setBusy(true);
    try {
      await base44.auth.resetPassword({ resetToken: token, newPassword: password });
      window.location.href = "/login";
    } catch (err) {
      setError(err.message || t("resetPasswordFailed"));
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout
        icon={AlertTriangle}
        title={t("invalidResetLinkTitle")}
        subtitle={t("invalidResetLinkSubtitle")}
        footer={
          <Link to="/forgot-password" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline sm:min-h-0">
            {t("requestNewLink")}
          </Link>
        }
      >
        <p className="text-center text-sm text-foreground">{t("incompleteResetLink")}</p>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout icon={Lock} title={t("newPassword")} subtitle={t("newPasswordSubtitle")}>
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="reset-password">{t("newPassword")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-password" type="password" autoComplete="new-password" autoFocus placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 scroll-mt-24 pl-10" required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="reset-confirm">{t("confirmPassword")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-confirm" type="password" autoComplete="new-password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 scroll-mt-24 pl-10" required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel={t("resettingBusy")}>
          {t("resetPassword")}
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}

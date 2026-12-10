import { UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/lib/useSignOut";
import { useLanguage } from "@/lib/language";
import { AuthLayout } from "./AuthLayout";

// Signed in to Base44, but not a user of this app (invite-only apps).
export function UserNotRegistered() {
  const { t } = useLanguage();
  const logout = useSignOut();
  return (
    <AuthLayout icon={UserX} title={t("accessNotGrantedTitle")} subtitle={t("accountNotRegistered")}>
      <p className="mb-6 text-center text-sm text-foreground">{t("askAppOwnerInvite")}</p>
      <Button variant="outline" className="h-12 w-full font-medium" onClick={logout}>
        {t("signout")}
      </Button>
    </AuthLayout>
  );
}

import { useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendTestPush } from "@/lib/fns/push";
import { usePushNotifications } from "@/lib/usePushNotifications";
import { useLanguage } from "@/lib/language";

export default function NotificationSetup() {
  const { t } = useLanguage();
  const { status, reason, diagnostic, needsInstall, enable } = usePushNotifications();
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState("");

  if (status === "checking") return null;

  const runTest = async () => {
    setTesting(true);
    setTested("");
    try {
      const result = await sendTestPush();
      // result.reason is English server copy ("Quiet hours.", "Nobody to
      // notify."), so it is not shown; the translated sentence stands.
      setTested(result.sent ? t("pushSentTop") : t("pushCouldNotSend"));
    } catch (error) {
      setTested(t("pushCouldNotSend"));
    } finally {
      setTesting(false);
    }
  };

  if (status === "on") {
    return (
      <section className="rounded-3xl border border-primary/25 bg-primary/[0.04] px-6 py-5">
        <p className="flex items-center gap-3 text-lg font-medium text-foreground">
          <BellRing className="h-6 w-6 text-primary" strokeWidth={1.8} />
          {t("notificationsOn")}
        </p>
        <Button
          variant="outline"
          className="mt-3 min-h-[3rem] rounded-full px-5 text-base"
          onClick={runTest}
          disabled={testing}
        >
          {testing ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
          {t("sendATest")}
        </Button>
        {tested ? (
          <p role="status" className="mt-2 text-base leading-relaxed text-muted-foreground">
            {tested}
          </p>
        ) : null}
      </section>
    );
  }

  const canEnable = status === "off" || status === "working" || status === "error";

  return (
    <section className="rounded-3xl border border-border bg-card px-6 py-6">
      <p className="flex items-center gap-3 text-lg font-semibold text-foreground">
        <Bell className="h-6 w-6 text-accent" strokeWidth={1.8} />
        {t("getQuietNotification")}
      </p>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        {needsInstall
          ? t("iosAddToHomeScreen")
          : reason || t("notifFamilyCanTell")}
      </p>

      {canEnable ? (
        <Button
          className="mt-4 min-h-[3.5rem] w-full rounded-2xl text-lg font-semibold"
          onClick={enable}
          disabled={status === "working"}
        >
          {status === "working" ? (
            <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Bell className="mr-2 h-5 w-5" strokeWidth={2} />
          )}
          {t("turnOnNotifications")}
        </Button>
      ) : null}

      {diagnostic ? (
        <p className="mt-3 break-words rounded-xl bg-secondary px-3 py-2 font-mono text-xs leading-relaxed text-muted-foreground">
          {diagnostic}
        </p>
      ) : null}

      {status === "blocked" ? (
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          {t("notificationsBlocked")}
        </p>
      ) : null}
    </section>
  );
}
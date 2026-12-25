import { useEffect } from "react";
import { useLanguage } from "@/lib/language";

const minutesOf = (timeOfDay) => {
  const [hours, minutes] = String(timeOfDay || "00:00").split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

/** The current minute in the care space's own time zone, not the device's. */
const minutesNow = (timeZone) => {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const value = (type) => Number(parts.find((part) => part.type === type)?.value || 0);
    return (value("hour") % 24) * 60 + value("minute");
  } catch {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }
};

/**
 * How late a reminder may still be nudged. The tick runs every 30s, but a
 * backgrounded mobile tab is throttled to 60s or worse, so matching the exact
 * minute dropped the nudge entirely whenever that minute was never sampled.
 * A window means a throttled tab still fires, and the bound keeps a 06:00
 * reminder from going off at 23:00 when the tab finally wakes.
 */
const CATCH_UP_MINUTES = 10;

/**
 * The nudge at the moment a reminder falls due, while the app is open — the
 * delivery that needs no server schedule. A reminder the dispatcher already
 * sent today, one the patient has already marked done, or one announced once
 * in this session, stays quiet.
 */
export default function ReminderNudge({ reminders, timezone }) {
  const { t } = useLanguage();
  useEffect(() => {
    if (!reminders?.length) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!("serviceWorker" in navigator)) return;

    const announced = new Set();

    const tick = async () => {
      const minutes = minutesNow(timezone);
      for (const reminder of reminders) {
        if (reminder.delivered_today || announced.has(reminder.id)) continue;
        // Already marked done by the patient — nudging again only confuses.
        if (reminder.acknowledged_today) continue;
        // A reminder put off for later stays quiet until its new time.
        if (reminder.snoozed_until && new Date(reminder.snoozed_until).getTime() > Date.now()) continue;
        const due = minutesOf(reminder.time_of_day);
        if (minutes < due || minutes - due > CATCH_UP_MINUTES) continue;
        announced.add(reminder.id);
        try {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification(reminder.title, {
            body: reminder.note || t("itIsTime"),
            tag: `reminder-${reminder.id}`,
            data: { url: "/patient/today" },
          });
        } catch {
          // A device that cannot show notifications still shows the list.
        }
      }
    };

    const timer = setInterval(tick, 30000);
    tick();
    return () => clearInterval(timer);
  }, [reminders, timezone]);

  return null;
}
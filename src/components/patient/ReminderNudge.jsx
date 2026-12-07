import { useEffect, useRef } from "react";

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
 * The nudge at the moment a reminder falls due, while the app is open — the
 * delivery that needs no server schedule. A reminder the dispatcher already
 * sent today, or one announced once in this session, stays quiet.
 */
export default function ReminderNudge({ reminders, timezone }) {
  const announced = useRef(new Set());
  useEffect(() => {
    if (!reminders?.length) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!("serviceWorker" in navigator)) return;

    const tick = async () => {
      const minutes = minutesNow(timezone);
      for (const reminder of reminders) {
        const occurrence = `${reminder.id}:${reminder.snoozed_until || new Intl.DateTimeFormat("en-CA", { timeZone: timezone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}`;
        if (reminder.acknowledged_today || (reminder.delivered_today && !reminder.snoozed_until) || announced.current.has(occurrence)) continue;
        // A reminder put off for later stays quiet until its new time.
        const age = reminder.snoozed_until ? (Date.now() - new Date(reminder.snoozed_until).getTime()) / 60000 : minutes - minutesOf(reminder.time_of_day);
        if (!Number.isFinite(age) || age < 0 || age >= 10) continue;
        try {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification("A gentle reminder", {
            body: "Something for today is ready when you are.",
            tag: `reminder-${reminder.id}`,
            data: { url: "/patient/today" },
          });
          announced.current.add(occurrence);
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

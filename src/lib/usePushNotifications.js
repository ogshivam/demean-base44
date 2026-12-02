import { useCallback, useEffect, useState } from "react";
import { getPushSetup, savePushSubscription } from "@/lib/fns/push";

const SW_URL = "/api/push-sw";
const SW_SCOPE = "/";

function urlBase64ToUint8Array(base64String) {
  const padded = base64String + "=".repeat((4 - (base64String.length % 4)) % 4);
  const normalised = padded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalised);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** A worker has to be active before it can be subscribed. */
function waitForActivation(registration) {
  if (registration.active) return Promise.resolve();
  const worker = registration.installing || registration.waiting;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 4000);
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function findExistingSubscription() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  for (const registration of registrations) {
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) return subscription;
  }
  return null;
}

/**
 * Whether this phone can receive notifications, and turning them on.
 * Everything browser-specific stays inside effects and handlers.
 */
export function usePushNotifications() {
  const [status, setStatus] = useState("checking");
  const [reason, setReason] = useState("");
  const [needsInstall, setNeedsInstall] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;

    const ua = navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed =
      window.matchMedia?.("(display-mode: standalone)").matches === true || window.navigator.standalone === true;

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setNeedsInstall(isIos && !installed);
      setStatus("unsupported");
      setReason(
        isIos && !installed
          ? "On iPhone, notifications only work once Demean is added to the Home Screen."
          : "This browser cannot show notifications.",
      );
      return;
    }

    setNeedsInstall(false);

    if (Notification.permission === "denied") {
      setStatus("blocked");
      setReason("Notifications are blocked for Demean in this browser.");
      return;
    }

    try {
      const subscription = await findExistingSubscription();
      if (subscription && Notification.permission === "granted") {
        setStatus("on");
        setReason("");
      } else {
        setStatus("off");
        setReason("");
      }
    } catch {
      setStatus("off");
      setReason("");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    setStatus("working");
    setReason("");
    try {
      // Asked first, while the tap is still the reason for it.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("blocked");
        setReason("Notifications were not allowed.");
        return;
      }

      const setup = await getPushSetup();

      let registration;
      try {
        registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
      } catch {
        registration = await navigator.serviceWorker.register(SW_URL);
      }
      await waitForActivation(registration);

      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(setup.public_key),
        }));

      const json = subscription.toJSON();
      await savePushSubscription({
        data: { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
      });

      setStatus("on");
    } catch (error) {
      setStatus("error");
      setReason(error?.message || "Notifications could not be turned on.");
    }
  }, []);

  return { status, reason, needsInstall, enable, refresh };
}
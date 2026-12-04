import { useCallback, useEffect, useState } from "react";
import { getPushSetup, savePushSubscription } from "@/lib/fns/push";

const SW_URL = "/api/push-sw";
const SW_SCOPE = "/";
const ACTIVATION_TIMEOUT_MS = 8000;

function urlBase64ToUint8Array(base64String) {
  const padded = base64String + "=".repeat((4 - (base64String.length % 4)) % 4);
  const normalised = padded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalised);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * A worker has to be active before it can be subscribed. This rejects rather
 * than resolving on timeout — subscribing against a worker that never started
 * produces a misleading error from the browser.
 */
function waitForActivation(registration) {
  if (registration.active) return Promise.resolve();
  const worker = registration.installing || registration.waiting;
  if (!worker) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error("The background helper did not start in time."), { name: "ActivationTimeout" }));
    }, ACTIVATION_TIMEOUT_MS);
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
 * Names the stage that failed and keeps the browser's own error, so a failure is
 * never replaced by a generic sentence. `technical` holds only the error name and
 * message — never a key, endpoint or patient content.
 */
function describeFailure(stage, error) {
  const name = error?.name || "Error";
  const raw = error?.message || String(error || "");
  const technical = `${stage} / ${name}: ${raw}`.slice(0, 220);

  let message = "Notifications could not be turned on.";
  if (stage === "secure-context") {
    message = "Notifications need a secure (https) connection.";
  } else if (stage === "config") {
    message = "This care space has no notification key configured yet, so nothing could be set up.";
  } else if (stage === "sw-register") {
    message = "This browser would not load the background helper that receives notifications.";
  } else if (stage === "sw-activate") {
    message = "The background helper did not start. Close Demean's other tabs and try again.";
  } else if (stage === "subscribe") {
    if (name === "InvalidAccessError") {
      message = "This browser rejected the notification key.";
    } else if (/push service error/i.test(raw)) {
      message =
        "This browser's own push service refused the request. Brave, and Chrome builds without Google services, block it — Chrome, Edge, Firefox, or Safari on iPhone (added to the Home Screen) work.";
    } else if (name === "NotAllowedError") {
      message = "This browser blocked notifications for Demean.";
    } else {
      message = "This browser refused the notification subscription.";
    }
  } else if (stage === "save") {
    message = "The phone created a subscription but it could not be saved to your care space.";
  }
  return { message, technical, stage };
}

/**
 * Whether this phone can receive notifications, and turning them on.
 * Everything browser-specific stays inside effects and handlers.
 */
export function usePushNotifications() {
  const [status, setStatus] = useState("checking");
  const [reason, setReason] = useState("");
  const [diagnostic, setDiagnostic] = useState("");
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
          : "This browser cannot show notifications. Your reminders still appear on Today.",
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
    setDiagnostic("");

    let stage = "secure-context";
    try {
      if (!window.isSecureContext) throw Object.assign(new Error("Insecure context"), { name: "InsecureContext" });

      stage = "permission";
      // Asked first, while the tap is still the reason for it.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("blocked");
        setReason("Notifications were not allowed.");
        return;
      }

      stage = "config";
      const setup = await getPushSetup();
      if (!setup?.public_key) throw Object.assign(new Error("No key returned"), { name: "MissingKey" });

      stage = "sw-register";
      const registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });

      stage = "sw-activate";
      await waitForActivation(registration);

      stage = "subscribe";
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(setup.public_key),
        }));

      stage = "save";
      const json = subscription.toJSON();
      await savePushSubscription({
        data: { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
      });

      setStatus("on");
    } catch (error) {
      const detail = describeFailure(stage, error);
      // Stage and error name only — never a key, endpoint, or patient content.
      console.warn("[push] registration failed", detail.stage, detail.technical);
      setStatus("error");
      setReason(detail.message);
      setDiagnostic(detail.technical);
    }
  }, []);

  return { status, reason, diagnostic, needsInstall, enable, refresh };
}
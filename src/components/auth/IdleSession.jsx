import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useSignOut } from "@/lib/useSignOut";
import { idleState, VOICE_ACTIVITY_EVENT } from "@/lib/idle-session";

/** Shared devices should not leave a care-space session open indefinitely. */
export function IdleSession() {
  const { isAuthenticated } = useAuth();
  const signOut = useSignOut();
  const signOutRef = useRef(signOut);
  const continueRef = useRef(() => {});
  signOutRef.current = signOut;
  const [warning, setWarning] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let lastActivity = Date.now();
    let stopped = false;
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("demean:session-activity");
    const activity = (broadcast = true) => {
      lastActivity = Date.now();
      setWarning(false);
      if (broadcast) channel?.postMessage("active");
    };
    const onActivity = () => activity();
    continueRef.current = onActivity;
    if (channel) channel.onmessage = () => activity(false);
    const events = ["pointerdown", "keydown", "touchstart"];
    events.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    window.addEventListener(VOICE_ACTIVITY_EVENT, onActivity);
    const check = () => {
      const state = idleState(lastActivity);
      setWarning(state === "warning");
      if (state === "expired" && !stopped) {
        stopped = true;
        signOutRef.current();
      }
    };
    const timer = window.setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      events.forEach((event) => window.removeEventListener(event, onActivity));
      window.removeEventListener(VOICE_ACTIVITY_EVENT, onActivity);
      document.removeEventListener("visibilitychange", check);
      channel?.close();
      continueRef.current = () => {};
    };
  }, [isAuthenticated]);

  if (!warning) return null;
  return <div role="alert" className="fixed inset-x-4 bottom-4 z-[100] mx-auto max-w-xl rounded-xl border border-amber-300 bg-white p-4 text-slate-900 shadow-xl">
    For your privacy, you will be signed out in about two minutes unless you continue using Demean.
    <button type="button" className="ml-3 rounded-md bg-slate-900 px-4 py-2 text-white" onClick={() => continueRef.current()}>Stay signed in</button>
  </div>;
}

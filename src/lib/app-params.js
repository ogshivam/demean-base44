import { getAccessToken } from "@base44/sdk";

const isBrowser = typeof window !== "undefined";

const isClearAccessTokenRequested = () =>
  isBrowser && new URLSearchParams(window.location.search).get("clear_access_token") === "true";

const clearStoredAccessToken = () => {
  window.localStorage.removeItem("base44_access_token");
  window.localStorage.removeItem("token");
};

// Where a platform hand-off is allowed to carry ?access_token=. The SDK writes
// that parameter straight into localStorage, so on any other route a crafted
// link would silently replace the signed-in session with the sender's own - a
// caregiver clicking it would go on writing memories into someone else's care
// space with nothing on screen to show it. Base44 lands its hand-off on the app
// root, so the parameter is honoured there and nowhere else.
const HANDOFF_PATHS = new Set(["/", "/auth/callback"]);

/** Exported for its own test: no DOM, no SDK. */
export const isHandoffPath = (pathname) => HANDOFF_PATHS.has(String(pathname || ""));

const dropUnexpectedAccessToken = () => {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("access_token") || isHandoffPath(url.pathname)) return;
  url.searchParams.delete("access_token");
  // replaceState keeps the stored session and the history entry intact; only
  // the parameter goes, before the SDK ever gets to read it.
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
};

export function getAppParams() {
  if (isClearAccessTokenRequested()) clearStoredAccessToken();
  if (isBrowser) dropUnexpectedAccessToken();
  return {
    appId: import.meta.env.VITE_BASE44_APP_ID,
    token: isBrowser ? getAccessToken() : null,
    functionsVersion: (isBrowser && new URLSearchParams(window.location.search).get("functions_version")?.trim()) || import.meta.env.VITE_BASE44_FUNCTIONS_VERSION,
    appBaseUrl: import.meta.env.VITE_BASE44_APP_BASE_URL,
  };
}

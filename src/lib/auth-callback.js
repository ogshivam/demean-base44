const STORAGE_KEY = "demean:auth-callback";
const NONCE_PARAM = "demean_auth_state";
const MAX_AGE_MS = 10 * 60 * 1000;

// Bind a URL-token handoff to a sign-in initiated in this tab. Keep the
// original return path, search and fragment for the platform's redirect.
export function beginAuthCallback(win, returnTo) {
  const destination = new URL(returnTo, win.location.origin);
  if (destination.origin !== win.location.origin) throw new Error("Invalid sign-in destination");
  const nonce = crypto.randomUUID();
  win.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ nonce, created: Date.now() }));
  destination.searchParams.set(NONCE_PARAM, nonce);
  return destination.pathname + destination.search + destination.hash;
}

export function acceptAuthCallback(win) {
  const url = new URL(win.location.href);
  const token = url.searchParams.get("access_token");
  if (!token && !url.searchParams.has(NONCE_PARAM)) return;
  let pending;
  try { pending = JSON.parse(win.sessionStorage.getItem(STORAGE_KEY) || "null"); } catch { pending = null; }
  const valid = Boolean(token && pending?.nonce && pending.nonce === url.searchParams.get(NONCE_PARAM)
    && Date.now() - pending.created >= 0 && Date.now() - pending.created <= MAX_AGE_MS);
  if (token || url.searchParams.has(NONCE_PARAM)) win.sessionStorage.removeItem(STORAGE_KEY);
  if (!valid) url.searchParams.delete("access_token");
  url.searchParams.delete(NONCE_PARAM);
  win.history.replaceState(win.history.state, "", url.pathname + url.search + url.hash);
}

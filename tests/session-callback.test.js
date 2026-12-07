import { test } from "node:test";
import assert from "node:assert/strict";
import { beginAuthCallback, acceptAuthCallback } from "../src/lib/auth-callback.js";

function browser(url) {
  const data = new Map();
  const location = new URL(url);
  return { location, sessionStorage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) }, history: { replaceState: (_s, _t, value) => { const next = new URL(value, location); location.href = next.href; } } };
}

test("rejects unsolicited token without changing other return parameters", () => {
  const win = browser("https://example.test/patient/today?access_token=attacker&keep=1#section");
  acceptAuthCallback(win);
  assert.equal(win.location.search, "?keep=1");
  assert.equal(win.location.hash, "#section");
});

test("callback nonce is tab-bound, expires and is consumed once", () => {
  const win = browser("https://example.test/login");
  const destination = beginAuthCallback(win, "/patient/today?keep=1#section");
  const callback = new URL(destination, win.location.origin);
  callback.searchParams.set("access_token", "legitimate");
  win.location.href = callback.href;
  acceptAuthCallback(win);
  assert.equal(win.location.searchParams.get("access_token"), "legitimate");
  assert.equal(win.location.searchParams.get("keep"), "1");
  assert.equal(win.location.hash, "#section");
  win.location.href = callback.href;
  acceptAuthCallback(win);
  assert.equal(win.location.searchParams.has("access_token"), false);
});

test("rejects expired state and a callback opened in another tab", () => {
  const win = browser("https://example.test/login");
  const destination = beginAuthCallback(win, "/patient/today");
  const callback = new URL(destination, win.location.origin);
  callback.searchParams.set("access_token", "token");
  const otherTab = browser(callback.href);
  acceptAuthCallback(otherTab);
  assert.equal(otherTab.location.searchParams.has("access_token"), false);
  const pending = JSON.parse(win.sessionStorage.getItem("demean:auth-callback"));
  pending.created -= 11 * 60 * 1000;
  win.sessionStorage.setItem("demean:auth-callback", JSON.stringify(pending));
  win.location.href = callback.href;
  acceptAuthCallback(win);
  assert.equal(win.location.searchParams.has("access_token"), false);
});

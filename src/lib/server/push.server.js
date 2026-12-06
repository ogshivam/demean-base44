/**
 * Web Push, written on WebCrypto so it runs on the worker runtime.
 * VAPID signs the request; the body is encrypted per RFC 8291 (aes128gcm).
 * Nothing here touches entities — see the helpers at the bottom.
 */

import { readSecret } from "@/lib/server/secrets.server";
import { listEnabledPushSubscriptions } from "@/lib/push-subscriptions";

const encoder = new TextEncoder();

export function b64urlEncode(bytes) {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(value) {
  const normalised = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalised + "=".repeat((4 - (normalised.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concat(...parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, data));
}

// HKDF-Expand with SHA-256: T(1) = HMAC(PRK, info || 0x01)
async function hkdfExpand(prk, info, length) {
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length);
}

/** RFC 8291: encrypt one record for a subscription's p256dh / auth pair. */
export async function encryptPushPayload(payload, p256dh, auth) {
  const uaPublic = b64urlDecode(p256dh);
  const authSecret = b64urlDecode(auth);

  const ephemeral = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));

  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, ephemeral.privateKey, 256),
  );

  const prkKey = await hmac(authSecret, shared);
  const ikm = await hkdfExpand(
    prkKey,
    concat(encoder.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic),
    32,
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = await hkdfExpand(prk, concat(encoder.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])), 16);
  const nonce = await hkdfExpand(prk, concat(encoder.encode("Content-Encoding: nonce"), new Uint8Array([0])), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plaintext = concat(encoder.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plaintext));

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);

  return concat(salt, recordSize, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}

async function vapidHeaders(privateJwk, publicKey, audience) {
  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(privateJwk),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = b64urlEncode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64urlEncode(
    encoder.encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: "mailto:care@demean.app",
      }),
    ),
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(`${header}.${claims}`)),
  );
  return { authorization: `vapid t=${header}.${claims}.${b64urlEncode(signature)}, k=${publicKey}` };
}

/**
 * A Web Push endpoint is only ever a browser vendor's push service. Anything
 * else is not a subscription this app can use, and is never fetched from here —
 * otherwise a stored endpoint would turn the server into an open request proxy.
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "web.push.apple.com",
  "push.services.mozilla.com",
  "notify.windows.com",
];

export function isAllowedPushEndpoint(endpoint) {
  let url;
  try {
    url = new URL(String(endpoint));
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/** One delivery. Returns what happened so the caller can report it honestly. */
export async function sendWebPush(config, subscription, payload) {
  if (!isAllowedPushEndpoint(subscription.endpoint)) {
    return { ok: false, expired: true, reason: "This device is no longer subscribed." };
  }
  const audience = new URL(subscription.endpoint).origin;
  const body = await encryptPushPayload(payload, subscription.p256dh, subscription.auth);
  const headers = {
    ...(await vapidHeaders(config.private_key_jwk, config.public_key, audience)),
    "content-encoding": "aes128gcm",
    "content-type": "application/octet-stream",
    ttl: "900",
    urgency: "high",
  };

  const response = await fetch(subscription.endpoint, { method: "POST", headers, body });
  if (response.status >= 200 && response.status < 300) return { ok: true };
  if (response.status === 404 || response.status === 410) return { ok: false, expired: true, reason: "This device is no longer subscribed." };
  // Only the status is passed on — never the remote service's response text.
  return { ok: false, reason: `The notification service answered ${response.status}.` };
}

/** A pasted secret often keeps the quotes it was copied with; unwrap one layer. */
function parseJwk(raw) {
  let value = String(raw).trim();
  const quoted =
    value.length > 1 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")));
  if (quoted) value = value.slice(1, -1).trim();
  return JSON.parse(value);
}

/**
 * The app's VAPID pair, read from platform secrets and never from a record.
 * The public half is derived from the private JWK's own coordinates, so the two
 * can never drift apart and no second copy of the key exists anywhere.
 */
export function ensurePushConfig() {
  const raw = readSecret("VAPID_PRIVATE_JWK");
  if (!raw) throw new Error("Notifications are not configured yet.");

  let jwk;
  try {
    jwk = parseJwk(raw);
  } catch {
    throw new Error("Notifications are not configured correctly.");
  }
  if (jwk?.kty !== "EC" || jwk?.crv !== "P-256" || !jwk?.x || !jwk?.y || !jwk?.d) {
    throw new Error("Notifications are not configured correctly.");
  }

  const rawPublic = concat(new Uint8Array([4]), b64urlDecode(jwk.x), b64urlDecode(jwk.y));
  // Hand the signer the normalised key, never the raw secret text.
  return { public_key: b64urlEncode(rawPublic), private_key_jwk: JSON.stringify(jwk) };
}

/**
 * Deliver to a set of stored subscriptions. Never throws: a push that cannot be
 * sent must not fail the thing that asked for it.
 */
export async function sendToSubscriptions(base44, config, subscriptions, payload) {
  const db = base44.asServiceRole.entities;
  let sent = 0;
  let reason = "";

  for (const subscription of subscriptions) {
    try {
      const result = await sendWebPush(config, subscription, payload);
      if (result.ok) {
        sent += 1;
        await db.PushSubscription.update(subscription.id, {
          last_sent_at: new Date().toISOString(),
          last_error: "",
        });
      } else if (result.expired) {
        await db.PushSubscription.delete(subscription.id);
      } else {
        reason = result.reason || reason;
        await db.PushSubscription.update(subscription.id, { last_error: result.reason || "Delivery failed." });
      }
    } catch (error) {
      reason = error?.message || "Delivery failed.";
    }
  }

  return { sent, failed: subscriptions.length - sent, reason };
}

/** Tell one person's devices about something, without ever failing the caller. */
export async function notifyUserDevices(base44, careSpaceId, userId, payload) {
  try {
    if (!userId) return { sent: 0 };
    const subscriptions = await listEnabledPushSubscriptions(base44.asServiceRole.entities, careSpaceId, userId);
    if (!subscriptions.length) return { sent: 0, reason: "No registered devices." };
    const config = ensurePushConfig();
    return await sendToSubscriptions(base44, config, subscriptions, payload);
  } catch {
    return { sent: 0, failed: 1, reason: "Push delivery unavailable." };
  }
}
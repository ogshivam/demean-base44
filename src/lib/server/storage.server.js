/**
 * Where a stored file link is allowed to point.
 *
 * A member can type any string into a file field, and the server later fetches
 * those links while building an export. So a link is only ever used when it
 * belongs to this app's own media storage — never an arbitrary host.
 */
const STORAGE_HOSTS = ["media.base44.com", "static.wixstatic.com"];

export function isAppStorageUrl(value) {
  let url;
  try {
    url = new URL(String(value));
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  return STORAGE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}
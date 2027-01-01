/**
 * The identity of a revision's content.
 *
 * An approval is recorded against a hash rather than a revision number, because
 * a number is something a caller sends and a hash is something the content is.
 * Editing a body changes the hash, so a sign-off taken yesterday stops covering
 * the text as it stands today, and `approvalCoversContent` refuses to publish
 * it. That is the "old approval must not authorize newly edited content" rule,
 * expressed as a value rather than as a procedure somebody has to remember.
 *
 * SHA-256 via Web Crypto, which `workerd`, Node and the browser all provide.
 * Async, which is why this is not part of the synchronous validator.
 */

/** Only the fields a reader sees. Re-ordering keys must not change the hash. */
export function canonicalContent(record) {
  const image = record?.image
    ? { src: record.image.src, alt: record.image.alt, width: record.image.width, height: record.image.height }
    : null;

  return JSON.stringify([
    String(record?.slug || ""),
    String(record?.category || ""),
    String(record?.title || ""),
    String(record?.description || ""),
    String(record?.author || ""),
    String(record?.body || ""),
    (Array.isArray(record?.sources) ? record.sources : []).map((source) => [
      String(source?.name || ""),
      String(source?.url || ""),
      String(source?.publisher || ""),
      String(source?.retrievedOn || ""),
    ]),
    (Array.isArray(record?.claims) ? record.claims : []).map((claim) => [String(claim?.claim || ""), String(claim?.sourceUrl || "")]),
    (Array.isArray(record?.related) ? record.related : []).map(String),
    image,
  ]);
}

export async function contentHash(record) {
  const bytes = new TextEncoder().encode(canonicalContent(record));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

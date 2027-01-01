/**
 * JSON-LD that cannot close its own script tag.
 *
 * `JSON.stringify` escapes nothing HTML cares about, so a title containing
 * `</script>` ends the block early and everything after it is parsed as markup.
 * The validator rejects such a title, but the serializer must be safe on its
 * own: a renderer that depends on validation having happened is one import bug
 * away from an injection, and the fix costs four replacements.
 *
 * `\u003c` and friends are valid JSON escapes, so the payload still parses as
 * the same object for a crawler.
 */
export function safeJsonLd(payload) {
  return JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Replace named placeholders without interpreting family-entered values as markup. */
export function formatMessage(template, params = {}) {
  return String(template ?? "").replace(/\{\{(\w+)\}\}/g, (match, key) =>
    params != null && Object.hasOwn(params, key) ? String(params[key]) : match,
  );
}

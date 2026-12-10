import en from "@/locales/en.json";
import hi from "@/locales/hi.json";
import mr from "@/locales/mr.json";

const words = { en, hi, mr };

// The last `|| ""` is not belt-and-braces: a key can now arrive from a server
// function (today.js returns greeting_key), and a stale cached response or an
// older deployed version supplies none. Without it, `undefined.replace` would
// white-screen the patient's Today screen.
//
// No React import here on purpose: server functions (companion.js) need the
// same lookup for text they generate outside any component.
export const translate = (language, key, params = {}) =>
  (words[language]?.[key] || words.en[key] || key || "").replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );

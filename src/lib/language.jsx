import { createContext, useContext, useEffect, useId, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

import en from "@/locales/en.json";
import hi from "@/locales/hi.json";
import mr from "@/locales/mr.json";

const words = { en, hi, mr };

// The last `|| ""` is not belt-and-braces: a key can now arrive from a server
// function (today.js returns greeting_key), and a stale cached response or an
// older deployed version supplies none. Without it, `undefined.replace` would
// white-screen the patient's Today screen.
const translate = (language, key, params = {}) => (words[language]?.[key] || words.en[key] || key || "").replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match);

const LanguageContext = createContext({ language: "en", setLanguage: () => {}, t: (key, params) => translate("en", key, params) });
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const { user } = useAuth();
  const [language, setLanguage] = useState("en");
  useEffect(() => {
    try { const saved = localStorage.getItem("demean-language"); if (words[saved]) setLanguage(saved); } catch { /* Device storage is optional. */ }
  }, []);
  useEffect(() => {
    if (user?.preferred_language && words[user.preferred_language]) setLanguage(user.preferred_language);
  }, [user?.id, user?.preferred_language]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const selectLanguage = (value) => {
    if (!words[value]) return;
    setLanguage(value);
    try { localStorage.setItem("demean-language", value); } catch { /* Keep the preference for this visit. */ }
    if (user) base44.auth.updateMe({ preferred_language: value }).catch(() => toast.error("Language was changed on this device but could not be saved to your account."));
  };
  return <LanguageContext.Provider value={{ language, setLanguage: selectLanguage, t: (key, params) => translate(language, key, params) }}>{children}</LanguageContext.Provider>;
}

export function LanguageSelect() {
  const { language, setLanguage, t } = useLanguage();
  const id = useId();
  return <div className="text-foreground">
    <label className="block text-xs font-medium" htmlFor={id}>{t("language")}</label>
    <select id={id} value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1 min-h-11 rounded-lg border border-border bg-card px-3 text-sm text-card-foreground">
      <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option>
    </select>
    {language !== "en" ? <p className="mt-1 max-w-52 text-xs leading-relaxed">{t("partial")}</p> : null}
  </div>;
}

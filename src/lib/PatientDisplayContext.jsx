import { createContext, useContext, useEffect, useMemo, useState } from "react";

/**
 * The patient's own display preferences: how large text is and whether the
 * screen is in high contrast. Both are stored on this device and re-applied on
 * every patient screen, so the choice survives navigation and a later visit.
 */

const STORAGE_KEY = "demean:patient-display";

// Scaling the document root lets every existing rem-based size — text, spacing,
// buttons, dialogs — grow together, so no styling is duplicated per size.
const TEXT_SIZE_SCALE = {
  standard: "100%",
  large: "112.5%",
  xlarge: "125%",
};

const DEFAULTS = { textSize: "standard", contrast: false };

const PatientDisplayContext = createContext({
  ...DEFAULTS,
  ready: false,
  setTextSize: () => {},
  setContrast: () => {},
});

export function usePatientDisplay() {
  return useContext(PatientDisplayContext);
}

export function PatientDisplayProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [ready, setReady] = useState(false);

  // The saved choice is read after mount, so the server's markup and the first
  // client render agree.
  useEffect(() => {
    let saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    } catch {
      saved = null;
    }
    if (saved) {
      setSettings({
        textSize: TEXT_SIZE_SCALE[saved.textSize] ? saved.textSize : DEFAULTS.textSize,
        contrast: saved.contrast === true,
      });
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.style.fontSize = TEXT_SIZE_SCALE[settings.textSize] || TEXT_SIZE_SCALE.standard;
    root.setAttribute("data-patient-text-size", settings.textSize);
    if (settings.contrast) root.setAttribute("data-patient-contrast", "high");
    else root.removeAttribute("data-patient-contrast");
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // A device that refuses storage still keeps the choice for this visit.
    }
  }, [ready, settings]);

  // Leaving the patient screens puts the rest of the app back as it was.
  useEffect(() => {
    return () => {
      const root = document.documentElement;
      root.style.fontSize = "";
      root.removeAttribute("data-patient-text-size");
      root.removeAttribute("data-patient-contrast");
    };
  }, []);

  const value = useMemo(
    () => ({
      ...settings,
      ready,
      setTextSize: (textSize) => setSettings((current) => ({ ...current, textSize })),
      setContrast: (contrast) => setSettings((current) => ({ ...current, contrast })),
    }),
    [settings, ready],
  );

  return <PatientDisplayContext.Provider value={value}>{children}</PatientDisplayContext.Provider>;
}
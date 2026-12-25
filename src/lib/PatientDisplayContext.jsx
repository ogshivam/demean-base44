import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { DISPLAY_DEFAULTS, PATIENT_DISPLAY_KEY, TEXT_SIZE_SCALE, parseDisplayPreference } from "@/lib/patientDisplay";

/**
 * The patient's own display preferences: how large text is and whether the
 * screen is in high contrast. Both are stored on this device and re-applied on
 * every patient screen, so the choice survives navigation and a later visit.
 */

const DEFAULTS = DISPLAY_DEFAULTS;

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
    let raw = null;
    try {
      raw = window.localStorage.getItem(PATIENT_DISPLAY_KEY);
    } catch {
      raw = null;
    }
    if (raw) setSettings(parseDisplayPreference(raw));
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
      window.localStorage.setItem(PATIENT_DISPLAY_KEY, JSON.stringify(settings));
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
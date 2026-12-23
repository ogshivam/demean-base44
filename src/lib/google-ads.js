/**
 * Google Ads conversions for this app. The gtag bootstrap lives in src/routes/__root.jsx;
 * every call below is a no-op until that has loaded.
 */
const CALL_LEAD_SEND_TO = "AW-18652975019/p3SxCISomNMdEKuft75F";

/** Someone tapped a phone number to call a trusted person. */
export function trackCallLead() {
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("event", "conversion", { send_to: CALL_LEAD_SEND_TO });
  }
}
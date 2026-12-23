/**
 * Google Ads, kept to the pages that advertising is actually for.
 *
 * The tag used to load at module scope in `__root.jsx`, which meant it was
 * present on every authenticated screen: a person living with dementia opening
 * their Today screen loaded Google's script, and tapping a trusted person's
 * phone number fired a conversion. Advertising measurement has no business
 * inside a care space, and a call to a relative is not a sales lead.
 *
 * So the tag is loaded on demand, by the public pages an advert can land on,
 * and once at the moment a new account appears. `loadGoogleAds()` is
 * idempotent; nothing else in the app should call into gtag.
 */

const ADS_ID = "AW-18652975019";
const SIGNUP_SEND_TO = `${ADS_ID}/XD1YCNjMmtMdEKuft75F`;

/**
 * Inject gtag, once per page load. Safe to call from any public page's effect.
 *
 * The in-iframe relay is kept: the Base44 builder's preview listens for these
 * messages to show the app's analytics events back to its owner.
 */
export function loadGoogleAds() {
  if (typeof document === "undefined" || window.__gads_loaded) return;
  window.__gads_loaded = true;
  window.dataLayer = window.dataLayer || [];
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
    if (!inIframe) return;
    try {
      const args = Array.prototype.slice.call(arguments);
      const cmd = args[0];
      window.parent.postMessage(
        {
          type: "base44_gtag_event",
          event: {
            source: "gtag",
            timestamp: new Date().toLocaleTimeString(),
            command: cmd,
            params: args.slice(1),
            type: cmd === "event" ? args[1] || "event" : cmd,
          },
        },
        "*",
      );
    } catch {
      /* the relay must never break gtag */
    }
  };
  const script = document.createElement("script");
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ADS_ID}`;
  script.async = true;
  document.head.appendChild(script);
  window.gtag("js", new Date());
  window.gtag("config", ADS_ID, { send_page_view: false });
}

/**
 * A new account was created. The only conversion this app reports.
 *
 * No `transaction_id`: it used to carry the Demean user id, which handed
 * Google a key that points back at one identifiable person in a dementia care
 * product. Deduplication is handled locally instead, by the caller's own
 * localStorage guard.
 */
export function trackSignupConversion() {
  loadGoogleAds();
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("event", "conversion", { send_to: SIGNUP_SEND_TO });
  }
}

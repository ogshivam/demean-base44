// What must be on a page before it counts as that page. A 200 response and a
// screenful of text prove neither: the loading screen, the not-found screen
// and another role's home all have both.
//
// Selectors only, never words, so one table serves English, Hindi and Marathi.
// `present`: every entry must be visible. `primary`: the thing the page is for.
// An entry may be an array of alternatives - any one of them satisfies it.
//
// Every selector here was read from the route's source. Those marked
// UNCONFIRMED have not yet been seen passing in a signed-in run, so a first
// failure on one of them means "check the selector" before "the page is broken".
const SHELL = {
  patient: { present: ['nav a[href="/patient/today"]'] },
  caregiver: { present: ['a[href="/caregiver/dashboard"]'] },
  admin: { present: ['a[href="/admin/platform"]'] },
};

const ROUTES = {
  "/login": { present: ["h1"], primary: ['form button[type="submit"]'] },
  "/register": { present: ["h1"], primary: ['form button[type="submit"]'] },
  // The landing page's call to action is a button that starts sign-in, not a link.
  "/": { present: ["h1", "main"], primary: ["main button:not([disabled])"] },

  // UNCONFIRMED from here down: signed-in pages.
  "/onboarding": { present: ["h1", "#preferred_name", "#authority"], primary: ['form button[type="submit"]'] },
  "/patient/today": { present: ["h1"], primary: [['a[href="/patient/companion"]', "#today-plan"]] },
  "/patient/companion": { present: ["h1", "#companion-question"], primary: ['form button[type="submit"]'] },
  "/patient/memories": { present: ["h1"], primary: ['a[href="/patient/memories/new"]'] },
  "/patient/memories/new": { present: ["h1", "#patient-memory-title", "#patient-memory-story"], primary: ["main button"] },
  "/patient/home-display": { present: ['[data-home-display="true"]'] },
  "/patient/contacts": { present: ["h1"] },
  "/patient/activities": { present: ["h1"], primary: ["main button, main a[href^='/patient/activities/']"] },
  "/patient/about": { present: ["h1"] },
  "/caregiver/dashboard": { present: ["h1"], primary: ['main a[href="/caregiver/reminders"]'] },
  "/caregiver/reminders": { present: ["h1"], primary: ["main button"] },
  "/caregiver/priority": { present: ["h1"], primary: ["main button"] },
  "/caregiver/review": { present: ["h1"] },
  "/caregiver/permissions": { present: ["h1"], primary: [['main a[href="/caregiver/invitations"]', "main button"]] },
  "/caregiver/contacts": { present: ["h1"], primary: ["main button"] },
  "/caregiver/routines": { present: ["h1"], primary: ["main button"] },
  "/caregiver/memories": { present: ["h1"] },
  "/caregiver/settings": { present: ["h1", "select"] },
  "/contribute": { present: ["h1"], primary: ["main button, main a"] },
  "/data": { present: ["h1"], primary: ["main button"] },
};

/** The assertions for one route. Every page must at least show a heading. */
function readinessFor(route, area) {
  const own = ROUTES[route] || { present: [["h1", "h2", "[role=heading]"]] };
  const shell = own.shell === false ? null : SHELL[area];
  return { present: [...(own.present || []), ...(shell?.present || [])], primary: own.primary || [] };
}

module.exports = { ROUTES, readinessFor };

import { createFileRoute } from "@tanstack/react-router";

// The service worker has to be served from this origin with a JavaScript type,
// and with Service-Worker-Allowed so it can control the whole app.
const SOURCE = `
self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
  var payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = {};
  }
  var title = payload.title || "Demean";
  var options = {
    body: payload.body || "",
    tag: payload.tag || "demean",
    renotify: true,
    data: { url: payload.url || "/patient/today" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || "/patient/today";
  try {
    var parsed = new URL(target, self.location.origin);
    target = parsed.origin === self.location.origin ? parsed.href : new URL("/patient/today", self.location.origin).href;
  } catch (error) {
    target = new URL("/patient/today", self.location.origin).href;
  }
  event.waitUntil(
    (async function () {
      var windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (var i = 0; i < windows.length; i += 1) {
        if (windows[i].url.indexOf(new URL(target, self.location.origin).pathname) !== -1) {
          // Focusing alone was not enough. An invitation to talk links to
          // /patient/today?call=1, and a tab already sitting on
          // /patient/today matches the pathname - so the person was handed a
          // screen that looked like they had not tapped anything. Navigate it
          // to the exact target, and only fall back to focus where the
          // browser does not allow that.
          var open = windows[i];
          if (open.url !== target && typeof open.navigate === "function") {
            try {
              var moved = await open.navigate(target);
              if (moved) return moved.focus();
            } catch (error) {
              // Navigating another client is not permitted everywhere.
            }
          }
          return open.focus();
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
`;

export const Route = createFileRoute("/api/push-sw")({
  server: {
    handlers: {
      GET: () =>
        new Response(SOURCE, {
          headers: {
            "content-type": "text/javascript; charset=utf-8",
            "service-worker-allowed": "/",
            "cache-control": "no-cache",
          },
        }),
    },
  },
});

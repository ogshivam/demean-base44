import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { LanguageProvider } from "@/lib/language";
import { Base44Scripts } from "base44:document";
import appCss from "@/index.css?url";

// Google Ads (AW-18652975019). Module scope on purpose: a conversion fired as a
// page mounts must find window.gtag already defined, so this cannot live in an effect.
if (typeof document !== 'undefined' && !window.__gads_loaded) {
    window.__gads_loaded = true;
    window.dataLayer = window.dataLayer || [];
    const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
    window.gtag = function gtag() {
        window.dataLayer.push(arguments);
        if (inIframe) {
            try {
                const args = Array.prototype.slice.call(arguments);
                const cmd = args[0];
                window.parent.postMessage({
                    type: 'base44_gtag_event',
                    event: {
                        source: 'gtag',
                        timestamp: new Date().toLocaleTimeString(),
                        command: cmd,
                        params: args.slice(1),
                        type: cmd === 'event' ? (args[1] || 'event') : cmd,
                    },
                }, '*');
            } catch (_e) { /* relay must not break gtag */ }
        }
    };
    const s = document.createElement('script');
    s.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18652975019';
    s.async = true;
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', 'AW-18652975019', { send_page_view: false });
}

export const Route = createRootRoute({
  // Per-page <title>/meta come from each route's head(); this is the shared base.
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Demean — a quiet place for memories" },
      { name: "description", content: "Demean is a memory and daily-life companion for people living with dementia and the families who care for them." },
      { name: "theme-color", content: "#f7fafc" },
    ],
    // No icon link: the platform adds the app's logo when serving.
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootComponent() {
  return (
    <AuthProvider><LanguageProvider>
      <Outlet />
      <Toaster />
    </LanguageProvider></AuthProvider>
  );
}

// The document. There is no index.html: the server renders <html> from here.
function RootDocument({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      {/* data-react-root: the builder's preview bridge looks for #root and falls back to this. */}
      <body data-react-root="true">
        {children}
        <Base44Scripts />
        <Scripts />
      </body>
    </html>
  );
}
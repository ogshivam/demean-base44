import { createClientFromRequest, getAccessToken } from "@base44/sdk";
import { createMiddleware } from "@tanstack/react-start";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import { httpStatusOf, withStatus } from "@/lib/errorStatus";
import { isIndexablePath } from "@/lib/publicPages";

// Both middlewares hand handlers the same lazy `context.getBase44()`: a
// function, not the client, because the client needs the platform headers and
// a handler that never touches Base44 must still answer without them. The
// platform sets those headers on every request that reaches the server; a
// visitor's Authorization header makes the client act as that visitor.
const withGetBase44 = (next, request = getRequest()) => {
  let client;
  return next({ context: { getBase44: () => (client ??= createClientFromRequest(request)) } });
};

// Applied to every server function by src/start.js: sends the visitor's Base44
// access token with the call so `context.getBase44()` acts as the visitor (entity
// access rules apply). Anonymous visitors send nothing and get an anonymous client.
export const authMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    if (typeof window === "undefined") return next({ headers: {} });
    const token = getAccessToken();
    // The error arrives as a message only (see errorStatus.js); the status is
    // read off the response it came in and put back on.
    let status;
    let retryAfter;
    const noteStatus = async (...args) => {
      const response = await fetch(...args);
      status = response.status;
      retryAfter = Number(response.headers.get("Retry-After"));
      return response;
    };
    try {
      return await next({ headers: token ? { Authorization: `Bearer ${token}` } : {}, fetch: noteStatus });
    } catch (error) {
      const failure = withStatus(error, status);
      // How long the server asked for, so the screen waits that long instead
      // of inviting another refused request.
      if (failure instanceof Error && retryAfter > 0) failure.retryAfter = retryAfter;
      throw failure;
    }
  })
  .server(({ next }) =>
    withGetBase44(next).catch((error) => {
      const status = httpStatusOf(error);
      if (status) setResponseStatus(status);
      throw error;
    }),
  );

// Applied to every request by src/start.js, so a server route handler
// (`server.handlers`) receives the same `context.getBase44()` as a server function.
export const base44RequestMiddleware = createMiddleware({ type: "request" }).server(({ next, request }) => {
  markIndexability(request);
  return withGetBase44(next, request);
});

/**
 * `X-Robots-Tag: noindex` on every document that is not one of the six public
 * pages (see publicPages.js).
 *
 * A header rather than a meta tag, for two reasons. The private layout renders
 * with `ssr: false`, so nothing it declares in `head()` is in the HTML an
 * anonymous crawler receives — and that HTML is exactly what was being indexed.
 * And a header covers an address with a query string, such as the patient's
 * Today screen redirecting to `?call=false`.
 *
 * Only document navigations are marked. A stylesheet or a script has no place
 * in an index either, but tagging every asset would be noise, and the platform
 * serves some of them.
 *
 * Deliberately not robots.txt: a crawler has to be able to fetch a page to see
 * that it should drop it, and the four account pages already in the index are
 * the ones that need dropping.
 */
function markIndexability(request) {
  try {
    const accept = request?.headers?.get?.("accept") || "";
    if (!accept.includes("text/html")) return;
    if (isIndexablePath(new URL(request.url).pathname)) return;
    setResponseHeader("X-Robots-Tag", "noindex");
  } catch {
    // Never let a search-engine hint stop a page from being served.
  }
}

// Only an auth rejection means "not signed in"; outages and rate limits propagate as themselves.
const currentUser = (context) =>
  context
    .getBase44()
    .auth.me()
    .catch((error) => {
      if (error?.status === 401 || error?.status === 403) return null;
      throw error;
    });

// Neither middleware authenticates anyone. Add this to a server function that
// needs a signed-in caller; it rejects anonymous callers and sets `context.user`:
//   createServerFn().middleware([requireUser]).handler(({ context }) => context.user.id)
export const requireUser = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const user = await currentUser(context);
  if (!user) {
    setResponseStatus(401);
    throw Object.assign(new Error("Unauthorized"), { status: 401, code: "UNAUTHORIZED" });
  }
  return next({ context: { user } });
});

// The same for a server route: `server: { middleware: [requireUserRoute], handlers }` answers
// anonymous callers with 401 and sets `context.user`. Only on src/routes/api/* files: a route's
// middleware also runs for every route under it, and page navigations carry no token.
export const requireUserRoute = createMiddleware({ type: "request" }).server(async ({ next, context }) => {
  const user = await currentUser(context);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return next({ context: { user } });
});

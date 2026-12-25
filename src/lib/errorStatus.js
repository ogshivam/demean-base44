/**
 * Carrying an error's HTTP status from a server function to the browser.
 *
 * The framework serialises a thrown Error as its message and nothing else, so
 * `fail(403, ...)` and the 401 from `requireUser` both arrive in the browser as
 * a bare `Error` with no `status`. Everything that branches on it then takes
 * the wrong branch without saying so: the sign-in redirect never fires, a
 * refused request is retried three times, and a screen cannot tell "you may
 * not see this" from "this failed".
 *
 * The status does survive on the HTTP response, provided the server sets it.
 * So the server half sets it from the error, and the browser half reads it off
 * the response and puts it back on the error. No imports: the tests load this
 * file directly.
 */

/** The status an error asks for, or null when it carries none worth sending. */
export function httpStatusOf(error) {
  const status = Number(error?.status);
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : null;
}

/** Puts a response status back on the error that came out of it. Never overwrites one. */
export function withStatus(error, status) {
  if (error instanceof Error && error.status === undefined && Number.isInteger(status) && status >= 400) {
    error.status = status;
  }
  return error;
}

/** What a screen should say about a failed read. */
export function failureKind(error) {
  const status = httpStatusOf(error);
  if (status === 401) return "signed-out";
  if (status === 403) return "denied";
  return "failed";
}

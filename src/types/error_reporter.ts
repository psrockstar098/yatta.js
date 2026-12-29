/**
 * Shared sink for handler failures the router answers itself.
 *
 * `API.handle` converts an unrecognized handler throw into a 500
 * response, so an observer wrapping the router (`observer.instrument`)
 * only ever sees a finished Response — the original error, its stack
 * and message never reach it, and the dashboard Issues view stayed
 * empty no matter how many 500s the app served. The router reports
 * those failures here; the observer registers itself as the sink.
 *
 * Kept in its own module so neither `api.ts` nor `observe.ts` imports
 * the other.
 */
export type ErrorReporterFn = (error: unknown, request?: Request) => void;

let reporter: ErrorReporterFn | null = null;

/** Register (or clear, with null) the process-wide error sink. */
export function setErrorReporter(fn: ErrorReporterFn | null): void {
  reporter = fn;
}

/**
 * Report a failure to the registered sink. Returns true when a sink
 * took it. A throwing sink never breaks the response path.
 */
export function reportError(error: unknown, request?: Request): boolean {
  if (!reporter) return false;
  try {
    reporter(error, request);
    return true;
  } catch {
    return false;
  }
}

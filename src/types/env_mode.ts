// Environment mode, fail-closed.
//
// The old checks scattered through the codebase were of the form
// `process.env.NODE_ENV === "production"` (fail-open: anything else —
// unset, empty, "staging", a typo — counted as development) or
// `!== "production"` (same thing from the other side). A production
// deploy that simply forgot NODE_ENV therefore got the development
// surfaces: the observe dashboard without a token, mail printed to the
// terminal (magic links and reset tokens included), an insecure
// fallback AUTH_SECRET, ephemeral signing secrets, unverified
// sessions, non-Secure cookies.
//
// The rule now: development behaviour is opt-in by name. Only an
// explicit `development` (or `test`, for the test runner) unlocks a
// dev-only surface; unset or unrecognised values are production-like.
// Local development sets NODE_ENV=development — the scaffolded `dev`
// script does it for you.

export type EnvMode = "production" | "development" | "test" | "unknown";

/** Classify a raw NODE_ENV value. Case and whitespace do not matter. */
export function envMode(raw: string | undefined | null): EnvMode {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "production" || value === "prod") return "production";
  if (value === "development" || value === "dev") return "development";
  if (value === "test") return "test";
  return "unknown";
}

/*
 * Snapshot cache for the raw NODE_ENV value: classification
 * (trim/lowercase/compare) runs once per distinct raw value instead of
 * on every isProductionLike() call on the request path. The raw value
 * itself is still read per call, so toggling NODE_ENV at runtime (tests,
 * an operator flip) takes effect on the next call exactly as before.
 */
let cachedRawEnv: string | undefined;
let cachedMode: EnvMode = "unknown";
let cachedModeValid = false;

/** The current process mode, from NODE_ENV. */
export function currentEnvMode(): EnvMode {
  const raw =
    typeof process !== "undefined" ? process.env.NODE_ENV : undefined;
  if (cachedModeValid && raw === cachedRawEnv) return cachedMode;
  cachedRawEnv = raw;
  cachedMode = envMode(raw);
  cachedModeValid = true;
  return cachedMode;
}

/**
 * True only for an explicit development run. This is the gate for
 * surfaces that must never be open by accident (observe dashboard
 * without a token, Bun's development error pages, hot reload).
 */
export function isExplicitDevelopment(): boolean {
  return currentEnvMode() === "development";
}

/**
 * True for explicit development or test runs — the environments where
 * a fallback/ephemeral secret or terminal mail is a convenience rather
 * than a disclosure. Unset/unknown is NOT included: that is the whole
 * point.
 */
export function isExplicitNonProduction(): boolean {
  const mode = currentEnvMode();
  return mode === "development" || mode === "test";
}

/**
 * True when the run must be treated as production for safety checks:
 * explicit production, and also unset/unrecognised (fail closed).
 */
export function isProductionLike(): boolean {
  return !isExplicitNonProduction();
}

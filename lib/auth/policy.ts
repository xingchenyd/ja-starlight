export type AuthRole = "student" | "enterprise" | "reviewer" | "admin" | "operator";
export type RateLimitState = { attempts: number; windowStartedAt: number; blockedUntil: number | null };

export const TECH_KEY_PREFIX = "STARPLAN-TECH-";
export const LEGACY_OWNER_KEY_PREFIX = "STARPLAN-OWNER-";
export const REVIEW_KEY_PREFIX = "STARPLAN-REVIEW-";

export function isReviewerKeyFormat(key: string) {
  return key.startsWith(REVIEW_KEY_PREFIX) && key.length >= 28;
}

export function isTechKeyFormat(key: string) {
  return (
    (key.startsWith(TECH_KEY_PREFIX) ||
      key.startsWith(LEGACY_OWNER_KEY_PREFIX) ||
      key.startsWith("STARLIGHT-")) &&
    key.length >= 24 &&
    !key.startsWith(REVIEW_KEY_PREFIX)
  );
}

export function sessionDurationSeconds(role: AuthRole) {
  if (role === "student") return 7 * 24 * 60 * 60;
  if (role === "enterprise") return 24 * 60 * 60;
  if (role === "reviewer") return 8 * 60 * 60;
  return 4 * 60 * 60;
}

export function sessionCookieNameForRole(role: AuthRole) {
  if (role === "admin") return "ja_admin_session";
  if (role === "reviewer") return "ja_review_session";
  return "ja_account_session";
}

export function cookieForRole(role: AuthRole, token: string, secure: boolean, maxAge = sessionDurationSeconds(role)) {
  const name = sessionCookieNameForRole(role);
  return `${name}=${token}; Path=/; HttpOnly${secure ? "; Secure" : ""}; SameSite=Lax; Max-Age=${maxAge}`;
}

export function expiredCookie(role: AuthRole, secure: boolean) {
  return cookieForRole(role, "", secure, 0);
}

export function evaluateRateLimit(
  state: RateLimitState | null,
  now: number,
  options: { maximum: number; windowMs: number; blockMs: number },
) {
  if (state?.blockedUntil && state.blockedUntil > now) return { allowed: false, retryAt: state.blockedUntil, next: state };
  const freshWindow = !state || now - state.windowStartedAt >= options.windowMs || (state.blockedUntil !== null && state.blockedUntil <= now);
  const attempts = freshWindow ? 1 : state.attempts + 1;
  const windowStartedAt = freshWindow ? now : state.windowStartedAt;
  const blockedUntil = attempts >= options.maximum ? now + options.blockMs : null;
  const next = { attempts, windowStartedAt, blockedUntil };
  return { allowed: !blockedUntil, retryAt: blockedUntil, next };
}

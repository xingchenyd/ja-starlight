"use client";
// Selecting an identity never grants permissions: the server validates that
// identity's independent HttpOnly cookie and all required grants.
export function scopedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (typeof window !== "undefined" && !headers.has("x-starlight-scope")) {
    const path = window.location.pathname;
    if (path.startsWith("/review-console")) {
      headers.set("x-starlight-scope", "review");
    } else if (path.startsWith("/ja-console") || new URLSearchParams(window.location.search).get("access") === "owner") {
      headers.set("x-starlight-scope", "admin");
    }
  }
  return fetch(input, { ...init, headers });
}

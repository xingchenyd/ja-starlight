"use client";

import { useEffect } from "react";

export function trackAnalyticsEvent(
  eventType: "page_view" | "detail_view" | "apply_click" | "share_view",
  targetType: "home" | "content" | "job" | "activity" | "share" | "company" | "page",
  targetId = "",
  customPath?: string,
) {
  if (typeof window === "undefined") return;
  const path = customPath || window.location.pathname;
  fetch("/api/analytics", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ eventType, targetType, targetId, path }),
    keepalive: true,
  }).catch(() => {});
}

export default function AnalyticsBeacon({
  eventType = "page_view",
  targetType = "page",
  targetId = "",
}: {
  eventType?: "page_view" | "detail_view" | "apply_click" | "share_view";
  targetType?: "home" | "content" | "job" | "activity" | "share" | "company" | "page";
  targetId?: string;
}) {
  useEffect(() => {
    trackAnalyticsEvent(eventType, targetType, targetId);
  }, [eventType, targetType, targetId]);

  return null;
}

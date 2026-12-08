export const REVIEW_TABS = [
  "publish-content",
  "publish-activities",
  "review",
  "dashboard",
  "operations",
] as const;

export type ReviewTab = (typeof REVIEW_TABS)[number];

export function normalizeReviewTab(tab: unknown): ReviewTab {
  return typeof tab === "string" && (REVIEW_TABS as readonly string[]).includes(tab)
    ? (tab as ReviewTab)
    : "review";
}

export function reviewConsolePath(tab: unknown = "review") {
  return `/review-console/${normalizeReviewTab(tab)}`;
}

export function reviewConsoleLocation(pathname: string) {
  const match = pathname.match(/^\/review-console\/([^/?#]+)/);
  return normalizeReviewTab(match?.[1]);
}

export function reviewLoginReturnPath(value: string | null) {
  return REVIEW_TABS.some((tab) => reviewConsolePath(tab) === value) ? value! : reviewConsolePath("review");
}

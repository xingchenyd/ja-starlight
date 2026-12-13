export const JA_TABS = [
  "dashboard",
  "publish-content",
  "publish-activities",
  "review",
  "operations",
  "accounts",
  "keys",
  "system",
  "security",
  "ecosystem",
] as const;

export type JATab = (typeof JA_TABS)[number];

const LEGACY_JA_TAB_ALIASES: Record<string, JATab> = {
  pulse: "dashboard",
  publish: "publish-content",
  organizations: "review",
  registrations: "publish-activities",
  records: "operations",
  feedback: "operations",
  integrity: "security",
  audit: "security",
};

export function normalizeJATab(tab: unknown): JATab {
  if (typeof tab !== "string") return "dashboard";
  if ((JA_TABS as readonly string[]).includes(tab)) return tab as JATab;
  return LEGACY_JA_TAB_ALIASES[tab] || "dashboard";
}

export function jaConsolePath(tab: unknown = "dashboard") {
  return `/ja-console/${normalizeJATab(tab)}`;
}

export function jaConsoleLocation(pathname: string) {
  const match = pathname.match(/^\/ja-console\/([^/?#]+)/);
  return normalizeJATab(match?.[1]);
}

export function jaLoginReturnPath(value: string | null) {
  return JA_TABS.some((tab) => jaConsolePath(tab) === value) ? value! : jaConsolePath("dashboard");
}

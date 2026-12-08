export const WORKSPACE_TABS = {
  student: ["content", "opportunities", "activities", "profile"],
  enterprise: ["content", "positions", "activities", "students", "registrations", "feedback", "profile"],
} as const;

export type WorkspaceRole = keyof typeof WORKSPACE_TABS;
export type WorkspaceRoute = { role: WorkspaceRole; tab: string };

export function defaultWorkspaceTab(role: WorkspaceRole) {
  return role === "enterprise" ? "content" : "content";
}

export function normalizeWorkspaceRoute(role: unknown, tab: unknown): WorkspaceRoute {
  const safeRole: WorkspaceRole = role === "enterprise" ? "enterprise" : "student";
  const raw = typeof tab === "string" ? tab : defaultWorkspaceTab(safeRole);
  const candidate = raw === "overview" ? defaultWorkspaceTab(safeRole) : raw;
  const allowed = WORKSPACE_TABS[safeRole] as readonly string[];
  return { role: safeRole, tab: allowed.includes(candidate) ? candidate : defaultWorkspaceTab(safeRole) };
}

export function workspacePath(role: unknown, tab: unknown = "content", item?: unknown) {
  const route = normalizeWorkspaceRoute(role, tab);
  const query = typeof item === "string" && item ? `?item=${encodeURIComponent(item)}` : "";
  return `/workspace/${route.role}/${route.tab}${query}`;
}

export function legacyWorkspacePath(input: { role?: unknown; tab?: unknown; item?: unknown }) {
  return workspacePath(input.role, input.tab, input.item);
}

export function workspaceLoginReturnPath(role: WorkspaceRole, value: string | null) {
  const fallback = workspacePath(role);
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const url = new URL(value, "https://workspace.invalid");
    if (url.origin !== "https://workspace.invalid") return fallback;
    const match = url.pathname.match(/^\/workspace\/(student|enterprise)\/([^/?#]+)$/);
    if (!match || match[1] !== role) return fallback;
    const allowed = WORKSPACE_TABS[role] as readonly string[];
    const tab = match[2] === "overview" ? defaultWorkspaceTab(role) : match[2];
    if (!allowed.includes(tab)) return fallback;
    const item = url.searchParams.get("item") || undefined;
    return workspacePath(role, tab, item);
  } catch {
    return fallback;
  }
}

export function workspaceLocation(pathname: string, search = "") {
  const match = pathname.match(/^\/workspace\/(student|enterprise)\/([^/?#]+)/);
  const route = normalizeWorkspaceRoute(match?.[1], match?.[2]);
  const item = new URLSearchParams(search).get("item") || undefined;
  return { ...route, item };
}

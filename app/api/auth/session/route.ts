import { env } from "cloudflare:workers";
import { ensureCoreSchema, writeAudit } from "../../../../db/runtime";
import { resolveEnterpriseLogo, resolveStudentAvatar } from "../../../../lib/avatars";
import { getAccountActor, getAdminActor, getReviewerActor } from "../../../../lib/auth/accounts";
import { authEnvironment } from "../../../../lib/auth/environment";
import { validateMutationOrigin } from "../../../../lib/auth/request";

type PortalSummary = {
  role: "student" | "enterprise" | "reviewer" | "admin";
  roleLabel: string;
  name: string;
  email: string;
  avatarUrl: string;
  isStarPartner: boolean;
  portalUrl: string;
};

async function resolveAvatarForAccount(userId: string, role: string, currentAvatar: string, seedName?: string): Promise<string> {
  if (currentAvatar) return currentAvatar;
  try {
    if (role === "enterprise") {
      const org = await env.DB.prepare("SELECT avatar_url,name FROM organizations WHERE owner_id=? LIMIT 1").bind(userId).first<{ avatar_url?: string; name?: string }>();
      if (org?.avatar_url) return org.avatar_url;
      const rec = await env.DB.prepare("SELECT COALESCE(NULLIF(json_extract(payload,'$.logo'),''), json_extract(payload,'$.logoUrl')) AS logoUrl FROM workspace_records WHERE owner_id=? AND kind='enterprise-profile' AND archived_at IS NULL LIMIT 1").bind(userId).first<{ logoUrl?: string }>();
      if (rec?.logoUrl) return rec.logoUrl;
      return resolveEnterpriseLogo("", org?.name || seedName || userId);
    } else if (role === "student") {
      const rec = await env.DB.prepare("SELECT json_extract(payload,'$.avatarUrl') AS avatarUrl FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL LIMIT 1").bind(userId).first<{ avatarUrl?: string }>();
      if (rec?.avatarUrl) return rec.avatarUrl;
      return resolveStudentAvatar("", seedName || userId);
    }
  } catch {
    // Ignore fallback lookup errors on bare unit-test mocks.
  }
  return role === "enterprise" ? resolveEnterpriseLogo("", seedName || userId) : resolveStudentAvatar("", seedName || userId);
}

export async function GET(request: Request) {
  const { db, config } = await authEnvironment();
  const includeStaff = new URL(request.url).searchParams.get("includeStaff") === "1";
  const account = await getAccountActor(db, config, request);
  let enrichedUser = account;
  if (account) {
    const avatarUrl = await resolveAvatarForAccount(account.id, account.role, account.avatarUrl || "", account.name);
    enrichedUser = { ...account, avatarUrl };
  }

  if (!includeStaff) {
    return Response.json(
      { authenticated: Boolean(enrichedUser), user: enrichedUser },
      { status: enrichedUser ? 200 : 401, headers: { "cache-control": "no-store" } },
    );
  }

  const [reviewer, admin] = await Promise.all([
    getReviewerActor(db, config, request),
    getAdminActor(db, config, request),
  ]);

  const portals: PortalSummary[] = [];
  if (enrichedUser && (enrichedUser.role === "student" || enrichedUser.role === "enterprise")) {
    portals.push({
      role: enrichedUser.role,
      roleLabel: enrichedUser.role === "enterprise" ? "企业工作台" : enrichedUser.isStarPartner ? "学生 · 星光伙伴" : "学生空间",
      name: enrichedUser.name,
      email: enrichedUser.email,
      avatarUrl: enrichedUser.avatarUrl || "",
      isStarPartner: Boolean(enrichedUser.isStarPartner),
      portalUrl: enrichedUser.role === "enterprise" ? "/workspace/enterprise/content" : "/workspace/student/content",
    });
  }
  if (reviewer) {
    portals.push({
      role: "reviewer",
      roleLabel: "专业审核端",
      name: reviewer.name,
      email: "",
      avatarUrl: "",
      isStarPartner: false,
      portalUrl: "/review-console/review",
    });
  }
  if (admin) {
    portals.push({
      role: "admin",
      roleLabel: "最高权限技术端",
      name: admin.name,
      email: "",
      avatarUrl: "",
      isStarPartner: false,
      portalUrl: "/ja-console/dashboard",
    });
  }

  const activePortal = portals[0] || null;
  return Response.json(
    {
      authenticated: Boolean(activePortal),
      user: enrichedUser,
      activePortal,
      portals,
    },
    { status: activePortal ? 200 : 401, headers: { "cache-control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  await ensureCoreSchema();
  const { db, config } = await authEnvironment();
  validateMutationOrigin(request, config);
  const user = await getAccountActor(db, config, request);
  if (!user) return Response.json({ error: "请先登录账号" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    avatarUrl?: string;
    name?: string;
    discoverable?: boolean;
  };

  const statements = [];
  if (typeof body.avatarUrl === "string") {
    const cleanUrl = body.avatarUrl.trim().slice(0, 500);
    if (cleanUrl && !/^(https?:\/\/|\/api\/files\?key=|\/media\/)/.test(cleanUrl)) {
      return Response.json({ error: "头像地址无效" }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE users SET avatar_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(cleanUrl, user.id));
    if (user.role === "enterprise") {
      statements.push(env.DB.prepare("UPDATE organizations SET avatar_url=?,updated_at=CURRENT_TIMESTAMP WHERE owner_id=?").bind(cleanUrl, user.id));
    }
  }
  if (typeof body.name === "string" && body.name.trim()) {
    statements.push(env.DB.prepare("UPDATE users SET name=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(body.name.trim().slice(0, 80), user.id));
  }
  if (typeof body.discoverable === "boolean" && user.role === "student") {
    statements.push(env.DB.prepare("UPDATE users SET discoverable=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(body.discoverable ? 1 : 0, user.id));
  }

  if (statements.length) {
    await env.DB.batch(statements);
    await writeAudit(user.id, "update-account-preferences", "user", user.id);
  }
  return Response.json({ ok: true });
}

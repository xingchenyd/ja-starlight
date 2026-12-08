import { hashOpaqueToken } from "../auth/crypto.ts";

export type ShareDatabase = Pick<import("@cloudflare/workers-types/index.ts").D1Database, "prepare" | "batch">;

export function normalizeShareDays(value: unknown) {
  const days = Number(value);
  return [7, 30, 90].includes(days) ? days : 30;
}

export function shareExpiresAt(days: unknown, now = new Date()) {
  return new Date(now.getTime() + normalizeShareDays(days) * 86_400_000).toISOString();
}

function text(value: unknown) { return String(value || "").trim(); }

export function sanitizePublicGrowthProfile(
  profile: Record<string, unknown>,
  experiences: Record<string, unknown>[],
  userMeta?: { avatarUrl?: string; isStarPartner?: boolean; starPartnerNote?: string },
) {
  const avatarUrl = text(userMeta?.avatarUrl || profile.avatarUrl);
  const isStarPartner = Boolean(userMeta?.isStarPartner ?? profile.isStarPartner);
  return {
    profile: {
      name: text(profile.name) || "星光计划学生",
      avatarUrl,
      isStarPartner,
      starPartnerNote: text(userMeta?.starPartnerNote || profile.starPartnerNote),
      school: text(profile.school),
      major: text(profile.major),
      grade: text(profile.grade),
      education: text(profile.education),
      targetRole: text(profile.targetRole),
      headline: text(profile.headline),
      bio: text(profile.bio),
      skills: text(profile.skills),
      awards: text(profile.awards),
    },
    experiences: experiences
      .filter((item) => Boolean(item.isPublic))
      .map((item) => ({
        id: text(item.id),
        sourceType: text(item.sourceType),
        category: text(item.category),
        title: text(item.title),
        role: text(item.role),
        description: text(item.description),
        output: text(item.output),
        evidenceUrl: text(item.evidenceUrl),
        badgeLabel: text(item.badgeLabel) || (item.certified ? "星光计划官方认证" : ""),
        occurredAt: text(item.occurredAt),
        certified: Boolean(item.certified),
        sortOrder: Number(item.sortOrder || 0),
      })),
  };
}

export function buildApplicationMailSubject(
  position: string,
  profile?: { name?: string; school?: string; major?: string; grade?: string },
) {
  const parts = [
    `【星光计划实习投递】${text(position) || "实习岗位"}`,
    text(profile?.name) || "应聘同学",
    [text(profile?.school), text(profile?.major), text(profile?.grade)].filter(Boolean).join("·"),
  ].filter(Boolean);
  return parts.join(" - ");
}

export function buildApplicationMailBody(
  position: string,
  shareUrl: string,
  profile?: {
    name?: string;
    school?: string;
    major?: string;
    grade?: string;
    skills?: string;
    headline?: string;
    bio?: string;
    awards?: string;
    isStarPartner?: boolean;
  },
) {
  const lines: string[] = [
    `您好，我希望申请贵公司的「${position}」实习岗位。`,
    "",
  ];
  if (profile && (profile.name || profile.school)) {
    lines.push("【个人在线简历摘要】");
    if (profile.name) lines.push(`• 姓名：${profile.name}${profile.isStarPartner ? "（星光计划认证·星光伙伴）" : ""}`);
    const edu = [profile.school, profile.major, profile.grade].filter(Boolean).join(" · ");
    if (edu) lines.push(`• 院校专业：${edu}`);
    if (profile.headline) lines.push(`• 个人定位：${profile.headline}`);
    if (profile.skills) lines.push(`• 核心技能：${profile.skills}`);
    if (profile.awards) lines.push(`• 荣誉成果：${profile.awards}`);
    if (profile.bio) lines.push(`• 自我简介：${profile.bio.slice(0, 240)}`);
    lines.push("");
  }
  lines.push(`我的公开成长档案与项目画像（限时有效）：${shareUrl}`);
  lines.push("档案中包含项目名称、项目简介、担任角色、最终效果与星光计划官方认证记录。");
  lines.push("");
  lines.push("请查收随邮件附上的 PDF 简历，期待与您进一步沟通，谢谢！");
  return lines.join("\n");
}

export async function getPublicGrowthProfile(db: ShareDatabase, token: string, pepper: string) {
  const [shareId, secret, extra] = token.split(".");
  if (extra || !/^[0-9a-f-]{36}$/i.test(shareId || "") || !/^[A-Za-z0-9_-]{24,}$/.test(secret || "")) return null;
  const secretHash = await hashOpaqueToken(secret, pepper);
  const share = await db.prepare("SELECT id,student_id AS studentId,expires_at AS expiresAt FROM student_profile_shares WHERE id=? AND token_hash=? AND status='active' AND expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(shareId, secretHash).first<{ id: string; studentId: string; expiresAt: string }>();
  if (!share) return null;
  let userMeta: { avatarUrl?: string; isStarPartner?: boolean; starPartnerNote?: string } = {};
  try {
    const u = await db.prepare("SELECT COALESCE(avatar_url,'') AS avatarUrl,COALESCE(is_star_partner,0) AS isStarPartner,COALESCE(star_partner_note,'') AS starPartnerNote FROM users WHERE id=? LIMIT 1").bind(share.studentId).first<{ avatarUrl: string; isStarPartner: number; starPartnerNote: string }>();
    if (u) userMeta = { avatarUrl: u.avatarUrl, isStarPartner: Boolean(u.isStarPartner), starPartnerNote: u.starPartnerNote };
  } catch {
    // Fallback for test mocks without extended users columns.
  }
  let experiencesRows: Record<string, unknown>[] = [];
  let profile: Record<string, unknown> = {};
  try {
    const [profiles, experiences] = await db.batch<Record<string, unknown>>([
      db.prepare("SELECT payload FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL ORDER BY updated_at DESC LIMIT 1").bind(share.studentId),
      db.prepare("SELECT id,source_type AS sourceType,category,title,role,description,output,evidence_url AS evidenceUrl,COALESCE(badge_label,'') AS badgeLabel,occurred_at AS occurredAt,certified,is_public AS isPublic,sort_order AS sortOrder FROM student_experiences WHERE student_id=? AND is_public=1 ORDER BY certified DESC,sort_order DESC,occurred_at DESC").bind(share.studentId),
    ]);
    experiencesRows = experiences.results;
    profile = JSON.parse(String(profiles.results[0]?.payload || "{}"));
  } catch {
    const [profiles, experiences] = await db.batch<Record<string, unknown>>([
      db.prepare("SELECT payload FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL ORDER BY updated_at DESC LIMIT 1").bind(share.studentId),
      db.prepare("SELECT id,source_type AS sourceType,category,title,role,description,output,evidence_url AS evidenceUrl,occurred_at AS occurredAt,certified,is_public AS isPublic,sort_order AS sortOrder FROM student_experiences WHERE student_id=? AND is_public=1 ORDER BY sort_order DESC,occurred_at DESC").bind(share.studentId),
    ]);
    experiencesRows = experiences.results;
    try { profile = JSON.parse(String(profiles.results[0]?.payload || "{}")); } catch { profile = {}; }
  }
  return { ...sanitizePublicGrowthProfile(profile, experiencesRows, userMeta), expiresAt: share.expiresAt };
}

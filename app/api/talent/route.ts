import { env } from "cloudflare:workers";
import { ensureCoreSchema, requireStaff, requireVerifiedEnterprise } from "../../../db/runtime";
import { resolveStudentAvatar } from "../../../lib/avatars";

type RawStudentRow = {
  id: string;
  email: string;
  name: string;
  status: string;
  avatarUrl: string;
  isStarPartner: number;
  starPartnerNote: string;
  discoverable: number;
  createdAt: string;
  profileJson: string | null;
};

type RawExperienceRow = {
  id: string;
  studentId: string;
  sourceType: string;
  category: string;
  title: string;
  role: string;
  description: string;
  output: string;
  evidenceUrl: string;
  badgeLabel: string;
  occurredAt: string;
  certified: number;
  isPublic: number;
};

export async function GET(request: Request) {
  await ensureCoreSchema();
  const staff = await requireStaff(request);
  if (!staff) {
    const verified = await requireVerifiedEnterprise(request);
    if (verified.response) return verified.response;
  }

  const url = new URL(request.url);
  const q = String(url.searchParams.get("q") || "").trim().toLowerCase();
  const schoolFilter = String(url.searchParams.get("school") || "").trim();
  const gradeFilter = String(url.searchParams.get("grade") || "").trim();
  const majorFilter = String(url.searchParams.get("major") || "").trim();
  const starPartnerOnly = url.searchParams.get("starPartnerOnly") === "1";
  const certifiedOnly = url.searchParams.get("certifiedOnly") === "1";

  const [usersRes, expRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT u.id,u.email,u.name,u.status,COALESCE(u.avatar_url,'') AS avatarUrl,COALESCE(u.is_star_partner,0) AS isStarPartner,COALESCE(u.star_partner_note,'') AS starPartnerNote,COALESCE(u.discoverable,1) AS discoverable,u.created_at AS createdAt,
       (SELECT w.payload FROM workspace_records w WHERE w.owner_id=u.id AND w.kind='student-profile' AND w.archived_at IS NULL ORDER BY w.updated_at DESC LIMIT 1) AS profileJson
       FROM users u
       WHERE u.role='student' ${staff ? "" : "AND u.status='active' AND COALESCE(u.discoverable,1)=1"}
       ORDER BY COALESCE(u.is_star_partner,0) DESC, u.updated_at DESC LIMIT 500`,
    ),
    env.DB.prepare(
      `SELECT id,student_id AS studentId,source_type AS sourceType,category,title,role,description,output,evidence_url AS evidenceUrl,COALESCE(badge_label,'') AS badgeLabel,occurred_at AS occurredAt,certified,is_public AS isPublic
       FROM student_experiences
       ${staff ? "" : "WHERE is_public=1"}
       ORDER BY certified DESC, sort_order DESC, occurred_at DESC`,
    ),
  ]);

  const byStudent = new Map<string, RawExperienceRow[]>();
  for (const row of expRes.results as unknown as RawExperienceRow[]) {
    const list = byStudent.get(row.studentId) || [];
    list.push(row);
    byStudent.set(row.studentId, list);
  }

  const schoolsSet = new Set<string>();
  const gradesSet = new Set<string>();
  const majorsSet = new Set<string>();

  const allStudents = (usersRes.results as unknown as RawStudentRow[]).map((u) => {
    let profile: Record<string, unknown> = {};
    try {
      profile = u.profileJson ? JSON.parse(u.profileJson) : {};
    } catch {
      profile = {};
    }
    const name = String(profile.name || u.name || "星光同学").trim();
    const school = String(profile.school || "").trim();
    const major = String(profile.major || "").trim();
    const grade = String(profile.grade || "").trim();
    const education = String(profile.education || "").trim();
    const targetRole = String(profile.targetRole || "").trim();
    const headline = String(profile.headline || "").trim();
    const bio = String(profile.bio || "").trim();
    const skillsRaw = String(profile.skills || "").trim();
    const skills = skillsRaw.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
    const awards = String(profile.awards || "").trim();
    const contactEmail = String(profile.email || u.email || "").trim();
    const avatarUrl = resolveStudentAvatar(String(u.avatarUrl || profile.avatarUrl || "").trim(), name || u.id);
    const portraits = (byStudent.get(u.id) || []).map((p) => ({
      id: p.id,
      sourceType: p.sourceType,
      category: p.category,
      title: p.title,
      role: p.role,
      description: p.description,
      output: p.output,
      evidenceUrl: p.evidenceUrl,
      badgeLabel: p.badgeLabel || (p.certified ? "星光计划官方认证" : ""),
      occurredAt: p.occurredAt,
      certified: Boolean(p.certified),
      isPublic: Boolean(p.isPublic),
    }));

    if (school) schoolsSet.add(school);
    if (grade) gradesSet.add(grade);
    if (major) majorsSet.add(major);

    return {
      id: u.id,
      name,
      loginEmail: u.email,
      contactEmail,
      status: u.status,
      avatarUrl,
      isStarPartner: Boolean(u.isStarPartner),
      starPartnerNote: u.starPartnerNote || "",
      discoverable: Boolean(u.discoverable),
      createdAt: u.createdAt,
      school,
      major,
      grade,
      education,
      targetRole,
      headline,
      bio,
      skills,
      awards,
      hasOnlineResume: Boolean(school || skills.length || bio || headline),
      certifiedCount: portraits.filter((p) => p.certified).length,
      portraits,
    };
  });

  // For enterprises, show students who have completed online resume OR have portraits/star-partner badge (or all active discoverable students)
  const filtered = allStudents.filter((s) => {
    if (schoolFilter && s.school !== schoolFilter) return false;
    if (gradeFilter && s.grade !== gradeFilter) return false;
    if (majorFilter && s.major !== majorFilter) return false;
    if (starPartnerOnly && !s.isStarPartner) return false;
    if (certifiedOnly && s.certifiedCount === 0 && !s.isStarPartner) return false;
    if (q) {
      const haystack = [
        s.name,
        s.school,
        s.major,
        s.grade,
        s.headline,
        s.bio,
        s.targetRole,
        s.contactEmail,
        s.skills.join(" "),
        s.awards,
        ...s.portraits.map((p) => `${p.title} ${p.description} ${p.role} ${p.output}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return Response.json({
    students: filtered,
    total: filtered.length,
    facets: {
      schools: Array.from(schoolsSet).sort((a, b) => a.localeCompare(b, "zh-CN")),
      grades: Array.from(gradesSet).sort((a, b) => b.localeCompare(a, "zh-CN")),
      majors: Array.from(majorsSet).sort((a, b) => a.localeCompare(b, "zh-CN")),
    },
  });
}

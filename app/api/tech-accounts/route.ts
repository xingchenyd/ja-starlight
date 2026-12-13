import { env } from "cloudflare:workers";
import { ensureCoreSchema, isTestRequest, notify, requireStaff, requireTechOwner, writeAudit } from "../../../db/runtime";
import { hashPassword, InvalidEmailError, validateEmail, validatePassword } from "../../../lib/auth/crypto";
import { resolveEnterpriseLogo, resolveStudentAvatar } from "../../../lib/avatars";
import { publicationOrderStatement } from "../../../lib/platform/publication-order";

function getPepper(request: Request): string {
  const value = String((env as unknown as { AUTH_PEPPER?: string }).AUTH_PEPPER || "");
  if (value.length >= 24) return value;
  if (isTestRequest(request)) return "starlight-test-fallback-pepper-32chars-dev";
  throw new Error("AUTH_PEPPER_MISSING");
}

function splitLines(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v || "").trim()).filter(Boolean);
  return String(value || "")
    .split(/\r?\n/)
    .map((v) => v.trim())
    .filter(Boolean);
}

async function authorizeTechOwner(request: Request) {
  await ensureCoreSchema();
  const owner = await requireTechOwner(request);
  if (owner) return { owner, response: null };
  const staff = await requireStaff(request);
  if (staff) {
    return {
      owner: null,
      response: Response.json({ error: "该模块属于总体技术负责人最高独有权限，审核端密钥无权执行" }, { status: 403 }),
    };
  }
  return {
    owner: null,
    response: Response.json({ error: "请使用最高技术负责人主密钥登录" }, { status: 401 }),
  };
}

export async function GET(request: Request) {
  const auth = await authorizeTechOwner(request);
  if (auth.response) return auth.response;

  const [usersRes, orgsRes, profilesRes, jobsRes, portraitsRes, inquiriesRes, commentsRes, rateLimitsRes] = await Promise.all([
    env.DB.prepare(
      "SELECT id,email,name,role,status,COALESCE(avatar_url,'') AS avatarUrl,COALESCE(is_star_partner,0) AS isStarPartner,COALESCE(star_partner_note,'') AS starPartnerNote,COALESCE(discoverable,1) AS discoverable,created_at AS createdAt,updated_at AS updatedAt FROM users WHERE role IN ('enterprise','student') ORDER BY created_at DESC LIMIT 600",
    ).all<{
      id: string;
      email: string;
      name: string;
      role: "enterprise" | "student";
      status: string;
      avatarUrl: string;
      isStarPartner: number;
      starPartnerNote: string;
      discoverable: number;
      createdAt: string;
      updatedAt: string;
    }>(),
    env.DB.prepare(
      "SELECT id,owner_id AS ownerId,name,credit_code AS creditCode,COALESCE(avatar_url,'') AS avatarUrl,verification_status AS verificationStatus,verified_at AS verifiedAt,updated_at AS updatedAt FROM organizations",
    ).all<{
      id: string;
      ownerId: string;
      name: string;
      creditCode: string;
      avatarUrl: string;
      verificationStatus: string;
      verifiedAt: string | null;
      updatedAt: string;
    }>(),
    env.DB.prepare(
      "SELECT id,owner_id AS ownerId,kind,payload,updated_at AS updatedAt FROM workspace_records WHERE kind IN ('enterprise-profile','student-profile') AND archived_at IS NULL ORDER BY updated_at DESC",
    ).all<{ id: string; ownerId: string; kind: string; payload: string; updatedAt: string }>(),
    env.DB.prepare(
      "SELECT id,owner_id AS ownerId,payload,updated_at AS updatedAt FROM workspace_records WHERE kind='job' AND archived_at IS NULL ORDER BY updated_at DESC",
    ).all<{ id: string; ownerId: string; payload: string; updatedAt: string }>(),
    env.DB.prepare(
      "SELECT student_id AS studentId, COUNT(*) AS total, SUM(CASE WHEN certified=1 THEN 1 ELSE 0 END) AS certifiedCount FROM student_experiences GROUP BY student_id",
    ).all<{ studentId: string; total: number; certifiedCount: number }>(),
    env.DB.prepare(
      "SELECT id,name,role_label AS roleLabel,email,phone,message,status,admin_note AS adminNote,handled_by AS handledBy,created_at AS createdAt,updated_at AS updatedAt FROM contact_inquiries ORDER BY created_at DESC LIMIT 200",
    ).all(),
    env.DB.prepare(
      `SELECT c.id,c.content_id AS contentId,c.author_id AS authorId,c.author_name AS authorName,c.body,c.reply_body AS replyBody,c.status,c.created_at AS createdAt,
              COALESCE((SELECT json_extract(w.payload,'$.title') FROM workspace_records w WHERE w.id=c.content_id LIMIT 1), c.content_id) AS contentTitle
       FROM content_comments c
       WHERE c.status='active'
       ORDER BY c.created_at DESC
       LIMIT 150`,
    ).all(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM auth_rate_limits").first<{ count: number }>(),
  ]);

  const orgByOwner = new Map(orgsRes.results.map((o) => [o.ownerId, o]));
  const epByOwner = new Map<string, { recordId: string; payload: Record<string, unknown> }>();
  const spByOwner = new Map<string, { recordId: string; payload: Record<string, unknown> }>();
  for (const row of profilesRes.results) {
    try {
      const parsed = JSON.parse(row.payload) as Record<string, unknown>;
      if (row.kind === "enterprise-profile" && !epByOwner.has(row.ownerId)) {
        epByOwner.set(row.ownerId, { recordId: row.id, payload: parsed });
      } else if (row.kind === "student-profile" && !spByOwner.has(row.ownerId)) {
        spByOwner.set(row.ownerId, { recordId: row.id, payload: parsed });
      }
    } catch {
      /* ignore */
    }
  }

  const jobsByOwner = new Map<string, { id: string; payload: Record<string, unknown>; updatedAt: string }[]>();
  for (const row of jobsRes.results) {
    try {
      const list = jobsByOwner.get(row.ownerId) || [];
      list.push({ id: row.id, payload: JSON.parse(row.payload) as Record<string, unknown>, updatedAt: row.updatedAt });
      jobsByOwner.set(row.ownerId, list);
    } catch {
      /* ignore */
    }
  }

  const portraitByStudent = new Map(portraitsRes.results.map((p) => [p.studentId, p]));

  const enterprises = usersRes.results
    .filter((u) => u.role === "enterprise")
    .map((u) => {
      const org = orgByOwner.get(u.id);
      const ep = epByOwner.get(u.id);
      const p = ep?.payload || {};
      const companyName = String(p.name || org?.name || u.name || "合作企业");
      const rawLogo = String(p.logo || p.logoUrl || org?.avatarUrl || u.avatarUrl || "");
      const ownerJobs = jobsByOwner.get(u.id) || [];
      return {
        userId: u.id,
        email: u.email,
        status: u.status,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        organizationId: org?.id || `org:${u.id}`,
        verificationStatus: org?.verificationStatus || "pending",
        creditCode: String(p.creditCode || org?.creditCode || ""),
        profileRecordId: ep?.recordId || "",
        name: companyName,
        logoUrl: resolveEnterpriseLogo(rawLogo, companyName),
        rawLogo,
        industry: String(p.industry || ""),
        city: String(p.city || "长沙"),
        slogan: String(p.slogan || ""),
        foundedYear: String(p.foundedYear || ""),
        companySize: String(p.companySize || ""),
        intro: String(p.intro || ""),
        honors: Array.isArray(p.honors) ? p.honors.join("、") : String(p.honors || ""),
        businessSegments: Array.isArray(p.businessSegments) ? p.businessSegments.join("、") : String(p.businessSegments || ""),
        address: String(p.address || ""),
        website: String(p.website || ""),
        recruitQrCode: String(p.recruitQrCode || ""),
        contactName: String(p.contactName || ""),
        contactPhone: String(p.contactPhone || ""),
        contactEmail: String(p.contactEmail || ""),
        jobCount: ownerJobs.length,
        jobs: ownerJobs,
      };
    });

  const students = usersRes.results
    .filter((u) => u.role === "student")
    .map((u) => {
      const sp = spByOwner.get(u.id);
      const p = sp?.payload || {};
      const stuName = String(p.name || u.name || "星光同学");
      const rawAvatar = String(p.avatarUrl || u.avatarUrl || "");
      const pt = portraitByStudent.get(u.id);
      return {
        userId: u.id,
        email: u.email,
        status: u.status,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        isStarPartner: Boolean(u.isStarPartner),
        starPartnerNote: u.starPartnerNote || "",
        discoverable: u.discoverable !== 0,
        profileRecordId: sp?.recordId || "",
        name: stuName,
        avatarUrl: resolveStudentAvatar(rawAvatar, stuName),
        rawAvatar,
        school: String(p.school || ""),
        major: String(p.major || ""),
        grade: String(p.grade || ""),
        targetRole: String(p.targetRole || ""),
        headline: String(p.headline || ""),
        skills: String(p.skills || ""),
        bio: String(p.bio || ""),
        awards: String(p.awards || ""),
        phone: String(p.phone || ""),
        contactEmail: String(p.email || u.email || ""),
        portraitCount: Number(pt?.total || 0),
        certifiedCount: Number(pt?.certifiedCount || 0),
      };
    });

  return Response.json({
    ok: true,
    enterprises,
    students,
    inquiries: inquiriesRes.results,
    comments: commentsRes.results,
    rateLimitCount: Number(rateLimitsRes?.count || 0),
  });
}

export async function POST(request: Request) {
  const auth = await authorizeTechOwner(request);
  if (auth.response || !auth.owner) return auth.response!;
  const owner = auth.owner;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  let pepper: string;
  try {
    pepper = getPepper(request);
  } catch {
    return Response.json({ error: "认证加密密钥配置不完整" }, { status: 503 });
  }

  // 1. Provision or Update Enterprise Account + Full Profile
  if (action === "provision-enterprise") {
    const editingUserId = String(body.userId || "").trim();
    const companyName = String(body.name || "").trim().slice(0, 120);
    const industry = String(body.industry || "").trim().slice(0, 60);
    const city = String(body.city || "长沙").trim().slice(0, 80);
    const intro = String(body.intro || "").trim().slice(0, 6000);

    if (!companyName || !industry || !city || intro.length < 15) {
      return Response.json({ error: "请填写企业必填项：企业名称、所属行业、所在城市及不少于 15 字的企业简介" }, { status: 400 });
    }

    const creditCode = String(body.creditCode || "").trim().toUpperCase();
    if (creditCode && !/^[0-9A-Z]{18}$/.test(creditCode)) {
      return Response.json({ error: "统一社会信用代码须为 18 位大写字母或数字（选填，不填可留空）" }, { status: 400 });
    }

    const contactEmail = String(body.contactEmail || "").trim();
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return Response.json({ error: "内部联系邮箱格式不正确（选填，不填可留空）" }, { status: 400 });
    }

    const rawLogo = String(body.logo || "").trim();
    const effectiveLogo = resolveEnterpriseLogo(rawLogo, companyName);
    const autoVerify = body.autoVerify !== false;
    const verificationStatus = autoVerify ? "verified" : "pending";

    let userId = editingUserId;
    let finalEmail = "";

    if (!editingUserId) {
      try {
        finalEmail = validateEmail(body.email);
      } catch (e) {
        return Response.json({ error: e instanceof InvalidEmailError ? "请分配有效的企业登录邮箱地址" : "邮箱格式错误" }, { status: 400 });
      }
      const password = String(body.password || "");
      if (!validatePassword(password).valid) {
        return Response.json({ error: "初始密码须为 8-20 位英文、数字与符号（含大小写字母/数字/符号至少三类，无空格）" }, { status: 400 });
      }
      const dup = await env.DB.prepare("SELECT id FROM users WHERE lower(email)=?").bind(finalEmail).first();
      if (dup) {
        return Response.json({ error: `邮箱 ${finalEmail} 已被其他账号占用，请更换邮箱或直接在账号列表中编辑` }, { status: 409 });
      }
      userId = crypto.randomUUID();
      const cred = await hashPassword(password, pepper);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO users(id,email,name,role,status,avatar_url,created_at,updated_at) VALUES(?,?,?,'enterprise','active',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(
          userId,
          finalEmail,
          companyName,
          effectiveLogo,
        ),
        env.DB.prepare("INSERT INTO password_credentials(user_id,algorithm,version,iterations,salt,password_hash) VALUES(?,?,?,?,?,?)").bind(
          userId,
          cred.algorithm,
          cred.version,
          cred.iterations,
          cred.salt,
          cred.hash,
        ),
      ]);
    } else {
      const existingUser = await env.DB.prepare("SELECT id,email,role FROM users WHERE id=?").bind(editingUserId).first<{ id: string; email: string; role: string }>();
      if (!existingUser || existingUser.role !== "enterprise") {
        return Response.json({ error: "未找到目标企业账号" }, { status: 404 });
      }
      finalEmail = existingUser.email;
      await env.DB.prepare("UPDATE users SET name=?,avatar_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(companyName, effectiveLogo, userId).run();
    }

    const profilePayload = {
      name: companyName,
      industry,
      city,
      region: "湖南",
      slogan: String(body.slogan || "").trim().slice(0, 160),
      foundedYear: String(body.foundedYear || "").trim().slice(0, 30),
      companySize: String(body.companySize || "").trim().slice(0, 40),
      intro,
      honors: String(body.honors || "").trim().slice(0, 1000),
      businessSegments: String(body.businessSegments || "").trim().slice(0, 1000),
      address: String(body.address || "").trim().slice(0, 240),
      website: String(body.website || "").trim().slice(0, 400),
      logo: effectiveLogo,
      logoUrl: effectiveLogo,
      recruitQrCode: String(body.recruitQrCode || "").trim().slice(0, 500),
      contactName: String(body.contactName || "").trim().slice(0, 80),
      contactPhone: String(body.contactPhone || "").trim().slice(0, 40),
      contactEmail,
      creditCode,
    };

    const existingEp = await env.DB.prepare("SELECT id FROM workspace_records WHERE owner_id=? AND kind='enterprise-profile' AND archived_at IS NULL LIMIT 1")
      .bind(userId)
      .first<{ id: string }>();
    const epId = existingEp?.id || crypto.randomUUID();

    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO organizations(id,owner_id,name,credit_code,avatar_url,verification_status,verified_by,verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,CASE WHEN ?='verified' THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(owner_id) DO UPDATE SET name=excluded.name,credit_code=excluded.credit_code,avatar_url=excluded.avatar_url,verification_status=excluded.verification_status,verified_by=excluded.verified_by,verified_at=CASE WHEN excluded.verification_status='verified' THEN COALESCE(organizations.verified_at,CURRENT_TIMESTAMP) ELSE organizations.verified_at END,updated_at=CURRENT_TIMESTAMP",
      ).bind(`org:${userId}`, userId, companyName, creditCode, effectiveLogo, verificationStatus, owner.id, verificationStatus),
      env.DB.prepare(
        "INSERT INTO workspace_records(id,owner_id,kind,payload,version,archived_at,updated_at) VALUES(?,?,'enterprise-profile',?,1,NULL,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,version=workspace_records.version+1,archived_at=NULL,updated_at=CURRENT_TIMESTAMP",
      ).bind(epId, userId, JSON.stringify(profilePayload)),
    ]);

    await writeAudit(owner.id, editingUserId ? "tech-update-enterprise" : "tech-provision-enterprise", "user", userId);
    return Response.json({ ok: true, userId, email: finalEmail, name: companyName, verificationStatus });
  }

  // 2. Provision or Edit an Internship Job on Behalf of an Enterprise
  if (action === "provision-enterprise-job") {
    const enterpriseUserId = String(body.enterpriseUserId || "").trim();
    const editingJobId = String(body.jobId || "").trim();
    if (!enterpriseUserId) return Response.json({ error: "请选择归属企业账号" }, { status: 400 });

    const entUser = await env.DB.prepare("SELECT id,name,avatar_url AS avatarUrl FROM users WHERE id=? AND role='enterprise'").bind(enterpriseUserId).first<{ id: string; name: string; avatarUrl: string }>();
    if (!entUser) return Response.json({ error: "归属企业账号不存在" }, { status: 404 });

    const epRow = await env.DB.prepare("SELECT payload FROM workspace_records WHERE owner_id=? AND kind='enterprise-profile' AND archived_at IS NULL LIMIT 1").bind(enterpriseUserId).first<{ payload: string }>();
    const ep = epRow ? (JSON.parse(epRow.payload) as Record<string, unknown>) : {};

    const company = String(body.company || ep.name || entUser.name || "合作企业").trim();
    const title = String(body.title || "").trim().slice(0, 80);
    const jobCategory = String(body.jobCategory || "品牌内容").trim();
    const city = String(body.city || ep.city || "长沙市岳麓区").trim();
    const summary = String(body.summary || "").trim().slice(0, 300);
    const responsibilities = splitLines(body.responsibilities);
    const requirements = splitLines(body.requirements);
    const contactEmail = String(body.contactEmail || "").trim();
    const applyQrCode = String(body.applyQrCode || ep.recruitQrCode || "").trim();
    const applyUrl = String(body.applyUrl || "").trim();
    const applyNote = String(body.applyNote || "").trim().slice(0, 200);

    const hasEmail = Boolean(contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail));
    const hasQr = Boolean(applyQrCode);
    const hasUrl = Boolean(applyUrl && /^https?:\/\//i.test(applyUrl));

    if (!title || summary.length < 8) {
      return Response.json({ error: "请填写岗位名称与不少于 8 字的岗位摘要" }, { status: 400 });
    }
    if (responsibilities.length + requirements.length < 2) {
      return Response.json({ error: "岗位职责与能力要求合计至少填写 2 条（每行一条）" }, { status: 400 });
    }
    if (!hasEmail && !hasQr && !hasUrl) {
      return Response.json({ error: "请至少配置一种投递渠道：HR 邮箱、扫码二维码或网申链接" }, { status: 400 });
    }

    const programName = String(body.programName || "").trim().slice(0, 60);
    const returnOffer = Boolean(body.returnOffer);
    const industry = String(body.industry || ep.industry || "综合产业集团").trim();
    const degree = String(body.degree || "不限").trim();
    const mode = String(body.mode || "线下").trim();
    const duration = String(body.duration || "周期面议").trim();
    const salaryMin = Math.max(0, Number(body.salaryMin || 0) || 0);
    const salaryMax = Math.max(0, Number(body.salaryMax || 0) || 0);
    const salary = salaryMax > 0 ? `${salaryMin}-${salaryMax} 元/天` : "薪资面议";
    const directApprove = body.directApprove !== false;
    const now = new Date().toISOString();
    const jobId = editingJobId || crypto.randomUUID();
    const logoUrl = resolveEnterpriseLogo(String(ep.logo || ep.logoUrl || entUser.avatarUrl || ""), company);

    const jobPayload = {
      id: jobId,
      title,
      company,
      programName,
      returnOffer,
      companySlogan: String(ep.slogan || ""),
      city,
      region: "湖南",
      mode,
      duration,
      degree,
      industry,
      jobCategory,
      salaryMin,
      salaryMax,
      salary,
      summary,
      contactEmail,
      applyQrCode,
      applyUrl,
      applyNote,
      logo: company.slice(0, 2),
      logoUrl,
      color: "#008b9c",
      responsibilities,
      requirements,
      benefits: [
        "企业导师带教",
        "真实业务实践",
        ...(programName ? [programName] : []),
        ...(returnOffer ? ["表现突出有转正机会"] : []),
      ],
      tags: [
        ...(programName ? [programName] : []),
        jobCategory,
        industry,
        ...(returnOffer ? ["可转正"] : []),
      ],
      reviewStatus: directApprove ? "approved" : "pending",
      reviewNote: directApprove ? "最高技术后台代录直通上架" : "",
      reviewedAt: directApprove ? now : null,
      reviewedBy: directApprove ? owner.name || owner.id : "",
      submittedAt: now,
      publishedAt: now.slice(0, 10),
      status: directApprove ? "招募中" : "审核中",
      featured: Boolean(body.featured),
      sortOrder: Number(body.sortOrder || 0) || 0,
    };

    const stmts = [
      env.DB.prepare(
        "INSERT INTO workspace_records(id,owner_id,kind,payload,version,archived_at,published_at,updated_at) VALUES(?,?,'job',?,1,NULL,CASE WHEN ?='approved' THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET owner_id=excluded.owner_id,payload=excluded.payload,version=workspace_records.version+1,archived_at=NULL,published_at=CASE WHEN ?='approved' THEN COALESCE(workspace_records.published_at,CURRENT_TIMESTAMP) ELSE workspace_records.published_at END,updated_at=CURRENT_TIMESTAMP",
      ).bind(jobId, enterpriseUserId, JSON.stringify(jobPayload), jobPayload.reviewStatus, jobPayload.reviewStatus),
    ];
    if (directApprove) {
      stmts.push(publicationOrderStatement(env.DB, "job", jobId, null));
    }
    await env.DB.batch(stmts);
    await writeAudit(owner.id, editingJobId ? "tech-update-enterprise-job" : "tech-provision-enterprise-job", "job", `${enterpriseUserId}:${jobId}`);
    return Response.json({ ok: true, jobId, company, title });
  }

  // 3. Provision or Update Student Account + Profile (+ Optional Initial Official Portrait)
  if (action === "provision-student") {
    const editingUserId = String(body.userId || "").trim();
    const stuName = String(body.name || "").trim().slice(0, 80);
    const school = String(body.school || "").trim().slice(0, 160);
    if (!stuName || !school) {
      return Response.json({ error: "请填写学生必填项：学生姓名与就读高校" }, { status: 400 });
    }

    const rawAvatar = String(body.avatarUrl || "").trim();
    const effectiveAvatar = resolveStudentAvatar(rawAvatar, stuName);
    const isStarPartner = Boolean(body.isStarPartner);
    const starPartnerNote = String(body.starPartnerNote || "").trim().slice(0, 160);
    const discoverable = body.discoverable !== false;

    let userId = editingUserId;
    let finalEmail = "";

    if (!editingUserId) {
      try {
        finalEmail = validateEmail(body.email);
      } catch {
        return Response.json({ error: "请分配有效的学生登录邮箱地址" }, { status: 400 });
      }
      const password = String(body.password || "");
      if (!validatePassword(password).valid) {
        return Response.json({ error: "初始密码须为 8-20 位英文、数字与符号（含大小写字母/数字/符号至少三类，无空格）" }, { status: 400 });
      }
      const dup = await env.DB.prepare("SELECT id FROM users WHERE lower(email)=?").bind(finalEmail).first();
      if (dup) {
        return Response.json({ error: `邮箱 ${finalEmail} 已被占用，请更换邮箱或在列表中直接修改` }, { status: 409 });
      }
      userId = crypto.randomUUID();
      const cred = await hashPassword(password, pepper);
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO users(id,email,name,role,status,avatar_url,is_star_partner,star_partner_note,star_partner_at,discoverable,created_at,updated_at) VALUES(?,?,?,'student','active',?,?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
        ).bind(userId, finalEmail, stuName, effectiveAvatar, isStarPartner ? 1 : 0, starPartnerNote, isStarPartner ? 1 : 0, discoverable ? 1 : 0),
        env.DB.prepare("INSERT INTO password_credentials(user_id,algorithm,version,iterations,salt,password_hash) VALUES(?,?,?,?,?,?)").bind(
          userId,
          cred.algorithm,
          cred.version,
          cred.iterations,
          cred.salt,
          cred.hash,
        ),
      ]);
    } else {
      const existingUser = await env.DB.prepare("SELECT id,email,role FROM users WHERE id=?").bind(editingUserId).first<{ id: string; email: string; role: string }>();
      if (!existingUser || existingUser.role !== "student") {
        return Response.json({ error: "未找到目标学生账号" }, { status: 404 });
      }
      finalEmail = existingUser.email;
      await env.DB.prepare(
        "UPDATE users SET name=?,avatar_url=?,is_star_partner=?,star_partner_note=?,star_partner_at=CASE WHEN ?=1 THEN COALESCE(star_partner_at,CURRENT_TIMESTAMP) ELSE NULL END,discoverable=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
        .bind(stuName, effectiveAvatar, isStarPartner ? 1 : 0, starPartnerNote, isStarPartner ? 1 : 0, discoverable ? 1 : 0, userId)
        .run();
    }

    const contactEmail = String(body.contactEmail || finalEmail).trim();
    const studentPayload = {
      name: stuName,
      school,
      major: String(body.major || "").trim().slice(0, 160),
      grade: String(body.grade || "").trim().slice(0, 80),
      targetRole: String(body.targetRole || "").trim().slice(0, 160),
      headline: String(body.headline || "").trim().slice(0, 200),
      skills: String(body.skills || "").trim().slice(0, 2000),
      bio: String(body.bio || "").trim().slice(0, 4000),
      awards: String(body.awards || "").trim().slice(0, 2000),
      phone: String(body.phone || "").trim().slice(0, 40),
      email: contactEmail,
      avatarUrl: effectiveAvatar,
      discoverable,
    };

    const existingSp = await env.DB.prepare("SELECT id FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL LIMIT 1")
      .bind(userId)
      .first<{ id: string }>();
    const spId = existingSp?.id || crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO workspace_records(id,owner_id,kind,payload,version,archived_at,updated_at) VALUES(?,?,'student-profile',?,1,NULL,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,version=workspace_records.version+1,archived_at=NULL,updated_at=CURRENT_TIMESTAMP",
    )
      .bind(spId, userId, JSON.stringify(studentPayload))
      .run();

    const portraitTitle = String(body.portraitTitle || "").trim().slice(0, 160);
    if (portraitTitle) {
      const pId = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO student_experiences(id,student_id,source_type,source_id,category,title,role,description,output,evidence_url,badge_label,occurred_at,certified,is_public,sort_order,created_at,updated_at) VALUES(?,?,'official_grant',?,?,?,?,?,?,?,'星光计划官方认证',?,1,1,1600,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
      )
        .bind(
          pId,
          userId,
          `grant:${pId}`,
          String(body.portraitCategory || "官方共创").trim().slice(0, 40),
          portraitTitle,
          String(body.portraitRole || "核心成员").trim().slice(0, 100),
          String(body.portraitDescription || "").trim().slice(0, 2000),
          String(body.portraitOutput || "").trim().slice(0, 1000),
          String(body.portraitEvidenceUrl || "").trim().slice(0, 500),
          new Date().toISOString(),
        )
        .run();
    }

    await writeAudit(owner.id, editingUserId ? "tech-update-student" : "tech-provision-student", "user", userId);
    return Response.json({ ok: true, userId, email: finalEmail, name: stuName });
  }

  // 4. Modify Login Email Address and/or Login Password for Any Enterprise or Student Account
  if (action === "update-credentials") {
    const userId = String(body.userId || "").trim();
    if (!userId) return Response.json({ error: "缺少目标账号 ID" }, { status: 400 });

    const target = await env.DB.prepare("SELECT id,email,name,role FROM users WHERE id=?").bind(userId).first<{
      id: string;
      email: string;
      name: string;
      role: string;
    }>();
    if (!target) return Response.json({ error: "目标账号不存在" }, { status: 404 });

    const rawNewEmail = String(body.newEmail || "").trim();
    const rawNewPassword = String(body.newPassword || "");
    const revokeSessions = Boolean(body.revokeSessions);

    let updatedEmail = target.email;
    const changedParts: string[] = [];

    if (rawNewEmail && rawNewEmail.toLowerCase() !== target.email.toLowerCase()) {
      try {
        updatedEmail = validateEmail(rawNewEmail);
      } catch {
        return Response.json({ error: "新邮箱地址格式不正确" }, { status: 400 });
      }
      const conflict = await env.DB.prepare("SELECT id FROM users WHERE lower(email)=? AND id<>?").bind(updatedEmail, userId).first();
      if (conflict) {
        return Response.json({ error: `新邮箱 ${updatedEmail} 已被其他账号使用` }, { status: 409 });
      }
      await env.DB.prepare("UPDATE users SET email=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(updatedEmail, userId).run();

      // Sync contact email inside student-profile if it matched the old login email
      if (target.role === "student") {
        const sp = await env.DB.prepare("SELECT id,payload FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL LIMIT 1")
          .bind(userId)
          .first<{ id: string; payload: string }>();
        if (sp) {
          try {
            const parsed = JSON.parse(sp.payload) as Record<string, unknown>;
            if (!parsed.email || String(parsed.email).toLowerCase() === target.email.toLowerCase()) {
              parsed.email = updatedEmail;
              await env.DB.prepare("UPDATE workspace_records SET payload=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(parsed), sp.id).run();
            }
          } catch {
            /* ignore */
          }
        }
      }
      changedParts.push("email");
    }

    if (rawNewPassword) {
      if (!validatePassword(rawNewPassword).valid) {
        return Response.json({ error: "新密码须为 8-20 位英文、数字与符号（含大小写字母/数字/符号至少三类，不能含空格或中文）" }, { status: 400 });
      }
      const cred = await hashPassword(rawNewPassword, pepper);
      await env.DB.prepare(
        "INSERT INTO password_credentials(user_id,algorithm,version,iterations,salt,password_hash,password_changed_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET algorithm=excluded.algorithm,version=excluded.version,iterations=excluded.iterations,salt=excluded.salt,password_hash=excluded.password_hash,password_changed_at=CURRENT_TIMESTAMP",
      )
        .bind(userId, cred.algorithm, cred.version, cred.iterations, cred.salt, cred.hash)
        .run();
      await env.DB.prepare("DELETE FROM auth_rate_limits").run();
      changedParts.push("password");
    }

    if (!changedParts.length) {
      return Response.json({ error: "未检测到需要修改的邮箱或新密码" }, { status: 400 });
    }

    if (revokeSessions) {
      await env.DB.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE subject_type='account' AND subject_id=? AND revoked_at IS NULL").bind(userId).run();
    }

    await writeAudit(owner.id, `tech-update-credentials:${changedParts.join("+")}`, "user", userId);
    return Response.json({ ok: true, userId, email: updatedEmail, name: target.name, role: target.role, changedParts });
  }

  // 5. Update or Delete Homepage Contact / Enterprise Onboarding Inquiry
  if (action === "update-inquiry") {
    const id = String(body.inquiryId || "").trim();
    const status = ["pending", "contacted", "onboarded", "archived"].includes(String(body.status)) ? String(body.status) : "contacted";
    const adminNote = String(body.adminNote || "").trim().slice(0, 1000);
    if (!id) return Response.json({ error: "缺少线索记录 ID" }, { status: 400 });
    await env.DB.prepare("UPDATE contact_inquiries SET status=?,admin_note=?,handled_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(status, adminNote, owner.name || owner.id, id)
      .run();
    await writeAudit(owner.id, `inquiry-${status}`, "contact_inquiry", id);
    return Response.json({ ok: true });
  }

  // 6. Send Targeted or Broadcast In-App Notification
  if (action === "send-broadcast") {
    const targetScope = String(body.targetScope || "all_users");
    const targetUserId = String(body.targetUserId || "").trim();
    const title = String(body.title || "").trim().slice(0, 120);
    const messageBody = String(body.body || "").trim().slice(0, 1000);
    const targetUrl = String(body.targetUrl || "").trim().slice(0, 300);

    if (!title || !messageBody) {
      return Response.json({ error: "请填写通知标题与正文内容" }, { status: 400 });
    }

    let recipientIds: string[] = [];
    if (targetScope === "single_user" && targetUserId) {
      recipientIds = [targetUserId];
    } else if (targetScope === "all_students") {
      const r = await env.DB.prepare("SELECT id FROM users WHERE role='student' AND status='active'").all<{ id: string }>();
      recipientIds = r.results.map((x) => x.id);
    } else if (targetScope === "all_enterprises") {
      const r = await env.DB.prepare("SELECT id FROM users WHERE role='enterprise' AND status='active'").all<{ id: string }>();
      recipientIds = r.results.map((x) => x.id);
    } else if (targetScope === "star_partners") {
      const r = await env.DB.prepare("SELECT id FROM users WHERE role='student' AND status='active' AND COALESCE(is_star_partner,0)=1").all<{ id: string }>();
      recipientIds = r.results.map((x) => x.id);
    } else {
      const r = await env.DB.prepare("SELECT id FROM users WHERE role IN ('student','enterprise') AND status='active'").all<{ id: string }>();
      recipientIds = r.results.map((x) => x.id);
    }

    if (!recipientIds.length) {
      return Response.json({ error: "当前筛选范围内没有可接收通知的活跃账号" }, { status: 400 });
    }

    await Promise.all(recipientIds.map((uid) => notify(uid, "official-broadcast", title, messageBody, targetUrl)));
    await writeAudit(owner.id, `broadcast:${targetScope}:${recipientIds.length}`, "notification", title);
    return Response.json({ ok: true, sentCount: recipientIds.length });
  }

  // 7. Moderate & Remove Public Comment
  if (action === "delete-comment") {
    const commentId = String(body.commentId || "").trim();
    if (!commentId) return Response.json({ error: "缺少评论 ID" }, { status: 400 });
    await env.DB.prepare("UPDATE content_comments SET status='removed' WHERE id=?").bind(commentId).run();
    await writeAudit(owner.id, "tech-remove-comment", "content_comment", commentId);
    return Response.json({ ok: true });
  }

  // 8. Clear All Auth Rate-Limit Locks
  if (action === "clear-rate-limits") {
    await env.DB.prepare("DELETE FROM auth_rate_limits").run();
    await writeAudit(owner.id, "clear-rate-limits", "auth_rate_limits", "all");
    return Response.json({ ok: true });
  }

  // 9. Export Full JSON Disaster-Recovery Snapshot (Sanitized of secret hashes)
  if (action === "export-full-snapshot") {
    const [users, organizations, workspaceRecords, studentExperiences, registrations, internships, inquiries, settings] = await Promise.all([
      env.DB.prepare("SELECT id,email,name,role,status,avatar_url,is_star_partner,star_partner_note,discoverable,created_at,updated_at FROM users").all(),
      env.DB.prepare("SELECT * FROM organizations").all(),
      env.DB.prepare("SELECT * FROM workspace_records").all(),
      env.DB.prepare("SELECT * FROM student_experiences").all(),
      env.DB.prepare("SELECT * FROM activity_registrations").all(),
      env.DB.prepare("SELECT * FROM internship_applications").all(),
      env.DB.prepare("SELECT * FROM contact_inquiries").all(),
      env.DB.prepare("SELECT * FROM platform_settings").all(),
    ]);
    await writeAudit(owner.id, "export-full-json-snapshot", "system_export", "full_snapshot");
    return Response.json({
      ok: true,
      snapshot: {
        exportedAt: new Date().toISOString(),
        exportedBy: owner.name || owner.id,
        counts: {
          users: users.results.length,
          organizations: organizations.results.length,
          workspaceRecords: workspaceRecords.results.length,
          studentExperiences: studentExperiences.results.length,
          activityRegistrations: registrations.results.length,
          internshipApplications: internships.results.length,
          contactInquiries: inquiries.results.length,
        },
        tables: {
          users: users.results,
          organizations: organizations.results,
          workspace_records: workspaceRecords.results,
          student_experiences: studentExperiences.results,
          activity_registrations: registrations.results,
          internship_applications: internships.results,
          contact_inquiries: inquiries.results,
          platform_settings: settings.results,
        },
      },
    });
  }

  return Response.json({ error: "未知的技术管理指令" }, { status: 400 });
}

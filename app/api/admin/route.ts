import { env } from "cloudflare:workers";
import { validateRegistrationFields } from "../../../lib/services/registration-form";
import { normalizeChallenge, validateChallenge } from "../../../lib/challenges/model";
import { ensureCoreSchema, getPlatformSettings, notify, requireStaff, requireTechOwner, writeAudit } from "../../../db/runtime";
import { compactPublicationOrderStatement, publicationOrderStatement, publicationRank } from "../../../lib/platform/publication-order";

async function setup() {
  await ensureCoreSchema();
}

export async function GET(request: Request) {
  await setup();
  const user = await requireStaff(request);
  if (!user) return Response.json({ error: "需要审核端或技术端后台登录" }, { status: 401 });
  const isTechOwner = user.role === "admin";

  const [records, logs, registrations, organizations, enterpriseProfiles, settings, usersList, mediaSummary, sessionCount] = await Promise.all([
    env.DB.prepare(
      "SELECT id,owner_id AS ownerId,kind,payload,version,updated_at AS updatedAt FROM workspace_records WHERE archived_at IS NULL AND kind IN ('job','activity','content','blacklist') ORDER BY updated_at DESC",
    ).all(),
    isTechOwner
      ? env.DB.prepare(
          "SELECT id,actor_id AS actorId,action,target_type AS targetType,target_id AS targetId,created_at AS createdAt FROM audit_logs ORDER BY created_at DESC LIMIT 300",
        ).all()
      : Promise.resolve({ results: [] }),
    env.DB.prepare(
      "SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,answers,form_snapshot AS formSnapshot,status,attendance_status AS attendanceStatus,review_note AS reviewNote,reviewed_at AS reviewedAt,created_at AS createdAt FROM activity_registrations ORDER BY created_at DESC LIMIT 600",
    ).all(),
    env.DB.prepare(
      "SELECT id,owner_id AS ownerId,name,credit_code AS creditCode,COALESCE(avatar_url,'') AS avatarUrl,verification_status AS verificationStatus,verified_at AS verifiedAt,created_at AS createdAt,updated_at AS updatedAt FROM organizations ORDER BY updated_at DESC LIMIT 300",
    ).all(),
    env.DB.prepare(
      "SELECT owner_id AS ownerId,payload FROM workspace_records WHERE kind='enterprise-profile' AND archived_at IS NULL",
    ).all<{ ownerId: string; payload: string }>(),
    getPlatformSettings(),
    isTechOwner
      ? env.DB.prepare(
          "SELECT id,email,name,role,status,COALESCE(is_star_partner,0) AS isStarPartner,created_at AS createdAt,updated_at AS updatedAt FROM users ORDER BY created_at DESC LIMIT 500",
        ).all()
      : Promise.resolve({ results: [] }),
    isTechOwner
      ? env.DB.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(size),0) AS totalBytes FROM media_assets WHERE archived_at IS NULL").first<{ count: number; totalBytes: number }>()
      : Promise.resolve(null),
    isTechOwner
      ? env.DB.prepare("SELECT COUNT(*) AS count FROM auth_sessions WHERE revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP").first<{ count: number }>()
      : Promise.resolve(null),
  ]);

  const epMap = new Map<string, Record<string, unknown>>();
  for (const row of enterpriseProfiles.results) {
    try { epMap.set(row.ownerId, JSON.parse(row.payload)); } catch { /* ignore */ }
  }

  let systemHealth = null;
  if (isTechOwner) {
    systemHealth = {
      activeSessions: Number(sessionCount?.count || 0),
      mediaFiles: Number(mediaSummary?.count || 0),
      mediaBytes: Number(mediaSummary?.totalBytes || 0),
      totalRecords: records.results.length,
      totalUsers: usersList.results.length,
      totalOrganizations: organizations.results.length,
    };
  }

  return Response.json({
    operator: user.name || user.email || (isTechOwner ? "总体技术负责人" : "专业审核专员"),
    role: user.role,
    isTechOwner,
    settings,
    records: records.results
      .filter((r) => isTechOwner || r.kind !== "blacklist")
      .map((r) => ({
        ...r,
        payload: JSON.parse(String(r.payload)),
      })),
    logs: logs.results,
    registrations: registrations.results.map((r) => ({
      ...r,
      answers: JSON.parse(String(r.answers)),
      formFields: r.formSnapshot ? JSON.parse(String(r.formSnapshot)) : [],
      status: r.status === "registered" ? "pending" : r.status,
    })),
    organizations: organizations.results.map((o) => ({
      ...o,
      profile: epMap.get(String(o.ownerId)) || null,
    })),
    users: usersList.results,
    systemHealth,
  });
}

export async function POST(request: Request) {
  await setup();
  const user = await requireStaff(request);
  if (!user) return Response.json({ error: "需要审核端或技术端后台登录" }, { status: 401 });
  const body = (await request.json()) as {
    id?: string;
    ids?: string[];
    action?:
      | "configure"
      | "verify-organization"
      | "grant-star-partner"
      | "add-student-portrait"
      | "delete-student-portrait"
      | "update-setting"
      | "set-user-status"
      | "force-revoke-organization"
      | "export-full-table";
    organizationId?: string;
    studentId?: string;
    userId?: string;
    portraitId?: string;
    isStarPartner?: boolean;
    starPartnerNote?: string;
    title?: string;
    description?: string;
    role?: string;
    output?: string;
    evidenceUrl?: string;
    category?: string;
    occurredAt?: string;
    settingKey?: string;
    settingValue?: string;
    userStatus?: "active" | "suspended";
    exportTable?: "users" | "organizations" | "records" | "registrations" | "audit_logs";
    decision?: "approved" | "rejected";
    reason?: string;
    sortOrder?: number | string;
    featured?: boolean;
    version?: number;
  };

  // --- TECH OWNER EXCLUSIVE ACTIONS ---
  if (
    body.action &&
    ["update-setting", "set-user-status", "force-revoke-organization", "export-full-table"].includes(body.action)
  ) {
    const owner = await requireTechOwner(request);
    if (!owner) {
      return Response.json({ error: "该操作属于总体技术负责人最高独有权限，审核端密钥无权执行" }, { status: 403 });
    }

    if (body.action === "update-setting") {
      const allowedKeys = ["enterprise_activity_enabled", "enterprise_job_enabled", "enterprise_content_enabled"];
      const key = String(body.settingKey || "");
      const value = body.settingValue === "false" ? "false" : "true";
      if (!allowedKeys.includes(key)) return Response.json({ error: "未知的系统模块开关" }, { status: 400 });
      await env.DB.prepare(
        "INSERT INTO platform_settings(key,value,updated_by,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP",
      )
        .bind(key, value, owner.id)
        .run();
      await writeAudit(owner.id, `toggle-setting:${key}=${value}`, "platform_settings", key);
      return Response.json({ ok: true, key, value });
    }

    if (body.action === "set-user-status") {
      const targetUserId = String(body.userId || "").trim();
      const nextStatus = body.userStatus === "suspended" ? "suspended" : "active";
      if (!targetUserId) return Response.json({ error: "缺少目标账号" }, { status: 400 });
      const res = await env.DB.prepare("UPDATE users SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(nextStatus, targetUserId).run();
      if (!res.meta.changes) return Response.json({ error: "未找到该用户账号" }, { status: 404 });
      if (nextStatus === "suspended") {
        await env.DB.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE subject_type='account' AND subject_id=? AND revoked_at IS NULL").bind(targetUserId).run();
      }
      await writeAudit(owner.id, nextStatus === "suspended" ? "freeze-account" : "unfreeze-account", "user", targetUserId);
      return Response.json({ ok: true, status: nextStatus });
    }

    if (body.action === "force-revoke-organization") {
      const orgId = String(body.organizationId || "").trim();
      if (!orgId) return Response.json({ error: "缺少企业标识" }, { status: 400 });
      const org = await env.DB.prepare("SELECT owner_id AS ownerId,name FROM organizations WHERE id=?").bind(orgId).first<{ ownerId: string; name: string }>();
      if (!org) return Response.json({ error: "企业不存在" }, { status: 404 });
      await env.DB.prepare("UPDATE organizations SET verification_status='rejected',verified_by=?,verified_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(owner.id, orgId).run();
      await writeAudit(owner.id, "force-revoke-organization", "organization", orgId);
      await notify(org.ownerId, "organization-revoked", "企业主体认证已被撤销", String(body.reason || "平台技术治理已暂停贵司主体认证资质，请重新核对资料。"), "/workspace/enterprise/profile");
      return Response.json({ ok: true });
    }

    if (body.action === "export-full-table") {
      const table = body.exportTable || "users";
      let rows: Record<string, unknown>[] = [];
      if (table === "users") {
        rows = (await env.DB.prepare("SELECT id,email,name,role,status,is_star_partner,discoverable,created_at,updated_at FROM users ORDER BY created_at DESC").all()).results;
      } else if (table === "organizations") {
        rows = (await env.DB.prepare("SELECT id,owner_id,name,credit_code,verification_status,verified_by,verified_at,created_at FROM organizations ORDER BY created_at DESC").all()).results;
      } else if (table === "audit_logs") {
        rows = (await env.DB.prepare("SELECT id,actor_id,action,target_type,target_id,created_at FROM audit_logs ORDER BY id DESC LIMIT 2000").all()).results;
      } else if (table === "registrations") {
        rows = (await env.DB.prepare("SELECT id,activity_id,activity_title,student_owner_id,publisher_owner_id,status,attendance_status,review_note,created_at FROM activity_registrations ORDER BY created_at DESC").all()).results;
      } else {
        rows = (await env.DB.prepare("SELECT id,owner_id,kind,version,published_at,updated_at,json_extract(payload,'$.title') AS title,json_extract(payload,'$.reviewStatus') AS reviewStatus FROM workspace_records WHERE archived_at IS NULL ORDER BY updated_at DESC").all()).results;
      }
      await writeAudit(owner.id, `export-table:${table}`, "system_export", table);
      return Response.json({ ok: true, table, rows });
    }
  }

  // --- SHARED REVIEWER & TECH OWNER ACTIONS ---
  if (body.action === "verify-organization") {
    if (!body.organizationId || !["approved", "rejected"].includes(String(body.decision)))
      return Response.json({ error: "缺少企业认证决定" }, { status: 400 });
    if (body.decision === "rejected" && !body.reason?.trim())
      return Response.json({ error: "退回企业认证时必须填写原因" }, { status: 400 });
    const organization = await env.DB.prepare("SELECT owner_id AS ownerId,name FROM organizations WHERE id=?").bind(body.organizationId).first<{ ownerId: string; name: string }>();
    if (!organization) return Response.json({ error: "企业认证申请不存在" }, { status: 404 });
    const result = await env.DB.prepare("UPDATE organizations SET verification_status=?,verified_by=?,verified_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(body.decision === "approved" ? "verified" : "rejected", user.id, body.organizationId).run();
    if (!result.meta.changes) return Response.json({ error: "企业认证申请不存在" }, { status: 404 });
    await writeAudit(user.id, body.decision === "approved" ? "verify-organization" : "reject-organization", "organization", body.organizationId);
    await notify(
      organization.ownerId,
      "organization-verification",
      body.decision === "approved" ? "企业主体认证已通过" : "企业主体认证需要补充材料",
      body.decision === "approved" ? `${organization.name} 已获得平台发布与查看人才库权限。` : String(body.reason || "请补充企业认证材料。"),
      "/workspace/enterprise/profile",
    );
    return Response.json({ ok: true });
  }

  if (body.action === "grant-star-partner") {
    const studentId = String(body.studentId || "").trim();
    if (!studentId) return Response.json({ error: "请选择学生" }, { status: 400 });
    const student = await env.DB.prepare("SELECT id,name FROM users WHERE id=? AND role='student'").bind(studentId).first<{ id: string; name: string }>();
    if (!student) return Response.json({ error: "未找到该学生账号" }, { status: 404 });
    const granted = Boolean(body.isStarPartner);
    const note = String(body.starPartnerNote || "").trim().slice(0, 160);
    await env.DB.prepare(
      "UPDATE users SET is_star_partner=?,star_partner_note=?,star_partner_at=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=?",
    )
      .bind(granted ? 1 : 0, note, granted ? 1 : 0, studentId)
      .run();
    await writeAudit(user.id, granted ? "grant-star-partner" : "revoke-star-partner", "user", studentId);
    await notify(
      studentId,
      "star-partner-badge",
      granted ? "你已获授「星光伙伴」官方身份标识" : "「星光伙伴」身份标识已调整",
      granted ? "星光计划管理团队已为你点亮「星光伙伴」专属标识，将在个人主页、人才库及限时分享链接中展示。" : "如有疑问请联系项目团队。",
      "/workspace/student/profile",
    );
    return Response.json({ ok: true, isStarPartner: granted });
  }

  if (body.action === "add-student-portrait") {
    const studentId = String(body.studentId || "").trim();
    const title = String(body.title || "").trim().slice(0, 160);
    const description = String(body.description || "").trim().slice(0, 2000);
    const role = String(body.role || "").trim().slice(0, 100);
    const output = String(body.output || "").trim().slice(0, 1000);
    const evidenceUrl = String(body.evidenceUrl || "").trim().slice(0, 500);
    const category = String(body.category || "官方共创").trim().slice(0, 40);
    const occurredAt = body.occurredAt && /^\d{4}-\d{2}-\d{2}/.test(body.occurredAt) ? `${body.occurredAt.slice(0, 10)}T09:00:00+08:00` : new Date().toISOString();
    if (!studentId || !title) return Response.json({ error: "请填写学生与项目名称" }, { status: 400 });
    const student = await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='student'").bind(studentId).first();
    if (!student) return Response.json({ error: "未找到该学生账号" }, { status: 404 });

    const id = body.portraitId || crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO student_experiences(id,student_id,source_type,source_id,category,title,role,description,output,evidence_url,badge_label,occurred_at,certified,is_public,sort_order,created_at,updated_at) VALUES(?,?,'official_grant',?,?,?,?,?,?,?,'星光计划官方认证',?,1,1,1600,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET category=excluded.category,title=excluded.title,role=excluded.role,description=excluded.description,output=excluded.output,evidence_url=excluded.evidence_url,badge_label='星光计划官方认证',certified=1,updated_at=CURRENT_TIMESTAMP",
    )
      .bind(id, studentId, `grant:${id}`, category, title, role, description, output, evidenceUrl, occurredAt)
      .run();
    await writeAudit(user.id, "add-official-portrait", "student-experience", `${studentId}:${id}`);
    await notify(studentId, "official-portrait-added", "新增星光计划官方认证项目画像", `项目「${title}」已由平台官方为你添加认证画像。`, "/workspace/student/profile");
    return Response.json({ ok: true, id });
  }

  if (body.action === "delete-student-portrait") {
    const portraitId = String(body.portraitId || "").trim();
    if (!portraitId) return Response.json({ error: "缺少画像记录 ID" }, { status: 400 });
    await env.DB.prepare("DELETE FROM student_experiences WHERE id=?").bind(portraitId).run();
    await writeAudit(user.id, "delete-student-portrait", "student-experience", portraitId);
    return Response.json({ ok: true });
  }

  // Review & Configuration of job / activity / content
  const ids = Array.from(
    new Set(
      (Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : [])
        .map((id) => String(id).trim())
        .filter(Boolean),
    ),
  );
  const configuring = body.action === "configure";
  let requestedRank: number | null;
  try { requestedRank = publicationRank(body.sortOrder); }
  catch (error) { return Response.json({ error: (error as Error).message }, { status: 400 }); }
  if (!ids.length || (!configuring && !body.decision))
    return Response.json({ error: "缺少审核信息" }, { status: 400 });
  if (configuring && ids.length !== 1)
    return Response.json({ error: "展示设置仅支持逐条保存" }, { status: 400 });
  if (ids.length > 100)
    return Response.json({ error: "单次最多审核 100 条内容" }, { status: 400 });
  if (!configuring && body.decision === "rejected" && !body.reason?.trim())
    return Response.json({ error: "退回时必须填写修改意见" }, { status: 400 });

  const placeholders = ids.map(() => "?").join(",");
  const result = await env.DB.prepare(
    `SELECT id,owner_id AS ownerId,kind,payload,version FROM workspace_records WHERE archived_at IS NULL AND id IN (${placeholders})`,
  )
    .bind(...ids)
    .all();
  if (result.results.length !== ids.length)
    return Response.json({ error: "部分内容不存在，请刷新审核队列" }, { status: 404 });
  const rows = result.results.map((row) => ({
    ...row,
    id: String(row.id),
    ownerId: String(row.ownerId || ""),
    version: Number(row.version),
    kind: String(row.kind),
    current: JSON.parse(String(row.payload)) as Record<string, unknown>,
  }));
  // In V3, enterprise job, activity, AND content are all reviewable!
  const unsupported = rows.find(
    (row) =>
      configuring
        ? !["job", "activity", "content"].includes(row.kind)
        : !["job", "activity", "content"].includes(row.kind) || row.ownerId.startsWith("ja:"),
  );
  if (user.role !== "admin" && rows.some((row) => row.current.creatorId === user.id || row.current.submittedBy === user.id || row.ownerId === user.id))
    return Response.json({ error: "不能审核自己发布或最后编辑的内容" }, { status: 403 });
  if (unsupported)
    return Response.json(
      { error: "仅企业提交的实习职位、活动和内容需要审核；星光计划官方内容直接发布" },
      { status: 400 },
    );
  const alreadyReviewed = !configuring && user.role !== "admin" && rows.find(
    (row) => row.current.reviewStatus && row.current.reviewStatus !== "pending",
  );
  if (alreadyReviewed)
    return Response.json({ error: "队列中包含已处理内容，请刷新后重试" }, { status: 409 });

  const reviewedAt = new Date().toISOString();
  if (body.version !== undefined && rows.some((row) => Number(row.version) !== Number(body.version)))
    return Response.json({ error: "内容已更新，请刷新后再处理" }, { status: 409 });

  const statements = rows.flatMap((row) => {
    const single = rows.length === 1;
    const approvedStatusLabel = row.kind === "job" ? "招募中" : "已发布";
    const payload: Record<string, unknown> = {
      ...row.current,
      region: row.current.region || "湖南",
      sortOrder: Number(row.current.sortOrder || 0),
      featured: single
        ? Boolean(body.featured ?? row.current.featured)
        : Boolean(row.current.featured),
      reviewStatus: configuring ? row.current.reviewStatus : body.decision,
      reviewNote: configuring
        ? row.current.reviewNote
        : body.reason?.trim() ||
          (body.decision === "approved" ? "信息完整，星光计划审核通过" : ""),
      reviewedAt: configuring ? row.current.reviewedAt : reviewedAt,
      reviewedBy: configuring ? row.current.reviewedBy : user.name || user.id,
      status: configuring
        ? row.current.status
        : body.decision === "approved"
          ? approvedStatusLabel
          : "已退回",
    };
    if (single && body.category) {
      if (row.kind === "job") payload.jobCategory = body.category;
      else payload.category = body.category;
    }
    const json = JSON.stringify(payload);
    const changes = [
      env.DB.prepare(
        "UPDATE workspace_records SET payload=?,version=version+1,published_at=CASE WHEN json_extract(?,'$.reviewStatus')='approved' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE published_at END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND archived_at IS NULL",
      ).bind(json, json, row.id, Number(row.version)),
      env.DB.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM workspace_records WHERE id=? AND version=? AND payload=?) THEN 1 ELSE json('publication-write-conflict') END").bind(row.id, Number(row.version) + 1, json),
      env.DB.prepare(
        "INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,?,?,?)",
      ).bind(
        user.id,
        configuring
          ? "configure-publication"
          : rows.length > 1
            ? `batch-${body.decision}`
            : body.decision,
        configuring ? `publication:${row.kind}` : `review:${row.kind}`,
        row.id,
      ),
    ];
    if (payload.reviewStatus === "approved") changes.push(publicationOrderStatement(env.DB, row.kind, row.id, single && requestedRank !== null ? requestedRank : Number(row.current.sortOrder) > 0 ? Number(row.current.sortOrder) : null));
    else changes.push(compactPublicationOrderStatement(env.DB, row.kind));
    return changes;
  });
  try { await env.DB.batch(statements); }
  catch (error) {
    if (String(error).includes("malformed JSON")) return Response.json({ error: "内容刚刚被其他管理员更新，请刷新后重试" }, { status: 409 });
    throw error;
  }
  if (!configuring) {
    await Promise.all(
      rows.map((row) =>
        notify(
          row.ownerId,
          "publication-reviewed",
          body.decision === "approved" ? "提交内容已审核通过并上架" : "提交内容需修改后重提",
          `「${String(row.current.title || "企业发布")}」：${body.reason?.trim() || (body.decision === "approved" ? "已公开展示" : "请查看修改意见")}`,
          row.kind === "job" ? "/workspace/enterprise/positions" : row.kind === "activity" ? "/workspace/enterprise/activities" : "/workspace/enterprise/content",
        ),
      ),
    );
  }
  return Response.json({
    ok: true,
    count: rows.length,
    reviewStatus: configuring ? rows[0].current.reviewStatus : body.decision,
  });
}

export async function PUT(request: Request) {
  await setup();
  const user = await requireStaff(request);
  if (!user) return Response.json({ error: "需要审核端或技术端后台登录" }, { status: 401 });
  const body = (await request.json()) as {
    id?: string;
    kind?: "activity" | "content" | "blacklist";
    payload?: Record<string, unknown>;
  };
  if (
    !body.kind ||
    !["activity", "content", "blacklist"].includes(body.kind) ||
    !body.payload
  )
    return Response.json({ error: "发布类型不正确" }, { status: 400 });

  if (body.kind === "blacklist") {
    const owner = await requireTechOwner(request);
    if (!owner) return Response.json({ error: "诚信黑名单管理属于总体技术负责人独有权限" }, { status: 403 });
  }

  if (
    !String(body.payload.title || "").trim() ||
    !String(body.payload.summary || "").trim()
  )
    return Response.json({ error: "请填写标题与简介" }, { status: 400 });
  const id = body.id && /^[a-zA-Z0-9-]{4,100}$/.test(body.id)
    ? body.id
    : crypto.randomUUID();

  let previousPayload: Record<string, unknown> = {};
  if (body.id) {
    const existing = await env.DB.prepare(
      "SELECT kind,owner_id AS ownerId,payload FROM workspace_records WHERE id=? AND archived_at IS NULL",
    ).bind(id).first<{ kind: string; ownerId: string; payload: string }>();
    if (existing) {
      if (existing.kind !== body.kind) {
        return Response.json({ error: "不能改变已有记录的内容类型" }, { status: 409 });
      }
      try { previousPayload = JSON.parse(existing.payload); } catch { previousPayload = {}; }
    }
  }

  const now = new Date().toISOString();
  if (body.kind === "activity") {
    const formErrors = validateRegistrationFields(body.payload.registrationFields);
    if (formErrors.length) return Response.json({ error: formErrors.join("；") }, { status: 400 });
    body.payload.challenge = normalizeChallenge(body.payload.challenge);
    const errors = validateChallenge(body.payload.challenge);
    if (errors.length) return Response.json({ error: errors.join("；") }, { status: 400 });
  }
  let requestedRank: number | null;
  try { requestedRank = publicationRank(body.payload.sortOrder); }
  catch (error) { return Response.json({ error: (error as Error).message }, { status: 400 }); }

  const payload = {
    ...previousPayload,
    ...body.payload,
    id,
    publisher: String(body.payload.publisher || previousPayload.publisher || "星光计划"),
    region: "湖南",
    place:
      body.kind === "activity"
        ? String(body.payload.place || previousPayload.place || "长沙")
        : body.payload.place,
    sortOrder: requestedRank || Number(previousPayload.sortOrder || 0) || 0,
    featured: Boolean(body.payload.featured ?? previousPayload.featured),
    reviewStatus: "approved",
    reviewNote:
      body.kind === "blacklist"
        ? "星光计划诚信记录"
        : "星光计划官方发布",
    reviewedAt: now,
    reviewedBy: user.name || user.id,
    submittedAt: String(previousPayload.submittedAt || now),
    publishedAt: String(body.payload.publishedAt || previousPayload.publishedAt || now.slice(0, 10)),
    status:
      body.kind === "blacklist"
        ? "已记录"
        : String(body.payload.status || "已发布"),
  };
  const json = JSON.stringify(payload);
  if (json.length > 120000)
    return Response.json({ error: "内容过长" }, { status: 400 });
  const statements = [
    env.DB.prepare(
      "INSERT INTO workspace_records(id,owner_id,kind,payload,published_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,version=workspace_records.version+1,updated_at=CURRENT_TIMESTAMP",
    ).bind(id, `ja:${user.id}`, body.kind, json),
    env.DB.prepare(
      "INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,?,?,?)",
    ).bind(user.id, body.id ? `update-${body.kind}` : "direct-publish", body.kind, id),
  ];
  if (body.kind !== "blacklist") statements.push(publicationOrderStatement(env.DB, body.kind, id, requestedRank));
  await env.DB.batch(statements);
  return Response.json({ ok: true, id });
}

export async function DELETE(request: Request) {
  await setup();
  const user = await requireStaff(request);
  if (!user) return Response.json({ error: "需要审核端或技术端后台登录" }, { status: 401 });
  const body = await request.json() as { id?: string; reason?: string; version?: number };
  if (!body.id || !body.reason?.trim()) return Response.json({ error: "请填写删除原因" }, { status: 400 });
  const row = await env.DB.prepare("SELECT id,owner_id AS ownerId,kind,payload,version FROM workspace_records WHERE id=? AND archived_at IS NULL").bind(body.id).first<{ id: string; ownerId: string; kind: string; payload: string; version: number }>();
  if (!row || !["job", "activity", "content", "blacklist"].includes(row.kind)) return Response.json({ error: "内容不存在或已经删除" }, { status: 404 });
  if (row.kind === "blacklist" && user.role !== "admin") {
    return Response.json({ error: "诚信记录仅最高权限技术负责人可移除" }, { status: 403 });
  }
  if (body.version !== undefined && body.version !== row.version) return Response.json({ error: "内容已更新，请刷新后再删除" }, { status: 409 });
  const payload = { ...JSON.parse(row.payload), moderationDeleted: true, publicationStatus: "removed", status: "已删除", removalReason: body.reason.trim().slice(0, 1000), removedBy: user.id, removedAt: new Date().toISOString() };
  const json = JSON.stringify(payload);
  try {
    const batch = [
      env.DB.prepare("UPDATE workspace_records SET payload=?,archived_at=CURRENT_TIMESTAMP,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND archived_at IS NULL").bind(json, row.id, row.version),
      env.DB.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM workspace_records WHERE id=? AND version=? AND payload=?) THEN 1 ELSE json('publication-write-conflict') END").bind(row.id, row.version + 1, json),
      env.DB.prepare("INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,'moderation-delete',?,?)").bind(user.id, row.kind, row.id),
    ];
    if (row.kind !== "blacklist") batch.push(compactPublicationOrderStatement(env.DB, row.kind));
    if (!row.ownerId.startsWith("ja:")) {
      batch.push(
        env.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body,target_url) VALUES(?,?,'moderation-delete','发布内容已被平台下架移除',?,?)").bind(
          crypto.randomUUID(),
          row.ownerId,
          `${String(payload.title || "发布内容")}：${payload.removalReason}`,
          "/workspace/enterprise/content",
        ),
      );
    }
    await env.DB.batch(batch);
  } catch (error) {
    if (String(error).includes("malformed JSON")) return Response.json({ error: "内容刚刚发生变更，请刷新后重试" }, { status: 409 });
    throw error;
  }
  return Response.json({ ok: true, id: row.id });
}

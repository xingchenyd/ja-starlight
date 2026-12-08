import { env } from "cloudflare:workers";
import { ensureCoreSchema, getActor, notify, requireStaff, requireVerifiedEnterprise, writeAudit } from "../../../db/runtime";

export async function GET(request: Request) {
  await ensureCoreSchema();
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");

  if (scope === "staff") {
    const staff = await requireStaff(request);
    if (!staff) return Response.json({ error: "需要审核端或技术端权限" }, { status: 401 });
    const rows = await env.DB.prepare(
      "SELECT id,job_id AS jobId,job_title AS jobTitle,company_name AS companyName,enterprise_id AS enterpriseId,student_id AS studentId,student_email AS studentEmail,student_name AS studentName,role_title AS roleTitle,status,outcome_note AS outcomeNote,evidence_url AS evidenceUrl,certified_at AS certifiedAt,certified_by AS certifiedBy,created_at AS createdAt,updated_at AS updatedAt FROM internship_applications ORDER BY updated_at DESC LIMIT 500",
    ).all();
    return Response.json({ applications: rows.results });
  }

  const actor = await getActor(request);
  if (!actor) return Response.json({ error: "请先登录" }, { status: 401 });

  if (actor.role === "enterprise") {
    const rows = await env.DB.prepare(
      "SELECT id,job_id AS jobId,job_title AS jobTitle,company_name AS companyName,enterprise_id AS enterpriseId,student_id AS studentId,student_email AS studentEmail,student_name AS studentName,role_title AS roleTitle,status,outcome_note AS outcomeNote,evidence_url AS evidenceUrl,certified_at AS certifiedAt,certified_by AS certifiedBy,created_at AS createdAt,updated_at AS updatedAt FROM internship_applications WHERE enterprise_id=? ORDER BY updated_at DESC LIMIT 300",
    )
      .bind(actor.id)
      .all();
    return Response.json({ applications: rows.results });
  }

  if (actor.role === "student") {
    const rows = await env.DB.prepare(
      "SELECT id,job_id AS jobId,job_title AS jobTitle,company_name AS companyName,enterprise_id AS enterpriseId,student_id AS studentId,student_email AS studentEmail,student_name AS studentName,role_title AS roleTitle,status,outcome_note AS outcomeNote,evidence_url AS evidenceUrl,certified_at AS certifiedAt,certified_by AS certifiedBy,created_at AS createdAt,updated_at AS updatedAt FROM internship_applications WHERE student_id=? ORDER BY updated_at DESC",
    )
      .bind(actor.id)
      .all();
    return Response.json({ applications: rows.results });
  }

  return Response.json({ applications: [] });
}

export async function POST(request: Request) {
  await ensureCoreSchema();
  const body = (await request.json().catch(() => ({}))) as {
    action?: "student-mark-applied" | "associate-student" | "complete-internship";
    applicationId?: string;
    jobId?: string;
    studentEmail?: string;
    roleTitle?: string;
    description?: string;
    outcome?: string;
    evidenceUrl?: string;
  };

  // Channel 1: Student marks "I have applied via email"
  if (body.action === "student-mark-applied") {
    const actor = await getActor(request);
    if (!actor || actor.role !== "student") return Response.json({ error: "请先登录学生账号" }, { status: 401 });
    const jobId = String(body.jobId || "").trim();
    if (!jobId) return Response.json({ error: "缺少实习岗位标识" }, { status: 400 });

    const jobRow = await env.DB.prepare(
      "SELECT id,owner_id AS ownerId,payload FROM workspace_records WHERE id=? AND kind='job' AND archived_at IS NULL LIMIT 1",
    )
      .bind(jobId)
      .first<{ id: string; ownerId: string; payload: string }>();
    if (!jobRow) return Response.json({ error: "实习岗位不存在或已下线" }, { status: 404 });
    const jobPayload = JSON.parse(jobRow.payload);
    if (jobPayload.reviewStatus !== "approved") {
      return Response.json({ error: "该实习岗位暂未开放投递" }, { status: 400 });
    }

    const profileRow = await env.DB.prepare(
      "SELECT payload FROM workspace_records WHERE owner_id=? AND kind='student-profile' AND archived_at IS NULL LIMIT 1",
    )
      .bind(actor.id)
      .first<{ payload: string }>();
    const profile = profileRow ? JSON.parse(profileRow.payload) : {};
    const studentName = String(profile.name || actor.name || "星光同学").trim();
    const contactEmail = String(profile.email || actor.email).trim();
    const jobTitle = String(jobPayload.title || "企业实习岗位");
    const companyName = String(jobPayload.company || "合作企业");

    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO internship_applications(id,job_id,job_title,company_name,enterprise_id,student_id,student_email,student_name,role_title,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'applied',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(job_id,student_id) DO UPDATE SET student_email=excluded.student_email,student_name=excluded.student_name,updated_at=CURRENT_TIMESTAMP",
    )
      .bind(id, jobRow.id, jobTitle, companyName, jobRow.ownerId, actor.id, contactEmail, studentName, jobTitle)
      .run();

    await writeAudit(actor.id, "mark-internship-applied", "job", jobRow.id);
    await notify(
      jobRow.ownerId,
      "internship-applied",
      "新的实习投递意向登记",
      `${studentName}（${contactEmail}）已向「${jobTitle}」发送简历邮件并登记投递，请查收企业邮箱。`,
      "/workspace/enterprise/positions",
    );
    return Response.json({ ok: true, status: "applied" });
  }

  // Channel 2: Enterprise or Staff associates a hired student by email OR completes internship to grant official portrait!
  const staff = await requireStaff(request);
  let enterpriseActor = null;
  if (!staff) {
    const verified = await requireVerifiedEnterprise(request);
    if (verified.response) return verified.response;
    enterpriseActor = verified.actor;
  }
  const actorId = staff?.id || enterpriseActor?.id || "";

  if (body.action === "associate-student") {
    const jobId = String(body.jobId || "").trim();
    const studentEmail = String(body.studentEmail || "").trim().toLowerCase();
    if (!jobId || !studentEmail) return Response.json({ error: "请选择实习岗位并输入学生注册邮箱" }, { status: 400 });

    const jobRow = await env.DB.prepare(
      "SELECT id,owner_id AS ownerId,payload FROM workspace_records WHERE id=? AND kind='job' AND archived_at IS NULL LIMIT 1",
    )
      .bind(jobId)
      .first<{ id: string; ownerId: string; payload: string }>();
    if (!jobRow) return Response.json({ error: "未找到该实习岗位" }, { status: 404 });
    if (!staff && jobRow.ownerId !== actorId) return Response.json({ error: "无权操作其他企业的实习岗位" }, { status: 403 });

    const student = await env.DB.prepare(
      "SELECT id,email,name FROM users WHERE lower(email)=? AND role='student' LIMIT 1",
    )
      .bind(studentEmail)
      .first<{ id: string; email: string; name: string }>();
    if (!student) return Response.json({ error: "未找到该邮箱对应的注册学生账号，请确认学生注册邮箱" }, { status: 404 });

    const jobPayload = JSON.parse(jobRow.payload);
    const jobTitle = String(jobPayload.title || "企业实习岗位");
    const companyName = String(jobPayload.company || "合作企业");
    const roleTitle = String(body.roleTitle || jobTitle).trim().slice(0, 100);
    const id = crypto.randomUUID();

    await env.DB.prepare(
      "INSERT INTO internship_applications(id,job_id,job_title,company_name,enterprise_id,student_id,student_email,student_name,role_title,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'accepted',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(job_id,student_id) DO UPDATE SET role_title=excluded.role_title,status=CASE WHEN internship_applications.status='completed' THEN 'completed' ELSE 'accepted' END,updated_at=CURRENT_TIMESTAMP",
    )
      .bind(id, jobRow.id, jobTitle, companyName, jobRow.ownerId, student.id, student.email, student.name, roleTitle)
      .run();

    await writeAudit(actorId, "associate-intern-student", "internship_application", `${jobRow.id}:${student.id}`);
    await notify(student.id, "internship-accepted", "企业已确认你的实习参与", `${companyName} 已将你关联至「${jobTitle}」实习名单。`, "/workspace/student/profile");
    return Response.json({ ok: true, studentName: student.name });
  }

  if (body.action === "complete-internship") {
    let app = body.applicationId
      ? await env.DB.prepare(
          "SELECT id,job_id AS jobId,job_title AS jobTitle,company_name AS companyName,enterprise_id AS enterpriseId,student_id AS studentId,student_email AS studentEmail,student_name AS studentName,role_title AS roleTitle FROM internship_applications WHERE id=? LIMIT 1",
        )
          .bind(body.applicationId)
          .first<{
            id: string;
            jobId: string;
            jobTitle: string;
            companyName: string;
            enterpriseId: string;
            studentId: string;
            studentEmail: string;
            studentName: string;
            roleTitle: string;
          }>()
      : null;

    if (!app && body.jobId && body.studentEmail) {
      const jobRow = await env.DB.prepare("SELECT id,owner_id AS ownerId,payload FROM workspace_records WHERE id=? AND kind='job' LIMIT 1").bind(body.jobId).first<{ id: string; ownerId: string; payload: string }>();
      const student = await env.DB.prepare("SELECT id,email,name FROM users WHERE lower(email)=? AND role='student' LIMIT 1").bind(body.studentEmail.trim().toLowerCase()).first<{ id: string; email: string; name: string }>();
      if (!jobRow || !student) return Response.json({ error: "未找到对应的实习岗位或学生注册邮箱" }, { status: 404 });
      const jp = JSON.parse(jobRow.payload);
      const newId = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO internship_applications(id,job_id,job_title,company_name,enterprise_id,student_id,student_email,student_name,role_title,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'accepted',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(job_id,student_id) DO UPDATE SET updated_at=CURRENT_TIMESTAMP",
      )
        .bind(newId, jobRow.id, String(jp.title || "实习岗位"), String(jp.company || "合作企业"), jobRow.ownerId, student.id, student.email, student.name, String(body.roleTitle || jp.title || "实习生"))
        .run();
      app = await env.DB.prepare(
        "SELECT id,job_id AS jobId,job_title AS jobTitle,company_name AS companyName,enterprise_id AS enterpriseId,student_id AS studentId,student_email AS studentEmail,student_name AS studentName,role_title AS roleTitle FROM internship_applications WHERE job_id=? AND student_id=? LIMIT 1",
      )
        .bind(jobRow.id, student.id)
        .first();
    }

    if (!app) return Response.json({ error: "未找到该实习参与记录" }, { status: 404 });
    if (!staff && app.enterpriseId !== actorId) return Response.json({ error: "无权完结其他企业的实习记录" }, { status: 403 });

    const roleTitle = String(body.roleTitle || app.roleTitle || app.jobTitle || "实习生").trim().slice(0, 100);
    const outcome = String(body.outcome || "按期完成企业实习岗位任务并通过结项确认").trim().slice(0, 1000);
    const description = String(body.description || `在 ${app.companyName} 参与「${app.jobTitle}」实习实践，完成岗位核心协作工作。`).trim().slice(0, 1500);
    const evidenceLink = String(body.evidenceUrl || `https://star-plan.com/opportunities/${encodeURIComponent(app.jobId)}`).trim().slice(0, 500);
    const portraitTitle = `${app.companyName} · ${app.jobTitle}`;

    await env.DB.batch([
      env.DB.prepare(
        "UPDATE internship_applications SET status='completed',role_title=?,outcome_note=?,evidence_url=?,certified_at=CURRENT_TIMESTAMP,certified_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      ).bind(roleTitle, outcome, evidenceLink, actorId, app.id),
      env.DB.prepare(
        "INSERT INTO student_experiences(id,student_id,source_type,source_id,category,title,role,description,output,evidence_url,badge_label,occurred_at,certified,is_public,sort_order,created_at,updated_at) VALUES(?,?,'internship',?,'企业实习',?,?,?,?,?,'星光计划官方认证',CURRENT_TIMESTAMP,1,1,1500,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(student_id,source_type,source_id) DO UPDATE SET title=excluded.title,role=excluded.role,description=excluded.description,output=excluded.output,evidence_url=excluded.evidence_url,badge_label='星光计划官方认证',certified=1,updated_at=CURRENT_TIMESTAMP",
      ).bind(crypto.randomUUID(), app.studentId, app.id, portraitTitle, roleTitle, description, outcome, evidenceLink),
      env.DB.prepare("INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,'complete-internship-portrait','internship_application',?)").bind(actorId, app.id),
    ]);

    await notify(
      app.studentId,
      "internship-certified",
      "获得星光计划官方实习认证画像",
      `你在 ${app.companyName} 的「${app.jobTitle}」实习已确认完成，官方认证画像已同步至你的个人主页！`,
      "/workspace/student/profile",
    );
    return Response.json({ ok: true, status: "completed", applicationId: app.id });
  }

  return Response.json({ error: "不支持的实习管理操作" }, { status: 400 });
}

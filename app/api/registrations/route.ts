import { env } from "cloudflare:workers";
import { businessContext, businessHost, hasBusinessRole } from "../../../lib/campus/access";
import { deadlineAt, normalizeChallenge } from "../../../lib/challenges/model";
import { activities as seedActivities } from "../../data";
import type { RegistrationField } from "../../data";
import { defaultRegistrationFields, validateRegistrationAnswers, validateRegistrationFields } from "../../../lib/services/registration-form";
import { ensureCoreSchema, getActor, notify, requireStaff, writeAudit } from "../../../db/runtime";
import { normalizeDateTime, reminderBefore } from "../../../lib/services/student";
import {
  canReviewRegistration,
  registrationReviewScope,
  type RegistrationReviewScope,
} from "../../../lib/services/registration-governance";

type ActivityRow = { id: string; ownerId: string; payload: string; archivedAt?: string | null };
type RegistrationRow = {
  id: string;
  activityId: string;
  activityTitle: string;
  publisherOwnerId?: string;
  studentOwnerId?: string;
  answers: string;
  formSnapshot?: string;
  status: string;
  attendanceStatus?: string;
  reviewNote?: string;
  reviewedAt?: string | null;
  createdAt: string;
};

async function setup() {
  await ensureCoreSchema();
  const columns = await env.DB.prepare("PRAGMA table_info(activity_registrations)").all();
  const names = new Set(columns.results.map((row) => String(row.name)));
  const alters = [];
  if (!names.has("review_note")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN review_note TEXT NOT NULL DEFAULT ''"));
  if (!names.has("reviewed_at")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN reviewed_at TEXT"));
  if (!names.has("updated_at")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN updated_at TEXT"));
  if (!names.has("cancelled_at")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN cancelled_at TEXT"));
  if (!names.has("attendance_status")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN attendance_status TEXT NOT NULL DEFAULT 'unconfirmed'"));
  if (!names.has("form_snapshot")) alters.push(env.DB.prepare("ALTER TABLE activity_registrations ADD COLUMN form_snapshot TEXT NOT NULL DEFAULT '[]'"));
  if (alters.length) await env.DB.batch(alters);
}

function cleanAnswers(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("报名信息格式不正确");
  if (Object.keys(value).length > 40) throw new Error("报名问题数量过多");
  for (const [key, answer] of Object.entries(value)) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(key) || ["__proto__", "constructor", "prototype"].includes(key) || typeof answer !== "string") throw new Error("报名答案格式不正确");
    if (answer.length > 5000) throw new Error("单题回答最多5000字，请缩短后重新提交");
  }
  const clean = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, answer]) => [
      String(key).slice(0, 80),
      String(answer ?? ""),
    ]),
  );
  const json = JSON.stringify(clean);
  if (json.length > 200000) throw new Error("报名信息过长");
  return { clean, json };
}

function parseRegistration(row: RegistrationRow) {
  return {
    ...row,
    answers: JSON.parse(String(row.answers)),
    formFields: JSON.parse(row.formSnapshot || "[]"),
    status: row.status === "registered" ? "pending" : row.status,
    attendanceStatus: row.attendanceStatus || "unconfirmed",
    reviewNote: row.reviewNote || "",
  };
}

async function activities() {
  const rows = await env.DB.prepare(
    "SELECT id,owner_id AS ownerId,payload,archived_at AS archivedAt FROM workspace_records WHERE kind='activity'",
  ).all();
  return rows.results as unknown as ActivityRow[];
}

function findActivity(rows: ActivityRow[], activityId: string) {
  return rows.find((row) => {
    if (row.id === activityId) return true;
    try {
      return String(JSON.parse(String(row.payload)).id || "") === activityId;
    } catch {
      return false;
    }
  });
}

export async function GET(request: Request) {
  await setup();
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope === "ja") {
    const staff = await requireStaff(request);
    const context = staff ? null : await businessContext(request);
    const admin = staff || (context && hasBusinessRole(context, "project_lead") ? context.actor : null);
    if (!admin)
      return Response.json({ error: "需要星光计划审核端或技术端权限" }, { status: 401 });
    const allFlag = new URL(request.url).searchParams.get("all") === "1";
    const rows = await env.DB.prepare(
      `SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,answers,form_snapshot AS formSnapshot,status,attendance_status AS attendanceStatus,review_note AS reviewNote,reviewed_at AS reviewedAt,created_at AS createdAt FROM activity_registrations ${allFlag ? "" : "WHERE publisher_owner_id LIKE 'ja:%'"} ORDER BY created_at DESC LIMIT 800`,
    ).all();
    return Response.json({
      registrations: (rows.results as unknown as RegistrationRow[]).map(parseRegistration),
    });
  }
  if (scope === "publisher") {
    const identity = await getActor(request, "enterprise");
    if (!identity)
      return Response.json({ registrations: [] }, { status: 401 });
    if (identity.role !== "enterprise")
      return Response.json({ error: "仅企业账号可查看报名数据" }, { status: 403 });
    const registrationRows = await env.DB.prepare(
      "SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,answers,form_snapshot AS formSnapshot,status,attendance_status AS attendanceStatus,review_note AS reviewNote,reviewed_at AS reviewedAt,created_at AS createdAt FROM activity_registrations WHERE publisher_owner_id=? ORDER BY created_at DESC LIMIT 500",
    )
      .bind(identity.id)
      .all();
    return Response.json({
      registrations: (registrationRows.results as unknown as RegistrationRow[]).map(parseRegistration),
    });
  }
  const identity = await getActor(request, "student");
  if (!identity) return Response.json({ registrations: [] }, { status: 401 });
  if (identity.role !== "student")
    return Response.json({ error: "仅学生账号可查看报名" }, { status: 403 });
  const owner = identity.id;
  const rows = await env.DB.prepare(
    "SELECT id,activity_id AS activityId,activity_title AS activityTitle,answers,form_snapshot AS formSnapshot,status,attendance_status AS attendanceStatus,review_note AS reviewNote,reviewed_at AS reviewedAt,created_at AS createdAt FROM activity_registrations WHERE student_owner_id=? ORDER BY created_at DESC",
  )
    .bind(owner)
    .all();
  return Response.json({
    registrations: (rows.results as unknown as RegistrationRow[]).map(parseRegistration),
  });
}

export async function POST(request: Request) {
  await setup();
  const identity = await getActor(request, "student");
  if (!identity)
    return Response.json({ error: "缺少报名身份" }, { status: 401 });
  if (identity.role !== "student")
    return Response.json({ error: "仅学生账号可报名活动" }, { status: 403 });
  const student = identity.id;
  const body = (await request.json()) as {
    activityId?: string;
    activityTitle?: string;
    activityDate?: string;
    activityEnd?: string;
    answers?: Record<string, string>;
  };
  if (
    !body.activityId ||
    !body.activityTitle ||
    !body.answers ||
    Object.keys(body.answers).length === 0
  )
    return Response.json({ error: "请完整填写报名信息" }, { status: 400 });
  let answerData: { clean: Record<string, string>; json: string };
  try {
    answerData = cleanAnswers(body.answers);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "报名信息不正确" },
      { status: 400 },
    );
  }
  const activityRows = await activities();
  const record = findActivity(activityRows, body.activityId);
  const seedActivity = !record
    ? seedActivities.find((activity) => activity.id === body.activityId)
    : undefined;
  if (!record && !seedActivity)
    return Response.json(
      { error: "活动不存在或已下线，请刷新活动列表" },
      { status: 404 },
    );
  let publisher = "ja:seed";
  let canonicalActivityId = body.activityId;
  let canonicalTitle = String(body.activityTitle).trim().slice(0, 200);
  let startAt = normalizeDateTime(body.activityDate);
  let endAt = normalizeDateTime(body.activityEnd);
  let formFields: RegistrationField[] = defaultRegistrationFields();
  let capacity = 0;
  if (seedActivity) {
    formFields = seedActivity.registrationFields?.length ? seedActivity.registrationFields : formFields;
    if (["报名截止", "已结束", "已完结", "已满员"].includes(seedActivity.status))
      return Response.json({ error: "该活动当前不可报名" }, { status: 400 });
    const missing = (seedActivity.registrationFields || []).find(
      (field) => field.required && !answerData.clean[field.id],
    );
    if (missing)
      return Response.json({ error: `请填写：${missing.label}` }, { status: 400 });
    canonicalActivityId = seedActivity.id;
    canonicalTitle = seedActivity.title;
    startAt = normalizeDateTime(seedActivity.date) || startAt;
    if (seedActivity.capacity > 0) capacity = seedActivity.capacity;
  }
  if (record) {
    const payload = JSON.parse(String(record.payload));
    if (record.archivedAt) return Response.json({ error: "该活动已下线" }, { status: 409 });
    if (payload.reviewStatus !== "approved")
      return Response.json({ error: "该活动暂未开放报名" }, { status: 400 });
    if (["报名截止", "已结束", "已完结", "已满员"].includes(String(payload.status || "")))
      return Response.json({ error: "该活动当前不可报名" }, { status: 400 });
    const challenge = normalizeChallenge(payload.challenge);
    if (challenge.enabled && Date.now() > deadlineAt(challenge.registrationDeadline)) return Response.json({ error: "竞赛报名已截止" }, { status: 409 });
    const deadline = String(challenge.enabled ? challenge.registrationDeadline : payload.registrationDeadline || payload.deadline || payload.date || "");
    if (deadline && /^\d{4}-\d{2}-\d{2}/.test(deadline)) {
      const closeAt = new Date(`${deadline.slice(0, 10)}T23:59:59+08:00`);
      if (Date.now() > closeAt.getTime())
        return Response.json({ error: "该活动报名已截止" }, { status: 400 });
    }
    const fields: RegistrationField[] = Array.isArray(payload.registrationFields) && payload.registrationFields.length ? payload.registrationFields : defaultRegistrationFields();
    formFields = fields;
    const missing = fields.find(
      (field) => field.required && !answerData.clean[String(field.id || "")],
    );
    if (missing)
      return Response.json({ error: `请填写：${String(missing.label || "必填信息")}` }, { status: 400 });
    const emailField = fields.find((field) => field.type === "email");
    if (
      emailField &&
      answerData.clean[String(emailField.id || "")] &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answerData.clean[String(emailField.id)])
    )
      return Response.json({ error: "请填写有效邮箱" }, { status: 400 });
    const phoneField = fields.find((field) => field.type === "tel");
    if (
      phoneField &&
      answerData.clean[String(phoneField.id || "")] &&
      !/^[0-9+\-\s]{7,24}$/.test(answerData.clean[String(phoneField.id)])
    )
      return Response.json({ error: "请填写有效联系电话" }, { status: 400 });
    publisher = String(record.ownerId);
    canonicalActivityId = record.id;
    canonicalTitle = String(payload.title || canonicalTitle).slice(0, 200);
    startAt = normalizeDateTime(payload.startAt || payload.date) || startAt;
    endAt = normalizeDateTime(payload.endAt || payload.endDate) || endAt;
    capacity = Number(payload.capacity || 0);
  }
  const formErrors = validateRegistrationFields(formFields);
  if (formErrors.length) return Response.json({ error: "主办方报名问卷配置有误，请联系主办方" }, { status: 409 });
  const answerErrors = validateRegistrationAnswers(formFields, answerData.clean);
  if (answerErrors.length) return Response.json({ error: answerErrors[0] }, { status: 400 });
  const previous = await env.DB.prepare(
    "SELECT id,status FROM activity_registrations WHERE student_owner_id=? AND activity_id IN (?,?) LIMIT 1",
  )
    .bind(student, body.activityId, canonicalActivityId)
    .first();
  const id = previous ? String(previous.id) : crypto.randomUUID();
  if (previous?.status === "approved") return Response.json({ error: "报名已通过，不可重复提交；如需修改请联系主办方" }, { status: 409 });
  answerData.clean = Object.fromEntries(formFields.map(f => [f.id, answerData.clean[f.id] || ""]));
  answerData.json = JSON.stringify(answerData.clean);
  const formSnapshot = JSON.stringify(formFields);
  if (previous) {
    const updated = await env.DB.prepare(
      "UPDATE activity_registrations SET activity_id=?,activity_title=?,publisher_owner_id=?,answers=?,form_snapshot=?,status='pending',review_note='',reviewed_at=NULL,cancelled_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status<>'approved' AND (?<=0 OR (SELECT COUNT(*) FROM activity_registrations WHERE activity_id=? AND status IN ('pending','approved') AND id<>?)<?)",
    )
      .bind(canonicalActivityId, canonicalTitle, publisher, answerData.json, formSnapshot, id, capacity, canonicalActivityId, id, capacity)
      .run();
    if (!updated.meta.changes) return Response.json({ error: "名额已满或报名状态已变化，请刷新后重试" }, { status: 409 });
  } else {
    const inserted = await env.DB.prepare(
      "INSERT INTO activity_registrations(id,activity_id,activity_title,student_owner_id,publisher_owner_id,answers,form_snapshot,status,review_note,reviewed_at,created_at) SELECT ?,?,?,?,?,?,?,'pending','',NULL,CURRENT_TIMESTAMP WHERE ?<=0 OR (SELECT COUNT(*) FROM activity_registrations WHERE activity_id=? AND status IN ('pending','approved'))<?",
    ).bind(id, canonicalActivityId, canonicalTitle, student, publisher, answerData.json, formSnapshot, capacity, canonicalActivityId, capacity).run();
    if (!inserted.meta.changes)
      return Response.json({ error: "该活动报名名额已满" }, { status: 409 });
  }
  await writeAudit(student, "register", "activity", canonicalActivityId);
  await env.DB.prepare("INSERT INTO student_calendar_events(id,student_id,source_type,source_id,title,start_at,end_at,reminder_at,reminder_enabled,status,created_at,updated_at) VALUES(?,?,'activity',?,?,?,?,?,1,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(student_id,source_type,source_id) DO UPDATE SET title=excluded.title,start_at=excluded.start_at,end_at=excluded.end_at,reminder_at=excluded.reminder_at,status='active',updated_at=CURRENT_TIMESTAMP")
    .bind(crypto.randomUUID(), student, canonicalActivityId, canonicalTitle, startAt, endAt, reminderBefore(startAt, 24)).run();
  await notify(
    publisher,
    "new-registration",
    "收到新的活动报名",
    `${canonicalTitle} 有新的学生报名待确认。`,
    registrationReviewScope(publisher) === "ja"
      ? "/review-console/publish-activities"
      : "/workspace/enterprise/activities",
  );
  return Response.json({ ok: true, id, status: "pending" });
}

export async function PATCH(request: Request) {
  await setup();
  const body = (await request.json()) as {
    action?: "review" | "complete-activity";
    scope?: RegistrationReviewScope;
    activityId?: string;
    registrationId?: string;
    registrationIds?: string[];
    decision?: "approved" | "rejected" | "completed";
    note?: string;
    roleTitle?: string;
    outcome?: string;
    evidenceUrl?: string;
    closeActivity?: boolean;
  };
  const reviewScope: RegistrationReviewScope =
    body.scope === "ja" ? "ja" : body.scope === "school" ? "school" : "enterprise";
  const staff = reviewScope === "ja" ? await requireStaff(request) : null;
  const reviewContext = !staff && reviewScope !== "enterprise" ? await businessContext(request) : null;
  const identity =
    reviewScope === "ja"
      ? staff || (reviewContext && hasBusinessRole(reviewContext, "project_lead") ? reviewContext.actor : null)
      : reviewScope === "school"
        ? reviewContext?.actor
        : await getActor(request, "enterprise");
  if (!identity)
    return Response.json(
      { error: reviewScope === "ja" ? "需要星光计划审核端或技术端权限" : "缺少企业身份" },
      { status: 401 },
    );
  if (reviewScope === "enterprise" && identity.role !== "enterprise")
    return Response.json({ error: "仅活动发布企业可管理报名" }, { status: 403 });
  const publisher = identity.id;

  // Action 1: Complete Activity & Grant Official Certified Portraits!
  if (body.action === "complete-activity" || body.decision === "completed") {
    const activityRows = await activities();
    let targetRegs: {
      id: string;
      activityId: string;
      publisherOwnerId: string;
      studentOwnerId: string;
      activityTitle: string;
      status: string;
    }[] = [];

    const explicitIds = [
      ...(Array.isArray(body.registrationIds) ? body.registrationIds : []),
      ...(body.registrationId ? [body.registrationId] : []),
    ].filter(Boolean);

    if (explicitIds.length) {
      const ph = explicitIds.map(() => "?").join(",");
      const res = await env.DB.prepare(
        `SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,status FROM activity_registrations WHERE id IN (${ph})`,
      )
        .bind(...explicitIds)
        .all<typeof targetRegs[number]>();
      targetRegs = res.results;
    } else if (body.activityId) {
      const res = await env.DB.prepare(
        "SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,status FROM activity_registrations WHERE activity_id=? AND status='approved'",
      )
        .bind(body.activityId)
        .all<typeof targetRegs[number]>();
      targetRegs = res.results;
    } else {
      return Response.json({ error: "请选择要完结认证的活动或报名学员" }, { status: 400 });
    }

    const isStaff = identity.role === "admin" || identity.role === "reviewer";
    if (!isStaff && targetRegs.some((r) => r.publisherOwnerId !== publisher)) {
      return Response.json({ error: "无权完结其他发布方的活动报名" }, { status: 403 });
    }

    const actId = body.activityId || targetRegs[0]?.activityId || "";
    const actRow = actId ? findActivity(activityRows, actId) : undefined;
    if (actRow && !isStaff && actRow.ownerId !== publisher) {
      return Response.json({ error: "无权完结其他企业的活动" }, { status: 403 });
    }
    const actPayload = actRow ? JSON.parse(String(actRow.payload)) : {};
    const actTitle = String(actPayload.title || targetRegs[0]?.activityTitle || "星光计划主题活动");
    const actCategory = String(actPayload.category || "训练营");
    const actSummary = String(actPayload.summary || "参加星光计划认证活动并顺利完成全部实践环节。").slice(0, 1000);
    const roleTitle = String(body.roleTitle || `${actCategory}正式结营学员`).trim().slice(0, 100);
    const outcome = String(body.outcome || body.note || "顺利完成全部活动任务并通过主办方完结验收").trim().slice(0, 1000);
    const evidenceLink = String(body.evidenceUrl || (actId ? `https://star-plan.com/activities/${encodeURIComponent(actId)}` : "")).trim().slice(0, 500);

    const statements = [];
    for (let i = 0; i < targetRegs.length; i++) {
      const reg = targetRegs[i];
      if (reg.status !== "approved") continue;
      statements.push(
        env.DB.prepare("UPDATE activity_registrations SET attendance_status='completed',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(reg.id),
      );
      statements.push(
        env.DB.prepare(
          "INSERT INTO student_experiences(id,student_id,source_type,source_id,category,title,role,description,output,evidence_url,badge_label,occurred_at,certified,is_public,sort_order,created_at,updated_at) VALUES(?,?,'platform',?,?,?,?,?,?,?,'星光计划官方认证',CURRENT_TIMESTAMP,1,1,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(student_id,source_type,source_id) DO UPDATE SET category=excluded.category,title=excluded.title,role=excluded.role,description=excluded.description,output=excluded.output,evidence_url=CASE WHEN excluded.evidence_url<>'' THEN excluded.evidence_url ELSE student_experiences.evidence_url END,badge_label='星光计划官方认证',certified=1,updated_at=CURRENT_TIMESTAMP",
        ).bind(crypto.randomUUID(), reg.studentOwnerId, reg.id, actCategory, actTitle, roleTitle, actSummary, outcome, evidenceLink, 1200 + i),
      );
      statements.push(
        env.DB.prepare("INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,'complete-activity-portrait','activity-registration',?)").bind(publisher, reg.id),
      );
    }

    if (actRow && body.closeActivity !== false) {
      const updatedPayload = JSON.stringify({ ...actPayload, status: "已完结", completedAt: new Date().toISOString() });
      statements.push(
        env.DB.prepare("UPDATE workspace_records SET payload=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(updatedPayload, actRow.id),
      );
    }

    if (statements.length) await env.DB.batch(statements);
    await Promise.all(
      targetRegs
        .filter((r) => r.status === "approved")
        .map((reg) =>
          notify(
            reg.studentOwnerId,
            "activity-certified",
            "获得星光计划官方活动画像认证",
            `「${actTitle}」已完结，官方认证画像已自动同步至你的个人主页。`,
            "/workspace/student/profile",
          ),
        ),
    );
    return Response.json({ ok: true, status: "completed", certifiedCount: targetRegs.filter((r) => r.status === "approved").length });
  }

  // Action 2: Standard Enrollment Approval / Rejection
  const ids = [
    ...(Array.isArray(body.registrationIds) ? body.registrationIds : []),
    ...(body.registrationId ? [body.registrationId] : []),
  ].filter((id, index, values) => id && values.indexOf(id) === index);
  if (
    !ids.length ||
    ids.length > 100 ||
    !["approved", "rejected"].includes(String(body.decision))
  )
    return Response.json({ error: "缺少审核决定" }, { status: 400 });
  if (body.decision === "rejected" && !body.note?.trim())
    return Response.json({ error: "退回时请填写原因" }, { status: 400 });
  const placeholders = ids.map(() => "?").join(",");
  const registrations = await env.DB.prepare(
    `SELECT id,activity_id AS activityId,activity_title AS activityTitle,student_owner_id AS studentOwnerId,publisher_owner_id AS publisherOwnerId,status FROM activity_registrations WHERE id IN (${placeholders})`,
  )
    .bind(...ids)
    .all<{
      id: string;
      activityId: string;
      publisherOwnerId: string;
      studentOwnerId: string;
      activityTitle: string;
      status: string;
    }>();
  if (registrations.results.length !== ids.length)
    return Response.json({ error: "部分报名不存在，请刷新后重试" }, { status: 404 });

  const isStaff = identity.role === "admin" || identity.role === "reviewer";
  const unauthorized = registrations.results.some(
    (registration) =>
      registration.studentOwnerId === publisher ||
      (!isStaff &&
        reviewScope !== "school" &&
        !canReviewRegistration(reviewScope, publisher, registration.publisherOwnerId)),
  );
  if (reviewScope === "school") {
    for (const registration of registrations.results) {
      if (!registration.publisherOwnerId.startsWith("school:") || !(await businessHost(request, registration.publisherOwnerId))) {
        return Response.json({ error: "无权处理其他学校的报名" }, { status: 403 });
      }
    }
  }
  if (unauthorized)
    return Response.json(
      {
        error:
          reviewScope === "ja"
            ? "星光计划只能审核星光计划发起活动的报名"
            : "无权审核其他发布方的报名",
      },
      { status: 403 },
    );

  const reviewNote =
    body.note?.trim() ||
    (body.decision === "approved"
      ? reviewScope === "ja"
        ? "星光计划确认报名通过"
        : "企业确认报名通过"
      : "");
  if (registrations.results.some((row) => !["pending", "registered", "rejected"].includes(row.status)))
    return Response.json({ error: "报名已通过或已取消，请刷新后查看当前状态" }, { status: 409 });

  await env.DB.batch(
    registrations.results.flatMap((registration) => [
      env.DB.prepare(
        "UPDATE activity_registrations SET status=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?",
      ).bind(body.decision, reviewNote, registration.id),
      env.DB.prepare(
        "INSERT INTO audit_logs(actor_id,action,target_type,target_id) VALUES(?,?,'activity-registration',?)",
      ).bind(publisher, `${reviewScope}-registration-${body.decision}`, registration.id),
    ]),
  );

  await Promise.all(
    registrations.results.map((registration) =>
      notify(
        registration.studentOwnerId,
        "registration-result",
        body.decision === "approved" ? "活动报名已通过" : "活动报名需要修改",
        `${registration.activityTitle}：${reviewNote}`,
        "/workspace/student/activities",
      ),
    ),
  );
  return Response.json({
    ok: true,
    status: body.decision,
    updated: registrations.results.length,
  });
}

export async function DELETE(request: Request) {
  await setup();
  const identity = await getActor(request, "student");
  if (!identity)
    return Response.json({ error: "缺少报名身份" }, { status: 401 });
  if (identity.role !== "student")
    return Response.json({ error: "仅学生账号可取消报名" }, { status: 403 });
  const student = identity.id;
  const id = new URL(request.url).searchParams.get("activityId");
  if (!id) return Response.json({ error: "缺少活动" }, { status: 400 });
  const activityRows = await activities();
  const record = findActivity(activityRows, id);
  const canonicalId = record?.id || id;
  const existing = await env.DB.prepare(
    "SELECT id,status FROM activity_registrations WHERE activity_id=? AND student_owner_id=?",
  )
    .bind(canonicalId, student)
    .first<{ id: string; status: string }>();
  if (!existing)
    return Response.json({ error: "未找到该报名记录" }, { status: 404 });
  if (existing.status === "approved")
    return Response.json({ error: "已通过的报名请联系活动发布方取消" }, { status: 409 });
  await env.DB.prepare(
    "UPDATE activity_registrations SET status='cancelled',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE activity_id=? AND student_owner_id=?",
  )
    .bind(canonicalId, student)
    .run();
  await env.DB.prepare("UPDATE student_calendar_events SET status='cancelled',updated_at=CURRENT_TIMESTAMP WHERE student_id=? AND source_type='activity' AND source_id=?")
    .bind(student, canonicalId).run();
  await writeAudit(student, "cancel-registration", "activity-registration", existing.id);
  return Response.json({ ok: true });
}

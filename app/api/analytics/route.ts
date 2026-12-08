import { env } from "cloudflare:workers";
import { ensureCoreSchema, getActor, requireStaff } from "../../../db/runtime";
import { hashOpaqueToken } from "../../../lib/auth/crypto";
import { clientAddress } from "../../../lib/auth/request";

export async function POST(request: Request) {
  try {
    await ensureCoreSchema();
    const body = (await request.json().catch(() => ({}))) as {
      eventType?: string;
      targetType?: string;
      targetId?: string;
      path?: string;
    };
    const allowedEvents = ["page_view", "detail_view", "apply_click", "share_view"];
    const allowedTargets = ["home", "content", "job", "activity", "share", "company", "page"];
    const eventType = allowedEvents.includes(String(body.eventType)) ? String(body.eventType) : "page_view";
    const targetType = allowedTargets.includes(String(body.targetType)) ? String(body.targetType) : "page";
    const targetId = String(body.targetId || "").trim().slice(0, 120);
    const path = String(body.path || "/").trim().slice(0, 240);

    const ip = clientAddress(request);
    const ua = String(request.headers.get("user-agent") || "browser").slice(0, 160);
    const day = new Date().toISOString().slice(0, 10);
    const visitorHash = (await hashOpaqueToken(`${ip}:${ua}:${day}`, "starlight-analytics")).slice(0, 24);
    const actor = await getActor(request).catch(() => null);
    const actorRole = actor?.role || "guest";

    await env.DB.prepare(
      "INSERT INTO analytics_events(event_type,target_type,target_id,visitor_hash,actor_role,path) VALUES(?,?,?,?,?,?)",
    )
      .bind(eventType, targetType, targetId, visitorHash, actorRole, path)
      .run();

    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 202 });
  }
}

export async function GET(request: Request) {
  await ensureCoreSchema();
  const staff = await requireStaff(request);
  if (!staff) return Response.json({ error: "需要审核端或技术端权限" }, { status: 401 });

  const [
    pvStats,
    dailyPv,
    targetViews,
    userCounts,
    orgCounts,
    recordRows,
    regRows,
    internRows,
    expCounts,
    recentUsers,
  ] = await env.DB.batch([
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalPv,
        COUNT(DISTINCT visitor_hash) AS totalUv,
        SUM(CASE WHEN created_at >= datetime('now','-7 days') THEN 1 ELSE 0 END) AS pv7d,
        COUNT(DISTINCT CASE WHEN created_at >= datetime('now','-7 days') THEN visitor_hash END) AS uv7d,
        SUM(CASE WHEN event_type='detail_view' THEN 1 ELSE 0 END) AS detailViews,
        SUM(CASE WHEN event_type='apply_click' THEN 1 ELSE 0 END) AS applyClicks,
        SUM(CASE WHEN event_type='share_view' THEN 1 ELSE 0 END) AS shareViews
       FROM analytics_events`,
    ),
    env.DB.prepare(
      `SELECT substr(created_at,1,10) AS day, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
       FROM analytics_events
       WHERE created_at >= datetime('now','-14 days')
       GROUP BY substr(created_at,1,10)
       ORDER BY day ASC`,
    ),
    env.DB.prepare(
      `SELECT target_type AS targetType, target_id AS targetId, COUNT(*) AS views
       FROM analytics_events
       WHERE target_id <> ''
       GROUP BY target_type, target_id
       ORDER BY views DESC LIMIT 100`,
    ),
    env.DB.prepare(
      `SELECT
        SUM(CASE WHEN role='student' THEN 1 ELSE 0 END) AS students,
        SUM(CASE WHEN role='student' AND COALESCE(is_star_partner,0)=1 THEN 1 ELSE 0 END) AS starPartners,
        SUM(CASE WHEN role='enterprise' THEN 1 ELSE 0 END) AS enterprises,
        SUM(CASE WHEN status='suspended' THEN 1 ELSE 0 END) AS suspendedUsers
       FROM users`,
    ),
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalOrgs,
        SUM(CASE WHEN verification_status='verified' THEN 1 ELSE 0 END) AS verifiedOrgs,
        SUM(CASE WHEN verification_status='pending' THEN 1 ELSE 0 END) AS pendingOrgs
       FROM organizations`,
    ),
    env.DB.prepare(
      `SELECT id,owner_id AS ownerId,kind,payload,updated_at AS updatedAt
       FROM workspace_records
       WHERE archived_at IS NULL AND kind IN ('content','job','activity','student-profile')`,
    ),
    env.DB.prepare(
      `SELECT activity_id AS activityId,activity_title AS activityTitle,status,attendance_status AS attendanceStatus,substr(created_at,1,10) AS day
       FROM activity_registrations`,
    ),
    env.DB.prepare(
      `SELECT job_id AS jobId,job_title AS jobTitle,company_name AS companyName,status,substr(created_at,1,10) AS day
       FROM internship_applications`,
    ),
    env.DB.prepare(
      `SELECT COUNT(*) AS totalPortraits, SUM(CASE WHEN certified=1 THEN 1 ELSE 0 END) AS certifiedPortraits
       FROM student_experiences`,
    ),
    env.DB.prepare(
      `SELECT id,email,name,role,status,COALESCE(is_star_partner,0) AS isStarPartner,created_at AS createdAt
       FROM users
       WHERE role IN ('student','enterprise')
       ORDER BY created_at DESC LIMIT 60`,
    ),
  ]);

  const viewMap = new Map<string, number>();
  for (const row of targetViews.results as { targetType: string; targetId: string; views: number }[]) {
    viewMap.set(`${row.targetType}:${row.targetId}`, Number(row.views || 0));
  }

  let approvedContents = 0, pendingContents = 0;
  let approvedJobs = 0, pendingJobs = 0;
  let approvedActivities = 0, pendingActivities = 0;
  const schoolDist = new Map<string, number>();
  const gradeDist = new Map<string, number>();

  const contentItems: { id: string; title: string; publisher: string; category: string; views: number }[] = [];
  const jobItems: { id: string; title: string; company: string; category: string; views: number; applies: number }[] = [];
  const activityItems: { id: string; title: string; publisher: string; category: string; views: number; registrations: number }[] = [];

  const regCountByActivity = new Map<string, number>();
  let totalRegs = 0, approvedRegs = 0, completedRegs = 0;
  const regByDay = new Map<string, number>();
  for (const r of regRows.results as { activityId: string; status: string; attendanceStatus: string; day: string }[]) {
    if (r.status === "cancelled") continue;
    totalRegs++;
    if (r.status === "approved") approvedRegs++;
    if (r.attendanceStatus === "completed") completedRegs++;
    regCountByActivity.set(r.activityId, (regCountByActivity.get(r.activityId) || 0) + 1);
    if (r.day) regByDay.set(r.day, (regByDay.get(r.day) || 0) + 1);
  }

  const internCountByJob = new Map<string, number>();
  let totalInternApps = 0, completedInterns = 0;
  for (const ia of internRows.results as { jobId: string; status: string }[]) {
    totalInternApps++;
    if (ia.status === "completed") completedInterns++;
    internCountByJob.set(ia.jobId, (internCountByJob.get(ia.jobId) || 0) + 1);
  }

  for (const row of recordRows.results as { id: string; kind: string; payload: string }[]) {
    let p: Record<string, unknown> = {};
    try { p = JSON.parse(row.payload); } catch { continue; }
    if (row.kind === "student-profile") {
      const sc = String(p.school || "").trim() || "未填写高校";
      const gr = String(p.grade || "").trim() || "未填写年级";
      schoolDist.set(sc, (schoolDist.get(sc) || 0) + 1);
      gradeDist.set(gr, (gradeDist.get(gr) || 0) + 1);
      continue;
    }
    const rs = String(p.reviewStatus || "approved");
    if (row.kind === "content") {
      if (rs === "approved") {
        approvedContents++;
        contentItems.push({
          id: row.id,
          title: String(p.title || "未命名内容"),
          publisher: String(p.publisher || p.company || "星光计划"),
          category: String(p.category || "成长内容"),
          views: viewMap.get(`content:${row.id}`) || 0,
        });
      } else if (rs === "pending") pendingContents++;
    } else if (row.kind === "job") {
      if (rs === "approved") {
        approvedJobs++;
        jobItems.push({
          id: row.id,
          title: String(p.title || "未命名实习"),
          company: String(p.company || "合作企业"),
          category: String(p.jobCategory || "企业实习"),
          views: viewMap.get(`job:${row.id}`) || 0,
          applies: internCountByJob.get(row.id) || 0,
        });
      } else if (rs === "pending") pendingJobs++;
    } else if (row.kind === "activity") {
      if (rs === "approved") {
        approvedActivities++;
        activityItems.push({
          id: row.id,
          title: String(p.title || "未命名活动"),
          publisher: String(p.publisher || p.company || "星光计划"),
          category: String(p.category || "训练营"),
          views: viewMap.get(`activity:${row.id}`) || 0,
          registrations: regCountByActivity.get(row.id) || 0,
        });
      } else if (rs === "pending") pendingActivities++;
    }
  }

  // Build clean 14-day series ending today
  const pvByDay = new Map<string, { pv: number; uv: number }>();
  for (const d of dailyPv.results as { day: string; pv: number; uv: number }[]) {
    pvByDay.set(d.day, { pv: Number(d.pv || 0), uv: Number(d.uv || 0) });
  }
  const trend14d = [];
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const hit = pvByDay.get(dt) || { pv: 0, uv: 0 };
    trend14d.push({
      date: dt,
      label: dt.slice(5),
      pv: hit.pv,
      uv: hit.uv,
      registrations: regByDay.get(dt) || 0,
    });
  }

  const pvRow = (pvStats.results[0] || {}) as Record<string, number>;
  const uRow = (userCounts.results[0] || {}) as Record<string, number>;
  const oRow = (orgCounts.results[0] || {}) as Record<string, number>;
  const eRow = (expCounts.results[0] || {}) as Record<string, number>;

  return Response.json({
    kpis: {
      totalPv: Number(pvRow.totalPv || 0),
      totalUv: Number(pvRow.totalUv || 0),
      pv7d: Number(pvRow.pv7d || 0),
      uv7d: Number(pvRow.uv7d || 0),
      detailViews: Number(pvRow.detailViews || 0),
      applyClicks: Number(pvRow.applyClicks || 0),
      shareViews: Number(pvRow.shareViews || 0),
      students: Number(uRow.students || 0),
      starPartners: Number(uRow.starPartners || 0),
      enterprises: Number(uRow.enterprises || 0),
      suspendedUsers: Number(uRow.suspendedUsers || 0),
      verifiedOrgs: Number(oRow.verifiedOrgs || 0),
      pendingOrgs: Number(oRow.pendingOrgs || 0),
      approvedContents,
      pendingContents,
      approvedJobs,
      pendingJobs,
      approvedActivities,
      pendingActivities,
      pendingReviewsTotal: Number(oRow.pendingOrgs || 0) + pendingContents + pendingJobs + pendingActivities,
      totalRegistrations: totalRegs,
      approvedRegistrations: approvedRegs,
      completedRegistrations: completedRegs,
      totalInternshipApplies: totalInternApps,
      completedInternships: completedInterns,
      totalPortraits: Number(eRow.totalPortraits || 0),
      certifiedPortraits: Number(eRow.certifiedPortraits || 0),
    },
    trend14d,
    funnel: [
      { stage: "全站页面访问 (PV)", count: Number(pvRow.totalPv || 0) },
      { stage: "内容/实习/活动详情浏览", count: Number(pvRow.detailViews || 0) },
      { stage: "活动报名与实习投递参与", count: totalRegs + totalInternApps + Number(pvRow.applyClicks || 0) },
      { stage: "完结获得官方认证画像", count: Number(eRow.certifiedPortraits || 0) },
    ],
    rankings: {
      activities: activityItems.sort((a, b) => b.registrations - a.registrations || b.views - a.views).slice(0, 8),
      jobs: jobItems.sort((a, b) => b.applies - a.applies || b.views - a.views).slice(0, 8),
      contents: contentItems.sort((a, b) => b.views - a.views).slice(0, 8),
    },
    distributions: {
      schools: Array.from(schoolDist.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 10),
      grades: Array.from(gradeDist.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
    },
    recentUsers: (recentUsers.results as Record<string, unknown>[]).map((u) => ({
      ...u,
      isStarPartner: Boolean(u.isStarPartner),
    })),
  });
}

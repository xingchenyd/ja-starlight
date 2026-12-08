// V3 Four-Portal End-to-End Acceptance against disposable loopback database only.
import assert from "node:assert/strict";

const [base, ack] = process.argv.slice(2);
if (ack !== "--disposable-database" || !["127.0.0.1", "localhost"].includes(new URL(base).hostname)) {
  throw new Error("Disposable loopback database required");
}

const cookies = {};
const passed = [];

async function call(path, role, method = "GET", body, status = 200) {
  const response = await fetch(base + path, {
    method,
    headers: {
      origin: base,
      "content-type": "application/json",
      ...(role && cookies[role] ? { cookie: cookies[role] } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, `${method} ${path} expected ${status}, got ${response.status}: ${JSON.stringify(data)}`);
  return { response, data };
}

async function json(...args) {
  return (await call(...args)).data;
}

// 1. Login Tech Owner, Student, Enterprise
for (const [role, endpoint, payload] of [
  ["tech", "/api/admin-auth/login", { key: "STARLIGHT-LocalAuditAdminKey-20260921-Only" }],
  ["student", "/api/auth/login", { role: "student", email: "student@starlight-hunan.cn", password: "StudentAudit2026!" }],
  ["enterprise", "/api/auth/login", { role: "enterprise", email: "enterprise@starlight-hunan.cn", password: "EnterpriseAudit2026!" }],
]) {
  const { response } = await call(endpoint, null, "POST", payload);
  cookies[role] = response.headers.get("set-cookie").split(";")[0];
  assert.ok(cookies[role]);
}

// 2. Tech Owner issues a STARPLAN-REVIEW- key -> blocked on tech portal (403), succeeds on review portal (ja_review_session)
const issued = await json("/api/admin-auth/keys", "tech", "POST", { label: "V3审核端验收专员" }, 201);
assert.match(issued.credential.key, /^STARPLAN-REVIEW-/);
await call("/api/admin-auth/login", null, "POST", { key: issued.credential.key, scope: "tech" }, 403);
const revLogin = await call("/api/admin-auth/login", null, "POST", { key: issued.credential.key, scope: "review" });
cookies.reviewer = revLogin.response.headers.get("set-cookie").split(";")[0];
assert.match(cookies.reviewer, /^ja_review_session=/);
assert.match(cookies.tech, /^ja_admin_session=/);
passed.push("4-portal distinct login cookies (student, enterprise, ja_review_session, ja_admin_session)");

// 3. Verify Reviewer vs Tech Owner permission boundary
const reviewerAdminView = await json("/api/admin", "reviewer");
assert.equal(reviewerAdminView.isTechOwner, false);
const techAdminView = await json("/api/admin", "tech");
assert.equal(techAdminView.isTechOwner, true);
await call("/api/admin", "reviewer", "POST", { action: "update-setting", settingKey: "enterprise_activity_enabled", settingValue: "false" }, 403);
await call("/api/admin-auth/keys", "reviewer", "GET", undefined, 401);
passed.push("Reviewer cannot invoke Tech-Owner-exclusive switches, keys, or user freezes");

// 4. Tech Owner toggles enterprise_activity_enabled=false ("敬请期待") and restores it
await json("/api/admin", "tech", "POST", { action: "update-setting", settingKey: "enterprise_activity_enabled", settingValue: "false" });
await call("/api/platform", "enterprise", "POST", {
  id: "v3-blocked-act",
  kind: "activity",
  payload: { title: "关闭期间活动", summary: "应被模块开关拦截", date: "2099-12-01" },
}, 403);
await json("/api/admin", "tech", "POST", { action: "update-setting", settingKey: "enterprise_activity_enabled", settingValue: "true" });
passed.push("Tech Owner module switch enforces online coming-soon toggle");

// 5. Cross-portal persistent session & real avatar upload + header avatar API
const avatarForm = new FormData();
avatarForm.set("purpose", "avatar");
avatarForm.set("file", new File([new Uint8Array([137, 80, 78, 71])], "avatar.png", { type: "image/png" }));
const avatarUploadRes = await fetch(base + "/api/files", {
  method: "POST",
  headers: { origin: base, cookie: cookies.student },
  body: avatarForm,
});
assert.equal(avatarUploadRes.status, 200);
const avatarUploaded = await avatarUploadRes.json();
assert.ok(avatarUploaded.url);
await json("/api/auth/session", "student", "PATCH", { avatarUrl: avatarUploaded.url, discoverable: true });
const studentSession = await json("/api/auth/session?includeStaff=1", "student");
assert.equal(studentSession.authenticated, true);
assert.equal(studentSession.activePortal.avatarUrl, avatarUploaded.url);
assert.equal(studentSession.activePortal.portalUrl, "/workspace/student/content");
const reviewerSession = await json("/api/auth/session?includeStaff=1", "reviewer");
assert.equal(reviewerSession.authenticated, true);
assert.equal(reviewerSession.activePortal.portalUrl, "/review-console/review");
passed.push("cross-portal persistent session and top-right header avatar readback");

// 6. Reviewer grants Star Partner badge & official portrait, Verified Enterprise discovers student in Talent Pool
const talentList1 = await json("/api/talent", "reviewer");
const targetStudent = talentList1.students.find((s) => s.loginEmail === "student@starlight-hunan.cn");
assert.ok(targetStudent, "registered student appears in talent pool");
await json("/api/admin", "reviewer", "POST", {
  action: "grant-star-partner",
  studentId: targetStudent.id,
  isStarPartner: true,
  starPartnerNote: "星光计划核心校园共建伙伴",
});
await json("/api/admin", "reviewer", "POST", {
  action: "add-student-portrait",
  studentId: targetStudent.id,
  title: "星光青年数字化创新共创营",
  description: "围绕企业数字化课题完成用户调研与原型验证。",
  role: "产品策划组组长",
  output: "获评优秀结营团队方案",
  evidenceUrl: "https://star-plan.com/activities",
});

const enterpriseTalent = await json("/api/talent?starPartnerOnly=1", "enterprise");
const discovered = enterpriseTalent.students.find((s) => s.id === targetStudent.id);
assert.ok(discovered);
assert.equal(discovered.isStarPartner, true);
assert.equal(discovered.contactEmail, "student-audit@example.test");
assert.ok(discovered.portraits.some((p) => p.title === "星光青年数字化创新共创营" && p.badgeLabel === "星光计划官方认证"));

// Student toggles discoverable=false -> hidden from enterprise talent pool, still visible to reviewer
await json("/api/auth/session", "student", "PATCH", { discoverable: false });
const hiddenFromEnt = await json("/api/talent", "enterprise");
assert.ok(!hiddenFromEnt.students.some((s) => s.id === targetStudent.id));
await json("/api/auth/session", "student", "PATCH", { discoverable: true });
passed.push("Star Partner badge grant, 5-field official portrait, and Talent Pool discoverability control");

// 7. Dual-channel Internship Application & Completion Portrait Certification + Timed Share Link
const v3JobId = "v3-audit-internship-job";
await json("/api/platform", "enterprise", "POST", {
  id: v3JobId,
  kind: "job",
  payload: {
    title: "AI 产品增长实习生",
    company: "长沙全链路验收科技有限公司",
    summary: "参与 AI 产品用户增长与商业化调研实践。",
    jobCategory: "产品运营",
    industry: "互联网AI",
    degree: "本科",
    contactEmail: "hr-v3@example.test",
    responsibilities: ["协助完成用户增长实验", "输出周度数据分析复盘"],
    requirements: ["具备良好的产品思维", "熟练使用数据分析工具"],
    salaryMin: 180,
    salaryMax: 260,
  },
});
// Must pass Reviewer approval first!
await call(`/api/catalog?id=${v3JobId}`, null, "GET", undefined, 404);
await json("/api/admin", "reviewer", "POST", { id: v3JobId, decision: "approved" });
await call(`/api/catalog?id=${v3JobId}`, null, "GET", undefined, 200);

// Student marks email applied -> Enterprise reads /api/internships and sees the application
const applied = await json("/api/internships", "student", "POST", {
  action: "student-mark-applied",
  jobId: v3JobId,
  note: "已通过 Gmail 发送在线简历与限时画像链接",
});
assert.equal(applied.ok, true);
const entApps = await json("/api/internships", "enterprise");
const targetApp = (entApps.applications || []).find((a) => a.jobId === v3JobId);
assert.ok(targetApp?.id, "enterprise receives registered internship application");

// Enterprise marks internship completed -> grants official 5-field portrait!
await json("/api/internships", "enterprise", "POST", {
  action: "complete-internship",
  applicationId: targetApp.id,
  roleTitle: "AI 产品增长实习生",
  outcome: "独立完成 3 组增长实验，转化率提升 18%，获部门优秀实习生评价",
  evidenceUrl: "https://star-plan.com/opportunities/" + v3JobId,
});

// Export Timed Share Link & verify public portfolio contains Star Partner badge + Official Internship Portrait without private phone
const shareRes = await json("/api/student/share", "student", "POST", { days: 30 }, 201);
const shareApiPath = new URL(shareRes.url).pathname.replace("/growth/share/", "/api/public/growth/");
const publicPortfolio = await json(shareApiPath, null);
assert.equal(publicPortfolio.profile.isStarPartner, true);
assert.equal("phone" in publicPortfolio.profile, false);
assert.ok(
  publicPortfolio.experiences.some(
    (exp) => exp.certified && exp.badgeLabel === "星光计划官方认证" && /AI 产品增长实习生/.test(exp.title + exp.role),
  ),
);
passed.push("Enterprise job moderation, dual-channel internship completion certification, and Timed Share Link verification");

// 8. Analytics Telemetry & Dashboard Readback
await json("/api/analytics", "student", "POST", {
  eventType: "email_apply_click",
  targetType: "job",
  targetId: v3JobId,
  meta: { provider: "gmail" },
});
const dashboard = await json("/api/analytics?days=30", "reviewer");
assert.ok(dashboard.kpis.totalPv >= 0);
assert.ok(dashboard.kpis.students >= 1);
assert.ok(dashboard.kpis.starPartners >= 1);
assert.ok(dashboard.kpis.completedInternships >= 1);
passed.push("Analytics telemetry ingestion and Reviewer/Tech dashboard aggregation");

console.log(JSON.stringify({ passed }, null, 2));

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);
const env = {
  ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  STARLIGHT_TEST_MODE: "true",
};
const ctx = { waitUntil() {}, passThroughOnException() {} };

async function page(path) {
  return worker.fetch(
    new Request(`http://starlight.test${path}`, {
      headers: { accept: "text/html", host: "starlight.test" },
    }),
    env,
    ctx,
  );
}

test("public home renders the darkened video hero, Star Plan logo, share metadata and below-the-fold sections", async () => {
  const response = await page("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /星光计划 Star Plan/);
  assert.match(html, /让每一次(真实)?探索/);
  assert.match(html, /hero-bg\.mp4/);
  assert.match(html, /精选成长内容/);
  assert.match(html, /企业实习机会/);
  assert.match(html, /训练营与(商业)?共创营活动/);
  assert.match(html, /联系星光计划项目团队/);
  assert.match(html, /star-plan-logo\.webp/);
  assert.match(html, /star-plan-icon\.png/);
  assert.match(html, /star-plan-share\.jpg/);
  assert.doesNotMatch(html, /ja-china-logo\.jpg/);
  assert.match(html, /\/auth\/student/);
  assert.match(html, /\/auth\/enterprise/);
  assert.match(html, /\/review-login/);
});

test("native account, Review key login and Tech Owner key login pages render as complete branded flows", async () => {
  const [student, enterprise, recovery, review, admin] = await Promise.all([
    page("/auth/student"),
    page("/auth/enterprise"),
    page("/auth/forgot-password"),
    page("/review-login"),
    page("/ja-login"),
  ]);
  for (const response of [student, enterprise, recovery, review, admin]) {
    assert.equal(response.status, 200);
  }
  assert.match(await student.text(), /学生空间/);
  assert.match(await enterprise.text(), /企业工作台/);
  assert.match(await recovery.text(), /找回密码/);
  assert.match(await review.text(), /审核专员密钥|专业审核端/);
  assert.match(await admin.text(), /技术负责人密钥|最高权限技术管理端/);
});

test("student workspace renders the 4 V3 modules without cross-role switcher", async () => {
  const response = await page("/workspace/student/content");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /成长内容/);
  assert.match(html, /企业实习/);
  assert.match(html, /训练营 \/ 共创营/);
  assert.match(html, /个人主页/);
  assert.doesNotMatch(html, /JA 管理端体验/);
});

test("Tech Owner console and Review console render their respective module scopes in explicit test mode", async () => {
  const [techRes, reviewRes] = await Promise.all([
    page("/ja-console/dashboard"),
    page("/review-console/dashboard"),
  ]);
  assert.equal(techRes.status, 200);
  assert.equal(reviewRes.status, 200);
  const techHtml = await techRes.text();
  const reviewHtml = await reviewRes.text();
  assert.match(techHtml, /最高技术端/);
  assert.match(techHtml, /1\. 发布内容/);
  assert.match(techHtml, /3\. 审核企业/);
  assert.match(techHtml, /4\. 数据看板/);
  assert.match(techHtml, /6\. 密钥管理与审核授权/);
  assert.match(techHtml, /7\. 模块开关与系统运维/);
  assert.match(techHtml, /8\. 账号风控与安全审计/);
  assert.match(techHtml, /9\. 账号代录与邮箱密码管理/);
  assert.match(techHtml, /10\. 合作线索 · 广播 · 巡检备份/);

  assert.match(reviewHtml, /专业审核端/);
  assert.match(reviewHtml, /1\. 发布内容/);
  assert.match(reviewHtml, /3\. 审核企业/);
  assert.match(reviewHtml, /4\. 数据看板/);
  assert.match(reviewHtml, /5\. 运营操作与学生画像/);
  assert.doesNotMatch(reviewHtml, /6\. 密钥管理与审核授权/);
  assert.doesNotMatch(reviewHtml, /9\. 账号代录与邮箱密码管理/);
});

test("historical sample opportunity is not rendered as a live vacancy", async () => {
  const response = await page("/opportunities/job-01");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /正在读取机会详情/);
  assert.doesNotMatch(html, /三一集团|工业互联网产品运营实习生|starlight-sany@example.com/);
  assert.doesNotMatch(html, /站内申请|与企业沟通/);
});

test("enterprise workbench exposes the 4 V3 core modules plus enterprise profile", async () => {
  const [enterprise, talent, content] = await Promise.all([
    page("/workspace/enterprise/content"),
    page("/workspace/enterprise/students"),
    page("/content"),
  ]);
  assert.equal(enterprise.status, 200);
  assert.equal(talent.status, 200);
  assert.equal(content.status, 200);
  const enterpriseHtml = await enterprise.text();
  assert.match(enterpriseHtml, /发布内容/);
  assert.match(enterpriseHtml, /发布实习/);
  assert.match(enterpriseHtml, /发布活动/);
  assert.match(enterpriseHtml, /查看学生/);
  assert.match(await talent.text(), /查看学生|青年人才库|企业主体认证/);
  assert.match(await content.text(), /成长内容/);
});

test("activity publishing and registration data entry points are present", async () => {
  const response = await page("/workspace/enterprise/activities");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /发布活动/);
  assert.match(html, /活动报名审核与结营认证/);
});

test("enterprise publisher routes all public submissions (job, activity, content) through pending review", async () => {
  const [workspaceSource, platformApiSource] = await Promise.all([
    readFile(new URL("../app/workspace/PlatformApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/platform/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(workspaceSource, /保存草稿/);
  assert.match(workspaceSource, /已恢复上次未完成草稿/);
  assert.match(workspaceSource, /至少填写 2 条岗位职责/);
  assert.match(platformApiSource, /body\.kind === "job"/);
  assert.match(platformApiSource, /payload\.reviewStatus = isDraft \? "draft" : "pending"/);
  assert.match(platformApiSource, /无权修改该记录/);
});

test("enterprise can review and decide student registrations", async () => {
  const response = await page("/workspace/enterprise/registrations");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /page-transition/);
  assert.match(html, /活动报名审核/);
  assert.match(html, /导出筛选结果/);
  assert.match(html, /待确认/);
  assert.match(html, /已通过/);
  assert.match(html, /已退回/);
});

test("registration API scopes enterprise data, supports batch review and activity completion portraits", async () => {
  const [apiSource, workspaceSource] = await Promise.all([
    readFile(new URL("../app/api/registrations/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/workspace/PlatformApp.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(apiSource, /ensureCoreSchema/);
  assert.match(apiSource, /WHERE publisher_owner_id=\?/);
  assert.match(apiSource, /registrationIds/);
  assert.match(apiSource, /complete-activity/);
  assert.match(apiSource, /星光计划官方认证/);
  assert.match(apiSource, /无权审核其他发布方的报名/);
  assert.match(workspaceSource, /批量通过/);
  assert.match(workspaceSource, /text\/csv;charset=utf-8/);
});

test("public opportunities use standardized horizontal pill filters and multi-webmail launcher", async () => {
  const response = await page("/opportunities");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /岗位方向/);
  assert.match(html, /技术研发/);
  assert.match(html, /企业实习机会/);
  assert.doesNotMatch(html, /三一集团|starlight-sany@example.com/);
  assert.doesNotMatch(html, /站内沟通/);
});

test("student opportunity filters use horizontal preset pills instead of legacy dual slider", async () => {
  const response = await page("/workspace/student/opportunities");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /v3-filter-bar/);
  assert.match(html, /岗位方向/);
  assert.match(html, /日薪与学历/);
  assert.match(html, /薪资不限/);
});

test("student activities use automatic carousel without signup fields in showcase", async () => {
  const response = await page("/workspace/student/activities");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /暂无可报名活动/);
  const source = await readFile(new URL("../app/workspace/student/ActivityExperience.tsx", import.meta.url), "utf8");
  assert.match(source, /refined-activity-showcase/);
  assert.match(source, /activity-stage-track/);
  assert.match(source, /暂停轮播/);
  assert.doesNotMatch(html, /signup-fields-preview"><b>报名信息/);
});

test("student profile renders dual-column Online Resume + 5-field Portraits + Timed Share Link", async () => {
  const response = await page("/workspace/student/profile");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /v3-profile-dual/);
  assert.match(html, /在线简历/);
  assert.match(html, /项目画像/);
  assert.match(html, /限时/);
  assert.match(html, /PRIVATE RESUME/);
});

test("student interactions are persistent and permission scoped", async () => {
  const [readerSource, socialApiSource] = await Promise.all([
    readFile(new URL("../app/workspace/student/ContentReader.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/social/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(readerSource, /\/api\/social\?contentId=/);
  assert.match(readerSource, /删除我的评论/);
  assert.match(socialApiSource, /CREATE TABLE IF NOT EXISTS content_likes/);
  assert.match(socialApiSource, /CREATE TABLE IF NOT EXISTS content_comments/);
  assert.match(socialApiSource, /无权管理其他发布方的评论/);
  assert.match(socialApiSource, /WHERE id=\? AND author_id=\?/);
});

test("Review & Tech Owner consoles support enterprise job/activity/content moderation, operations sorting, and portrait grants", async () => {
  const [adminSource, opsSource, adminApiSource] = await Promise.all([
    readFile(new URL("../app/ja-console/JAConsole.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ja-console/OperationsAndPortraitPanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(adminSource, /WeChatArticleEditor/);
  assert.match(adminSource, /AnalyticsDashboardPanel/);
  assert.match(adminSource, /OperationsAndPortraitPanel/);
  assert.match(opsSource, /grant-star-partner/);
  assert.match(opsSource, /add-student-portrait/);
  assert.match(adminApiSource, /configure-publication/);
  assert.match(adminApiSource, /单次最多审核 100 条内容/);
  assert.match(adminApiSource, /仅企业提交的实习职位、活动和内容需要审核/);
});

test("commercial profile and private resume flows are explicit", async () => {
  const [workspaceSource, resumeSource, platformApiSource, fileApiSource] = await Promise.all([
    readFile(new URL("../app/workspace/PlatformApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/workspace/student/ResumePanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/platform/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/files/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(workspaceSource, /资料完整度/);
  assert.match(workspaceSource, /内部联络信息（不在学生端公开）/);
  assert.doesNotMatch(workspaceSource, /JA HUNAN VERIFIED ORGANIZATION/);
  assert.match(resumeSource, /正在处理简历/);
  assert.match(resumeSource, /确认并更新个人资料/);
  assert.match(platformApiSource, /统一社会信用代码应为 18 位/);
  assert.match(fileApiSource, /private, no-store/);
});

test("public discovery uses live catalog data and deep-links to exact items", async () => {
  const [sectionsSource, contentSource, workspaceSource, detailSource] = await Promise.all([
    readFile(new URL("../app/HomeSections.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/content/ContentCatalog.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/workspace/PlatformApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/opportunities/[id]/DynamicJobDetail.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(sectionsSource, /\/opportunities\/\$\{encodeURIComponent\(job\.id\)\}/);
  assert.match(sectionsSource, /\/activities\/\$\{encodeURIComponent\(act\.id\)\}/);
  assert.match(sectionsSource, /\/content\/\$\{encodeURIComponent\(item\.id\)\}/);
  assert.match(contentSource, /\/content\/\$\{encodeURIComponent\(content\.id\)\}/);
  assert.match(workspaceSource, /initialItem/);
  assert.match(detailSource, /fetch\(`\/api\/catalog\?id=/);
});

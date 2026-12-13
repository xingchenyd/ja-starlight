import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("v3test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);
const env = {
  ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  STARLIGHT_TEST_MODE: "true",
};
const ctx = { waitUntil() {}, passThroughOnException() {} };

async function callWorker(path, method = "GET") {
  return worker.fetch(
    new Request(`http://starlight.test${path}`, {
      method,
      headers: { host: "starlight.test", origin: "http://starlight.test" },
    }),
    env,
    ctx,
  );
}

test("Retired campus operations endpoints return 410 Gone", async () => {
  for (const endpoint of [
    "/api/campus",
    "/api/campus/publications",
    "/api/campus/activate",
    "/api/operations",
  ]) {
    const res = await callWorker(endpoint, endpoint.endsWith("activate") ? "POST" : "GET");
    assert.equal(res.status, 410, `Expected ${endpoint} to return 410`);
  }
});

test("Review Portal routes normalize cleanly and exclude Tech-Owner-only tabs", async () => {
  const [reviewRoutes, jaRoutes] = await Promise.all([
    import("../lib/ui/review-routes.ts"),
    import("../lib/ui/ja-routes.ts"),
  ]);
  assert.equal(reviewRoutes.reviewConsolePath("publish-content"), "/review-console/publish-content");
  assert.equal(reviewRoutes.normalizeReviewTab("keys"), "review");
  assert.equal(reviewRoutes.normalizeReviewTab("system"), "review");
  assert.equal(reviewRoutes.normalizeReviewTab("security"), "review");
  assert.equal(reviewRoutes.normalizeReviewTab("accounts"), "review");
  assert.equal(reviewRoutes.normalizeReviewTab("ecosystem"), "review");
  assert.equal(jaRoutes.jaConsolePath("accounts"), "/ja-console/accounts");
  assert.equal(jaRoutes.jaConsolePath("ecosystem"), "/ja-console/ecosystem");
  assert.equal(reviewRoutes.reviewLoginReturnPath("/review-console/dashboard"), "/review-console/dashboard");
  assert.equal(reviewRoutes.reviewLoginReturnPath("/ja-console/keys"), "/review-console/review");
});

test("Tech-Owner account provisioning, credential rotation, and QR-code job readiness are enforced", async () => {
  const [techAccountsApi, readiness, v3Css] = await Promise.all([
    readFile(new URL("../app/api/tech-accounts/route.ts", import.meta.url), "utf8"),
    import("../lib/services/publish-readiness.ts"),
    readFile(new URL("../app/enterprise-v3.css", import.meta.url), "utf8"),
  ]);
  assert.match(techAccountsApi, /requireTechOwner/);
  assert.match(techAccountsApi, /provision-enterprise/);
  assert.match(techAccountsApi, /provision-enterprise-job/);
  assert.match(techAccountsApi, /provision-student/);
  assert.match(techAccountsApi, /update-credentials/);
  assert.match(techAccountsApi, /send-broadcast/);
  assert.match(techAccountsApi, /export-full-snapshot/);
  assert.match(techAccountsApi, /status: 403/);
  const qrJobReady = readiness.buildPublishReadiness(
    "job",
    {
      title: "宣传推广实习生",
      company: "高诺集团",
      summary: "加入高诺集团菁英种子计划参与品牌自媒体与内容策划。",
      applyQrCode: "/api/files?key=media/qr.png",
      responsibilities: "协同公司自媒体搭建运营\n负责新闻撰写与活动拍摄剪辑",
    },
    [],
  );
  assert.deepEqual(qrJobReady.map((x) => x.complete), [true, true, true]);
  assert.match(v3Css, /\.auth-password button[\s\S]*position:\s*absolute\s*!important/);
});

test("Key prefixes and dual cookies distinguish Reviewer vs Tech Owner credentials", async () => {
  const [policy, accounts] = await Promise.all([
    import("../lib/auth/policy.ts"),
    readFile(new URL("../lib/auth/accounts.ts", import.meta.url), "utf8"),
  ]);
  assert.equal(policy.sessionCookieNameForRole("admin"), "ja_admin_session");
  assert.equal(policy.sessionCookieNameForRole("reviewer"), "ja_review_session");
  assert.equal(policy.REVIEW_KEY_PREFIX, "STARPLAN-REVIEW-");
  assert.equal(policy.TECH_KEY_PREFIX, "STARPLAN-TECH-");
  assert.match(accounts, /credential_role/);
});

test("Tech-Owner-exclusive endpoints enforce strict boundary against Reviewer keys", async () => {
  const [adminApi, keysApi, keyIdApi] = await Promise.all([
    readFile(new URL("../app/api/admin/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin-auth/keys/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin-auth/keys/[id]/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(adminApi, /requireTechOwner/);
  assert.match(adminApi, /update-setting/);
  assert.match(adminApi, /set-user-status/);
  assert.match(adminApi, /force-revoke-organization/);
  assert.match(adminApi, /export-full-table/);
  assert.match(adminApi, /status: 403/);
  assert.match(keysApi, /getAdminActor/);
  assert.match(keyIdApi, /getAdminActor|revokeAdminKey/);
});

test("Talent Pool, Internship Completion Certification, and Analytics APIs enforce auth and official portrait rules", async () => {
  const [talentApi, internshipsApi, analyticsApi, publicShare] = await Promise.all([
    readFile(new URL("../app/api/talent/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/internships/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/analytics/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/services/student-share.ts", import.meta.url), "utf8"),
  ]);
  assert.match(talentApi, /requireVerifiedEnterprise/);
  assert.match(talentApi, /COALESCE\(u\.discoverable,1\)=1/);
  assert.match(internshipsApi, /student-mark-applied/);
  assert.match(internshipsApi, /associate-student/);
  assert.match(internshipsApi, /complete-internship/);
  assert.match(internshipsApi, /星光计划官方认证/);
  assert.match(analyticsApi, /analytics_events/);
  assert.match(publicShare, /isStarPartner/);
  assert.match(publicShare, /badgeLabel/);
});

test("Cross-portal persistent session header, WeChatArticleEditor V2, and Hero background video are bundled", async () => {
  const [header, sessionApi, editor, videoStat, posterStat] = await Promise.all([
    readFile(new URL("../app/components/PublicHeader.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/session/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/WeChatArticleEditor.tsx", import.meta.url), "utf8"),
    stat(new URL("../public/media/hero-bg.mp4", import.meta.url)),
    stat(new URL("../public/media/hero-poster.jpg", import.meta.url)),
  ]);
  assert.match(header, /\/api\/auth\/session\?includeStaff=1/);
  assert.match(header, /avatarUrl/);
  assert.match(sessionApi, /\/review-console\//);
  assert.match(sessionApi, /\/ja-console\//);
  assert.match(editor, /insertAfterIndex/);
  assert.match(editor, /手机视图/);
  assert.match(editor, /网页视图/);
  assert.ok(videoStat.size > 100_000, "hero-bg.mp4 should be a non-empty bundled video");
  assert.ok(posterStat.size > 10_000, "hero-poster.jpg should be a non-empty poster");
});

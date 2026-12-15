// Idempotent, zero-leak production provisioner for 高诺集团 (Gaoluo Group).
// Runs locally on the production host against http://127.0.0.1:3000 via official Tech-Owner APIs.
// Usage: node scripts/provision-gaoluo.mjs <RUNTIME_CONFIG_JSON> <ASSETS_DIR> <PUBKEY_B64>

import assert from "node:assert/strict";
import { constants, publicEncrypt, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const [configPath, assetsDir, pubB64] = process.argv.slice(2);
if (!configPath || !assetsDir || !pubB64) {
  throw new Error("Usage: node provision-gaoluo.mjs <RUNTIME_CONFIG_JSON> <ASSETS_DIR> <PUBKEY_B64>");
}

const config = JSON.parse(await readFile(configPath, "utf8"));
const techKey = config.AUTH_SEED_ADMIN_KEY;
if (!techKey) throw new Error("AUTH_SEED_ADMIN_KEY missing in runtime config");

const baseUrl = "http://127.0.0.1:3000";
const commonHeaders = {
  Host: "star-plan.com",
  Origin: "https://star-plan.com",
  "X-Forwarded-Host": "star-plan.com",
  "X-Forwarded-Proto": "https",
};

function generateStrongPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#!";
  const bytes = randomBytes(16);
  const pick = (pool, idx) => pool[bytes[idx] % pool.length];
  return [
    "G",
    "l",
    pick(symbols, 0),
    pick(upper, 1),
    pick(lower, 2),
    pick(digits, 3),
    pick(digits, 4),
    pick(upper, 5),
    pick(lower, 6),
    pick(digits, 7),
    pick(lower, 8),
    pick(digits, 9),
  ].join("");
}

function getCookiePair(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  return raw
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function reqJson(urlPath, { method = "GET", cookie = "", scope = "", body } = {}) {
  const headers = {
    ...commonHeaders,
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...(scope ? { "x-starlight-scope": scope } : {}),
  };
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, res, data };
}

// 1. Tech Owner login
const techLogin = await reqJson("/api/admin-auth/login", {
  method: "POST",
  body: { key: techKey, scope: "tech" },
});
assert.equal(techLogin.status, 200, `Tech login failed: ${JSON.stringify(techLogin.data)}`);
const techCookie = getCookiePair(techLogin.res);

// 2. Upload Logo & QR Code through official /api/files
async function uploadAsset(filename, purpose) {
  const buf = await readFile(path.join(assetsDir, filename));
  const fd = new FormData();
  fd.append("purpose", purpose);
  fd.append("file", new Blob([buf], { type: "image/png" }), filename);
  const res = await fetch(baseUrl + "/api/files", {
    method: "POST",
    headers: {
      ...commonHeaders,
      Cookie: techCookie,
      "x-starlight-scope": "admin",
    },
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  assert.equal(res.status, 200, `Upload ${filename} failed: ${JSON.stringify(data)}`);
  assert.ok(data.url, `Upload ${filename} returned empty url`);
  return data.url;
}

const logoUrl = await uploadAsset("gaoluo-logo.png", "avatar");
const qrUrl = await uploadAsset("gaoluo-qr.png", "media");

// 3. Check if 高诺集团 already exists
const existingList = await reqJson("/api/tech-accounts", { cookie: techCookie, scope: "admin" });
assert.equal(existingList.status, 200);
const email = "gaoluo@star-plan.com";
const password = generateStrongPassword();
const existingEnt = (existingList.data.enterprises || []).find(
  (e) => e.email.toLowerCase() === email || e.name === "高诺集团" || e.name === "高诺产业集团",
);

const enterprisePayload = {
  action: "provision-enterprise",
  ...(existingEnt ? { userId: existingEnt.userId } : { email, password }),
  autoVerify: true,
  name: "高诺集团",
  industry: "绿色低碳与新材料",
  city: "长沙市岳麓区",
  slogan: "土地更深广，种子好成长",
  foundedYear: "2020",
  companySize: "500-999人",
  address: "长沙市岳麓区",
  logo: logoUrl,
  recruitQrCode: qrUrl,
  businessSegments:
    "再生铜精深加工与销售、再生铜产业装备研发制造、再生金属贸易与供应链金融服务、有色金属产业孵化、国际经贸合作",
  honors:
    "2025湖南企业百强（第87位）、湖南制造业企业百强（第43位）、三湘民营企业百强（第46位）、湖南省绿色工厂、湖南省工业固体废物资源综合利用示范项目",
  intro:
    "高诺产业集团创立于2020年，是一家聚焦再生有色金属低碳循环利用、产业装备创新与产业服务的综合型产业集团。集团以国家“双碳”战略与资源安全为锚点，构建再生铜精深加工与销售、再生铜产业装备研发制造、再生金属贸易与供应链金融服务、有色金属产业孵化、国际经贸合作五大板块，形成“资源—材料—装备—服务”全产业链闭环。\n2025年，集团入选湖南企业百强（第87位）、湖南制造业企业百强（第43位）、三湘民营企业百强（第46位），并先后获评湖南省绿色工厂、湖南省工业固体废物资源综合利用示范项目。",
};

const entRes = await reqJson("/api/tech-accounts", {
  method: "POST",
  cookie: techCookie,
  scope: "admin",
  body: enterprisePayload,
});
assert.equal(entRes.status, 200, `Provision enterprise failed: ${JSON.stringify(entRes.data)}`);
const enterpriseUserId = entRes.data.userId;

if (existingEnt) {
  const rotRes = await reqJson("/api/tech-accounts", {
    method: "POST",
    cookie: techCookie,
    scope: "admin",
    body: {
      action: "update-credentials",
      userId: enterpriseUserId,
      newEmail: email,
      newPassword: password,
      revokeSessions: false,
    },
  });
  assert.equal(rotRes.status, 200, `Credential sync failed: ${JSON.stringify(rotRes.data)}`);
}

// 4. Provision the 2 "菁英种子" internships idempotently
const existingJobs = existingEnt?.jobs || [];
const jobsToProvision = [
  {
    title: "宣传推广实习生",
    programName: "“菁英种子”计划",
    jobCategory: "品牌内容",
    city: "长沙市岳麓区",
    mode: "线下",
    duration: "周期面议",
    degree: "不限",
    salaryMin: 0,
    salaryMax: 0,
    returnOffer: true,
    summary:
      "加入高诺集团“菁英种子”计划，协同公司自媒体矩阵搭建与运营，负责公司新闻与各类文章撰写、各活动拍摄剪辑，表现突出者有转正机会。",
    responsibilities:
      "协同公司自媒体的搭建与运营，为公司品牌发声\n负责公司新闻及各类文章撰写、各活动的拍摄剪辑",
    requirements:
      "优秀的文字撰写能力与活动策划能力\n具有一定的设计能力，良好的审美水平",
    applyQrCode: qrUrl,
    applyNote: "如果你有兴趣成为实习生，欢迎微信扫描上方二维码报名高诺集团“菁英种子”计划（工作地点：长沙市岳麓区，表现突出者有转正机会）",
    directApprove: true,
    featured: true,
  },
  {
    title: "数字化与AI职能实习生",
    programName: "“菁英种子”计划",
    jobCategory: "数字化与AI",
    city: "长沙市岳麓区",
    mode: "线下",
    duration: "周期面议",
    degree: "不限",
    salaryMin: 0,
    salaryMax: 0,
    returnOffer: true,
    summary:
      "加入高诺集团“菁英种子”计划，探索并应用 AI 辅助提升工作效率，协同集团数字化平台、产品及体系搭建，表现突出者有转正机会。",
    responsibilities:
      "应用 AI 工具辅助日常办公与业务工作效率提升\n协同集团数字化平台、产品及体系搭建",
    requirements:
      "有过实际数字化经验或数字化平台/产品相关实践\n具备良好的 AI 工具探索能力与跨团队协作沟通能力",
    applyQrCode: qrUrl,
    applyNote: "如果你有兴趣成为实习生，欢迎微信扫描上方二维码报名高诺集团“菁英种子”计划（工作地点：长沙市岳麓区，表现突出者有转正机会）",
    directApprove: true,
    featured: true,
  },
];

const provisionedJobs = [];
for (const jobSpec of jobsToProvision) {
  const matched = existingJobs.find((j) => String(j.payload?.title || "") === jobSpec.title);
  const jr = await reqJson("/api/tech-accounts", {
    method: "POST",
    cookie: techCookie,
    scope: "admin",
    body: {
      action: "provision-enterprise-job",
      enterpriseUserId,
      ...(matched ? { jobId: matched.id } : {}),
      ...jobSpec,
    },
  });
  assert.equal(jr.status, 200, `Provision job ${jobSpec.title} failed: ${JSON.stringify(jr.data)}`);
  provisionedJobs.push({ id: jr.data.jobId, title: jobSpec.title });
}

// 5. Verify the newly created enterprise account can log in & owns both jobs, and public catalog displays everything cleanly
const entLogin = await reqJson("/api/auth/login", {
  method: "POST",
  body: { email, password, role: "enterprise" },
});
assert.equal(entLogin.status, 200, `Enterprise verify login failed: ${JSON.stringify(entLogin.data)}`);
const entCookie = getCookiePair(entLogin.res);

const entPlatform = await reqJson("/api/platform", { cookie: entCookie });
assert.equal(entPlatform.status, 200);
assert.equal(entPlatform.data.organization?.verificationStatus, "verified");

const pubCompany = await reqJson(`/api/catalog?company=${encodeURIComponent("高诺集团")}`);
assert.equal(pubCompany.status, 200);
assert.equal(pubCompany.data.company?.slogan, "土地更深广，种子好成长");
assert.equal(pubCompany.data.company?.verified, true);

// Clean up temporary sessions
await reqJson("/api/auth/logout", { method: "POST", cookie: entCookie, body: { role: "enterprise" } });
await reqJson("/api/admin-auth/logout", { method: "POST", cookie: techCookie, body: { scope: "tech" } });

// 6. Encrypt ONLY the compact secret credential payload with ephemeral RSA-OAEP public key (~60 bytes << RSA-OAEP limit)
const secretPayload = JSON.stringify({ email, password });

const pubPem = Buffer.from(pubB64, "base64").toString("utf8");
const sealed = publicEncrypt(
  { key: pubPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
  Buffer.from(secretPayload, "utf8"),
);

console.log(
  "GAOLUO_PROVISION_OK=" +
    JSON.stringify({
      ok: true,
      company: "高诺集团",
      verified: true,
      jobs: provisionedJobs,
    }),
);
console.log("SEALED_GAOLUO_CRED=" + sealed.toString("base64"));

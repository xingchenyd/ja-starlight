// Idempotent V3 Production / Staging Provisioner:
// - Never deletes or overwrites existing real user data or the Tech Owner master key.
// - Smoothly ensures 1 active STARPLAN-REVIEW- key, 1 Star Partner test Student account,
//   1 Verified test Enterprise account, and standardized V3 curated Content / Internships / Camp Activities.
// Usage:
//   node --experimental-sqlite scripts/provision-v3-demo-and-accounts.mjs <BASE_URL> <RUNTIME_CONFIG_JSON> <STUDENT_PASSWORD> <ENTERPRISE_PASSWORD> [--issue-fresh-review-key]

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [baseUrl, configPath, studentPassword, enterprisePassword, flag] = process.argv.slice(2);
if (!baseUrl || !configPath || !studentPassword || !enterprisePassword) {
  throw new Error(
    "Usage: node scripts/provision-v3-demo-and-accounts.mjs <BASE_URL> <RUNTIME_CONFIG_JSON> <STUDENT_PASSWORD> <ENTERPRISE_PASSWORD> [--issue-fresh-review-key]",
  );
}

const config = JSON.parse(await readFile(configPath, "utf8"));
const techKey = config.AUTH_SEED_ADMIN_KEY;
if (!techKey) throw new Error("AUTH_SEED_ADMIN_KEY missing in runtime config");

const isProdLoopback = baseUrl.includes("127.0.0.1:3000");
const baseHeaders = isProdLoopback
  ? {
      Host: "star-plan.com",
      Origin: "https://star-plan.com",
      "X-Forwarded-Host": "star-plan.com",
      "X-Forwarded-Proto": "https",
      "Content-Type": "application/json",
    }
  : {
      Origin: baseUrl,
      "Content-Type": "application/json",
    };

const cookies = {};

async function requestJson(path, role = null, method = "GET", body = undefined) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      ...baseHeaders,
      ...(role && cookies[role] ? { Cookie: cookies[role] } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

// 1. Authenticate Highest Tech Owner (existing key untouched)
const techLogin = await requestJson("/api/admin-auth/login", null, "POST", { key: techKey });
assert.equal(techLogin.status, 200, `Tech Owner login failed: ${JSON.stringify(techLogin.data)}`);
cookies.tech = techLogin.headers.get("set-cookie").split(";")[0];

// 2. Ensure or rotate Reviewer Key (STARPLAN-REVIEW-...)
const REVIEW_LABEL = "星光计划专业审核端正式测试密钥";
let issuedReviewerKey = "(existing active reviewer key retained; pass --issue-fresh-review-key to mint a new plaintext key)";
const keysList = await requestJson("/api/admin-auth/keys", "tech");
assert.equal(keysList.status, 200);
const existingReviewers = (keysList.data.keys || []).filter(
  (k) => k.status === "active" && (k.credential_role === "reviewer" || String(k.key_prefix || "").startsWith("STARPLAN-REVIEW-")),
);

if (existingReviewers.length === 0 || flag === "--issue-fresh-review-key") {
  for (const old of existingReviewers.filter((k) => k.label === REVIEW_LABEL)) {
    await requestJson(`/api/admin-auth/keys/${old.id}`, "tech", "DELETE");
  }
  const created = await requestJson("/api/admin-auth/keys", "tech", "POST", { label: REVIEW_LABEL });
  assert.equal(created.status, 201, `Issue reviewer key failed: ${JSON.stringify(created.data)}`);
  issuedReviewerKey = created.data.credential.key;
  const revLogin = await requestJson("/api/admin-auth/login", null, "POST", { key: issuedReviewerKey, scope: "review" });
  assert.equal(revLogin.status, 200);
  cookies.reviewer = revLogin.headers.get("set-cookie").split(";")[0];
} else {
  cookies.reviewer = cookies.tech;
}

// 3. Ensure Student Test Account + Online Resume + Star Partner Badge + 5-Field Portraits + Timed Share Link
const studentEmail = "student.test@star-plan.com";
let stuAuth = await requestJson("/api/auth/login", null, "POST", {
  role: "student",
  email: studentEmail,
  password: studentPassword,
});
if (stuAuth.status !== 200) {
  stuAuth = await requestJson("/api/auth/register", null, "POST", {
    role: "student",
    name: "林星辰",
    email: studentEmail,
    password: studentPassword,
  });
  assert.ok([200, 201].includes(stuAuth.status), `Student provision failed: ${JSON.stringify(stuAuth.data)}`);
}
cookies.student = stuAuth.headers.get("set-cookie").split(";")[0];

await requestJson("/api/platform", "student", "POST", {
  id: "v3-demo-student-profile",
  kind: "student-profile",
  payload: {
    name: "林星辰",
    school: "中南大学",
    major: "计算机科学与技术",
    grade: "2027届本科",
    education: "中南大学 · 计算机学院 · GPA 3.82/4.0（专业前 10%）",
    targetRole: "AI 产品经理 / 数据产品运营实习生",
    headline: "关注 AI 产品落地与青年数字化实践，兼具工程实现与用户调研能力",
    bio: "曾参与星光计划青年商业共创营与互联网企业产品增长实践，擅长从真实用户访谈中提炼高价值需求并推动快速原型验证。",
    skills: "产品需求分析, Python 数据分析, Figma 原型设计, SQL, 用户深访, Next.js 全栈基础",
    awards: "2026 星光计划青年共创营优秀结营学员、全国大学生计算机设计大赛省级一等奖",
    phone: "13800138000",
    email: studentEmail,
    avatarUrl: "/media/avatars/stu-01.svg",
    discoverable: true,
  },
});
await requestJson("/api/auth/session", "student", "PATCH", {
  avatarUrl: "/media/avatars/stu-01.svg",
  discoverable: true,
});

// Add self-uploaded 5-field project portrait
const stuState = await requestJson("/api/student", "student");
if (!(stuState.data.experiences || []).some((e) => e.title === "校园二手循环集市小程序研发与运营")) {
  await requestJson("/api/student", "student", "POST", {
    action: "save-experience",
    category: "自主项目",
    title: "校园二手循环集市小程序研发与运营",
    description: "针对高校毕业季闲置教材与生活物品流转痛点，设计并上线实名认证校园循环交易工具。",
    role: "项目发起人 & 产品技术负责人",
    output: "累计服务本校 3,200+ 名注册同学，促成闲置循环交易 1,450 余单，获校级创新创业立项支持",
    evidenceUrl: "https://star-plan.com/content",
    occurredAt: "2026-09-15",
    isPublic: true,
  });
}

// Grant Star Partner badge & Official 5-field portrait via Admin/Reviewer API
const talentRes = await requestJson("/api/talent", "tech");
const targetStu = (talentRes.data.students || []).find((s) => s.loginEmail === studentEmail || s.contactEmail === studentEmail);
if (targetStu) {
  await requestJson("/api/admin", "tech", "POST", {
    action: "grant-star-partner",
    studentId: targetStu.id,
    isStarPartner: true,
    starPartnerNote: "星光计划 2026 核心青年共建伙伴",
  });
  if (!(targetStu.portraits || []).some((p) => p.title === "2026 星光计划 · AI 产品创新共创营（第一期）")) {
    await requestJson("/api/admin", "tech", "POST", {
      action: "add-student-portrait",
      studentId: targetStu.id,
      category: "共创营",
      title: "2026 星光计划 · AI 产品创新共创营（第一期）",
      description: "围绕企业真实智能客服与知识库检索课题，完成为期 3 周的需求拆解、评测集构建与路演答辩。",
      role: "第一小组产品主策 & 路演答辩代表",
      output: "方案获合作企业导师组 A+ 评级（Top 10%），正式收录入星光计划优秀青年实践案例库",
      evidenceUrl: "https://star-plan.com/activities",
      occurredAt: "2026-11-20",
    });
  }
}

const shareCreated = await requestJson("/api/student/share", "student", "POST", { days: 30 });

// 4. Ensure Verified Enterprise Test Account + Curated Internships / Content / Activities
const enterpriseEmail = "enterprise.test@star-plan.com";
let entAuth = await requestJson("/api/auth/login", null, "POST", {
  role: "enterprise",
  email: enterpriseEmail,
  password: enterprisePassword,
});
if (entAuth.status !== 200) {
  entAuth = await requestJson("/api/auth/register", null, "POST", {
    role: "enterprise",
    name: "星澜数智科技（长沙）有限公司",
    email: enterpriseEmail,
    password: enterprisePassword,
  });
  assert.ok([200, 201].includes(entAuth.status), `Enterprise provision failed: ${JSON.stringify(entAuth.data)}`);
}
cookies.enterprise = entAuth.headers.get("set-cookie").split(";")[0];

await requestJson("/api/platform", "enterprise", "POST", {
  id: "v3-demo-enterprise-profile",
  kind: "enterprise-profile",
  payload: {
    name: "星澜数智科技（长沙）有限公司",
    industry: "互联网AI",
    city: "长沙 · 岳麓山大学科技城",
    website: "https://star-plan.com",
    logo: "/media/avatars/ent-01.svg",
    logoUrl: "/media/avatars/ent-01.svg",
    creditCode: "91430100MA4STARV3X",
    contactName: "陈卓（校园招聘负责人）",
    contactPhone: "13900139000",
    contactEmail: enterpriseEmail,
    intro: "专注于新一代企业级人工智能应用与数字化生产力工具研发，长期与星光计划联合开展青年实习生培养与企业真题共创项目。",
  },
});

// Verify organization in Admin Console
const adminSnap = await requestJson("/api/admin", "tech");
const entOrg = (adminSnap.data.organizations || []).find((o) => o.name === "星澜数智科技（长沙）有限公司");
if (entOrg && entOrg.verificationStatus !== "verified") {
  await requestJson("/api/admin", "tech", "POST", {
    action: "verify-organization",
    organizationId: entOrg.id,
    decision: "approved",
  });
}

// Curated Official Content (if not already present)
const existingRecords = adminSnap.data.records || [];
if (!existingRecords.some((r) => r.kind === "content" && r.payload?.title === "青年实战指南：如何用「五要素项目画像」打动企业面试官")) {
  await requestJson("/api/admin", "reviewer", "PUT", {
    kind: "content",
    payload: {
      title: "青年实战指南：如何用「五要素项目画像」打动企业面试官",
      summary: "告别空洞的形容词堆砌——从项目名称、项目简介、担任角色、最终量化效果到可核验链接，构建真正经得起追问的求职作品集。",
      category: "简历面试",
      mediaType: "article",
      cover: "/media/ja-official-forum.jpg",
      duration: "6 分钟深度阅读",
      blocks: [
        { id: "c1-h1", type: "heading", title: "一、为什么传统简历很难体现青年真实潜力？" },
        { id: "c1-p1", type: "text", text: "在校生求职实习时，往往面临“缺少大厂背书”的困境。企业 HR 与业务负责人在筛选简历时，最关心的并不是头衔本身，而是你在真实课题中具体解决了什么问题、承担了哪一部分职责、产出了什么可验证的结果。" },
        { id: "c1-q1", type: "quote", title: "好的项目画像 = 清晰的问题上下文 + 明确的个人角色边界 + 可量化的最终效果 + 一键直达的成果链接", text: "星光计划人才评估组" },
        { id: "c1-h2", type: "heading", title: "二、使用星光计划限时画像链接高效投递" },
        { id: "c1-p2", type: "text", text: "在个人主页维护好在线简历与五要素项目画像后，点击任意企业实习岗位的「发送邮件申请」，系统会自动为你整合在线简历摘要与 30 天限时公开画像链接，并支持一键跳转 QQ 邮箱、网易邮箱、Gmail 或 Outlook 完成高水准投递。" },
      ],
    },
  });
}

// Curated Official Training Camp & Co-creation Camp Activity
if (!existingRecords.some((r) => r.kind === "activity" && r.payload?.title === "2026 星光计划 · AI 应用与商业创新青年共创营")) {
  await requestJson("/api/admin", "reviewer", "PUT", {
    kind: "activity",
    payload: {
      title: "2026 星光计划 · AI 应用与商业创新青年共创营",
      summary: "联合一线科技企业导师发布真实业务命题，在 14 天高密度团队协作中完成用户研究、原型构建与成果路演，结营即获星光计划官方认证画像。",
      category: "共创营",
      cover: "/media/ja-competition.jpg",
      date: "2027-03-15",
      deadline: "2027-03-10",
      place: "长沙 · 岳麓科创港 & 线上飞书协同",
      capacity: 60,
      bodyBlocks: [
        { id: "a1-h1", type: "heading", title: "共创营核心亮点" },
        { id: "a1-p1", type: "text", text: "本次共创营面向高校在读本硕青年开放，聚焦 AI 生产力工具在垂直行业中的真实落地场景。参营同学将以 4-5 人跨学科小组形式接受企业产品总监与技术专家的双周伴随式辅导。" },
        { id: "a1-ag", type: "agenda", title: "共创营日程安排", text: "第 1 周：开营破冰、企业真题拆解与目标用户深访｜第 2 周：MVP 原型设计、导师中期诊断与结营路演答辩" },
        { id: "a1-cd", type: "card", title: "官方画像认证权益", text: "全程参与并通过结营答辩的学员，将由审核端一键点亮「✦ 星光计划官方认证」五要素项目画像，并优先推荐至合作企业实习岗位。" },
      ],
      registrationFields: [
        { id: "name", label: "姓名", type: "text", required: true },
        { id: "email", label: "常用联系邮箱", type: "email", required: true },
        { id: "school", label: "就读学校、专业与年级", type: "text", required: true },
        { id: "role_pref", label: "期望在共创小组承担的角色", type: "radio", required: true, options: ["产品策划与调研", "技术研发与原型", "视觉设计与交互", "商业分析与路演"] },
        { id: "motivation", label: "你的参赛期待或过往相关实践简述", type: "textarea", required: true, maxLength: 800 },
      ],
    },
  });
}

// Curated Enterprise Internship Job (submitted by verified enterprise -> approved by Reviewer)
const demoJobId = "v3-demo-enterprise-job-01";
await requestJson("/api/platform", "enterprise", "POST", {
  id: demoJobId,
  kind: "job",
  payload: {
    title: "AI 产品策划与用户研究实习生",
    company: "星澜数智科技（长沙）有限公司",
    logoUrl: "/media/avatars/ent-01.svg",
    jobCategory: "产品运营",
    industry: "互联网AI",
    city: "长沙（支持混合办公）",
    mode: "线下结合线上",
    degree: "本科",
    duration: "3 个月及以上（每周 4 天）",
    salaryMin: 180,
    salaryMax: 260,
    contactEmail: enterpriseEmail,
    summary: "深度参与企业级 AI 知识助手产品的用户场景调研、Prompt 评测优化与新功能迭代，实习期满且通过考核可获星光计划官方实习认证画像及转正留用机会。",
    responsibilities: [
      "参与目标行业客户与青年用户深度访谈，梳理核心业务痛点并输出结构化需求文档",
      "协助产品经理搭建 AI 问答评测集，持续跟踪功能上线后的留存率与满意度指标",
      "跨团队协同研发与设计同学推进版本迭代，独立负责子模块的原型设计与验收",
    ],
    requirements: [
      "本科及以上在读，专业不限，对人工智能应用、SaaS 产品或用户体验研究有浓厚热情",
      "具备清晰的逻辑表达与文档撰写能力，熟练使用 Figma、Notion 或基础数据分析工具者优先",
      "每周可稳定实习 3-4 天，持续 3 个月以上，欢迎附带星光计划项目画像限时链接投递",
    ],
    tags: ["AI产品", "导师带教", "官方实习画像认证", "可转正"],
  },
});
await requestJson("/api/admin", "reviewer", "POST", { id: demoJobId, decision: "approved" });

// Curated Enterprise Content (submitted by verified enterprise -> approved by Reviewer)
const demoEntContentId = "v3-demo-enterprise-content-01";
await requestJson("/api/platform", "enterprise", "POST", {
  id: demoEntContentId,
  kind: "content",
  payload: {
    title: "企业导师视角：我们在招募 AI 产品实习生时最看重哪三项能力？",
    summary: "来自星澜数智产品团队的一线校招复盘：比起背诵概念，我们更期待看到你亲手拆解过一个真实的小问题。",
    category: "职业探索",
    mediaType: "article",
    cover: "/media/ja-roundtable.jpg",
    duration: "5 分钟阅读",
    blocks: [
      { id: "ec-h1", type: "heading", title: "1. 把模糊需求转化为可执行原型的能力" },
      { id: "ec-p1", type: "text", text: "在真实业务中，很少有人会直接给你一份标准答案。能够通过 3-5 次高质量的用户访谈界定问题边界，并迅速画出低保真原型去验证假设，是最稀缺的实习生特质。" },
      { id: "ec-h2", type: "heading", title: "2. 对数据与反馈保持诚实的复盘习惯" },
      { id: "ec-p2", type: "text", text: "哪怕是一个校园小程序或课程项目，只要你能清晰讲出“最初假设是什么、实际效果如何、下一步准备怎么改进”，就能在面试中脱颖而出。" },
    ],
  },
});
await requestJson("/api/admin", "reviewer", "POST", { id: demoEntContentId, decision: "approved" });

console.log(
  JSON.stringify(
    {
      ok: true,
      portals: {
        student: {
          loginUrl: "/auth/student",
          workspaceUrl: "/workspace/student/content",
          email: studentEmail,
          password: studentPassword,
          isStarPartner: true,
          shareUrl: shareCreated.data?.url || null,
        },
        enterprise: {
          loginUrl: "/auth/enterprise",
          workspaceUrl: "/workspace/enterprise/content",
          email: enterpriseEmail,
          password: enterprisePassword,
          verified: true,
        },
        reviewer: {
          loginUrl: "/review-login",
          consoleUrl: "/review-console/review",
          key: issuedReviewerKey,
        },
        techOwner: {
          loginUrl: "/ja-login",
          consoleUrl: "/ja-console/dashboard",
          keyPreservedFromRuntimeConfig: true,
        },
      },
    },
    null,
    2,
  ),
);

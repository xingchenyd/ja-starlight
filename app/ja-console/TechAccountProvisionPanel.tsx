/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import TechAvatarPicker from "../components/TechAvatarPicker";
import { SafeAvatarImg } from "../components/SafeImage";
import { Dialog } from "../components/ui";
import { scopedFetch } from "../../lib/campus/client";

export type ManagedEnterpriseJob = {
  id: string;
  payload: Record<string, unknown>;
  updatedAt: string;
};

export type ManagedEnterprise = {
  userId: string;
  email: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  verificationStatus: string;
  creditCode: string;
  profileRecordId: string;
  name: string;
  logoUrl: string;
  rawLogo: string;
  industry: string;
  city: string;
  slogan: string;
  foundedYear: string;
  companySize: string;
  intro: string;
  honors: string;
  businessSegments: string;
  address: string;
  website: string;
  recruitQrCode: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  jobCount: number;
  jobs: ManagedEnterpriseJob[];
};

export type ManagedStudent = {
  userId: string;
  email: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  isStarPartner: boolean;
  starPartnerNote: string;
  discoverable: boolean;
  profileRecordId: string;
  name: string;
  avatarUrl: string;
  rawAvatar: string;
  school: string;
  major: string;
  grade: string;
  targetRole: string;
  headline: string;
  skills: string;
  bio: string;
  awards: string;
  phone: string;
  contactEmail: string;
  portraitCount: number;
  certifiedCount: number;
};

const INDUSTRY_OPTIONS = [
  "绿色低碳与新材料",
  "智能制造与装备",
  "综合产业集团",
  "互联网AI",
  "电子通信半导体",
  "能源化工环保",
  "制造业",
  "消费批发零售",
  "广告传媒文化体育",
  "金融",
  "专业服务",
  "教育培训",
  "医疗",
  "汽车",
  "交通运输物流",
  "房地产建筑",
  "服务业",
  "政府公益",
];

const JOB_CATEGORIES = [
  "品牌内容",
  "数字化与AI",
  "产品运营",
  "技术研发",
  "数据分析",
  "智能制造",
  "金融与商业",
  "综合职能",
  "项目实践",
  "公益实践",
];

function generateStrongPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#!";
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [
    "S",
    "p",
    pick(symbols),
    pick(upper),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(lower),
    pick(upper),
    pick(digits),
    pick(lower),
    pick(digits),
  ];
  return chars.join("");
}

type DeliveryCard = {
  role: "enterprise" | "student";
  name: string;
  email: string;
  password?: string;
  note: string;
};

export default function TechAccountProvisionPanel({
  uploadMedia,
  onReloadAdmin,
  flash,
  prefillEnterpriseDraft,
  onClearPrefill,
}: {
  uploadMedia: (file: File, purpose?: string) => Promise<{ url: string | null; key: string; name: string; type: string } | null>;
  onReloadAdmin: () => void;
  flash: (msg: string) => void;
  prefillEnterpriseDraft?: { name: string; email: string; intro?: string } | null;
  onClearPrefill?: () => void;
}) {
  const [subView, setSubView] = useState<"directory" | "enterprise" | "job" | "student">(() =>
    prefillEnterpriseDraft ? "enterprise" : "directory",
  );
  const [enterprises, setEnterprises] = useState<ManagedEnterprise[]>([]);
  const [students, setStudents] = useState<ManagedStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Directory filters
  const [roleFilter, setRoleFilter] = useState<"all" | "enterprise" | "student">("all");
  const [search, setSearch] = useState("");

  // Credential Delivery Banner (after creation or password reset)
  const [deliveryCard, setDeliveryCard] = useState<DeliveryCard | null>(null);

  // Credential Update Modal (Change Email & Password)
  const [credTarget, setCredTarget] = useState<{ userId: string; role: "enterprise" | "student"; name: string; email: string } | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showModalPwd, setShowModalPwd] = useState(true);
  const [revokeSessions, setRevokeSessions] = useState(false);

  // Enterprise Provision / Edit Form
  const [entEditingId, setEntEditingId] = useState("");
  const [entEmail, setEntEmail] = useState(() => prefillEnterpriseDraft?.email || "");
  const [entPassword, setEntPassword] = useState(() => generateStrongPassword());
  const [showEntPwd, setShowEntPwd] = useState(true);
  const [entAutoVerify, setEntAutoVerify] = useState(true);
  const [entForm, setEntForm] = useState(() => ({
    name: prefillEnterpriseDraft?.name || "",
    industry: "绿色低碳与新材料",
    city: "长沙市岳麓区",
    slogan: "",
    foundedYear: "",
    companySize: "",
    intro: prefillEnterpriseDraft?.intro || "",
    honors: "",
    businessSegments: "",
    address: "",
    website: "",
    logo: "",
    recruitQrCode: "",
    contactName: "",
    contactPhone: "",
    contactEmail: prefillEnterpriseDraft?.email || "",
    creditCode: "",
  }));

  // Enterprise Job Proxy Form
  const [jobEntUserId, setJobEntUserId] = useState("");
  const [editingJobId, setEditingJobId] = useState("");
  const [jobForm, setJobForm] = useState({
    title: "",
    programName: "",
    jobCategory: "品牌内容",
    city: "长沙市岳麓区",
    mode: "线下",
    duration: "周期面议",
    degree: "不限",
    salaryMin: "0",
    salaryMax: "0",
    returnOffer: true,
    summary: "",
    responsibilities: "",
    requirements: "",
    contactEmail: "",
    applyQrCode: "",
    applyUrl: "",
    applyNote: "",
    directApprove: true,
    featured: true,
  });

  // Student Provision / Edit Form
  const [stuEditingId, setStuEditingId] = useState("");
  const [stuEmail, setStuEmail] = useState("");
  const [stuPassword, setStuPassword] = useState(() => generateStrongPassword());
  const [showStuPwd, setShowStuPwd] = useState(true);
  const [stuForm, setStuForm] = useState({
    name: "",
    school: "",
    major: "",
    grade: "2027届本科",
    targetRole: "",
    headline: "",
    skills: "",
    bio: "",
    awards: "",
    phone: "",
    contactEmail: "",
    avatarUrl: "",
    isStarPartner: false,
    starPartnerNote: "",
    discoverable: true,
    portraitTitle: "",
    portraitCategory: "官方共创",
    portraitRole: "",
    portraitDescription: "",
    portraitOutput: "",
  });

  const loadAccounts = useCallback(() => {
    setLoading(true);
    scopedFetch("/api/tech-accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setEnterprises(d.enterprises || []);
        setStudents(d.students || []);
        if (!jobEntUserId && d.enterprises?.length) {
          setJobEntUserId(d.enterprises[0].userId);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [jobEntUserId]);

  useEffect(() => {
    let active = true;
    scopedFetch("/api/tech-accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setEnterprises(d.enterprises || []);
        setStudents(d.students || []);
        if (d.enterprises?.length) {
          setJobEntUserId((curr) => curr || d.enterprises[0].userId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (prefillEnterpriseDraft && onClearPrefill) {
      onClearPrefill();
    }
  }, [prefillEnterpriseDraft, onClearPrefill]);

  const resetEnterpriseForm = () => {
    setEntEditingId("");
    setEntEmail("");
    setEntPassword(generateStrongPassword());
    setEntAutoVerify(true);
    setEntForm({
      name: "",
      industry: "绿色低碳与新材料",
      city: "长沙市岳麓区",
      slogan: "",
      foundedYear: "",
      companySize: "",
      intro: "",
      honors: "",
      businessSegments: "",
      address: "",
      website: "",
      logo: "",
      recruitQrCode: "",
      contactName: "",
      contactPhone: "",
      contactEmail: "",
      creditCode: "",
    });
  };

  const fillGaoluoEnterpriseDraft = () => {
    setEntForm((prev) => ({
      ...prev,
      name: "高诺集团",
      industry: "绿色低碳与新材料",
      city: "长沙市岳麓区",
      slogan: "土地更深广，种子好成长",
      foundedYear: "2020",
      companySize: "500-999人",
      address: "长沙市岳麓区",
      businessSegments: "再生铜精深加工与销售、再生铜产业装备研发制造、再生金属贸易与供应链金融服务、有色金属产业孵化、国际经贸合作",
      honors: "2025湖南企业百强（第87位）、湖南制造业企业百强（第43位）、三湘民营企业百强（第46位）、湖南省绿色工厂、湖南省工业固体废物资源综合利用示范项目",
      intro:
        "高诺产业集团创立于2020年，是一家聚焦再生有色金属低碳循环利用、产业装备创新与产业服务的综合型产业集团。集团以国家“双碳”战略与资源安全为锚点，构建再生铜精深加工与销售、再生铜产业装备研发制造、再生金属贸易与供应链金融服务、有色金属产业孵化、国际经贸合作五大板块，形成“资源—材料—装备—服务”全产业链闭环。\n2025年，集团入选湖南企业百强（第87位）、湖南制造业企业百强（第43位）、三湘民营企业百强（第46位），并先后获评湖南省绿色工厂、湖南省工业固体废物资源综合利用示范项目。",
    }));
    flash("已填入《高诺集团》企业文本信息，请为其设定分配邮箱与密码，并上传 Logo 与招募二维码后提交！");
  };

  const startEditEnterprise = (ent: ManagedEnterprise) => {
    setEntEditingId(ent.userId);
    setEntEmail(ent.email);
    setEntAutoVerify(ent.verificationStatus === "verified");
    setEntForm({
      name: ent.name,
      industry: ent.industry || "互联网AI",
      city: ent.city || "长沙",
      slogan: ent.slogan || "",
      foundedYear: ent.foundedYear || "",
      companySize: ent.companySize || "",
      intro: ent.intro || "",
      honors: ent.honors || "",
      businessSegments: ent.businessSegments || "",
      address: ent.address || "",
      website: ent.website || "",
      logo: ent.rawLogo || ent.logoUrl || "",
      recruitQrCode: ent.recruitQrCode || "",
      contactName: ent.contactName || "",
      contactPhone: ent.contactPhone || "",
      contactEmail: ent.contactEmail || "",
      creditCode: ent.creditCode || "",
    });
    setSubView("enterprise");
  };

  const submitEnterprise = async () => {
    if (!entForm.name.trim() || !entForm.industry.trim() || !entForm.city.trim() || entForm.intro.trim().length < 15) {
      return flash("请完整填写必填项：企业名称、所属行业、所在城市及不少于 15 字的企业简介");
    }
    if (!entEditingId && (!entEmail.trim() || !entPassword.trim())) {
      return flash("请为该企业分配初始登录邮箱与初始密码");
    }
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "provision-enterprise",
          userId: entEditingId || undefined,
          email: entEmail.trim(),
          password: entPassword,
          autoVerify: entAutoVerify,
          ...entForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "保存企业信息失败");
      loadAccounts();
      onReloadAdmin();
      if (!entEditingId) {
        setDeliveryCard({
          role: "enterprise",
          name: entForm.name.trim(),
          email: data.email,
          password: entPassword,
          note: "企业账号与品牌主页已创建完成！可继续点击「代企业发布实习岗位」为其录入在招岗位，随时复制下方凭证交付给企业。",
        });
        setJobEntUserId(data.userId);
      }
      flash(entEditingId ? `已更新企业「${entForm.name}」的资料！` : `企业「${entForm.name}」账号与资料已成功创建入库！`);
      resetEnterpriseForm();
      setSubView("directory");
    } finally {
      setBusy(false);
    }
  };

  const selectedJobEnterprise = useMemo(
    () => enterprises.find((e) => e.userId === jobEntUserId) || null,
    [enterprises, jobEntUserId],
  );

  const fillGaoluoJobPreset = (preset: "promo" | "digital") => {
    const qr = selectedJobEnterprise?.recruitQrCode || jobForm.applyQrCode;
    const city = selectedJobEnterprise?.city || "长沙市岳麓区";
    if (preset === "promo") {
      setEditingJobId("");
      setJobForm((prev) => ({
        ...prev,
        title: "宣传推广实习生",
        programName: "“菁英种子”计划",
        jobCategory: "品牌内容",
        city,
        mode: "线下",
        duration: "周期面议",
        degree: "不限",
        salaryMin: "0",
        salaryMax: "0",
        returnOffer: true,
        summary: "加入高诺集团“菁英种子”计划，协同集团自媒体矩阵搭建运营、品牌传播与新闻活动拍摄剪辑，表现突出者有转正机会。",
        responsibilities:
          "协同公司自媒体的搭建与运营，为公司品牌发声\n负责公司新闻及各类文章撰写、各活动的拍摄剪辑",
        requirements:
          "优秀的文字撰写能力与活动策划能力\n具有一定的设计能力，良好的审美水平",
        applyQrCode: qr,
        applyNote: "欢迎扫描二维码报名高诺集团“菁英种子”实习生计划（表现突出者有转正机会）",
      }));
    } else {
      setEditingJobId("");
      setJobForm((prev) => ({
        ...prev,
        title: "数字化与AI职能实习生",
        programName: "“菁英种子”计划",
        jobCategory: "数字化与AI",
        city,
        mode: "线下",
        duration: "周期面议",
        degree: "不限",
        salaryMin: "0",
        salaryMax: "0",
        returnOffer: true,
        summary: "加入高诺集团“菁英种子”计划，运用数字化工具与 AI 辅助提升组织协同效率，参与集团数字化平台、产品及体系搭建，表现突出者有转正机会。",
        responsibilities:
          "运用 AI 工具辅助集团日常办公与业务流程效率提升\n协同集团数字化平台、产品及体系搭建落地",
        requirements:
          "有过实际数字化项目、工具应用或平台搭建相关实践经验\n具备良好的 AI 工具探索应用能力与跨部门沟通意识",
        applyQrCode: qr,
        applyNote: "欢迎扫描二维码报名高诺集团“菁英种子”实习生计划（表现突出者有转正机会）",
      }));
    }
    flash("已填入岗位模板（若该企业资料已上传招募二维码会自动继承，也可单独上传岗位二维码）");
  };

  const startEditEnterpriseJob = (entUserId: string, j: ManagedEnterpriseJob) => {
    const p = j.payload;
    setJobEntUserId(entUserId);
    setEditingJobId(j.id);
    setJobForm({
      title: String(p.title || ""),
      programName: String(p.programName || ""),
      jobCategory: String(p.jobCategory || "品牌内容"),
      city: String(p.city || "长沙"),
      mode: String(p.mode || "线下"),
      duration: String(p.duration || "周期面议"),
      degree: String(p.degree || "不限"),
      salaryMin: String(p.salaryMin ?? "0"),
      salaryMax: String(p.salaryMax ?? "0"),
      returnOffer: Boolean(p.returnOffer),
      summary: String(p.summary || ""),
      responsibilities: Array.isArray(p.responsibilities) ? p.responsibilities.join("\n") : String(p.responsibilities || ""),
      requirements: Array.isArray(p.requirements) ? p.requirements.join("\n") : String(p.requirements || ""),
      contactEmail: String(p.contactEmail || ""),
      applyQrCode: String(p.applyQrCode || ""),
      applyUrl: String(p.applyUrl || ""),
      applyNote: String(p.applyNote || ""),
      directApprove: p.reviewStatus !== "pending",
      featured: Boolean(p.featured),
    });
    setSubView("job");
  };

  const submitEnterpriseJob = async () => {
    if (!jobEntUserId) return flash("请先选择归属企业");
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "provision-enterprise-job",
          enterpriseUserId: jobEntUserId,
          jobId: editingJobId || undefined,
          ...jobForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "代录岗位失败");
      loadAccounts();
      onReloadAdmin();
      flash(editingJobId ? `已更新岗位「${data.title}」并同步至线上！` : `已为「${data.company}」成功发布岗位「${data.title}」！`);
      setEditingJobId("");
      setJobForm((prev) => ({ ...prev, title: "", summary: "", responsibilities: "", requirements: "" }));
    } finally {
      setBusy(false);
    }
  };

  const resetStudentForm = () => {
    setStuEditingId("");
    setStuEmail("");
    setStuPassword(generateStrongPassword());
    setStuForm({
      name: "",
      school: "",
      major: "",
      grade: "2027届本科",
      targetRole: "",
      headline: "",
      skills: "",
      bio: "",
      awards: "",
      phone: "",
      contactEmail: "",
      avatarUrl: "",
      isStarPartner: false,
      starPartnerNote: "",
      discoverable: true,
      portraitTitle: "",
      portraitCategory: "官方共创",
      portraitRole: "",
      portraitDescription: "",
      portraitOutput: "",
    });
  };

  const startEditStudent = (stu: ManagedStudent) => {
    setStuEditingId(stu.userId);
    setStuEmail(stu.email);
    setStuForm({
      name: stu.name,
      school: stu.school,
      major: stu.major,
      grade: stu.grade,
      targetRole: stu.targetRole,
      headline: stu.headline,
      skills: stu.skills,
      bio: stu.bio,
      awards: stu.awards,
      phone: stu.phone,
      contactEmail: stu.contactEmail,
      avatarUrl: stu.rawAvatar || stu.avatarUrl,
      isStarPartner: stu.isStarPartner,
      starPartnerNote: stu.starPartnerNote,
      discoverable: stu.discoverable,
      portraitTitle: "",
      portraitCategory: "官方共创",
      portraitRole: "",
      portraitDescription: "",
      portraitOutput: "",
    });
    setSubView("student");
  };

  const submitStudent = async () => {
    if (!stuForm.name.trim() || !stuForm.school.trim()) {
      return flash("请填写学生必填项：姓名与就读高校");
    }
    if (!stuEditingId && (!stuEmail.trim() || !stuPassword.trim())) {
      return flash("请为该学生分配初始登录邮箱与密码");
    }
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "provision-student",
          userId: stuEditingId || undefined,
          email: stuEmail.trim(),
          password: stuPassword,
          ...stuForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "保存学生档案失败");
      loadAccounts();
      onReloadAdmin();
      if (!stuEditingId) {
        setDeliveryCard({
          role: "student",
          name: stuForm.name.trim(),
          email: data.email,
          password: stuPassword,
          note: "学生账号、个人主页与初始画像已创建就绪，可在合适时机复制以下凭证交给同学登录。",
        });
      }
      flash(stuEditingId ? `已更新学生「${stuForm.name}」的档案！` : `学生「${stuForm.name}」账号与档案已成功录入！`);
      resetStudentForm();
      setSubView("directory");
    } finally {
      setBusy(false);
    }
  };

  const openCredentialModal = (item: { userId: string; role: "enterprise" | "student"; name: string; email: string }) => {
    setCredTarget(item);
    setNewEmail(item.email);
    setNewPassword("");
    setShowModalPwd(true);
    setRevokeSessions(false);
  };

  const submitCredentialUpdate = async () => {
    if (!credTarget) return;
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "update-credentials",
          userId: credTarget.userId,
          newEmail: newEmail.trim(),
          newPassword,
          revokeSessions,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "更新邮箱或密码失败");
      setDeliveryCard({
        role: credTarget.role,
        name: credTarget.name,
        email: data.email,
        password: newPassword || undefined,
        note: `已成功更新${data.changedParts?.includes("email") ? "登录邮箱" : ""}${data.changedParts?.length === 2 ? "与" : ""}${data.changedParts?.includes("password") ? "登录密码" : ""}（同时已自动解除该账号的登录尝试锁定）。`,
      });
      setCredTarget(null);
      loadAccounts();
      onReloadAdmin();
      flash("账号邮箱 / 密码已更新生效！");
    } finally {
      setBusy(false);
    }
  };

  const copyDeliveryText = async (card: DeliveryCard) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://star-plan.com";
    const loginUrl = card.role === "enterprise" ? `${origin}/auth/enterprise` : `${origin}/auth/student`;
    const text = [
      `【星光计划 Star Plan · ${card.role === "enterprise" ? "合作企业工作台" : "学生成长空间"}专属账号凭证】`,
      `${card.role === "enterprise" ? "企业名称" : "同学姓名"}：${card.name}`,
      `登录入口：${loginUrl}`,
      `登录邮箱：${card.email}`,
      ...(card.password ? [`登录密码：${card.password}`] : ["登录密码：（保持您原有密码或已按需更新）"]),
      `说明：平台已为您预置好初始资料，登录后即可直接查看与管理；如需更换绑定邮箱或重置密码，可随时联系星光计划技术团队协助办理。`,
    ].join("\n");
    await navigator.clipboard?.writeText(text).catch(() => {});
    flash("已复制完整账号交付函至剪贴板！");
  };

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const entRows =
      roleFilter === "student"
        ? []
        : enterprises
            .filter((e) => !q || `${e.name}${e.email}${e.industry}${e.city}${e.slogan}`.toLowerCase().includes(q))
            .map((e) => ({ kind: "enterprise" as const, ent: e }));
    const stuRows =
      roleFilter === "enterprise"
        ? []
        : students
            .filter((s) => !q || `${s.name}${s.email}${s.school}${s.major}${s.grade}`.toLowerCase().includes(q))
            .map((s) => ({ kind: "student" as const, stu: s }));
    return [...entRows, ...stuRows];
  }, [enterprises, students, roleFilter, search]);

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {/* Top Action Sub-Navigation */}
      <div className="v3-surface-card" style={{ padding: "14px 18px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button
            type="button"
            className={`v3-btn ${subView === "directory" ? "v3-btn-primary" : "v3-btn-secondary"}`}
            onClick={() => setSubView("directory")}
          >
            全站账号总表 · 改邮箱/密码/资料（{enterprises.length + students.length}）
          </button>
          <button
            type="button"
            className={`v3-btn ${subView === "enterprise" ? "v3-btn-primary" : "v3-btn-secondary"}`}
            onClick={() => {
              resetEnterpriseForm();
              setSubView("enterprise");
            }}
          >
            ＋ 代开企业账号 & 录入企业信息
          </button>
          <button
            type="button"
            className={`v3-btn ${subView === "job" ? "v3-btn-primary" : "v3-btn-secondary"}`}
            onClick={() => {
              setEditingJobId("");
              setSubView("job");
            }}
          >
            ＋ 代企业发布 / 编辑实习岗位
          </button>
          <button
            type="button"
            className={`v3-btn ${subView === "student" ? "v3-btn-primary" : "v3-btn-secondary"}`}
            onClick={() => {
              resetStudentForm();
              setSubView("student");
            }}
          >
            ＋ 代开学生账号 & 录入档案
          </button>
        </div>
        <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={loadAccounts}>
          {loading ? "读取中…" : "刷新账号库"}
        </button>
      </div>

      {/* Credential Delivery Banner */}
      {deliveryCard && (
        <section className="v3-surface-card" style={{ background: "linear-gradient(135deg, #effaf5 0%, #f7fbe9 100%)", borderColor: "#78d29d" }}>
          <div className="v3-card-head">
            <div>
              <h3 style={{ color: "#0b4635" }}>✦ 账号凭证交付卡（{deliveryCard.role === "enterprise" ? "企业端" : "学生端"}：{deliveryCard.name}）</h3>
              <p style={{ color: "#2d6051" }}>{deliveryCard.note}</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => copyDeliveryText(deliveryCard)}>
                复制完整账号交付函
              </button>
              {deliveryCard.role === "enterprise" && (
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setSubView("job")}>
                  继续为该企业录入实习岗位 →
                </button>
              )}
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setDeliveryCard(null)}>
                收起
              </button>
            </div>
          </div>
          <div className="v3-resume-kv" style={{ background: "#ffffff" }}>
            <div>
              <small>登录入口</small>
              <strong>{typeof window !== "undefined" ? `${window.location.origin}/auth/${deliveryCard.role}` : `https://star-plan.com/auth/${deliveryCard.role}`}</strong>
            </div>
            <div>
              <small>当前登录邮箱</small>
              <strong>{deliveryCard.email}</strong>
            </div>
            {deliveryCard.password && (
              <div>
                <small>最新明文密码（请妥善留存用于交付）</small>
                <strong style={{ fontFamily: "monospace", color: "#0a6b4e" }}>{deliveryCard.password}</strong>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== SUB-VIEW 1: DIRECTORY & CREDENTIAL MANAGEMENT ==================== */}
      {subView === "directory" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h2>企业与学生账号总控目录（最高技术端独有）</h2>
              <p>随时为任何已录入或自主注册的企业、学生修改登录邮箱地址、重置忘记的密码、代为编辑主页资料或代发实习岗位。</p>
            </div>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索企业名、学生姓名、登录邮箱、学校或行业…"
              style={{ height: "36px", padding: "0 12px", borderRadius: "8px", border: "1px solid #c6d5d9", minWidth: "260px" }}
            />
          </div>

          <div className="v3-pill-row">
            <button type="button" className={`v3-pill ${roleFilter === "all" ? "is-active" : ""}`} onClick={() => setRoleFilter("all")}>
              全部账号 ({enterprises.length + students.length})
            </button>
            <button type="button" className={`v3-pill ${roleFilter === "enterprise" ? "is-active" : ""}`} onClick={() => setRoleFilter("enterprise")}>
              合作企业账号 ({enterprises.length})
            </button>
            <button type="button" className={`v3-pill ${roleFilter === "student" ? "is-active" : ""}`} onClick={() => setRoleFilter("student")}>
              学生账号 ({students.length})
            </button>
          </div>

          <div className="v3-table-wrap">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>身份与名称</th>
                  <th>当前登录邮箱</th>
                  <th>资料摘要与业务状态</th>
                  <th>账号密码与代维护操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.map((item) => {
                  if (item.kind === "enterprise") {
                    const e = item.ent;
                    return (
                      <tr key={e.userId}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <SafeAvatarImg kind="enterprise" src={e.logoUrl} seed={e.name} alt={e.name} style={{ width: "36px", height: "36px", borderRadius: "8px", objectFit: "contain", background: "#fff", border: "1px solid #dde8ea" }} />
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                <strong>{e.name}</strong>
                                <span className="v3-badge v3-badge-neutral">企业</span>
                                {e.verificationStatus === "verified" ? (
                                  <span className="v3-badge v3-badge-official">✦ 已认证</span>
                                ) : (
                                  <span className="v3-badge v3-badge-warn">待审</span>
                                )}
                              </div>
                              {e.slogan && <small style={{ color: "#007a8c", display: "block" }}>“{e.slogan}”</small>}
                            </div>
                          </div>
                        </td>
                        <td><code>{e.email}</code></td>
                        <td>
                          <div style={{ fontSize: "12.5px", color: "#35535e" }}>
                            {[e.industry || "未填行业", e.city, `在管岗位 ${e.jobCount} 个`, e.recruitQrCode ? "含招募二维码" : ""].filter(Boolean).join(" · ")}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="v3-btn v3-btn-primary v3-btn-sm"
                              onClick={() => openCredentialModal({ userId: e.userId, role: "enterprise", name: e.name, email: e.email })}
                            >
                              改邮箱 / 重置密码
                            </button>
                            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => startEditEnterprise(e)}>
                              编辑企业资料
                            </button>
                            <button
                              type="button"
                              className="v3-btn v3-btn-secondary v3-btn-sm"
                              onClick={() => {
                                setJobEntUserId(e.userId);
                                setEditingJobId("");
                                setSubView("job");
                              }}
                            >
                              代发/管岗位 ({e.jobCount})
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                  const s = item.stu;
                  return (
                    <tr key={s.userId}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <SafeAvatarImg kind="student" src={s.avatarUrl} seed={s.name} alt={s.name} style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover" }} />
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                              <strong>{s.name}</strong>
                              <span className="v3-badge v3-badge-neutral">学生</span>
                              {s.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td><code>{s.email}</code></td>
                      <td>
                        <div style={{ fontSize: "12.5px", color: "#35535e" }}>
                          {[s.school || "未填学校", s.major, s.grade, `官方画像 ${s.certifiedCount} 项`].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="v3-btn v3-btn-primary v3-btn-sm"
                            onClick={() => openCredentialModal({ userId: s.userId, role: "student", name: s.name, email: s.email })}
                          >
                            改邮箱 / 重置密码
                          </button>
                          <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => startEditStudent(s)}>
                            编辑学生档案
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && filteredDirectory.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: "center", padding: "28px", color: "#738b94" }}>
                      未找到匹配的账号记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== SUB-VIEW 2: PROVISION OR EDIT ENTERPRISE ==================== */}
      {subView === "enterprise" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h2>{entEditingId ? `编辑合作企业资料：${entForm.name}` : "代开合作企业账号 & 录入企业品牌资料"}</h2>
              <p>先为合作企业分配登录邮箱与初始密码并录入企业信息；后续可随时在账号总表中修改邮箱或密码再交付企业使用。</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {!entEditingId && (
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={fillGaoluoEnterpriseDraft}>
                  ✦ 一键填入「高诺集团」文档文本草稿
                </button>
              )}
              <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setSubView("directory")}>
                返回列表
              </button>
              <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={submitEnterprise}>
                {busy ? "正在保存…" : entEditingId ? "保存企业资料更新" : "创建企业账号并保存资料"}
              </button>
            </div>
          </div>

          {/* 1. Account Credentials Allocation */}
          {!entEditingId ? (
            <div style={{ padding: "16px 18px", borderRadius: "10px", background: "#f4faf8", border: "1px solid #bfe3d5", display: "grid", gap: "12px" }}>
              <strong style={{ fontSize: "14px", color: "#0e3d33" }}>第一步：分配企业初始登录邮箱与密码（创建后可随时在后台修改）</strong>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px", alignItems: "end" }}>
                <label className="v3-field">
                  <span>分配企业登录邮箱 *</span>
                  <input
                    type="email"
                    value={entEmail}
                    onChange={(e) => setEntEmail(e.target.value)}
                    placeholder="例如：gaoluo@star-plan.com 或企业 HR 邮箱"
                  />
                </label>
                <div className="v3-field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>分配初始密码 *（8-20 位字母+数字+符号）</span>
                    <button type="button" className="v3-link-btn" style={{ fontSize: "12px", color: "#007a8c" }} onClick={() => setEntPassword(generateStrongPassword())}>
                      🎲 随机生成强密码
                    </button>
                  </div>
                  <div className="auth-password">
                    <input
                      type={showEntPwd ? "text" : "password"}
                      value={entPassword}
                      onChange={(e) => setEntPassword(e.target.value)}
                      placeholder="8-20 位英文、数字与符号"
                    />
                    <button type="button" onClick={() => setShowEntPwd((v) => !v)}>{showEntPwd ? "隐藏" : "显示"}</button>
                  </div>
                </div>
              </div>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#15463b", fontWeight: 600 }}>
                <input type="checkbox" checked={entAutoVerify} onChange={(e) => setEntAutoVerify(e.target.checked)} style={{ width: "16px", height: "16px" }} />
                <span>直接授予「✦ 星光计划已认证企业」资质（免审开启职位发布与查看人才库权限）</span>
              </label>
            </div>
          ) : (
            <div style={{ padding: "12px 16px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "13px", color: "#22404d" }}>
                当前绑定登录邮箱：<strong>{entEmail}</strong>
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
                  <input type="checkbox" checked={entAutoVerify} onChange={(e) => setEntAutoVerify(e.target.checked)} />
                  <span>保持「已认证企业」状态</span>
                </label>
                <button
                  type="button"
                  className="v3-btn v3-btn-secondary v3-btn-sm"
                  onClick={() => openCredentialModal({ userId: entEditingId, role: "enterprise", name: entForm.name, email: entEmail })}
                >
                  修改该企业登录邮箱 / 密码
                </button>
              </div>
            </div>
          )}

          {/* 2. Required Core Fields */}
          <div style={{ display: "grid", gap: "12px" }}>
            <strong style={{ fontSize: "14px", color: "#18303a" }}>第二步：企业必填核心信息（共 4 项）</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              <label className="v3-field">
                <span>企业名称 *</span>
                <input value={entForm.name} onChange={(e) => setEntForm((f) => ({ ...f, name: e.target.value }))} placeholder="如：高诺集团 / 高诺产业集团" />
              </label>
              <label className="v3-field">
                <span>所属行业 *</span>
                <select value={entForm.industry} onChange={(e) => setEntForm((f) => ({ ...f, industry: e.target.value }))}>
                  {INDUSTRY_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </label>
              <label className="v3-field">
                <span>所在城市 / 区域 *</span>
                <input value={entForm.city} onChange={(e) => setEntForm((f) => ({ ...f, city: e.target.value }))} placeholder="如：长沙市岳麓区" />
              </label>
            </div>
            <label className="v3-field">
              <span>企业简介 *（不少于 15 字）</span>
              <textarea rows={4} value={entForm.intro} onChange={(e) => setEntForm((f) => ({ ...f, intro: e.target.value }))} placeholder="填写企业定位、核心业务与人才理念…" />
            </label>
          </div>

          {/* 3. Optional Brand & Recruitment Enrichment */}
          <div style={{ display: "grid", gap: "14px", paddingTop: "10px", borderTop: "1px solid #e6eff1" }}>
            <strong style={{ fontSize: "14px", color: "#18303a" }}>第三步：选填品牌亮点、Logo 与招募二维码（不填不影响保存，填写后在企业主页精美呈现）</strong>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "#f8fbfc", border: "1px solid #d7e5e8", display: "grid", gap: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#18303a" }}>企业品牌 Logo（选填：上传自定义 Logo 或点选内置徽标）</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                  <SafeAvatarImg kind="enterprise" src={entForm.logo} seed={entForm.name || "企业"} alt="Logo预览" style={{ width: "56px", height: "56px", borderRadius: "12px", objectFit: "contain", background: "#fff", border: "1px solid #d5e3e6", padding: "3px" }} />
                  <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                    上传自定义 Logo 图片
                    <input
                      hidden
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = await uploadMedia(f, "avatar");
                        if (r?.url) setEntForm((prev) => ({ ...prev, logo: r.url || "" }));
                      }}
                    />
                  </label>
                </div>
                <TechAvatarPicker kind="enterprise" compact value={entForm.logo} onSelect={(url) => setEntForm((prev) => ({ ...prev, logo: url }))} />
              </div>

              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #c6e6da", display: "grid", gap: "8px", alignContent: "start" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#124237" }}>企业通用招募 / 报名二维码（选填：适配宣传单扫码报名企业）</span>
                <p style={{ margin: 0, fontSize: "12px", color: "#3f675d", lineHeight: 1.55 }}>
                  上传后将展示在企业公开主页；为该企业代发无邮箱岗位时也会自动继承此报名二维码。
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", marginTop: "4px" }}>
                  <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                    上传招募二维码 PNG/JPG
                    <input
                      hidden
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = await uploadMedia(f, "media");
                        if (r?.url) setEntForm((prev) => ({ ...prev, recruitQrCode: r.url || "" }));
                      }}
                    />
                  </label>
                  {entForm.recruitQrCode && (
                    <>
                      <img src={entForm.recruitQrCode} alt="招募二维码" style={{ width: "68px", height: "68px", objectFit: "contain", background: "#fff", borderRadius: "8px", padding: "4px", border: "1px solid #cbe3da" }} />
                      <button type="button" className="danger-text-btn" onClick={() => setEntForm((prev) => ({ ...prev, recruitQrCode: "" }))}>移除二维码</button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              <label className="v3-field">
                <span>一句话品牌 / 招募 Slogan（选填）</span>
                <input value={entForm.slogan} onChange={(e) => setEntForm((f) => ({ ...f, slogan: e.target.value }))} placeholder="如：土地更深广，种子好成长" />
              </label>
              <label className="v3-field">
                <span>创立年份（选填）</span>
                <input value={entForm.foundedYear} onChange={(e) => setEntForm((f) => ({ ...f, foundedYear: e.target.value }))} placeholder="如：2020" />
              </label>
              <label className="v3-field">
                <span>企业规模（选填）</span>
                <select value={entForm.companySize} onChange={(e) => setEntForm((f) => ({ ...f, companySize: e.target.value }))}>
                  <option value="">暂不填写</option>
                  <option>1-49人</option>
                  <option>50-199人</option>
                  <option>200-499人</option>
                  <option>500-999人</option>
                  <option>1000人以上</option>
                </select>
              </label>
              <label className="v3-field">
                <span>企业官网（选填）</span>
                <input value={entForm.website} onChange={(e) => setEntForm((f) => ({ ...f, website: e.target.value }))} placeholder="https://" />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <label className="v3-field">
                <span>核心业务板块（选填，用顿号分隔）</span>
                <input value={entForm.businessSegments} onChange={(e) => setEntForm((f) => ({ ...f, businessSegments: e.target.value }))} placeholder="如：再生铜精深加工、产业装备研发制造、供应链金融" />
              </label>
              <label className="v3-field">
                <span>详细办公地址（选填）</span>
                <input value={entForm.address} onChange={(e) => setEntForm((f) => ({ ...f, address: e.target.value }))} placeholder="如：长沙市岳麓区…" />
              </label>
            </div>

            <label className="v3-field">
              <span>企业荣誉与资质亮点（选填，用顿号分隔）</span>
              <textarea rows={2} value={entForm.honors} onChange={(e) => setEntForm((f) => ({ ...f, honors: e.target.value }))} placeholder="如：2025湖南企业百强（第87位）、湖南制造业企业百强（第43位）、湖南省绿色工厂" />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
              <label className="v3-field">
                <span>内部对接联系人（选填，不公开）</span>
                <input value={entForm.contactName} onChange={(e) => setEntForm((f) => ({ ...f, contactName: e.target.value }))} />
              </label>
              <label className="v3-field">
                <span>内部联系电话（选填，不公开）</span>
                <input value={entForm.contactPhone} onChange={(e) => setEntForm((f) => ({ ...f, contactPhone: e.target.value }))} />
              </label>
              <label className="v3-field">
                <span>内部联系邮箱（选填，不公开）</span>
                <input value={entForm.contactEmail} onChange={(e) => setEntForm((f) => ({ ...f, contactEmail: e.target.value }))} />
              </label>
              <label className="v3-field">
                <span>统一社会信用代码（选填，不公开）</span>
                <input value={entForm.creditCode} onChange={(e) => setEntForm((f) => ({ ...f, creditCode: e.target.value }))} placeholder="18位代码（选填）" />
              </label>
            </div>
          </div>
        </section>
      )}

      {/* ==================== SUB-VIEW 3: PROXY PUBLISH / EDIT ENTERPRISE INTERNSHIP JOB ==================== */}
      {subView === "job" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h2>{editingJobId ? "编辑企业实习岗位" : "代合作企业录入并上架实习岗位"}</h2>
              <p>岗位将直接归属在所选企业的账号名下：不仅即刻在官网与学生端公开展示，企业后续登录其工作台也能自主查看与管理。</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => fillGaoluoJobPreset("promo")}>
                ✦ 填入高诺岗位①：宣传推广
              </button>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => fillGaoluoJobPreset("digital")}>
                ✦ 填入高诺岗位②：数字化与AI职能
              </button>
              <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={submitEnterpriseJob}>
                {busy ? "正在发布…" : editingJobId ? "保存岗位修改" : "直接发布上架该岗位"}
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
            <label className="v3-field">
              <span>选择归属合作企业 *</span>
              <select
                value={jobEntUserId}
                onChange={(e) => {
                  const uid = e.target.value;
                  setJobEntUserId(uid);
                  const found = enterprises.find((x) => x.userId === uid);
                  if (found) {
                    setJobForm((prev) => ({
                      ...prev,
                      city: found.city || prev.city,
                      applyQrCode: found.recruitQrCode || prev.applyQrCode,
                    }));
                  }
                }}
              >
                {enterprises.map((e) => (
                  <option key={e.userId} value={e.userId}>
                    {e.name}（{e.email}）
                  </option>
                ))}
              </select>
            </label>
            <label className="v3-field">
              <span>实习岗位名称 *</span>
              <input value={jobForm.title} onChange={(e) => setJobForm((f) => ({ ...f, title: e.target.value }))} placeholder="如：宣传推广实习生 / 数字化与AI职能实习生" />
            </label>
            <label className="v3-field">
              <span>专项培养计划名称（选填）</span>
              <input value={jobForm.programName} onChange={(e) => setJobForm((f) => ({ ...f, programName: e.target.value }))} placeholder="如：“菁英种子”计划" />
            </label>
            <label className="v3-field">
              <span>岗位类别 *</span>
              <select value={jobForm.jobCategory} onChange={(e) => setJobForm((f) => ({ ...f, jobCategory: e.target.value }))}>
                {JOB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", alignItems: "end" }}>
            <label className="v3-field">
              <span>工作地点 *</span>
              <input value={jobForm.city} onChange={(e) => setJobForm((f) => ({ ...f, city: e.target.value }))} placeholder="如：长沙市岳麓区" />
            </label>
            <label className="v3-field">
              <span>工作方式</span>
              <select value={jobForm.mode} onChange={(e) => setJobForm((f) => ({ ...f, mode: e.target.value }))}>
                <option>线下</option>
                <option>混合办公</option>
                <option>线上</option>
              </select>
            </label>
            <label className="v3-field">
              <span>实习周期（选填）</span>
              <input value={jobForm.duration} onChange={(e) => setJobForm((f) => ({ ...f, duration: e.target.value }))} placeholder="如：周期面议 / 3个月" />
            </label>
            <label className="v3-field">
              <span>日薪下限–上限（选填，0=面议）</span>
              <div style={{ display: "flex", gap: "6px" }}>
                <input type="number" min={0} max={500} value={jobForm.salaryMin} onChange={(e) => setJobForm((f) => ({ ...f, salaryMin: e.target.value }))} />
                <input type="number" min={0} max={500} value={jobForm.salaryMax} onChange={(e) => setJobForm((f) => ({ ...f, salaryMax: e.target.value }))} />
              </div>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", height: "36px", fontSize: "13px", fontWeight: 600, color: "#15463b" }}>
              <input type="checkbox" checked={jobForm.returnOffer} onChange={(e) => setJobForm((f) => ({ ...f, returnOffer: e.target.checked }))} />
              <span>表现突出有转正机会</span>
            </label>
          </div>

          <label className="v3-field">
            <span>岗位一句话导读摘要 *</span>
            <textarea rows={2} value={jobForm.summary} onChange={(e) => setJobForm((f) => ({ ...f, summary: e.target.value }))} placeholder="概述岗位核心工作与成长价值…" />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
            <label className="v3-field">
              <span>岗位职责与工作内容（每行一条，与右侧要求合计至少 2 条）*</span>
              <textarea rows={4} value={jobForm.responsibilities} onChange={(e) => setJobForm((f) => ({ ...f, responsibilities: e.target.value }))} placeholder="每行填写一条核心职责…" />
            </label>
            <label className="v3-field">
              <span>任职与能力要求（每行一条，选填）</span>
              <textarea rows={4} value={jobForm.requirements} onChange={(e) => setJobForm((f) => ({ ...f, requirements: e.target.value }))} placeholder="每行填写一条能力要求…" />
            </label>
          </div>

          {/* 3-Choose-1 Application Channel */}
          <div style={{ padding: "14px 16px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #c6e6da", display: "grid", gap: "12px" }}>
            <strong style={{ fontSize: "13.5px", color: "#0e3d33" }}>投递通道配置（HR 邮箱 / 扫码报名二维码 / 网申链接 三者至少填写一项，支持组合）</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
              <label className="v3-field">
                <span>通道一：HR 接收邮箱（选填）</span>
                <input type="email" value={jobForm.contactEmail} onChange={(e) => setJobForm((f) => ({ ...f, contactEmail: e.target.value }))} placeholder="hr@company.com（仅扫码报名可留空）" />
              </label>
              <label className="v3-field">
                <span>通道二：网申 / 问卷链接（选填）</span>
                <input type="url" value={jobForm.applyUrl} onChange={(e) => setJobForm((f) => ({ ...f, applyUrl: e.target.value }))} placeholder="https://" />
              </label>
              <label className="v3-field">
                <span>扫码或投递补充说明（选填）</span>
                <input value={jobForm.applyNote} onChange={(e) => setJobForm((f) => ({ ...f, applyNote: e.target.value }))} placeholder="如：欢迎扫码报名“菁英种子”实习计划" />
              </label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                通道三：上传报名二维码图片
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = await uploadMedia(f, "media");
                    if (r?.url) setJobForm((prev) => ({ ...prev, applyQrCode: r.url || "" }));
                  }}
                />
              </label>
              {selectedJobEnterprise?.recruitQrCode && jobForm.applyQrCode !== selectedJobEnterprise.recruitQrCode && (
                <button
                  type="button"
                  className="v3-btn v3-btn-secondary v3-btn-sm"
                  onClick={() => setJobForm((prev) => ({ ...prev, applyQrCode: selectedJobEnterprise.recruitQrCode }))}
                >
                  引用该企业资料中的招募二维码
                </button>
              )}
              {(jobForm.applyQrCode || selectedJobEnterprise?.recruitQrCode) && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <img
                    src={jobForm.applyQrCode || selectedJobEnterprise?.recruitQrCode}
                    alt="二维码预览"
                    style={{ width: "56px", height: "56px", objectFit: "contain", background: "#fff", borderRadius: "6px", padding: "3px", border: "1px solid #cbe3da" }}
                  />
                  <small style={{ color: "#2d6051" }}>
                    {jobForm.applyQrCode ? "✓ 已配置岗位报名二维码" : "✓ 将自动继承企业通用招募二维码"}
                  </small>
                </div>
              )}
            </div>
          </div>

          {selectedJobEnterprise && selectedJobEnterprise.jobs.length > 0 && (
            <div style={{ display: "grid", gap: "8px", paddingTop: "8px", borderTop: "1px solid #e6eff1" }}>
              <strong style={{ fontSize: "13.5px", color: "#18303a" }}>「{selectedJobEnterprise.name}」名下已有岗位（点击可载入修改）：</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {selectedJobEnterprise.jobs.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    className="v3-btn v3-btn-secondary v3-btn-sm"
                    onClick={() => startEditEnterpriseJob(selectedJobEnterprise.userId, j)}
                  >
                    编辑：{String(j.payload.title || "未命名岗位")}（{String(j.payload.status || "已发布")}）
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== SUB-VIEW 4: PROVISION OR EDIT STUDENT ==================== */}
      {subView === "student" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h2>{stuEditingId ? `编辑学生个人档案：${stuForm.name}` : "代开学生账号 & 录入在线简历与认证画像"}</h2>
              <p>为优秀学员预先分配登录邮箱密码并录入院校专业、技能、科技头像与官方认证项目画像，后续可随时改绑邮箱或密码。</p>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setSubView("directory")}>
                返回列表
              </button>
              <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={submitStudent}>
                {busy ? "正在保存…" : stuEditingId ? "保存学生档案更新" : "创建学生账号并保存档案"}
              </button>
            </div>
          </div>

          {!stuEditingId && (
            <div style={{ padding: "16px 18px", borderRadius: "10px", background: "#f4faf8", border: "1px solid #bfe3d5", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px", alignItems: "end" }}>
              <label className="v3-field">
                <span>分配学生登录邮箱 *</span>
                <input type="email" value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} placeholder="例如：student.name@star-plan.com" />
              </label>
              <div className="v3-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>分配初始密码 *</span>
                  <button type="button" className="v3-link-btn" style={{ fontSize: "12px", color: "#007a8c" }} onClick={() => setStuPassword(generateStrongPassword())}>
                    🎲 随机生成强密码
                  </button>
                </div>
                <div className="auth-password">
                  <input type={showStuPwd ? "text" : "password"} value={stuPassword} onChange={(e) => setStuPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowStuPwd((v) => !v)}>{showStuPwd ? "隐藏" : "显示"}</button>
                </div>
              </div>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
            <label className="v3-field">
              <span>学生姓名 *</span>
              <input value={stuForm.name} onChange={(e) => setStuForm((f) => ({ ...f, name: e.target.value }))} placeholder="真实姓名" />
            </label>
            <label className="v3-field">
              <span>就读高校 *</span>
              <input value={stuForm.school} onChange={(e) => setStuForm((f) => ({ ...f, school: e.target.value }))} placeholder="如：中南大学 / 湖南大学" />
            </label>
            <label className="v3-field">
              <span>院系与专业（选填）</span>
              <input value={stuForm.major} onChange={(e) => setStuForm((f) => ({ ...f, major: e.target.value }))} placeholder="如：计算机科学与技术" />
            </label>
            <label className="v3-field">
              <span>年级 / 毕业届别（选填）</span>
              <input value={stuForm.grade} onChange={(e) => setStuForm((f) => ({ ...f, grade: e.target.value }))} placeholder="如：2027届本科" />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
            <label className="v3-field">
              <span>个人定位 / 求职方向（选填）</span>
              <input value={stuForm.headline} onChange={(e) => setStuForm((f) => ({ ...f, headline: e.target.value }))} placeholder="如：关注 AI 产品策划与商业共创实践" />
            </label>
            <label className="v3-field">
              <span>技能标签（选填，用逗号或顿号分隔）</span>
              <input value={stuForm.skills} onChange={(e) => setStuForm((f) => ({ ...f, skills: e.target.value }))} placeholder="如：产品需求分析、Python、Figma、新媒体运营" />
            </label>
            <label className="v3-field">
              <span>公开联系邮箱（选填，默认同登录邮箱）</span>
              <input value={stuForm.contactEmail} onChange={(e) => setStuForm((f) => ({ ...f, contactEmail: e.target.value }))} placeholder="留空则默认使用登录邮箱" />
            </label>
          </div>

          <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600, color: "#18303a" }}>
              <input type="checkbox" checked={stuForm.isStarPartner} onChange={(e) => setStuForm((f) => ({ ...f, isStarPartner: e.target.checked }))} />
              <span>点亮「✦ 星光伙伴」官方荣誉身份标识</span>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600, color: "#18303a" }}>
              <input type="checkbox" checked={stuForm.discoverable} onChange={(e) => setStuForm((f) => ({ ...f, discoverable: e.target.checked }))} />
              <span>允许认证企业在青年人才库中检索发现</span>
            </label>
          </div>

          <TechAvatarPicker kind="student" compact value={stuForm.avatarUrl} onSelect={(url) => setStuForm((f) => ({ ...f, avatarUrl: url }))} />

          <div style={{ padding: "14px 16px", borderRadius: "10px", background: "#f7fafb", border: "1px solid #d7e5e8", display: "grid", gap: "10px" }}>
            <strong style={{ fontSize: "13.5px", color: "#18303a" }}>同步追加一项「✦ 星光计划官方认证」五要素项目画像（选填）</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
              <label className="v3-field">
                <span>项目 / 共创营名称</span>
                <input value={stuForm.portraitTitle} onChange={(e) => setStuForm((f) => ({ ...f, portraitTitle: e.target.value }))} placeholder="留空则本次不新增画像" />
              </label>
              <label className="v3-field">
                <span>担任角色</span>
                <input value={stuForm.portraitRole} onChange={(e) => setStuForm((f) => ({ ...f, portraitRole: e.target.value }))} placeholder="如：小组负责人 / 核心主策" />
              </label>
              <label className="v3-field">
                <span>量化成果产出</span>
                <input value={stuForm.portraitOutput} onChange={(e) => setStuForm((f) => ({ ...f, portraitOutput: e.target.value }))} placeholder="如：获导师组 A+ 评级，输出完整路演方案" />
              </label>
            </div>
          </div>
        </section>
      )}

      {/* ==================== MODAL: CHANGE EMAIL & RESET PASSWORD ==================== */}
      <Dialog
        open={Boolean(credTarget)}
        title={credTarget ? `账号邮箱与密码管理：${credTarget.name}` : "修改邮箱与密码"}
        description="支持单独修改登录邮箱、单独重置登录密码，或两者同时更新（保存后立即生效）。"
        onClose={() => setCredTarget(null)}
        footer={
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", width: "100%" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setCredTarget(null)}>
              取消
            </button>
            <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={submitCredentialUpdate}>
              {busy ? "正在更新…" : "确认保存邮箱 / 密码变更"}
            </button>
          </div>
        }
      >
        {credTarget && (
          <div style={{ display: "grid", gap: "14px" }}>
            <label className="v3-field">
              <span>登录邮箱地址（可直接修改更换绑定邮箱）</span>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="输入新的登录邮箱地址"
              />
            </label>
            <div className="v3-field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>重置新登录密码（如不改密码可留空；8-20 位字母+数字+符号）</span>
                <button type="button" className="v3-link-btn" style={{ fontSize: "12px", color: "#007a8c" }} onClick={() => setNewPassword(generateStrongPassword())}>
                  🎲 一键生成新密码
                </button>
              </div>
              <div className="auth-password">
                <input
                  type={showModalPwd ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="留空则保持原密码不变"
                />
                <button type="button" onClick={() => setShowModalPwd((v) => !v)}>{showModalPwd ? "隐藏" : "显示"}</button>
              </div>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#385561" }}>
              <input type="checkbox" checked={revokeSessions} onChange={(e) => setRevokeSessions(e.target.checked)} />
              <span>同时强制下线该账号当前已登录的所有浏览器旧会话</span>
            </label>
          </div>
        )}
      </Dialog>
    </div>
  );
}

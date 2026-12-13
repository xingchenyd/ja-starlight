/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import BrandLogo from "../components/BrandLogo";
import WorkspaceMenu from "../components/ui/WorkspaceMenu";
import WeChatArticleEditor, { estimateReadingTime } from "../components/WeChatArticleEditor";
import RegistrationFormEditor from "../components/RegistrationForm";
import ChallengeEditor from "../components/ChallengeEditor";
import PublicRichContent from "../components/PublicRichContent";
import { PageTransition, runViewTransition, type TransitionDirection } from "../components/motion";
import { SidePanel, ToastProvider, useToast } from "../components/ui";
import type { RegistrationField, RichBlock } from "../data";
import { defaultRegistrationFields, answerLabel, answerText } from "../../lib/services/registration-form";
import { normalizeChallenge } from "../../lib/challenges/model";
import { scopedFetch } from "../../lib/campus/client";
import { jaConsoleLocation, jaConsolePath, normalizeJATab } from "../../lib/ui/ja-routes";
import { normalizeReviewTab, reviewConsoleLocation, reviewConsolePath } from "../../lib/ui/review-routes";
import AnalyticsDashboardPanel from "./AnalyticsDashboardPanel";
import OperationsAndPortraitPanel from "./OperationsAndPortraitPanel";
import TechAccountProvisionPanel from "./TechAccountProvisionPanel";
import TechEcosystemOpsPanel from "./TechEcosystemOpsPanel";

type RecordItem = {
  id: string;
  ownerId?: string;
  kind: string;
  payload: Record<string, unknown>;
  version: number;
  updatedAt: string;
};

type Organization = {
  id: string;
  ownerId: string;
  name: string;
  creditCode: string;
  avatarUrl?: string;
  verificationStatus: string;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  profile?: Record<string, unknown> | null;
};

type Registration = {
  id: string;
  activityId: string;
  activityTitle: string;
  studentOwnerId?: string;
  publisherOwnerId?: string;
  answers: Record<string, string>;
  formFields?: RegistrationField[];
  status: string;
  attendanceStatus?: string;
  createdAt: string;
  reviewNote?: string;
};

type AuditLog = {
  id: number;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
};

type KeyRecord = {
  id: string;
  label: string;
  key_prefix: string;
  status: string;
  credential_role?: string;
  last_used_at?: string | null;
  created_at: string;
  revoked_at?: string | null;
};

type UserAccountRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  isStarPartner?: number | boolean;
  createdAt: string;
};

const contentCategories = ["职业探索", "技能成长", "简历面试", "活动分享", "企业曝光", "公益实践"];
const campCategories = ["训练营", "共创营", "企业命题", "主题工作坊", "企业参访", "创新竞赛", "商业实践"];

export default function JAConsole({
  operator,
  initialTab = "dashboard",
  portalMode = "tech",
}: {
  operator: string;
  initialTab?: string;
  portalMode?: "tech" | "review";
}) {
  return (
    <ToastProvider>
      <GovernanceConsoleInner operator={operator} initialTab={initialTab} portalMode={portalMode} />
    </ToastProvider>
  );
}

function GovernanceConsoleInner({
  operator,
  initialTab,
  portalMode,
}: {
  operator: string;
  initialTab: string;
  portalMode: "tech" | "review";
}) {
  const isTechPortal = portalMode === "tech";
  const { show } = useToast();
  const flash = useCallback(
    (msg: string) => show(msg, /失败|错误|无权|必填|请填写/.test(msg) ? "error" : "success"),
    [show],
  );

  const normalizeTab = useCallback(
    (t: string) => (isTechPortal ? normalizeJATab(t) : normalizeReviewTab(t)),
    [isTechPortal],
  );
  const pathForTab = useCallback(
    (t: string) => (isTechPortal ? jaConsolePath(t) : reviewConsolePath(t)),
    [isTechPortal],
  );

  const [tab, setTab] = useState<string>(() => normalizeTab(initialTab));
  const [direction, setDirection] = useState<TransitionDirection>("none");

  const [records, setRecords] = useState<RecordItem[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserAccountRow[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [systemHealth, setSystemHealth] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);

  // Content Publisher state
  const [editingContentId, setEditingContentId] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cSummary, setCSummary] = useState("");
  const [cCategory, setCCategory] = useState("职业探索");
  const [cMediaType, setCMediaType] = useState<"article" | "video">("article");
  const [cCover, setCCover] = useState("/media/ja-official-forum.jpg");
  const [cBlocks, setCBlocks] = useState<RichBlock[]>([]);
  const [publishingContent, setPublishingContent] = useState(false);

  // Activity (Training Camp / Co-creation Camp) Publisher & Registration state
  const [actSubView, setActSubView] = useState<"editor" | "registrations">("editor");
  const [editingActivityId, setEditingActivityId] = useState("");
  const [aTitle, setATitle] = useState("");
  const [aSummary, setASummary] = useState("");
  const [aCategory, setACategory] = useState("训练营");
  const [aDate, setADate] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
  const [aPlace, setAPlace] = useState("长沙 · 线下与线上协同");
  const [aCapacity, setACapacity] = useState("60");
  const [aCover, setACover] = useState("/media/ja-competition.jpg");
  const [aBlocks, setABlocks] = useState<RichBlock[]>([]);
  const [aFields, setAFields] = useState<RegistrationField[]>(() => defaultRegistrationFields());
  const [aChallenge, setAChallenge] = useState(() => normalizeChallenge({ enabled: false }));
  const [publishingAct, setPublishingAct] = useState(false);
  const [regActivityFilter, setRegActivityFilter] = useState("all");

  // Review Queue state
  const [reviewFilter, setReviewFilter] = useState<"all" | "org" | "job" | "content" | "activity">("all");
  const [selectedReviewRecord, setSelectedReviewRecord] = useState<RecordItem | null>(null);
  const [selectedReviewOrg, setSelectedReviewOrg] = useState<Organization | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Tech-Owner Exclusive: Keys state
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [newlyIssuedKey, setNewlyIssuedKey] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);

  // Tech-Owner Exclusive: Security & Blacklist
  const [auditSearch, setAuditSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [blTitle, setBlTitle] = useState("");
  const [blSummary, setBlSummary] = useState("");
  const [prefillEnterpriseDraft, setPrefillEnterpriseDraft] = useState<{ name: string; email: string; intro?: string } | null>(null);

  const businessMenu = useMemo(
    () => [
      { id: "publish-content", label: "1. 发布内容" },
      { id: "publish-activities", label: "2. 发布活动（训练营/共创营）" },
      { id: "review", label: "3. 审核企业" },
      { id: "dashboard", label: "4. 数据看板" },
      { id: "operations", label: "5. 运营操作与学生画像" },
    ],
    [],
  );

  const techExclusiveMenu = useMemo(
    () => [
      { id: "keys", label: "6. 密钥管理与审核授权" },
      { id: "system", label: "7. 模块开关与系统运维" },
      { id: "security", label: "8. 账号风控与安全审计" },
      { id: "accounts", label: "9. 账号代录与邮箱密码管理" },
      { id: "ecosystem", label: "10. 合作线索 · 广播 · 巡检备份" },
    ],
    [],
  );

  const allTabIds = useMemo(
    () => [...businessMenu.map((m) => m.id), ...(isTechPortal ? techExclusiveMenu.map((m) => m.id) : [])],
    [businessMenu, techExclusiveMenu, isTechPortal],
  );

  const navigate = useCallback(
    (nextRaw: string) => {
      const next = normalizeTab(nextRaw);
      if (next === tab) return;
      setDirection(allTabIds.indexOf(next) >= allTabIds.indexOf(tab) ? "forward" : "back");
      runViewTransition(() => {
        window.history.pushState({ tab: next }, "", pathForTab(next));
        setTab(next);
      });
    },
    [allTabIds, normalizeTab, pathForTab, tab],
  );

  useEffect(() => {
    const onPopState = () => {
      const next = isTechPortal ? jaConsoleLocation(window.location.pathname) : reviewConsoleLocation(window.location.pathname);
      setTab(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [isTechPortal]);

  const loadAdminData = useCallback(() => {
    setLoading(true);
    scopedFetch("/api/admin", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setRecords(d.records || []);
        setOrganizations(d.organizations || []);
        setRegistrations(d.registrations || []);
        setLogs(d.logs || []);
        setUsers(d.users || []);
        setSettings(d.settings || {});
        setSystemHealth(d.systemHealth || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const loadKeys = useCallback(() => {
    if (!isTechPortal) return;
    scopedFetch("/api/admin-auth/keys", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.keys && setKeys(d.keys))
      .catch(() => {});
  }, [isTechPortal]);

  useEffect(() => {
    let active = true;
    scopedFetch("/api/admin", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setRecords(d.records || []);
        setOrganizations(d.organizations || []);
        setRegistrations(d.registrations || []);
        setLogs(d.logs || []);
        setUsers(d.users || []);
        setSettings(d.settings || {});
        setSystemHealth(d.systemHealth || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    if (isTechPortal) {
      scopedFetch("/api/admin-auth/keys", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && d?.keys) setKeys(d.keys);
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [isTechPortal]);

  const uploadMedia = async (file: File, purpose = "media") => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", purpose);
    const res = await scopedFetch("/api/files", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flash(data.error || "文件上传失败");
      return null;
    }
    flash("媒体文件已上传");
    return data as { url: string | null; key: string; name: string; type: string; size?: number };
  };

  // Pending Review Counts
  const pendingOrgs = useMemo(() => organizations.filter((o) => o.verificationStatus === "pending"), [organizations]);
  const pendingEnterpriseRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          ["job", "content", "activity"].includes(r.kind) &&
          !String(r.ownerId || "").startsWith("ja:") &&
          r.payload.reviewStatus === "pending",
      ),
    [records],
  );
  const totalPendingCount = pendingOrgs.length + pendingEnterpriseRecords.length;

  // Official Content Submit
  const handlePublishOfficialContent = async () => {
    if (!cTitle.trim() || cSummary.trim().length < 8) return flash("请填写内容标题与不少于 8 字的导读摘要");
    setPublishingContent(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: editingContentId || undefined,
          kind: "content",
          payload: {
            title: cTitle.trim(),
            summary: cSummary.trim(),
            category: cCategory,
            mediaType: cMediaType,
            cover: cCover,
            coverType: "image",
            duration: estimateReadingTime(cBlocks),
            publisher: "星光计划",
            bodyBlocks: cBlocks,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "发布失败");
      setEditingContentId("");
      setCTitle("");
      setCSummary("");
      setCBlocks([]);
      loadAdminData();
      flash(editingContentId ? "官方成长内容已更新并同步至官网与学生端！" : "官方成长内容已直接发布上架！");
    } finally {
      setPublishingContent(false);
    }
  };

  // Official Activity (Training Camp / Co-creation Camp) Submit
  const handlePublishOfficialActivity = async () => {
    if (!aTitle.trim() || aSummary.trim().length < 8) return flash("请填写训练营/共创营标题与活动摘要");
    setPublishingAct(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: editingActivityId || undefined,
          kind: "activity",
          payload: {
            title: aTitle.trim(),
            summary: aSummary.trim(),
            category: aCategory,
            date: aDate,
            place: aPlace.trim() || "长沙",
            capacity: Number(aCapacity || 60) || 60,
            cover: aCover,
            coverType: "image",
            publisher: "星光计划",
            bodyBlocks: aBlocks,
            registrationFields: aFields,
            challenge: aChallenge,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "活动发布失败");
      setEditingActivityId("");
      setATitle("");
      setASummary("");
      setABlocks([]);
      loadAdminData();
      flash(editingActivityId ? "训练营/共创营活动已更新！" : "训练营/共创营活动已正式发布开放报名！");
    } finally {
      setPublishingAct(false);
    }
  };

  const startEditOfficialRecord = (rec: RecordItem) => {
    const p = rec.payload;
    if (rec.kind === "content") {
      setEditingContentId(rec.id);
      setCTitle(String(p.title || ""));
      setCSummary(String(p.summary || ""));
      setCCategory(String(p.category || "职业探索"));
      setCMediaType(p.mediaType === "video" ? "video" : "article");
      setCCover(String(p.cover || "/media/ja-official-forum.jpg"));
      setCBlocks(Array.isArray(p.bodyBlocks) ? (p.bodyBlocks as RichBlock[]) : []);
      navigate("publish-content");
    } else if (rec.kind === "activity") {
      setEditingActivityId(rec.id);
      setATitle(String(p.title || ""));
      setASummary(String(p.summary || ""));
      setACategory(String(p.category || "训练营"));
      setADate(String(p.date || new Date().toISOString().slice(0, 10)).slice(0, 10));
      setAPlace(String(p.place || "长沙"));
      setACapacity(String(p.capacity || 60));
      setACover(String(p.cover || "/media/ja-competition.jpg"));
      setABlocks(Array.isArray(p.bodyBlocks) ? (p.bodyBlocks as RichBlock[]) : []);
      setAFields(Array.isArray(p.registrationFields) && p.registrationFields.length ? (p.registrationFields as RegistrationField[]) : defaultRegistrationFields());
      setAChallenge(normalizeChallenge(p.challenge));
      setActSubView("editor");
      navigate("publish-activities");
    }
  };

  // Review Actions
  const decideOrganization = async (org: Organization, decision: "approved" | "rejected") => {
    if (decision === "rejected" && !rejectReason.trim()) return flash("退回企业主体认证时请填写补充说明原因");
    setReviewBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "verify-organization",
          organizationId: org.id,
          decision,
          reason: rejectReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "企业认证审核失败");
      setSelectedReviewOrg(null);
      setRejectReason("");
      loadAdminData();
      flash(decision === "approved" ? `已通过「${org.name}」主体认证，该企业已解锁发布与查看学生权限！` : `已退回「${org.name}」认证申请`);
    } finally {
      setReviewBusy(false);
    }
  };

  const decideEnterpriseRecord = async (rec: RecordItem, decision: "approved" | "rejected") => {
    if (decision === "rejected" && !rejectReason.trim()) return flash("退回企业提交内容时请填写修改意见");
    setReviewBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: rec.id,
          version: rec.version,
          decision,
          reason: rejectReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "审核处理失败");
      setSelectedReviewRecord(null);
      setRejectReason("");
      loadAdminData();
      flash(decision === "approved" ? "审核已通过！内容已同步展示至官网与学生端。" : "已退回企业修改并发送站内通知。");
    } finally {
      setReviewBusy(false);
    }
  };

  // Official Activity Registrations Management & Completion Certification
  const officialRegistrations = useMemo(
    () =>
      registrations
        .filter((r) => String(r.publisherOwnerId || "").startsWith("ja:"))
        .filter((r) => regActivityFilter === "all" || r.activityId === regActivityFilter),
    [registrations, regActivityFilter],
  );

  const reviewOfficialRegistration = async (regId: string, decision: "approved" | "rejected") => {
    const note = decision === "rejected" ? prompt("请输入退回报名原因：") || "" : "星光计划官方确认报名通过";
    if (decision === "rejected" && !note.trim()) return;
    const res = await scopedFetch("/api/registrations", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scope: "ja", registrationId: regId, decision, note }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error || "报名审核失败");
    loadAdminData();
    flash(decision === "approved" ? "已确认学员报名通过" : "已退回该报名");
  };

  const completeOfficialActivityBatch = async () => {
    const approvedIds = officialRegistrations.filter((r) => r.status === "approved").map((r) => r.id);
    if (!approvedIds.length) return flash("当前筛选下没有“已通过”状态的参营学员可完结认证");
    const res = await scopedFetch("/api/registrations", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "complete-activity",
        scope: "ja",
        registrationIds: approvedIds,
        activityId: regActivityFilter !== "all" ? regActivityFilter : undefined,
        closeActivity: regActivityFilter !== "all",
      }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error || "活动完结认证失败");
    loadAdminData();
    flash(`活动结营认证完成！已为 ${data.certifiedCount || approvedIds.length} 名学员自动签发「✦ 星光计划官方认证」画像。`);
  };

  const exportOfficialRegCsv = () => {
    if (!officialRegistrations.length) return flash("当前无可导出的报名名单");
    const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const head = ["活动名称", "学员姓名", "联系电话", "邮箱", "学校专业", "报名状态", "完结认证", "报名时间", "完整问卷回答"];
    const rows = officialRegistrations.map((r) =>
      [
        r.activityTitle,
        r.answers.name || "",
        r.answers.phone || "",
        r.answers.email || "",
        r.answers.school || "",
        r.status,
        r.attendanceStatus === "completed" ? "已授官方画像" : "未结营",
        r.createdAt,
        Object.entries(r.answers)
          .map(([k, v]) => `${answerLabel(k, r.formFields)}:${answerText(v, r.formFields?.find((f) => f.id === k))}`)
          .join("；"),
      ]
        .map(esc)
        .join(","),
    );
    const url = URL.createObjectURL(new Blob([`\uFEFF${[head.join(","), ...rows].join("\n")}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `星光计划_官方活动报名名单_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Tech Owner Exclusive Actions
  const issueReviewerKey = async () => {
    if (!newKeyLabel.trim()) return flash("请填写该审核密钥的使用人或岗位备注（如：审核专员-李老师）");
    setKeyBusy(true);
    try {
      const res = await scopedFetch("/api/admin-auth/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: newKeyLabel.trim() }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "签发审核密钥失败");
      setNewlyIssuedKey(data.credential.key);
      setNewKeyLabel("");
      loadKeys();
      await navigator.clipboard?.writeText(data.credential.key).catch(() => {});
      flash("已生成全新 STARPLAN-REVIEW- 审核端密钥并复制至剪贴板！请妥善保存，明文仅展示一次。");
    } finally {
      setKeyBusy(false);
    }
  };

  const revokeKey = async (id: string, label: string) => {
    setKeyBusy(true);
    try {
      const res = await scopedFetch(`/api/admin-auth/keys/${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "吊销失败");
      loadKeys();
      flash(`已吊销审核密钥「${label}」，其活跃登录会话已同步强制下线。`);
    } finally {
      setKeyBusy(false);
    }
  };

  const toggleModuleSetting = async (key: string, currentVal: string) => {
    const nextVal = currentVal === "false" ? "true" : "false";
    const res = await scopedFetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "update-setting", settingKey: key, settingValue: nextVal }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error || "模块开关更新失败");
    setSettings((s) => ({ ...s, [key]: nextVal }));
    flash(`系统模块开关已切换为：${nextVal === "true" ? "正式开放" : "维护 / 敬请期待"}`);
  };

  const exportFullTableCsv = async (table: "users" | "organizations" | "records" | "registrations" | "audit_logs") => {
    const res = await scopedFetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "export-full-table", exportTable: table }),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data.rows)) return flash(data.error || "导出失败");
    if (!data.rows.length) return flash("该表当前无记录");
    const cols = Object.keys(data.rows[0]);
    const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const csv = [cols.join(","), ...data.rows.map((r: Record<string, unknown>) => cols.map((c) => esc(r[c])).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `starplan_tech_export_${table}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash(`已导出底表 ${table}（共 ${data.rows.length} 行）`);
  };

  const toggleAccountFreeze = async (u: UserAccountRow) => {
    const nextStatus = u.status === "suspended" ? "active" : "suspended";
    const res = await scopedFetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "set-user-status", userId: u.id, userStatus: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error || "账号状态变更失败");
    loadAdminData();
    flash(nextStatus === "suspended" ? `已冻结账号 ${u.email} 并强制下线其活跃会话` : `已解封恢复账号 ${u.email}`);
  };

  const forceRevokeOrg = async (org: Organization) => {
    const res = await scopedFetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "force-revoke-organization", organizationId: org.id, reason: "技术负责人执行资质复核吊销" }),
    });
    if (res.ok) {
      loadAdminData();
      flash(`已强制撤销企业「${org.name}」的认证状态`);
    }
  };

  const addBlacklist = async () => {
    if (!blTitle.trim() || !blSummary.trim()) return flash("请填写诚信记录主体与事由说明");
    const res = await scopedFetch("/api/admin", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "blacklist", payload: { title: blTitle.trim(), summary: blSummary.trim() } }),
    });
    if (res.ok) {
      setBlTitle("");
      setBlSummary("");
      loadAdminData();
      flash("诚信治理黑名单记录已写入");
    }
  };

  const handleLogout = async () => {
    await scopedFetch("/api/admin-auth/logout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scope: isTechPortal ? "tech" : "review" }),
    });
    location.assign("/");
  };

  return (
    <div className="v3-console-shell">
      <aside className={`v3-console-sidebar ${isTechPortal ? "is-tech" : ""}`}>
        <a href="/" className="side-brand" title="返回官网首页">
          <BrandLogo />
        </a>

        <WorkspaceMenu>
          <div className="v3-console-role-tag">
            <small>{isTechPortal ? "TECH OWNER · 最高技术端" : "REVIEW DESK · 专业审核端"}</small>
            <strong>{operator}</strong>
          </div>

          <nav className="v3-console-nav" aria-label="控制台主菜单">
            {businessMenu.map((m) => (
              <button
                key={m.id}
                type="button"
                className={tab === m.id ? "is-active" : ""}
                aria-current={tab === m.id ? "page" : undefined}
                onClick={() => navigate(m.id)}
              >
                <span>{m.label}</span>
                {m.id === "review" && totalPendingCount > 0 && (
                  <span className="v3-badge v3-badge-warn" style={{ height: "20px", padding: "0 6px" }}>{totalPendingCount}</span>
                )}
              </button>
            ))}

            {isTechPortal && (
              <>
                <div className="v3-console-nav-divider">最高技术负责人独有权限</div>
                {techExclusiveMenu.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={tab === m.id ? "is-active" : ""}
                    aria-current={tab === m.id ? "page" : undefined}
                    onClick={() => navigate(m.id)}
                  >
                    <span>{m.label}</span>
                  </button>
                ))}
              </>
            )}
          </nav>

          <div style={{ display: "grid", gap: "8px", paddingTop: "12px", borderTop: "1px solid rgba(153,217,223,0.14)" }}>
            <a href="/" className="v3-btn v3-btn-ghost-dark v3-btn-sm" style={{ justifyContent: "flex-start" }}>
              ← 返回官网
            </a>
            <button type="button" className="v3-btn v3-btn-ghost-dark v3-btn-sm" style={{ justifyContent: "flex-start", color: "#f65f4e" }} onClick={handleLogout}>
              退出当前后台会话
            </button>
          </div>
        </WorkspaceMenu>
      </aside>

      <div className="v3-console-main">
        <header className="v3-console-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className={`v3-badge ${isTechPortal ? "v3-badge-star-partner" : "v3-badge-official"}`}>
              {isTechPortal ? "✦ 总体技术负责人 · 最高权限" : "专业内容与企业审核端"}
            </span>
            <strong style={{ fontSize: "15px", color: "#18303a" }}>
              {[...businessMenu, ...techExclusiveMenu].find((x) => x.id === tab)?.label || "管理工作台"}
            </strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={loadAdminData}>
              {loading ? "同步中…" : "刷新队列"}
            </button>
            <a href="/" className="v3-btn v3-btn-secondary v3-btn-sm">前往官网首页 ↗</a>
          </div>
        </header>

        <main className="v3-console-body">
          <PageTransition identity={`console-${portalMode}-${tab}`} direction={direction} className="ja-workspace-view">
            {/* ==================== 1. 发布内容 (Official Content Publisher) ==================== */}
            {tab === "publish-content" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>{editingContentId ? "编辑星光计划官方内容" : "发布星光计划官方成长内容"}</h2>
                      <p>采用微信公众号级双栏排版画布，官方内容发布后免审直接进入官网与学生端公开目录。</p>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      {editingContentId && (
                        <button
                          type="button"
                          className="v3-btn v3-btn-secondary"
                          onClick={() => {
                            setEditingContentId("");
                            setCTitle("");
                            setCSummary("");
                            setCBlocks([]);
                          }}
                        >
                          取消编辑，切换新建
                        </button>
                      )}
                      <button type="button" className="v3-btn v3-btn-primary" disabled={publishingContent} onClick={handlePublishOfficialContent}>
                        {publishingContent ? "正在发布…" : editingContentId ? "保存更新并同步线上" : "直接发布官方内容"}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.2fr", gap: "12px" }}>
                    <label className="v3-field">
                      <span>文章 / 视频标题 *</span>
                      <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="输入官方文章或视频课程主标题…" />
                    </label>
                    <label className="v3-field">
                      <span>内容分类</span>
                      <select value={cCategory} onChange={(e) => setCCategory(e.target.value)}>
                        {contentCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="v3-field">
                      <span>展现形式</span>
                      <select value={cMediaType} onChange={(e) => setCMediaType(e.target.value as "article" | "video")}>
                        <option value="article">深度图文</option>
                        <option value="video">视频课程</option>
                      </select>
                    </label>
                    <label className="v3-field">
                      <span>列表封面图</span>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <input value={cCover} onChange={(e) => setCCover(e.target.value)} style={{ flex: 1 }} />
                        <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "35px", cursor: "pointer" }}>
                          上传
                          <input
                            hidden
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const r = await uploadMedia(f, "media");
                              if (r?.url) setCCover(r.url);
                            }}
                          />
                        </label>
                      </div>
                    </label>
                  </div>

                  <label className="v3-field">
                    <span>导读摘要（展示在官网卡片与文章开头）*</span>
                    <textarea rows={2} value={cSummary} onChange={(e) => setCSummary(e.target.value)} placeholder="用 1–2 句话概括核心看点与收获…" />
                  </label>
                </section>

                <WeChatArticleEditor
                  title={cTitle}
                  summary={cSummary}
                  cover={cCover}
                  publisher="星光计划"
                  category={cCategory}
                  blocks={cBlocks}
                  onChange={setCBlocks}
                  upload={uploadMedia}
                />
              </div>
            )}

            {/* ==================== 2. 发布活动：训练营 / 共创营 + 报名完结认证 ==================== */}
            {tab === "publish-activities" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <div style={{ display: "flex", gap: "10px", background: "#fff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #d7e2e5" }}>
                  <button type="button" className={`v3-btn ${actSubView === "editor" ? "v3-btn-primary" : "v3-btn-secondary"}`} onClick={() => setActSubView("editor")}>
                    发布 / 编辑训练营与共创营
                  </button>
                  <button type="button" className={`v3-btn ${actSubView === "registrations" ? "v3-btn-primary" : "v3-btn-secondary"}`} onClick={() => setActSubView("registrations")}>
                    活动报名审核 & 完结授予官方画像（{registrations.filter((r) => String(r.publisherOwnerId || "").startsWith("ja:")).length}）
                  </button>
                </div>

                {actSubView === "editor" ? (
                  <>
                    <section className="v3-surface-card">
                      <div className="v3-card-head">
                        <div>
                          <h2>{editingActivityId ? "编辑官方训练营 / 共创营" : "发布星光计划官方活动（训练营 / 共创营）"}</h2>
                          <p>配置活动基础日程、公众号级图文介绍与自定义报名问卷，发布后直接开放学生报名。</p>
                        </div>
                        <div style={{ display: "flex", gap: "8px" }}>
                          {editingActivityId && (
                            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => { setEditingActivityId(""); setATitle(""); setASummary(""); setABlocks([]); }}>
                              取消编辑
                            </button>
                          )}
                          <button type="button" className="v3-btn v3-btn-primary" disabled={publishingAct} onClick={handlePublishOfficialActivity}>
                            {publishingAct ? "正在发布…" : editingActivityId ? "保存活动修改" : "正式发布活动"}
                          </button>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "12px" }}>
                        <label className="v3-field">
                          <span>活动名称 *</span>
                          <input value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="如：星光计划 2026 青年产品创新训练营（第一期）" />
                        </label>
                        <label className="v3-field">
                          <span>活动类型</span>
                          <select value={aCategory} onChange={(e) => setACategory(e.target.value)}>
                            {campCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                        <label className="v3-field">
                          <span>举办 / 截止日期 *</span>
                          <input type="date" value={aDate} onChange={(e) => setADate(e.target.value)} />
                        </label>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 1.5fr", gap: "12px" }}>
                        <label className="v3-field">
                          <span>举办城市与地点 *</span>
                          <input value={aPlace} onChange={(e) => setAPlace(e.target.value)} />
                        </label>
                        <label className="v3-field">
                          <span>招募名额上限</span>
                          <input type="number" min={1} value={aCapacity} onChange={(e) => setACapacity(e.target.value)} />
                        </label>
                        <label className="v3-field">
                          <span>活动海报封面</span>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <input value={aCover} onChange={(e) => setACover(e.target.value)} style={{ flex: 1 }} />
                            <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "35px", cursor: "pointer" }}>
                              上传
                              <input
                                hidden
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const r = await uploadMedia(f, "media");
                                  if (r?.url) setACover(r.url);
                                }}
                              />
                            </label>
                          </div>
                        </label>
                      </div>

                      <label className="v3-field">
                        <span>活动核心摘要 *</span>
                        <textarea rows={2} value={aSummary} onChange={(e) => setASummary(e.target.value)} placeholder="简述训练营/共创营背景、共创导师与结营官方认证收获…" />
                      </label>
                    </section>

                    <WeChatArticleEditor
                      title={aTitle}
                      summary={aSummary}
                      cover={aCover}
                      publisher="星光计划"
                      category={aCategory}
                      dateText={aDate}
                      placeText={aPlace}
                      blocks={aBlocks}
                      onChange={setABlocks}
                      upload={uploadMedia}
                    />

                    <section className="v3-surface-card">
                      <h3>自定义学生报名表与课题挑战配置</h3>
                      <RegistrationFormEditor value={aFields} onChange={setAFields} />
                      <ChallengeEditor value={aChallenge} onChange={setAChallenge} />
                    </section>
                  </>
                ) : (
                  <section className="v3-surface-card">
                    <div className="v3-card-head">
                      <div>
                        <h3>官方训练营 / 共创营报名名单与完结认证</h3>
                        <p>审核学员报名资格；活动结束后点击「✦ 活动完结 · 批量授予参营学员官方画像」，自动为已通过学员点亮星光计划官方认证画像。</p>
                      </div>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button type="button" className="v3-btn v3-btn-teal-outline" onClick={completeOfficialActivityBatch}>
                          ✦ 活动完结 · 批量授予已通过学员官方画像
                        </button>
                        <button type="button" className="v3-btn v3-btn-secondary" onClick={exportOfficialRegCsv}>
                          导出报名 CSV
                        </button>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                      <span style={{ fontSize: "13px", color: "#557078" }}>按活动筛选：</span>
                      <select
                        value={regActivityFilter}
                        onChange={(e) => setRegActivityFilter(e.target.value)}
                        style={{ height: "34px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9" }}
                      >
                        <option value="all">全部官方活动</option>
                        {records
                          .filter((r) => r.kind === "activity" && String(r.ownerId || "").startsWith("ja:"))
                          .map((r) => (
                            <option key={r.id} value={r.id}>{String(r.payload.title || r.id)}</option>
                          ))}
                      </select>
                    </div>

                    <div className="v3-table-wrap">
                      <table className="v3-table">
                        <thead>
                          <tr>
                            <th>活动名称</th>
                            <th>学员姓名</th>
                            <th>院校与联系方式</th>
                            <th>审核状态</th>
                            <th>官方画像认证</th>
                            <th>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {officialRegistrations.map((reg) => (
                            <tr key={reg.id}>
                              <td><strong>{reg.activityTitle}</strong></td>
                              <td>{reg.answers.name || "同学"}</td>
                              <td>{[reg.answers.school, reg.answers.email, reg.answers.phone].filter(Boolean).join(" · ")}</td>
                              <td>
                                {reg.status === "approved" ? (
                                  <span className="v3-badge v3-badge-official">报名已通过</span>
                                ) : reg.status === "rejected" ? (
                                  <span className="v3-badge v3-badge-danger">已退回</span>
                                ) : (
                                  <span className="v3-badge v3-badge-warn">待审核</span>
                                )}
                              </td>
                              <td>
                                {reg.attendanceStatus === "completed" ? (
                                  <span className="v3-badge v3-badge-official">✦ 已签发官方画像</span>
                                ) : (
                                  <span style={{ fontSize: "12px", color: "#738b94" }}>待活动完结</span>
                                )}
                              </td>
                              <td>
                                {reg.status === "pending" && (
                                  <div style={{ display: "flex", gap: "6px" }}>
                                    <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => reviewOfficialRegistration(reg.id, "approved")}>通过</button>
                                    <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => reviewOfficialRegistration(reg.id, "rejected")}>退回</button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                          {!officialRegistrations.length && (
                            <tr><td colSpan={6} style={{ textAlign: "center", padding: "24px", color: "#738b94" }}>暂无官方活动报名记录</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ==================== 3. 审核企业 (Unified Enterprise Review Desk) ==================== */}
            {tab === "review" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>企业资质与全品类内容审核中心（待处理 {totalPendingCount}）</h2>
                      <p>统一审核入驻企业的主体资质，以及企业提交的实习职位、成长内容和活动，审核通过后方可在官网与学生端展示。</p>
                    </div>
                  </div>

                  <div className="v3-pill-row">
                    <button type="button" className={`v3-pill ${reviewFilter === "all" ? "is-active" : ""}`} onClick={() => setReviewFilter("all")}>
                      全部待审 ({totalPendingCount})
                    </button>
                    <button type="button" className={`v3-pill ${reviewFilter === "org" ? "is-active" : ""}`} onClick={() => setReviewFilter("org")}>
                      企业主体资质 ({pendingOrgs.length})
                    </button>
                    <button type="button" className={`v3-pill ${reviewFilter === "job" ? "is-active" : ""}`} onClick={() => setReviewFilter("job")}>
                      企业实习职位 ({pendingEnterpriseRecords.filter((r) => r.kind === "job").length})
                    </button>
                    <button type="button" className={`v3-pill ${reviewFilter === "content" ? "is-active" : ""}`} onClick={() => setReviewFilter("content")}>
                      企业发布内容 ({pendingEnterpriseRecords.filter((r) => r.kind === "content").length})
                    </button>
                    <button type="button" className={`v3-pill ${reviewFilter === "activity" ? "is-active" : ""}`} onClick={() => setReviewFilter("activity")}>
                      企业发布活动 ({pendingEnterpriseRecords.filter((r) => r.kind === "activity").length})
                    </button>
                  </div>

                  {/* Pending Organizations */}
                  {(reviewFilter === "all" || reviewFilter === "org") && pendingOrgs.length > 0 && (
                    <div style={{ display: "grid", gap: "10px" }}>
                      <h4 style={{ margin: "6px 0 0", fontSize: "14px", color: "#285f74" }}>待审核企业主体认证</h4>
                      <div className="v3-table-wrap">
                        <table className="v3-table">
                          <thead>
                            <tr>
                              <th>企业名称</th>
                              <th>统一社会信用代码</th>
                              <th>行业与城市</th>
                              <th>内部联系人</th>
                              <th>操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pendingOrgs.map((org) => (
                              <tr key={org.id}>
                                <td><strong>{org.name}</strong></td>
                                <td>{org.creditCode || "未填"}</td>
                                <td>{[org.profile?.industry, org.profile?.city].filter(Boolean).join(" · ") || "待查"}</td>
                                <td>{[org.profile?.contactName, org.profile?.contactEmail, org.profile?.contactPhone].filter(Boolean).join(" / ") || "—"}</td>
                                <td>
                                  <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => { setSelectedReviewOrg(org); setRejectReason(""); }}>
                                    核验并审核
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Pending Enterprise Jobs / Content / Activities */}
                  {reviewFilter !== "org" && (
                    <div style={{ display: "grid", gap: "10px" }}>
                      <h4 style={{ margin: "6px 0 0", fontSize: "14px", color: "#285f74" }}>待审核企业发布（实习 / 内容 / 活动）</h4>
                      <div className="v3-table-wrap">
                        <table className="v3-table">
                          <thead>
                            <tr>
                              <th>类别</th>
                              <th>标题</th>
                              <th>提交企业</th>
                              <th>更新时间</th>
                              <th>操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pendingEnterpriseRecords
                              .filter((r) => reviewFilter === "all" || r.kind === reviewFilter)
                              .map((rec) => (
                                <tr key={rec.id}>
                                  <td>
                                    <span className="v3-badge v3-badge-warn">
                                      {rec.kind === "job" ? "企业实习" : rec.kind === "activity" ? "企业活动" : "企业内容"}
                                    </span>
                                  </td>
                                  <td><strong>{String(rec.payload.title || "未命名提交")}</strong></td>
                                  <td>{String(rec.payload.company || rec.payload.publisher || "入驻企业")}</td>
                                  <td>{new Date(rec.updatedAt).toLocaleString("zh-CN")}</td>
                                  <td>
                                    <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => { setSelectedReviewRecord(rec); setRejectReason(""); }}>
                                      预览并审核
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            {pendingEnterpriseRecords.filter((r) => reviewFilter === "all" || r.kind === reviewFilter).length === 0 && (
                              <tr><td colSpan={5} style={{ textAlign: "center", padding: "28px", color: "#738b94" }}>当前队列已全部清空，暂无待审条目</td></tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ==================== 4. 数据看板 (Analytics Dashboard) ==================== */}
            {tab === "dashboard" && <AnalyticsDashboardPanel />}

            {/* ==================== 5. 运营操作 (Sorting/Delete + Students/Portraits) ==================== */}
            {tab === "operations" && (
              <OperationsAndPortraitPanel
                records={records}
                onReloadAdmin={loadAdminData}
                onEditOfficialRecord={startEditOfficialRecord}
                flash={flash}
              />
            )}

            {/* ==================== 6. [TECH OWNER ONLY] 企业与学生账号代录 · 邮箱密码总控 ==================== */}
            {isTechPortal && tab === "accounts" && (
              <TechAccountProvisionPanel
                key={prefillEnterpriseDraft ? `prefill-${prefillEnterpriseDraft.email}-${prefillEnterpriseDraft.name}` : "accounts-panel"}
                uploadMedia={uploadMedia}
                onReloadAdmin={loadAdminData}
                flash={flash}
                prefillEnterpriseDraft={prefillEnterpriseDraft}
                onClearPrefill={() => setPrefillEnterpriseDraft(null)}
              />
            )}

            {/* ==================== 7. [TECH OWNER ONLY] 密钥管理与审核授权 ==================== */}
            {isTechPortal && tab === "keys" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>密钥管理 · 签发与吊销专业审核端密钥（最高技术端独有）</h2>
                      <p>你的最高技术密钥（STARPLAN-OWNER- / STARPLAN-TECH-）拥有平台最高控制权；在此为专业审核人员独立签发以 STARPLAN-REVIEW- 开头的审核端密钥，随时可一键吊销。</p>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", padding: "14px 16px", background: "#f5f8f9", borderRadius: "8px", border: "1px solid #d7e2e5" }}>
                    <input
                      value={newKeyLabel}
                      onChange={(e) => setNewKeyLabel(e.target.value)}
                      placeholder="输入新审核密钥持有人或岗位备注（如：内容审核组-王老师）…"
                      style={{ flex: 1, minWidth: "240px", height: "36px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff" }}
                    />
                    <button type="button" className="v3-btn v3-btn-primary" disabled={keyBusy} onClick={issueReviewerKey}>
                      {keyBusy ? "正在签发…" : "＋ 签发新的 STARPLAN-REVIEW- 审核密钥"}
                    </button>
                  </div>

                  {newlyIssuedKey && (
                    <div style={{ padding: "14px 16px", borderRadius: "8px", background: "#eef7f8", border: "1px solid #008b9c", display: "grid", gap: "8px" }}>
                      <strong style={{ color: "#18303a", fontSize: "14px" }}>✦ 新审核端密钥已签发（明文仅展示一次，请立即复制保存发给审核人员）：</strong>
                      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                        <code style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #99d9df", fontSize: "13px", color: "#22404d", wordBreak: "break-all", flex: 1 }}>
                          {newlyIssuedKey}
                        </code>
                        <button
                          type="button"
                          className="v3-btn v3-btn-primary v3-btn-sm"
                          onClick={async () => {
                            await navigator.clipboard.writeText(newlyIssuedKey);
                            flash("已复制审核端密钥");
                          }}
                        >
                          复制密钥
                        </button>
                      </div>
                      <small style={{ color: "#4e6872" }}>审核端专属登录入口：{typeof window !== "undefined" ? `${window.location.origin}/review-login` : "https://star-plan.com/review-login"}</small>
                    </div>
                  )}

                  <div className="v3-table-wrap">
                    <table className="v3-table">
                      <thead>
                        <tr>
                          <th>密钥角色层级</th>
                          <th>持有人 / 备注</th>
                          <th>密钥形式前缀</th>
                          <th>当前状态</th>
                          <th>最近活跃时间</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {keys.map((k) => {
                          const isOwnerKey = (k.credential_role || "tech_owner") === "tech_owner";
                          return (
                            <tr key={k.id}>
                              <td>
                                {isOwnerKey ? (
                                  <span className="v3-badge v3-badge-star-partner">✦ 最高技术负责人主密钥</span>
                                ) : (
                                  <span className="v3-badge v3-badge-official">专业审核端密钥</span>
                                )}
                              </td>
                              <td><strong>{k.label}</strong></td>
                              <td><code>{k.key_prefix}…</code></td>
                              <td>
                                {k.status === "active" ? (
                                  <span className="v3-badge v3-badge-official">有效激活</span>
                                ) : (
                                  <span className="v3-badge v3-badge-danger">已吊销失效</span>
                                )}
                              </td>
                              <td>{k.last_used_at ? new Date(k.last_used_at).toLocaleString("zh-CN") : "尚未使用"}</td>
                              <td>
                                {!isOwnerKey && k.status === "active" ? (
                                  <button type="button" className="v3-btn v3-btn-danger v3-btn-sm" disabled={keyBusy} onClick={() => revokeKey(k.id, k.label)}>
                                    吊销密钥并踢下线
                                  </button>
                                ) : isOwnerKey ? (
                                  <span style={{ fontSize: "12px", color: "#738b94" }}>主密钥受系统保护</span>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* ==================== 7. [TECH OWNER ONLY] 模块开关与系统运维 ==================== */}
            {isTechPortal && tab === "system" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>全站模块开关控制中心（最高技术端独有）</h2>
                      <p>无需修改代码或重启服务器，实时控制企业端各发布模块的开启或“敬请期待”状态。</p>
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: "10px" }}>
                    {([
                      ["enterprise_content_enabled", "企业端 · 发布成长内容模块", "关闭后企业端无法提交新文章/视频"],
                      ["enterprise_job_enabled", "企业端 · 发布企业实习模块", "关闭后企业端暂停新增实习职位"],
                      ["enterprise_activity_enabled", "企业端 · 发布成长活动模块", "关闭后企业端「发布活动」菜单自动显示“功能筹备中 · 敬请期待”"],
                    ] as const).map(([key, title, desc]) => {
                      const enabled = settings[key] !== "false";
                      return (
                        <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", padding: "14px 16px", borderRadius: "8px", border: "1px solid #d7e2e5", background: "#f9fbfb" }}>
                          <div>
                            <strong style={{ display: "block", fontSize: "14px", color: "#18303a" }}>{title}</strong>
                            <small style={{ color: "#557078", fontSize: "12px" }}>{desc}</small>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <span className={`v3-badge ${enabled ? "v3-badge-official" : "v3-badge-warn"}`}>
                              {enabled ? "已正式开放" : "已设为敬请期待"}
                            </span>
                            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => toggleModuleSetting(key, enabled ? "true" : "false")}>
                              {enabled ? "切换为敬请期待" : "立即开放启用"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>SQLite 存储健康与全量底表导出（最高技术端独有）</h2>
                      <p>审核端仅能导出业务活动报名名单；仅最高技术负责人可查看运行时存储指标并导出全站底表。</p>
                    </div>
                  </div>
                  {systemHealth && (
                    <div className="v3-kpi-grid">
                      <article className="v3-kpi-card"><small>当前活跃登录会话</small><b>{systemHealth.activeSessions}</b><span>跨四端在线令牌</span></article>
                      <article className="v3-kpi-card"><small>注册用户账号总数</small><b>{systemHealth.totalUsers}</b><span>users 表记录</span></article>
                      <article className="v3-kpi-card"><small>企业组织主体记录</small><b>{systemHealth.totalOrganizations}</b><span>organizations 表</span></article>
                      <article className="v3-kpi-card"><small>托管媒体与私有简历</small><b>{systemHealth.mediaFiles}</b><span>共 {(Number(systemHealth.mediaBytes || 0) / 1024 / 1024).toFixed(2)} MB</span></article>
                    </div>
                  )}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                    <button type="button" className="v3-btn v3-btn-secondary" onClick={() => exportFullTableCsv("users")}>导出全量用户底表 CSV</button>
                    <button type="button" className="v3-btn v3-btn-secondary" onClick={() => exportFullTableCsv("organizations")}>导出全量企业资质表 CSV</button>
                    <button type="button" className="v3-btn v3-btn-secondary" onClick={() => exportFullTableCsv("records")}>导出全量发布内容表 CSV</button>
                    <button type="button" className="v3-btn v3-btn-secondary" onClick={() => exportFullTableCsv("registrations")}>导出全站报名总表 CSV</button>
                    <button type="button" className="v3-btn v3-btn-primary" onClick={() => exportFullTableCsv("audit_logs")}>导出安全审计全量日志 CSV</button>
                  </div>
                </section>
              </div>
            )}

            {/* ==================== 8. [TECH OWNER ONLY] 账号风控与安全审计 ==================== */}
            {isTechPortal && tab === "security" && (
              <div style={{ display: "grid", gap: "18px" }}>
                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>全站账号风控与企业资质强制撤销（最高技术端独有）</h2>
                      <p>可一键冻结违规学生或企业账号（即时踢下线其所有登录会话），或强制撤销已通过认证的企业资质。</p>
                    </div>
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="搜索账号邮箱或姓名…"
                      style={{ height: "34px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9", minWidth: "220px" }}
                    />
                  </div>
                  <div className="v3-table-wrap">
                    <table className="v3-table">
                      <thead>
                        <tr>
                          <th>名称</th>
                          <th>邮箱</th>
                          <th>角色</th>
                          <th>状态</th>
                          <th>风控操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users
                          .filter((u) => !userSearch.trim() || `${u.name}${u.email}`.toLowerCase().includes(userSearch.trim().toLowerCase()))
                          .slice(0, 40)
                          .map((u) => {
                            const matchedOrg = u.role === "enterprise" ? organizations.find((o) => o.ownerId === u.id) : null;
                            return (
                              <tr key={u.id}>
                                <td><strong>{u.name}</strong></td>
                                <td>{u.email}</td>
                                <td>{u.role === "enterprise" ? "企业" : "学生"}</td>
                                <td>
                                  {u.status === "suspended" ? (
                                    <span className="v3-badge v3-badge-danger">已冻结封禁</span>
                                  ) : (
                                    <span className="v3-badge v3-badge-official">正常</span>
                                  )}
                                  {matchedOrg?.verificationStatus === "verified" && (
                                    <span className="v3-badge v3-badge-neutral" style={{ marginLeft: "6px" }}>已认证主体</span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: "flex", gap: "6px" }}>
                                    <button
                                      type="button"
                                      className={`v3-btn v3-btn-sm ${u.status === "suspended" ? "v3-btn-primary" : "v3-btn-danger"}`}
                                      onClick={() => toggleAccountFreeze(u)}
                                    >
                                      {u.status === "suspended" ? "解封恢复" : "冻结账号"}
                                    </button>
                                    {matchedOrg?.verificationStatus === "verified" && (
                                      <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => forceRevokeOrg(matchedOrg)}>
                                        强制撤销认证
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="v3-surface-card">
                  <h3>诚信治理黑名单备案</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr auto", gap: "10px" }}>
                    <input value={blTitle} onChange={(e) => setBlTitle(e.target.value)} placeholder="违规主体名称或标识" style={{ height: "36px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9" }} />
                    <input value={blSummary} onChange={(e) => setBlSummary(e.target.value)} placeholder="失信/违规事由与处置记录说明" style={{ height: "36px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9" }} />
                    <button type="button" className="v3-btn v3-btn-secondary" onClick={addBlacklist}>记入黑名单</button>
                  </div>
                  {records.filter((r) => r.kind === "blacklist").length > 0 && (
                    <div style={{ display: "grid", gap: "6px" }}>
                      {records.filter((r) => r.kind === "blacklist").map((b) => (
                        <div key={b.id} style={{ padding: "8px 12px", background: "#fef1ef", borderRadius: "6px", fontSize: "13px", color: "#22404d" }}>
                          <strong>{String(b.payload.title)}</strong>：{String(b.payload.summary)}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="v3-surface-card">
                  <div className="v3-card-head">
                    <div>
                      <h2>不可篡改全局安全审计日志（最近 {logs.length} 条）</h2>
                      <p>完整追踪审核密钥、企业、学生及技术负责人的每一次关键写操作。</p>
                    </div>
                    <input
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="按操作人、动作或目标筛选…"
                      style={{ height: "34px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9", minWidth: "220px" }}
                    />
                  </div>
                  <div className="v3-table-wrap">
                    <table className="v3-table">
                      <thead>
                        <tr>
                          <th>序号</th>
                          <th>执行身份 (Actor)</th>
                          <th>审计动作</th>
                          <th>目标类型</th>
                          <th>目标 ID</th>
                          <th>时间戳</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs
                          .filter((l) => !auditSearch.trim() || `${l.actorId}${l.action}${l.targetType}${l.targetId}`.toLowerCase().includes(auditSearch.trim().toLowerCase()))
                          .slice(0, 120)
                          .map((l) => (
                            <tr key={l.id}>
                              <td>#{l.id}</td>
                              <td><code>{l.actorId}</code></td>
                              <td><strong>{l.action}</strong></td>
                              <td>{l.targetType}</td>
                              <td style={{ maxWidth: "220px", wordBreak: "break-all" }}>{l.targetId}</td>
                              <td>{new Date(l.createdAt).toLocaleString("zh-CN")}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* ==================== 10. [TECH OWNER ONLY] 合作线索 · 站内广播 · 评论巡检与快照 ==================== */}
            {isTechPortal && tab === "ecosystem" && (
              <TechEcosystemOpsPanel
                users={users}
                flash={flash}
                onConvertLeadToEnterprise={(lead) => {
                  setPrefillEnterpriseDraft(lead);
                  navigate("accounts");
                }}
              />
            )}
          </PageTransition>
        </main>
      </div>

      {/* Review Organization SidePanel */}
      <SidePanel
        open={Boolean(selectedReviewOrg)}
        title={selectedReviewOrg ? `核验企业主体：${selectedReviewOrg.name}` : ""}
        description="核验通过后，该企业将获得内容/实习/活动提交权限及查看学生人才库权限。"
        onClose={() => setSelectedReviewOrg(null)}
        footer={
          selectedReviewOrg ? (
            <div style={{ display: "flex", gap: "10px" }}>
              <button type="button" className="v3-btn v3-btn-danger" disabled={reviewBusy} onClick={() => decideOrganization(selectedReviewOrg, "rejected")}>
                退回补充材料
              </button>
              <button type="button" className="v3-btn v3-btn-primary" disabled={reviewBusy} onClick={() => decideOrganization(selectedReviewOrg, "approved")}>
                ✓ 认证通过
              </button>
            </div>
          ) : null
        }
      >
        {selectedReviewOrg && (
          <div style={{ display: "grid", gap: "14px", fontSize: "14px" }}>
            <div className="v3-resume-kv">
              <div><small>企业名称</small><strong>{selectedReviewOrg.name}</strong></div>
              <div><small>统一社会信用代码</small><strong>{selectedReviewOrg.creditCode || "未提供"}</strong></div>
              <div><small>行业与城市</small><strong>{[selectedReviewOrg.profile?.industry, selectedReviewOrg.profile?.city].filter(Boolean).join(" · ") || "—"}</strong></div>
              <div><small>企业规模</small><strong>{String(selectedReviewOrg.profile?.companySize || "—")}</strong></div>
              <div><small>内部联系人</small><strong>{String(selectedReviewOrg.profile?.contactName || "—")}</strong></div>
              <div><small>内部联系邮箱 / 电话</small><strong>{[selectedReviewOrg.profile?.contactEmail, selectedReviewOrg.profile?.contactPhone].filter(Boolean).join(" / ") || "—"}</strong></div>
            </div>
            <div>
              <small style={{ color: "#557078", fontWeight: 600 }}>企业简介</small>
              <p style={{ margin: "6px 0 0", lineHeight: 1.65 }}>{String(selectedReviewOrg.profile?.intro || "企业尚未保存详细画像简介。")}</p>
            </div>
            <label className="v3-field">
              <span>审核意见 / 退回原因（退回时必填）</span>
              <textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="如退回请说明需要补充的资质或联系信息…" />
            </label>
          </div>
        )}
      </SidePanel>

      {/* Review Enterprise Publication (Job / Content / Activity) SidePanel */}
      <SidePanel
        open={Boolean(selectedReviewRecord)}
        title={selectedReviewRecord ? `审核${selectedReviewRecord.kind === "job" ? "企业实习职位" : selectedReviewRecord.kind === "activity" ? "企业活动" : "企业内容"}` : ""}
        description={selectedReviewRecord ? String(selectedReviewRecord.payload.company || selectedReviewRecord.payload.publisher || "合作企业") : ""}
        onClose={() => setSelectedReviewRecord(null)}
        footer={
          selectedReviewRecord ? (
            <div style={{ display: "flex", gap: "10px" }}>
              <button type="button" className="v3-btn v3-btn-danger" disabled={reviewBusy} onClick={() => decideEnterpriseRecord(selectedReviewRecord, "rejected")}>
                退回修改
              </button>
              <button type="button" className="v3-btn v3-btn-primary" disabled={reviewBusy} onClick={() => decideEnterpriseRecord(selectedReviewRecord, "approved")}>
                ✓ 审核通过并上架展示
              </button>
            </div>
          ) : null
        }
      >
        {selectedReviewRecord && (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", color: "#18303a" }}>{String(selectedReviewRecord.payload.title || "")}</h2>
            <div className="v3-wechat-summary">{String(selectedReviewRecord.payload.summary || "")}</div>

            {selectedReviewRecord.kind === "job" ? (
              <div style={{ display: "grid", gap: "12px", fontSize: "13px" }}>
                <div className="v3-resume-kv">
                  <div><small>岗位类别 / 专项计划</small><strong>{[selectedReviewRecord.payload.jobCategory, selectedReviewRecord.payload.programName].filter(Boolean).join(" · ")}</strong></div>
                  <div><small>城市与方式</small><strong>{String(selectedReviewRecord.payload.city || "长沙")} · {String(selectedReviewRecord.payload.mode || "线下")}</strong></div>
                  <div><small>薪资与转正</small><strong>{String(selectedReviewRecord.payload.salary || "面议")}{selectedReviewRecord.payload.returnOffer ? " · 可转正" : ""}</strong></div>
                  <div>
                    <small>投递通道</small>
                    <strong>
                      {[
                        selectedReviewRecord.payload.contactEmail ? `邮箱：${String(selectedReviewRecord.payload.contactEmail)}` : "",
                        selectedReviewRecord.payload.applyQrCode ? "含扫码二维码" : "",
                        selectedReviewRecord.payload.applyUrl ? "含网申链接" : "",
                      ].filter(Boolean).join(" / ") || "—"}
                    </strong>
                  </div>
                </div>
                {Boolean(selectedReviewRecord.payload.applyQrCode) && (
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", borderRadius: "8px", background: "#f5fbf9", border: "1px solid #c6e6da" }}>
                    <img src={String(selectedReviewRecord.payload.applyQrCode)} alt="报名二维码" style={{ width: "68px", height: "68px", objectFit: "contain", background: "#fff", borderRadius: "6px" }} />
                    <span>{String(selectedReviewRecord.payload.applyNote || "学生端将展示该扫码报名二维码")}</span>
                  </div>
                )}
                <div>
                  <strong>岗位职责：</strong>
                  <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>
                    {(Array.isArray(selectedReviewRecord.payload.responsibilities) ? selectedReviewRecord.payload.responsibilities : []).map((r) => <li key={String(r)}>{String(r)}</li>)}
                  </ul>
                </div>
                {Array.isArray(selectedReviewRecord.payload.requirements) && selectedReviewRecord.payload.requirements.length > 0 && (
                  <div>
                    <strong>能力要求：</strong>
                    <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>
                      {selectedReviewRecord.payload.requirements.map((r) => <li key={String(r)}>{String(r)}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <>
                {Boolean(selectedReviewRecord.payload.cover) && (
                  <img src={String(selectedReviewRecord.payload.cover)} alt="" style={{ width: "100%", borderRadius: "8px", maxHeight: "240px", objectFit: "cover" }} />
                )}
                <PublicRichContent blocks={Array.isArray(selectedReviewRecord.payload.bodyBlocks) ? (selectedReviewRecord.payload.bodyBlocks as RichBlock[]) : []} />
              </>
            )}

            <label className="v3-field">
              <span>审核备注 / 退回修改意见（退回时必填）</span>
              <textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="如退回请明确指出需要修改的段落、邮箱或封面问题…" />
            </label>
          </div>
        )}
      </SidePanel>
    </div>
  );
}

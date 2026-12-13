/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages, jsx-a11y/media-has-caption */
"use client";
import BrandLogo from "../components/BrandLogo";
import { SafeAvatarImg, SafeCoverImg } from "../components/SafeImage";
import TechAvatarPicker from "../components/TechAvatarPicker";
import WorkspaceMenu from "../components/ui/WorkspaceMenu";
import { JA_OFFICIAL_COVERS, resolveEnterpriseLogo } from "../../lib/avatars";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageTransition, runViewTransition, type TransitionDirection } from "../components/motion";
import { SidePanel, ToastProvider, useToast } from "../components/ui";
import StudentOverviewView from "./student/StudentOverview";
import OpportunityBrowserView from "./student/OpportunityBrowser";
import ActivityExperienceView from "./student/ActivityExperience";
import LearningCenterView from "./student/LearningCenter";
import StudentProfileView from "./student/StudentProfile";
import EnterpriseTalentPool from "./enterprise/EnterpriseTalentPool";
import EnterpriseInternshipCertDesk from "./enterprise/EnterpriseInternshipCertDesk";
import WeChatArticleEditor from "../components/WeChatArticleEditor";
import ChallengeEditor from "../components/ChallengeEditor";
import ChallengeBrief from "../components/ChallengeBrief";
import RegistrationFormEditor from "../components/RegistrationForm";
import PublicationImages from "../components/PublicationImages";
import { answerLabel, answerText, defaultRegistrationFields, validateRegistrationFields } from "../../lib/services/registration-form";
import { ChallengeReviewDesk } from "../components/ChallengeWorkspace";
import { activityCategories, normalizeChallenge, validateChallenge, type ChallengeSpec } from "../../lib/challenges/model";
import { useStudentData, type StudentFavorite, type StudentPrivateData } from "./student/useStudentData";
import {
  normalizeWorkspaceRoute,
  workspaceLocation,
  workspacePath,
} from "../../lib/ui/workspace-routes";
import { mergeCatalogRecords } from "../../lib/catalog/public-catalog";
import { getPublicCatalog } from "../../lib/catalog/client-catalog";
import { buildPublishReadiness } from "../../lib/services/publish-readiness";
import {
  activities,
  contents,
  jobs,
  type Activity,
  type ContentItem,
  type Job,
  type RegistrationField,
  type RichBlock,
} from "../data";

type Role = "student" | "enterprise";
type StoredRecord = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  version?: number;
  updatedAt?: string;
};
const nav: Record<Role, [string, string, string][]> = {
  student: [
    ["content", "成长内容", "01"],
    ["opportunities", "企业实习", "02"],
    ["activities", "训练营 / 共创营", "03"],
    ["profile", "个人主页", "04"],
  ],
  enterprise: [
    ["content", "发布内容", "01"],
    ["positions", "发布实习", "02"],
    ["activities", "发布活动", "03"],
    ["students", "查看学生", "04"],
    ["profile", "企业资料与头像", "05"],
  ],
};
const jobCategories = [
  "全部类别",
  "产品运营",
  "技术研发",
  "数据分析",
  "品牌内容",
  "数字化与AI",
  "智能制造",
  "金融与商业",
  "综合职能",
  "项目实践",
  "公益实践",
];
const degreeOptions = ["全部学历", "不限", "高中", "大专", "本科", "硕士", "博士"];
const industryOptions = [
  "全部行业",
  "互联网AI",
  "绿色低碳与新材料",
  "智能制造与装备",
  "综合产业集团",
  "电子通信半导体",
  "服务业",
  "消费批发零售",
  "房地产建筑",
  "教育培训",
  "广告传媒文化体育",
  "制造业",
  "专业服务",
  "医疗",
  "汽车",
  "交通运输物流",
  "能源化工环保",
  "金融",
  "政府公益",
];
const contentCategories = [
  "全部内容",
  "技能成长",
  "活动分享",
  "企业曝光",
  "职业探索",
  "简历面试",
  "公益实践",
];
const registrationOptions: RegistrationField[] = [
  { id: "name", label: "姓名", type: "text", required: true },
  { id: "phone", label: "联系电话", type: "tel", required: true },
  { id: "email", label: "常用邮箱", type: "email", required: true },
  { id: "school", label: "学校、专业与年级", type: "text", required: true },
  { id: "studentId", label: "学号", type: "text", required: false },
  {
    id: "expectation",
    label: "参加活动的期待",
    type: "textarea",
    required: false,
  },
];
const abilityOptions = [
  "表达沟通",
  "问题解决",
  "行业认知",
  "项目管理",
  "创新思维",
  "团队协作",
  "社会责任",
  "数据分析",
];
const starterBlocks: Record<"content" | "activity", RichBlock[]> = {
  content: [
    { id: "b1", type: "heading", title: "学习目标" },
    {
      id: "b2",
      type: "text",
      text: "说明学生读完或看完后能够获得什么。支持分段、图片、视频和附件搭配。",
    },
    { id: "b3", type: "heading", title: "核心内容" },
    {
      id: "b4",
      type: "card",
      title: "关联机会 / 企业 / 活动",
      text: "可在这里写入关联对象，后续正式数据库阶段只保存对象 ID。",
    },
  ],
  activity: [
    { id: "b1", type: "heading", title: "活动背景" },
    {
      id: "b2",
      type: "text",
      text: "介绍活动为什么举办、面向谁、希望学生完成什么真实任务。",
    },
    {
      id: "b3",
      type: "agenda",
      title: "09:00-09:30 签到｜09:30-11:00 企业参访｜11:00-12:00 小组任务",
    },
    { id: "b4", type: "heading", title: "你将获得" },
    {
      id: "b5",
      type: "text",
      text: "活动结束后可根据完成情况形成星光计划认证经历、能力证据和项目成果。",
    },
  ],
};

async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  // Local preview pages have no persisted account session. The runtime accepts
  // this role hint only for localhost; deployed environments always use the
  // signed account session and ignore it.
  if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
    headers.set(
      "x-starlight-role",
      workspaceLocation(window.location.pathname, window.location.search).role,
    );
  }
  return fetch(path, {
    ...init,
    headers,
  });
}
function useDialogEscape(close: () => void) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [close]);
}

export default function PlatformApp({
  ...props
}: {
  initialRole: Role;
  initialTab?: string;
  initialItem?: string;
}) {
  return (
    <ToastProvider>
      <PlatformWorkspace {...props} />
    </ToastProvider>
  );
}

function PlatformWorkspace({
  initialRole,
  initialTab,
  initialItem,
}: {
  initialRole: Role;
  initialTab?: string;
  initialItem?: string;
}) {
  const { show } = useToast();
  const [role] = useState<Role>(initialRole),
    [tab, setActiveTab] = useState(
      () => normalizeWorkspaceRoute(initialRole, initialTab).tab,
    ),
    [item, setItem] = useState(initialItem),
    [direction, setDirection] = useState<TransitionDirection>("none"),
    [records, setRecords] = useState<StoredRecord[]>([]),
    [catalog, setCatalog] = useState<StoredRecord[]>([]),
    [platformSettings, setPlatformSettings] = useState<Record<string, string>>({}),
    [orgStatus, setOrgStatus] = useState<string>(""),
    [accountAvatar, setAccountAvatar] = useState<string>(""),
    [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const studentPrivate = useStudentData(role === "student");
  const scrollPositions = useRef(new Map<string, number>());
  const navigationPending = useRef(false);
  const tabOrder = useMemo(() => nav[role].map(([id]) => id), [role]);
  const directionFor = useCallback(
    (current: string, next: string): TransitionDirection =>
      tabOrder.indexOf(next) >= tabOrder.indexOf(current) ? "forward" : "back",
    [tabOrder],
  );
  const navigate = useCallback(
    (nextTab: string, nextItem?: string, preserveSearch = false) => {
      const next = normalizeWorkspaceRoute(role, nextTab).tab;
      if (next === tab && nextItem === item) return;
      scrollPositions.current.set(tab, window.scrollY);
      navigationPending.current = true;
      setDirection(directionFor(tab, next));
      runViewTransition(() => {
        let target = workspacePath(role, next, nextItem);
        if (preserveSearch && next === tab) {
          const params = new URLSearchParams(window.location.search);
          if (nextItem) params.set("item", nextItem); else params.delete("item");
          const search = params.toString();
          target = `${window.location.pathname}${search ? `?${search}` : ""}`;
        }
        window.history.pushState({ role, tab: next, item: nextItem }, "", target);
        setActiveTab(next);
        setItem(nextItem);
      });
    },
    [directionFor, item, role, tab],
  );
  useEffect(() => {
    const onPopState = () => {
      const next = workspaceLocation(window.location.pathname, window.location.search);
      if (next.role !== role || (next.tab === tab && next.item === item)) return;
      scrollPositions.current.set(tab, window.scrollY);
      navigationPending.current = true;
      setDirection(directionFor(tab, next.tab));
      runViewTransition(() => {
        setActiveTab(next.tab);
        setItem(next.item);
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [directionFor, item, role, tab]);
  useEffect(() => {
    if (!navigationPending.current) return;
    navigationPending.current = false;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: scrollPositions.current.get(tab) || 0, behavior: "instant" });
      document.querySelector<HTMLElement>("[data-page-heading]")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab]);
  useEffect(() => {
    Promise.all([
      api("/api/platform").then((r) => { if (!r.ok) throw new Error("个人资料读取失败，请重新登录或重试"); return r.json(); }),
      getPublicCatalog().then(records => ({ records })),
    ])
      .then(([mine, publicData]) => {
        setRecords(mine.records || []);
        setPlatformSettings(mine.settings || {});
        setOrgStatus(mine.organization?.verificationStatus || "");
        setAccountAvatar(mine.account?.avatarUrl || mine.organization?.avatarUrl || "");
        setCatalog(publicData.records as StoredRecord[]);
        setReady(true);
      })
      .catch(() => { setLoadError("资料读取失败，请重试。尚未加载的数据不能被空白资料覆盖。"); setReady(true); });
  }, []);
  const flash = useCallback(
    (message: string) =>
      show(message, /失败|错误|无权|请填写|请先/.test(message) ? "error" : "success"),
    [show],
  );
  const save = async (
    kind: string,
    payload: Record<string, unknown>,
    id?: string,
  ) => {
    if (!ready || loadError) { flash("资料尚未读取完成，请重新加载后再保存"); return null; }
    const response = await api("/api/platform", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: id || String(payload.id || ""),
        kind,
        payload,
        version: id ? records.find((record) => record.id === id)?.version : undefined,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      flash(data.error || "保存失败");
      return null;
    }
    const record = {
      id: data.id,
      kind,
      payload: { ...payload, id: data.id },
      version: Number(data.version || 1),
      updatedAt: new Date().toISOString(),
    };
    setRecords((v) => [record, ...v.filter((x) => x.id !== data.id)]);
    flash(
      kind === "student-profile" || kind === "enterprise-profile"
        ? "资料已保存"
        : payload.reviewStatus === "draft"
        ? "草稿已安全保存"
        : payload.reviewStatus === "approved"
          ? "已发布并同步到学生端"
          : "已提交审核，可在发布中心查看进度",
    );
    return data.id as string;
  };
  const remove = async (id: string) => {
    await api(`/api/platform?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setRecords((v) => v.filter((x) => x.id !== id));
    flash("已删除");
  };
  const upload = async (file: File, purpose = "media") => {
    const form = new FormData();
    form.append("file", file);
    form.append("purpose", purpose);
    const response = await api("/api/files", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) {
      flash(data.error || "上传失败");
      return null;
    }
    flash(purpose === "resume" ? "简历上传成功，仅你自己可见" : "媒体上传成功");
    return data as {
      url: string | null;
      key: string;
      name: string;
      type: string;
      size?: number;
    };
  };
  const studentName = String(
    records.find((r) => r.kind === "student-profile")?.payload.name || studentPrivate.data.userMeta?.name || "同学",
  );
  const enterpriseName = String(
    records.find((r) => r.kind === "enterprise-profile")?.payload.name ||
      "企业工作台",
  );
  const displayAvatar =
    role === "student"
      ? studentPrivate.data.userMeta?.avatarUrl || String(records.find((r) => r.kind === "student-profile")?.payload.avatarUrl || accountAvatar || "")
      : String(records.find((r) => r.kind === "enterprise-profile")?.payload.logo || accountAvatar || "");
  return (
    <div className="platform v2">
      <aside className="side">
        <a href="/" className="side-brand official-side-brand" title="返回官网首页">
          <BrandLogo />
        </a>
        <WorkspaceMenu>
          <nav>
            {nav[role].map(([id, label, glyph]) => (
              <button
                key={id}
                className={tab === id ? "active" : ""}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => navigate(id)}
              >
                <span style={{ fontSize: "12px", opacity: 0.78 }}>{glyph}</span>
                {label}
              </button>
            ))}
          </nav>
          <div className="side-help contact-only">
            <a href="/">← 返回官网</a>
            <a href="mailto:ruthyanghao@hotmail.com">联系项目团队 →</a>
          </div>
          <button className="back" onClick={async () => { await fetch("/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role }) }); location.assign("/"); }}>退出登录</button>
        </WorkspaceMenu>
      </aside>
      <div className="work">
        <header className="topbar fixed-workspace-title">
          <div className="workspace-context" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="v3-avatar-circle" style={{ width: "30px", height: "30px", fontSize: "13px" }}>
              <SafeAvatarImg
                kind={role}
                src={displayAvatar}
                seed={role === "student" ? studentName : enterpriseName}
                alt={role === "student" ? studentName : enterpriseName}
              />
            </span>
            <b>
              {role === "student"
                ? `你好，${studentName}`
                : `你好，${enterpriseName}`}
            </b>
            {role === "student" && studentPrivate.data.userMeta?.isStarPartner && (
              <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>
            )}
            {role === "enterprise" && (
              <span className={`v3-badge ${orgStatus === "verified" ? "v3-badge-official" : "v3-badge-warn"}`}>
                {orgStatus === "verified" ? "✦ 已认证企业" : "企业资质待认证"}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <a href="/" className="v3-btn v3-btn-secondary v3-btn-sm">返回官网 ↗</a>
            <NotificationCenter />
            <div
              className="sync-dot"
              role="img"
              aria-label={ready ? "已同步" : "正在载入"}
            />
          </div>
        </header>
        <main className="workspace">
          <PageTransition
            identity={`${role}-${tab}-${item || "root"}`}
            direction={direction}
            className="workspace-view page-transition"
          >
            {loadError ? <div role="alert"><p>{loadError}</p><button className="primary-btn" onClick={() => window.location.reload()}>重新加载</button></div> : role === "student" ? (
              <StudentSpace
                tab={tab}
                initialItem={item}
                setTab={navigate}
                records={records}
                catalog={catalog}
                save={save}
                upload={upload}
                flash={flash}
                privateData={studentPrivate.data}
                privateLoading={studentPrivate.loading || !ready}
                privateError={studentPrivate.error}
                reloadPrivateData={studentPrivate.reload}
                removeFavorite={studentPrivate.removeFavorite}
                toggleFavorite={studentPrivate.toggleFavorite}
                setReminder={studentPrivate.setReminder}
              />
            ) : (
              <EnterpriseSpace
                tab={tab}
                initialItem={item}
                setTab={navigate}
                records={records}
                settings={platformSettings}
                save={save}
                remove={remove}
                upload={upload}
                flash={flash}
              />
            )}
          </PageTransition>
        </main>
      </div>
    </div>
  );
}

type Notice = { id: string; title: string; body: string; targetUrl?: string; readAt?: string | null; createdAt: string };
function NotificationCenter() {
  const [items, setItems] = useState<Notice[]>([]), [unread, setUnread] = useState(0), [open, setOpen] = useState(false);
  const load = useCallback(() => api("/api/notifications").then(async (response) => {
    if (!response.ok) return;
    const data = await response.json(); setItems(data.notifications || []); setUnread(Number(data.unread || 0));
  }).catch(() => {}), []);
  useEffect(() => { load(); const timer = window.setInterval(load, 60000); return () => window.clearInterval(timer); }, [load]);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState("");
  const readAll = async () => {
    if (marking) return;
    setMarking(true);
    setMarkError("");
    try {
      const response = await api("/api/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ all: true }) });
      if (!response.ok) throw new Error("未能标记为已读，请重试");
      const readAt = new Date().toISOString();
      setItems(value => value.map(item => ({ ...item, readAt: item.readAt || readAt })));
      setUnread(0);
    } catch {
      setMarkError("未能标记为已读，请重试");
    } finally {
      setMarking(false);
    }
  };
  return <div className="notification-center">
    <button className="notification-trigger" aria-expanded={open} aria-label={`通知${unread ? `，${unread} 条未读` : ""}`} onClick={() => setOpen((value) => !value)}>♢{unread > 0 && <b>{unread > 9 ? "9+" : unread}</b>}</button>
    {open && <section className="notification-panel" aria-label="通知中心">
      <header><div><small>NOTIFICATIONS</small><h2>通知中心</h2></div><button disabled={!unread || marking} onClick={readAll}>{marking ? "正在标记…" : "全部已读"}</button></header>
      {markError && <p className="notification-empty" role="alert">{markError}</p>}
      {items.length ? items.map((item) => <a className={item.readAt ? "" : "unread"} key={item.id} href={item.targetUrl || "/workspace"}><b>{item.title}</b><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString("zh-CN")}</small></a>) : <p className="notification-empty">暂无通知</p>}
    </section>}
  </div>;
}

function Title({
  eyebrow,
  title,
  desc,
  action,
}: {
  eyebrow: string;
  title: string;
  desc: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-title" data-page-heading tabIndex={-1}>
      <div>
        <small>{eyebrow}</small>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {action}
    </div>
  );
}
function StudentSpace({
  tab,
  initialItem,
  setTab,
  records,
  catalog,
  save,
  upload,
  flash,
  privateData,
  privateLoading,
  privateError,
  reloadPrivateData,
  removeFavorite,
  toggleFavorite,
  setReminder,
}: {
  tab: string;
  initialItem?: string;
  setTab: (s: string, item?: string, preserveSearch?: boolean) => void;
  records: StoredRecord[];
  catalog: StoredRecord[];
  save: (
    k: string,
    p: Record<string, unknown>,
    i?: string,
  ) => Promise<string | null>;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
  flash: (s: string) => void;
  privateData: StudentPrivateData;
  privateLoading: boolean;
  privateError: string;
  reloadPrivateData: () => void;
  removeFavorite: (favorite: StudentFavorite) => Promise<void>;
  toggleFavorite: (targetType: "job" | "activity" | "content", targetId: string, snapshot: Record<string, unknown>) => Promise<boolean>;
  setReminder: (sourceId: string, enabled: boolean) => Promise<void>;
}) {
  const allJobs = mergeCatalogRecords<Job>(catalog, jobs, "job");
  const allActivities = mergeCatalogRecords<Activity>(catalog, activities, "activity");
  const allContents = mergeCatalogRecords<ContentItem>(catalog, contents, "content");
  if (tab === "overview")
    return (
      <StudentOverviewView
        onNavigate={setTab}
        allJobs={allJobs}
        allActivities={allActivities}
        allContents={allContents}
        profile={records.find((record) => record.kind === "student-profile")}
        privateData={privateData}
        privateLoading={privateLoading}
        privateError={privateError}
        onReload={reloadPrivateData}
        onRemoveFavorite={removeFavorite}
      />
    );
  const studentProfileRecord = records.find((r) => r.kind === "student-profile");
  if (tab === "opportunities")
    return (
      <OpportunityBrowserView
        allJobs={allJobs}
        initialItem={initialItem}
        favorites={privateData.favorites}
        studentProfile={studentProfileRecord?.payload}
        isStarPartner={privateData.userMeta?.isStarPartner}
        onNavigate={setTab}
        onToggleFavorite={toggleFavorite}
        flash={flash}
      />
    );
  if (tab === "activities")
    return <ActivityExperienceView activities={allActivities} initialItem={initialItem} profile={studentProfileRecord?.payload || {}} favorites={privateData.favorites} calendar={privateData.calendar} onNavigate={setTab} onToggleFavorite={toggleFavorite} onToggleReminder={async (sourceId, enabled) => { try { await setReminder(sourceId, enabled); flash(enabled ? "活动提醒已开启" : "活动提醒已关闭"); } catch (error) { flash(error instanceof Error ? error.message : "提醒设置失败"); } }} onPrivateReload={reloadPrivateData} flash={flash} />;
  if (tab === "content")
    return <LearningCenterView items={allContents} initialItem={initialItem} favorites={privateData.favorites} onNavigate={setTab} onToggleFavorite={toggleFavorite} flash={flash} />;
  return (
    <StudentProfileView
      record={studentProfileRecord}
      experiences={privateData.experiences}
      userMeta={privateData.userMeta}
      privateLoading={privateLoading}
      privateError={privateError}
      reloadPrivateData={reloadPrivateData}
      saveRecord={(payload, id) => save("student-profile", payload, id)}
      upload={upload}
      flash={flash}
    />
  );
}

function EnterpriseSpace({
  tab,
  initialItem,
  setTab,
  records,
  settings,
  save,
  remove,
  upload,
  flash,
}: {
  tab: string;
  initialItem?: string;
  setTab: (s: string, item?: string, preserveSearch?: boolean) => void;
  records: StoredRecord[];
  settings?: Record<string, string>;
  save: (
    k: string,
    p: Record<string, unknown>,
    i?: string,
  ) => Promise<string | null>;
  remove: (id: string) => Promise<void>;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
  flash: (s: string) => void;
}) {
  const positions = records.filter((r) => r.kind === "job");
  const enterpriseProfile = records.find(
    (record) => record.kind === "enterprise-profile",
  );
  const companyName = String(enterpriseProfile?.payload.name || "");

  if (tab === "students")
    return (
      <EnterpriseTalentPool
        companyName={companyName}
        onNavigateProfile={() => setTab("profile")}
        flash={flash}
      />
    );
  if (tab === "positions")
    return (
      <>
        <EnterprisePublisher
          kind="job"
          title="发布实习"
          desc="创建与管理企业实习职位（含 HR 投递邮箱），提交后经星光计划审核端审核通过即可公开展示。"
          records={positions}
          save={save}
          remove={remove}
          upload={upload}
          flash={flash}
          initialItem={initialItem}
          tab={tab}
          onNavigate={setTab}
        />
        <EnterpriseInternshipCertDesk
          jobs={positions.map((p) => ({ id: p.id, title: String(p.payload.title || "实习岗位") }))}
          flash={flash}
        />
      </>
    );
  if (tab === "activities") {
    if (settings?.enterprise_activity_enabled === "false") {
      return (
        <section className="v3-surface-card" style={{ textAlign: "center", padding: "56px 24px" }}>
          <span className="v3-badge v3-badge-neutral" style={{ margin: "0 auto" }}>COMING SOON</span>
          <h2 style={{ margin: "10px 0 6px", fontSize: "22px", color: "#18303a" }}>企业活动发布模块 · 敬请期待</h2>
          <p style={{ margin: "0 auto", maxWidth: "460px", fontSize: "14px", color: "#557078", lineHeight: 1.7 }}>
            当前平台正集中升级训练营与共创营协同体验，企业自主发布活动模块暂未开放。如需与星光计划联合发起共创营，请联系项目团队。
          </p>
        </section>
      );
    }
    return (
      <>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "8px" }}>
          <button type="button" className="v3-btn v3-btn-teal-outline v3-btn-sm" onClick={() => setTab("registrations")}>
            查看本方活动报名审核与结营认证 →
          </button>
        </div>
        <EnterprisePublisher
          kind="activity"
          title="发布活动"
          desc="使用公众号级图文编辑器配置训练营、共创营或企业活动，设计自定义报名表，提交审核通过后公开招募。"
          records={records.filter((r) => r.kind === "activity")}
          save={save}
          remove={remove}
          upload={upload}
          flash={flash}
          initialItem={initialItem}
          tab={tab}
          onNavigate={setTab}
        />
      </>
    );
  }
  if (tab === "content")
    return (
      <>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "8px" }}>
          <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setTab("feedback")}>
            查看学生评论与互动管理 →
          </button>
        </div>
        <EnterprisePublisher
          kind="content"
          title="发布内容"
          desc="使用微信公众号级图文与视频编辑器创作行业洞察与实践干货，经审核端审核通过后公开展示。"
          records={records.filter((r) => r.kind === "content")}
          save={save}
          remove={remove}
          upload={upload}
          flash={flash}
          initialItem={initialItem}
          tab={tab}
          onNavigate={setTab}
        />
      </>
    );
  if (tab === "feedback") return <><div style={{ marginBottom: "10px" }}><button type="button" className="v3-link-btn" onClick={() => setTab("content")}>← 返回发布内容</button></div><PublisherFeedbackDesk flash={flash} /></>;
  if (tab === "registrations") return <><div style={{ marginBottom: "10px" }}><button type="button" className="v3-link-btn" onClick={() => setTab("activities")}>← 返回发布活动</button></div><ChallengeReviewDesk scope="enterprise" /><EnterpriseRegistrations /></>;
  return (
    <EnterpriseProfile
      key={enterpriseProfile?.id || "new-enterprise-profile"}
      record={enterpriseProfile}
      save={save}
      upload={upload}
    />
  );
}

type ManagedComment = {
  id: string;
  contentId: string;
  contentTitle: string;
  authorName: string;
  body: string;
  replyBody?: string;
  repliedBy?: string;
  repliedAt?: string | null;
  createdAt: string;
};

function PublisherFeedbackDesk({ flash }: { flash: (message: string) => void }) {
  const [comments, setComments] = useState<ManagedComment[]>([]),
    [selected, setSelected] = useState<ManagedComment | null>(null),
    [reply, setReply] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("pending"),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setSelected(null);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [selected]);
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api("/api/social?scope=publisher");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "评论读取失败");
      setComments(data.comments || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "评论读取失败");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    api("/api/social?scope=publisher")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "评论读取失败");
        if (active) setComments(data.comments || []);
      })
      .catch((loadError) => {
        if (active)
          setError(loadError instanceof Error ? loadError.message : "评论读取失败");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);
  const shown = comments.filter((comment) => {
    const matchesStatus =
      status === "all" ||
      (status === "pending" ? !comment.replyBody : Boolean(comment.replyBody));
    const text = `${comment.contentTitle} ${comment.authorName} ${comment.body}`.toLowerCase();
    return matchesStatus && (!query.trim() || text.includes(query.trim().toLowerCase()));
  });
  const act = async (action: "reply" | "delete") => {
    if (!selected || saving) return;
    if (action === "reply" && reply.trim().length < 2)
      return flash("请填写至少 2 个字的回复");
    if (action === "delete" && !window.confirm("确定删除这条评论吗？删除后学生端将不再显示。"))
      return;
    setSaving(true);
    const response = await api("/api/social", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        commentId: selected.id,
        action,
        reply: reply.trim(),
        scope: "publisher",
      }),
    });
    const data = await response.json();
    setSaving(false);
    if (!response.ok) return flash(data.error || "处理失败");
    flash(action === "reply" ? "回复已同步到学生端" : "评论已删除");
    setSelected(null);
    setReply("");
    await load();
  };
  return (
    <>
      <Title eyebrow="CONTENT FEEDBACK" title="互动管理" desc="" />
      <section className="feedback-summary">
        <div><small>待回复</small><b>{comments.filter((comment) => !comment.replyBody).length}</b></div>
        <div><small>已回复</small><b>{comments.filter((comment) => comment.replyBody).length}</b></div>
        <div><small>全部评论</small><b>{comments.length}</b></div>
      </section>
      <section className="feedback-toolbar">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索内容、学生或评论" />
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="pending">待回复</option>
          <option value="replied">已回复</option>
          <option value="all">全部评论</option>
        </select>
        <button onClick={load}>刷新</button>
      </section>
      {loading ? (
        <div className="admin-empty">正在读取互动数据…</div>
      ) : error ? (
        <div className="admin-empty"><b>读取失败</b><p>{error}</p><button onClick={load}>重试</button></div>
      ) : shown.length === 0 ? (
        <div className="admin-empty"><b>当前没有需要处理的评论</b><p>学生在企业发布的成长内容下留言后，会出现在这里。</p></div>
      ) : (
        <div className="feedback-list">
          {shown.map((comment) => (
            <button key={comment.id} onClick={() => { setSelected(comment); setReply(comment.replyBody || ""); }}>
              <span><b>{comment.contentTitle}</b><small>{new Date(comment.createdAt).toLocaleString("zh-CN")}</small></span>
              <p><strong>{comment.authorName}</strong>{comment.body}</p>
              <em>{comment.replyBody ? "已回复" : "待回复"}</em>
            </button>
          ))}
        </div>
      )}
      <SidePanel
        open={Boolean(selected)}
        title={selected?.contentTitle || "评论处理"}
        description={selected ? `${selected.authorName} · ${new Date(selected.createdAt).toLocaleString("zh-CN")}` : undefined}
        dirty={Boolean(selected && reply !== (selected.replyBody || ""))}
        onClose={() => setSelected(null)}
        footer={selected ? <div className="feedback-panel-actions"><button className="danger-text-btn" disabled={saving} onClick={() => act("delete")}>删除评论</button><button className="primary-btn" disabled={saving || reply.trim().length < 2} onClick={() => act("reply")}>{saving ? "正在处理…" : "发布回复"}</button></div> : null}
      >
        {selected ? <div className="feedback-panel-content"><article><b>{selected.authorName}</b><p>{selected.body}</p><small>{new Date(selected.createdAt).toLocaleString("zh-CN")}</small></article><label>发布方回复<textarea rows={7} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="回应问题、补充说明或给出下一步指引" /></label></div> : null}
      </SidePanel>
    </>
  );
}

export function EnterpriseOverview({
  records,
  setTab,
}: {
  records: StoredRecord[];
  setTab: (tab: string, item?: string, preserveSearch?: boolean) => void;
}) {
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]),
    [registrationReady, setRegistrationReady] = useState(false);
  useEffect(() => {
    api("/api/registrations?scope=publisher")
      .then((response) => response.json())
      .then((data) => setRegistrations(data.registrations || []))
      .catch(() => setRegistrations([]))
      .finally(() => setRegistrationReady(true));
  }, []);

  const publicRecords = records.filter((record) =>
      ["job", "activity", "content"].includes(record.kind),
    ),
    pending = publicRecords.filter(
      (record) =>
        String(record.payload.reviewStatus || "pending") === "pending",
    ),
    drafts = publicRecords.filter(
      (record) => record.payload.reviewStatus === "draft",
    ),
    approved = publicRecords.filter(
      (record) => record.payload.reviewStatus === "approved",
    ),
    rejected = publicRecords.filter(
      (record) => record.payload.reviewStatus === "rejected",
    ),
    pendingRegistrations = registrations.filter((item) =>
      ["pending", "registered"].includes(item.status),
    ),
    profile = records.find((record) => record.kind === "enterprise-profile"),
    profileFields = ["name", "industry", "city", "intro", "website", "logo"],
    completedProfileFields = profileFields.filter((field) =>
      String(profile?.payload[field] || "").trim(),
    ).length,
    profileCompleteness = Math.round(
      (completedProfileFields / profileFields.length) * 100,
    ),
    latest = [...publicRecords]
      .sort((a, b) =>
        String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")),
      )
      .slice(0, 5),
    totalTasks =
      pendingRegistrations.length +
      rejected.length +
      (profileCompleteness < 100 ? 1 : 0);

  const kindName = (kind: string) =>
    kind === "job" ? "机会" : kind === "activity" ? "活动" : "内容";
  const statusMeta = (status: unknown) => {
    if (status === "approved")
      return { label: "已公开", className: "approved" };
    if (status === "rejected")
      return { label: "需修改", className: "rejected" };
    if (status === "draft")
      return { label: "草稿", className: "draft" };
    return { label: "审核中", className: "pending" };
  };
  const openRecord = (record: StoredRecord) => {
    const targetTab = record.kind === "job"
        ? "positions"
        : record.kind === "activity"
          ? "activities"
          : "content";
    setTab(targetTab, record.id);
  };

  return (
    <>
      <Title
        eyebrow="ENTERPRISE WORKBENCH"
        title="工作台"
        desc="集中查看发布进度、报名待办与企业资料状态。"
        action={
          <div className="workbench-primary-actions">
            <button
              className="outline-btn"
              onClick={() => setTab("registrations")}
            >
              查看报名
            </button>
            <button className="primary-btn" onClick={() => setTab("positions")}>
              ＋ 发布机会
            </button>
          </div>
        }
      />

      <section className="workbench-welcome">
        <div>
          <span className="workbench-kicker">今日工作概览</span>
          <h2>
            {totalTasks
              ? `有 ${totalTasks} 项工作需要处理`
              : "当前工作均已处理"}
          </h2>
          <p>
            {pendingRegistrations.length
              ? `${pendingRegistrations.length} 份活动报名等待审核，请优先处理。`
              : "暂无待审核报名，可继续发布新的机会、活动或成长内容。"}
          </p>
        </div>
        <div className="workbench-welcome-art" aria-hidden="true">
          <span>星</span>
          <i />
          <b>STAR PLAN</b>
        </div>
      </section>

      <section className="workbench-metrics" aria-label="企业运营概览">
        <button onClick={() => setTab("positions")}>
          <span>已提交内容</span>
          <b>{publicRecords.length}</b>
          <small>机会、活动与内容</small>
          <i>查看发布管理 →</i>
        </button>
        <button onClick={() => setTab("registrations")}>
          <span>待审核报名</span>
          <b>{registrationReady ? pendingRegistrations.length : "—"}</b>
          <small>需要企业确认结果</small>
          <i>进入报名审核 →</i>
        </button>
        <button onClick={() => setTab("activities")}>
          <span>审核中</span>
          <b>{pending.length}</b>
          <small>等待平台审核</small>
          <i>查看审核进度 →</i>
        </button>
        <button onClick={() => setTab("profile")}>
          <span>资料完整度</span>
          <b>{profileCompleteness}%</b>
          <small>
            {profileCompleteness === 100
              ? "企业资料已完善"
              : "完善后提升品牌展示"}
          </small>
          <i>维护企业资料 →</i>
        </button>
      </section>

      <div className="workbench-main-grid">
        <section className="workbench-card task-center">
          <div className="workbench-card-head">
            <div>
              <small>ACTION CENTER</small>
              <h2>待办事项</h2>
            </div>
            <span>{totalTasks} 项</span>
          </div>
          <div className="task-list">
            {pendingRegistrations.length > 0 && (
              <button onClick={() => setTab("registrations")}>
                <i className="task-icon urgent">审</i>
                <span>
                  <b>审核学生报名</b>
                  <small>{pendingRegistrations.length} 份报名等待确认</small>
                </span>
                <em>立即处理 →</em>
              </button>
            )}
            {rejected.length > 0 && (
              <button onClick={() => openRecord(rejected[0])}>
                <i className="task-icon warning">改</i>
                <span>
                  <b>修改退回内容</b>
                  <small>
                    {rejected.length} 条发布内容需要根据审核意见调整
                  </small>
                </span>
                <em>查看意见 →</em>
              </button>
            )}
            {profileCompleteness < 100 && (
              <button onClick={() => setTab("profile")}>
                <i className="task-icon profile">企</i>
                <span>
                  <b>完善企业资料</b>
                  <small>
                    当前完成 {profileCompleteness}%，补充品牌信息与企业介绍
                  </small>
                </span>
                <em>继续完善 →</em>
              </button>
            )}
            {totalTasks === 0 && (
              <div className="task-empty">
                <b>✓</b>
                <span>暂无待办事项</span>
                <small>新的报名或审核反馈会出现在这里。</small>
              </div>
            )}
          </div>
        </section>

        <section className="workbench-card publish-overview">
          <div className="workbench-card-head">
            <div>
              <small>PUBLISHING STATUS</small>
              <h2>发布状态</h2>
            </div>
            <button onClick={() => setTab("content")}>发布内容</button>
          </div>
          <div className="status-summary">
            <article>
              <span className="status-dot draft" />
              <b>{drafts.length}</b>
              <small>草稿</small>
            </article>
            <article>
              <span className="status-dot approved" />
              <b>{approved.length}</b>
              <small>已公开</small>
            </article>
            <article>
              <span className="status-dot pending" />
              <b>{pending.length}</b>
              <small>审核中</small>
            </article>
            <article>
              <span className="status-dot rejected" />
              <b>{rejected.length}</b>
              <small>需修改</small>
            </article>
          </div>
          <div
            className="status-progress"
            aria-label={`已公开 ${approved.length} 条，共 ${publicRecords.length} 条`}
          >
            <span
              style={{
                width: `${publicRecords.length ? Math.round((approved.length / publicRecords.length) * 100) : 0}%`,
              }}
            />
          </div>
          <p>审核通过的内容会自动进入学生端对应栏目。</p>
        </section>
      </div>

      <section className="workbench-card recent-publishing">
        <div className="workbench-card-head">
          <div>
            <small>RECENT UPDATES</small>
            <h2>最近发布</h2>
          </div>
          <button onClick={() => setTab("positions")}>查看全部</button>
        </div>
        {latest.length ? (
          <div className="recent-publishing-table">
            <div className="recent-publishing-row head" aria-hidden="true">
              <span>名称</span>
              <span>类型</span>
              <span>更新时间</span>
              <span>状态</span>
              <span />
            </div>
            {latest.map((record) => {
              const status = statusMeta(record.payload.reviewStatus);
              return (
                <button
                  className="recent-publishing-row"
                  key={record.id}
                  onClick={() => openRecord(record)}
                >
                  <strong>
                    {String(record.payload.title || "未命名内容")}
                  </strong>
                  <span>{kindName(record.kind)}</span>
                  <span>
                    {record.updatedAt
                      ? new Date(record.updatedAt).toLocaleDateString("zh-CN")
                      : "刚刚"}
                  </span>
                  <span className={`workbench-status ${status.className}`}>
                    {status.label}
                  </span>
                  <em>查看 →</em>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="workbench-empty">
            <b>开始建立企业在星光计划中的内容资产</b>
            <p>发布第一条实习机会、成长活动或专业内容。</p>
            <button className="primary-btn" onClick={() => setTab("positions")}>
              发布第一条机会
            </button>
          </div>
        )}
      </section>
    </>
  );
}

type RegistrationItem = {
  id: string;
  activityId: string;
  activityTitle: string;
  answers: Record<string, string>;
  formFields?: RegistrationField[];
  status: "pending" | "approved" | "rejected" | string;
  reviewNote?: string;
  reviewedAt?: string | null;
  createdAt: string;
};

function EnterpriseRegistrations() {
  const [items, setItems] = useState<RegistrationItem[]>([]),
    [loading, setLoading] = useState(true),
    [selected, setSelected] = useState<RegistrationItem | null>(null),
    [notice, setNotice] = useState(""),
    [loadError, setLoadError] = useState(""),
    [query, setQuery] = useState(""),
    [statusFilter, setStatusFilter] = useState("all"),
    [activityFilter, setActivityFilter] = useState("all"),
    [sortOrder, setSortOrder] = useState("newest"),
    [selectedIds, setSelectedIds] = useState<string[]>([]),
    [bulkNote, setBulkNote] = useState(""),
    [bulkSaving, setBulkSaving] = useState(false);
  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await api("/api/registrations?scope=publisher");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "读取失败");
      setItems(data.registrations || []);
      setSelectedIds([]);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "报名数据读取失败");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    api("/api/registrations?scope=publisher")
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setItems(data.registrations || []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError("报名数据读取失败，请刷新重试");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const review = async (
    ids: string[],
    decision: "approved" | "rejected",
    note: string,
  ) => {
    const response = await api("/api/registrations", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ registrationIds: ids, decision, note }),
    });
    const data = await response.json();
    if (!response.ok) {
      setNotice(data.error || "审核失败");
      return false;
    }
    setNotice(
      decision === "approved"
        ? `已通过 ${ids.length} 份报名`
        : `已退回 ${ids.length} 份报名`,
    );
    setItems((current) =>
      current.map((item) =>
        ids.includes(item.id)
          ? {
              ...item,
              status: decision,
              reviewNote:
                note.trim() ||
                (decision === "approved" ? "企业确认报名通过" : ""),
              reviewedAt: new Date().toISOString(),
            }
          : item,
      ),
    );
    setSelected(null);
    setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
    return true;
  };
  const decide = async (
    item: RegistrationItem,
    decision: "approved" | "rejected",
    note: string,
  ) => {
    await review([item.id], decision, note);
  };
  const pending = items.filter(
      (item) => item.status === "pending" || item.status === "registered",
    ).length,
    approved = items.filter((item) => item.status === "approved").length,
    rejected = items.filter((item) => item.status === "rejected").length,
    activityCount = new Set(items.map((item) => item.activityTitle)).size,
    approvalRate = items.length
      ? Math.round((approved / items.length) * 100)
      : 0,
    latest = items.slice(0, 3),
    activityStats = Object.entries(
      items.reduce(
        (acc, item) => {
          acc[item.activityTitle] = (acc[item.activityTitle] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
    ).sort((a, b) => b[1] - a[1]),
    activityNames = activityStats.map(([title]) => title);
  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return items
      .filter(
        (item) =>
          statusFilter === "all" ||
          (statusFilter === "pending"
            ? item.status === "pending" || item.status === "registered"
            : item.status === statusFilter),
      )
      .filter(
        (item) =>
          activityFilter === "all" || item.activityTitle === activityFilter,
      )
      .filter((item) =>
        `${item.answers.name || ""} ${item.answers.school || ""} ${item.answers.phone || ""} ${item.answers.email || ""}`
          .toLowerCase()
          .includes(normalizedQuery),
      )
      .sort((a, b) =>
        sortOrder === "oldest"
          ? String(a.createdAt).localeCompare(String(b.createdAt))
          : String(b.createdAt).localeCompare(String(a.createdAt)),
      );
  }, [activityFilter, items, query, sortOrder, statusFilter]);
  const selectableIds = filteredItems
    .filter((item) => item.status === "pending" || item.status === "registered")
    .map((item) => item.id);
  const allSelectableChecked =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedIds.includes(id));
  const toggleAll = () =>
    setSelectedIds((current) =>
      allSelectableChecked
        ? current.filter((id) => !selectableIds.includes(id))
        : [...new Set([...current, ...selectableIds])],
    );
  const batchReview = async (decision: "approved" | "rejected") => {
    if (!selectedIds.length) return;
    if (decision === "rejected" && !bulkNote.trim()) {
      setNotice("批量退回时请填写统一原因");
      return;
    }
    setBulkSaving(true);
    const ok = await review(selectedIds, decision, bulkNote);
    if (ok) setBulkNote("");
    setBulkSaving(false);
  };
  const exportCsv = () => {
    if (!filteredItems.length) {
      setNotice("当前没有可导出的报名数据");
      return;
    }
    const headers = [
      "活动",
      "姓名",
      "联系电话",
      "邮箱",
      "学校/专业",
      "报名状态",
      "审核意见",
      "提交时间",
      "完整报名信息",
    ];
    const csvEscape = (value: unknown) =>
      `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = filteredItems.map((item) =>
      [
        item.activityTitle,
        item.answers.name || "",
        item.answers.phone || "",
        item.answers.email || "",
        item.answers.school || "",
        item.status === "approved"
          ? "已通过"
          : item.status === "rejected"
            ? "已退回"
            : "待确认",
        item.reviewNote || "",
        new Date(item.createdAt).toLocaleString("zh-CN"),
        Object.entries(item.answers)
          .map(([key, value]) => `${answerLabel(key, item.formFields)}：${answerText(value, item.formFields?.find(f => f.id === key))}`)
          .join("；"),
      ]
        .map(csvEscape)
        .join(","),
    );
    const blob = new Blob(
      [`\uFEFF${[headers.join(","), ...rows].join("\n")}`],
      {
        type: "text/csv;charset=utf-8",
      },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `星光计划_活动报名数据_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`已导出当前筛选结果，共 ${filteredItems.length} 条报名`);
  };
  return (
    <>
      <Title
        eyebrow="REGISTRATION DATA"
        title="活动报名审核"
        desc="查看当前企业活动的学生报名，完成筛选、审核、结果记录与数据导出。"
        action={
          <div className="registration-toolbar">
            <button
              className="v3-btn v3-btn-teal-outline"
              onClick={async () => {
                const approvedIds = filteredItems.filter((r) => r.status === "approved").map((r) => r.id);
                if (!approvedIds.length) {
                  setNotice("当前筛选列表中暂无已通过报名的学员可完结认证");
                  return;
                }
                const res = await api("/api/registrations", {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    action: "complete-activity",
                    scope: "enterprise",
                    registrationIds: approvedIds,
                    closeActivity: false,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) setNotice(data.error || "完结认证失败");
                else {
                  setNotice(`已为 ${data.certifiedCount || approvedIds.length} 名已通过学员点亮「✦ 星光计划官方认证」活动画像！`);
                  load();
                }
              }}
            >
              ✦ 活动完结 · 授予已通过学员官方画像
            </button>
            <button className="outline-btn" onClick={load}>
              刷新数据
            </button>
            <button className="primary-btn" onClick={exportCsv}>
              导出筛选结果
            </button>
          </div>
        }
      />
      <section className="registration-filterbar" aria-label="报名筛选条件">
        <label className="registration-search">
          <span>搜索学生</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="姓名、学校、电话或邮箱"
          />
        </label>
        <label>
          <span>活动</span>
          <select
            value={activityFilter}
            onChange={(event) => setActivityFilter(event.target.value)}
          >
            <option value="all">全部活动</option>
            {activityNames.map((name) => (
              <option value={name} key={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>状态</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">全部状态</option>
            <option value="pending">待确认</option>
            <option value="approved">已通过</option>
            <option value="rejected">已退回</option>
          </select>
        </label>
        <label>
          <span>排序</span>
          <select
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
          >
            <option value="newest">最新报名优先</option>
            <option value="oldest">最早报名优先</option>
          </select>
        </label>
        <b>当前显示 {filteredItems.length} 条</b>
      </section>
      <section className="registration-analytics">
        <div className="registration-summary visual-summary">
          <span>
            <small>总报名</small>
            <b>{items.length}</b>
          </span>
          <span>
            <small>待确认</small>
            <b>{pending}</b>
          </span>
          <span>
            <small>已通过</small>
            <b>{approved}</b>
          </span>
          <span>
            <small>已退回</small>
            <b>{rejected}</b>
          </span>
          <span>
            <small>通过率</small>
            <b>{approvalRate}%</b>
          </span>
          <span>
            <small>活动数</small>
            <b>{activityCount}</b>
          </span>
        </div>
        <div className="registration-visual-grid">
          <article className="registration-chart-card">
            <div>
              <small>报名可视化</small>
              <h2>报名来源分布</h2>
            </div>
            {activityStats.length ? (
              activityStats.slice(0, 5).map(([title, count]) => (
                <p key={title}>
                  <span>{title}</span>
                  <i>
                    <em
                      style={{
                        width: `${Math.max(12, (count / Math.max(1, items.length)) * 100)}%`,
                      }}
                    />
                  </i>
                  <b>{count}</b>
                </p>
              ))
            ) : (
              <p className="empty-line">等待学生提交报名后生成分布图</p>
            )}
          </article>
          <article className="registration-latest-card">
            <div>
              <small>LATEST</small>
              <h2>最新报名</h2>
            </div>
            {latest.length ? (
              latest.map((item) => (
                <button key={item.id} onClick={() => setSelected(item)}>
                  <b>{item.answers.name || "未填写姓名"}</b>
                  <span>{item.activityTitle}</span>
                  <em>
                    {item.status === "approved"
                      ? "已通过"
                      : item.status === "rejected"
                        ? "已退回"
                        : "待确认"}
                  </em>
                </button>
              ))
            ) : (
              <p className="empty-line">暂无最新报名</p>
            )}
          </article>
        </div>
      </section>
      {notice && <p className="admin-notice">{notice}</p>}
      {loadError && (
        <div className="registration-load-error" role="alert">
          <span>{loadError}</span>
          <button onClick={load}>重新加载</button>
        </div>
      )}
      {selectedIds.length > 0 && (
        <section className="registration-bulkbar">
          <div>
            <b>已选择 {selectedIds.length} 份待审核报名</b>
            <button onClick={() => setSelectedIds([])}>取消选择</button>
          </div>
          <label>
            <span>统一审核意见</span>
            <input
              value={bulkNote}
              onChange={(event) => setBulkNote(event.target.value)}
              placeholder="通过时选填，退回时必填"
            />
          </label>
          <button
            className="bulk-reject"
            disabled={bulkSaving}
            onClick={() => batchReview("rejected")}
          >
            批量退回
          </button>
          <button
            className="bulk-approve"
            disabled={bulkSaving}
            onClick={() => batchReview("approved")}
          >
            批量通过
          </button>
        </section>
      )}
      {loading ? (
        <div className="admin-empty">正在读取报名数据…</div>
      ) : items.length === 0 ? (
        <div className="empty-publisher">
          <b>☷</b>
          <h2>还没有学生报名</h2>
          <p>
            学生完成任一活动报名表后，会出现在这里供活动发布方审核。
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="publisher-no-results">
          <b>没有符合当前筛选条件的报名</b>
          <p>可清除关键词，或切换活动和审核状态。</p>
          <button
            onClick={() => {
              setQuery("");
              setActivityFilter("all");
              setStatusFilter("all");
            }}
          >
            清除筛选
          </button>
        </div>
      ) : (
        <div className="registration-table enterprise-registration-table">
          <div className="registration-row head">
            <label aria-label="选择当前页面全部待审核报名">
              <input
                type="checkbox"
                checked={allSelectableChecked}
                onChange={toggleAll}
              />
            </label>
            <b>活动</b>
            <b>学生</b>
            <b>学校 / 联系方式</b>
            <b>提交时间</b>
            <b>报名状态</b>
            <b>审核</b>
          </div>
          {filteredItems.map((item) => (
            <div className="registration-row" key={item.id}>
              <label
                aria-label={`选择 ${item.answers.name || "该学生"} 的报名`}
              >
                {(item.status === "pending" ||
                  item.status === "registered") && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onChange={() =>
                      setSelectedIds((current) =>
                        current.includes(item.id)
                          ? current.filter((id) => id !== item.id)
                          : [...current, item.id],
                      )
                    }
                  />
                )}
              </label>
              <strong>{item.activityTitle}</strong>
              <span className="registration-student-name">
                <b>{item.answers.name || "未填写姓名"}</b>
                <small>{item.answers.email || "未填写邮箱"}</small>
              </span>
              <span className="registration-contact">
                <b>{item.answers.school || "未填写学校"}</b>
                <small>{item.answers.phone || "未填写电话"}</small>
              </span>
              <span className="registration-created-at">
                {new Date(item.createdAt).toLocaleDateString("zh-CN")}
                <small>
                  {new Date(item.createdAt).toLocaleTimeString("zh-CN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </span>
              <span className={`registration-state ${item.status}`}>
                {item.status === "approved"
                  ? "已通过"
                  : item.status === "rejected"
                    ? "已退回"
                    : "待确认"}
              </span>
              <button onClick={() => setSelected(item)}>
                {item.status === "pending" || item.status === "registered"
                  ? "查看并审核"
                  : "查看结果"}
              </button>
            </div>
          ))}
        </div>
      )}
      {selected && (
        <RegistrationDetail
          item={selected}
          onClose={() => setSelected(null)}
          onDecision={(decision, note) => decide(selected, decision, note)}
        />
      )}
    </>
  );
}

function RegistrationDetail({
  item,
  onClose,
  onDecision,
}: {
  item: RegistrationItem;
  onClose: () => void;
  onDecision?: (
    decision: "approved" | "rejected",
    note: string,
  ) => Promise<void>;
}) {
  const [note, setNote] = useState(item.reviewNote || ""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const decide = async (decision: "approved" | "rejected") => {
    if (decision === "rejected" && !note.trim()) {
      setError("退回时请填写原因");
      return;
    }
    setSaving(true);
    await onDecision?.(decision, note);
    setSaving(false);
  };
  const pending = item.status === "pending" || item.status === "registered";
  return (
    <SidePanel open title={`${item.answers.name || "未填写姓名"} · 报名详情`} description={item.activityTitle} dirty={pending && Boolean(note !== (item.reviewNote || ""))} onClose={onClose}>
      <div className="registration-detail registration-detail-panel">
        <header className="registration-detail-header">
          <span>{String(item.answers.name || "学生").slice(0, 1)}</span>
          <div>
            <small>REGISTRATION REVIEW</small>
            <h1>{item.answers.name || "未填写姓名"}</h1>
            <p>{item.activityTitle}</p>
          </div>
          <b className={`registration-state ${item.status}`}>
            {pending
              ? "待确认"
              : item.status === "approved"
                ? "已通过"
                : "已退回"}
          </b>
        </header>
        <section className="registration-detail-meta">
          <p>
            <small>提交时间</small>
            <b>{new Date(item.createdAt).toLocaleString("zh-CN")}</b>
          </p>
          <p>
            <small>学校与专业</small>
            <b>{item.answers.school || "未填写"}</b>
          </p>
          <p>
            <small>联系方式</small>
            <b>{item.answers.phone || item.answers.email || "未填写"}</b>
          </p>
        </section>
        <div className="registration-answer-grid">
          {Object.entries(item.answers).map(([key, value]) => (
            <p key={key}>
              <b>{answerLabel(key, item.formFields)}</b>
              <span>{answerText(value, item.formFields?.find(f => f.id === key)) || "未填写"}</span>
            </p>
          ))}
        </div>
        {pending && onDecision ? (
          <section className="registration-decision-panel">
            <label className="registration-review-note">
              <span>企业审核意见</span>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setError("");
                }}
                placeholder="通过时可填写提醒；退回时必须说明原因"
              />
            </label>
            <div className="review-note-templates">
              <span>快捷填写：</span>
              <button
                onClick={() => setNote("报名信息完整，请留意后续活动通知。")}
              >
                信息完整
              </button>
              <button
                onClick={() =>
                  setNote("请补充学校、专业和年级信息后重新提交。")
                }
              >
                补充学业信息
              </button>
              <button
                onClick={() =>
                  setNote("请检查联系电话或邮箱，确保活动团队可以联系到你。")
                }
              >
                检查联系方式
              </button>
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="registration-review-actions">
              <button disabled={saving} onClick={() => decide("rejected")}>
                退回修改
              </button>
              <button
                disabled={saving}
                className="approve"
                onClick={() => decide("approved")}
              >
                确认通过
              </button>
            </div>
          </section>
        ) : (
          <p className={`registration-result ${item.status}`}>
            <b>{item.status === "approved" ? "报名已通过" : "报名已退回"}</b>
            {item.reviewNote && <span>{item.reviewNote}</span>}
            {item.reviewedAt && (
              <small>
                审核时间：{new Date(item.reviewedAt).toLocaleString("zh-CN")}
              </small>
            )}
          </p>
        )}
      </div>
    </SidePanel>
  );
}
function EnterprisePublisher({
  kind,
  tab,
  title,
  desc,
  records,
  save,
  remove,
  upload,
  flash,
  initialItem,
  onNavigate,
}: {
  kind: "job" | "activity" | "content";
  tab: string;
  title: string;
  desc: string;
  records: StoredRecord[];
  save: (
    k: string,
    p: Record<string, unknown>,
    i?: string,
  ) => Promise<string | null>;
  remove: (id: string) => Promise<void>;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
  flash: (s: string) => void;
  initialItem?: string;
  onNavigate: (tab: string, item?: string, preserveSearch?: boolean) => void;
}) {
  const [creating, setCreating] = useState(false),
    [archiveOpen, setArchiveOpen] = useState(false),
    [archiveLoading, setArchiveLoading] = useState(false),
    [archivedRecords, setArchivedRecords] = useState<StoredRecord[]>([]),
    [status, setStatus] = useState("全部状态"),
    [query, setQuery] = useState("");
  const edit = records.find((record) => record.id === initialItem);
  const open = creating || Boolean(edit);
  const start = (record?: StoredRecord) => {
    if (record) onNavigate(tab, record.id, true);
    else setCreating(true);
  };
  const close = () => {
    if (edit) onNavigate(tab, undefined, true);
    setCreating(false);
  };
  const statusCounts = {
    all: records.length,
    draft: records.filter((r) => r.payload.reviewStatus === "draft").length,
    pending: records.filter(
      (r) => String(r.payload.reviewStatus || "pending") === "pending",
    ).length,
    approved: records.filter((r) => r.payload.reviewStatus === "approved")
      .length,
    rejected: records.filter((r) => r.payload.reviewStatus === "rejected")
      .length,
  };
  const sorted = records
    .filter(
      (r) =>
        status === "全部状态" ||
        String(r.payload.reviewStatus || "pending") === status,
    )
    .filter((r) =>
      `${String(r.payload.title || "")} ${String(r.payload.summary || "")}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(a.payload.sortOrder || Number.MAX_SAFE_INTEGER) - Number(b.payload.sortOrder || Number.MAX_SAFE_INTEGER) ||
        String(b.updatedAt).localeCompare(String(a.updatedAt)),
    );
  const safeRemove = async (record: StoredRecord) => {
    if (
      !window.confirm(
        `确认将“${String(record.payload.title || "未命名内容")}”移入归档？`,
      )
    )
      return;
    await remove(record.id);
  };
  const duplicate = async (record: StoredRecord) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Strip the stored identifier before duplicating.
    const { id: _recordId, ...payload } = record.payload;
    const copied = await save(kind, {
      ...payload,
      title: `${String(record.payload.title || "未命名")}（副本）`,
      reviewStatus: "draft",
      status: "草稿",
      featured: false,
      reviewNote: "",
      reviewedAt: null,
      reviewedBy: "",
      submittedAt: null,
    });
    if (copied) flash("已复制为草稿，可继续编辑");
  };
  const openArchive = async () => {
    setArchiveOpen(true);
    setArchiveLoading(true);
    const response = await api(`/api/platform?kind=${encodeURIComponent(kind)}&archived=1`);
    const payload = await response.json();
    setArchivedRecords(response.ok ? payload.records || [] : []);
    setArchiveLoading(false);
    if (!response.ok) flash(payload.error || "归档读取失败");
  };
  const restore = async (record: StoredRecord) => {
    const restored = await save(kind, record.payload, record.id);
    if (!restored) return;
    setArchivedRecords((current) => current.filter((item) => item.id !== record.id));
    flash("已恢复到发布中心");
  };
  const objectName =
    kind === "job" ? "机会" : kind === "activity" ? "活动" : "内容";
  return (
    <>
      <Title
        eyebrow="PUBLISHING CENTER"
        title={title}
        desc={desc}
        action={
          <div className="publisher-title-actions"><button className="outline-btn" onClick={openArchive}>归档</button><button className="primary-btn" onClick={() => start()}>＋ 新建{objectName}</button></div>
        }
      />
      <section className="publisher-summary" aria-label="发布内容统计">
        <button
          className={status === "全部状态" ? "active" : ""}
          onClick={() => setStatus("全部状态")}
        >
          <span>全部</span>
          <b>{statusCounts.all}</b>
        </button>
        <button
          className={status === "draft" ? "active" : ""}
          onClick={() => setStatus("draft")}
        >
          <span>草稿</span>
          <b>{statusCounts.draft}</b>
        </button>
        <button
          className={status === "pending" ? "active" : ""}
          onClick={() => setStatus("pending")}
        >
          <span>审核中</span>
          <b>{statusCounts.pending}</b>
        </button>
        <button
          className={status === "approved" ? "active" : ""}
          onClick={() => setStatus("approved")}
        >
          <span>已公开</span>
          <b>{statusCounts.approved}</b>
        </button>
        <button
          className={status === "rejected" ? "active" : ""}
          onClick={() => setStatus("rejected")}
        >
          <span>需修改</span>
          <b>{statusCounts.rejected}</b>
        </button>
      </section>
      <div className="publisher-controlbar">
        <label>
          <span>搜索{objectName}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`输入${objectName}名称或摘要`}
          />
        </label>
        <p>
          {kind === "job"
            ? "机会完成校验后直接公开，学生通过企业邮箱投递简历。"
            : "提交后进入星光计划审核，审核意见和公开状态会实时同步。"}
        </p>
      </div>
      {records.length === 0 ? (
        <div className="empty-publisher">
          <b>{kind === "job" ? "▣" : kind === "activity" ? "◇" : "▱"}</b>
          <h2>还没有创建{objectName}</h2>
          <p>
            {kind === "job"
              ? "创建后可直接进入学生端，发布前会检查岗位信息和投递邮箱。"
              : "可以先保存草稿，确认无误后再提交星光计划审核。"}
          </p>
          <button onClick={() => start()}>开始创建</button>
        </div>
      ) : sorted.length === 0 ? (
        <div className="publisher-no-results">
          <b>没有找到符合条件的{objectName}</b>
          <p>尝试更换状态，或清除搜索关键词。</p>
          <button
            onClick={() => {
              setStatus("全部状态");
              setQuery("");
            }}
          >
            清除筛选
          </button>
        </div>
      ) : (
        <div className="published-list">
          {sorted.map((r) => {
            const statusText =
              r.payload.reviewStatus === "approved"
                ? "已公开"
                : r.payload.reviewStatus === "rejected"
                  ? "需修改"
                  : r.payload.reviewStatus === "draft"
                    ? "草稿"
                    : "审核中";
            return (
              <article
                key={r.id}
                className={`review-${String(r.payload.reviewStatus || "pending")}`}
              >
                {r.payload.cover ? (
                  r.payload.coverType === "video" ? (
                    <video src={String(r.payload.cover)} muted />
                  ) : (
                    <SafeCoverImg
                      src={String(r.payload.cover)}
                      seed={String(r.payload.title || r.id)}
                      alt={String(r.payload.title || "发布内容封面")}
                    />
                  )
                ) : kind !== "job" ? (
                  <SafeCoverImg
                    src=""
                    seed={String(r.payload.title || r.id)}
                    alt={String(r.payload.title || "发布内容封面")}
                  />
                ) : (
                  <div className="record-symbol">JOB</div>
                )}
                <div>
                  <small>
                    {kind === "job"
                      ? `${String(r.payload.company || "湖南企业")} · ${String(r.payload.jobCategory || "其他类别")}`
                      : `${String(r.payload.publisher || "湖南企业")} · ${String(r.payload.category || "成长内容")}`}
                    {r.payload.featured ? " · 首页推荐" : ""}
                  </small>
                  <h2>{String(r.payload.title || "未命名")}</h2>
                  <p>{String(r.payload.summary || "尚未填写简介")}</p>
                  <span className="review-state">
                    {statusText} ·{" "}
                    {r.updatedAt
                      ? new Date(r.updatedAt).toLocaleDateString("zh-CN")
                      : "刚刚提交"}
                  </span>
                  {Boolean(r.payload.reviewNote) && (
                    <p className="review-note">
                      <b>星光计划审核意见：</b>
                      {String(r.payload.reviewNote)}
                    </p>
                  )}
                </div>
                <button onClick={() => start(r)}>
                  {r.payload.reviewStatus === "rejected"
                    ? "修改并重提"
                    : r.payload.reviewStatus === "draft"
                      ? "继续编辑"
                      : "查看与编辑"}
                </button>
                <button className="quiet-btn" onClick={() => duplicate(r)}>复制为草稿</button>
                <button className="danger-link" onClick={() => safeRemove(r)}>
                  移入归档
                </button>
              </article>
            );
          })}
        </div>
      )}
      {open && (
        <PublishDialog
          key={edit?.id || "new-publish-record"}
          kind={kind}
          record={edit}
          save={save}
          upload={upload}
          onClose={close}
        />
      )}
      <SidePanel open={archiveOpen} title={`${objectName}归档`} description="归档内容不会出现在学生端，可恢复到发布中心继续管理。" onClose={() => setArchiveOpen(false)}>
        {archiveLoading ? <div className="admin-empty">正在读取归档…</div> : archivedRecords.length ? <div className="publisher-archive-list">{archivedRecords.map((record) => <article key={record.id}><div><b>{String(record.payload.title || "未命名")}</b><small>{record.updatedAt ? new Date(record.updatedAt).toLocaleString("zh-CN") : ""}</small></div><button className="outline-btn" onClick={() => restore(record)}>恢复到发布中心</button></article>)}</div> : <div className="admin-empty"><b>归档为空</b><p>移入归档的内容会显示在这里。</p></div>}
      </SidePanel>
    </>
  );
}

export function ContentBlockEditor({
  blocks,
  setBlocks,
  upload,
}: {
  blocks: RichBlock[];
  setBlocks: (blocks: RichBlock[]) => void;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
}) {
  const update = (id: string, patch: Partial<RichBlock>) =>
    setBlocks(
      blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
    );
  const add = (type: RichBlock["type"]) =>
    setBlocks([
      ...blocks,
      {
        id: crypto.randomUUID(),
        type,
        title:
          type === "heading"
            ? "新小标题"
            : type === "agenda"
              ? "09:00-10:00 环节名称"
              : type === "attachment"
                ? "附件名称"
                : "",
        text:
          type === "text"
            ? "输入正文内容。"
            : type === "quote"
              ? "输入重点提示或引用。"
              : "",
        items:
          type === "gallery"
            ? ["/media/ja-career-fair.jpg", "/media/ja-competition.jpg"]
            : undefined,
      },
    ]);
  const remove = (id: string) =>
    setBlocks(blocks.filter((block) => block.id !== id));
  const move = (id: string, offset: number) => {
    const index = blocks.findIndex((block) => block.id === id);
    const next = index + offset;
    if (index < 0 || next < 0 || next >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(index, 1);
    copy.splice(next, 0, item);
    setBlocks(copy);
  };
  const insertMedia = async (
    file: File | undefined,
    type: "image" | "video" | "attachment",
  ) => {
    if (!file) return;
    const result = await upload(file);
    if (!result?.url) return;
    setBlocks([
      ...blocks,
      {
        id: crypto.randomUUID(),
        type,
        url: result.url,
        title: file.name,
        caption: type === "image" ? "图片说明，可在这里补充现场信息。" : "",
      },
    ]);
  };
  return (
    <section className="content-studio-editor">
      <div className="editor-toolbar">
        <button onClick={() => add("heading")}>H2 小标题</button>
        <button onClick={() => add("text")}>正文段落</button>
        <button onClick={() => add("quote")}>重点提示</button>
        <button onClick={() => add("gallery")}>图集</button>
        <button onClick={() => add("agenda")}>活动议程</button>
        <button onClick={() => add("card")}>业务卡片</button>
        <label>
          图片
          <input
            hidden
            type="file"
            accept="image/*"
            onChange={(e) => insertMedia(e.target.files?.[0], "image")}
          />
        </label>
        <label>
          视频
          <input
            hidden
            type="file"
            accept="video/mp4,video/webm"
            onChange={(e) => insertMedia(e.target.files?.[0], "video")}
          />
        </label>
        <label>
          附件
          <input
            hidden
            type="file"
            accept=".pdf,.docx,.pptx,.xlsx"
            onChange={(e) => insertMedia(e.target.files?.[0], "attachment")}
          />
        </label>
      </div>
      <div className="studio-block-list">
        {blocks.map((block, index) => (
          <article
            key={block.id}
            className={`studio-block block-${block.type}`}
          >
            <div className="block-head">
              <span>
                {block.type === "heading"
                  ? "小标题"
                  : block.type === "text"
                    ? "正文"
                    : block.type === "image"
                      ? "图片"
                      : block.type === "gallery"
                        ? "图集"
                        : block.type === "video"
                          ? "视频"
                          : block.type === "agenda"
                            ? "议程"
                            : block.type === "card"
                              ? "业务卡片"
                              : block.type === "attachment"
                                ? "附件"
                                : "重点"}
              </span>
              <nav>
                <button
                  onClick={() => move(block.id, -1)}
                  disabled={index === 0}
                >
                  ↑
                </button>
                <button
                  onClick={() => move(block.id, 1)}
                  disabled={index === blocks.length - 1}
                >
                  ↓
                </button>
                <button onClick={() => remove(block.id)}>删除</button>
              </nav>
            </div>
            {block.type === "text" || block.type === "quote" ? (
              <textarea
                rows={block.type === "text" ? 4 : 2}
                value={block.text || ""}
                onChange={(e) => update(block.id, { text: e.target.value })}
              />
            ) : (
              <input
                value={block.title || ""}
                onChange={(e) => update(block.id, { title: e.target.value })}
                placeholder="标题、议程或附件名称"
              />
            )}
            {(block.type === "image" ||
              block.type === "video" ||
              block.type === "attachment") && (
              <input
                value={block.url || ""}
                onChange={(e) => update(block.id, { url: e.target.value })}
                placeholder="媒体或附件链接"
              />
            )}
            {block.type === "gallery" && (
              <textarea
                rows={3}
                value={(block.items || []).join("\n")}
                onChange={(e) =>
                  update(block.id, {
                    items: e.target.value
                      .split("\n")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="每行一张图片链接"
              />
            )}
            {(block.type === "image" || block.type === "gallery") && (
              <input
                value={block.caption || ""}
                onChange={(e) => update(block.id, { caption: e.target.value })}
                placeholder="图片说明 / Alt 文本"
              />
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function ContentRenderer({
  item,
}: {
  item: {
    title: string;
    summary: string;
    cover: string;
    coverType?: string;
    mediaType?: string;
    category?: string;
    date?: string;
    place?: string;
    bodyBlocks?: RichBlock[];
    agenda?: string[];
    abilityTags?: string[];
    registrationFields?: RegistrationField[];
    gallery?: string[];
    attachments?: string[];
  };
}) {
  const blocks = item.bodyBlocks?.length
    ? item.bodyBlocks
    : [{ id: "fallback", type: "text" as const, text: item.summary }];
  return (
    <article className="content-renderer">
      {item.cover &&
        (item.coverType === "video" ? (
          <video src={item.cover} controls playsInline />
        ) : (
          <img src={item.cover} alt={item.title} />
        ))}
      <small>{item.category || item.mediaType || "Star Plan"}</small>
      <h1>{item.title || "未命名内容"}</h1>
      <p className="lead">{item.summary}</p>
      {item.date && (
        <div className="render-meta">
          <span>{item.date}</span>
          <span>{item.place}</span>
        </div>
      )}
      {item.abilityTags?.length ? (
        <div className="ability-chip-row">
          {item.abilityTags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      ) : null}
      <div className="render-blocks">
        {blocks.map((block) => (
          <section
            key={block.id}
            className={`render-block render-${block.type}`}
          >
            {block.type === "heading" && <h2>{block.title}</h2>}
            {block.type === "text" && <p>{block.text}</p>}
            {block.type === "quote" && <blockquote>{block.text}</blockquote>}
            {block.type === "image" && (
              <figure>
                <img
                  src={block.url || "/media/youth-collaboration.jpg"}
                  alt={block.caption || block.title || ""}
                />
                {block.caption && <figcaption>{block.caption}</figcaption>}
              </figure>
            )}
            {block.type === "gallery" && (
              <div className="render-gallery">
                {(block.items || []).map((url) => (
                  <img key={url} src={url} alt={block.caption || "图集图片"} />
                ))}
              </div>
            )}
            {block.type === "video" && (
              <video src={block.url} controls playsInline />
            )}
            {block.type === "agenda" && (
              <ol className="render-agenda">
                {String(block.title || "")
                  .split("｜")
                  .map((line) => (
                    <li key={line}>{line}</li>
                  ))}
              </ol>
            )}
            {block.type === "card" && (
              <div className="render-card">
                <b>{block.title}</b>
                <p>{block.text}</p>
              </div>
            )}
            {block.type === "attachment" && (
              <a
                className="render-attachment"
                href={block.url || "#"}
                target="_blank"
                rel="noreferrer"
              >
                📎 {block.title || "查看附件"}
              </a>
            )}
          </section>
        ))}
      </div>
      {item.agenda?.length ? (
        <section className="render-extra">
          <h2>活动议程</h2>
          {item.agenda.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ) : null}
      {item.registrationFields?.length ? (
        <section className="render-extra">
          <h2>报名信息</h2>
          {item.registrationFields.map((field) => (
            <span key={field.id}>
              {field.label}
              {field.required ? " *" : ""}
            </span>
          ))}
        </section>
      ) : null}
      {item.gallery?.length ? <div className="registration-activity-gallery">{item.gallery.map((url, i) => <img key={`${url}-${i}`} src={url} alt={`活动配图${i + 1}`} />)}</div> : null}
      {item.attachments?.length ? (
        <section className="render-extra">
          <h2>附件</h2>
          {item.attachments.map((x) => (
            <a key={x} href={x}>
              {x}
            </a>
          ))}
        </section>
      ) : null}
    </article>
  );
}

function JobPublishingPreview({
  item,
}: {
  item: {
    title: string;
    company: string;
    summary: string;
    city: string;
    category: string;
    industry: string;
    degree: string;
    mode: string;
    duration: string;
    salaryMin: string;
    salaryMax: string;
    email: string;
    responsibilities: string;
    requirements: string;
  };
}) {
  const lines = (value: string) =>
    value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  return (
    <article className="job-publishing-preview">
      <header>
        <span>{item.company.trim().slice(0, 2) || "企业"}</span>
        <div>
          <small>{item.company || "企业名称"}</small>
          <h1>{item.title || "机会名称"}</h1>
        </div>
      </header>
      <p>{item.summary || "一句话介绍这份机会的工作内容和学生收获。"}</p>
      <div className="job-preview-tags">
        <span>{item.city || "长沙"}</span>
        <span>{item.category || "机会类别"}</span>
        <span>{item.industry || "所属行业"}</span>
        <span>{item.degree || "学历要求"}</span>
        <span>{item.mode || "工作方式"}</span>
      </div>
      <section>
        <b>薪资与周期</b>
        <p>
          {item.salaryMin || "0"}–{item.salaryMax || "0"} 元/天 ·{" "}
          {item.duration || "周期待定"}
        </p>
      </section>
      <section>
        <b>岗位职责</b>
        {lines(item.responsibilities).length ? (
          <ul>
            {lines(item.responsibilities).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p>尚未填写岗位职责。</p>
        )}
      </section>
      <section>
        <b>能力要求</b>
        {lines(item.requirements).length ? (
          <ul>
            {lines(item.requirements).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p>尚未填写能力要求。</p>
        )}
      </section>
      <footer>
        <small>简历投递邮箱</small>
        <b>{item.email || "hr@example.com"}</b>
      </footer>
    </article>
  );
}

function PublishDialog({
  kind,
  record,
  save,
  upload,
  onClose,
}: {
  kind: "job" | "activity" | "content";
  record?: StoredRecord;
  save: (
    k: string,
    p: Record<string, unknown>,
    i?: string,
  ) => Promise<string | null>;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
  onClose: () => void;
}) {
  useDialogEscape(onClose);
  const old = record?.payload || {};
  const oldFields = (old.registrationFields as RegistrationField[]) || [];
  const [challenge, setChallenge] = useState(() => normalizeChallenge(old.challenge));
  const [registrationFields, setRegistrationFields] = useState<RegistrationField[]>(oldFields.length ? oldFields : defaultRegistrationFields());
  const [gallery, setGallery] = useState<string[]>((old.gallery as string[]) || []);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [form, setForm] = useState({
    title: String(old.title || ""),
    company: String(old.company || old.publisher || ""),
    programName: String(old.programName || ""),
    returnOffer: Boolean(old.returnOffer),
    summary: String(old.summary || ""),
    email: String(old.contactEmail || ""),
    applyQrCode: String(old.applyQrCode || ""),
    applyUrl: String(old.applyUrl || ""),
    applyNote: String(old.applyNote || ""),
    contactName: String(old.contactName || ""),
    contactPhone: String(old.contactPhone || ""),
    city: String(old.city || "长沙"),
    category: String(old.jobCategory || old.category || (kind === "activity" ? "企业命题" : kind === "content" ? "技能成长" : "产品运营")),
    duration: String(old.duration || ""),
    date: String(old.date || ""),
    deadline: String(old.registrationDeadline || ""),
    capacity: String(old.capacity || "100"),
    degree: String(old.degree || "本科"),
    industry: String(old.industry || "互联网AI"),
    salaryMin: String(old.salaryMin ?? "100"),
    salaryMax: String(old.salaryMax ?? "200"),
    mode: String(old.mode || "线下"),
    positionCount: String(old.positionCount || "1"),
    audience: String(old.audience || "在校学生"),
    responsibilities: String(
      ((old.responsibilities as string[]) || []).join("\n"),
    ),
    requirements: String(((old.requirements as string[]) || []).join("\n")),
    cover: String(old.cover || ""),
    coverType: String(old.coverType || "image"),
    mediaType: String(old.mediaType || "article"),
    sortOrder: String(old.sortOrder || "0"),
    featured: Boolean(old.featured),
    agenda: String(((old.agenda as string[]) || []).join("\n")),
    attachments: String(((old.attachments as string[]) || []).join("\n")),
  });
  const [saving, setSaving] = useState<"" | "draft" | "submit">(""),
    [step, setStep] = useState("基础信息"),
    [autosave, setAutosave] = useState(
      record ? "已载入平台记录" : "正在准备本地草稿…",
    ),
    [draftReady, setDraftReady] = useState(Boolean(record)),
    [workingId, setWorkingId] = useState(record?.id || ""),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [blocks, setBlocks] = useState<RichBlock[]>(
      (old.bodyBlocks as RichBlock[] | undefined) ||
        starterBlocks[kind === "activity" ? "activity" : "content"],
    ),
    [abilities, setAbilities] = useState<string[]>(
      (old.abilityTags as string[] | undefined) || ["表达沟通", "行业认知"],
    );
  const draftKey = `starlight-enterprise-draft-${kind}-${record?.id || "new"}`;
  useEffect(() => {
    if (record) return;
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(draftKey);
        if (stored) {
          const draft = JSON.parse(stored) as {
            form?: typeof form;
            blocks?: RichBlock[];
            selectedFields?: string[];
            customQuestions?: string;
            registrationFields?: RegistrationField[];
            gallery?: string[];
            abilities?: string[];
            challenge?: ChallengeSpec;
          };
          if (draft.form) setForm((current) => ({ ...current, ...draft.form }));
          if (draft.blocks) setBlocks(draft.blocks);
          if (draft.gallery) setGallery(draft.gallery);
          if (draft.registrationFields) setRegistrationFields(draft.registrationFields);
          else if (draft.selectedFields || draft.customQuestions) setRegistrationFields([
            ...registrationOptions.filter(f => (draft.selectedFields || ["name", "phone", "school"]).includes(f.id)),
            ...(draft.customQuestions || "").split("\n").map(s => s.trim()).filter(Boolean).map((label, i) => ({ id: `custom_${i + 1}`, label, type: "textarea" as const, required: false })),
          ]);
          if (draft.abilities) setAbilities(draft.abilities);
          if (draft.challenge) setChallenge(normalizeChallenge(draft.challenge));
          setAutosave("✓ 已恢复上次未完成草稿");
        } else {
          setAutosave("尚未保存到平台");
        }
      } catch {
        setAutosave("本地草稿不可用，请及时保存到平台");
      } finally {
        setDraftReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey, record]);
  useEffect(() => {
    if (!draftReady) return;
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          form,
          blocks,
          registrationFields,
          gallery,
          abilities,
          challenge,
        }),
      );
      setAutosave(
        `✓ 已保存到当前设备 ${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`,
      );
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    abilities,
    blocks,
    registrationFields,
    gallery,
    draftKey,
    draftReady,
    form,
    challenge,
  ]);
  const change = (k: string, v: string | boolean) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((current) => {
      if (!current[k]) return current;
      const next = { ...current };
      delete next[k];
      return next;
    });
  };
  const media = async (file?: File) => {
    if (!file) return;
    const r = await upload(file);
    if (r?.url)
      setForm((f) => ({
        ...f,
        cover: r.url || "",
        coverType: r.type.startsWith("video/") ? "video" : "image",
        mediaType: r.type.startsWith("video/") ? "video" : f.mediaType,
      }));
  };
  const splitLines = (value: string) =>
    value
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);
  const buildPayload = (mode: "draft" | "submit") => {
    const isDraft = mode === "draft";
    const reviewStatus = isDraft
      ? "draft"
      : kind === "job"
        ? "approved"
        : "pending";
    const base = {
      ...old,
      id: workingId || record?.id || crypto.randomUUID(),
      title: form.title.trim() || "未命名草稿",
      summary: form.summary.trim(),
      cover: form.cover,
      coverType: form.coverType,
      region: "湖南",
      sortOrder: Number(old.sortOrder || 0) || 0,
      featured: Boolean(old.featured),
      reviewStatus,
      reviewNote: "",
      reviewedAt: null,
      reviewedBy: "",
      submittedAt: isDraft ? null : new Date().toISOString(),
      draftUpdatedAt: new Date().toISOString(),
      editorVersion: 2,
      bodyBlocks: blocks,
      attachments: splitLines(form.attachments),
      plainText: [
        form.title,
        form.summary,
        ...blocks.map((block) => `${block.title || ""} ${block.text || ""}`),
      ].join("\n"),
    };
    if (kind === "job") {
      const salaryMin = Number(form.salaryMin) || 0;
      const salaryMax = Number(form.salaryMax) || 0;
      const baseBenefits = (old.benefits as string[] | undefined) || ["企业导师", "真实项目"];
      const mergedBenefits = form.returnOffer
        ? Array.from(new Set([...baseBenefits, "表现突出有转正机会"]))
        : baseBenefits;
      return {
        ...base,
        company: form.company.trim(),
        programName: form.programName.trim(),
        returnOffer: Boolean(form.returnOffer),
        contactEmail: form.email.trim(),
        applyQrCode: form.applyQrCode.trim(),
        applyUrl: form.applyUrl.trim(),
        applyNote: form.applyNote.trim(),
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        city: form.city.trim() || "长沙",
        jobCategory: form.category,
        industry: form.industry,
        degree: form.degree,
        mode: form.mode,
        duration: form.duration.trim() || "周期面议",
        positionCount: Number(form.positionCount) || 1,
        salaryMin,
        salaryMax,
        salary: salaryMax > 0 ? `${salaryMin}-${salaryMax} 元/天` : "薪资面议",
        tags: [
          ...(form.programName.trim() ? [form.programName.trim()] : []),
          form.category,
          form.industry,
          form.degree === "不限" ? "年级专业不限" : `${form.degree}可投`,
          ...(form.returnOffer ? ["可转正"] : []),
        ],
        status: isDraft ? "草稿" : "招募中",
        logo: form.company.trim().slice(0, 2) || "企业",
        color: "#00a0af",
        responsibilities: splitLines(form.responsibilities),
        requirements: splitLines(form.requirements),
        benefits: mergedBenefits,
        publishedAt: isDraft
          ? String(old.publishedAt || "")
          : new Date().toLocaleDateString("zh-CN"),
      };
    }
    if (kind === "activity") {
      return {
        ...base,
        date: form.date,
        registrationDeadline: form.deadline,
        challenge,
        place: form.city.trim() || "长沙",
        category: form.category || "企业活动",
        capacity: Number(form.capacity) || 100,
        registered: Number(old.registered || 0),
        audience: form.audience.trim(),
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        status: isDraft ? "草稿" : "审核中",
        registrationFields,
        gallery,
        agenda: splitLines(form.agenda),
        abilityTags: abilities,
        publisher: form.company.trim() || "湖南企业",
      };
    }
    return {
      ...base,
      category: form.category || "企业曝光",
      duration: form.duration.trim() || "10 分钟",
      level: String(old.level || "入门"),
      mediaType: form.mediaType,
      tags: abilities,
      publisher: form.company.trim() || "湖南企业",
      status: isDraft ? "草稿" : "审核中",
    };
  };
  const validate = () => {
    const next: Record<string, string> = {};
    if (form.title.trim().length < 4) next.title = "标题至少填写 4 个字";
    if (!form.company.trim()) next.company = "请填写发布企业名称";
    if (form.summary.trim().length < 12)
      next.summary = "摘要至少填写 12 个字，说明学生可以获得什么";
    if (kind !== "job" && !form.cover)
      next.cover = "活动和内容必须上传真实封面";
    if (kind === "job") {
      const hasValidEmail = Boolean(form.email.trim() && /^\S+@\S+\.\S+$/.test(form.email.trim()));
      const hasQr = Boolean(form.applyQrCode.trim());
      const hasUrl = Boolean(form.applyUrl.trim() && /^https?:\/\//i.test(form.applyUrl.trim()));
      if (form.email.trim() && !hasValidEmail) {
        next.email = "简历接收邮箱格式不正确（如仅用扫码或网申投递可留空）";
      } else if (form.applyUrl.trim() && !hasUrl) {
        next.email = "网申链接请以 http:// 或 https:// 开头";
      } else if (!hasValidEmail && !hasQr && !hasUrl) {
        next.email = "请配置至少一种投递方式：HR 邮箱、扫码二维码或网申链接（三选一）";
      }
      if (!form.industry) next.industry = "请选择所属行业";
      if (!form.degree) next.degree = "请选择学历要求";
      if (splitLines(form.responsibilities).length + splitLines(form.requirements).length < 2)
        next.responsibilities = "至少填写 2 条岗位职责（或职责与要求合计至少 2 条）";
      const min = Number(form.salaryMin || 0);
      const max = Number(form.salaryMax || 0);
      if (min < 0 || max > 500 || (max > 0 && min > max))
        next.salary = "薪资区间应在 0–500 元/天（留空或填 0 显示为薪资面议）";
    }
    if (kind === "activity") {
      if (!form.date) next.date = "请选择活动日期";
      const challengeErrors = validateChallenge(challenge);
      if (challengeErrors.length) next.challenge = challengeErrors.join("；");
      if (Number(form.capacity) < 1) next.capacity = "报名人数必须大于 0";
      if (
        form.deadline &&
        form.date &&
        !challenge.enabled &&
        new Date(form.deadline) > new Date(form.date)
      )
        next.deadline = "报名截止日期不能晚于活动日期";
      const questionErrors = validateRegistrationFields(registrationFields);
      if (questionErrors.length) next.registration = questionErrors.join("；");
      if (!registrationFields.length) next.registration = "请至少设置一个报名问题";
      if (!challenge.enabled && splitLines(form.agenda).length < 2)
        next.agenda = "至少填写 2 个活动环节";
    }
    if (kind === "content") {
      if (blocks.length < 2) next.blocks = "正文至少包含 2 个内容模块";
      if (
        blocks.some(
          (block) =>
            !String(block.title || block.text || block.url || "").trim(),
        )
      )
        next.blocks = "正文中仍有空白模块，请补充或删除";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      const basicKeys = [
        "title",
        "company",
        "summary",
        "cover",
        "email",
        "date",
        "capacity",
        "deadline",
      ];
      const first = Object.keys(next)[0];
      if (first === "cover" && kind === "activity") setStep("添加图片");
      else if (basicKeys.includes(first)) setStep("基础信息");
      else if (["responsibilities", "requirements", "salary"].includes(first))
        setStep("岗位详情");
      else if (first === "registration") setStep("报名设置");
      else if (first === "challenge") setStep("基础信息");
      else if (first === "agenda") setStep("基础信息");
      else if (first === "blocks")
        setStep(kind === "content" ? "内容编辑" : "基础信息");
      return false;
    }
    return true;
  };
  const saveDraft = async () => {
    setSaving("draft");
    const id = await save(kind, buildPayload("draft"), workingId || undefined);
    if (id) {
      setWorkingId(id);
      setAutosave("✓ 草稿已保存到平台");
    }
    setSaving("");
  };
  const submit = async () => {
    if (!validate()) return;
    setSaving("submit");
    const id = await save(kind, buildPayload("submit"), workingId || undefined);
    setSaving("");
    if (!id) return;
    window.localStorage.removeItem(draftKey);
    onClose();
  };
  const preview = {
    ...form,
    attachments: splitLines(form.attachments),
    cover: form.cover || "/media/ja-career-fair.jpg",
    bodyBlocks: blocks,
    abilityTags: abilities,
    agenda: form.agenda
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean),
    registrationFields,
    gallery,
  };
  const readiness = buildPublishReadiness(kind, { ...form, registrationFieldCount: registrationFields.length }, blocks);
  const steps =
    kind === "job"
      ? ["基础信息", "岗位详情", "预览"]
      : kind === "activity"
        ? ["基础信息", "报名设置", "添加图片", "预览"]
        : ["基础信息", "内容编辑", "展示设置", "预览"];
  const currentStepIndex = steps.indexOf(step);
  const goNext = () =>
    setStep(steps[Math.min(steps.length - 1, currentStepIndex + 1)]);
  const goPrevious = () => setStep(steps[Math.max(0, currentStepIndex - 1)]);
  const issue = (key: string) =>
    errors[key] ? <small className="field-error">{errors[key]}</small> : null;
  return (
    <div className="dialog-backdrop">
      <section className="dialog publisher-dialog studio-dialog">
        <button className="dialog-close" aria-label="关闭发布窗口" onClick={onClose}>
          ×
        </button>
        <div className="studio-top">
          <div>
            <small>STAR PLAN CONTENT STUDIO</small>
            <h1>
              {record ? "编辑" : "新建"}
              {kind === "job"
                ? "实习 / 项目机会"
                : kind === "activity"
                  ? "成长活动"
                  : "成长内容"}
            </h1>
          </div>
          <span>{autosave}</span>
        </div>
        <div className="review-flow-strip">
          <span className="active">1 企业编辑与校验</span>
          <i>→</i>
          <span>2 提交星光计划审核端审核</span>
          <i>→</i>
          <span>3 审核通过后公开展示</span>
        </div>
        <nav className="studio-steps">
          {steps.map((name, index) => (
            <button
              key={name}
              className={`${step === name ? "active" : ""} ${index < currentStepIndex ? "complete" : ""}`}
              onClick={() => setStep(name)}
              aria-current={step === name ? "step" : undefined}
            >
              <span>{index < currentStepIndex ? "✓" : index + 1}</span>
              {kind === "activity" && name === "基础信息" ? "展示内容" : kind === "activity" && name === "报名设置" ? "设置问题" : name}
            </button>
          ))}
        </nav>
        {Object.keys(errors).length > 0 && (
          <div className="publisher-error-summary" role="alert">
            <b>还有 {Object.keys(errors).length} 项信息需要完善</b>
            <p>{Object.values(errors).join("；")}</p>
          </div>
        )}
        <div className="studio-grid">
          <div className="studio-main">
            <div className="publisher-fields">
              {step === "基础信息" && (
                <>
                  <label className={errors.company ? "has-error" : ""}>
                    <span>发布企业名称 *</span>
                    <input
                      value={form.company}
                      onChange={(e) => change("company", e.target.value)}
                      placeholder="请填写营业主体或正式品牌名称"
                      aria-invalid={Boolean(errors.company)}
                    />
                    {issue("company")}
                  </label>
                  <label className={errors.title ? "has-error" : ""}>
                    <span>
                      {kind === "job"
                        ? "机会名称 *"
                        : kind === "activity"
                          ? "活动名称 *"
                          : "内容标题 *"}
                    </span>
                    <input
                      value={form.title}
                      onChange={(e) => change("title", e.target.value)}
                      placeholder={
                        kind === "job"
                          ? "机会名称"
                          : kind === "activity"
                            ? "活动名称"
                            : "内容标题"
                      }
                      maxLength={60}
                      aria-invalid={Boolean(errors.title)}
                    />
                    <small className="field-hint">{form.title.length}/60</small>
                    {issue("title")}
                  </label>
                  <label>
                    <span>{kind === "job" ? "机会类别 *" : "内容分类 *"}</span>
                    <select
                      value={form.category}
                      onChange={(e) => change("category", e.target.value)}
                    >
                      {(kind === "job"
                        ? jobCategories.slice(1)
                        : kind === "activity"
                          ? activityCategories
                          : contentCategories.slice(1)
                      ).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {kind !== "content" && (
                    <label>
                      <span>
                        {kind === "job" ? "工作城市 *" : "活动地点 *"}
                      </span>
                      <input
                        value={form.city}
                        onChange={(e) => change("city", e.target.value)}
                        placeholder="例如：长沙市岳麓区"
                      />
                    </label>
                  )}
                  <label
                    className={`full ${errors.summary ? "has-error" : ""}`}
                  >
                    <span>一句话摘要 *</span>
                    <textarea
                      rows={3}
                      value={form.summary}
                      onChange={(e) => change("summary", e.target.value)}
                      placeholder="一句话讲清楚价值，学生端会优先展示"
                      maxLength={160}
                      aria-invalid={Boolean(errors.summary)}
                    />
                    <small className="field-hint">
                      {form.summary.length}/160
                    </small>
                    {issue("summary")}
                  </label>
                  {kind === "content" && (
                    <div className={`media-upload full ${errors.cover ? "has-error" : ""}`}>
                      <span>展示封面 *</span>
                      <label style={{ display: "inline-block", marginTop: "6px", cursor: "pointer" }} className="v3-btn v3-btn-secondary v3-btn-sm">
                        上传本地封面图 / 视频
                        <input
                          hidden
                          type="file"
                          accept="image/*,video/mp4,video/webm"
                          onChange={(e) => media(e.target.files?.[0])}
                        />
                      </label>
                      <span className="media-upload-state" style={{ display: "block", marginTop: "6px" }}>
                        {form.cover
                          ? `✓ 已设置封面（${form.coverType === "video" ? "视频" : "图片"}），可在右侧实时预览`
                          : "可上传 16:9 图片/视频，或直接从下方青年成就官方实景图库一键选用"}
                      </span>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: "8px", marginTop: "10px" }}>
                        {JA_OFFICIAL_COVERS.map((preset) => {
                          const active = form.cover === preset.url;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setForm((v) => ({ ...v, cover: preset.url, coverType: "image" }))}
                              style={{
                                padding: "4px",
                                borderRadius: "8px",
                                border: active ? "2px solid #00a0af" : "1px solid #d5e2e6",
                                background: active ? "#eef9fa" : "#fff",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                            >
                              <img src={preset.url} alt={preset.label} style={{ width: "100%", height: "54px", objectFit: "cover", borderRadius: "5px", display: "block" }} />
                              <small style={{ display: "block", fontSize: "11px", color: active ? "#007a8c" : "#385561", fontWeight: active ? 700 : 500, marginTop: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {active ? `✓ ${preset.label}` : preset.label}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                      {issue("cover")}
                    </div>
                  )}
                  {kind === "job" && (
                    <>
                      <label>
                        <span>专项培养计划名称（选填）</span>
                        <input
                          value={form.programName}
                          onChange={(e) => change("programName", e.target.value)}
                          placeholder="例如：“菁英种子”计划（无专项名称可留空）"
                        />
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: "8px", paddingTop: "22px" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(form.returnOffer)}
                          onChange={(e) => change("returnOffer", e.target.checked)}
                          style={{ width: "16px", height: "16px" }}
                        />
                        <span>表现突出者提供转正留用机会（选填）</span>
                      </label>
                      <label className={errors.email ? "has-error" : ""}>
                        <span>投递方式一：HR 简历接收邮箱（与二维码/网申三选一）</span>
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) => change("email", e.target.value)}
                          placeholder="hr@example.com（若采用扫码报名可留空）"
                          aria-invalid={Boolean(errors.email)}
                        />
                        {issue("email")}
                      </label>
                      <label>
                        <span>投递方式二：外部网申 / 问卷链接（选填）</span>
                        <input
                          type="url"
                          value={form.applyUrl}
                          onChange={(e) => change("applyUrl", e.target.value)}
                          placeholder="https://（飞书/腾讯问卷或官网网申链接）"
                        />
                      </label>
                      <div className="media-upload full" style={{ display: "grid", gap: "8px", padding: "12px 14px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #c9e6dc" }}>
                        <span style={{ fontWeight: 600, color: "#143d34" }}>投递方式三：扫码投递 / 报名二维码图片（选填，适配企业招募海报二维码）</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                          <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                            上传报名二维码图片
                            <input
                              hidden
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                const r = await upload(f, "media");
                                if (r?.url) change("applyQrCode", r.url);
                              }}
                            />
                          </label>
                          {form.applyQrCode && (
                            <>
                              <img src={form.applyQrCode} alt="报名二维码预览" style={{ width: "54px", height: "54px", objectFit: "contain", background: "#fff", borderRadius: "6px", border: "1px solid #cbe2da", padding: "3px" }} />
                              <button type="button" className="danger-text-btn" onClick={() => change("applyQrCode", "")}>移除二维码</button>
                            </>
                          )}
                          <input
                            value={form.applyNote}
                            onChange={(e) => change("applyNote", e.target.value)}
                            placeholder="扫码提示语（选填，如：欢迎微信扫码填写“菁英种子”实习报名表）"
                            style={{ flex: 1, minWidth: "220px" }}
                          />
                        </div>
                      </div>
                      <label>
                        <span>招聘联系人（选填）</span>
                        <input
                          value={form.contactName}
                          onChange={(e) =>
                            change("contactName", e.target.value)
                          }
                          placeholder="例如：李老师"
                        />
                      </label>
                    </>
                  )}
                  {kind === "activity" && (
                    <>
                      <label className={errors.date ? "has-error" : ""}>
                        <span>活动日期 *</span>
                        <input
                          type="date"
                          value={form.date}
                          onChange={(e) => change("date", e.target.value)}
                          aria-invalid={Boolean(errors.date)}
                        />
                        {issue("date")}
                      </label>
                      <label className={errors.deadline ? "has-error" : ""}>
                        <span>报名截止日期</span>
                        <input
                          type="date"
                          value={form.deadline}
                          onChange={(e) => change("deadline", e.target.value)}
                          aria-invalid={Boolean(errors.deadline)}
                        />
                        {issue("deadline")}
                      </label>
                      <label className={errors.capacity ? "has-error" : ""}>
                        <span>报名人数上限 *</span>
                        <input
                          type="number"
                          min="1"
                          value={form.capacity}
                          onChange={(e) => change("capacity", e.target.value)}
                          aria-invalid={Boolean(errors.capacity)}
                        />
                        {issue("capacity")}
                      </label>
                      <label>
                        <span>面向人群</span>
                        <input
                          value={form.audience}
                          onChange={(e) => change("audience", e.target.value)}
                          placeholder="例如：大一至大三学生"
                        />
                      </label>
                      <label>
                        <span>活动联系人</span>
                        <input
                          value={form.contactName}
                          onChange={(e) =>
                            change("contactName", e.target.value)
                          }
                          placeholder="例如：王老师"
                        />
                      </label>
                      <label>
                        <span>联系电话</span>
                        <input
                          type="tel"
                          value={form.contactPhone}
                          onChange={(e) =>
                            change("contactPhone", e.target.value)
                          }
                          placeholder="用于活动通知与应急联系"
                        />
                      </label>
                    </>
                  )}
                  {kind === "content" && (
                    <>
                      <label>
                        <span>预计阅读/观看时长</span>
                        <input
                          value={form.duration}
                          onChange={(e) => change("duration", e.target.value)}
                          placeholder="例如：8 分钟"
                        />
                      </label>
                      <label>
                        <span>内容形式 *</span>
                        <select
                          value={form.mediaType}
                          onChange={(e) => change("mediaType", e.target.value)}
                        >
                          <option value="article">图文文章</option>
                          <option value="video">视频内容</option>
                        </select>
                      </label>
                    </>
                  )}
                </>
              )}
              {step === "岗位详情" && kind === "job" && (
                <>
                  <label className={errors.industry ? "has-error" : ""}>
                    <span>所属行业 *</span>
                    <select
                      value={form.industry}
                      onChange={(e) => change("industry", e.target.value)}
                    >
                      {industryOptions.slice(1).map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                    {issue("industry")}
                  </label>
                  <label className={errors.degree ? "has-error" : ""}>
                    <span>最低学历 *</span>
                    <select
                      value={form.degree}
                      onChange={(e) => change("degree", e.target.value)}
                    >
                      {degreeOptions.slice(1).map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                    {issue("degree")}
                  </label>
                  <label>
                    <span>工作方式</span>
                    <select
                      value={form.mode}
                      onChange={(e) => change("mode", e.target.value)}
                    >
                      <option>线下</option>
                      <option>线上</option>
                      <option>混合办公</option>
                    </select>
                  </label>
                  <label>
                    <span>项目/实习周期</span>
                    <input
                      value={form.duration}
                      onChange={(e) => change("duration", e.target.value)}
                      placeholder="例如：3 个月，每周 3 天"
                    />
                  </label>
                  <label>
                    <span>招募人数</span>
                    <input
                      type="number"
                      min="1"
                      value={form.positionCount}
                      onChange={(e) => change("positionCount", e.target.value)}
                    />
                  </label>
                  <div
                    className={`salary-editor full ${errors.salary ? "has-error" : ""}`}
                  >
                    <span>日薪区间（元/天，选填，填 0 或留空则展示为“薪资面议”）</span>
                    <label>
                      下限
                      <input
                        type="number"
                        min="0"
                        max="500"
                        value={form.salaryMin}
                        onChange={(e) => change("salaryMin", e.target.value)}
                      />
                    </label>
                    <label>
                      上限
                      <input
                        type="number"
                        min="0"
                        max="500"
                        value={form.salaryMax}
                        onChange={(e) => change("salaryMax", e.target.value)}
                      />
                    </label>
                    {issue("salary")}
                  </div>
                  <label
                    className={`full ${errors.responsibilities ? "has-error" : ""}`}
                  >
                    <span>岗位职责与核心内容（每行一条，与下方能力要求合计至少 2 条）*</span>
                    <textarea
                      rows={6}
                      value={form.responsibilities}
                      onChange={(e) =>
                        change("responsibilities", e.target.value)
                      }
                      placeholder="协同公司自媒体的搭建与运营，为公司品牌发声&#10;负责公司新闻及各类文章撰写、各活动的拍摄剪辑"
                    />
                    {issue("responsibilities")}
                  </label>
                  <label
                    className={`full ${errors.requirements ? "has-error" : ""}`}
                  >
                    <span>能力与任职要求（每行一条，选填）</span>
                    <textarea
                      rows={5}
                      value={form.requirements}
                      onChange={(e) => change("requirements", e.target.value)}
                      placeholder="优秀的文字撰写能力与活动策划能力，具有良好的审美水平（若上方已合并填写职责与要求，此处可留空）"
                    />
                    {issue("requirements")}
                  </label>
                  <label className="full">
                    <span>补充资料链接（每行一个）</span>
                    <textarea
                      rows={3}
                      value={form.attachments}
                      onChange={(e) => change("attachments", e.target.value)}
                      placeholder="企业介绍、项目说明或外部网页"
                    />
                  </label>
                </>
              )}
              {step === "基础信息" && kind === "activity" && <div className="full"><ChallengeEditor value={challenge} onChange={setChallenge} />{issue("challenge")}</div>}
              {((step === "基础信息" && kind === "activity") ||
                (step === "内容编辑" && kind === "content")) && (
                <div className="full">
                  <WeChatArticleEditor
                    title={form.title}
                    summary={form.summary}
                    cover={form.cover}
                    publisher={form.company || "合作企业"}
                    category={form.category}
                    dateText={form.date}
                    placeText={form.city}
                    blocks={blocks}
                    onChange={setBlocks}
                    upload={upload}
                    showLivePreview={false}
                  />
                </div>
              )}
              {step === "报名设置" && (
                <div className="full">
                  {issue("registration")}
                  <RegistrationFormEditor value={registrationFields} onChange={setRegistrationFields} />
                </div>
              )}
              {step === "添加图片" && <PublicationImages cover={form.cover} coverType={form.coverType} gallery={gallery} onCover={(cover, coverType) => setForm(v => ({ ...v, cover, coverType }))} onGallery={setGallery} upload={upload} onBusy={setImagesBusy} />}
              {(step === "成长设计" || (kind === "activity" && step === "基础信息")) && (
                <>
                  <label className={`full ${errors.agenda ? "has-error" : ""}`}>
                    <span>活动议程（每行一个环节）*</span>
                    <textarea
                      rows={5}
                      value={form.agenda}
                      onChange={(e) => change("agenda", e.target.value)}
                      placeholder="09:00-09:30 签到&#10;09:30-11:00 企业参访"
                    />
                    {issue("agenda")}
                  </label>
                  <fieldset className="ability-picker full">
                    <legend>预期培养维度</legend>
                    {abilityOptions.map((tag) => (
                      <label key={tag}>
                        <input
                          type="checkbox"
                          checked={abilities.includes(tag)}
                          onChange={() =>
                            setAbilities((v) =>
                              v.includes(tag)
                                ? v.filter((x) => x !== tag)
                                : [...v, tag],
                            )
                          }
                        />
                        <span>{tag}</span>
                      </label>
                    ))}
                  </fieldset>
                  <label className="full">
                    <span>活动资料或附件（每行一个）</span>
                    <textarea
                      rows={3}
                      value={form.attachments}
                      onChange={(e) => change("attachments", e.target.value)}
                      placeholder="活动手册、交通指引或准备材料"
                    />
                  </label>
                </>
              )}
              {step === "展示设置" && kind === "content" && (
                <>
                  <fieldset className="ability-picker full">
                    <legend>内容能力标签</legend>
                    {abilityOptions.map((tag) => (
                      <label key={tag}>
                        <input
                          type="checkbox"
                          checked={abilities.includes(tag)}
                          onChange={() =>
                            setAbilities((value) =>
                              value.includes(tag)
                                ? value.filter((item) => item !== tag)
                                : [...value, tag],
                            )
                          }
                        />
                        <span>{tag}</span>
                      </label>
                    ))}
                  </fieldset>
                  <label className="full">
                    <span>延伸阅读与附件（每行一个）</span>
                    <textarea
                      rows={4}
                      value={form.attachments}
                      onChange={(e) => change("attachments", e.target.value)}
                      placeholder="PDF、资料包或可信外部链接"
                    />
                  </label>
                </>
              )}
              {step === "预览" && kind === "activity" && <div className="full"><ChallengeBrief value={challenge} /></div>}
              {step === "预览" && (
                <section className="publish-readiness full">
                  <small>FINAL CHECK</small>
                  <h2>发布前确认</h2>
                  <div>
                    {readiness.map((item) => <p className={item.complete ? "done" : "pending"} key={item.label} title={item.detail}>
                      <b aria-label={item.complete ? "已完成" : "未完成"}>{item.complete ? "✓" : "○"}</b>
                      <span>{item.label}<small>{item.detail}</small></span>
                    </p>)}
                  </div>
                  <p className="publish-readiness-note">
                    提交后将进入星光计划审核端队列，审核通过后立即同步至官网与学生端。若被退回，将完整保留内容与修改建议。
                  </p>
                </section>
              )}
            </div>
          </div>
          <aside className="studio-preview">
            <div className="studio-preview-head">
              <b>学生端展示预览</b>
              <span>实时更新</span>
            </div>
            {kind === "job" ? (
              <JobPublishingPreview item={form} />
            ) : (
              <ContentRenderer item={preview} />
            )}
          </aside>
        </div>
        <div className="dialog-actions publisher-dialog-actions">
          <div>
            <button
              className="quiet-btn"
              onClick={onClose}
              disabled={Boolean(saving)}
            >
              关闭
            </button>
            <button
              className="outline-btn"
              onClick={saveDraft}
              disabled={Boolean(saving)}
            >
              {saving === "draft" ? "正在保存…" : "保存草稿"}
            </button>
          </div>
          <div>
            {currentStepIndex > 0 && (
              <button
                className="quiet-btn"
                onClick={goPrevious}
                disabled={Boolean(saving)}
              >
                上一步
              </button>
            )}
            {currentStepIndex < steps.length - 1 ? (
              <button
                className="primary-btn"
                onClick={goNext}
                disabled={Boolean(saving)}
              >
                下一步：{steps[currentStepIndex + 1]}
              </button>
            ) : (
              <button
                className="primary-btn"
                disabled={Boolean(saving) || imagesBusy}
                onClick={submit}
              >
                {saving === "submit"
                  ? "正在提交…"
                  : "提交星光计划审核"}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function EnterpriseProfile({
  record,
  save,
  upload,
}: {
  record?: StoredRecord;
  save: (
    k: string,
    p: Record<string, unknown>,
    i?: string,
  ) => Promise<string | null>;
  upload: (
    f: File,
    p?: string,
  ) => Promise<{
    url: string | null;
    key: string;
    name: string;
    type: string;
  } | null>;
}) {
  const old = record?.payload || {};
  const initialLogo = String(old.logo || old.logoUrl || "");
  const formatTagsText = (v: unknown) =>
    Array.isArray(v) ? v.join("、") : String(v || "");
  const [form, setForm] = useState({
    name: String(old.name || ""),
    industry: String(old.industry || ""),
    city: String(old.city || "长沙"),
    slogan: String(old.slogan || ""),
    foundedYear: String(old.foundedYear || ""),
    intro: String(old.intro || ""),
    honors: formatTagsText(old.honors),
    businessSegments: formatTagsText(old.businessSegments),
    recruitQrCode: String(old.recruitQrCode || ""),
    website: String(old.website || ""),
    logo: initialLogo,
    creditCode: String(old.creditCode || ""),
    companySize: String(old.companySize || ""),
    address: String(old.address || ""),
    contactName: String(old.contactName || ""),
    contactPhone: String(old.contactPhone || ""),
    contactEmail: String(old.contactEmail || ""),
  });
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const change = (k: string, v: string) => setForm((x) => ({ ...x, [k]: v }));
  const effectiveLogo = resolveEnterpriseLogo(form.logo, form.name || "企业");
  const syncSessionAvatar = async (url: string) => {
    change("logo", url);
    await fetch("/api/auth/session", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ avatarUrl: url }),
    }).catch(() => {});
  };
  const logo = async (file?: File) => {
    if (!file) return;
    const r = await upload(file, "avatar");
    if (r?.url) {
      await syncSessionAvatar(r.url);
    }
  };
  const qrUpload = async (file?: File) => {
    if (!file) return;
    const r = await upload(file, "media");
    if (r?.url) change("recruitQrCode", r.url);
  };
  const completenessChecks = [
    Boolean(form.name.trim()),
    Boolean(form.industry.trim()),
    Boolean(form.city.trim()),
    form.intro.trim().length >= 15,
    Boolean(effectiveLogo),
    Boolean(form.slogan.trim() || form.honors.trim() || form.businessSegments.trim()),
    Boolean(form.address.trim() || form.companySize.trim() || form.foundedYear.trim()),
    Boolean(form.website.trim() || form.recruitQrCode.trim() || form.contactEmail.trim()),
  ];
  const completeness = Math.round(
    (completenessChecks.filter(Boolean).length / completenessChecks.length) * 100,
  );
  const honorChips = form.honors
    .split(/[\n,，、；;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const submit = async () => {
    setError("");
    if (!form.name.trim() || !form.industry.trim() || !form.city.trim())
      return setError("请完整填写必填项：企业名称、所属行业与所在城市");
    if (form.intro.trim().length < 15) return setError("企业简介至少填写 15 个字");
    if (form.contactEmail.trim() && !/^\S+@\S+\.\S+$/.test(form.contactEmail.trim()))
      return setError("内部联系邮箱格式不正确（选填，如暂不填写可留空）");
    setSaving(true);
    const chosenLogo = form.logo.trim() || effectiveLogo;
    const id = await save("enterprise-profile", { ...form, logo: chosenLogo, logoUrl: chosenLogo, region: "湖南" }, record?.id);
    if (id) {
      await syncSessionAvatar(chosenLogo);
    }
    setSaving(false);
    if (!id) setError("企业资料保存失败，请检查后重试");
  };
  return (
    <>
      <Title
        eyebrow="HUNAN COMPANY PROFILE"
        title="企业资料与品牌标识"
        desc="仅企业名称、行业、城市与简介为必填；Slogan、创立年份、荣誉亮点、招募二维码及内部联系信息均为选填。"
        action={
          <button
            className="primary-btn"
            onClick={submit}
            disabled={saving}
          >
            {saving ? "正在保存…" : "保存企业资料"}
          </button>
        }
      />
      <div className="enterprise-profile-editor">
        <section>
          <SafeAvatarImg
            kind="enterprise"
            src={effectiveLogo}
            seed={form.name || "企业"}
            alt={`${form.name || "企业"} logo`}
            style={{ width: "84px", height: "84px", borderRadius: "18px", objectFit: "contain", background: "#fff" }}
          />
          <small>PUBLIC COMPANY PROFILE PREVIEW</small>
          <h1>{form.name || "填写企业名称"}</h1>
          <h2>{[form.industry || "选择所属行业", form.foundedYear ? `创立于 ${form.foundedYear.replace(/年$/, "")} 年` : ""].filter(Boolean).join(" · ")}</h2>
          {form.slogan.trim() && (
            <p style={{ color: "#007a8c", fontWeight: 700, margin: "4px 0" }}>
              “{form.slogan.trim()}”
            </p>
          )}
          <p>{form.intro || "补充企业简介后，学生将在机会详情与企业公开主页中看到完整介绍。"}</p>
          {honorChips.length > 0 && (
            <div className="company-credit-tags profile-facts" style={{ marginTop: "6px" }}>
              {honorChips.slice(0, 6).map((h) => (
                <span key={h} style={{ background: "#f5f9ea", color: "#2d5932", border: "1px solid #cbe3b8" }}>✦ {h}</span>
              ))}
            </div>
          )}
          <div className="company-credit-tags profile-facts">
            {[form.companySize, form.city, form.address]
              .filter((value) => value.trim())
              .map((value) => <span key={value}>{value}</span>)}
          </div>
          {form.recruitQrCode && (
            <div style={{ marginTop: "10px", display: "inline-grid", gap: "4px", justifyItems: "center", padding: "8px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #c6e6da" }}>
              <img src={form.recruitQrCode} alt="招募二维码" style={{ width: "92px", height: "92px", objectFit: "contain", background: "#fff", borderRadius: "6px" }} />
              <small style={{ fontSize: "11px", color: "#2c5a4f" }}>官方招募二维码</small>
            </div>
          )}
          {form.website && (
            <a href={form.website} target="_blank" rel="noreferrer">
              访问企业官网 ↗
            </a>
          )}
        </section>
        <form onSubmit={(e) => e.preventDefault()}>
          <div className="profile-completeness-card">
            <span><b>资料完整度 {completeness}%</b><small>带 * 为必填项，其余选填项可按企业实际情况补充</small></span>
            <i><em style={{ width: `${completeness}%` }} /></i>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="media-upload" style={{ display: "grid", gap: "8px" }}>
            <span style={{ fontWeight: 600, color: "#18303a" }}>企业品牌徽标 / Logo（选填，未上传自动启用内置科技徽标）</span>
            <TechAvatarPicker
              kind="enterprise"
              value={effectiveLogo}
              disabled={saving}
              onSelect={(url) => {
                void syncSessionAvatar(url);
              }}
            />
            <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ width: "fit-content", cursor: "pointer", marginTop: "4px" }}>
              上传自定义企业 Logo
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={(e) => logo(e.target.files?.[0])}
              />
            </label>
          </div>
          <label>
            企业名称 *
            <input
              value={form.name}
              onChange={(e) => change("name", e.target.value)}
              placeholder="例如：高诺产业集团 / 高诺集团"
            />
          </label>
          <label>
            所属行业 *
            <select
              value={form.industry}
              onChange={(e) => change("industry", e.target.value)}
            >
              <option value="">请选择行业</option>
              {industryOptions.filter((item) => item !== "全部行业").map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            所在城市 / 区域 *
            <input
              value={form.city}
              onChange={(e) => change("city", e.target.value)}
              placeholder="例如：长沙市岳麓区"
            />
          </label>
          <label>
            一句话品牌 / 招募 Slogan（选填）
            <input
              value={form.slogan}
              onChange={(e) => change("slogan", e.target.value)}
              placeholder="例如：土地更深广，种子好成长"
            />
          </label>
          <label>
            创立年份（选填）
            <input
              value={form.foundedYear}
              onChange={(e) => change("foundedYear", e.target.value)}
              placeholder="例如：2020年"
            />
          </label>
          <label>
            企业规模（选填）
            <select value={form.companySize} onChange={(e) => change("companySize", e.target.value)}>
              <option value="">暂不填写</option><option>1-49人</option><option>50-199人</option><option>200-499人</option><option>500-999人</option><option>1000人以上</option>
            </select>
          </label>
          <label>
            企业简介 *（不少于 15 字）
            <textarea
              rows={5}
              value={form.intro}
              onChange={(e) => change("intro", e.target.value)}
              placeholder="介绍企业定位、核心业务与人才成长土壤…"
            />
          </label>
          <label>
            核心业务板块（选填，用顿号或换行分隔）
            <input
              value={form.businessSegments}
              onChange={(e) => change("businessSegments", e.target.value)}
              placeholder="例如：再生铜精深加工、产业装备研发制造、供应链金融服务"
            />
          </label>
          <label>
            企业荣誉与资质亮点（选填，用顿号或换行分隔）
            <textarea
              rows={2}
              value={form.honors}
              onChange={(e) => change("honors", e.target.value)}
              placeholder="例如：湖南企业百强、湖南制造业企业百强、湖南省绿色工厂"
            />
          </label>
          <label>
            详细办公地址（选填）
            <input value={form.address} onChange={(e) => change("address", e.target.value)} placeholder="例如：长沙市岳麓区…" />
          </label>
          <label>
            企业官网链接（选填）
            <input
              type="url"
              value={form.website}
              onChange={(e) => change("website", e.target.value)}
              placeholder="https://"
            />
          </label>
          <div className="media-upload" style={{ display: "grid", gap: "8px", padding: "12px", borderRadius: "10px", background: "#f6fbf9", border: "1px solid #cbe4da" }}>
            <span style={{ fontWeight: 600, color: "#18303a" }}>企业通用招募 / 报名二维码（选填，上传后可在企业主页与无邮箱岗位自动展示）</span>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                上传招募二维码
                <input hidden type="file" accept="image/*" onChange={(e) => qrUpload(e.target.files?.[0])} />
              </label>
              {form.recruitQrCode && (
                <>
                  <img src={form.recruitQrCode} alt="二维码预览" style={{ width: "48px", height: "48px", objectFit: "contain", background: "#fff", borderRadius: "6px", border: "1px solid #d5e5df" }} />
                  <button type="button" className="danger-text-btn" onClick={() => change("recruitQrCode", "")}>移除</button>
                </>
              )}
            </div>
          </div>
          <fieldset className="enterprise-private-fields">
            <legend>内部联络信息（不在学生端公开）· 全部选填</legend>
            <label>联系人（选填）<input value={form.contactName} onChange={(e) => change("contactName", e.target.value)} /></label>
            <label>联系电话（选填）<input type="tel" value={form.contactPhone} onChange={(e) => change("contactPhone", e.target.value)} /></label>
            <label>联系邮箱（选填）<input type="email" value={form.contactEmail} onChange={(e) => change("contactEmail", e.target.value)} /></label>
            <label>统一社会信用代码（选填）<input value={form.creditCode} onChange={(e) => change("creditCode", e.target.value)} placeholder="18 位统一社会信用代码（选填）" /></label>
          </fieldset>
        </form>
      </div>
    </>
  );
}

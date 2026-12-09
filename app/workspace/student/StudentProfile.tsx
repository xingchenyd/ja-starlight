"use client";

import { useMemo, useState } from "react";
import { SafeAvatarImg } from "../../components/SafeImage";
import TechAvatarPicker from "../../components/TechAvatarPicker";
import { Dialog } from "../../components/ui";
import ResumePanel, { type StudentProfileForm } from "./ResumePanel";
import StudentSharePanel from "./StudentSharePanel";
import { studentRequest, type StudentExperience, type StudentUserMeta } from "./useStudentData";

type ProfileRecord = { id: string; payload: Record<string, unknown> };
type UploadResult = { url: string | null; key: string; name: string; type: string; size?: number };

type ExtendedResumeForm = StudentProfileForm & {
  avatarUrl: string;
  education: string;
  targetRole: string;
  discoverable: boolean;
};

type PortraitDraft = {
  id?: string;
  category: string;
  title: string;
  description: string;
  role: string;
  output: string;
  evidenceUrl: string;
  evidenceAssetKey: string;
  occurredAt: string;
  isPublic: boolean;
};

const blankPortrait = (): PortraitDraft => ({
  category: "个人项目",
  title: "",
  description: "",
  role: "",
  output: "",
  evidenceUrl: "",
  evidenceAssetKey: "",
  occurredAt: new Date().toISOString().slice(0, 10),
  isPublic: true,
});

function profileFrom(record?: ProfileRecord, userMeta?: StudentUserMeta | null): ExtendedResumeForm {
  const value = record?.payload || {};
  return {
    name: String(value.name || userMeta?.name || ""),
    school: String(value.school || ""),
    major: String(value.major || ""),
    grade: String(value.grade || ""),
    education: String(value.education || ""),
    targetRole: String(value.targetRole || ""),
    avatarUrl: String(userMeta?.avatarUrl || value.avatarUrl || ""),
    discoverable: userMeta ? userMeta.discoverable : value.discoverable !== false,
    headline: String(value.headline || ""),
    bio: String(value.bio || ""),
    skills: String(value.skills || ""),
    awards: String(value.awards || ""),
    phone: String(value.phone || ""),
    email: String(value.email || userMeta?.email || ""),
    resumeName: String(value.resumeName || ""),
    resumeKey: String(value.resumeKey || ""),
    resumeType: String(value.resumeType || ""),
    resumeSize: Number(value.resumeSize || 0),
  };
}

export default function StudentProfile({
  record,
  experiences,
  userMeta,
  privateLoading,
  privateError,
  reloadPrivateData,
  saveRecord,
  upload,
  flash,
}: {
  record?: ProfileRecord;
  experiences: StudentExperience[];
  userMeta?: StudentUserMeta | null;
  privateLoading: boolean;
  privateError: string;
  reloadPrivateData: () => void;
  saveRecord: (payload: Record<string, unknown>, id?: string) => Promise<string | null>;
  upload: (file: File, purpose?: string) => Promise<UploadResult | null>;
  flash: (message: string) => void;
}) {
  const profile = profileFrom(record, userMeta);
  const [draft, setDraft] = useState<ExtendedResumeForm>(profile);
  const [editingResume, setEditingResume] = useState(false);
  const [savingResume, setSavingResume] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [presetPickerOpen, setPresetPickerOpen] = useState(false);

  // Portrait modal state
  const [portraitOpen, setPortraitOpen] = useState(false);
  const [portraitDraft, setPortraitDraft] = useState<PortraitDraft>(blankPortrait);
  const [savingPortrait, setSavingPortrait] = useState(false);

  const skills = profile.skills.split(/[,，、]/).map((item) => item.trim()).filter(Boolean);
  const sortedPortraits = useMemo(
    () => [...experiences].sort((a, b) => Number(b.certified) - Number(a.certified) || b.sortOrder - a.sortOrder || String(b.occurredAt).localeCompare(String(a.occurredAt))),
    [experiences],
  );

  const saveBaseProfile = async (next: StudentProfileForm) => {
    const merged: ExtendedResumeForm = { ...profile, ...next };
    const id = await saveRecord({ ...record?.payload, ...merged }, record?.id);
    if (!id) return false;
    setDraft(merged);
    reloadPrivateData();
    return true;
  };

  const saveOnlineResume = async () => {
    if (!draft.name.trim() || !draft.school.trim()) return flash("请至少填写姓名与就读学校");
    setSavingResume(true);
    try {
      const id = await saveRecord({ ...record?.payload, ...draft }, record?.id);
      if (id) {
        await fetch("/api/auth/session", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: draft.name.trim(), avatarUrl: draft.avatarUrl, discoverable: draft.discoverable }),
        }).catch(() => {});
        setEditingResume(false);
        reloadPrivateData();
      }
    } finally {
      setSavingResume(false);
    }
  };

  const applyAvatarUrl = async (url: string) => {
    await fetch("/api/auth/session", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ avatarUrl: url }),
    });
    if (record?.id || profile.name) {
      await saveRecord({ ...record?.payload, ...profile, avatarUrl: url }, record?.id);
    }
    reloadPrivateData();
    flash("个人头像已更新，官网右上角与个人主页将同步显示");
  };

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    setAvatarBusy(true);
    try {
      const res = await upload(file, "avatar");
      if (res?.url) {
        await applyAvatarUrl(res.url);
      }
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSelectPresetAvatar = async (url: string) => {
    setAvatarBusy(true);
    try {
      await applyAvatarUrl(url);
    } finally {
      setAvatarBusy(false);
    }
  };

  const toggleDiscoverable = async (nextVal: boolean) => {
    await fetch("/api/auth/session", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ discoverable: nextVal }),
    });
    if (record?.id) {
      await saveRecord({ ...record?.payload, ...profile, discoverable: nextVal }, record.id);
    }
    reloadPrivateData();
    flash(nextVal ? "已对认证企业开启人才库可见" : "已关闭企业人才库可见");
  };

  const openAddPortrait = () => {
    setPortraitDraft(blankPortrait());
    setPortraitOpen(true);
  };

  const openEditPortrait = (item: StudentExperience) => {
    if (item.sourceType !== "manual") return;
    setPortraitDraft({
      id: item.id,
      category: item.category || "个人项目",
      title: item.title,
      description: item.description,
      role: item.role,
      output: item.output,
      evidenceUrl: item.evidenceUrl || "",
      evidenceAssetKey: "",
      occurredAt: (item.occurredAt || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
      isPublic: item.isPublic,
    });
    setPortraitOpen(true);
  };

  const savePortrait = async () => {
    if (!portraitDraft.title.trim()) return flash("请填写项目名称");
    if (!portraitDraft.description.trim()) return flash("请填写项目简介");
    if (!portraitDraft.role.trim()) return flash("请填写担任角色");
    if (!portraitDraft.output.trim()) return flash("请填写最终效果");
    setSavingPortrait(true);
    try {
      const res = await studentRequest("/api/student", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "save-experience", ...portraitDraft }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "项目画像保存失败");
      setPortraitOpen(false);
      reloadPrivateData();
      flash(portraitDraft.id ? "项目画像已更新" : "新项目画像已保存");
    } finally {
      setSavingPortrait(false);
    }
  };

  const deletePortrait = async (item: StudentExperience) => {
    if (item.sourceType !== "manual") return;
    const res = await studentRequest(`/api/student?experienceId=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (!res.ok) return flash("删除失败");
    reloadPrivateData();
    flash("项目画像已移除");
  };

  const togglePortraitPublic = async (item: StudentExperience) => {
    const res = await studentRequest("/api/student", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "set-experience-visibility", id: item.id, isPublic: !item.isPublic }),
    });
    if (!res.ok) return flash("公开状态更新失败");
    reloadPrivateData();
    flash(!item.isPublic ? "该画像已加入限时分享链接" : "该画像已设为仅自己可见");
  };

  const reorderPortrait = async (item: StudentExperience, delta: -1 | 1) => {
    const idx = sortedPortraits.findIndex((p) => p.id === item.id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sortedPortraits.length) return;
    const ids = sortedPortraits.map((p) => p.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    await studentRequest("/api/student", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reorder-experiences", ids }),
    });
    reloadPrivateData();
  };

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
        <div>
          <small style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.14em", color: "#008b9c" }}>PERSONAL HOMEPAGE & PORTRAIT</small>
          <h1 style={{ margin: "4px 0 0", fontSize: "24px", fontWeight: 700, color: "#18303a" }}>个人主页：在线简历与专属画像</h1>
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="v3-btn v3-btn-secondary"
            onClick={() => {
              setDraft(profile);
              setEditingResume(true);
            }}
          >
            编辑在线简历
          </button>
          <button type="button" className="v3-btn v3-btn-primary" onClick={openAddPortrait}>
            ＋ 上传项目画像
          </button>
        </div>
      </header>

      <div className="v3-profile-dual">
        {/* ==================== LEFT COLUMN: Avatar + PDF Resume + Online Resume ==================== */}
        <div style={{ display: "grid", gap: "16px" }}>
          {/* Avatar & Identity Card */}
          <section className="v3-surface-card">
            <div className="v3-avatar-uploader">
              <div className="v3-avatar-large">
                <SafeAvatarImg kind="student" src={profile.avatarUrl} seed={profile.name || profile.email} alt={profile.name || "头像"} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 700, color: "#18303a" }}>{profile.name || "待完善姓名"}</h2>
                  {userMeta?.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
                </div>
                <p style={{ margin: "4px 0 10px", fontSize: "13px", color: "#4e6872" }}>
                  {[profile.school, profile.major, profile.grade].filter(Boolean).join(" · ") || "完善院校与年级信息，让认证企业更快发现你"}
                </p>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="v3-btn v3-btn-teal-outline v3-btn-sm"
                    disabled={avatarBusy}
                    onClick={() => setPresetPickerOpen((v) => !v)}
                  >
                    {presetPickerOpen ? "收起内置头像" : "选择内置科技头像"}
                  </button>
                  <label className="v3-btn v3-btn-secondary v3-btn-sm" style={{ cursor: "pointer" }}>
                    {avatarBusy ? "正在保存…" : "上传自定义图片"}
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={(e) => handleAvatarUpload(e.target.files?.[0])} />
                  </label>
                </div>
              </div>
            </div>

            {presetPickerOpen && (
              <TechAvatarPicker
                kind="student"
                value={profile.avatarUrl}
                disabled={avatarBusy}
                compact={true}
                onSelect={handleSelectPresetAvatar}
              />
            )}

            <div style={{ padding: "10px 12px", borderRadius: "6px", background: "#f5f8f9", border: "1px solid #d7e2e5", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
              <div>
                <strong style={{ display: "block", fontSize: "13px", color: "#18303a" }}>允许认证企业发现我（人才库可见）</strong>
                <small style={{ fontSize: "12px", color: "#557078" }}>开启后，通过认证的企业可按学校/年级检索到你的在线简历与联系邮箱</small>
              </div>
              <input
                type="checkbox"
                checked={profile.discoverable}
                onChange={(e) => toggleDiscoverable(e.target.checked)}
                style={{ width: "18px", height: "18px", cursor: "pointer" }}
              />
            </div>
          </section>

          {/* PDF Attachment Resume */}
          <ResumePanel profile={profile} loading={privateLoading} upload={upload} save={saveBaseProfile} flash={flash} />

          {/* Structured Online Resume */}
          <section className="v3-surface-card">
            <div className="v3-card-head">
              <div>
                <h3>平台在线简历</h3>
                <p>在平台结构化录入的履历内容，可随限时链接与实习投递邮件同步展示</p>
              </div>
              <button
                type="button"
                className="v3-btn v3-btn-secondary v3-btn-sm"
                onClick={() => {
                  setDraft(profile);
                  setEditingResume(true);
                }}
              >
                编辑内容
              </button>
            </div>

            <div className="v3-resume-kv">
              <div>
                <small>联系邮箱（企业沟通可见）</small>
                <strong>{profile.email || userMeta?.email || "未填写"}</strong>
              </div>
              <div>
                <small>手机号码（仅自己与活动报名可见）</small>
                <strong>{profile.phone || "未填写"}</strong>
              </div>
              <div>
                <small>求职 / 实践方向</small>
                <strong>{profile.targetRole || "未填写"}</strong>
              </div>
              <div>
                <small>一句话定位</small>
                <strong>{profile.headline || "未填写"}</strong>
              </div>
            </div>

            <div>
              <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>核心技能标签</small>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                {skills.length ? skills.map((s) => <span key={s} className="v3-badge v3-badge-neutral">{s}</span>) : <span style={{ fontSize: "13px", color: "#738b94" }}>暂未添加技能标签</span>}
              </div>
            </div>

            {profile.education && (
              <div>
                <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>教育背景与主修课程</small>
                <p style={{ margin: "4px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>{profile.education}</p>
              </div>
            )}

            <div>
              <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>个人优势与自我介绍</small>
              <p style={{ margin: "4px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>{profile.bio || "点击右上角“编辑内容”补充个人优势与实践经历总结。"}</p>
            </div>

            <div>
              <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>奖项与荣誉成果</small>
              <p style={{ margin: "4px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>{profile.awards || "暂未填写奖项与荣誉。"}</p>
            </div>
          </section>
        </div>

        {/* ==================== RIGHT COLUMN: Exclusive Student Portrait & Timed Link ==================== */}
        <div style={{ display: "grid", gap: "16px" }}>
          {/* Timed Link Export Panel */}
          <StudentSharePanel flash={flash} />

          {/* Star Partner Status & Five-Field Portraits */}
          <section className="v3-surface-card">
            <div className="v3-card-head">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <h3>专属学生画像（{sortedPortraits.length}）</h3>
                  {userMeta?.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 已认证星光伙伴</span>}
                </div>
                <p>参加训练营/共创营或企业实习并在完成后经后台/企业确认，自动点亮「✦ 星光计划官方认证」标识；你也可自主上传项目画像。</p>
              </div>
              <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={openAddPortrait}>
                ＋ 新增画像
              </button>
            </div>

            {privateError && <p style={{ color: "#f65f4e", fontSize: "13px" }}>{privateError}</p>}

            {!privateLoading && !sortedPortraits.length && (
              <div style={{ textAlign: "center", padding: "32px 18px", border: "1px dashed #b4c7cd", borderRadius: "8px", background: "#f9fbfb" }}>
                <strong style={{ display: "block", color: "#22404d", marginBottom: "6px" }}>建立你的第一条五要素项目画像</strong>
                <p style={{ fontSize: "13px", color: "#557078", margin: "0 0 14px" }}>
                  包含项目名称、项目简介、担任角色、最终效果与相关链接，支持一键导出为限时链接发送给企业 HR。
                </p>
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={openAddPortrait}>
                  立即添加项目画像
                </button>
              </div>
            )}

            <div style={{ display: "grid", gap: "12px" }}>
              {sortedPortraits.map((item, idx) => (
                <article key={item.id} className={`v3-portrait-card ${item.certified ? "is-certified" : ""}`}>
                  <div className="v3-portrait-top">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      {item.certified ? (
                        <span className="v3-badge v3-badge-official">✦ {item.badgeLabel || "星光计划官方认证"}</span>
                      ) : (
                        <span className="v3-badge v3-badge-neutral">{item.category || "自主上传"}</span>
                      )}
                      <strong style={{ fontSize: "15px", color: "#18303a" }}>{item.title}</strong>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <button
                        type="button"
                        className="v3-btn v3-btn-secondary v3-btn-sm"
                        style={{ height: "26px", padding: "0 8px", fontSize: "12px" }}
                        onClick={() => togglePortraitPublic(item)}
                      >
                        {item.isPublic ? "限时链接公开" : "仅自己可见"}
                      </button>
                      <button type="button" disabled={idx === 0} className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "26px", padding: "0 7px" }} onClick={() => reorderPortrait(item, -1)}>↑</button>
                      <button type="button" disabled={idx === sortedPortraits.length - 1} className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "26px", padding: "0 7px" }} onClick={() => reorderPortrait(item, 1)}>↓</button>
                      {item.sourceType === "manual" && (
                        <>
                          <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "26px", padding: "0 8px", fontSize: "12px" }} onClick={() => openEditPortrait(item)}>编辑</button>
                          <button type="button" className="v3-link-btn" style={{ color: "#f65f4e", fontSize: "12px" }} onClick={() => deletePortrait(item)}>删除</button>
                        </>
                      )}
                    </div>
                  </div>

                  <dl className="v3-portrait-grid5">
                    <div>
                      <dt>担任角色</dt>
                      <dd><strong>{item.role || "核心成员"}</strong></dd>
                    </div>
                    <div>
                      <dt>相关链接</dt>
                      <dd>
                        {item.evidenceUrl ? (
                          <a href={item.evidenceUrl} target="_blank" rel="noreferrer" style={{ color: "#008b9c", fontWeight: 500 }}>
                            查看相关链接 / 成果证明 ↗
                          </a>
                        ) : (
                          <span style={{ color: "#738b94" }}>未附链接</span>
                        )}
                      </dd>
                    </div>
                    <div className="is-full">
                      <dt>项目简介</dt>
                      <dd>{item.description || "暂无简介"}</dd>
                    </div>
                    <div className="is-full">
                      <dt>最终效果</dt>
                      <dd style={{ fontWeight: 500, color: "#22404d" }}>{item.output || "已完成项目目标"}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Edit Online Resume Modal */}
      <Dialog
        open={editingResume}
        title="编辑平台在线简历"
        description="完善后的在线简历将用于生成限时链接、预填活动报名表及向认证企业展示。"
        onClose={() => setEditingResume(false)}
        footer={
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setEditingResume(false)}>取消</button>
            <button type="button" className="v3-btn v3-btn-primary" disabled={savingResume} onClick={saveOnlineResume}>
              {savingResume ? "正在保存…" : "保存在线简历"}
            </button>
          </div>
        }
      >
        <div style={{ display: "grid", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label className="v3-field"><span>姓名 *</span><input value={draft.name} onChange={(e) => setDraft((v) => ({ ...v, name: e.target.value }))} /></label>
            <label className="v3-field"><span>年级（如：2027届 / 大三）*</span><input value={draft.grade} onChange={(e) => setDraft((v) => ({ ...v, grade: e.target.value }))} placeholder="如：2027届本科" /></label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label className="v3-field"><span>就读学校 *</span><input value={draft.school} onChange={(e) => setDraft((v) => ({ ...v, school: e.target.value }))} placeholder="如：中南大学 / 湖南大学" /></label>
            <label className="v3-field"><span>专业名称</span><input value={draft.major} onChange={(e) => setDraft((v) => ({ ...v, major: e.target.value }))} placeholder="如：信息管理与信息系统" /></label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label className="v3-field"><span>联系邮箱（供感兴趣的企业主动联系）</span><input type="email" value={draft.email} onChange={(e) => setDraft((v) => ({ ...v, email: e.target.value }))} /></label>
            <label className="v3-field"><span>联系电话（仅自己与报名表可见）</span><input type="tel" value={draft.phone} onChange={(e) => setDraft((v) => ({ ...v, phone: e.target.value }))} /></label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label className="v3-field"><span>意向实习 / 岗位方向</span><input value={draft.targetRole} onChange={(e) => setDraft((v) => ({ ...v, targetRole: e.target.value }))} placeholder="如：产品经理 / 数据分析实习生" /></label>
            <label className="v3-field"><span>一句话个人定位</span><input value={draft.headline} onChange={(e) => setDraft((v) => ({ ...v, headline: e.target.value }))} placeholder="如：具备全栈原型与数据分析能力的复合型学生" /></label>
          </div>
          <label className="v3-field"><span>核心技能（使用逗号分隔）</span><input value={draft.skills} onChange={(e) => setDraft((v) => ({ ...v, skills: e.target.value }))} placeholder="Python, SQL, 用户调研, Figma, 数据可视化" /></label>
          <label className="v3-field"><span>教育背景补充（GPA、主修课程等）</span><textarea rows={2} value={draft.education} onChange={(e) => setDraft((v) => ({ ...v, education: e.target.value }))} /></label>
          <label className="v3-field"><span>个人优势与自我介绍</span><textarea rows={3} value={draft.bio} onChange={(e) => setDraft((v) => ({ ...v, bio: e.target.value }))} /></label>
          <label className="v3-field"><span>奖项与荣誉成果</span><textarea rows={2} value={draft.awards} onChange={(e) => setDraft((v) => ({ ...v, awards: e.target.value }))} /></label>
        </div>
      </Dialog>

      {/* Add / Edit 5-Field Student Portrait Modal */}
      <Dialog
        open={portraitOpen}
        title={portraitDraft.id ? "编辑项目画像" : "上传学生项目画像"}
        description="按五要素标准填写你的代表项目或实践成果，保存后自动纳入你的限时画像链接。"
        onClose={() => setPortraitOpen(false)}
        footer={
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setPortraitOpen(false)}>取消</button>
            <button type="button" className="v3-btn v3-btn-primary" disabled={savingPortrait} onClick={savePortrait}>
              {savingPortrait ? "正在保存…" : "保存项目画像"}
            </button>
          </div>
        }
      >
        <div style={{ display: "grid", gap: "12px" }}>
          <label className="v3-field">
            <span>1. 项目名称 *</span>
            <input value={portraitDraft.title} onChange={(e) => setPortraitDraft((v) => ({ ...v, title: e.target.value }))} placeholder="例如：校园新能源出行调研与商业共创课题" />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label className="v3-field">
              <span>2. 担任角色 *</span>
              <input value={portraitDraft.role} onChange={(e) => setPortraitDraft((v) => ({ ...v, role: e.target.value }))} placeholder="例如：项目负责人 / 数据分析主笔" />
            </label>
            <label className="v3-field">
              <span>项目完成时间 & 类别</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input type="date" value={portraitDraft.occurredAt} onChange={(e) => setPortraitDraft((v) => ({ ...v, occurredAt: e.target.value }))} />
                <select value={portraitDraft.category} onChange={(e) => setPortraitDraft((v) => ({ ...v, category: e.target.value }))}>
                  <option>个人项目</option>
                  <option>商业共创</option>
                  <option>学科竞赛</option>
                  <option>实习实践</option>
                  <option>科研创新</option>
                  <option>公益实践</option>
                </select>
              </div>
            </label>
          </div>
          <label className="v3-field">
            <span>3. 项目简介 *</span>
            <textarea rows={3} value={portraitDraft.description} onChange={(e) => setPortraitDraft((v) => ({ ...v, description: e.target.value }))} placeholder="简述项目背景、解决的核心问题与你承担的关键动作…" />
          </label>
          <label className="v3-field">
            <span>4. 最终效果 *</span>
            <textarea rows={2} value={portraitDraft.output} onChange={(e) => setPortraitDraft((v) => ({ ...v, output: e.target.value }))} placeholder="量化或具体说明最终产出（如：输出 30 页调研报告并获省赛一等奖 / 方案被企业采纳落地）" />
          </label>
          <label className="v3-field">
            <span>5. 相关链接（作品集 / GitHub / 公众号报道链接，或直接上传证明配图）</span>
            <div style={{ display: "flex", gap: "8px" }}>
              <input type="url" value={portraitDraft.evidenceUrl} onChange={(e) => setPortraitDraft((v) => ({ ...v, evidenceUrl: e.target.value }))} placeholder="https://..." style={{ flex: 1 }} />
              <label className="v3-btn v3-btn-secondary" style={{ cursor: "pointer" }}>
                上传证明图
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = await upload(f, "media");
                    if (r?.url) setPortraitDraft((v) => ({ ...v, evidenceUrl: r.url || "", evidenceAssetKey: r.key }));
                  }}
                />
              </label>
            </div>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#22404d" }}>
            <input type="checkbox" checked={portraitDraft.isPublic} onChange={(e) => setPortraitDraft((v) => ({ ...v, isPublic: e.target.checked }))} />
            <span>将该画像纳入导出的限时分享链接与认证企业人才库展示</span>
          </label>
        </div>
      </Dialog>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { SidePanel } from "../../components/ui";
import { SafeAvatarImg } from "../../components/SafeImage";

type Portrait = {
  id: string;
  category: string;
  title: string;
  role: string;
  description: string;
  output: string;
  evidenceUrl: string;
  badgeLabel: string;
  occurredAt: string;
  certified: boolean;
};

type TalentStudent = {
  id: string;
  name: string;
  contactEmail: string;
  avatarUrl: string;
  isStarPartner: boolean;
  starPartnerNote: string;
  school: string;
  major: string;
  grade: string;
  education: string;
  targetRole: string;
  headline: string;
  bio: string;
  skills: string[];
  awards: string;
  certifiedCount: number;
  portraits: Portrait[];
};

export default function EnterpriseTalentPool({
  companyName,
  onNavigateProfile,
  flash,
}: {
  companyName?: string;
  onNavigateProfile: () => void;
  flash: (msg: string) => void;
}) {
  const [students, setStudents] = useState<TalentStudent[]>([]);
  const [facets, setFacets] = useState<{ schools: string[]; grades: string[]; majors: string[] }>({ schools: [], grades: [], majors: [] });
  const [loading, setLoading] = useState(true);
  const [unverifiedError, setUnverifiedError] = useState("");

  const [query, setQuery] = useState("");
  const [school, setSchool] = useState("");
  const [grade, setGrade] = useState("");
  const [starOnly, setStarOnly] = useState(false);
  const [certOnly, setCertOnly] = useState(false);
  const [selected, setSelected] = useState<TalentStudent | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setUnverifiedError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (school) params.set("school", school);
      if (grade) params.set("grade", grade);
      if (starOnly) params.set("starPartnerOnly", "1");
      if (certOnly) params.set("certifiedOnly", "1");
      const res = await fetch(`/api/talent?${params.toString()}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) {
        setUnverifiedError(data.error || "完成企业主体资料认证后，即可浏览学生人才库并获取联系邮箱。");
        setStudents([]);
        return;
      }
      if (!res.ok) throw new Error(data.error || "读取学生人才库失败");
      setStudents(data.students || []);
      if (data.facets) setFacets(data.facets);
    } catch (e) {
      flash(e instanceof Error ? e.message : "人才库加载失败");
    } finally {
      setLoading(false);
    }
  }, [query, school, grade, starOnly, certOnly, flash]);

  useEffect(() => {
    const timer = window.setTimeout(load, 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      flash(`已复制学生邮箱：${email}`);
    } catch {
      flash("请手动选中邮箱地址复制");
    }
  };

  const contactByEmail = async (s: TalentStudent, provider: "gmail" | "qq" | "163" | "mailto") => {
    const subject = `【${companyName || "星光计划合作企业"}实习/合作邀约】致 ${s.name} 同学`;
    const body = `${s.name} 同学你好：\n\n我们在星光计划人才库看到你的在线简历与项目画像，非常认可你的实践经历，希望能与你进一步沟通实习或项目机会。\n\n期待你的回复！\n${companyName || "合作企业招聘团队"}`;
    await navigator.clipboard.writeText(`收件人：${s.contactEmail}\n主题：${subject}\n\n${body}`).catch(() => {});
    if (provider === "gmail") {
      window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(s.contactEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, "_blank", "noopener,noreferrer");
    } else if (provider === "qq") {
      window.open("https://mail.qq.com/", "_blank", "noopener,noreferrer");
      flash("已复制邀约内容与学生邮箱并打开 QQ 邮箱，可直接粘贴发送");
    } else if (provider === "163") {
      window.open("https://mail.163.com/", "_blank", "noopener,noreferrer");
      flash("已复制邀约内容与学生邮箱并打开网易邮箱，可直接粘贴发送");
    } else {
      window.location.href = `mailto:${encodeURIComponent(s.contactEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
  };

  if (unverifiedError) {
    return (
      <section className="v3-surface-card" style={{ textAlign: "center", padding: "48px 24px" }}>
        <span className="v3-badge v3-badge-warn" style={{ margin: "0 auto" }}>企业主体认证待完成</span>
        <h2 style={{ margin: "8px 0 4px", fontSize: "20px", color: "#18303a" }}>完成企业认证后解锁学生人才库</h2>
        <p style={{ margin: "0 auto 16px", maxWidth: "480px", fontSize: "14px", color: "#557078", lineHeight: 1.65 }}>
          {unverifiedError} 为保护学生联系邮箱安全，仅向通过平台审核认证的企业开放主动寻才。
        </p>
        <div>
          <button type="button" className="v3-btn v3-btn-primary" onClick={onNavigateProfile}>
            前往完善企业资料并提交认证 →
          </button>
        </div>
      </section>
    );
  }

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <header>
        <small style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.14em", color: "#008b9c" }}>TALENT DISCOVERY</small>
        <h1 style={{ margin: "4px 0 4px", fontSize: "24px", fontWeight: 700, color: "#18303a" }}>查看学生 · 青年人才库</h1>
        <p style={{ margin: 0, fontSize: "14px", color: "#4e6872" }}>按学校、年级、技能或官方认证画像检索优秀青年，直接查看联系邮箱主动建联。</p>
      </header>

      <div className="v3-filter-bar">
        <div className="v3-filter-top">
          <div className="v3-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索学生姓名、学校、专业、技能标签或项目关键词…" />
            {query && <button type="button" className="v3-link-btn" onClick={() => setQuery("")}>清空</button>}
          </div>

          <select value={school} onChange={(e) => setSchool(e.target.value)} style={{ height: "36px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff", fontSize: "13px" }}>
            <option value="">全部高校</option>
            {facets.schools.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
          </select>

          <select value={grade} onChange={(e) => setGrade(e.target.value)} style={{ height: "36px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff", fontSize: "13px" }}>
            <option value="">全部年级</option>
            {facets.grades.map((gr) => <option key={gr} value={gr}>{gr}</option>)}
          </select>
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">认证筛选</span>
          <button type="button" className={`v3-pill ${!starOnly && !certOnly ? "is-active" : ""}`} onClick={() => { setStarOnly(false); setCertOnly(false); }}>
            全部学生
          </button>
          <button type="button" className={`v3-pill ${starOnly ? "is-active" : ""}`} onClick={() => setStarOnly((v) => !v)}>
            ✦ 星光伙伴
          </button>
          <button type="button" className={`v3-pill ${certOnly ? "is-active" : ""}`} onClick={() => setCertOnly((v) => !v)}>
            ✦ 拥有星光计划官方认证画像
          </button>
          {(query || school || grade || starOnly || certOnly) && (
            <button type="button" className="v3-link-btn" style={{ marginLeft: "8px" }} onClick={() => { setQuery(""); setSchool(""); setGrade(""); setStarOnly(false); setCertOnly(false); }}>
              清空筛选
            </button>
          )}
        </div>
      </div>

      <div style={{ fontSize: "13px", color: "#557078" }}>
        {loading ? "正在检索人才库…" : `共匹配到 ${students.length} 位公开履历学生`}
      </div>

      <div className="v3-talent-grid">
        {students.map((s) => (
          <article key={s.id} className="v3-talent-card">
            <div className="v3-talent-head">
              <div className="v3-avatar-circle" style={{ width: "46px", height: "46px", fontSize: "16px", background: "transparent" }}>
                <SafeAvatarImg kind="student" src={s.avatarUrl} seed={s.name || s.id} alt={s.name} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: "16px", color: "#18303a" }}>{s.name}</strong>
                  {s.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
                  {s.certifiedCount > 0 && <span className="v3-badge v3-badge-official">✦ {s.certifiedCount} 项官方认证</span>}
                </div>
                <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#4e6872" }}>
                  {[s.school || "未填学校", s.major, s.grade].filter(Boolean).join(" · ")}
                </p>
              </div>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setSelected(s)}>
                查看履历与画像
              </button>
            </div>

            {(s.headline || s.bio) && (
              <p style={{ margin: 0, fontSize: "13px", color: "#22404d", lineHeight: 1.55, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {s.headline || s.bio}
              </p>
            )}

            {s.skills.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {s.skills.slice(0, 6).map((sk) => <span key={sk} className="v3-badge v3-badge-neutral">{sk}</span>)}
              </div>
            )}

            <div className="v3-talent-email-bar">
              <span style={{ color: "#22404d", fontWeight: 500, wordBreak: "break-all" }}>邮箱：{s.contactEmail}</span>
              <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" style={{ height: "28px" }} onClick={() => copyEmail(s.contactEmail)}>
                  复制邮箱
                </button>
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" style={{ height: "28px" }} onClick={() => setSelected(s)}>
                  主动联系
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {!loading && !students.length && (
        <div className="v3-surface-card" style={{ textAlign: "center", padding: "36px 20px" }}>
          <strong style={{ color: "#22404d" }}>当前筛选条件下暂无匹配学生</strong>
          <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#557078" }}>可尝试切换学校、年级或清空搜索词。</p>
        </div>
      )}

      <SidePanel
        open={Boolean(selected)}
        title={selected ? `${selected.name} · 在线简历与项目画像` : "学生详情"}
        description={selected ? [selected.school, selected.major, selected.grade].filter(Boolean).join(" · ") : undefined}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between", width: "100%" }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => contactByEmail(selected, "mailto")}>默认邮箱发信</button>
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => contactByEmail(selected, "qq")}>QQ邮箱发信</button>
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => contactByEmail(selected, "163")}>网易邮箱发信</button>
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => contactByEmail(selected, "gmail")}>Gmail发信</button>
              </div>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setSelected(null)}>关闭</button>
            </div>
          ) : null
        }
      >
        {selected && (
          <div style={{ display: "grid", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderRadius: "8px", background: "#eef7f8", border: "1px solid #99d9df" }}>
              <div>
                <small style={{ display: "block", fontSize: "11px", color: "#285f74" }}>学生直接联系邮箱</small>
                <strong style={{ fontSize: "15px", color: "#18303a" }}>{selected.contactEmail}</strong>
              </div>
              <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => copyEmail(selected.contactEmail)}>
                复制邮箱
              </button>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {selected.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
              {selected.targetRole && <span className="v3-badge v3-badge-neutral">意向：{selected.targetRole}</span>}
              {selected.skills.map((sk) => <span key={sk} className="v3-badge v3-badge-neutral">{sk}</span>)}
            </div>

            {selected.bio && (
              <div>
                <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#18303a" }}>个人简介</h4>
                <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.65, color: "#22404d", whiteSpace: "pre-line" }}>{selected.bio}</p>
              </div>
            )}

            {selected.education && (
              <div>
                <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#18303a" }}>教育背景</h4>
                <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.65, color: "#22404d", whiteSpace: "pre-line" }}>{selected.education}</p>
              </div>
            )}

            {selected.awards && (
              <div>
                <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#18303a" }}>荣誉奖项</h4>
                <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.65, color: "#22404d", whiteSpace: "pre-line" }}>{selected.awards}</p>
              </div>
            )}

            <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "12px" }}>
              <h4 style={{ margin: "0 0 10px", fontSize: "15px", color: "#18303a" }}>公开项目与实践画像（{selected.portraits.length}）</h4>
              <div style={{ display: "grid", gap: "10px" }}>
                {selected.portraits.map((p) => (
                  <article key={p.id} className={`v3-portrait-card ${p.certified ? "is-certified" : ""}`}>
                    <div className="v3-portrait-top">
                      <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                        {p.certified ? <span className="v3-badge v3-badge-official">✦ {p.badgeLabel || "星光计划官方认证"}</span> : <span className="v3-badge v3-badge-neutral">{p.category}</span>}
                        <strong style={{ fontSize: "14px" }}>{p.title}</strong>
                      </div>
                    </div>
                    <dl className="v3-portrait-grid5">
                      <div><dt>担任角色</dt><dd><strong>{p.role || "参与者"}</strong></dd></div>
                      <div><dt>相关链接</dt><dd>{p.evidenceUrl ? <a href={p.evidenceUrl} target="_blank" rel="noreferrer" style={{ color: "#008b9c" }}>查看链接 ↗</a> : "—"}</dd></div>
                      <div className="is-full"><dt>项目简介</dt><dd>{p.description}</dd></div>
                      <div className="is-full"><dt>最终效果</dt><dd>{p.output}</dd></div>
                    </dl>
                  </article>
                ))}
                {!selected.portraits.length && <p style={{ margin: 0, fontSize: "13px", color: "#738b94" }}>暂未上传公开项目画像。</p>}
              </div>
            </div>
          </div>
        )}
      </SidePanel>
    </div>
  );
}

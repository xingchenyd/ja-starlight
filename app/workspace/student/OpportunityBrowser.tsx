/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { SidePanel } from "../../components/ui";
import FavoriteButton from "../../components/catalog/FavoriteButton";
import SmartEmailApplyModal from "../../components/SmartEmailApplyModal";
import { SafeAvatarImg } from "../../components/SafeImage";
import type { Job } from "../../data";
import {
  defaultStudentOpportunityFilters,
  parseStudentOpportunityFilters,
  studentOpportunityUrl,
  type StudentOpportunityFilters,
} from "../../../lib/catalog/student-opportunity-url";
import type { StudentFavorite } from "./useStudentData";

const jobCategories = ["全部类别", "产品运营", "技术研发", "数据分析", "品牌内容", "数字化与AI", "智能制造", "金融与商业", "综合职能", "项目实践", "公益实践"];
const degreeOptions = ["全部学历", "不限", "大专", "本科", "硕士", "博士"];
const salaryPresets = [
  { label: "薪资不限", min: 0, max: 500 },
  { label: "100–150 元/天", min: 100, max: 150 },
  { label: "150–250 元/天", min: 150, max: 250 },
  { label: "250+ 元/天", min: 250, max: 500 },
] as const;

export default function OpportunityBrowser({
  allJobs,
  initialItem,
  favorites,
  studentProfile,
  isStarPartner,
  onNavigate,
  onToggleFavorite,
  flash,
}: {
  allJobs: Job[];
  initialItem?: string;
  favorites: StudentFavorite[];
  studentProfile?: Record<string, unknown>;
  isStarPartner?: boolean;
  onNavigate: (tab: string, itemId?: string, preserveSearch?: boolean) => void;
  onToggleFavorite: (targetType: "job", targetId: string, snapshot: Record<string, unknown>) => Promise<boolean>;
  flash: (message: string) => void;
}) {
  const [filters, setFilters] = useState<StudentOpportunityFilters>(defaultStudentOpportunityFilters);
  const [queryDraft, setQueryDraft] = useState("");
  const [locationReady, setLocationReady] = useState(false);
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const selected = initialItem ? allJobs.find((job) => job.id === initialItem) || null : null;

  useEffect(() => {
    if (!locationReady) return;
    const timer = window.setTimeout(() => {
      setFilters((current) => (current.query === queryDraft.trim() ? current : { ...current, query: queryDraft.trim() }));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [queryDraft, locationReady]);

  useEffect(() => {
    if (!locationReady || window.location.pathname !== "/workspace/student/opportunities") return;
    window.history.replaceState(window.history.state, "", studentOpportunityUrl(filters, initialItem));
  }, [filters, initialItem, locationReady]);

  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== "/workspace/student/opportunities") return;
      const restored = parseStudentOpportunityFilters(window.location.search);
      setFilters(restored);
      setQueryDraft(restored.query);
      setLocationReady(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { 全部类别: allJobs.length };
    for (const job of allJobs) map[job.jobCategory] = (map[job.jobCategory] || 0) + 1;
    return map;
  }, [allJobs]);

  const shown = useMemo(
    () =>
      allJobs
        .filter((job) => {
          const haystack = `${job.company}${job.title}${job.jobCategory}${job.city || ""}${(job.tags || []).join("")}${job.summary}`.toLowerCase();
          return (
            (filters.category === "全部类别" || job.jobCategory === filters.category) &&
            (filters.degree === "全部学历" || !job.degree || job.degree === "不限" || job.degree === filters.degree) &&
            Number(job.salaryMax || 500) >= filters.salaryMin &&
            Number(job.salaryMin || 0) <= filters.salaryMax &&
            haystack.includes(filters.query.toLowerCase())
          );
        })
        .sort((a, b) =>
          filters.sort === "salary-high"
            ? Number(b.salaryMax || 0) - Number(a.salaryMax || 0)
            : filters.sort === "salary-low"
              ? Number(a.salaryMin || 0) - Number(b.salaryMin || 0)
              : String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")),
        ),
    [allJobs, filters],
  );

  const reset = () => {
    setFilters(defaultStudentOpportunityFilters);
    setQueryDraft("");
  };

  const isFavorite = (job: Job) => favorites.some((f) => f.targetType === "job" && f.targetId === job.id && f.status !== "removed");
  const toggleFav = async (job: Job) => {
    try {
      const active = await onToggleFavorite("job", job.id, { title: job.title, company: job.company, summary: job.summary, status: job.status, cover: job.logoUrl || "" });
      flash(active ? "已收藏该实习岗位" : "已取消收藏");
    } catch (e) {
      flash(e instanceof Error ? e.message : "收藏失败");
    }
  };

  const studentContext = useMemo(
    () => ({
      signedIn: true,
      name: String(studentProfile?.name || ""),
      school: String(studentProfile?.school || ""),
      major: String(studentProfile?.major || ""),
      grade: String(studentProfile?.grade || ""),
      skills: String(studentProfile?.skills || ""),
      headline: String(studentProfile?.headline || ""),
      bio: String(studentProfile?.bio || ""),
      awards: String(studentProfile?.awards || ""),
      resumeKey: String(studentProfile?.resumeKey || ""),
      resumeName: String(studentProfile?.resumeName || ""),
      isStarPartner: Boolean(isStarPartner),
    }),
    [studentProfile, isStarPartner],
  );

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "16px" }}>
        <div>
          <small style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.14em", color: "#008b9c" }}>ENTERPRISE INTERNSHIPS</small>
          <h1 style={{ margin: "4px 0 0", fontSize: "24px", fontWeight: 700, color: "#18303a" }}>企业实习机会</h1>
        </div>
        <select
          value={filters.sort}
          onChange={(e) => setFilters((c) => ({ ...c, sort: e.target.value as StudentOpportunityFilters["sort"] }))}
          style={{ height: "34px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff", fontSize: "13px" }}
        >
          <option value="latest">按最新发布排序</option>
          <option value="salary-high">按日薪从高到低</option>
          <option value="salary-low">按日薪从低到高</option>
        </select>
      </header>

      <div className="v3-filter-bar">
        <div className="v3-filter-top">
          <div className="v3-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input value={queryDraft} onChange={(e) => setQueryDraft(e.target.value)} placeholder="搜索企业名称、实习岗位、城市或技能要求…" />
            {queryDraft && <button type="button" className="v3-link-btn" onClick={() => setQueryDraft("")}>清空</button>}
          </div>
          {(filters.query || filters.category !== "全部类别" || filters.degree !== "全部学历" || filters.salaryMin !== 0 || filters.salaryMax !== 500) && (
            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={reset}>重置筛选</button>
          )}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">岗位方向</span>
          {jobCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`v3-pill ${filters.category === cat ? "is-active" : ""}`}
              onClick={() => setFilters((c) => ({ ...c, category: cat }))}
            >
              {cat}
              {countsByCategory[cat] !== undefined && <em>({countsByCategory[cat]})</em>}
            </button>
          ))}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">日薪与学历</span>
          {salaryPresets.map((p) => {
            const active = filters.salaryMin === p.min && filters.salaryMax === p.max;
            return (
              <button
                key={p.label}
                type="button"
                className={`v3-pill ${active ? "is-active" : ""}`}
                onClick={() => setFilters((c) => ({ ...c, salaryMin: p.min, salaryMax: p.max }))}
              >
                {p.label}
              </button>
            );
          })}
          <span style={{ color: "#d7e2e5", margin: "0 4px" }}>|</span>
          {degreeOptions.map((deg) => (
            <button
              key={deg}
              type="button"
              className={`v3-pill ${filters.degree === deg ? "is-active" : ""}`}
              onClick={() => setFilters((c) => ({ ...c, degree: deg }))}
            >
              {deg}
            </button>
          ))}
        </div>
      </div>

      <div style={{ fontSize: "13px", color: "#557078" }}>
        共筛选出 <strong>{shown.length}</strong> 个审核认证企业实习岗位
      </div>

      <div style={{ display: "grid", gap: "12px" }}>
        {shown.map((job) => (
          <article key={job.id} className="v3-surface-card" style={{ padding: "18px 20px", display: "grid", gridTemplateColumns: "50px 1.25fr 1.5fr auto", gap: "16px", alignItems: "center" }}>
            <div className="v3-job-logo" style={{ background: "transparent" }}>
              <SafeAvatarImg kind="enterprise" src={job.logoUrl} seed={job.company} alt={job.company} />
            </div>
            <div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px", flexWrap: "wrap" }}>
                <span className="v3-badge v3-badge-neutral">{job.jobCategory}</span>
                {job.programName && <span className="v3-badge v3-badge-star-partner">✦ {job.programName}</span>}
                <span style={{ fontSize: "13px", color: "#008b9c", fontWeight: 500 }}>{job.company}</span>
              </div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                <button
                  type="button"
                  onClick={() => onNavigate("opportunities", job.id, true)}
                  style={{ background: "none", border: 0, padding: 0, color: "#18303a", font: "inherit", cursor: "pointer", textAlign: "left" }}
                >
                  {job.title}
                </button>
              </h3>
            </div>
            <div>
              <p style={{ margin: "0 0 4px", fontSize: "13px", color: "#4e6872" }}>{job.summary}</p>
              <small style={{ fontSize: "12px", color: "#738b94" }}>
                {[
                  job.city || "长沙",
                  job.mode,
                  job.duration,
                  job.salary || "薪资面议",
                  job.returnOffer ? "可转正" : "",
                  job.contactEmail ? `HR邮箱：${job.contactEmail}` : job.applyQrCode ? "支持扫码报名" : job.applyUrl ? "支持在线网申" : "",
                ].filter(Boolean).join(" · ")}
              </small>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => setApplyJob(job)}>
                {job.applyQrCode && !job.contactEmail ? "扫码投递" : "立即投递"}
              </button>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => onNavigate("opportunities", job.id, true)}>
                详情
              </button>
              <FavoriteButton active={isFavorite(job)} label={`${job.company} ${job.title}`} onToggle={() => toggleFav(job)} />
            </div>
          </article>
        ))}
      </div>

      {!shown.length && (
        <div className="v3-surface-card" style={{ textAlign: "center", padding: "36px 20px" }}>
          <strong style={{ color: "#22404d" }}>未找到符合当前筛选条件的实习岗位</strong>
          <div style={{ marginTop: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={reset}>重置筛选条件</button>
          </div>
        </div>
      )}

      <SidePanel
        open={Boolean(selected)}
        title={selected?.title || "实习岗位详情"}
        description={selected ? `${selected.company} · ${selected.city || "长沙"} · ${selected.salary || "薪资面议"}` : undefined}
        onClose={() => onNavigate("opportunities", undefined, true)}
        footer={
          selected ? (
            <div style={{ display: "flex", gap: "10px", width: "100%", justifyContent: "flex-end" }}>
              <button type="button" className="v3-btn v3-btn-secondary" onClick={() => onNavigate("opportunities", undefined, true)}>关闭</button>
              <button type="button" className="v3-btn v3-btn-primary" onClick={() => setApplyJob(selected)}>
                发送邮件投递（附在线简历与限时画像）
              </button>
            </div>
          ) : null
        }
      >
        {selected && (
          <div style={{ display: "grid", gap: "16px" }}>
            {selected.applyQrCode && (
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #bce4d4", display: "flex", alignItems: "center", gap: "14px" }}>
                <img src={selected.applyQrCode} alt="报名二维码" style={{ width: "108px", height: "108px", objectFit: "contain", background: "#fff", borderRadius: "8px", padding: "4px", border: "1px solid #d4e8df" }} />
                <div>
                  <strong style={{ display: "block", fontSize: "14px", color: "#0e3d33" }}>官方扫码投递通道</strong>
                  <span style={{ fontSize: "12.5px", color: "#42685e" }}>{selected.applyNote || "手机微信扫码即可填写企业实习申请表，并可点击下方登记平台投递记录。"}</span>
                </div>
              </div>
            )}
            {selected.contactEmail && (
              <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                <div>
                  <small style={{ display: "block", fontSize: "11px", color: "#557078" }}>HR 简历接收邮箱</small>
                  <strong style={{ fontSize: "14px", color: "#22404d" }}>{selected.contactEmail}</strong>
                </div>
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => setApplyJob(selected)}>
                  多邮箱直达投递
                </button>
              </div>
            )}
            <div>
              <h4 style={{ margin: "0 0 6px", color: "#18303a" }}>岗位简介</h4>
              <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.7, color: "#22404d" }}>{selected.summary}</p>
            </div>
            <div>
              <h4 style={{ margin: "0 0 6px", color: "#18303a" }}>岗位职责</h4>
              <ol style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px", fontSize: "14px", lineHeight: 1.65 }}>
                {selected.responsibilities.map((r) => <li key={r}>{r}</li>)}
              </ol>
            </div>
            {selected.requirements.length > 0 && (
              <div>
                <h4 style={{ margin: "0 0 6px", color: "#18303a" }}>能力要求</h4>
                <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "6px", fontSize: "14px", lineHeight: 1.65 }}>
                  {selected.requirements.map((r) => <li key={r}>{r}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </SidePanel>

      <SmartEmailApplyModal
        job={applyJob}
        open={Boolean(applyJob)}
        onClose={() => setApplyJob(null)}
        studentContext={studentContext}
        onFlash={flash}
      />
    </div>
  );
}

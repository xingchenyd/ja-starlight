"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeCatalogRecords, type PublicCatalogRecord } from "../../lib/catalog/public-catalog";
import { jobs, type Job } from "../data";
import { getPublicCatalog } from "../../lib/catalog/client-catalog";
import { catalogFilterUrl, parseCatalogFilters } from "../../lib/catalog/catalog-url";
import SmartEmailApplyModal from "../components/SmartEmailApplyModal";
import { SafeAvatarImg } from "../components/SafeImage";

const baseCategories = ["全部类别", "产品运营", "技术研发", "数据分析", "品牌内容", "数字化与AI", "智能制造", "金融与商业", "综合职能", "项目实践", "公益实践"];
const salaryTiers = [
  { id: "all", label: "薪资不限", min: 0, max: 99999 },
  { id: "100-150", label: "100–150 元/天", min: 100, max: 150 },
  { id: "150-250", label: "150–250 元/天", min: 150, max: 250 },
  { id: "250+", label: "250+ 元/天", min: 250, max: 99999 },
] as const;

export default function OpportunityCatalog({ initialQuery, initialCategory }: { initialQuery: string; initialCategory: string }) {
  const [catalog, setCatalog] = useState<PublicCatalogRecord[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(baseCategories.includes(initialCategory) ? initialCategory : "全部类别");
  const [modeFilter, setModeFilter] = useState("全部方式");
  const [degreeFilter, setDegreeFilter] = useState("全部学历");
  const [salaryTier, setSalaryTier] = useState("all");
  const [loading, setLoading] = useState(true);
  const [applyJob, setApplyJob] = useState<Job | null>(null);

  useEffect(() => {
    let active = true;
    getPublicCatalog()
      .then((records) => active && setCatalog(records))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const restoreFromUrl = () => {
      const filters = parseCatalogFilters(window.location.search);
      setQuery(filters.query);
      setCategory(baseCategories.includes(filters.category) ? filters.category : "全部类别");
    };
    window.addEventListener("popstate", restoreFromUrl);
    return () => window.removeEventListener("popstate", restoreFromUrl);
  }, []);

  useEffect(() => {
    window.history.replaceState(
      window.history.state,
      "",
      catalogFilterUrl(window.location.pathname, {
        query: query.trim(),
        category: category === "全部类别" ? "" : category,
      }),
    );
  }, [query, category]);

  const allJobs = useMemo(() => mergeCatalogRecords<Job>(catalog, jobs, "job"), [catalog]);

  const countsByCat = useMemo(() => {
    const map: Record<string, number> = { 全部类别: allJobs.length };
    for (const j of allJobs) {
      map[j.jobCategory] = (map[j.jobCategory] || 0) + 1;
    }
    return map;
  }, [allJobs]);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const tier = salaryTiers.find((t) => t.id === salaryTier) || salaryTiers[0];
    return allJobs.filter((job) => {
      if (category !== "全部类别" && job.jobCategory !== category) return false;
      if (modeFilter !== "全部方式" && job.mode !== modeFilter) return false;
      if (degreeFilter !== "全部学历" && job.degree && job.degree !== "不限" && job.degree !== degreeFilter) return false;
      if (tier.id !== "all") {
        const sMax = Number(job.salaryMax || 0);
        const sMin = Number(job.salaryMin || 0);
        if (sMax > 0 && (sMax < tier.min || sMin > tier.max)) return false;
      }
      if (needle) {
        const text = `${job.title}${job.company}${job.jobCategory}${job.city || ""}${job.summary}${(job.tags || []).join("")}`.toLowerCase();
        if (!text.includes(needle)) return false;
      }
      return true;
    });
  }, [allJobs, category, modeFilter, degreeFilter, salaryTier, query]);

  const resetAll = () => {
    setQuery("");
    setCategory("全部类别");
    setModeFilter("全部方式");
    setDegreeFilter("全部学历");
    setSalaryTier("all");
  };

  return (
    <div className="v3-shell" style={{ padding: "36px 0 64px" }}>
      <header style={{ marginBottom: "20px" }}>
        <span className="v3-eyebrow" style={{ color: "#008b9c" }}>ENTERPRISE INTERNSHIPS</span>
        <h1 style={{ margin: "8px 0 6px", fontSize: "28px", fontWeight: 700, color: "#18303a" }}>企业实习机会</h1>
        <p style={{ margin: 0, fontSize: "14px", color: "#4e6872" }}>经平台审核认证的企业实习岗位，支持一键复制在线简历与限时项目画像并跳转 QQ / 网易 / Gmail / Outlook 投递。</p>
      </header>

      <div className="v3-filter-bar">
        <div className="v3-filter-top">
          <div className="v3-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索企业名称、实习岗位、城市或技能关键词…" />
            {query && <button type="button" className="v3-link-btn" onClick={() => setQuery("")}>清空</button>}
          </div>
          {(query || category !== "全部类别" || modeFilter !== "全部方式" || degreeFilter !== "全部学历" || salaryTier !== "all") && (
            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={resetAll}>重置筛选</button>
          )}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">岗位方向</span>
          {baseCategories.map((cat) => (
            <button key={cat} type="button" className={`v3-pill ${category === cat ? "is-active" : ""}`} onClick={() => setCategory(cat)}>
              {cat}
              {countsByCat[cat] !== undefined && <em>({countsByCat[cat]})</em>}
            </button>
          ))}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">办公与薪资</span>
          {["全部方式", "线下", "远程/线上", "混合办公"].map((m) => (
            <button key={m} type="button" className={`v3-pill ${modeFilter === m ? "is-active" : ""}`} onClick={() => setModeFilter(m === "远程/线上" ? "线上" : m)}>
              {m}
            </button>
          ))}
          <span style={{ color: "#d7e2e5", margin: "0 4px" }}>|</span>
          {salaryTiers.map((t) => (
            <button key={t.id} type="button" className={`v3-pill ${salaryTier === t.id ? "is-active" : ""}`} onClick={() => setSalaryTier(t.id)}>
              {t.label}
            </button>
          ))}
          <span style={{ color: "#d7e2e5", margin: "0 4px" }}>|</span>
          {["全部学历", "大专", "本科", "硕士"].map((deg) => (
            <button key={deg} type="button" className={`v3-pill ${degreeFilter === deg ? "is-active" : ""}`} onClick={() => setDegreeFilter(deg)}>
              {deg}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#557078", marginBottom: "14px" }}>
        <strong>共 {list.length} 个在招实习岗位</strong>
        <span>{loading ? "正在同步…" : "完成后可由企业确认授予星光计划官方实习认证画像"}</span>
      </div>

      <div style={{ display: "grid", gap: "12px" }}>
        {list.map((job) => (
          <article key={job.id} className="v3-surface-card" style={{ padding: "18px 22px", display: "grid", gridTemplateColumns: "52px 1.2fr 1.6fr auto", gap: "18px", alignItems: "center" }}>
            <div className="v3-job-logo" style={{ background: "transparent" }}>
              <SafeAvatarImg kind="enterprise" src={job.logoUrl} seed={job.company} alt={job.company} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px", flexWrap: "wrap" }}>
                <span className="v3-badge v3-badge-neutral">{job.jobCategory}</span>
                {job.programName && <span className="v3-badge v3-badge-star-partner">✦ {job.programName}</span>}
                <a href={`/companies/${encodeURIComponent(job.company)}`} style={{ fontSize: "13px", color: "#008b9c", fontWeight: 500 }}>{job.company}</a>
              </div>
              <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 600, color: "#18303a" }}>
                <a href={`/opportunities/${encodeURIComponent(job.id)}`}>{job.title}</a>
              </h2>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontSize: "13px", color: "#4e6872", lineHeight: 1.5 }}>{job.summary}</p>
              <small style={{ fontSize: "12px", color: "#738b94" }}>
                {[
                  job.city || "长沙",
                  job.mode,
                  job.duration,
                  job.salary || "薪资面议",
                  job.returnOffer ? "可转正" : "",
                  job.contactEmail ? `HR邮箱：${job.contactEmail}` : job.applyQrCode ? "支持扫码投递" : job.applyUrl ? "支持在线网申" : "",
                ].filter(Boolean).join(" · ")}
              </small>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="v3-btn v3-btn-primary" onClick={() => setApplyJob(job)}>
                {job.applyQrCode && !job.contactEmail ? "扫码投递" : "立即投递"}
              </button>
              <a className="v3-btn v3-btn-secondary" href={`/opportunities/${encodeURIComponent(job.id)}`}>
                岗位详情
              </a>
            </div>
          </article>
        ))}
      </div>

      {!loading && list.length === 0 && (
        <div className="v3-surface-card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <strong style={{ fontSize: "16px", color: "#22404d" }}>暂无匹配的实习机会</strong>
          <p style={{ margin: "6px 0 14px", fontSize: "13px", color: "#557078" }}>请尝试放宽筛选条件或清空关键词。</p>
          <div><button type="button" className="v3-btn v3-btn-secondary" onClick={resetAll}>重置筛选</button></div>
        </div>
      )}

      <SmartEmailApplyModal job={applyJob} open={Boolean(applyJob)} onClose={() => setApplyJob(null)} />
    </div>
  );
}

/* eslint-disable @next/next/no-html-link-for-pages */
"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeCatalogRecords, type PublicCatalogRecord } from "../lib/catalog/public-catalog";
import { getPublicCatalog } from "../lib/catalog/client-catalog";
import { activities, contents, jobs, type Activity, type ContentItem, type Job } from "./data";
import SmartEmailApplyModal from "./components/SmartEmailApplyModal";
import { SafeAvatarImg, SafeCoverImg } from "./components/SafeImage";

export default function HomeSections() {
  const [catalog, setCatalog] = useState<PublicCatalogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [contentCat, setContentCat] = useState("全部");
  const [contentQuery, setContentQuery] = useState("");
  const [jobCat, setJobCat] = useState("全部");
  const [jobQuery, setJobQuery] = useState("");
  const [actCat, setActCat] = useState("全部");
  const [actQuery, setActQuery] = useState("");
  const [applyJob, setApplyJob] = useState<Job | null>(null);

  useEffect(() => {
    let active = true;
    getPublicCatalog()
      .then((records) => active && setCatalog(records))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const allContents = useMemo(() => mergeCatalogRecords<ContentItem>(catalog, contents, "content"), [catalog]);
  const allJobs = useMemo(() => mergeCatalogRecords<Job>(catalog, jobs, "job"), [catalog]);
  const allActivities = useMemo(() => mergeCatalogRecords<Activity>(catalog, activities, "activity"), [catalog]);

  const contentCategories = useMemo(() => {
    const set = new Set<string>();
    allContents.forEach((c) => c.category && set.add(c.category));
    return ["全部", ...Array.from(set)];
  }, [allContents]);

  const jobCategories = useMemo(() => {
    const set = new Set<string>();
    allJobs.forEach((j) => j.jobCategory && set.add(j.jobCategory));
    return ["全部", ...Array.from(set)];
  }, [allJobs]);

  const activityCategories = useMemo(() => {
    const base = new Set<string>(["训练营", "共创营"]);
    allActivities.forEach((a) => a.category && base.add(a.category));
    return ["全部", ...Array.from(base)];
  }, [allActivities]);

  const shownContents = useMemo(() => {
    const q = contentQuery.trim().toLowerCase();
    return allContents
      .filter((c) => (contentCat === "全部" || c.category === contentCat) && (!q || `${c.title}${c.summary}${c.publisher || ""}`.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [allContents, contentCat, contentQuery]);

  const shownJobs = useMemo(() => {
    const q = jobQuery.trim().toLowerCase();
    return allJobs
      .filter((j) => (jobCat === "全部" || j.jobCategory === jobCat) && (!q || `${j.title}${j.company}${j.jobCategory}${j.city || ""}${(j.tags || []).join("")}`.toLowerCase().includes(q)))
      .slice(0, 5);
  }, [allJobs, jobCat, jobQuery]);

  const shownActivities = useMemo(() => {
    const q = actQuery.trim().toLowerCase();
    return allActivities
      .filter((a) => (actCat === "全部" || a.category === actCat) && (!q || `${a.title}${a.summary}${a.publisher || ""}${a.place || ""}`.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [allActivities, actCat, actQuery]);

  return (
    <>
      {/* 1. 内容 (Content) */}
      <section className="v3-luminous-section is-white" id="content-section">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">01 / CONTENT LIBRARY</span>
              <h2>精选成长内容</h2>
              <p>星光计划官方与审核通过的合作企业深度图文、行业解读与实战方法论</p>
            </div>
            <a className="v3-btn v3-btn-teal-outline" href="/content">
              进入完整内容库 ({allContents.length}) →
            </a>
          </div>

          <div className="v3-filter-bar v3-filter-elevated">
            <div className="v3-filter-top">
              <div className="v3-search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                <input value={contentQuery} onChange={(e) => setContentQuery(e.target.value)} placeholder="检索文章标题、发布机构或主题关键词…" />
                {contentQuery && <button type="button" className="v3-link-btn" onClick={() => setContentQuery("")}>清空</button>}
              </div>
              <div className="v3-pill-row">
                {contentCategories.map((cat) => (
                  <button key={cat} type="button" className={`v3-pill ${contentCat === cat ? "is-active" : ""}`} onClick={() => setContentCat(cat)}>
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="v3-card-grid-3">
            {shownContents.map((item) => (
              <a className="v3-light-media-card" key={item.id} href={`/content/${encodeURIComponent(item.id)}`}>
                <div className="v3-light-card-cover">
                  <SafeCoverImg src={item.cover} seed={item.title || item.id} alt={item.title} />
                  <span className="v3-light-card-tag">{item.mediaType === "video" ? "视频课程" : item.category || "深度图文"}</span>
                </div>
                <div className="v3-light-card-body">
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                  <div className="v3-light-card-foot">
                    <span>{item.publisher || "星光计划"}</span>
                    <span className="v3-card-cta-text">{item.duration || "阅读全文"} →</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
          {!loading && !shownContents.length && (
            <p style={{ color: "#557078", padding: "24px 0" }}>当前筛选条件下暂无公开内容。</p>
          )}
        </div>
      </section>

      {/* 2. 企业实习 (Enterprise Internships) */}
      <section className="v3-luminous-section is-ice" id="jobs-section">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">02 / ENTERPRISE INTERNSHIPS</span>
              <h2>审核认证企业实习机会</h2>
              <p>全部经平台核验认证，支持一键生成在线简历与限时五要素项目画像直达各大邮箱投递</p>
            </div>
            <a className="v3-btn v3-btn-teal-outline" href="/opportunities">
              检索全部实习岗位 ({allJobs.length}) →
            </a>
          </div>

          <div className="v3-filter-bar v3-filter-elevated">
            <div className="v3-filter-top">
              <div className="v3-search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                <input value={jobQuery} onChange={(e) => setJobQuery(e.target.value)} placeholder="检索企业名称、实习岗位、城市或技能要求…" />
                {jobQuery && <button type="button" className="v3-link-btn" onClick={() => setJobQuery("")}>清空</button>}
              </div>
              <div className="v3-pill-row">
                {jobCategories.map((cat) => (
                  <button key={cat} type="button" className={`v3-pill ${jobCat === cat ? "is-active" : ""}`} onClick={() => setJobCat(cat)}>
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="v3-job-row-list">
            {shownJobs.map((job) => (
              <article className="v3-light-job-row" key={job.id}>
                <div className="v3-job-logo v3-job-logo-tech">
                  <SafeAvatarImg kind="enterprise" src={job.logoUrl} seed={job.company} alt={job.company} />
                </div>
                <div className="v3-light-job-main">
                  <div className="v3-light-job-badges">
                    <span className="v3-badge v3-badge-official">{job.jobCategory}</span>
                    {job.programName && <span className="v3-badge v3-badge-star-partner">✦ {job.programName}</span>}
                    <a className="v3-company-link" href={`/companies/${encodeURIComponent(job.company)}`}>
                      {job.company}
                    </a>
                  </div>
                  <h3>
                    <a href={`/opportunities/${encodeURIComponent(job.id)}`}>{job.title}</a>
                  </h3>
                </div>
                <div className="v3-light-job-meta">
                  <p>{job.summary}</p>
                  <small>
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
                <div className="v3-job-cta">
                  <button type="button" className="v3-btn v3-btn-primary" onClick={() => setApplyJob(job)}>
                    投递简历
                  </button>
                  <a className="v3-btn v3-btn-secondary" href={`/opportunities/${encodeURIComponent(job.id)}`}>
                    详情
                  </a>
                </div>
              </article>
            ))}
          </div>
          {!loading && !shownJobs.length && (
            <p style={{ color: "#557078", padding: "24px 0" }}>当前筛选条件下暂无在招实习岗位。</p>
          )}
        </div>
      </section>

      {/* 3. 活动：训练营 / 共创营 (Activities) */}
      <section className="v3-luminous-section is-white" id="activities-section">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">03 / TRAINING & CO-CREATION CAMPS</span>
              <h2>训练营与商业共创营活动</h2>
              <p>在线报名参与实战训练营、企业真题共创营，结营后获授星光计划官方认证项目画像</p>
            </div>
            <a className="v3-btn v3-btn-teal-outline" href="/activities">
              查看全部活动 ({allActivities.length}) →
            </a>
          </div>

          <div className="v3-filter-bar v3-filter-elevated">
            <div className="v3-filter-top">
              <div className="v3-search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                <input value={actQuery} onChange={(e) => setActQuery(e.target.value)} placeholder="检索训练营、共创营名称、主办方或地点…" />
                {actQuery && <button type="button" className="v3-link-btn" onClick={() => setActQuery("")}>清空</button>}
              </div>
              <div className="v3-pill-row">
                {activityCategories.slice(0, 7).map((cat) => (
                  <button key={cat} type="button" className={`v3-pill ${actCat === cat ? "is-active" : ""}`} onClick={() => setActCat(cat)}>
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="v3-card-grid-3">
            {shownActivities.map((act) => (
              <a className="v3-light-media-card" key={act.id} href={`/activities/${encodeURIComponent(act.id)}`}>
                <div className="v3-light-card-cover">
                  <SafeCoverImg src={act.cover} seed={act.title || act.id} alt={act.title} />
                  <span className="v3-light-card-tag is-camp">{act.category || "训练营"}</span>
                </div>
                <div className="v3-light-card-body">
                  <h3>{act.title}</h3>
                  <p>{act.summary}</p>
                  <div className="v3-light-card-foot">
                    <span>{act.publisher || "星光计划"} · {act.place || "长沙"}</span>
                    <span className="v3-card-cta-text">{act.date} · 报名 →</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
          {!loading && !shownActivities.length && (
            <p style={{ color: "#557078", padding: "24px 0" }}>当前筛选条件下暂无公开活动。</p>
          )}
        </div>
      </section>

      <SmartEmailApplyModal job={applyJob} open={Boolean(applyJob)} onClose={() => setApplyJob(null)} />
    </>
  );
}

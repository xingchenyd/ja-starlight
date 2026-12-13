/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { useEffect, useMemo, useState } from "react";
import { getPublicCatalog } from "../../../lib/catalog/client-catalog";
import { activities, contents, jobs, type Activity, type ContentItem, type Job, type PublicCompanyProfile } from "../../data";
import { SafeAvatarImg } from "../../components/SafeImage";

type RecordItem = { id: string; kind: string; payload: Record<string, unknown> };

export default function CompanyPublicProfile({ name }: { name: string }) {
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [profile, setProfile] = useState<PublicCompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    Promise.all([
      getPublicCatalog().catch(() => []),
      fetch(`/api/catalog?company=${encodeURIComponent(name)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([catRecords, companyRes]) => {
        if (!live) return;
        setRecords(catRecords || []);
        if (companyRes?.company) setProfile(companyRes.company);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [name]);

  const data = useMemo(() => {
    const customJobs = records.filter((r) => r.kind === "job").map((r) => ({ ...r.payload, id: r.id }) as unknown as Job);
    const customActivities = records.filter((r) => r.kind === "activity").map((r) => ({ ...r.payload, id: r.id }) as unknown as Activity);
    const customContents = records.filter((r) => r.kind === "content").map((r) => ({ ...r.payload, id: r.id }) as unknown as ContentItem);
    const same = (value: unknown) => {
      const v = String(value || "").trim().toLowerCase();
      const target = name.trim().toLowerCase();
      const profName = String(profile?.name || "").trim().toLowerCase();
      return Boolean(v && (v === target || (profName && v === profName)));
    };
    return {
      jobs: [...customJobs, ...jobs].filter((item) => same(item.company)),
      activities: [...customActivities, ...activities].filter((item) => same(item.publisher)),
      contents: [...customContents, ...contents].filter((item) => same(item.publisher)),
    };
  }, [name, profile?.name, records]);

  const first = data.jobs[0];
  const displayLogo = profile?.logoUrl || first?.logoUrl || "";
  const displayName = profile?.name || name;

  return (
    <main className="company-public-page">
      <header className="public-detail-nav">
        <a href="/">星光计划</a>
        <a href="/opportunities">← 返回机会列表</a>
      </header>

      <section className="company-public-hero">
        <div className="public-company-logo" style={{ background: "#ffffff", overflow: "hidden" }}>
          <SafeAvatarImg kind="enterprise" src={displayLogo} seed={displayName} alt={`${displayName} logo`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        </div>
        <div style={{ display: "grid", gap: "8px" }}>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <small>ENTERPRISE PROFILE</small>
            {profile?.verified && <span className="v3-badge v3-badge-official">✦ 星光计划认证企业</span>}
            {profile?.industry && <span className="v3-badge v3-badge-neutral">{profile.industry}</span>}
            {profile?.foundedYear && <span className="v3-badge v3-badge-neutral">创立于 {profile.foundedYear.replace(/年$/, "")} 年</span>}
          </div>
          <h1 style={{ margin: 0 }}>{displayName}</h1>
          {profile?.slogan && (
            <p style={{ margin: 0, color: "#007a8c", fontWeight: 700, fontSize: "15px" }}>
              “{profile.slogan}”
            </p>
          )}
          <p style={{ margin: 0, lineHeight: 1.72 }}>
            {profile?.intro || "该页面汇总企业在星光计划公开发布的实习岗位、商业共创营与成长内容。"}
          </p>
          {(profile?.city || profile?.address || profile?.companySize || profile?.website) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", fontSize: "13px", color: "#4e6872", marginTop: "4px" }}>
              {[profile?.city, profile?.address, profile?.companySize].filter(Boolean).map((tag) => (
                <span key={tag} style={{ padding: "3px 10px", borderRadius: "999px", background: "#eef6f7" }}>{tag}</span>
              ))}
              {profile?.website && (
                <a href={profile.website} target="_blank" rel="noopener noreferrer" style={{ color: "#008b9c", fontWeight: 600 }}>
                  访问企业官网 ↗
                </a>
              )}
            </div>
          )}
        </div>
        <div className="company-public-counts">
          <span><b>{data.jobs.length}</b>开放机会</span>
          <span><b>{data.activities.length}</b>成长活动</span>
          <span><b>{data.contents.length}</b>成长内容</span>
        </div>
      </section>

      {((profile?.honors && profile.honors.length > 0) || (profile?.businessSegments && profile.businessSegments.length > 0) || profile?.recruitQrCode) && (
        <section className="company-public-body" style={{ paddingBottom: 0 }}>
          <div className="v3-surface-card" style={{ display: "grid", gridTemplateColumns: profile?.recruitQrCode ? "minmax(0, 1fr) 180px" : "1fr", gap: "20px", alignItems: "center" }}>
            <div style={{ display: "grid", gap: "14px" }}>
              {profile?.businessSegments && profile.businessSegments.length > 0 && (
                <div>
                  <strong style={{ display: "block", fontSize: "14px", color: "#18303a", marginBottom: "8px" }}>核心业务板块</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {profile.businessSegments.map((seg) => (
                      <span key={seg} className="v3-badge v3-badge-official">{seg}</span>
                    ))}
                  </div>
                </div>
              )}
              {profile?.honors && profile.honors.length > 0 && (
                <div>
                  <strong style={{ display: "block", fontSize: "14px", color: "#18303a", marginBottom: "8px" }}>企业荣誉与资质</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {profile.honors.map((h) => (
                      <span key={h} className="v3-badge v3-badge-star-partner">✦ {h}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {profile?.recruitQrCode && (
              <div style={{ textAlign: "center", padding: "10px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #c6e6da" }}>
                <img src={profile.recruitQrCode} alt={`${displayName} 招募二维码`} style={{ width: "140px", height: "140px", objectFit: "contain", background: "#fff", borderRadius: "8px", padding: "4px" }} />
                <small style={{ display: "block", fontSize: "11px", color: "#2d594e", marginTop: "4px", fontWeight: 600 }}>扫码关注 / 投递招募</small>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="company-public-body">
        <h2>全部在招岗位</h2>
        {loading ? (
          <p>正在同步企业公开信息…</p>
        ) : data.jobs.length ? (
          <div className="company-job-public-list">
            {data.jobs.map((job) => (
              <a href={`/opportunities/${encodeURIComponent(job.id)}`} key={job.id}>
                <span>{job.programName ? `${job.programName} · ${job.jobCategory}` : job.jobCategory}</span>
                <div>
                  <h3>{job.title}</h3>
                  <p>{job.summary}</p>
                  <small>
                    {[job.city, job.duration, job.salary || "薪资面议", job.returnOffer ? "表现突出有转正机会" : ""].filter(Boolean).join(" · ")}
                  </small>
                </div>
                <b>查看详情 →</b>
              </a>
            ))}
          </div>
        ) : (
          <div className="admin-empty">该企业当前暂无公开岗位。</div>
        )}

        {(data.activities.length > 0 || data.contents.length > 0) && (
          <>
            <h2>企业成长内容与共创活动</h2>
            <div className="company-public-media">
              {data.activities.map((item) => (
                <a href={`/activities/${encodeURIComponent(item.id)}`} key={item.id}>
                  <img src={item.cover} alt={item.title} />
                  <span>活动</span>
                  <h3>{item.title}</h3>
                </a>
              ))}
              {data.contents.map((item) => (
                <a href={`/content/${encodeURIComponent(item.id)}`} key={item.id}>
                  <img src={item.cover} alt={item.title} />
                  <span>内容</span>
                  <h3>{item.title}</h3>
                </a>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

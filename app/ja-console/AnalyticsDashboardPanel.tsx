"use client";

import { useCallback, useEffect, useState } from "react";
import { scopedFetch } from "../../lib/campus/client";

type AnalyticsData = {
  kpis: Record<string, number>;
  trend14d: { date: string; label: string; pv: number; uv: number; registrations: number }[];
  funnel: { stage: string; count: number }[];
  rankings: {
    activities: { id: string; title: string; publisher: string; category: string; views: number; registrations: number }[];
    jobs: { id: string; title: string; company: string; category: string; views: number; applies: number }[];
    contents: { id: string; title: string; publisher: string; category: string; views: number }[];
  };
  distributions: {
    schools: { name: string; count: number }[];
    grades: { name: string; count: number }[];
  };
  recentUsers: { id: string; email: string; name: string; role: string; status: string; isStarPartner: boolean; createdAt: string }[];
};

export default function AnalyticsDashboardPanel() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [userFilter, setUserFilter] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    scopedFetch("/api/analytics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    scopedFetch("/api/analytics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading && !data) {
    return <div className="v3-surface-card"><p style={{ margin: 0, color: "#557078" }}>正在聚合全站浏览、报名与用户多维数据…</p></div>;
  }
  if (!data) {
    return (
      <div className="v3-surface-card">
        <p style={{ margin: 0, color: "#f65f4e" }}>数据看板读取失败。</p>
        <div><button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={load}>重试</button></div>
      </div>
    );
  }

  const k = data.kpis;
  const maxPv = Math.max(1, ...data.trend14d.map((d) => d.pv));
  const funnelBase = Math.max(1, data.funnel[0]?.count || 1);
  const filteredUsers = data.recentUsers.filter(
    (u) => !userFilter.trim() || `${u.name}${u.email}${u.role}`.toLowerCase().includes(userFilter.trim().toLowerCase()),
  );

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "20px", color: "#18303a" }}>全平台多维运营数据看板</h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#557078" }}>实时采集官网与各目录浏览量 (PV/UV)、活动报名转化、实习投递及用户画像沉淀指标</p>
        </div>
        <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={load}>
          刷新实时数据
        </button>
      </div>

      {/* 8 KPI Cards */}
      <div className="v3-kpi-grid">
        <article className="v3-kpi-card">
          <small>全站累计浏览量 (PV)</small>
          <b>{k.totalPv}</b>
          <span>独立访客 UV {k.totalUv} · 近7日 {k.pv7d} 次浏览</span>
        </article>
        <article className="v3-kpi-card">
          <small>注册青年学生</small>
          <b>{k.students}</b>
          <span>其中 ✦ 星光伙伴 {k.starPartners} 人</span>
        </article>
        <article className="v3-kpi-card">
          <small>入驻合作企业</small>
          <b>{k.enterprises}</b>
          <span>已认证 {k.verifiedOrgs} 家 · 待审 {k.pendingOrgs} 家</span>
        </article>
        <article className="v3-kpi-card">
          <small>待处理审核队列</small>
          <b style={{ color: k.pendingReviewsTotal > 0 ? "#008b9c" : "#22404d" }}>{k.pendingReviewsTotal}</b>
          <span>资质 {k.pendingOrgs} · 实习 {k.pendingJobs} · 内容 {k.pendingContents} · 活动 {k.pendingActivities}</span>
        </article>
        <article className="v3-kpi-card">
          <small>在架公开内容 / 实习 / 活动</small>
          <b>{k.approvedContents + k.approvedJobs + k.approvedActivities}</b>
          <span>内容 {k.approvedContents} · 实习 {k.approvedJobs} · 训练营/共创营 {k.approvedActivities}</span>
        </article>
        <article className="v3-kpi-card">
          <small>训练营 / 共创营报名人次</small>
          <b>{k.totalRegistrations}</b>
          <span>已通过 {k.approvedRegistrations} · 已完结认证 {k.completedRegistrations}</span>
        </article>
        <article className="v3-kpi-card">
          <small>企业实习投递与结项</small>
          <b>{k.totalInternshipApplies + k.applyClicks}</b>
          <span>登记投递 {k.totalInternshipApplies} · 已结项认证 {k.completedInternships}</span>
        </article>
        <article className="v3-kpi-card">
          <small>学生项目画像沉淀</small>
          <b>{k.totalPortraits}</b>
          <span>✦ 官方认证画像 {k.certifiedPortraits} 条 · 限时链接浏览 {k.shareViews} 次</span>
        </article>
      </div>

      {/* 14-Day Traffic Bar Chart & 4-Stage Conversion Funnel */}
      <div className="v3-chart-grid">
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>近 14 日浏览量 (PV) 与活动报名趋势</h3>
              <p>基于真实访问埋点（JA 2026 官方图表色板）</p>
            </div>
          </div>
          <div className="v3-bar-chart" role="img" aria-label="近14日浏览量柱状图">
            {data.trend14d.map((d) => {
              const pct = Math.max(4, Math.round((d.pv / maxPv) * 100));
              return (
                <div key={d.date} className="v3-bar-col" title={`${d.date}：PV ${d.pv} / UV ${d.uv} / 报名 ${d.registrations}`}>
                  <span style={{ fontSize: "10px", color: "#285f74", fontWeight: 600 }}>{d.pv || ""}</span>
                  <div className="v3-bar-fill" style={{ height: `${pct}%`, background: d.registrations > 0 ? "#22404d" : "#008b9c" }} />
                  <small>{d.label}</small>
                </div>
              );
            })}
          </div>
        </section>

        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>全链路参与和官方画像转化漏斗</h3>
              <p>从浏览发现到获得官方认证画像的漏斗分布</p>
            </div>
          </div>
          <div style={{ display: "grid", gap: "14px", marginTop: "6px" }}>
            {data.funnel.map((f, idx) => {
              const widthPct = Math.min(100, Math.max(8, Math.round((f.count / funnelBase) * 100)));
              const colors = ["#22404d", "#285f74", "#008b9c", "#46b17b"];
              return (
                <div key={f.stage} style={{ display: "grid", gap: "5px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "#18303a", fontWeight: 500 }}>{f.stage}</span>
                    <strong style={{ color: "#22404d" }}>{f.count}</strong>
                  </div>
                  <div style={{ height: "10px", borderRadius: "5px", background: "#eef3f4", overflow: "hidden" }}>
                    <div style={{ width: `${widthPct}%`, height: "100%", background: colors[idx % colors.length], borderRadius: "5px" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Rankings & Demographics */}
      <div className="v3-chart-grid">
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>热门活动与实习参与热度排行</h3>
              <p>按实际报名/投递数与详情页浏览量综合排序</p>
            </div>
          </div>
          <div className="v3-table-wrap">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>板块</th>
                  <th>名称</th>
                  <th>发布方</th>
                  <th>浏览量</th>
                  <th>报名 / 投递</th>
                </tr>
              </thead>
              <tbody>
                {data.rankings.activities.slice(0, 4).map((a) => (
                  <tr key={`act-${a.id}`}>
                    <td><span className="v3-badge v3-badge-official">{a.category || "活动"}</span></td>
                    <td><strong>{a.title}</strong></td>
                    <td>{a.publisher}</td>
                    <td>{a.views}</td>
                    <td><strong>{a.registrations} 人报名</strong></td>
                  </tr>
                ))}
                {data.rankings.jobs.slice(0, 4).map((j) => (
                  <tr key={`job-${j.id}`}>
                    <td><span className="v3-badge v3-badge-neutral">实习</span></td>
                    <td><strong>{j.title}</strong></td>
                    <td>{j.company}</td>
                    <td>{j.views}</td>
                    <td><strong>{j.applies} 人登记</strong></td>
                  </tr>
                ))}
                {data.rankings.contents.slice(0, 3).map((c) => (
                  <tr key={`con-${c.id}`}>
                    <td><span className="v3-badge v3-badge-neutral">内容</span></td>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.publisher}</td>
                    <td>{c.views}</td>
                    <td>—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>学生高校与年级分布</h3>
              <p>基于已完善平台在线简历的学生画像统计</p>
            </div>
          </div>
          <div style={{ display: "grid", gap: "12px" }}>
            <div>
              <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>高校分布 TOP</small>
              <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
                {data.distributions.schools.map((s) => (
                  <div key={s.name} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "6px 10px", background: "#f5f8f9", borderRadius: "5px" }}>
                    <span>{s.name}</span>
                    <strong>{s.count} 人</strong>
                  </div>
                ))}
                {!data.distributions.schools.length && <span style={{ fontSize: "13px", color: "#738b94" }}>暂无院校统计数据</span>}
              </div>
            </div>
            <div>
              <small style={{ fontSize: "12px", fontWeight: 600, color: "#557078" }}>年级分布</small>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "8px" }}>
                {data.distributions.grades.map((g) => (
                  <span key={g.name} className="v3-badge v3-badge-neutral">{g.name}：{g.count} 人</span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* User Directory Quick View */}
      <section className="v3-surface-card">
        <div className="v3-card-head">
          <div>
            <h3>注册用户与企业信息速览（最近 {data.recentUsers.length} 位）</h3>
            <p>快速查阅平台注册学生与入驻企业基本信息</p>
          </div>
          <input
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            placeholder="搜索姓名或注册邮箱…"
            style={{ height: "34px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9", fontSize: "13px", minWidth: "220px" }}
          />
        </div>
        <div className="v3-table-wrap">
          <table className="v3-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>身份类型</th>
                <th>注册邮箱</th>
                <th>星光伙伴</th>
                <th>账号状态</th>
                <th>注册时间</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td>{u.role === "enterprise" ? "企业账号" : "学生账号"}</td>
                  <td>{u.email}</td>
                  <td>{u.isStarPartner ? <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span> : "—"}</td>
                  <td>
                    {u.status === "active" ? (
                      <span className="v3-badge v3-badge-official">正常活跃</span>
                    ) : (
                      <span className="v3-badge v3-badge-danger">已冻结</span>
                    )}
                  </td>
                  <td>{new Date(u.createdAt).toLocaleDateString("zh-CN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

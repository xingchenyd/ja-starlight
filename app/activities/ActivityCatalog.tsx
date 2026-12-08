/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeCatalogRecords, type PublicCatalogRecord } from "../../lib/catalog/public-catalog";
import { getPublicCatalog } from "../../lib/catalog/client-catalog";
import { activities, type Activity } from "../data";
import { catalogFilterUrl, parseCatalogFilters } from "../../lib/catalog/catalog-url";

const primaryCampCategories = ["全部活动", "训练营", "共创营", "企业命题", "主题工作坊", "企业参访", "创新竞赛", "商业实践"];

export default function ActivityCatalog({ initialQuery, initialCategory }: { initialQuery: string; initialCategory: string }) {
  const [catalog, setCatalog] = useState<PublicCatalogRecord[]>([]);
  const [category, setCategory] = useState(initialCategory || "全部活动");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "completed">("all");
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(true);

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
      setCategory(filters.category || "全部活动");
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
        category: category === "全部活动" ? "" : category,
      }),
    );
  }, [query, category]);

  const allActivities = useMemo(() => mergeCatalogRecords<Activity>(catalog, activities, "activity"), [catalog]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(primaryCampCategories);
    allActivities.forEach((a) => a.category && set.add(a.category));
    return Array.from(set);
  }, [allActivities]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allActivities.filter((act) => {
      if (category !== "全部活动" && act.category !== category) return false;
      const done = ["已完结", "已结束", "报名截止"].includes(String(act.status || ""));
      if (statusFilter === "open" && done) return false;
      if (statusFilter === "completed" && !done) return false;
      if (needle) {
        const hay = `${act.title}${act.summary}${act.publisher || ""}${act.place || ""}${act.category || ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allActivities, category, statusFilter, query]);

  const resetAll = () => {
    setQuery("");
    setCategory("全部活动");
    setStatusFilter("all");
  };

  return (
    <div className="v3-shell" style={{ padding: "36px 0 64px" }}>
      <header style={{ marginBottom: "20px" }}>
        <span className="v3-eyebrow" style={{ color: "#008b9c" }}>TRAINING & CO-CREATION CAMPS</span>
        <h1 style={{ margin: "8px 0 6px", fontSize: "28px", fontWeight: 700, color: "#18303a" }}>训练营与共创营活动</h1>
        <p style={{ margin: 0, fontSize: "14px", color: "#4e6872" }}>报名参与星光计划官方训练营、企业联合共创营，结营后自动获得星光计划官方认证项目画像。</p>
      </header>

      <div className="v3-filter-bar">
        <div className="v3-filter-top">
          <div className="v3-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索训练营/共创营名称、主办机构或城市地点…" />
            {query && <button type="button" className="v3-link-btn" onClick={() => setQuery("")}>清空</button>}
          </div>
          {(query || category !== "全部活动" || statusFilter !== "all") && (
            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={resetAll}>重置筛选</button>
          )}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">活动类型</span>
          {availableCategories.slice(0, 10).map((cat) => (
            <button key={cat} type="button" className={`v3-pill ${category === cat ? "is-active" : ""}`} onClick={() => setCategory(cat)}>
              {cat}
            </button>
          ))}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">活动进度</span>
          {([
            ["all", "全部进度"],
            ["open", "正在报名"],
            ["completed", "已完结归档"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={`v3-pill ${statusFilter === id ? "is-active" : ""}`} onClick={() => setStatusFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#557078", marginBottom: "14px" }}>
        <strong>共 {shown.length} 场活动</strong>
        <span>{loading ? "正在同步…" : "支持在线报名并在结营后沉淀官方认证画像"}</span>
      </div>

      <div className="v3-card-grid-3">
        {shown.map((act) => (
          <a key={act.id} href={`/activities/${encodeURIComponent(act.id)}`} className="v3-surface-card" style={{ padding: 0, overflow: "hidden", gap: 0 }}>
            <div style={{ position: "relative", aspectRatio: "16 / 9", background: "#eef3f4" }}>
              <img src={act.cover || "/media/ja-competition.jpg"} alt={act.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
              <span className="v3-badge v3-badge-official" style={{ position: "absolute", top: "10px", left: "10px", background: "rgba(255,255,255,0.95)" }}>
                {act.category || "训练营"}
              </span>
            </div>
            <div style={{ padding: "16px 18px", display: "grid", gap: "8px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#18303a", lineHeight: 1.4 }}>{act.title}</h2>
              <p style={{ margin: 0, fontSize: "13px", color: "#4e6872", lineHeight: 1.6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {act.summary}
              </p>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#738b94", paddingTop: "8px", borderTop: "1px solid #eef3f4" }}>
                <span>{act.publisher || "星光计划"} · {act.place || "长沙"}</span>
                <span style={{ color: "#008b9c", fontWeight: 500 }}>{act.date} · 查看与报名 →</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      {!loading && shown.length === 0 && (
        <div className="v3-surface-card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <strong style={{ fontSize: "16px", color: "#22404d" }}>未找到匹配的训练营或共创营</strong>
          <p style={{ margin: "6px 0 14px", fontSize: "13px", color: "#557078" }}>建议清空搜索关键词或切换活动分类。</p>
          <div><button type="button" className="v3-btn v3-btn-secondary" onClick={resetAll}>重置筛选</button></div>
        </div>
      )}
    </div>
  );
}

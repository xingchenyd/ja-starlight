"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeCatalogRecords, type PublicCatalogRecord } from "../../lib/catalog/public-catalog";
import { contents, type ContentItem } from "../data";
import { getPublicCatalog } from "../../lib/catalog/client-catalog";
import { catalogFilterUrl, parseCatalogFilters } from "../../lib/catalog/catalog-url";
import { SafeCoverImg } from "../components/SafeImage";

const baseCategories = ["全部内容", "职业探索", "技能成长", "简历面试", "活动分享", "企业曝光", "公益实践"];

export default function ContentCatalog({ initialQuery, initialCategory }: { initialQuery: string; initialCategory: string }) {
  const [catalog, setCatalog] = useState<PublicCatalogRecord[]>([]);
  const [category, setCategory] = useState(baseCategories.includes(initialCategory) ? initialCategory : "全部内容");
  const [mediaFilter, setMediaFilter] = useState<"all" | "article" | "video">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "official" | "enterprise">("all");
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
      setCategory(baseCategories.includes(filters.category) ? filters.category : "全部内容");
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
        category: category === "全部内容" ? "" : category,
      }),
    );
  }, [query, category]);

  const allItems = useMemo(() => mergeCatalogRecords<ContentItem>(catalog, contents, "content"), [catalog]);

  const countsByCat = useMemo(() => {
    const map: Record<string, number> = { 全部内容: allItems.length };
    for (const item of allItems) {
      const c = item.category || "职业探索";
      map[c] = (map[c] || 0) + 1;
    }
    return map;
  }, [allItems]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (category !== "全部内容" && item.category !== category) return false;
      if (mediaFilter === "video" && item.mediaType !== "video") return false;
      if (mediaFilter === "article" && item.mediaType === "video") return false;
      const pub = String(item.publisher || "星光计划");
      if (sourceFilter === "official" && pub !== "星光计划") return false;
      if (sourceFilter === "enterprise" && pub === "星光计划") return false;
      if (needle) {
        const hay = `${item.title}${item.summary}${pub}${item.category}${(item.tags || []).join("")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allItems, category, mediaFilter, sourceFilter, query]);

  const resetAll = () => {
    setQuery("");
    setCategory("全部内容");
    setMediaFilter("all");
    setSourceFilter("all");
  };

  return (
    <div className="v3-shell" style={{ padding: "36px 0 64px" }}>
      <header style={{ marginBottom: "20px" }}>
        <span className="v3-eyebrow" style={{ color: "#008b9c" }}>CONTENT LIBRARY</span>
        <h1 style={{ margin: "8px 0 6px", fontSize: "28px", fontWeight: 700, color: "#18303a" }}>成长内容库</h1>
        <p style={{ margin: 0, fontSize: "14px", color: "#4e6872" }}>星光计划官方与审核通过企业发布的深度文章、职业指南与视频课程。</p>
      </header>

      <div className="v3-filter-bar">
        <div className="v3-filter-top">
          <div className="v3-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="输入主题、企业名称或技能关键词即时检索…" />
            {query && <button type="button" className="v3-link-btn" onClick={() => setQuery("")}>清空</button>}
          </div>
          {(query || category !== "全部内容" || mediaFilter !== "all" || sourceFilter !== "all") && (
            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={resetAll}>
              重置全部条件
            </button>
          )}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">内容分类</span>
          {baseCategories.map((cat) => (
            <button key={cat} type="button" className={`v3-pill ${category === cat ? "is-active" : ""}`} onClick={() => setCategory(cat)}>
              {cat}
              {countsByCat[cat] !== undefined && <em>({countsByCat[cat]})</em>}
            </button>
          ))}
        </div>

        <div className="v3-pill-row">
          <span className="v3-pill-label">形式与来源</span>
          {([
            ["all", "全部形式"],
            ["article", "深度图文"],
            ["video", "视频课程"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={`v3-pill ${mediaFilter === id ? "is-active" : ""}`} onClick={() => setMediaFilter(id)}>
              {label}
            </button>
          ))}
          <span style={{ color: "#d7e2e5", margin: "0 4px" }}>|</span>
          {([
            ["all", "全部来源"],
            ["official", "星光计划官方"],
            ["enterprise", "认证合作企业"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={`v3-pill ${sourceFilter === id ? "is-active" : ""}`} onClick={() => setSourceFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#557078", marginBottom: "14px" }}>
        <strong>共找到 {shown.length} 篇内容</strong>
        <span>{loading ? "正在同步最新目录…" : "已按平台推荐与发布时间排序"}</span>
      </div>

      <div className="v3-card-grid-3">
        {shown.map((content) => (
          <a
            key={content.id}
            href={`/content/${encodeURIComponent(content.id)}`}
            className="v3-surface-card"
            style={{ padding: 0, overflow: "hidden", gap: 0 }}
          >
            <div style={{ position: "relative", aspectRatio: "16 / 9", background: "#eef3f4" }}>
              {content.coverType === "video" ? (
                <video src={content.cover} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <SafeCoverImg src={content.cover} seed={content.title || content.id} alt={content.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              )}
              <span className="v3-badge v3-badge-neutral" style={{ position: "absolute", top: "10px", left: "10px", background: "rgba(255,255,255,0.94)" }}>
                {content.mediaType === "video" ? "视频" : "图文"} · {content.category}
              </span>
            </div>
            <div style={{ padding: "16px 18px", display: "grid", gap: "8px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#18303a", lineHeight: 1.4 }}>{content.title}</h2>
              <p style={{ margin: 0, fontSize: "13px", color: "#4e6872", lineHeight: 1.6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {content.summary}
              </p>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#738b94", paddingTop: "8px", borderTop: "1px solid #eef3f4" }}>
                <span>{content.publisher || "星光计划"}</span>
                <span style={{ color: "#008b9c", fontWeight: 500 }}>{content.duration || "阅读详情"} →</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      {!loading && shown.length === 0 && (
        <div className="v3-surface-card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <strong style={{ fontSize: "16px", color: "#22404d" }}>未找到匹配的成长内容</strong>
          <p style={{ margin: "6px 0 14px", fontSize: "13px", color: "#557078" }}>建议清空搜索关键词或切换上方的分类筛选胶囊。</p>
          <div><button type="button" className="v3-btn v3-btn-secondary" onClick={resetAll}>重置筛选条件</button></div>
        </div>
      )}
    </div>
  );
}

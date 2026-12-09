/* eslint-disable jsx-a11y/media-has-caption, @next/next/no-html-link-for-pages */
"use client";

import type { ContentItem } from "../../data";
import PublicHeader from "../../components/PublicHeader";
import AnalyticsBeacon from "../../components/AnalyticsBeacon";
import PublicRichContent from "../../components/PublicRichContent";
import { SafeCoverImg } from "../../components/SafeImage";
import { workspacePath } from "../../../lib/ui/workspace-routes";

export default function ContentDetailView({ item }: { item: ContentItem }) {
  return (
    <main style={{ minHeight: "100vh", background: "#f3f6f7", paddingBottom: "64px" }}>
      <AnalyticsBeacon eventType="detail_view" targetType="content" targetId={item.id} />
      <PublicHeader active="content" dark={true} />

      <div className="v3-shell" style={{ maxWidth: "860px", marginTop: "28px", display: "grid", gap: "18px" }}>
        <div>
          <a href="/content" style={{ fontSize: "13px", color: "#008b9c", fontWeight: 500 }}>← 返回成长内容库</a>
        </div>

        <article className="v3-surface-card" style={{ padding: "32px 36px" }}>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <span className="v3-badge v3-badge-neutral">{item.category}</span>
            <span style={{ fontSize: "13px", color: "#557078" }}>{item.publisher || "星光计划"} · {item.duration}</span>
          </div>
          <h1 style={{ margin: "4px 0 8px", fontSize: "26px", fontWeight: 700, color: "#18303a", lineHeight: 1.38 }}>{item.title}</h1>
          <div className="v3-wechat-summary">{item.summary}</div>

          {item.cover && (
            <div style={{ borderRadius: "8px", overflow: "hidden", marginBottom: "12px", background: "#eef3f4" }}>
              {item.coverType === "video" ? (
                <video src={item.cover} controls playsInline preload="metadata" style={{ width: "100%", display: "block" }} />
              ) : (
                <SafeCoverImg src={item.cover} seed={item.title || item.id} alt={item.title} style={{ width: "100%", maxHeight: "440px", objectFit: "cover", display: "block" }} />
              )}
            </div>
          )}

          <PublicRichContent blocks={item.bodyBlocks} />

          <footer style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px", marginTop: "12px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {item.tags?.map((tag) => <span key={tag} className="v3-badge v3-badge-neutral">{tag}</span>)}
            </div>
            <a className="v3-btn v3-btn-primary" href={workspacePath("student", "content", item.id)}>
              在学生端收藏与参与互动 →
            </a>
          </footer>
        </article>
      </div>
    </main>
  );
}

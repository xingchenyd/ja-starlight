/* eslint-disable jsx-a11y/media-has-caption, @next/next/no-html-link-for-pages */
"use client";

import type { Activity } from "../../data";
import PublicHeader from "../../components/PublicHeader";
import AnalyticsBeacon from "../../components/AnalyticsBeacon";
import PublicRichContent from "../../components/PublicRichContent";
import ChallengeBrief from "../../components/ChallengeBrief";
import { SafeCoverImg } from "../../components/SafeImage";
import { workspacePath } from "../../../lib/ui/workspace-routes";

export default function ActivityDetailView({ activity }: { activity: Activity }) {
  return (
    <main style={{ minHeight: "100vh", background: "#f3f6f7", paddingBottom: "64px" }}>
      <AnalyticsBeacon eventType="detail_view" targetType="activity" targetId={activity.id} />
      <PublicHeader active="activities" dark={true} />

      <div className="v3-shell" style={{ marginTop: "28px", display: "grid", gap: "20px" }}>
        <div>
          <a href="/activities" style={{ fontSize: "13px", color: "#008b9c", fontWeight: 500 }}>← 返回训练营与共创营目录</a>
        </div>

        <section className="v3-surface-card" style={{ display: "grid", gridTemplateColumns: "minmax(280px, 0.9fr) minmax(0, 1.1fr)", gap: "24px", padding: "24px", alignItems: "center" }}>
          <div style={{ aspectRatio: "16 / 9", borderRadius: "8px", overflow: "hidden", background: "#eef3f4" }}>
            {activity.coverType === "video" ? (
              <video src={activity.cover} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <SafeCoverImg src={activity.cover} seed={activity.title || activity.id} alt={activity.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            )}
          </div>
          <div style={{ display: "grid", gap: "10px" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <span className="v3-badge v3-badge-official">{activity.category || "训练营"}</span>
              <span style={{ fontSize: "13px", color: "#4e6872" }}>主办：{activity.publisher || "星光计划"}</span>
            </div>
            <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#18303a", lineHeight: 1.35 }}>{activity.title}</h1>
            <p style={{ margin: 0, fontSize: "14px", color: "#4e6872", lineHeight: 1.65 }}>{activity.summary}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", fontSize: "13px", color: "#285f74" }}>
              <span>日期：{activity.date}</span>
              <span>地点：{activity.place || "长沙"}</span>
              <span>状态：{activity.status || "正在报名"}</span>
            </div>
            <div style={{ paddingTop: "6px" }}>
              <a className="v3-btn v3-btn-primary v3-btn-lg" href={workspacePath("student", "activities", activity.id)}>
                进入学生端填写报名表 →
              </a>
            </div>
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(260px, 0.75fr)", gap: "20px", alignItems: "start" }}>
          <article className="v3-surface-card" style={{ padding: "28px" }}>
            <ChallengeBrief value={activity.challenge} />
            <PublicRichContent blocks={activity.bodyBlocks} />
          </article>
          <aside className="v3-surface-card" style={{ padding: "22px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", color: "#18303a" }}>官方认证说明</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "#4e6872", lineHeight: 1.65 }}>
              报名获批并按期完成本次{activity.category || "活动"}后，主办方确认结营即自动为你的个人主页点亮「✦ 星光计划官方认证」五要素项目画像。
            </p>
            {activity.abilityTags?.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {activity.abilityTags.map((tag) => <span key={tag} className="v3-badge v3-badge-neutral">{tag}</span>)}
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </main>
  );
}

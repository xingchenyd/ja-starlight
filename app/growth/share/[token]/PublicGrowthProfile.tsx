/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import AnalyticsBeacon from "../../../components/AnalyticsBeacon";
import { SafeAvatarImg } from "../../../components/SafeImage";

type PortraitItem = {
  id: string;
  category: string;
  title: string;
  role: string;
  description: string;
  output: string;
  evidenceUrl: string;
  badgeLabel?: string;
  occurredAt: string;
  certified: boolean;
};

type Data = {
  profile: {
    name?: string;
    avatarUrl?: string;
    isStarPartner?: boolean;
    starPartnerNote?: string;
    school?: string;
    major?: string;
    grade?: string;
    education?: string;
    targetRole?: string;
    headline?: string;
    bio?: string;
    skills?: string;
    awards?: string;
  };
  experiences: PortraitItem[];
  expiresAt: string;
};

export default function PublicGrowthProfile({ data }: { data: Data }) {
  const skills = String(data.profile.skills || "")
    .split(/[,，、]/)
    .map((item) => item.trim())
    .filter(Boolean);
  const certifiedCount = data.experiences.filter((x) => x.certified).length;

  return (
    <main style={{ minHeight: "100vh", background: "#f3f6f7", color: "#18303a", paddingBottom: "64px" }}>
      <AnalyticsBeacon eventType="share_view" targetType="share" />
      <header style={{ background: "#09151b", color: "#eef3f4", borderBottom: "1px solid rgba(153,217,223,0.18)" }}>
        <div className="v3-shell" style={{ height: "62px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
          <a href="/" style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
            <img src="/media/home-design/star-plan-logo.webp" alt="星光计划" style={{ height: "32px", width: "auto" }} />
            <span style={{ fontSize: "13px", color: "#99d9df" }}>官方人才画像与在线履历档案</span>
          </a>
          <span className="v3-badge v3-badge-neutral" style={{ background: "rgba(255,255,255,0.08)", color: "#c2edf0", borderColor: "rgba(153,217,223,0.24)" }}>
            限时有效至 {new Date(data.expiresAt).toLocaleDateString("zh-CN")}
          </span>
        </div>
      </header>

      <div className="v3-shell" style={{ marginTop: "28px", display: "grid", gap: "20px" }}>
        {/* Identity & Online Resume Header */}
        <section className="v3-surface-card" style={{ background: "#ffffff", padding: "28px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
              <div className="v3-avatar-large">
                <SafeAvatarImg kind="student" src={data.profile.avatarUrl} seed={data.profile.name || "星光"} alt={data.profile.name || "头像"} />
              </div>
              <div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                  <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#18303a" }}>{data.profile.name || "星光计划青年"}</h1>
                  {data.profile.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
                  {certifiedCount > 0 && <span className="v3-badge v3-badge-official">✦ {certifiedCount} 项星光计划官方认证</span>}
                </div>
                <p style={{ margin: "6px 0 0", fontSize: "14px", color: "#4e6872" }}>
                  {[data.profile.school, data.profile.major, data.profile.grade].filter(Boolean).join(" · ") || "高校青年人才"}
                  {data.profile.targetRole ? ` ｜ 求职/实践意向：${data.profile.targetRole}` : ""}
                </p>
                {data.profile.headline && (
                  <p style={{ margin: "6px 0 0", fontSize: "14px", fontWeight: 500, color: "#008b9c" }}>{data.profile.headline}</p>
                )}
              </div>
            </div>
          </div>

          {skills.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", paddingTop: "6px" }}>
              {skills.map((skill) => (
                <span key={skill} className="v3-badge v3-badge-neutral">{skill}</span>
              ))}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px", paddingTop: "8px", borderTop: "1px solid #eef3f4" }}>
            <div>
              <small style={{ fontSize: "11px", fontWeight: 600, color: "#738b94", textTransform: "uppercase" }}>个人简介 · ABOUT</small>
              <p style={{ margin: "6px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>
                {data.profile.bio || "暂未填写个人简介。"}
              </p>
            </div>
            {data.profile.education && (
              <div>
                <small style={{ fontSize: "11px", fontWeight: 600, color: "#738b94", textTransform: "uppercase" }}>教育与主修背景 · EDUCATION</small>
                <p style={{ margin: "6px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>
                  {data.profile.education}
                </p>
              </div>
            )}
            <div>
              <small style={{ fontSize: "11px", fontWeight: 600, color: "#738b94", textTransform: "uppercase" }}>奖项与荣誉 · HONORS</small>
              <p style={{ margin: "6px 0 0", fontSize: "13px", lineHeight: 1.65, color: "#18303a", whiteSpace: "pre-line" }}>
                {data.profile.awards || "暂未补充奖项荣誉。"}
              </p>
            </div>
          </div>
        </section>

        {/* Five-Element Student Portraits */}
        <section className="v3-surface-card" style={{ padding: "28px" }}>
          <div className="v3-card-head">
            <div>
              <h2>学生项目与实践画像（{data.experiences.length}）</h2>
              <p>带有「✦ 星光计划官方认证」标识的项目画像由平台训练营/共创营完结或企业实习结项流程权威生成，学生无法自行篡改。</p>
            </div>
          </div>

          {data.experiences.length ? (
            <div style={{ display: "grid", gap: "14px" }}>
              {data.experiences.map((item) => (
                <article key={item.id} className={`v3-portrait-card ${item.certified ? "is-certified" : ""}`}>
                  <div className="v3-portrait-top">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      {item.certified ? (
                        <span className="v3-badge v3-badge-official">✦ {item.badgeLabel || "星光计划官方认证"}</span>
                      ) : (
                        <span className="v3-badge v3-badge-neutral">{item.category || "自主上传项目"}</span>
                      )}
                      <strong style={{ fontSize: "16px", color: "#18303a" }}>{item.title}</strong>
                    </div>
                    <time style={{ fontSize: "12px", color: "#738b94" }}>
                      {item.occurredAt ? new Date(item.occurredAt).toLocaleDateString("zh-CN") : ""}
                    </time>
                  </div>

                  <dl className="v3-portrait-grid5">
                    <div>
                      <dt>担任角色</dt>
                      <dd><strong>{item.role || "核心参与者"}</strong></dd>
                    </div>
                    <div>
                      <dt>相关链接</dt>
                      <dd>
                        {item.evidenceUrl ? (
                          <a href={item.evidenceUrl} target="_blank" rel="noreferrer" style={{ color: "#008b9c", fontWeight: 500 }}>
                            查看项目/成果证明 ↗
                          </a>
                        ) : (
                          <span style={{ color: "#738b94" }}>未附外部链接</span>
                        )}
                      </dd>
                    </div>
                    <div className="is-full">
                      <dt>项目简介</dt>
                      <dd>{item.description || "暂无补充说明"}</dd>
                    </div>
                    <div className="is-full">
                      <dt>最终效果 / 成果产出</dt>
                      <dd style={{ fontWeight: 500, color: "#22404d" }}>{item.output || "已完成项目交付"}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <p style={{ color: "#557078", fontSize: "14px", margin: 0 }}>该学生暂未公开项目画像。</p>
          )}
        </section>

        <footer style={{ textAlign: "center", fontSize: "12px", color: "#738b94" }}>
          隐私保护说明：本限时分享档案仅展示学生授权公开的在线履历与项目画像，不公开个人手机号与私有 PDF 简历原件。
        </footer>
      </div>
    </main>
  );
}

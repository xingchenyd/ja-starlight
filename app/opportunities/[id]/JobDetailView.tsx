/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { useState } from "react";
import type { Job } from "../../data";
import PublicHeader from "../../components/PublicHeader";
import AnalyticsBeacon from "../../components/AnalyticsBeacon";
import SmartEmailApplyModal from "../../components/SmartEmailApplyModal";
import { SafeAvatarImg } from "../../components/SafeImage";

export default function JobDetailView({ job }: { job: Job }) {
  const [applyOpen, setApplyOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasEmail = Boolean(job.contactEmail && /^\S+@\S+\.\S+$/.test(job.contactEmail));
  const hasQr = Boolean(job.applyQrCode && job.applyQrCode.trim());
  const hasUrl = Boolean(job.applyUrl && /^https?:\/\//i.test(job.applyUrl.trim()));

  const copyHr = async () => {
    if (!job.contactEmail) return;
    try {
      await navigator.clipboard.writeText(job.contactEmail);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  return (
    <main style={{ minHeight: "100vh", background: "#f3f6f7", paddingBottom: "64px" }}>
      <AnalyticsBeacon eventType="detail_view" targetType="job" targetId={job.id} />
      <PublicHeader active="opportunities" dark={true} />

      <div className="v3-shell" style={{ marginTop: "28px", display: "grid", gap: "20px" }}>
        <div>
          <a href="/opportunities" style={{ fontSize: "13px", color: "#008b9c", fontWeight: 500 }}>← 返回企业实习目录</a>
        </div>

        <section className="v3-surface-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "20px", padding: "24px 28px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap" }}>
            <div className="v3-job-logo" style={{ width: "60px", height: "60px", background: "transparent", fontSize: "16px" }}>
              <SafeAvatarImg kind="enterprise" src={job.logoUrl} seed={job.company} alt={job.company} />
            </div>
            <div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", marginBottom: "6px" }}>
                <span className="v3-badge v3-badge-official">{job.jobCategory}</span>
                {job.programName && (
                  <span className="v3-badge v3-badge-star-partner">✦ {job.programName}</span>
                )}
                {job.returnOffer && (
                  <span className="v3-badge" style={{ background: "#edf9f0", color: "#0f6e46", border: "1px solid #a6e3be" }}>表现突出有转正机会</span>
                )}
                <a href={`/companies/${encodeURIComponent(job.company)}`} style={{ fontSize: "14px", color: "#008b9c", fontWeight: 600 }}>{job.company} ↗</a>
              </div>
              <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#18303a" }}>{job.title}</h1>
              <p style={{ margin: "6px 0 0", fontSize: "14px", color: "#4e6872" }}>
                {[job.city || "长沙", job.mode, job.duration, job.salary || "薪资面议"].filter(Boolean).join(" · ")}
              </p>
              {job.companySlogan && (
                <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#007a8c", fontWeight: 600 }}>
                  “{job.companySlogan}”
                </p>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" className="v3-btn v3-btn-primary v3-btn-lg" onClick={() => setApplyOpen(true)}>
              {hasQr && !hasEmail ? "扫码投递 / 登记实习申请" : hasUrl && !hasEmail ? "在线网申 / 登记实习申请" : "立即投递（支持邮箱直投 / 扫码报名）"}
            </button>
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(280px, 0.85fr)", gap: "20px", alignItems: "start" }}>
          <article className="v3-surface-card" style={{ padding: "26px 28px" }}>
            <div>
              <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>岗位简介</h2>
              <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.75, color: "#22404d" }}>{job.summary}</p>
            </div>

            <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px" }}>
              <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>岗位职责与核心工作</h2>
              {job.responsibilities.length ? (
                <ol style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px", fontSize: "14px", lineHeight: 1.7, color: "#22404d" }}>
                  {job.responsibilities.map((item) => <li key={item}>{item}</li>)}
                </ol>
              ) : (
                <p style={{ margin: 0, fontSize: "14px", color: "#557078" }}>详见岗位简介或投递说明。</p>
              )}
            </div>

            {job.requirements.length > 0 && (
              <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px" }}>
                <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>任职与能力要求</h2>
                <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px", fontSize: "14px", lineHeight: 1.7, color: "#22404d" }}>
                  {job.requirements.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            )}

            {Array.isArray(job.benefits) && job.benefits.length > 0 && (
              <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px" }}>
                <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>成长收获与亮点</h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {job.benefits.map((b) => (
                    <span key={b} className="v3-badge v3-badge-neutral">{b}</span>
                  ))}
                </div>
              </div>
            )}
          </article>

          <aside className="v3-surface-card" style={{ padding: "22px 24px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", color: "#18303a" }}>实习报名与投递通道</h3>

            {hasQr && (
              <div style={{ padding: "14px", borderRadius: "10px", background: "#f5fbf9", border: "1px solid #bfe6d8", textAlign: "center", display: "grid", gap: "8px", justifyItems: "center" }}>
                <small style={{ fontSize: "12px", fontWeight: 700, color: "#0d5c46" }}>官方招募报名二维码</small>
                <img
                  src={job.applyQrCode}
                  alt={`${job.company} 报名二维码`}
                  style={{ width: "172px", height: "172px", objectFit: "contain", background: "#ffffff", padding: "8px", borderRadius: "10px", border: "1px solid #d7e8e2" }}
                />
                <span style={{ fontSize: "12px", color: "#3b5f57" }}>
                  {job.applyNote || "手机微信 / 相机扫描上方二维码即可直达企业报名通道"}
                </span>
              </div>
            )}

            {hasUrl && (
              <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5", display: "grid", gap: "8px" }}>
                <small style={{ fontSize: "11px", color: "#557078" }}>官方网申 / 报名表单链接</small>
                <a
                  href={job.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="v3-btn v3-btn-primary v3-btn-sm"
                  style={{ justifyContent: "center" }}
                >
                  前往企业官方网申通道 ↗
                </a>
              </div>
            )}

            {hasEmail && (
              <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5" }}>
                <small style={{ display: "block", fontSize: "11px", color: "#557078" }}>HR 接收邮箱</small>
                <strong style={{ display: "block", fontSize: "14px", color: "#22404d", margin: "4px 0 8px", wordBreak: "break-all" }}>{job.contactEmail}</strong>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={copyHr}>
                    {copied ? "✓ 已复制" : "复制邮箱"}
                  </button>
                  <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => setApplyOpen(true)}>
                    带画像发信
                  </button>
                </div>
              </div>
            )}

            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setApplyOpen(true)}>
              生成限时画像链接 / 登记平台投递记录
            </button>

            <p style={{ margin: 0, fontSize: "12px", color: "#557078", lineHeight: 1.65 }}>
              无论是扫码报名还是邮件投递，均可在弹窗内一键复制你的「平台限时项目画像链接」填入报名表，并登记平台投递记录，结项后自动点亮「✦ 星光计划官方认证」画像。
            </p>
          </aside>
        </div>
      </div>

      <SmartEmailApplyModal job={job} open={applyOpen} onClose={() => setApplyOpen(false)} />
    </main>
  );
}

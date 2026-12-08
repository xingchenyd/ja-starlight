/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element */
"use client";

import { useState } from "react";
import type { Job } from "../../data";
import PublicHeader from "../../components/PublicHeader";
import AnalyticsBeacon from "../../components/AnalyticsBeacon";
import SmartEmailApplyModal from "../../components/SmartEmailApplyModal";

export default function JobDetailView({ job }: { job: Job }) {
  const [applyOpen, setApplyOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyHr = async () => {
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
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div className="v3-job-logo" style={{ width: "60px", height: "60px", background: job.logoUrl ? "#fff" : "#22404d", fontSize: "16px" }}>
              {job.logoUrl ? <img src={job.logoUrl} alt={job.company} /> : (job.logo || job.company || "企").slice(0, 2)}
            </div>
            <div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" }}>
                <span className="v3-badge v3-badge-official">{job.jobCategory}</span>
                <a href={`/companies/${encodeURIComponent(job.company)}`} style={{ fontSize: "14px", color: "#008b9c", fontWeight: 500 }}>{job.company}</a>
              </div>
              <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#18303a" }}>{job.title}</h1>
              <p style={{ margin: "6px 0 0", fontSize: "14px", color: "#4e6872" }}>
                {[job.city || "长沙", job.mode, job.duration, job.salary || "薪资面议"].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" className="v3-btn v3-btn-primary v3-btn-lg" onClick={() => setApplyOpen(true)}>
              发送邮件投递（附在线简历与限时画像）
            </button>
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(280px, 0.8fr)", gap: "20px", alignItems: "start" }}>
          <article className="v3-surface-card" style={{ padding: "26px 28px" }}>
            <div>
              <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>岗位简介</h2>
              <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.75, color: "#22404d" }}>{job.summary}</p>
            </div>

            <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px" }}>
              <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>岗位职责</h2>
              {job.responsibilities.length ? (
                <ol style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px", fontSize: "14px", lineHeight: 1.7, color: "#22404d" }}>
                  {job.responsibilities.map((item) => <li key={item}>{item}</li>)}
                </ol>
              ) : (
                <p style={{ margin: 0, fontSize: "14px", color: "#557078" }}>发布企业暂未补充详细职责。</p>
              )}
            </div>

            <div style={{ borderTop: "1px solid #eef3f4", paddingTop: "16px" }}>
              <h2 style={{ margin: "0 0 10px", fontSize: "17px", color: "#18303a" }}>能力要求</h2>
              {job.requirements.length ? (
                <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px", fontSize: "14px", lineHeight: 1.7, color: "#22404d" }}>
                  {job.requirements.map((item) => <li key={item}>{item}</li>)}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: "14px", color: "#557078" }}>发布企业暂未补充能力要求。</p>
              )}
            </div>
          </article>

          <aside className="v3-surface-card" style={{ padding: "22px 24px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", color: "#18303a" }}>HR 简历投递通道</h3>
            <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5" }}>
              <small style={{ display: "block", fontSize: "11px", color: "#557078" }}>HR 接收邮箱</small>
              <strong style={{ display: "block", fontSize: "14px", color: "#22404d", margin: "4px 0 8px", wordBreak: "break-all" }}>{job.contactEmail}</strong>
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={copyHr}>
                  {copied ? "✓ 已复制" : "复制邮箱"}
                </button>
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => setApplyOpen(true)}>
                  选择邮箱发送
                </button>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: "12px", color: "#557078", lineHeight: 1.65 }}>
              支持一键跳转 QQ 邮箱、网易 163/126、Gmail、Outlook 或系统默认邮箱，并自动带入你的平台在线简历与限时项目画像链接。完成实习后经企业确认可点亮「✦ 星光计划官方认证」画像。
            </p>
          </aside>
        </div>
      </div>

      <SmartEmailApplyModal job={job} open={applyOpen} onClose={() => setApplyOpen(false)} />
    </main>
  );
}

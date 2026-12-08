/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { FormEvent, useState } from "react";
import PublicHeader from "../components/PublicHeader";
import AnalyticsBeacon from "../components/AnalyticsBeacon";
import HomeSections from "../HomeSections";

export default function StudioHome() {
  const [contactMsg, setContactMsg] = useState("");

  const handleContactSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role") || "青年学生");
    const email = String(fd.get("email") || "").trim();
    const message = String(fd.get("message") || "").trim();
    const subject = `【星光计划官网咨询】${role} - ${name || email}`;
    const body = `称呼/机构：${name || "未填写"}\n身份：${role}\n联系邮箱：${email}\n\n咨询与合作说明：\n${message || "希望进一步了解星光计划合作与参与方式。"}`;
    navigator.clipboard?.writeText(`收件人：ruthyanghao@hotmail.com\n主题：${subject}\n\n${body}`).catch(() => {});
    window.location.href = `mailto:ruthyanghao@hotmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setContactMsg("已为你唤起邮件客户端（同时已将咨询内容复制至剪贴板，亦可直接发送至 ruthyanghao@hotmail.com）。");
  };

  return (
    <main className="v3-home" id="top">
      <AnalyticsBeacon eventType="page_view" targetType="home" />
      <PublicHeader active="home" dark={true} />

      {/* ===== Darkened Cinematic Video Hero ===== */}
      <section className="v3-hero" aria-label="星光计划首屏">
        <video
          className="v3-hero-video"
          src="/media/hero-bg.mp4"
          poster="/media/hero-poster.jpg"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
        <div className="v3-hero-scrim" aria-hidden="true" />

        <div className="v3-hero-shell">
          <div>
            <span className="v3-eyebrow">STAR PLAN · 星光计划 · 青年成长与企业共创平台</span>
            <h1>
              连接青年探索与企业实践，<br />
              <span>沉淀可被验证的官方成长画像。</span>
            </h1>
            <p className="v3-hero-lead">
              汇聚优质成长内容、审核认证的企业实习机会与官方训练营 / 共创营。每一段完成的实践都将点亮星光计划官方认证标识，生成专属限时画像链接直达企业。
            </p>
            <div className="v3-hero-actions">
              <a className="v3-btn v3-btn-primary v3-btn-lg" href="#jobs-section">
                探索企业实习
              </a>
              <a className="v3-btn v3-btn-ghost-dark v3-btn-lg" href="#activities-section">
                训练营 / 共创营报名
              </a>
              <a className="v3-btn v3-btn-ghost-dark v3-btn-lg" href="/auth/enterprise">
                企业入驻与寻才
              </a>
            </div>
          </div>

          <aside className="v3-hero-metrics" aria-label="平台核心机制">
            <div>
              <b>深度内容</b>
              <span>官方与认证企业联合出品</span>
            </div>
            <div>
              <b>企业实习</b>
              <span>多邮箱一键带画像直投 HR</span>
            </div>
            <div>
              <b>训练营 / 共创营</b>
              <span>真题实战与结营官方认证</span>
            </div>
            <div>
              <b>专属学生画像</b>
              <span>五要素成果与星光伙伴标识</span>
            </div>
          </aside>
        </div>
      </section>

      {/* ===== Below-the-Fold Live Filterable Sections: Content -> Internships -> Activities ===== */}
      <HomeSections />

      {/* ===== Contact Team Section ===== */}
      <section className="v3-home-section is-deeper" id="contact">
        <div className="v3-shell">
          <div className="v3-contact-grid">
            <div>
              <span className="v3-eyebrow">CONTACT TEAM</span>
              <h2 style={{ fontSize: "28px", fontWeight: 600, color: "#fff", margin: "12px 0 12px" }}>
                联系星光计划项目团队
              </h2>
              <p style={{ color: "rgba(238,243,244,0.74)", fontSize: "14px", lineHeight: 1.75, marginBottom: "20px" }}>
                无论你是希望发布实习与共创课题的合作企业、寻求实践成长的高校青年，还是机构合作伙伴，都欢迎与项目团队直接取得联系。
              </p>
              <div style={{ padding: "14px 16px", borderRadius: "8px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(153,217,223,0.16)", fontSize: "13px" }}>
                <div style={{ color: "#99d9df", marginBottom: "4px" }}>项目组官方联系邮箱</div>
                <strong style={{ color: "#fff", fontSize: "15px" }}>ruthyanghao@hotmail.com</strong>
              </div>
            </div>

            <form className="v3-contact-form" onSubmit={handleContactSubmit}>
              <div className="v3-row-2">
                <label>
                  <span>姓名或机构名称 *</span>
                  <input name="name" required placeholder="请输入您的称呼或企业名称" />
                </label>
                <label>
                  <span>您的身份</span>
                  <select name="role">
                    <option>合作企业 / HR</option>
                    <option>高校学生</option>
                    <option>机构与生态合作</option>
                    <option>其他咨询</option>
                  </select>
                </label>
              </div>
              <label>
                <span>联系邮箱 *</span>
                <input name="email" type="email" required placeholder="name@company.com" />
              </label>
              <label>
                <span>合作或咨询简述</span>
                <textarea name="message" rows={3} placeholder="请简述合作意向、实习招募需求或活动咨询内容…" />
              </label>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "rgba(238,243,244,0.72)" }}>
                  <input type="checkbox" required style={{ width: "15px", height: "15px" }} />
                  <span>
                    已阅读并同意 <a href="/privacy" style={{ color: "#99d9df", textDecoration: "underline" }}>《隐私政策》</a> 与{" "}
                    <a href="/terms" style={{ color: "#99d9df", textDecoration: "underline" }}>《平台使用规则》</a>
                  </span>
                </label>
                <button type="submit" className="v3-btn v3-btn-primary">
                  发送合作与咨询邮件
                </button>
              </div>
              {contactMsg && <p role="status" style={{ margin: 0, fontSize: "13px", color: "#99d9df" }}>{contactMsg}</p>}
            </form>
          </div>
        </div>
      </section>

      {/* ===== Compliance Footer ===== */}
      <footer className="v3-footer">
        <div className="v3-shell">
          <div className="v3-footer-top">
            <div className="v3-footer-col">
              <img src="/media/home-design/star-plan-logo.webp" alt="星光计划" style={{ height: "34px", width: "auto", marginBottom: "8px" }} />
              <p style={{ margin: 0, lineHeight: 1.7, maxWidth: "340px" }}>
                星光计划：连接青年、企业与真实成长机会，沉淀可验证的项目画像与实践履历。
              </p>
            </div>
            <div className="v3-footer-col">
              <h4>平台板块</h4>
              <a href="/content">成长内容</a>
              <a href="/opportunities">企业实习</a>
              <a href="/activities">训练营 / 共创营</a>
            </div>
            <div className="v3-footer-col">
              <h4>工作台入口</h4>
              <a href="/auth/student">学生端登录 / 注册</a>
              <a href="/auth/enterprise">企业端登录 / 入驻</a>
              <a href="/review-login">专业审核端入口</a>
            </div>
            <div className="v3-footer-col">
              <h4>规则与支持</h4>
              <a href="/privacy">隐私政策</a>
              <a href="/terms">平台使用规则</a>
              <a href="mailto:ruthyanghao@hotmail.com">ruthyanghao@hotmail.com</a>
            </div>
          </div>

          <div className="v3-footer-bottom">
            <span>© 2026 星光计划 · 主办者：杨浩</span>
            <div className="v3-filing-links">
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">
                湘ICP备2026038303号-1
              </a>
              <a href="https://beian.mps.gov.cn/#/query/webSearch?code=43012102001418" target="_blank" rel="noreferrer">
                <img src="/media/home-design/beian-icon.png" alt="" />
                湘公网安备43012102001418号
              </a>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}

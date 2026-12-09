/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { useEffect, useRef, useState } from "react";
import { SafeAvatarImg } from "./SafeImage";

type PortalSession = {
  role: "student" | "enterprise" | "reviewer" | "admin";
  roleLabel: string;
  name: string;
  email: string;
  avatarUrl: string;
  isStarPartner: boolean;
  portalUrl: string;
};

export default function PublicHeader({
  active = "home",
  dark = true,
}: {
  active?: "home" | "content" | "opportunities" | "activities";
  dark?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePortal, setActivePortal] = useState<PortalSession | null>(null);
  const [portals, setPortals] = useState<PortalSession[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/session?includeStaff=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data.activePortal) {
          setActivePortal(data.activePortal);
          setPortals(Array.isArray(data.portals) ? data.portals : [data.activePortal]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleLogout = async (portal: PortalSession) => {
    if (portal.role === "admin" || portal.role === "reviewer") {
      await fetch("/api/admin-auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: portal.role === "reviewer" ? "review" : "tech" }),
      });
    } else {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: portal.role }),
      });
    }
    window.location.reload();
  };

  return (
    <header className={`v3-public-header ${dark ? "is-dark" : "is-light"} ${scrolled ? "is-scrolled" : ""}`}>
      <div className="v3-header-shell">
        <a className="v3-brand-link" href="/" aria-label="星光计划官网首页">
          <img src="/media/home-design/star-plan-logo.webp" alt="星光计划 Star Plan" className="v3-brand-logo" />
        </a>

        <nav className={`v3-main-nav ${mobileOpen ? "is-open" : ""}`} aria-label="主导航">
          <a href="/" className={active === "home" ? "is-active" : ""}>首页</a>
          <a href="/content" className={active === "content" ? "is-active" : ""}>成长内容</a>
          <a href="/opportunities" className={active === "opportunities" ? "is-active" : ""}>企业实习</a>
          <a href="/activities" className={active === "activities" ? "is-active" : ""}>训练营 / 共创营</a>
          <a href="/#contact" onClick={() => setMobileOpen(false)}>联系团队</a>
        </nav>

        <div className="v3-header-right">
          {activePortal ? (
            <div className="v3-avatar-dropdown" ref={dropdownRef}>
              <button
                type="button"
                className="v3-avatar-trigger"
                aria-expanded={menuOpen}
                aria-label="已登录账号菜单"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="v3-avatar-circle">
                  {activePortal.role === "student" || activePortal.role === "enterprise" ? (
                    <SafeAvatarImg
                      kind={activePortal.role}
                      src={activePortal.avatarUrl}
                      seed={activePortal.name || activePortal.email}
                      alt={activePortal.name}
                    />
                  ) : activePortal.avatarUrl ? (
                    <img src={activePortal.avatarUrl} alt={activePortal.name} />
                  ) : (
                    <b>{(activePortal.name || "星").slice(0, 1)}</b>
                  )}
                </span>
                <span className="v3-avatar-meta">
                  <strong>
                    {activePortal.name}
                    {activePortal.isStarPartner && <em className="v3-star-mini">✦ 星光伙伴</em>}
                  </strong>
                  <small>{activePortal.roleLabel}</small>
                </span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {menuOpen && (
                <div className="v3-avatar-menu" role="menu">
                  <div className="v3-avatar-menu-head">
                    <strong>{activePortal.name}</strong>
                    <span>{activePortal.email || activePortal.roleLabel}</span>
                  </div>
                  {portals.map((p) => (
                    <a key={p.role} className="v3-avatar-menu-item is-primary" href={p.portalUrl}>
                      <span>返回{p.roleLabel}</span>
                      <span aria-hidden="true">→</span>
                    </a>
                  ))}
                  {activePortal.role === "student" && (
                    <a className="v3-avatar-menu-item" href="/workspace/student/profile">
                      个人主页与简历画像
                    </a>
                  )}
                  {activePortal.role === "enterprise" && (
                    <>
                      <a className="v3-avatar-menu-item" href="/workspace/enterprise/students">
                        浏览学生人才库
                      </a>
                      <a className="v3-avatar-menu-item" href="/workspace/enterprise/profile">
                        企业头像与资质资料
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    className="v3-avatar-menu-item is-danger"
                    onClick={() => handleLogout(activePortal)}
                  >
                    退出当前登录
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="v3-guest-actions">
              <a className="v3-btn v3-btn-ghost-dark v3-btn-sm" href="/auth/enterprise">
                企业端登录
              </a>
              <a className="v3-btn v3-btn-primary v3-btn-sm" href="/auth/student">
                学生端登录
              </a>
            </div>
          )}

          <button
            type="button"
            className="v3-mobile-toggle"
            aria-label="切换导航菜单"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {mobileOpen ? <path d="M18 6L6 18M6 6l12 12" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}

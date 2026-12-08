/* eslint-disable @next/next/no-html-link-for-pages */
"use client";
import { FormEvent, useState } from "react";
import { reviewLoginReturnPath } from "../../lib/ui/review-routes";

export default function ReviewLoginPanel() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const key = String(new FormData(event.currentTarget).get("key") || "").trim();
    try {
      const response = await fetch("/api/admin-auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, scope: "review" }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "审核端密钥验证失败");
      location.assign(reviewLoginReturnPath(new URLSearchParams(location.search).get("returnTo")));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "审核端密钥验证失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card ja-auth-card">
      <header>
        <small>STARLIGHT REVIEW DESK · 专业审核端</small>
        <h2>星光计划专业审核与内容运营端</h2>
        <p>用于审核企业资质/实习/内容/活动、发布官方内容与训练营/共创营、查看数据看板及授予学生官方画像。</p>
      </header>
      <form method="post" onSubmit={submit} aria-busy={busy}>
        <label>
          <span>专业审核密钥（格式：STARPLAN-REVIEW-xxxx）</span>
          <div className="auth-password">
            <input
              name="key"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="输入由技术负责人签发的 STARPLAN-REVIEW- 密钥"
              minLength={28}
              required
            />
            <button type="button" onClick={() => setShow(!show)}>{show ? "隐藏" : "显示"}</button>
          </div>
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy}>
          {busy ? "正在验证审核凭证…" : "进入专业审核工作台"}
        </button>
      </form>
      <footer style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
        <span>审核操作留痕 · 会话有效期 8 小时</span>
        <a href="/" style={{ color: "#008b9c", fontWeight: 500 }}>← 返回官网首页</a>
      </footer>
    </div>
  );
}

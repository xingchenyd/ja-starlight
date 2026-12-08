"use client";
import { FormEvent, useState } from "react";
import { jaLoginReturnPath } from "../../lib/ui/ja-routes";

export default function JALoginPanel() {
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
        body: JSON.stringify({ key, scope: "tech" }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "最高技术密钥验证失败");
      location.assign(jaLoginReturnPath(new URLSearchParams(location.search).get("returnTo")));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "最高技术密钥验证失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card ja-auth-card">
      <header>
        <small>TECH OWNER GOVERNANCE · 最高权限</small>
        <h2>最高权限技术管理端</h2>
        <p>仅限星光计划总体技术负责人持主密钥登录。若您是内容与业务审核专员，请前往专业审核端登录。</p>
      </header>
      <form method="post" onSubmit={submit} aria-busy={busy}>
        <label>
          <span>最高技术负责人密钥（STARPLAN-OWNER- / STARPLAN-TECH-）</span>
          <div className="auth-password">
            <input
              name="key"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="输入最高技术主密钥"
              minLength={24}
              required
            />
            <button type="button" onClick={() => setShow(!show)}>{show ? "隐藏" : "显示"}</button>
          </div>
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy}>
          {busy ? "正在核验最高权限…" : "验证主密钥并进入技术总控台"}
        </button>
      </form>
      <footer style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
        <span>全程记录安全审计日志 · 会话 4 小时有效</span>
        <a href="/review-login" style={{ color: "#008b9c", fontWeight: 500 }}>切换至专业审核端 →</a>
      </footer>
    </div>
  );
}

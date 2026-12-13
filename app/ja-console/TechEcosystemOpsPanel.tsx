"use client";

import { useCallback, useEffect, useState } from "react";
import { scopedFetch } from "../../lib/campus/client";

type InquiryRow = {
  id: string;
  name: string;
  roleLabel: string;
  email: string;
  phone: string;
  message: string;
  status: string;
  adminNote: string;
  handledBy: string;
  createdAt: string;
};

type CommentRow = {
  id: string;
  contentId: string;
  contentTitle: string;
  authorId: string;
  authorName: string;
  body: string;
  replyBody: string;
  createdAt: string;
};

type UserLite = {
  id: string;
  email: string;
  name: string;
  role: string;
};

export default function TechEcosystemOpsPanel({
  users,
  flash,
  onConvertLeadToEnterprise,
}: {
  users: UserLite[];
  flash: (msg: string) => void;
  onConvertLeadToEnterprise: (lead: { name: string; email: string; intro?: string }) => void;
}) {
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [rateLimitCount, setRateLimitCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Broadcast form
  const [targetScope, setTargetScope] = useState("all_users");
  const [targetUserId, setTargetUserId] = useState("");
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const [bUrl, setBUrl] = useState("");

  // Inquiry note inputs
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const loadOps = useCallback(() => {
    setLoading(true);
    scopedFetch("/api/tech-accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setInquiries(d.inquiries || []);
        setComments(d.comments || []);
        setRateLimitCount(Number(d.rateLimitCount || 0));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    scopedFetch("/api/tech-accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setInquiries(d.inquiries || []);
        setComments(d.comments || []);
        setRateLimitCount(Number(d.rateLimitCount || 0));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateInquiryStatus = async (inq: InquiryRow, nextStatus: string) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "update-inquiry",
          inquiryId: inq.id,
          status: nextStatus,
          adminNote: noteDrafts[inq.id] ?? inq.adminNote ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "更新线索状态失败");
      loadOps();
      flash("合作咨询线索状态已更新");
    } finally {
      setBusy(false);
    }
  };

  const sendBroadcast = async () => {
    if (!bTitle.trim() || !bBody.trim()) return flash("请填写站内通知标题与正文");
    if (targetScope === "single_user" && !targetUserId) return flash("请选择目标接收账号");
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "send-broadcast",
          targetScope,
          targetUserId,
          title: bTitle.trim(),
          body: bBody.trim(),
          targetUrl: bUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "通知推送失败");
      setBTitle("");
      setBBody("");
      setBUrl("");
      flash(`✦ 已成功向 ${data.sentCount} 个账号发送官方站内通知！`);
    } finally {
      setBusy(false);
    }
  };

  const removeComment = async (id: string) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete-comment", commentId: id }),
      });
      if (res.ok) {
        loadOps();
        flash("已移除该条评论并记入安全审计日志");
      }
    } finally {
      setBusy(false);
    }
  };

  const clearRateLimits = async () => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "clear-rate-limits" }),
      });
      if (res.ok) {
        loadOps();
        flash("已一键解除全站所有账号与 IP 的密码试错限流锁！");
      }
    } finally {
      setBusy(false);
    }
  };

  const downloadFullSnapshot = async () => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/tech-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "export-full-snapshot" }),
      });
      const data = await res.json();
      if (!res.ok || !data.snapshot) return flash(data.error || "快照导出失败");
      const blob = new Blob([JSON.stringify(data.snapshot, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `starplan_full_backup_snapshot_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash("已生成并下载整站完整 JSON 灾备数据快照（已自动脱敏剔除密码哈希与会话密文）！");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {/* 1. Inbound Enterprise & Student Cooperation Leads Inbox */}
      <section className="v3-surface-card">
        <div className="v3-card-head">
          <div>
            <h2>官网合作入驻与咨询线索箱（共 {inquiries.length} 条，待跟进 {inquiries.filter((i) => i.status === "pending").length} 条）</h2>
            <p>官网首页底部「联系项目组 / 企业合作入驻」表单提交的留资将实时落库至此，不再担心访客未配置本地邮件客户端导致线索流失，并支持一键转为代开企业账号。</p>
          </div>
          <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={loadOps}>
            {loading ? "同步中…" : "刷新线索箱"}
          </button>
        </div>

        <div className="v3-table-wrap">
          <table className="v3-table">
            <thead>
              <tr>
                <th>称呼 / 机构名称</th>
                <th>身份与联系邮箱</th>
                <th>合作或咨询内容</th>
                <th>跟进备注与状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map((inq) => (
                <tr key={inq.id}>
                  <td>
                    <strong>{inq.name}</strong>
                    <small style={{ display: "block", color: "#738b94" }}>{new Date(inq.createdAt).toLocaleString("zh-CN")}</small>
                  </td>
                  <td>
                    <span className="v3-badge v3-badge-neutral">{inq.roleLabel}</span>
                    <div style={{ marginTop: "4px", fontSize: "12.5px" }}><code>{inq.email}</code></div>
                  </td>
                  <td style={{ maxWidth: "280px", lineHeight: 1.55 }}>{inq.message || "（未填详细说明）"}</td>
                  <td>
                    <div style={{ display: "grid", gap: "6px" }}>
                      <div>
                        {inq.status === "onboarded" ? (
                          <span className="v3-badge v3-badge-official">✦ 已转入驻</span>
                        ) : inq.status === "contacted" ? (
                          <span className="v3-badge v3-badge-neutral">已联系跟进</span>
                        ) : (
                          <span className="v3-badge v3-badge-warn">待跟进</span>
                        )}
                      </div>
                      <input
                        value={noteDrafts[inq.id] ?? inq.adminNote ?? ""}
                        onChange={(e) => setNoteDrafts((m) => ({ ...m, [inq.id]: e.target.value }))}
                        placeholder="添加内部跟进备注…"
                        style={{ height: "28px", padding: "0 8px", fontSize: "12px", borderRadius: "6px", border: "1px solid #c6d5d9" }}
                      />
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="v3-btn v3-btn-primary v3-btn-sm"
                        onClick={() => onConvertLeadToEnterprise({ name: inq.name, email: inq.email, intro: inq.message })}
                      >
                        转为代开企业 →
                      </button>
                      <button
                        type="button"
                        className="v3-btn v3-btn-secondary v3-btn-sm"
                        disabled={busy}
                        onClick={() => updateInquiryStatus(inq, inq.status === "pending" ? "contacted" : "onboarded")}
                      >
                        {inq.status === "pending" ? "标为已联系" : "标为已入驻"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && inquiries.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "#738b94" }}>
                    暂无官网表单留资线索（访客在官网首页底部提交合作咨询后将实时显示在此）
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. System Broadcast & Targeted In-App Notifications */}
      <section className="v3-surface-card">
        <div className="v3-card-head">
          <div>
            <h2>全站站内通知与定向广播推送中心</h2>
            <p>向全体学生、全体合作企业、星光伙伴或指定账号发送官方通知（如新共创营开营、功能上线、资料补全提醒），即时点亮工作台右上角未读通知红点。</p>
          </div>
          <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={sendBroadcast}>
            {busy ? "正在推送…" : "立即发送站内通知"}
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
          <label className="v3-field">
            <span>推送接收范围</span>
            <select value={targetScope} onChange={(e) => setTargetScope(e.target.value)}>
              <option value="all_users">全站所有活跃账号（学生 + 企业）</option>
              <option value="all_students">全体学生账号</option>
              <option value="all_enterprises">全体合作企业账号</option>
              <option value="star_partners">全体「✦ 星光伙伴」认证学员</option>
              <option value="single_user">指定单个账号</option>
            </select>
          </label>
          {targetScope === "single_user" && (
            <label className="v3-field">
              <span>选择指定接收人</span>
              <select value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)}>
                <option value="">请选择账号…</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    [{u.role === "enterprise" ? "企业" : "学生"}] {u.name}（{u.email}）
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="v3-field">
            <span>通知标题 *</span>
            <input value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="如：高诺集团“菁英种子”实习计划现已开放报名" />
          </label>
          <label className="v3-field">
            <span>点击跳转路径（选填）</span>
            <input value={bUrl} onChange={(e) => setBUrl(e.target.value)} placeholder="如：/opportunities 或 /activities" />
          </label>
        </div>

        <label className="v3-field">
          <span>通知正文内容 *</span>
          <textarea rows={2} value={bBody} onChange={(e) => setBBody(e.target.value)} placeholder="输入通知详细说明，用户点击右上角通知图标即可阅读并跳转…" />
        </label>
      </section>

      {/* 3. Platform-Wide Comment Moderation & Disaster-Recovery Snapshot */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px", alignItems: "start" }}>
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>全站成长内容互动评论巡检（最近 {comments.length} 条）</h3>
              <p>集中巡检全站公开文章下的学生评论与作者回复，可一键清理违规或不当评论。</p>
            </div>
          </div>
          <div style={{ display: "grid", gap: "8px", maxHeight: "320px", overflowY: "auto" }}>
            {comments.map((c) => (
              <div key={c.id} style={{ padding: "10px 12px", borderRadius: "8px", background: "#f8fbfc", border: "1px solid #dce8eb", display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "flex-start" }}>
                <div style={{ fontSize: "13px" }}>
                  <div>
                    <strong>{c.authorName}</strong>
                    <span style={{ color: "#68828b", fontSize: "12px" }}> 评论了《{c.contentTitle}》</span>
                  </div>
                  <p style={{ margin: "4px 0 0", color: "#1c3844" }}>{c.body}</p>
                </div>
                <button type="button" className="v3-btn v3-btn-danger v3-btn-sm" disabled={busy} onClick={() => removeComment(c.id)}>
                  移除
                </button>
              </div>
            ))}
            {!loading && comments.length === 0 && (
              <p style={{ margin: 0, fontSize: "13px", color: "#738b94" }}>当前暂无文章评论记录。</p>
            )}
          </div>
        </section>

        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>安全运维工具箱 · 限流解锁与全库 JSON 灾备快照</h3>
              <p>补充日常运维高频刚需：合作方连续输错密码被防爆破锁定时可一键解锁；重要批量录入前后可一键下载全库完整 JSON 快照至本地电脑留档。</p>
            </div>
          </div>
          <div style={{ display: "grid", gap: "12px" }}>
            <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#f5f8f9", border: "1px solid #d7e2e5", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <div>
                <strong style={{ display: "block", fontSize: "13.5px", color: "#18303a" }}>登录防爆破限流记录：{rateLimitCount} 条</strong>
                <small style={{ color: "#557078", fontSize: "12px" }}>若企业或学生反馈“尝试次数过多，请稍后再试”，点击右侧按钮即可立即解除限制。</small>
              </div>
              <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" disabled={busy} onClick={clearRateLimits}>
                一键解除登录限流锁
              </button>
            </div>

            <div style={{ padding: "12px 14px", borderRadius: "8px", background: "#effaf5", border: "1px solid #bfe3d5", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <div>
                <strong style={{ display: "block", fontSize: "13.5px", color: "#0d4635" }}>整站全库 JSON 灾备快照（含完整图文/岗位/画像 JSON 结构）</strong>
                <small style={{ color: "#2d6051", fontSize: "12px" }}>包含用户、企业主体、全量业务记录完整 Payload、五要素画像、报名与线索表。</small>
              </div>
              <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" disabled={busy} onClick={downloadFullSnapshot}>
                下载全库 JSON 快照
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

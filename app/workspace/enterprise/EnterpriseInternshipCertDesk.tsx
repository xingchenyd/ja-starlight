"use client";

import { useCallback, useEffect, useState } from "react";
import { Dialog } from "../../components/ui";

type InternshipApp = {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  studentId: string;
  studentEmail: string;
  studentName: string;
  roleTitle: string;
  status: "applied" | "accepted" | "completed";
  outcomeNote: string;
  certifiedAt?: string | null;
  updatedAt: string;
};

export default function EnterpriseInternshipCertDesk({
  jobs,
  flash,
}: {
  jobs: { id: string; title: string }[];
  flash: (msg: string) => void;
}) {
  const [apps, setApps] = useState<InternshipApp[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const [certTarget, setCertTarget] = useState<InternshipApp | null>(null);
  const [roleTitle, setRoleTitle] = useState("");
  const [description, setDescription] = useState("");
  const [outcome, setOutcome] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  const load = useCallback(() => {
    fetch("/api/internships", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.applications && setApps(d.applications))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/internships", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.applications && setApps(d.applications))
      .catch(() => {});
  }, []);

  const effectiveJobId = selectedJobId || jobs[0]?.id || "";

  const associateStudent = async () => {
    if (!effectiveJobId || !studentEmail.trim()) return flash("请选择实习岗位并输入录用学生的注册邮箱");
    setBusy(true);
    try {
      const res = await fetch("/api/internships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "associate-student", jobId: effectiveJobId, studentEmail: studentEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "关联学生失败");
      setStudentEmail("");
      load();
      flash(`已关联实习生 ${data.studentName || studentEmail}！实习结束时点击“完成实习并认证”即可授予其官方画像。`);
    } finally {
      setBusy(false);
    }
  };

  const openCompleteModal = (app: InternshipApp) => {
    setCertTarget(app);
    setRoleTitle(app.roleTitle || app.jobTitle);
    setDescription(`在 ${app.companyName} 担任「${app.jobTitle}」，参与企业真实业务协作与项目落地。`);
    setOutcome(app.outcomeNote || "按期完成全部实习目标并通过企业导师结项评估。");
    setEvidenceUrl("");
  };

  const confirmComplete = async () => {
    if (!certTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/internships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "complete-internship",
          applicationId: certTarget.id,
          roleTitle,
          description,
          outcome,
          evidenceUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "实习完结认证失败");
      setCertTarget(null);
      load();
      flash("已完成实习结项！系统已自动为该学生赋予「✦ 星光计划官方认证」实习画像。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="v3-surface-card" style={{ marginTop: "20px" }}>
      <div className="v3-card-head">
        <div>
          <h3>实习投递登记与结项官方认证（{apps.length}）</h3>
          <p>查看学生登记的邮件投递记录，或直接输入录用学生邮箱关联；实习结束后点击「结束实习并授予官方标识」，即可为学生生成星光计划官方认证画像。</p>
        </div>
      </div>

      {jobs.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", padding: "12px 14px", background: "#f5f8f9", borderRadius: "8px", border: "1px solid #d7e2e5" }}>
          <select value={effectiveJobId} onChange={(e) => setSelectedJobId(e.target.value)} style={{ height: "36px", padding: "0 10px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff" }}>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
          <input
            type="email"
            value={studentEmail}
            onChange={(e) => setStudentEmail(e.target.value)}
            placeholder="输入入职学生的平台注册邮箱…"
            style={{ flex: 1, minWidth: "220px", height: "36px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9", background: "#fff" }}
          />
          <button type="button" className="v3-btn v3-btn-secondary" disabled={busy} onClick={associateStudent}>
            关联录用实习生
          </button>
        </div>
      )}

      {apps.length > 0 ? (
        <div className="v3-table-wrap">
          <table className="v3-table">
            <thead>
              <tr>
                <th>学生姓名</th>
                <th>学生邮箱</th>
                <th>实习岗位</th>
                <th>当前状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.studentName || "星光同学"}</strong></td>
                  <td>{a.studentEmail}</td>
                  <td>{a.jobTitle}</td>
                  <td>
                    {a.status === "completed" ? (
                      <span className="v3-badge v3-badge-official">✦ 已完结并授予官方画像</span>
                    ) : a.status === "accepted" ? (
                      <span className="v3-badge v3-badge-neutral">实习进行中</span>
                    ) : (
                      <span className="v3-badge v3-badge-warn">已发送投递邮件</span>
                    )}
                  </td>
                  <td>
                    {a.status === "completed" ? (
                      <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => openCompleteModal(a)}>
                        更新认证评语
                      </button>
                    ) : (
                      <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => openCompleteModal(a)}>
                        实习结束 · 授予官方标识
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: "13px", color: "#738b94" }}>暂无实习投递登记记录。学生点击投递登记或你在上方输入录用学生邮箱后将在此显示。</p>
      )}

      <Dialog
        open={Boolean(certTarget)}
        title="确认实习结束并授予官方认证画像"
        description={certTarget ? `将为 ${certTarget.studentName}（${certTarget.studentEmail}）点亮「✦ 星光计划官方认证」五要素实习画像` : ""}
        onClose={() => setCertTarget(null)}
        footer={
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setCertTarget(null)}>取消</button>
            <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={confirmComplete}>
              {busy ? "正在签发…" : "确认完结并赋予星光计划官方标识"}
            </button>
          </div>
        }
      >
        <div style={{ display: "grid", gap: "12px" }}>
          <label className="v3-field"><span>担任角色 *</span><input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} /></label>
          <label className="v3-field"><span>实习项目简介 *</span><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <label className="v3-field"><span>最终效果 / 结项评价 *</span><textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} /></label>
          <label className="v3-field"><span>相关成果或岗位链接（选填）</span><input value={evidenceUrl} onChange={(e) => setEvidenceUrl(e.target.value)} placeholder="https://..." /></label>
        </div>
      </Dialog>
    </section>
  );
}

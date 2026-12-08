"use client";

import { useCallback, useEffect, useState } from "react";
import { Dialog, SidePanel } from "../components/ui";
import { scopedFetch } from "../../lib/campus/client";

type RecordItem = {
  id: string;
  ownerId?: string;
  kind: string;
  payload: Record<string, unknown>;
  version: number;
  updatedAt: string;
};

type StaffStudent = {
  id: string;
  name: string;
  loginEmail: string;
  contactEmail: string;
  avatarUrl: string;
  isStarPartner: boolean;
  starPartnerNote: string;
  school: string;
  major: string;
  grade: string;
  headline: string;
  skills: string[];
  certifiedCount: number;
  portraits: {
    id: string;
    sourceType: string;
    category: string;
    title: string;
    role: string;
    description: string;
    output: string;
    evidenceUrl: string;
    badgeLabel: string;
    certified: boolean;
  }[];
};

type InternshipApp = {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  studentEmail: string;
  studentName: string;
  roleTitle: string;
  status: string;
};

export default function OperationsAndPortraitPanel({
  records,
  onReloadAdmin,
  onEditOfficialRecord,
  flash,
}: {
  records: RecordItem[];
  onReloadAdmin: () => void;
  onEditOfficialRecord: (rec: RecordItem) => void;
  flash: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"publications" | "students" | "internships">("publications");

  // Sub-panel A: Publications management (sort, feature, delete)
  const [kindFilter, setKindFilter] = useState<"all" | "content" | "job" | "activity">("all");
  const [pubQuery, setPubQuery] = useState("");
  const [rankInputs, setRankInputs] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<RecordItem | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [busy, setBusy] = useState(false);

  // Sub-panel B: Students, Star Partner badge & Official 5-field Portrait granting
  const [students, setStudents] = useState<StaffStudent[]>([]);
  const [stuQuery, setStuQuery] = useState("");
  const [starOnly, setStarOnly] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StaffStudent | null>(null);
  const [portraitModalOpen, setPortraitModalOpen] = useState(false);
  const [pTitle, setPTitle] = useState("");
  const [pRole, setPRole] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pOutput, setPOutput] = useState("");
  const [pLink, setPLink] = useState("");
  const [pCategory, setPCategory] = useState("官方共创");

  // Sub-panel C: Internships
  const [internApps, setInternApps] = useState<InternshipApp[]>([]);

  const loadStudents = useCallback(() => {
    const params = new URLSearchParams();
    if (stuQuery.trim()) params.set("q", stuQuery.trim());
    if (starOnly) params.set("starPartnerOnly", "1");
    scopedFetch(`/api/talent?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.students) {
          setStudents(d.students);
          setSelectedStudent((curr) => (curr ? d.students.find((s: StaffStudent) => s.id === curr.id) || null : null));
        }
      })
      .catch(() => {});
  }, [stuQuery, starOnly]);

  const loadInternships = useCallback(() => {
    scopedFetch("/api/internships?scope=staff", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.applications && setInternApps(d.applications))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (subTab === "students") loadStudents();
    if (subTab === "internships") loadInternships();
  }, [subTab, loadStudents, loadInternships]);

  const managedRecords = records
    .filter((r) => ["content", "job", "activity"].includes(r.kind))
    .filter((r) => kindFilter === "all" || r.kind === kindFilter)
    .filter((r) => {
      if (!pubQuery.trim()) return true;
      const p = r.payload;
      return `${p.title || ""}${p.company || ""}${p.publisher || ""}${p.category || ""}${p.jobCategory || ""}`.toLowerCase().includes(pubQuery.trim().toLowerCase());
    })
    .sort((a, b) => {
      const ra = Number(a.payload.sortOrder) > 0 ? Number(a.payload.sortOrder) : 999999;
      const rb = Number(b.payload.sortOrder) > 0 ? Number(b.payload.sortOrder) : 999999;
      return ra - rb || String(b.updatedAt).localeCompare(String(a.updatedAt));
    });

  const updateRankOrFeatured = async (rec: RecordItem, nextRank?: number | string, nextFeatured?: boolean) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "configure",
          id: rec.id,
          version: rec.version,
          sortOrder: nextRank ?? rec.payload.sortOrder,
          featured: nextFeatured ?? Boolean(rec.payload.featured),
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "排序更新失败");
      onReloadAdmin();
      flash("展示排序与推荐状态已更新");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteRecord = async () => {
    if (!deleteTarget || !deleteReason.trim()) return flash("请填写下架删除原因以记录审计");
    setBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id, reason: deleteReason.trim(), version: deleteTarget.version }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "删除失败");
      setDeleteTarget(null);
      setDeleteReason("");
      onReloadAdmin();
      flash("该条目已从公开目录移除并写入操作日志");
    } finally {
      setBusy(false);
    }
  };

  const toggleStarPartner = async (stu: StaffStudent) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "grant-star-partner",
          studentId: stu.id,
          isStarPartner: !stu.isStarPartner,
          starPartnerNote: !stu.isStarPartner ? "星光计划核心伙伴官方授予" : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "星光伙伴状态更新失败");
      loadStudents();
      flash(!stu.isStarPartner ? `已为 ${stu.name} 点亮「✦ 星光伙伴」官方标识！` : `已撤销 ${stu.name} 的星光伙伴标识`);
    } finally {
      setBusy(false);
    }
  };

  const submitOfficialPortrait = async () => {
    if (!selectedStudent) return;
    if (!pTitle.trim() || !pRole.trim() || !pDesc.trim() || !pOutput.trim()) {
      return flash("请完整填写项目名称、担任角色、项目简介与最终效果");
    }
    setBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "add-student-portrait",
          studentId: selectedStudent.id,
          category: pCategory,
          title: pTitle.trim(),
          role: pRole.trim(),
          description: pDesc.trim(),
          output: pOutput.trim(),
          evidenceUrl: pLink.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "添加官方画像失败");
      setPortraitModalOpen(false);
      setPTitle("");
      setPRole("");
      setPDesc("");
      setPOutput("");
      setPLink("");
      loadStudents();
      flash(`已为 ${selectedStudent.name} 签发「✦ 星光计划官方认证」项目画像！`);
    } finally {
      setBusy(false);
    }
  };

  const removePortrait = async (portraitId: string) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete-student-portrait", portraitId }),
      });
      if (res.ok) {
        loadStudents();
        flash("该条项目画像已移除");
      }
    } finally {
      setBusy(false);
    }
  };

  const completeInternByStaff = async (app: InternshipApp) => {
    setBusy(true);
    try {
      const res = await scopedFetch("/api/internships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "complete-internship",
          applicationId: app.id,
          roleTitle: app.roleTitle || app.jobTitle,
          outcome: "顺利完成企业实习并通过平台官方结项核验",
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error || "认证失败");
      loadInternships();
      flash(`已为 ${app.studentName} 授予「✦ 星光计划官方认证」实习画像！`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <div className="v3-pill-row" style={{ background: "#fff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #d7e2e5" }}>
        <button type="button" className={`v3-btn ${subTab === "publications" ? "v3-btn-primary" : "v3-btn-secondary"}`} onClick={() => setSubTab("publications")}>
          A. 内容 / 实习 / 活动排序与删除（{records.filter((r) => ["content", "job", "activity"].includes(r.kind)).length}）
        </button>
        <button type="button" className={`v3-btn ${subTab === "students" ? "v3-btn-primary" : "v3-btn-secondary"}`} onClick={() => setSubTab("students")}>
          B. 查看学生 · 赋予「星光伙伴」与官方画像
        </button>
        <button type="button" className={`v3-btn ${subTab === "internships" ? "v3-btn-primary" : "v3-btn-secondary"}`} onClick={() => setSubTab("internships")}>
          C. 全站企业实习结项认证核发
        </button>
      </div>

      {subTab === "publications" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>全站公开目录排序、置顶与下架管理</h3>
              <p>各栏目独立从 1 开始连续排名，数字越小展示越靠前；点击“置顶”直接排至第 1 位，其余顺延。</p>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            <input
              value={pubQuery}
              onChange={(e) => setPubQuery(e.target.value)}
              placeholder="搜索标题、发布企业或类别…"
              style={{ flex: 1, minWidth: "220px", height: "36px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9" }}
            />
            {([
              ["all", "全部条目"],
              ["content", "成长内容"],
              ["job", "企业实习"],
              ["activity", "训练营 / 共创营"],
            ] as const).map(([k, label]) => (
              <button key={k} type="button" className={`v3-pill ${kindFilter === k ? "is-active" : ""}`} onClick={() => setKindFilter(k)}>
                {label}
              </button>
            ))}
          </div>

          <div className="v3-table-wrap">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>排序名次</th>
                  <th>板块</th>
                  <th>标题</th>
                  <th>发布方</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {managedRecords.map((r) => {
                  const isOfficial = String(r.ownerId || "").startsWith("ja:");
                  const rankVal = rankInputs[r.id] ?? String(r.payload.sortOrder || "");
                  return (
                    <tr key={r.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <input
                            type="number"
                            min={1}
                            value={rankVal}
                            onChange={(e) => setRankInputs((curr) => ({ ...curr, [r.id]: e.target.value }))}
                            style={{ width: "62px", height: "30px", padding: "0 6px", borderRadius: "4px", border: "1px solid #c6d5d9" }}
                          />
                          <button
                            type="button"
                            className="v3-btn v3-btn-secondary v3-btn-sm"
                            style={{ height: "30px", padding: "0 8px" }}
                            disabled={busy || r.payload.reviewStatus !== "approved"}
                            onClick={() => updateRankOrFeatured(r, rankVal || 1)}
                          >
                            调序
                          </button>
                          <button
                            type="button"
                            className="v3-btn v3-btn-teal-outline v3-btn-sm"
                            style={{ height: "30px", padding: "0 8px" }}
                            disabled={busy || r.payload.reviewStatus !== "approved"}
                            onClick={() => updateRankOrFeatured(r, 1, true)}
                          >
                            置顶
                          </button>
                        </div>
                      </td>
                      <td>
                        <span className="v3-badge v3-badge-neutral">
                          {r.kind === "job" ? "企业实习" : r.kind === "activity" ? "活动" : "内容"}
                        </span>
                      </td>
                      <td><strong>{String(r.payload.title || "未命名")}</strong></td>
                      <td>{String(r.payload.company || r.payload.publisher || (isOfficial ? "星光计划官方" : "合作企业"))}</td>
                      <td>
                        {r.payload.reviewStatus === "approved" ? (
                          <span className="v3-badge v3-badge-official">已上架</span>
                        ) : r.payload.reviewStatus === "pending" ? (
                          <span className="v3-badge v3-badge-warn">待审核</span>
                        ) : (
                          <span className="v3-badge v3-badge-neutral">{String(r.payload.status || r.payload.reviewStatus)}</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          {isOfficial && (r.kind === "content" || r.kind === "activity") && (
                            <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => onEditOfficialRecord(r)}>
                              重新编辑
                            </button>
                          )}
                          <button
                            type="button"
                            className="v3-btn v3-btn-danger v3-btn-sm"
                            onClick={() => {
                              setDeleteTarget(r);
                              setDeleteReason("");
                            }}
                          >
                            下架删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === "students" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>学生画像与「✦ 星光伙伴」官方身份授予中心</h3>
              <p>检索任意注册学生，为其点亮或撤销内部「✦ 星光伙伴」荣誉标识，或直接为其添加带「✦ 星光计划官方认证」的五要素项目画像。</p>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            <input
              value={stuQuery}
              onChange={(e) => setStuQuery(e.target.value)}
              placeholder="搜索学生姓名、注册邮箱、学校或专业…"
              style={{ flex: 1, minWidth: "240px", height: "36px", padding: "0 12px", borderRadius: "6px", border: "1px solid #c6d5d9" }}
            />
            <button type="button" className={`v3-pill ${starOnly ? "is-active" : ""}`} onClick={() => setStarOnly((v) => !v)}>
              ✦ 仅看已认证星光伙伴
            </button>
          </div>

          <div className="v3-table-wrap">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>学生姓名</th>
                  <th>注册/联系邮箱</th>
                  <th>学校 · 专业 · 年级</th>
                  <th>星光伙伴身份</th>
                  <th>项目画像数</th>
                  <th>管理操作</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.contactEmail || s.loginEmail}</td>
                    <td>{[s.school || "未填学校", s.major, s.grade].filter(Boolean).join(" · ")}</td>
                    <td>
                      {s.isStarPartner ? (
                        <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>
                      ) : (
                        <span style={{ color: "#738b94", fontSize: "12px" }}>普通学生</span>
                      )}
                    </td>
                    <td>
                      共 {s.portraits.length} 条（官方认证 {s.certifiedCount} 条）
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className={`v3-btn v3-btn-sm ${s.isStarPartner ? "v3-btn-secondary" : "v3-btn-teal-outline"}`}
                          disabled={busy}
                          onClick={() => toggleStarPartner(s)}
                        >
                          {s.isStarPartner ? "撤销星光伙伴" : "✦ 赋予星光伙伴"}
                        </button>
                        <button
                          type="button"
                          className="v3-btn v3-btn-primary v3-btn-sm"
                          onClick={() => {
                            setSelectedStudent(s);
                            setPortraitModalOpen(true);
                          }}
                        >
                          ＋ 添加官方画像
                        </button>
                        <button type="button" className="v3-btn v3-btn-secondary v3-btn-sm" onClick={() => setSelectedStudent(s)}>
                          查看详情
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === "internships" && (
        <section className="v3-surface-card">
          <div className="v3-card-head">
            <div>
              <h3>全平台实习登记与结项官方认证（{internApps.length}）</h3>
              <p>企业或审核团队在此确认学生完成实习后，系统自动为该学生写入带「✦ 星光计划官方认证」的企业实习五要素画像。</p>
            </div>
          </div>

          <div className="v3-table-wrap">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>学生</th>
                  <th>学生邮箱</th>
                  <th>企业与实习岗位</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {internApps.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.studentName || "星光同学"}</strong></td>
                    <td>{a.studentEmail}</td>
                    <td>{a.companyName} · {a.jobTitle}</td>
                    <td>
                      {a.status === "completed" ? (
                        <span className="v3-badge v3-badge-official">✦ 已完结并授予官方画像</span>
                      ) : (
                        <span className="v3-badge v3-badge-warn">待结项认证</span>
                      )}
                    </td>
                    <td>
                      {a.status !== "completed" && (
                        <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" disabled={busy} onClick={() => completeInternByStaff(a)}>
                          确认完成 · 授予官方标识
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!internApps.length && (
                  <tr><td colSpan={5} style={{ textAlign: "center", color: "#738b94", padding: "24px" }}>暂无实习投递登记记录</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteTarget)}
        title="确认下架并删除内容"
        description={deleteTarget ? `将从官网与各端目录移除「${String(deleteTarget.payload.title || "该条目")}」，并通知发布方。` : ""}
        onClose={() => setDeleteTarget(null)}
        footer={
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setDeleteTarget(null)}>取消</button>
            <button type="button" className="v3-btn v3-btn-danger" disabled={busy} onClick={confirmDeleteRecord}>
              确认下架删除
            </button>
          </div>
        }
      >
        <label className="v3-field">
          <span>删除原因（必填，将记录至安全审计日志并通知企业）*</span>
          <textarea rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="请填写下架或违规清理原因…" />
        </label>
      </Dialog>

      {/* Student Detail Drawer */}
      <SidePanel
        open={Boolean(selectedStudent) && !portraitModalOpen}
        title={selectedStudent ? `${selectedStudent.name} · 学生履历与画像管理` : ""}
        description={selectedStudent ? `${selectedStudent.contactEmail} · ${[selectedStudent.school, selectedStudent.major, selectedStudent.grade].filter(Boolean).join(" · ")}` : ""}
        onClose={() => setSelectedStudent(null)}
        footer={
          selectedStudent ? (
            <div style={{ display: "flex", gap: "8px" }}>
              <button type="button" className="v3-btn v3-btn-teal-outline" onClick={() => toggleStarPartner(selectedStudent)}>
                {selectedStudent.isStarPartner ? "撤销星光伙伴" : "✦ 赋予星光伙伴"}
              </button>
              <button type="button" className="v3-btn v3-btn-primary" onClick={() => setPortraitModalOpen(true)}>
                ＋ 为该生添加官方画像
              </button>
            </div>
          ) : null
        }
      >
        {selectedStudent && (
          <div style={{ display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {selectedStudent.isStarPartner && <span className="v3-badge v3-badge-star-partner">✦ 星光伙伴</span>}
              {selectedStudent.skills.map((sk) => <span key={sk} className="v3-badge v3-badge-neutral">{sk}</span>)}
            </div>
            <h4 style={{ margin: "6px 0 0", fontSize: "15px" }}>现有项目画像（{selectedStudent.portraits.length}）</h4>
            {selectedStudent.portraits.map((p) => (
              <article key={p.id} className={`v3-portrait-card ${p.certified ? "is-certified" : ""}`}>
                <div className="v3-portrait-top">
                  <div>
                    {p.certified ? <span className="v3-badge v3-badge-official">✦ {p.badgeLabel || "星光计划官方认证"}</span> : <span className="v3-badge v3-badge-neutral">{p.category}</span>}
                    <strong style={{ marginLeft: "8px" }}>{p.title}</strong>
                  </div>
                  <button type="button" className="v3-link-btn" style={{ color: "#f65f4e" }} onClick={() => removePortrait(p.id)}>移除</button>
                </div>
                <dl className="v3-portrait-grid5">
                  <div><dt>担任角色</dt><dd>{p.role}</dd></div>
                  <div><dt>相关链接</dt><dd>{p.evidenceUrl || "—"}</dd></div>
                  <div className="is-full"><dt>项目简介</dt><dd>{p.description}</dd></div>
                  <div className="is-full"><dt>最终效果</dt><dd>{p.output}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </SidePanel>

      {/* Add Official Portrait Modal */}
      <Dialog
        open={portraitModalOpen && Boolean(selectedStudent)}
        title={selectedStudent ? `为 ${selectedStudent.name} 签发官方认证画像` : "添加官方画像"}
        description="保存后将直接点亮「✦ 星光计划官方认证」标识，展示于该生的个人主页、限时分享链接与企业人才库。"
        onClose={() => setPortraitModalOpen(false)}
        footer={
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="v3-btn v3-btn-secondary" onClick={() => setPortraitModalOpen(false)}>取消</button>
            <button type="button" className="v3-btn v3-btn-primary" disabled={busy} onClick={submitOfficialPortrait}>
              {busy ? "正在签发…" : "确认签发官方认证画像"}
            </button>
          </div>
        }
      >
        <div style={{ display: "grid", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: "10px" }}>
            <label className="v3-field"><span>1. 项目名称 *</span><input value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="如：星光计划 2026 数字化商业共创营" /></label>
            <label className="v3-field">
              <span>画像类型</span>
              <select value={pCategory} onChange={(e) => setPCategory(e.target.value)}>
                <option>官方共创</option>
                <option>训练营结营</option>
                <option>共创营优秀课题</option>
                <option>星光伙伴专项</option>
                <option>企业实习认证</option>
              </select>
            </label>
          </div>
          <label className="v3-field"><span>2. 担任角色 *</span><input value={pRole} onChange={(e) => setPRole(e.target.value)} placeholder="如：星光伙伴核心主创 / 共创营最佳小组队长" /></label>
          <label className="v3-field"><span>3. 项目简介 *</span><textarea rows={3} value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="描述参与的任务内容与核心职责…" /></label>
          <label className="v3-field"><span>4. 最终效果 *</span><textarea rows={2} value={pOutput} onChange={(e) => setPOutput(e.target.value)} placeholder="描述结营产出、路演成绩或实际业务效果…" /></label>
          <label className="v3-field"><span>5. 相关链接（选填）</span><input value={pLink} onChange={(e) => setPLink(e.target.value)} placeholder="https://..." /></label>
        </div>
      </Dialog>
    </div>
  );
}

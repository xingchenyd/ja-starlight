"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./ui";
import type { Job } from "../data";
import { buildApplicationMailBody, buildApplicationMailSubject } from "../../lib/services/student-share";
import { trackAnalyticsEvent } from "./AnalyticsBeacon";

type StudentApplyContext = {
  signedIn: boolean;
  name?: string;
  school?: string;
  major?: string;
  grade?: string;
  skills?: string;
  headline?: string;
  bio?: string;
  awards?: string;
  resumeKey?: string;
  resumeName?: string;
  isStarPartner?: boolean;
};

export default function SmartEmailApplyModal({
  job,
  open,
  onClose,
  studentContext,
  onFlash,
}: {
  job: Job | null;
  open: boolean;
  onClose: () => void;
  studentContext?: StudentApplyContext;
  onFlash?: (msg: string) => void;
}) {
  const [shareUrl, setShareUrl] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [generating, setGenerating] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markedApplied, setMarkedApplied] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [notice, setNotice] = useState("");

  const notify = (msg: string) => {
    setNotice(msg);
    onFlash?.(msg);
  };

  useEffect(() => {
    if (!open || !job) return;
    let active = true;
    trackAnalyticsEvent("apply_click", "job", job.id);
    const subj = buildApplicationMailSubject(job.title, studentContext);

    if (studentContext && !studentContext.signedIn) {
      const placeholderLink = `${window.location.origin}/auth/student（登录后可自动附上个人限时画像链接）`;
      Promise.resolve().then(() => {
        if (!active) return;
        setNotice("");
        setMarkedApplied(false);
        setSubject(subj);
        setShareUrl("");
        setBodyText(buildApplicationMailBody(job.title, placeholderLink, studentContext));
      });
      return () => { active = false; };
    }

    fetch("/api/student/share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ days }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        setNotice("");
        setMarkedApplied(false);
        setSubject(subj);
        const url = data?.url || data?.shareUrl || `${window.location.origin}/workspace/student/profile`;
        setShareUrl(data?.url || data?.shareUrl || "");
        setBodyText(buildApplicationMailBody(job.title, url, studentContext));
        setGenerating(false);
      })
      .catch(() => {
        if (!active) return;
        setSubject(subj);
        setBodyText(buildApplicationMailBody(job.title, `${window.location.origin}/workspace/student/profile`, studentContext));
        setGenerating(false);
      });
    return () => { active = false; };
  }, [open, job, days, studentContext]);

  if (!job) return null;

  const hrEmail = job.contactEmail || "ruthyanghao@hotmail.com";

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(`已复制${label}`);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? "" : curr)), 2400);
    } catch {
      notify("浏览器未授予剪贴板权限，请手动选中文本复制");
    }
  };

  const fullClipboardPackage = `收件人：${hrEmail}\n邮件主题：${subject}\n\n${bodyText}`;

  const launchMailProvider = async (provider: "gmail" | "outlook" | "qq" | "163" | "126" | "mailto") => {
    await navigator.clipboard.writeText(fullClipboardPackage).catch(() => {});
    if (provider === "gmail") {
      const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(hrEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
      window.open(url, "_blank", "noopener,noreferrer");
      notify("已在新窗口打开 Gmail 并预填收件人、主题与在线简历/画像链接，请添加 PDF 简历附件后发送。");
      return;
    }
    if (provider === "outlook") {
      const url = `https://outlook.live.com/mail/0/deeplink/compose?to=${encodeURIComponent(hrEmail)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
      window.open(url, "_blank", "noopener,noreferrer");
      notify("已打开 Outlook 网页写信页并自动预填内容，请附上 PDF 简历后发送。");
      return;
    }
    if (provider === "qq") {
      window.open("https://mail.qq.com/", "_blank", "noopener,noreferrer");
      notify("已自动复制完整投递邮件（含 HR 邮箱、标题与限时画像链接）并打开 QQ 邮箱，点击“写信”粘贴并上传 PDF 简历即可！");
      return;
    }
    if (provider === "163" || provider === "126") {
      window.open(provider === "163" ? "https://mail.163.com/" : "https://mail.126.com/", "_blank", "noopener,noreferrer");
      notify(`已自动复制完整投递邮件并打开网易 ${provider} 邮箱，点击“写信”粘贴并附上 PDF 简历即可！`);
      return;
    }
    window.location.href = `mailto:${encodeURIComponent(hrEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
    notify("已唤起系统默认邮件客户端，请附上 PDF 简历后发送。");
  };

  const markAsApplied = async () => {
    setMarking(true);
    try {
      const res = await fetch("/api/internships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "student-mark-applied", jobId: job.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "请先使用学生账号登录后登记投递记录");
        return;
      }
      setMarkedApplied(true);
      notify("已登记实习投递记录！企业确认并结束实习后，将自动为你点亮「星光计划官方认证」实习画像。");
    } finally {
      setMarking(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={`投递实习：${job.title}`}
      description={`${job.company} · 已为你自动整合平台在线简历摘要与限时公开项目画像链接`}
      onClose={onClose}
      footer={
        <div className="v3-apply-footer">
          <button
            type="button"
            className={`v3-btn ${markedApplied ? "v3-btn-secondary" : "v3-btn-teal-outline"}`}
            disabled={marking || markedApplied}
            onClick={markAsApplied}
          >
            {markedApplied ? "✓ 已在平台登记投递（便于后续获得官方实习认证）" : marking ? "正在登记…" : "我已发送邮件，登记投递记录"}
          </button>
          <button type="button" className="v3-btn v3-btn-secondary" onClick={onClose}>
            完成关闭
          </button>
        </div>
      }
    >
      <div className="v3-smart-apply">
        {notice && <div className="v3-apply-banner" role="status">{notice}</div>}

        <div className="v3-apply-row">
          <div>
            <small>HR 接收邮箱</small>
            <strong>{hrEmail}</strong>
          </div>
          <button
            type="button"
            className="v3-btn v3-btn-secondary v3-btn-sm"
            onClick={() => copyText("email", hrEmail, " HR 邮箱")}
          >
            {copiedKey === "email" ? "✓ 已复制" : "复制邮箱"}
          </button>
        </div>

        <div className="v3-apply-share-bar">
          <div>
            <small>随信附带限时画像链接</small>
            <span>{generating ? "正在生成专属限时画像链接…" : shareUrl || "登录后自动生成专属限时画像链接"}</span>
          </div>
          <div className="v3-day-pills">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={days === d ? "is-active" : ""}
                onClick={() => setDays(d)}
              >
                {d}天有效
              </button>
            ))}
          </div>
        </div>

        <div className="v3-field">
          <div className="v3-field-head">
            <label htmlFor="smart-apply-subject">邮件主题（可微调）</label>
            <button type="button" className="v3-link-btn" onClick={() => copyText("subject", subject, "邮件主题")}>
              {copiedKey === "subject" ? "✓ 已复制主题" : "复制主题"}
            </button>
          </div>
          <input id="smart-apply-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        <div className="v3-field">
          <div className="v3-field-head">
            <label htmlFor="smart-apply-body">投递正文（已自动带入在线简历与限时画像链接）</label>
            <button type="button" className="v3-link-btn" onClick={() => copyText("body", bodyText, "投递正文")}>
              {copiedKey === "body" ? "✓ 已复制正文" : "复制正文"}
            </button>
          </div>
          <textarea id="smart-apply-body" rows={7} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
        </div>

        <div className="v3-apply-quick-actions">
          <button
            type="button"
            className="v3-btn v3-btn-primary"
            onClick={() => copyText("all", fullClipboardPackage, "完整投递信息（邮箱 + 标题 + 在线简历 + 限时链接）")}
          >
            {copiedKey === "all" ? "✓ 已一键复制全部内容" : "一键复制完整投递包（推荐）"}
          </button>
          {studentContext?.resumeKey && (
            <a
              className="v3-btn v3-btn-secondary"
              href={`/api/files?key=${encodeURIComponent(studentContext.resumeKey)}`}
              download={studentContext.resumeName || "个人简历.pdf"}
              target="_blank"
              rel="noreferrer"
            >
              下载我的 PDF 简历（便于添加邮件附件）
            </a>
          )}
        </div>

        <div className="v3-webmail-launcher">
          <small>选择你的常用邮箱直接前往发送（点击后自动复制投递内容并跳转）</small>
          <div className="v3-webmail-grid">
            <button type="button" onClick={() => launchMailProvider("qq")}>
              <b>QQ 邮箱</b>
              <span>网页版直达</span>
            </button>
            <button type="button" onClick={() => launchMailProvider("163")}>
              <b>网易 163 邮箱</b>
              <span>网页版直达</span>
            </button>
            <button type="button" onClick={() => launchMailProvider("126")}>
              <b>网易 126 邮箱</b>
              <span>网页版直达</span>
            </button>
            <button type="button" onClick={() => launchMailProvider("gmail")}>
              <b>Gmail</b>
              <span>自动预填全文</span>
            </button>
            <button type="button" onClick={() => launchMailProvider("outlook")}>
              <b>Outlook</b>
              <span>自动预填全文</span>
            </button>
            <button type="button" onClick={() => launchMailProvider("mailto")}>
              <b>系统默认邮箱</b>
              <span>本地客户端唤起</span>
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

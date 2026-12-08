/* eslint-disable @next/next/no-img-element, jsx-a11y/media-has-caption */
"use client";

import { useState } from "react";
import type { RichBlock } from "../data";
import PublicRichContent from "./PublicRichContent";

type UploadResult = {
  url: string | null;
  key: string;
  name: string;
  type: string;
  size?: number;
};

const BLOCK_LABELS: Record<RichBlock["type"], string> = {
  heading: "章节标题 (H2)",
  text: "正文段落",
  quote: "重点引言 / 金句框",
  image: "单张高清插图",
  gallery: "多图并排画廊",
  video: "内嵌视频",
  agenda: "活动议程 / 时间表",
  card: "高亮提示卡片",
  attachment: "可下载资料附件",
};

function createEmptyBlock(type: RichBlock["type"]): RichBlock {
  return {
    id: crypto.randomUUID(),
    type,
    title:
      type === "heading"
        ? ""
        : type === "agenda"
          ? "活动核心日程"
          : type === "card"
            ? "重要提示"
            : type === "attachment"
              ? "资料附件"
              : "",
    text:
      type === "agenda"
        ? "09:00 - 09:30 签到与破冰｜09:30 - 11:30 主题共创工作坊｜14:00 - 16:30 团队路演与导师点评"
        : "",
    items: type === "gallery" ? [] : undefined,
  };
}

export function estimateReadingTime(blocks: RichBlock[]): string {
  const chars = blocks.reduce((sum, b) => sum + String(b.title || "").length + String(b.text || "").length, 0);
  const mins = Math.max(2, Math.ceil(chars / 380));
  return `预计 ${mins} 分钟阅读`;
}

export default function WeChatArticleEditor({
  title,
  summary,
  cover,
  publisher = "星光计划",
  category = "深度内容",
  dateText,
  placeText,
  blocks,
  onChange,
  upload,
  showLivePreview = true,
}: {
  title?: string;
  summary?: string;
  cover?: string;
  publisher?: string;
  category?: string;
  dateText?: string;
  placeText?: string;
  blocks: RichBlock[];
  onChange: (next: RichBlock[]) => void;
  upload: (file: File, purpose?: string) => Promise<UploadResult | null>;
  showLivePreview?: boolean;
}) {
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("mobile");
  const [uploading, setUploading] = useState(false);
  const [insertAfterIndex, setInsertAfterIndex] = useState<number | null>(null);

  const patchBlock = (id: string, patch: Partial<RichBlock>) => {
    onChange(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const insertBlock = (type: RichBlock["type"], afterIdx?: number | null) => {
    const nb = createEmptyBlock(type);
    if (afterIdx === undefined || afterIdx === null || afterIdx < 0 || afterIdx >= blocks.length) {
      onChange([...blocks, nb]);
    } else {
      const next = [...blocks];
      next.splice(afterIdx + 1, 0, nb);
      onChange(next);
    }
    setInsertAfterIndex(null);
  };

  const duplicateBlock = (index: number) => {
    const src = blocks[index];
    if (!src) return;
    const copy: RichBlock = { ...src, id: crypto.randomUUID(), items: src.items ? [...src.items] : undefined };
    const next = [...blocks];
    next.splice(index + 1, 0, copy);
    onChange(next);
  };

  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const removeBlock = (id: string) => {
    onChange(blocks.filter((b) => b.id !== id));
  };

  const handleUploadMedia = async (files: FileList | null, type: "image" | "gallery" | "video" | "attachment", afterIdx?: number | null) => {
    if (!files || !files.length) return;
    setUploading(true);
    try {
      if (type === "gallery" && files.length >= 1) {
        const urls: string[] = [];
        for (const f of Array.from(files).slice(0, 9)) {
          const res = await upload(f, "media");
          if (res?.url) urls.push(res.url);
        }
        if (urls.length) {
          const nb: RichBlock = { id: crypto.randomUUID(), type: "gallery", title: "现场图集", items: urls };
          const next = [...blocks];
          if (afterIdx !== undefined && afterIdx !== null && afterIdx >= 0) next.splice(afterIdx + 1, 0, nb);
          else next.push(nb);
          onChange(next);
        }
        return;
      }
      const file = files[0];
      const res = await upload(file, "media");
      if (!res?.url) return;
      const nb: RichBlock = {
        id: crypto.randomUUID(),
        type: type === "gallery" ? "image" : type,
        url: res.url,
        title: file.name.replace(/\.[^.]+$/, ""),
        caption: "",
      };
      const next = [...blocks];
      if (afterIdx !== undefined && afterIdx !== null && afterIdx >= 0) next.splice(afterIdx + 1, 0, nb);
      else next.push(nb);
      onChange(next);
    } finally {
      setUploading(false);
      setInsertAfterIndex(null);
    }
  };

  const appendSnippet = (block: RichBlock, prefix: string) => {
    const current = String(block.text || "");
    const sep = current && !current.endsWith("\n") ? "\n" : "";
    patchBlock(block.id, { text: `${current}${sep}${prefix}` });
  };

  return (
    <div className={`v3-wechat-studio ${showLivePreview ? "has-preview" : "single-col"}`}>
      <div className="v3-wechat-canvas">
        <div className="v3-wechat-toolbar" role="toolbar" aria-label="公众号图文排版工具栏">
          <div className="v3-toolbar-group">
            <span className="v3-toolbar-label">插入图文模块</span>
            <button type="button" onClick={() => insertBlock("heading")}>H2 标题</button>
            <button type="button" onClick={() => insertBlock("text")}>正文段落</button>
            <button type="button" onClick={() => insertBlock("quote")}>重点金句</button>
            <button type="button" onClick={() => insertBlock("card")}>高亮提示卡</button>
            <button type="button" onClick={() => insertBlock("agenda")}>活动议程</button>
            <label className="v3-toolbar-upload">
              <span>{uploading ? "上传中…" : "单图"}</span>
              <input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => handleUploadMedia(e.target.files, "image")} />
            </label>
            <label className="v3-toolbar-upload">
              <span>多图画廊</span>
              <input hidden type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => handleUploadMedia(e.target.files, "gallery")} />
            </label>
            <label className="v3-toolbar-upload">
              <span>视频</span>
              <input hidden type="file" accept="video/mp4,video/webm" disabled={uploading} onChange={(e) => handleUploadMedia(e.target.files, "video")} />
            </label>
            <label className="v3-toolbar-upload">
              <span>附件</span>
              <input hidden type="file" accept=".pdf,.docx,.pptx,.xlsx" disabled={uploading} onChange={(e) => handleUploadMedia(e.target.files, "attachment")} />
            </label>
          </div>
          <div className="v3-toolbar-stats">
            <span>共 {blocks.length} 个区块 · {estimateReadingTime(blocks)}</span>
          </div>
        </div>

        <div className="v3-wechat-blocks">
          {!blocks.length && (
            <div className="v3-wechat-empty">
              <h4>微信公众号级图文排版画布</h4>
              <p>点击上方工具栏插入章节标题、正文段落、高清插图、多图画廊或活动议程，右侧实时预览排版效果。</p>
              <div className="v3-empty-quick">
                <button type="button" className="v3-btn v3-btn-primary v3-btn-sm" onClick={() => onChange([createEmptyBlock("heading"), createEmptyBlock("text")])}>
                  一键初始化标准图文模板
                </button>
              </div>
            </div>
          )}

          {blocks.map((block, index) => (
            <div key={block.id} className="v3-wechat-block-wrap">
              <article className={`v3-wechat-block is-${block.type}`}>
                <header className="v3-wechat-block-head">
                  <span className="v3-block-badge">
                    <i>{String(index + 1).padStart(2, "0")}</i>
                    {BLOCK_LABELS[block.type] || "图文区块"}
                  </span>
                  <div className="v3-block-controls">
                    {block.type === "text" && (
                      <>
                        <button type="button" title="插入要点符号" onClick={() => appendSnippet(block, "• ")}>• 列表</button>
                        <button type="button" title="插入小节强调" onClick={() => appendSnippet(block, "【核心要点】")}>【要点】</button>
                      </>
                    )}
                    <button type="button" disabled={index === 0} onClick={() => moveBlock(index, -1)} aria-label="上移">↑</button>
                    <button type="button" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)} aria-label="下移">↓</button>
                    <button type="button" onClick={() => duplicateBlock(index)}>复制</button>
                    <button type="button" className="is-danger" onClick={() => removeBlock(block.id)}>删除</button>
                  </div>
                </header>

                {block.type === "heading" && (
                  <input
                    className="v3-input-heading"
                    value={block.title || ""}
                    onChange={(e) => patchBlock(block.id, { title: e.target.value })}
                    placeholder="输入章节小标题（如：一、项目背景与训练营亮点）"
                  />
                )}

                {(block.type === "text" || block.type === "quote") && (
                  <textarea
                    rows={block.type === "text" ? 5 : 3}
                    value={block.text || ""}
                    onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                    placeholder={block.type === "quote" ? "输入重点引言、导师寄语或关键提示语…" : "输入正文内容，支持换行分段与项目符号…"}
                  />
                )}

                {block.type === "card" && (
                  <div className="v3-block-pair">
                    <input
                      value={block.title || ""}
                      onChange={(e) => patchBlock(block.id, { title: e.target.value })}
                      placeholder="卡片标题（如：适合人群 / 报名须知 / 收获权益）"
                    />
                    <textarea
                      rows={3}
                      value={block.text || ""}
                      onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                      placeholder="卡片详细说明文字…"
                    />
                  </div>
                )}

                {block.type === "agenda" && (
                  <div className="v3-block-pair">
                    <input
                      value={block.title || ""}
                      onChange={(e) => patchBlock(block.id, { title: e.target.value })}
                      placeholder="议程模块标题（如：训练营日程安排）"
                    />
                    <textarea
                      rows={4}
                      value={(block.text || "").split("｜").join("\n")}
                      onChange={(e) =>
                        patchBlock(block.id, {
                          text: e.target.value
                            .split(/\r?\n/)
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .join("｜"),
                        })
                      }
                      placeholder="每行输入一个日程环节，例如：&#10;09:00 - 09:30 营员签到与分组破冰&#10;09:30 - 12:00 企业导师专题授课与案例拆解"
                    />
                  </div>
                )}

                {(block.type === "image" || block.type === "video" || block.type === "attachment") && (
                  <div className="v3-block-media">
                    {block.type === "image" && block.url && <img src={block.url} alt={block.caption || block.title || ""} className="v3-block-thumb" />}
                    {block.type === "video" && block.url && <video src={block.url} controls playsInline className="v3-block-thumb" />}
                    <div className="v3-block-pair">
                      <input
                        value={block.title || ""}
                        onChange={(e) => patchBlock(block.id, { title: e.target.value })}
                        placeholder={block.type === "attachment" ? "附件展示名称（如：训练营学员手册.pdf）" : "媒体标题"}
                      />
                      <input
                        value={block.url || ""}
                        onChange={(e) => patchBlock(block.id, { url: e.target.value })}
                        placeholder="媒体资源地址（可由工具栏上传自动填入，或粘贴 https 链接）"
                      />
                      {block.type !== "attachment" && (
                        <input
                          value={block.caption || ""}
                          onChange={(e) => patchBlock(block.id, { caption: e.target.value })}
                          placeholder="图注 / 视频下方说明文字（选填）"
                        />
                      )}
                    </div>
                  </div>
                )}

                {block.type === "gallery" && (
                  <div className="v3-block-gallery-edit">
                    <div className="v3-gallery-thumbs">
                      {(block.items || []).map((url, idx) => (
                        <div key={`${url}-${idx}`} className="v3-gallery-thumb-item">
                          <img src={url} alt="" />
                          <button
                            type="button"
                            onClick={() => patchBlock(block.id, { items: (block.items || []).filter((_, i) => i !== idx) })}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <label className="v3-gallery-add-tile">
                        <span>＋ 追加图片</span>
                        <input
                          hidden
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          onChange={async (e) => {
                            if (!e.target.files?.length) return;
                            setUploading(true);
                            try {
                              const added: string[] = [];
                              for (const f of Array.from(e.target.files).slice(0, 6)) {
                                const r = await upload(f, "media");
                                if (r?.url) added.push(r.url);
                              }
                              if (added.length) patchBlock(block.id, { items: [...(block.items || []), ...added] });
                            } finally {
                              setUploading(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                    <input
                      value={block.caption || ""}
                      onChange={(e) => patchBlock(block.id, { caption: e.target.value })}
                      placeholder="图集整体说明（选填）"
                    />
                  </div>
                )}
              </article>

              <div className="v3-inline-insert-bar">
                {insertAfterIndex === index ? (
                  <div className="v3-inline-insert-menu">
                    <span>在此处插入：</span>
                    <button type="button" onClick={() => insertBlock("heading", index)}>标题</button>
                    <button type="button" onClick={() => insertBlock("text", index)}>段落</button>
                    <button type="button" onClick={() => insertBlock("quote", index)}>金句</button>
                    <button type="button" onClick={() => insertBlock("card", index)}>卡片</button>
                    <button type="button" onClick={() => insertBlock("agenda", index)}>议程</button>
                    <label className="v3-inline-upload">
                      图片
                      <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleUploadMedia(e.target.files, "image", index)} />
                    </label>
                    <button type="button" className="is-cancel" onClick={() => setInsertAfterIndex(null)}>取消</button>
                  </div>
                ) : (
                  <button type="button" className="v3-inline-insert-trigger" onClick={() => setInsertAfterIndex(index)}>
                    ＋ 在下方插入图文区块
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showLivePreview && (
        <aside className="v3-wechat-preview-pane">
          <header className="v3-preview-pane-head">
            <div>
              <strong>公众号级实时排版预览</strong>
              <small>所见即所得</small>
            </div>
            <div className="v3-device-switch">
              <button type="button" className={previewDevice === "mobile" ? "is-active" : ""} onClick={() => setPreviewDevice("mobile")}>
                手机视图
              </button>
              <button type="button" className={previewDevice === "desktop" ? "is-active" : ""} onClick={() => setPreviewDevice("desktop")}>
                网页视图
              </button>
            </div>
          </header>

          <div className={`v3-preview-frame is-${previewDevice}`}>
            <article className="v3-wechat-article-view">
              {cover && <img src={cover} alt={title || "封面"} className="v3-wechat-cover" />}
              <div className="v3-wechat-article-inner">
                <span className="v3-wechat-cat">{category}</span>
                <h1>{title || "在此显示文章或活动主标题"}</h1>
                <div className="v3-wechat-byline">
                  <b>{publisher}</b>
                  <span>{dateText || new Date().toISOString().slice(0, 10)}</span>
                  {placeText && <span>· {placeText}</span>}
                </div>
                {summary && <div className="v3-wechat-summary">{summary}</div>}
                <PublicRichContent blocks={blocks} />
              </div>
            </article>
          </div>
        </aside>
      )}
    </div>
  );
}

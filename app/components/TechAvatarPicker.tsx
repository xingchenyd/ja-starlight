/* eslint-disable @next/next/no-img-element */
"use client";

import { ENTERPRISE_PRESET_AVATARS, STUDENT_PRESET_AVATARS, type PresetAvatar } from "../../lib/avatars";

export default function TechAvatarPicker({
  kind,
  value,
  onSelect,
  disabled = false,
  compact = false,
}: {
  kind: "student" | "enterprise";
  value?: string;
  onSelect: (url: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const presets: PresetAvatar[] = kind === "student" ? STUDENT_PRESET_AVATARS : ENTERPRISE_PRESET_AVATARS;

  return (
    <div className="v3-preset-avatar-picker" style={{ marginTop: compact ? "8px" : "12px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "8px",
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: "12px", fontWeight: 600, color: "#22404d" }}>
          {kind === "student" ? "选择内置科技感头像（免上传即选即用）" : "选择内置科技感企业徽标（免上传即选即用）"}
        </span>
        <span style={{ fontSize: "11px", color: "#5f7a84" }}>亦可随时上传自定义图片覆盖</span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: compact ? "repeat(4, minmax(0, 1fr))" : "repeat(auto-fill, minmax(84px, 1fr))",
          gap: "8px",
        }}
      >
        {presets.map((item) => {
          const active = value === item.url;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(item.url)}
              aria-pressed={active}
              title={`${item.label}（${item.tag}）`}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "5px",
                padding: "8px 6px",
                borderRadius: "10px",
                border: active ? "2px solid #00a0af" : "1px solid #d5e2e6",
                background: active ? "#eef9fa" : "#ffffff",
                boxShadow: active ? "0 4px 12px rgba(0, 160, 175, 0.16)" : "none",
                cursor: disabled ? "not-allowed" : "pointer",
                transition: "all 0.16s ease",
              }}
            >
              <img
                src={item.url}
                alt={item.label}
                style={{
                  width: "42px",
                  height: "42px",
                  borderRadius: kind === "student" ? "50%" : "10px",
                  objectFit: "cover",
                  display: "block",
                }}
              />
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: active ? 700 : 500,
                  color: active ? "#007a8c" : "#34525e",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                {active ? `✓ ${item.label}` : item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

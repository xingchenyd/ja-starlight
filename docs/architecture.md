# 系统架构与实现（V3 四端架构版）

本文对应星光计划 V3 **「暗调视频官网 + 学生端 + 企业端 + 专业审核端 + 最高权限技术端」** 代码与生产运行架构。功能概览见 [README](../README.md)，完整规格见 [Spec-Kit V3 规格文档](../specs/003-four-portal-overhaul/spec.md)，运维部署见 [自托管运维手册](self-hosting-runbook.md)。

## 运行拓扑

```mermaid
flowchart LR
  B["浏览器 · 官网与四大工作台"] -->|HTTPS| N["Nginx · TLS / star-plan.com"]
  N -->|127.0.0.1:3000| V["Node.js · Vinext App Router"]
  V --> A["页面与 app/api/* Route Handlers"]
  A --> L["四端权限边界与业务规则 · lib / db"]
  L --> D[("SQLite · app.sqlite")]
  L --> F["受控文件存储 · files/"]
  L --> M["邮件适配器 · 密码找回"]
```

- **前端与全栈框架**：React 19、TypeScript、Vinext/Vite、企业标准化设计系统（`app/design-system/tokens.css` + `app/enterprise-v3.css`，严格遵循 JA 2026 官方 16 色规范，`6px` 圆角、`36px` 标准控件高度）。
- **正式站自托管运行时**：`npm run build:node` 将 `cloudflare:workers` 绑定映射至 [`server/environment.mjs`](../server/environment.mjs)，由 [`server/start.mjs`](../server/start.mjs) 加载 `/etc/star-plan/runtime.json` 私有配置、SQLite 适配器 `server/sqlite.mjs` 与本地文件存储 `server/files.mjs`。

## 页面入口与四端职责

| 端 / 模块 | 路由 | 核心实现文件 |
|---|---|---|
| 官网首页与公开检索目录 | `/`、`/content`、`/opportunities`、`/activities` | `app/home-design/StudioHome.tsx`（暗调循环背景视频 `/media/hero-bg.mp4`）、`app/HomeSections.tsx`、`app/components/PublicHeader.tsx`（跨端持久登录头像菜单） |
| 学生端（邮箱登录） | `/auth/student` → `/workspace/student/[tab]` | `PlatformApp.tsx`、`OpportunityBrowser.tsx`、`SmartEmailApplyModal.tsx`（多邮箱智能投递）、`StudentProfile.tsx`（左右双栏在线简历 + 五要素项目画像 + 限时链接） |
| 企业端（邮箱登录） | `/auth/enterprise` → `/workspace/enterprise/[tab]` | `PlatformApp.tsx`、`WeChatArticleEditor.tsx`（公众号级双栏图文编辑器 V2）、`EnterpriseTalentPool.tsx`（学生人才库主动寻才）、`EnterpriseInternshipCertDesk.tsx`（实习完结官方认证） |
| 专业审核端（审核密钥） | `/review-login` → `/review-console/[tab]` | `ReviewLoginPanel.tsx`、`ReviewConsoleRoute.tsx`、`JAConsole.tsx (portalMode="review")`、`AnalyticsDashboardPanel.tsx`、`OperationsAndPortraitPanel.tsx` |
| 最高权限技术端（技术主密钥） | `/ja-login` → `/ja-console/[tab]` | `JALoginPanel.tsx`、`JAConsoleRoute.tsx`、`JAConsole.tsx (portalMode="tech")`（额外独享密钥签发吊销、模块在线开关、账号冻结与全量数据导出） |
| 限时公开画像页 | `/growth/share/[token]` | `PublicGrowthProfile.tsx`、`app/api/public/growth/[token]/route.ts`、`lib/services/student-share.ts` |
| 已下线历史入口 | `/campus`、`/operations/*` | 页面平滑重定向至对应新入口；`/api/campus*` 与 `/api/operations` 统一返回 `410 Gone` |

## 会话隔离与最高权限边界

1. **三套独立 HttpOnly 会话 Cookie**：
   - 学生 / 企业账号：`ja_account_session`
   - 专业审核端（`STARPLAN-REVIEW-<token>`）：`ja_review_session`
   - 最高权限技术端（`STARPLAN-TECH-<token>`，向下兼容正式站原 `STARPLAN-OWNER-...` 主密钥）：`ja_admin_session`
2. **跨端免重登往返官网**：`GET /api/auth/session?includeStaff=1` 同时识别上述会话并返回当前活跃端的头像 `avatarUrl`、名称、`isStarPartner` 标识及一键返回工作台链接 `portalUrl`。
3. **服务端硬性越权拦截**：`db/runtime.ts` 区分 `requireStaff(request)`（审核端与技术端共享的 5 大业务模块）与 `requireTechOwner(request)`（仅最高技术端可执行 `POST/DELETE /api/admin-auth/keys*`、`update-setting`、`set-user-status`、`force-revoke-organization`、`export-full-table` 及诚信黑名单写入；审核密钥调用一律返回 `401/403`）。

## 核心业务闭环

- **企业三类发布统一入审**：认证企业提交的 `job`（实习）、`content`（内容）、`activity`（活动）均进入 `reviewStatus: "pending"`，经专业审核端或技术端审核通过后方可进入 `/api/catalog` 公开展示；官方在审核端/技术端发布的内容与训练营/共创营直接 `approved` 上架并连续排位。
- **双通道实习登记与官方画像认证**：学生通过 `SmartEmailApplyModal` 向 HR 邮箱投递时可一键登记 `internship_applications`，企业或审核员亦可按注册邮箱关联录用学生；实习期满点击「完成实习」或活动结营点击「活动完结」，系统自动向 `student_experiences` 写入 `certified=1`、`badge_label='星光计划官方认证'` 的五要素项目画像。
- **认证企业人才库隐私保护**：`GET /api/talent` 仅向 `organizations.verification_status='approved'` 的认证企业（及后台审核/技术端）开放，返回开启 `discoverable=1` 的活跃学生在线简历、五要素公开画像与联系邮箱，绝不暴露私有 PDF 简历原件或手机号码。

## 核心数据表（SQLite）

- **账号与双级密钥**：`users`（含 `avatar_url`、`is_star_partner`、`star_partner_note`、`discoverable`）、`password_credentials`、`admin_credentials`（含 `credential_role` 区分 `owner` / `reviewer`）、`platform_owner`、`auth_sessions`
- **内容、实习、活动与企业资质**：`workspace_records`、`organizations`（含 `avatar_url`、`verification_status`）、`platform_settings`（模块在线开关）
- **报名、实习闭环与学生五要素画像**：`activity_registrations`、`internship_applications`、`student_experiences`（五要素 + `badge_label`）、`student_profile_shares`
- **数据看板埋点与治理审计**：`analytics_events`、`media_assets`、`notifications`、`content_likes`、`content_comments`、`audit_logs`

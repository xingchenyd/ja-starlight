# 实施与迁移计划（Spec-Kit Plan）

## 1. 数据层增量迁移（`db/runtime.ts`）
保留现有 SQLite / D1 兼容层与全部生产历史记录，执行幂等 `ALTER TABLE` 与新表初始化：
- `users`：新增 `avatar_url TEXT NOT NULL DEFAULT ''`、`is_star_partner INTEGER NOT NULL DEFAULT 0`、`star_partner_note TEXT NOT NULL DEFAULT ''`、`star_partner_at TEXT`、`discoverable INTEGER NOT NULL DEFAULT 1`。
- `organizations`：新增 `avatar_url TEXT NOT NULL DEFAULT ''`。
- `admin_credentials`：新增 `credential_role TEXT NOT NULL DEFAULT 'tech_owner'`（取值 `'tech_owner'` | `'reviewer'`）。`platform_owner` 唯一指向主技术负责人密钥；审核端密钥由技术负责人签发管理。
- `student_experiences`：新增 `badge_label TEXT NOT NULL DEFAULT ''`（如 `'星光计划官方认证'`），映射五要素：`title`（项目名称）、`description`（项目简介）、`role`（担任角色）、`output`（最终效果）、`evidence_url`（相关链接）。
- `internship_applications`：记录学生投递登记与企业关联（`id, job_id, job_title, company_name, enterprise_id, student_id, student_email, role_title, status, outcome_note, certified_at, created_at, updated_at`），完成时自动联动写入/更新 `student_experiences` 官方认证画像。
- `analytics_events`：记录真实浏览埋点（`id, event_type, target_type, target_id, visitor_hash, actor_role, path, created_at`），支撑审核端与技术端数据看板。
- `platform_settings`：键值表（`key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_by TEXT, updated_at TEXT`），存放技术端模块开关（默认 `enterprise_activity_enabled = "true"`）。

## 2. 接口层演进
- `/api/auth/session`：统一返回当前活跃会话（学生/企业账号、审核端、最高技术端），含 `avatarUrl`、`isStarPartner`、`portalUrl`，驱动官网右上角头像组件。
- `/api/admin-auth/login` & `/api/admin-auth/logout`：支持 `scope: "tech" | "review"`，校验密钥前缀与 `credential_role`，分别签发 `ja_admin_session` 与 `ja_review_session`。
- `/api/admin-auth/keys`：仅 `requireTechOwner` 可访问，用于签发 `STARPLAN-REVIEW-...` 密钥、查看状态及一键吊销。
- `/api/platform`：企业提交 `job`、`activity`、`content` 统一设为 `reviewStatus: "pending"`（保存草稿为 `"draft"`），经审核通过后设为 `"approved"`。
- `/api/talent`：向已认证企业、审核员及技术负责人开放学生人才库检索（学校、年级、专业、关键词、星光伙伴、官方认证筛选，返回在线简历、公开画像与联系邮箱）。
- `/api/internships`：学生一键登记已投递、企业/审核员按邮箱关联录用学生、点击“完成实习并授予官方认证画像”。
- `/api/registrations`：新增活动批量/单人「完结活动并授予官方认证画像」动作（`complete-activity`）。
- `/api/analytics`：前端轻量浏览上报（`POST`）与审核端/技术端多维数据看板聚合查询（`GET`）。
- `/api/admin`：按动作精细拆分 `requireReviewerOrTech`（内容/实习/活动/企业资质审核、官方发布、排序删除、学生星光伙伴与官方画像管理）与 `requireTechOwner`（模块开关、账号冻结/解封、企业认证强制撤销、系统与备份健康检查、安全审计日志与全量底表导出）。

## 3. 前端与视觉架构
- `app/design-system/tokens.css` & `enterprise-ui.css`：JA 2026 16 色板企业标准化按钮、表单、标签、表格与线性 SVG 图标库（`app/components/icons.tsx`）。
- `app/components/WeChatArticleEditor.tsx`：双栏公众号级图文编辑器 V2（段落间插入、加粗/高亮/列表/引用/图集/日程/视频/附件 + 手机/桌面 1:1 切换预览）。
- `app/components/SmartEmailApplyModal.tsx`：多邮箱智能投递器（QQ/网易163/126/Gmail/Outlook/默认客户端 + 一键复制在线简历与限时链接 + PDF 简历速取 + 已投递登记）。
- `app/home-design/` & `app/HomeSections.tsx`：暗调沉浸首屏 + `public/media/hero-bg.mp4` 无缝循环视频背景 + 右上角登录头像直返菜单 + 内容/实习/活动横向即时检索预览 + 联系团队。
- 四端工作台：
  - 学生端（4 模块）：内容、企业实习、训练营/共创营活动、个人主页（左双轨简历 + 右五要素画像与限时链接）。
  - 企业端（4 模块 + 企业资料）：发布内容、发布实习、发布活动、查看学生（人才库）+ 企业头像与资质认证。
  - 专业审核端 `/review-console/[tab]`（5 模块）：发布内容、发布活动、审核企业、数据看板、运营操作。
  - 最高技术端 `/ja-console/[tab]`（5 业务模块 + 3 独占治理中心：密钥管理、模块与系统监控、风控与全局审计）。

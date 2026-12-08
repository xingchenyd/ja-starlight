# 系统架构与实现

本文以 2026 年 12 月 8 日复查的代码和生产状况为准。功能入口和运行命令见 [README](../README.md)，接手和发布见 [阶段性交接清单](handover-20261208.md) 与 [自托管运维手册](self-hosting-runbook.md)。

## 运行拓扑

```mermaid
flowchart LR
  B["浏览器 · 官网与工作台"] -->|HTTPS| N["Nginx · TLS / 域名入口"]
  N -->|127.0.0.1:3000| V["Node.js · Vinext App Router"]
  V --> A["页面与 app/api 路由"]
  A --> L["角色检查与业务规则 · lib / db"]
  L --> D[("SQLite · app.sqlite")]
  L --> F["私有文件目录 · files/"]
  L --> M["邮件适配器 · 密码重置"]
```

- **页面与服务端。** React 19、TypeScript、Vinext/Vite、Tailwind CSS 与自定义样式。以 `app/` 目录组织页面和 Route Handlers。页面请求与接口请求共享同一应用进程。
- **正式运行时。** `npm run build:node` 让 [`vite.config.ts`](../vite.config.ts) 将 `cloudflare:workers` 的引用映射到 [`server/environment.mjs`](../server/environment.mjs)。[Node 启动入口](../server/start.mjs) 读取私有配置和恢复标记，再加载 standalone 构建。`server/sqlite.mjs` 提供 D1 风格的 SQL 接口适配，`server/files.mjs` 提供文件存储适配。Nginx 处理 HTTPS，systemd 托管应用与备份任务。
- **开发与托管适配。** 默认 Vite 配置接入 Cloudflare 开发插件，[`worker/index.ts`](../worker/index.ts) 提供 Worker 入口，DB/FILES 对应 D1/R2 绑定。生产 SQLite 和托管 D1 之间没有双向同步。涉及数据迁移时按备份与恢复手册走专门流程。

## 页面入口和代码

| 功能 | 页面 | 主要实现 |
|---|---|---|
| 首页与目录 | `/`、`/opportunities`、`/activities`、`/content`、`/companies/[name]` | `app/page.tsx` 指向 `app/home-design/StudioHome.tsx`。静态结构、滚动和轮播在 `markup.ts` / `motion.js`，视觉规则在 `studio-home.css`。`app/HomeSections.tsx` 从公开目录更新卡片 |
| 认证 | `/auth/student`、`/auth/enterprise`、`/auth/forgot-password`、`/operations/login`、`/ja-login` | `app/auth/`、`app/operations/` 与 `lib/auth/`。账号和技术管理密钥使用不同的会话 Cookie |
| 学生工作台 | `/workspace/student/[tab]` | `app/workspace/WorkspaceRoute.tsx` 与 `PlatformApp.tsx` 装载工作台，学生具体功能在 `app/workspace/student/` |
| 企业工作台 | `/workspace/enterprise/[tab]` | `PlatformApp.tsx` 内的发布、审核反馈、报名和企业资料视图。对应路由白名单在 `lib/ui/workspace-routes.ts` |
| 校园 | `/campus` | `app/campus/CampusWorkbench.tsx`、`lib/campus/access.ts`、`app/api/campus/` |
| 业务运营 | `/operations`、`/operations/activate` | `app/operations/` 与校务工作台中的运营视图。从邀请激活账号，通过角色授权获得审核或官方发布权限 |
| 技术管理 | `/ja-console/[tab]` | `app/ja-console/` 与 `app/api/admin/`，包括审核、报名、主体、发布、反馈、诚信、审计与密钥状态 |
| 公开成长档案 | `/growth/share/[token]` | `app/api/student/share/` 管理链接，`app/api/public/growth/[token]/` 组装可公开字段，`lib/services/student-share.ts` 定义分享约定 |

首页轮播含六个内建主题。活动或文章在公开目录可见、带标题和摘要、使用可解码的同源封面时，可以追加至轮播，上限三条。重复封面和标题标明为测试、示例或演示的条目会跳过。现有间隔约 3.33 秒，桌面成长路径使用随步骤切换的固定图片，移动端随步骤逐张展示。公开目录暂时没有内容时，页面显示空态文案。

## API 与业务链路

| API | 负责的动作与边界 |
|---|---|
| `/api/auth/*` 、`/api/admin-auth/*` | 注册、登录、退出、会话、三步密码重置、技术管理员登录。旧的多人密钥创建与恢复接口返回 410 |
| `/api/catalog` | 匿名读公开岗位、活动和内容。支持 `id` 查询或 `page` / `pageSize`，只返回符合公开状态、发布时间和地区范围的记录 |
| `/api/platform` | 登录者读取和编辑自身工作台记录。服务端校验所有权、企业核验状态、发布字段与版本冲突 |
| `/api/admin`、`/api/operations` | 后台发布、审核和运营视图，按操作核验技术管理员或业务授权 |
| `/api/campus`、`/api/campus/activate`、`/api/campus/publications` | 学校创建、学籍核验、伙伴授权、运营邀请激活及校园发布 |
| `/api/registrations`、`/api/challenges` | 报名、问卷题目快照、主办方审核、组队、邀请、提交成果和评审 |
| `/api/student`、`/api/student/share` | 学生收藏、日历、经历和分享，限制为本人维护 |
| `/api/files`、`/api/social`、`/api/notifications` | 上传与授权下载、内容互动、通知和阅读状态 |

**发布。** 企业先提交主体核验。已认证企业可直接发布岗位，活动和内容提交后进入审核；校园投稿同样进入审核，授权的项目负责人可直接发布平台官方内容。更新记录时比较 `workspace_records.version` 防止覆盖。公开查询由 `lib/catalog/public-catalog.ts` 统一处理状态和排序。撤下或归档后，公开目录不再返回该记录。

**报名与竞赛。** 学生提交时按活动当前表单校验，系统保存报名答案和当时的题目快照。主办方看到所属活动的答案与报名，可通过或退回待审报名，学生也可以按条件取消报名。普通活动报名通过会写入一条平台确认的经历。竞赛另有团队、成员、限时邀请、版本化成果与评审记录。参与者需先通过活动报名审核，主办方只能处理自己的竞赛。竞赛认证由评审结果驱动。

**学校与业务授权。** 学生申请学籍后由本校伙伴或技术管理员核验。技术管理员再给已核验学生授予学校范围内的星光伙伴身份，授权与认证经历关联。校园资源按学校归属，换任伙伴后权限跟随当前任命。校外业务人员通过开给其邮箱的一次性邀请激活。审核员与项目负责人为独立业务授权，不共享技术管理密钥。校务范围和主办方角色在服务端复核。

**简历与成长档案。** PDF 可由浏览器提取文本并供用户确认，复杂扫描件需人工核对。私有简历、成长经历和公开分享是不同资源。分享令牌只保存哈希，链接可到期或撤销，公开接口只选取允许公开的内容。岗位投递通过邮件打开外部客户端。联系方式、简历和证据的可见性由服务端权限或分享字段控制。

## 数据存储

| 模块 | 主要表或文件 |
|---|---|
| 用户和会话 | `users`、`password_credentials`、`auth_sessions`、`auth_rate_limits`、`password_reset_challenges` |
| 技术管理员与业务授权 | `platform_owner`、`admin_credentials`、`schools`、`school_memberships`、`business_grants`、`business_invitations` |
| 业务记录 | `workspace_records` 保存带 `kind` 的 JSON 负载；`organizations` 单独记录企业认证状态 |
| 活动和比赛 | `activity_registrations`，以及 `challenge_teams`、`challenge_members`、`challenge_invites`、`challenge_history` |
| 学生履历 | `student_favorites`、`student_calendar_events`、`student_experiences`、`student_profile_shares` |
| 媒体与治理 | `media_assets` 记录文件元数据与归属，二进制保存在 `files/`。相关表含 `file_access_logs`、`notifications`、`audit_logs`、`content_likes`、`content_comments` |

运行时建表和兼容补列从 [`db/runtime.ts`](../db/runtime.ts) 进入，校园及竞赛表见 [`db/campus-schema.ts`](../db/campus-schema.ts) 和 [`db/challenges.ts`](../db/challenges.ts)。[`db/schema.ts`](../db/schema.ts) 与 [`drizzle/`](../drizzle) 包含 Drizzle 定义及历史 SQL。变更 schema 时要核对运行时初始化、旧库升级、迁移历史、备份恢复与相关测试，生产库的实际结构不能从历史迁移文件单独推断。

## 接手修改时的验证路径

1. **改官网或工作台。** 从页面入口定位组件，再找到对应 route handler。公开内容变更确认匿名查看、排序、空态、链接和移动端布局。工作台变更补做角色直达和无权限访问。
2. **改权限或内容流程。** 从 `db/runtime.ts` 的用户获取和 `lib/campus/access.ts` 的业务授权开始，核对学校归属、资源归属、授权失效和本人操作限制。用独立环境跑 [校务验收脚本](../scripts/campus-acceptance-http.mjs) 或 [HTTP 验收入口](../scripts/run-local-acceptance.mjs)。
3. **改存储和发布。** 检查版本冲突、事务、旧记录、新建空库、重启读取及备份恢复。完成 Node 版构建和本地流程验收后，再按运维手册发布。

初稿保存在编辑时的浏览器本地缓存，点击「保存草稿」才写入平台，详见 [交接清单](handover-20261208.md)。生产实例、邮件和授权凭据属于单独的运维交接，代码和截图不携带这些值。

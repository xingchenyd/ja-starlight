# 星光计划（Star Plan）项目收尾总结与下一任 Agent 技术交接文档

> **交接基准日期**：2026 年 12 月 13 日  
> **线上正式域名**：https://star-plan.com  
> **代码仓库**：https://github.com/xingchenyd/ja-starlight（`main` 分支，**公开仓库 Public**）  
> **最终收尾发布标签**：`20261213-v3-master-handover`（GitHub Release `v3.2.0-20261213`，发布包 SHA-256：`328fd60fe9355bf0b0d70064d6b547476c0f8f5c61c8acd62a507b014086202f`）

---

## 一、之前项目是怎么样（原始基线与早期痛点）

在本阶段全面重构与收尾之前（对应早期版本 `20261201-home-visibility` 与仓库清理版 `20261208-repository-cleanup`），项目处于初代上线后的基础可用状态，核心特征与局限如下：

1. **技术底座（已保留并强化）**
   - 基于 **React 19 + TypeScript + `vinext`（Vite 8 App Router RSC/SSR）** 双构建架构：
     - `npm run build` 生成 Cloudflare Worker 兼容产物（供本地 `node:test` 全量回归测试直接内存调用 Worker handler）；
     - `npm run build:node` 生成自托管 Node.js 独立运行包（`dist/standalone`），线上部署于腾讯云 Ubuntu Lighthouse，由 `Nginx (TLS) -> Node.js (127.0.0.1:3000) -> node:sqlite` 驱动，生产数据库与上传文件独立存放在代码目录之外（`/var/lib/star-plan`）。

2. **早期产品与架构痛点**
   - **角色端入口分散冗余**：早期混杂了 `/campus`（高校星光伙伴/校务多级学籍核验工作台）与 `/operations`（旧业务运营后台），业务链路重、管理角色边界模糊，且未将「日常内容/企业审核人员」与「拥有最高系统与数据控制权的技术负责人」做双层密钥与会话隔离。
   - **官网视觉与交互单薄**：早期官网偏暗沉静态，没有全屏无边框沉浸式背景视频，没有突出「星光计划」四个字的星芒质感与出场动画；首屏下方仅为普通白底圆框纯文字跑马灯；未上传图片的企业或学生直接退化为纯文字方框，存在多处封面破图；按钮样式在各端与侧边栏之间不统一。
   - **移动端体验缺失**：手机端（iOS Safari / 微信 / Android）访问时背景视频无法自动播放（根因是 Node 生产服务未实现 `/media/*.mp4` 的 HTTP `206 Partial Content` 字节范围流，且缺少 WebKit/X5 静音内联属性唤醒）；手机竖屏与横屏下由于 `IntersectionObserver` 阈值过高导致长区块停留在 `opacity: 0`（视觉上“少了内容”）。
   - **企业资料与岗位录入脱离真实招才场景**：
     - 原企业资料强制要求内部联系人、手机号、邮箱全部必填才允许保存，缺少**一句话品牌/招募 Slogan**、**创立年份**、**核心业务板块**、**企业荣誉资质**、**通用招募二维码**等真实雇主品牌字段；行业分类缺少「绿色低碳与新材料」「智能制造与装备」「综合产业集团」等湖南百强企业主力赛道。
     - 原实习岗位强制锁死必须填写 HR 投递邮箱与固定日薪数字，**不支持现实企业（如高诺集团《“菁英种子”计划》招募书）广泛采用的「微信扫码报名二维码」或「外部网申问卷链接」**，亦无「专项人才培养计划名称」与「转正留用机会」结构化标识。
   - **最高权限技术后台缺少业务代录与账号总控闭环**：
     - 之前最高技术后台只能冻结账号、导出简表和签发审核密钥，**无法由管理员预先分配邮箱与密码代开企业/学生账号、无法代合作企业发布实习岗位、无法帮忘记密码或需换绑的企业/学生修改登录邮箱地址与重置密码**。
     - 官网首页底部的「企业合作入驻 / 联系项目组」表单此前仅调用浏览器 `mailto:`，未写入数据库，访客电脑未装邮件客户端时合作线索直接流失；后台亦缺少站内定向通知广播、全站评论巡检、登录防爆破限流一键解锁及整站 JSON 灾备快照下载。

---

## 二、在期间改了什么（V3.0 → V3.2 全阶段升级明细）

本阶段围绕**视觉品牌旗舰化、四端权限重构、移动端全适配、真实企业招募场景兼容、最高技术后台总控闭环及对企合作交付**完成了 4 次里程碑迭代：

### 1. V3 四端隔离架构与双层密钥治理体系（`20261208-v3-four-portals`）
- **四端清晰定型**：
  1. **官网公开站**（`/`、`/content`、`/opportunities`、`/activities`、`/companies/[name]`、`/growth/share/[token]`）
  2. **学生端工作台**（`/auth/student` → `/workspace/student/*`：成长内容、企业实习、训练营/共创营、个人主页与五要素认证画像 + 7/30/90 天限时脱敏分享链接 + 五大邮箱一键带画像投递）
  3. **企业端工作台**（`/auth/enterprise` → `/workspace/enterprise/*`：公众号级双栏图文编辑器发布内容、发布实习与结项认证授予官方画像、发布共创活动、检索青年人才库、企业品牌资料）
  4. **专业审核端**（`/review-login` → `/review-console/*`：持 `STARPLAN-REVIEW-` 密钥与独立 `ja_review_session` Cookie 登录，仅限官方内容/活动发布、企业资质与内容审核、数据看板、学生画像授予）
  5. **最高权限技术总控端**（`/ja-login` → `/ja-console/*`：持 `STARPLAN-OWNER-` / `STARPLAN-TECH-` 主密钥与 `ja_admin_session` Cookie 登录，除包含审核端全部能力外，独享模块 `6`–`10` 最高治理权限；服务端通过 `requireTechOwner` 对审核端密钥严格返回 `403`）。
- **旧端平滑退场**：`/api/campus*` 与 `/api/operations` 统一返回 `410 Gone`（底层历史 SQLite 表结构保留兼容，零数据破坏）。

### 2. Anker × Moonshot 旗舰官网、星芒映射主标题、八大赛道展带与全站黄绿毛玻璃按钮（`20261209-v3-fullscreen-starlight` → `20261209-v3-glass-mobile`）
- **全屏无框太空星光背景视频首屏**（[StudioHome.tsx](../app/home-design/StudioHome.tsx)、[hero-bg.mp4](../public/media/hero-bg.mp4)）：
  - 采用顶部 `100svh` 全屏沉浸式纯背景视频（无播放器边框与暂停控件、顶部导航栏透明悬浮随滚动渐变为毛玻璃深色栏），视频为单镜头高空俯瞰地球城市星光弧线，原生 `30fps` H.264 High@L3.1 编码并做 2 秒同地平线自交叉淡入，首尾帧零跳帧无缝循环，搭配内存 `Blob` 双缓冲接力消除网络抖动。
  - 首屏视觉中心打造香槟金与星核白金属渐变质感的**「星 光 计 划」**超大主标题，带四角星芒衍射高光与**中心奇点单点光学映射出场动画**。
- **八大前沿实战共创赛道滑动展带**（[StudioHome.tsx](../app/home-design/StudioHome.tsx)、[enterprise-v3.css](../app/enterprise-v3.css)）：
  - 移除旧版纯文字圆框跑马灯，重构为带双侧光学渐隐遮罩、立体科技徽标、赛道代码（`01 · AI & AGENT` 至 `08 · ESG & LEADERSHIP`）、核心方向与产出说明的立体卡片滑动展带，点击直达对应招募与共创板块。
- **全站与四端左侧边栏统一「黄绿渐变描边毛玻璃按钮」**（[enterprise-v3.css](../app/enterprise-v3.css) Section 6）：
  - 基于 `backdrop-filter: blur(14px) saturate(140%)` + `::before` `mask-composite: exclude` 实现 `#f2e64e → #7ee06c → #09be86` 黄绿渐变描边毛玻璃体系，统一覆盖官网深浅背景按钮、登录注册页、各端左侧边栏菜单按钮与底部返回/退出按钮、发布列表卡片行内按钮（「查看与编辑」「复制为草稿」「移入归档」「停用链接」等）。
  - 修复登录页 `.auth-password button`（「显示 / 隐藏」密码按钮）被通用按钮相对定位覆盖导致错位的问题，确保在桌面端、移动端及后台弹窗中均严格垂直居中贴合于密码框右侧内边缘。
- **内置科技感头像 / 企业徽标与对企合作介绍书**：
  - 新增学生端 8 款科技感头像 + 企业端 8 款立体科技徽标（[avatars.ts](../lib/avatars.ts)、[TechAvatarPicker.tsx](../app/components/TechAvatarPicker.tsx)、[SafeImage.tsx](../app/components/SafeImage.tsx)），免上传即选即用；清理侧栏返回文案为简洁的 `← 返回官网`。
  - 编制并导出正式对企合作交付文件 [星光计划_平台生态与企业合作介绍书.md](星光计划_平台生态与企业合作介绍书.md) 与高清实拍图排版 [星光计划_平台生态与企业合作介绍书.pdf](星光计划_平台生态与企业合作介绍书.pdf)。

### 3. 手机竖屏 & 手机横屏自适应 + 移动端视频 `HTTP 206` 范围流修复（`20261209-v3-glass-mobile`）
- **服务端字节范围流支持**（[server/start.mjs](../server/start.mjs)）：拦截 `/media/*.mp4|webm` 的 `GET/HEAD` 请求并实现完整 RFC 9110 `Accept-Ranges: bytes` 与 `206 Partial Content`（`Content-Range`）流式响应，配合 `syncBuiltinESMExports()` 同步 Node ESM 导出绑定，彻底修复 iOS Safari / 微信内置浏览器视频解码中止问题。
- **手机竖屏与横屏完整适配**（[enterprise-v3.css](../app/enterprise-v3.css) Section 7）：电脑端（`> 980px`）保持不变；针对手机竖屏（`<= 768px`）与手机横屏（`max-width: 960px` 且 `max-height: 520px`）专项适配首屏比例、`2×2` 生态矩阵切换器、`82%` 露边滑卡、登录卡片满宽防裁切，并将 `[data-v3-reveal]` 交叉观察阈值调优至 `0.01` 加滚动即时扫描兜底，彻底消除短屏幕漏显内容问题。

### 4. 企业资料/岗位灵活字段升级 + 最高权限技术后台代录、改邮箱密码与生态总控（`20261213-v3-master-handover`）
- **企业资料与实习岗位「必填 / 选填」科学拆分与扫码投递闭环**：
  - **企业资料**（[PlatformApp.tsx](../app/workspace/PlatformApp.tsx)、[app/api/platform/route.ts](../app/api/platform/route.ts)、[CompanyPublicProfile.tsx](../app/companies/[name]/CompanyPublicProfile.tsx)）：仅「企业名称、所属行业、所在城市、企业简介（≥15字）」4 项必填；新增选填**一句话 Slogan**、**创立年份**、**核心业务板块**、**企业荣誉与资质**、**企业通用招募二维码**，内部联系人/电话/邮箱/18位信用代码全部改为选填（且严格不在公开接口暴露）；扩充「绿色低碳与新材料」「智能制造与装备」「综合产业集团」等行业与「数字化与AI」「综合职能」等岗位类别。
  - **实习岗位与投递弹窗**（[publish-readiness.ts](../lib/services/publish-readiness.ts)、[JobDetailView.tsx](../app/opportunities/[id]/JobDetailView.tsx)、[SmartEmailApplyModal.tsx](../app/components/SmartEmailApplyModal.tsx)）：新增选填**专项培养计划名称**（如 `“菁英种子”计划`）、**表现突出有转正机会**标识，以及**「HR 邮箱 / 扫码报名二维码 / 外部网申链接」三选一灵活投递通道**（日薪填 `0` 或留空自动展示为“薪资面议”）；扫码岗位在详情页与投递弹窗直接高清展示报名二维码，同时支持学生复制限时项目画像链接并登记平台实习投递记录。
- **最高技术后台新增模块 `9. 账号代录与邮箱密码管理`**（[TechAccountProvisionPanel.tsx](../app/ja-console/TechAccountProvisionPanel.tsx)、[app/api/tech-accounts/route.ts](../app/api/tech-accounts/route.ts)）：
  - 支持技术负责人预先分配邮箱与强密码（含一键随机生成合规强密码），**代开企业账号并录入完整品牌资料**（可默认直通「✦ 已认证企业」）、**代任意合作企业直接发布/编辑实习岗位**（岗位归属在该企业 `owner_id` 名下，线上即刻展示且企业后续登录其工作台可直接管理）、**代开学生账号并录入在线简历与初始官方五要素画像**。
  - 提供全站企业与学生账号总控表，支持随时为任意账号**修改登录邮箱地址**、**重置登录密码**（自动清理 `auth_rate_limits` 试错锁，可选强制下线旧会话）、**回填编辑完整资料**，并自动生成可一键复制的《账号凭证交付函》。
- **最高技术后台新增模块 `10. 合作线索 · 广播 · 巡检备份`**（[TechEcosystemOpsPanel.tsx](../app/ja-console/TechEcosystemOpsPanel.tsx)、[app/api/inquiries/route.ts](../app/api/inquiries/route.ts)）：
  - 官网首页底部合作咨询表单实时写入 `contact_inquiries` 表，后台线索箱可跟进状态与备注，并支持**一键将企业线索带入「代开企业账号」表单**；
  - 新增**全站/定向站内通知广播推送**（全体学生 / 全体企业 / 星光伙伴 / 指定单人）、**全站文章互动评论巡检移除**、**一键解除全站登录防爆破限流锁**，以及**一键下载整站脱敏 JSON 全库灾备快照**。

---

## 三、对接下一任 Agent 的技术交接手册（Agent Playbook）

### 1. 代码仓库目录与核心模块速查

```text
ja-starlight/
├── app/
│   ├── home-design/StudioHome.tsx         # 官网旗舰首页（全屏视频首屏、奇点星芒标题、八大赛道展带、四步飞轮、合作留资表单）
│   ├── HomeSections.tsx                   # 官网动态目录区块（内容、企业实习、训练营/共创营实时检索卡片）
│   ├── enterprise-v3.css                  # 全站核心视觉样式（首屏动画、黄绿描边毛玻璃按钮系统、四端侧栏、手机横竖屏响应式）
│   ├── globals.css                        # 基础工作台、表单、弹窗与布局样式
│   ├── data.ts                            # Job / Activity / ContentItem / PublicCompanyProfile 核心前端类型定义
│   ├── auth/                              # 学生端 (/auth/student)、企业端 (/auth/enterprise) 与找回密码页
│   ├── ja-login/ & ja-console/            # 最高权限技术总控后台 (/ja-login -> /ja-console/[tab])
│   │   ├── JAConsole.tsx                  # 后台主壳层（模块 1-5 与审核端共用；模块 6-10 仅 isTechPortal 渲染）
│   │   ├── OperationsAndPortraitPanel.tsx # 模块 5：公开内容排序/推荐/删除、学生星光伙伴与官方画像授予、实习结项
│   │   ├── TechAccountProvisionPanel.tsx  # 模块 9 [技术端独有]：企业/学生代开户、代发岗位、改邮箱/重置密码、交付卡
│   │   └── TechEcosystemOpsPanel.tsx      # 模块 10 [技术端独有]：官网合作线索箱、站内通知广播、评论巡检、限流解锁与全库快照
│   ├── review-login/ & review-console/    # 专业审核端 (/review-login -> /review-console/[tab]，仅开放模块 1-5)
│   ├── workspace/
│   │   ├── PlatformApp.tsx                # 学生端与企业端工作台外壳、企业发布中心 (PublishDialog) 与企业资料编辑器 (EnterpriseProfile)
│   │   ├── enterprise/                    # 企业端：青年人才库 (EnterpriseTalentPool)、实习结项官方认证台 (EnterpriseInternshipCertDesk)
│   │   └── student/                       # 学生端：成长内容、企业实习浏览、活动报名、双栏个人主页 (StudentProfile) 与限时分享
│   ├── companies/[name]/                  # 企业公开品牌主页（展示 Logo、Slogan、行业、年份、业务板块、荣誉徽章、招募二维码与在招岗位）
│   ├── opportunities/ & activities/ & content/ # 官网三大公开二级目录与详情页（含扫码/网申/多邮箱智能投递弹窗 SmartEmailApplyModal）
│   └── api/
│       ├── auth/*                         # 学生/企业注册、登录、会话查询 (/api/auth/session?includeStaff=1)、登出与邮件重置
│       ├── admin-auth/*                   # 技术主密钥/审核密钥登录、登出及 STARPLAN-REVIEW- 密钥签发与吊销
│       ├── admin/route.ts                 # 后台队列读取、官方内容/活动直发、企业资质/内容审核、模块开关、风控冻结、CSV 底表导出
│       ├── tech-accounts/route.ts         # [requireTechOwner 严格保护] 企业/学生代录、代发岗位、改邮箱/改密码、广播、巡检、JSON全库快照
│       ├── inquiries/route.ts             # 官网合作与咨询表单留资写入接口
│       ├── platform/route.ts              # 学生/企业工作台档案与草稿/提交读写接口
│       ├── catalog/route.ts               # 公开已过审目录查询（含 ?id= 单条与 ?company= 企业公开主页脱敏聚合查询）
│       ├── talent/ & internships/ & registrations/ & student/ & files/ & analytics/ & notifications/ & social/
├── db/
│   └── runtime.ts                         # SQLite 核心建表 Schema、幂等列迁移 (ensureCoreSchema) 及鉴权守卫 (requireTechOwner / requireStaff / getActor)
├── lib/
│   ├── avatars.ts                         # 8 款内置学生科技头像 + 8 款内置企业科技徽标 + 官方实景封面回退解析器
│   ├── auth/                              # PBKDF2-SHA256 60万次迭代链式密码哈希 (crypto.ts)、Cookie 策略 (policy.ts)、账号服务 (accounts.ts)
│   ├── services/publish-readiness.ts      # 企业发布就绪度三项检查（支持邮箱 / 二维码 / 网申三选一校验）
│   └── ui/                                # ja-routes.ts、review-routes.ts、workspace-routes.ts 路由规范化
├── server/
│   ├── start.mjs                          # Node 生产启动入口（加载私有配置、校验数据目录、注入 /media/*.mp4 HTTP 206 Range 流支持）
│   └── config.mjs                         # 生产环境变量白名单注入
├── scripts/
│   ├── build-node.mjs                     # Node standalone 构建脚本
│   ├── package-node-release.mjs           # 生产发布分卷打包与 SHA-256 清单生成器（生成 4MB 分卷 archive.part* + manifest.json）
│   ├── install-node-release.mjs           # 服务器端原子安装器（自动备份 -> SHA-256 校验 -> 切换 /srv/star-plan/current -> 重启自检与失败自动回滚）
│   └── smoke-server.mjs                   # 生产只读冒烟与 SQLite 完整性自检脚本
├── .github/workflows/deploy-production.yml # GitHub Actions 腾讯云正式站自动化并行传输与原子部署流水线
└── tests/*.test.mjs                       # 50 个测试文件、共 159 项自动化回归测试
```

---

### 2. 鉴权模型与核心数据库表速查

- **三套独立 Cookie（互不串号，可同浏览器并存）**：
  - `ja_account_session`：学生 / 企业账号会话（`users` + `password_credentials`）
  - `ja_review_session`：专业审核端会话（`admin_credentials.credential_role = 'reviewer'`，`STARPLAN-REVIEW-` 前缀）
  - `ja_admin_session`：最高技术负责人会话（绑定 `platform_owner` 唯一主密钥，`STARPLAN-OWNER-` / `STARPLAN-TECH-` 前缀）
- **API 权限守卫函数（位于 [db/runtime.ts](../db/runtime.ts)）**：
  - `requireTechOwner(request)`：**最高权限守卫**。所有涉及账号代录、改邮箱/改密码、签发审核密钥、系统开关、全库快照、黑名单的接口必须调用此函数，对审核端密钥返回 `403`。
  - `requireStaff(request)`：审核端与最高技术端共享业务权限（读 `x-starlight-scope` 请求头区分同浏览器双开场景）。
  - `requireVerifiedEnterprise(request)`：校验企业是否已通过 `organizations.verification_status === 'verified'`。
- **核心业务表**：
  - `users`、`password_credentials`、`auth_sessions`、`auth_rate_limits`、`admin_credentials`、`platform_owner`
  - `organizations`（企业主体与认证状态，`owner_id` 唯一对应 `users.id`）
  - `workspace_records`（核心多态 JSON 业务表，`kind` 取值：`'enterprise-profile'` | `'student-profile'` | `'job'` | `'activity'` | `'content'` | `'blacklist'`；官方直发记录 `owner_id` 以 `'ja:'` 开头，企业记录 `owner_id` 为企业 `users.id`）
  - `student_experiences`（学生成长经历与五要素项目画像，`certified = 1` 且 `badge_label = '星光计划官方认证'` 为官方认证画像）
  - `student_profile_shares`（7/30/90 天限时公开画像令牌）、`activity_registrations`（活动报名与完结发证）、`internship_applications`（实习投递登记与企业结项发证）
  - `contact_inquiries`（官网底部合作咨询留资线索表）、`notifications`（站内通知）、`content_comments` / `content_likes`、`media_assets`、`platform_settings`、`audit_logs`。

---

### 3. 本地开发、测试与构建避坑铁律（必读！）

1. **Windows PowerShell 命令调用**：若宿主系统禁用了 `.ps1` 脚本执行策略，请统一使用 `npm.cmd`（例如 `npm.cmd test`、`npm.cmd run build:node`）。
2. **双构建先后顺序铁律（极其重要）**：
   - 执行 `npm.cmd test` 时，脚本会先运行 `npm run build`（即 Cloudflare 目标的 `vinext build`），然后对 `dist/server/index.js` 运行全部 **159 项自动化测试**。
   - **这会覆盖 `dist/` 目录**！因此，在跑完 `npm.cmd test` 准备打生产包之前，**必须紧接着再运行一次 `npm.cmd run build:node`**，以确保 `dist/standalone/` 是最新的 Node 生产独立包！
3. **关键回归测试契约（修改 UI/文案时勿误删）**：
   - `tests/visual-regressions.test.mjs` 断言 `app/enterprise-v3.css` 顶部的 `.v3-btn` 基础规则包含 `border-radius: 6px`，以及 `student-content.css` 中的 `.learning-card-body footer` 规则；
   - `tests/platform.test.mjs` 断言 `JAConsole.tsx` 菜单包含 `1. 发布内容`、`3. 审核企业`、`4. 数据看板`、`6. 密钥管理与审核授权`、`7. 模块开关与系统运维`、`8. 账号风控与安全审计`、`9. 账号代录与邮箱密码管理`、`10. 合作线索 · 广播 · 巡检备份`，且断言 `PlatformApp.tsx` 包含 `资料完整度`、`内部联络信息（不在学生端公开）`、`至少填写 2 条岗位职责` 等关键提示词。

---

### 4. 正式站架构、安全红线与零停机发布 SOP

#### 4.1 生产服务器拓扑（腾讯云 Lighthouse Ubuntu）
- **域名与反代**：`https://star-plan.com`（`www.star-plan.com` 308 跳转主域名），Nginx 监听 `80/443`（Certbot 自动续期证书），反向代理至 `http://127.0.0.1:3000`。
- **systemd 服务**：
  - `star-plan.service`：运行当前生产版本（软链接 `/srv/star-plan/current` -> `/srv/star-plan/releases/<release_tag>`）。
  - `star-plan-backup.timer` / `star-plan-backup.service`：每日自动将 SQLite 与受管文件快照备份至 `/var/backups/star-plan`。
- **代码与数据严格分离**：
  - 代码发布目录：`/srv/star-plan/releases/<release_tag>`
  - 生产持久化数据目录：`/var/lib/star-plan`（含 `app.sqlite` 与用户上传媒体/简历 `files/`，**发版绝对不会覆盖或清空此目录**）
  - 生产私有密钥配置：`/etc/star-plan/config.json`（含 `AUTH_PEPPER` 等核心机密，仅 root/服务可读）。

#### 4.2 安全红线
- **严禁泄露凭据**：`https://github.com/xingchenyd/ja-starlight` 是 **Public 公开仓库**！严禁在任何源码、脚本、测试、Commit Message 或 Markdown 文档中硬编码生产主密钥（`STARPLAN-OWNER-...`）、审核密钥、真实企业/学生账号明文密码、服务器 SSH 私钥或 `/etc/star-plan/config.json` 内容。
- **日常发版严禁重置演示账号**：触发 GitHub Actions `deploy-production.yml` 时，**`provision_demo` 参数必须传 `false`**（默认即为 `false`），确保线上已交付的企业账号、学生账号、密码与审核密钥分毫不动。

#### 4.3 标准五步自动化生产上线命令（GitHub Release + GitHub Actions）

本地网络若受限无法直连服务器 SSH，标准推荐通过已配置好 Secrets 的 GitHub Actions 工作流 [deploy-production.yml](../.github/workflows/deploy-production.yml) 一键完成「在线备份 → 并行分卷传输 → SHA-256 校验解压 → 原子软链切换 → `smoke-server.mjs` 健康自检（失败自动回滚上一版）」：

```powershell
# 1. 全量质量门禁 + 重新生成 Node 生产构建（注意顺序：build:node 必须在 test 之后！）
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build:node

# 2. 生成带 SHA-256 校验清单的分卷发布包（work/<release_tag>/，work/ 已在 .gitignore 忽略）
$TAG = "202612xx-feature-name"
$REL = "v3.2.x-202612xx"
node scripts/package-node-release.mjs $TAG

# 3. 提交代码并推送至 GitHub main 分支
git add -A
git commit -m "feat(...): concise summary"
git push origin main

# 4. 创建 GitHub Release 并上传分卷包、manifest.json 与安装器脚本
$assets = (Get-ChildItem "work\$TAG\archive.part*").FullName + @("work\$TAG\manifest.json", "scripts\install-node-release.mjs")
gh release create $REL @assets --title "$REL ($TAG)" --notes "Release $TAG"

# 5. 触发正式站原子部署（务必保持 provision_demo=false 以保护线上现有账号与数据！）并实时监看结果
gh workflow run deploy-production.yml -f release_tag=$TAG -f github_release=$REL -f provision_demo=false
gh run list --workflow=deploy-production.yml --limit 1
# 拿到 <run_id> 后执行：
gh run watch <run_id> --exit-status
```

**验收通过标志**（工作流日志末尾输出）：
- `CURRENT_RELEASE=/srv/star-plan/releases/<release_tag>`
- `SERVICES_ACTIVE=active active`
- `VERIFY_HOME=200`、`VERIFY_REVIEW_LOGIN=200`、`VERIFY_JA_LOGIN=200`、`VERIFY_HERO_VIDEO=200`
- `=== ALL PHASES SUCCEEDED ===`

---

### 5. 当前业务使用提示与后续可选演进方向

1. **使用最高技术后台录入「高诺集团」及其他合作企业**：
   - 本次已将用户提供的 Word 招募书中的高清矢量 Logo 与报名二维码单独提取至本地工作区目录 `高诺集团录入素材/`（`高诺集团_Logo.png`、`高诺集团_招募二维码.png`）。
   - 登录正式站 `https://star-plan.com/ja-login` 进入最高技术后台 → 点击左侧 **`9. 账号代录与邮箱密码管理`**：
     1. 点击 **`＋ 代开企业账号 & 录入企业信息`** → 可直接点右上角 **`✦ 一键填入「高诺集团」文档文本草稿`**，自行设定要分配给高诺集团的登录邮箱与密码，上传上述 Logo 与招募二维码图片，点击保存即可一键生成《账号凭证交付函》；
     2. 点击 **`＋ 代企业发布 / 编辑实习岗位`** → 选择高诺集团，可一键填入 **`宣传推广实习生`** 与 **`数字化与AI职能实习生`** 两个“菁英种子”计划扫码岗位并直接上架；
     3. 后续高诺集团 HR 如需更改绑定邮箱或忘记密码，随时在同一页面的「全站账号总表」点击 **`改邮箱 / 重置密码`** 即可即时办理。
2. **后续可选演进建议（供下一任 Agent 参考）**：
   - **接入外部事务邮件服务（腾讯云 SES / Resend）**：目前用户改密与密码找回可通过最高技术后台「改邮箱 / 重置密码」人工秒级完成；若未来用户规模扩大需开启全自助邮箱验证码找回密码，只需在服务器 `/etc/star-plan/config.json` 中填入 `MAIL_PROVIDER`（`tencent-ses` 或 Resend）对应 API 密钥即可原生启用（代码已在 [lib/auth/mail.ts](../lib/auth/mail.ts) 就绪）。
   - **异地冷备定期拉取**：除服务器每日自动运行 `/var/backups/star-plan` 本地快照外，管理员可定期在最高技术后台 `10. 合作线索 · 广播 · 巡检备份` 点击「下载全库 JSON 快照」将脱敏业务全库保存至办公电脑归档。

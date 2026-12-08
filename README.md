# JA 星光计划（Star Plan V3）

星光计划连接高校青年、合作企业与官方实践活动，在统一平台内提供深度成长内容、审核认证的企业实习机会、训练营/共创营报名，以及带「✦ 星光伙伴」与「✦ 星光计划官方认证」标识的学生专属五要素项目画像与限时公开链接。

**正式官网**：[star-plan.com](https://star-plan.com/)

**架构与文档**：[V3 四端变革规格说明](specs/003-four-portal-overhaul/spec.md) · [系统架构与实现](docs/architecture.md) · [自托管运维手册](docs/self-hosting-runbook.md)

## 官网与四端架构

V3 采用 **「暗调视频官网 + 四大独立权限端」** 企业标准化架构（原校园运营端 `/campus` 与旧业务端 `/operations` 已正式下线，`✦ 星光伙伴` 升级为官方授予核心学生的荣誉身份标识）：

| 端 / 角色 | 登录入口与方式 | 工作台路由 | 核心功能模块 |
|---|---|---|---|
| **官网首页与公开目录** | [官网 `/`](/#)（免登录浏览，已登录右上角显示头像与一键回端菜单） | `/`、`/content`、`/opportunities`、`/activities` | 暗调循环视频首屏、横向即时检索筛选、精选内容、企业实习、训练营/共创营、联系团队 |
| **1. 学生端** | [`/auth/student`](/auth/student)（邮箱 + 密码） | `/workspace/student/[tab]` | **1. 成长内容** · **2. 企业实习**（多邮箱智能投递器，自动整合在线简历与限时画像链接跳转 QQ/网易/Gmail/Outlook） · **3. 训练营/共创营** · **4. 个人主页**（左栏 PDF 简历+在线简历+头像，右栏五要素项目画像+导出 7/30/90 天限时链接） |
| **2. 企业端** | [`/auth/enterprise`](/auth/enterprise)（邮箱 + 密码） | `/workspace/enterprise/[tab]` | **1. 发布内容** · **2. 发布实习**（HR 邮箱投递与实习完结官方画像认证） · **3. 发布活动** · **4. 查看学生**（认证企业专属人才库，按学校/年级/专业/星光伙伴筛选并查看学生邮箱主动建联） |
| **3. 专业审核端** | [`/review-login`](/review-login)（`STARPLAN-REVIEW-` 审核密钥） | `/review-console/[tab]` | **1. 发布内容**（公众号级编辑器 V2 直发） · **2. 发布活动**（训练营/共创营+报名审核+结营批量授予官方画像） · **3. 审核企业**（资质核验+企业实习/内容/活动统一审核） · **4. 数据看板**（PV/UV、报名漏斗、画像与院校分布） · **5. 运营操作**（连续排序/置顶/下架、授予 `✦ 星光伙伴`、添加官方五要素画像） |
| **4. 最高权限技术端** | [`/ja-login`](/ja-login)（`STARPLAN-TECH-` / `STARPLAN-OWNER-` 最高技术主密钥） | `/ja-console/[tab]` | 包含审核端全部 5 大模块，并独享：**6. 密钥管理与审核授权**（签发/吊销 `STARPLAN-REVIEW-` 密钥） · **7. 模块开关与系统运维**（企业模块在线“敬请期待”开关、SQLite 健康度、全量原始表 CSV 导出） · **8. 账号风控与安全审计**（账号冻结踢下线、强制撤销企业认证、诚信黑名单、不可篡改全局审计日志） |

## 开发与全链路验收

建议使用 **Node.js 24.x**（当前生产环境运行 Node.js 24.20.0；在 Node 22.13+ 上执行本地 SQLite 验收时保留 `--experimental-sqlite`）。

```bash
git clone https://github.com/xingchenyd/ja-starlight.git
cd ja-starlight
npm ci
```

**日常开发**：将 [`.env.example`](.env.example) 复制为 `.env.local`，运行 `npm run dev`。

**全量类型、规范与自动化测试（158 项测试）**：

```bash
npm run typecheck
npm run lint
npm test
```

**按正式站架构构建与四端隔离 SQLite 全链路验收**：

```bash
npm run build:node
node --experimental-sqlite scripts/run-local-acceptance.mjs
```

**打包自托管发布包与初始化正式站演示数据/四端测试凭据**：

```bash
node scripts/package-node-release.mjs <release-tag>
# 在已部署节点上（不触碰现有用户数据与技术主密钥，幂等配置审核密钥、四端测试号与精选演示内容）：
node --experimental-sqlite scripts/provision-v3-demo-and-accounts.mjs http://127.0.0.1:3000 /etc/star-plan/runtime.json "<StudentPwd>" "<EnterprisePwd>" --issue-fresh-review-key
```

## 代码地图

| 位置 | 说明 |
|---|---|
| [`app/`](app) | App Router 页面、四端工作台（`workspace/`、`review-console/`、`ja-console/`）、共享组件（`PublicHeader`、`WeChatArticleEditor`、`SmartEmailApplyModal`）与 Route Handlers（`app/api/*`） |
| [`lib/`](lib) | 双级密钥与邮箱会话认证（`lib/auth/`）、路由规范（`lib/ui/`）、公开目录与限时画像分享脱敏（`lib/services/student-share.ts`） |
| [`db/`](db) | `db/runtime.ts` 运行时幂等建表、增量列迁移、角色鉴权（`requireStaff` / `requireTechOwner` / `requireVerifiedEnterprise`）与审计日志 |
| [`server/`](server) / [`scripts/`](scripts) | Node + SQLite 自托管运行时、本地文件存储、打包发布、回滚安装、全链路 HTTP 验收与正式站四端初始化脚本 |
| [`specs/003-four-portal-overhaul/`](specs/003-four-portal-overhaul) | V3 四端架构变革的 Spec-Kit 需求规格、技术方案与任务清单 |
| [`tests/`](tests) | 覆盖四端路由、双密钥边界、企业入审、人才库、五要素画像、限时分享与持久化的 50 个测试套件 |

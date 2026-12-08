# JA 星光计划

星光计划把湖南青年的岗位探索、活动实践和个人成长记录放在同一个平台。学生能发现岗位、参加活动、整理并分享成长成果。企业与校园团队能发布内容、管理报名和评审。平台运营负责主体核验、内容审核与权限授权。

**正式官网**：[star-plan.com](https://star-plan.com/)

**交接入口**：[阶段性交接清单](docs/handover-20261208.md) · [系统架构与实现](docs/architecture.md) · [自托管运维手册](docs/self-hosting-runbook.md)

## 官网实拍

截图于 2026 年 12 月 8 日从正式站采集。桌面截图展示首页首屏及成长故事，手机截图展示移动端首屏。

[![星光计划正式站桌面首屏](docs/screenshots/home.png)](https://star-plan.com/)

[成长故事桌面截图](docs/screenshots/home-stories.png) · [移动端首屏截图](docs/screenshots/home-mobile.png)

## 平台入口与角色

| 角色 | 入口 | 主要能力 |
|---|---|---|
| 游客 | [官网](https://star-plan.com/) | 浏览[岗位](https://star-plan.com/opportunities)、[活动](https://star-plan.com/activities)、[成长内容](https://star-plan.com/content)、企业主页和授权分享的成长档案 |
| 学生 | [学生登录](https://star-plan.com/auth/student) | 收藏机会、通过邮件投递、报名和组队、查看活动日历、上传简历、维护成长档案 |
| 企业 | [企业登录](https://star-plan.com/auth/enterprise) | 提交企业主体核验，管理岗位、活动、内容与附件，处理本企业报名、参赛成果和内容互动 |
| 星光伙伴 | [校园工作台](https://star-plan.com/campus) | 学生身份经任命后增加本校管理权限，可核验本校学籍、以学校身份投稿、处理本校主办活动的报名和竞赛 |
| 内容审核员 / 项目负责人 | [业务运营入口](https://star-plan.com/operations/login) | 按授权审核内容，项目负责人还可核验企业主体、发布平台官方内容、管理官方活动与成果 |
| 技术管理员 | [管理入口](https://star-plan.com/ja-login) | 持唯一平台管理密钥，负责学校、任命授权、治理和审计。业务授权通过独立账号授予 |

岗位通过企业邮箱接收投递。活动报名和竞赛在站内完成。校园发布经审核后进入公开目录。学生可撤销自己生成的成长档案链接，上传的简历按私有文件管理。

## 开发与验收

建议使用 **Node.js 24.x**，当前生产运行 Node.js 24.20.0。项目声明最低版本为 22.13.0；在 Node 22 上执行 SQLite 验收时保留 `--experimental-sqlite`。

```bash
git clone https://github.com/xingchenyd/ja-starlight.git
cd ja-starlight
npm ci
```

**日常页面开发。** 把 [环境模板](.env.example) 复制为 `.env.local`，为开发环境生成独立 `AUTH_PEPPER`，保留对应的 localhost 可信来源。无需发邮件时设为 `MAIL_PROVIDER=disabled`。运行 `npm run dev`，访问终端打印的地址。该模式使用 Vinext/Vite 的 Cloudflare 本地模拟环境；真实生产配置由服务器的私有 JSON 提供。

**按生产架构本地验收。** 下面的命令构建 Node 版本，并用临时目录、独立 SQLite 库和本地文件目录运行 HTTP 验收。加 `--keep-running` 可在验收后保留本地服务，以便访问 `http://127.0.0.1:3014` 继续检查。

```bash
npm run build:node
node --experimental-sqlite scripts/run-local-acceptance.mjs
```

提交前运行 `npm run typecheck` 与 `npm test`。后者先构建 Cloudflare 适配版本再执行测试，因此需要单独运行 `npm run build:node` 验证正式站用的构建。涉及生产数据、密钥、备份和回滚时，以[自托管运维手册](docs/self-hosting-runbook.md)为准。

## 代码地图

| 位置 | 如何定位修改 |
|---|---|
| [`app/`](app) | 路由、页面、工作台和 API。官网从 `app/page.tsx` 进入，首页视图在 `app/home-design/`，动态栏目在 `app/HomeSections.tsx` |
| [`lib/`](lib) | 认证、发布策略、公开目录、校务授权、问卷和成长档案等共享规则 |
| [`db/`](db) / [`drizzle/`](drizzle) | 运行时建表、兼容迁移、Drizzle 声明及历史迁移 |
| [`server/`](server) / [`worker/`](worker) | 正式站使用 Node 自托管与 SQLite、本机文件；Worker 路径提供 D1/R2 托管适配 |
| [`scripts/`](scripts) / [`deploy/`](deploy) | 验收、打包、部署、备份和恢复；Nginx 与 systemd 配置 |
| [`tests/`](tests) | 权限、业务流程、布局、迁移及持久化测试 |

官网的应用版本与 GitHub 上的文档可以独立更新。当前生产发布对应的应用提交、线上验收和接班人的操作清单见[阶段性交接清单](docs/handover-20261208.md)。早期日期命名的设计、验收和规格文件是历史资料。

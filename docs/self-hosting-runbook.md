# 星光计划自托管运维

[交接基线与当前验收](handover-20261208.md) · [系统架构](architecture.md)

## 生产布局

| 资源 | 当前约定 |
|---|---|
| 域名 | `star-plan.com`，`www.star-plan.com` 跳转至主域名 |
| 主机 | 腾讯云轻量应用服务器，Ubuntu 24.04。通过已有授权的 SSH 用户访问，生产 Node.js 位于 `/opt/node-v24.20.0-linux-x64/bin/node` |
| 应用 | `/srv/star-plan/current` 指向 `/srv/star-plan/releases/<发布标签>`，Node 监听 `127.0.0.1:3000` |
| 数据 | `/srv/star-plan/data/app.sqlite`、`files/` 和 `restore-complete.json`，独立于发布目录 |
| 私有配置 | `/etc/star-plan/runtime.json`，属主 `root:star-plan`、权限 640。恢复时必须保留生产库匹配的 `AUTH_PEPPER` |
| Web 入口 | 80/443 由 Nginx 监听，TLS 证书使用 Certbot webroot 方式；Nginx 只反向代理应用，不直接公开数据目录 |
| 定时备份 | `star-plan-backup.timer` 每日北京时间 03:30 启动，最多 5 分钟随机延迟 |

服务器运行时忽略测试绕过身份，正式站不应启用样例账号。技术管理员密钥、SSH 私钥、邮件服务凭据、SQLite 和备份文件通过授权的私有渠道管理。

## 日常检查

在生产主机执行以下命令。交接当天的实测结果见[交接基线](handover-20261208.md#交接基线)。

```sh
readlink /srv/star-plan/current
systemctl is-active nginx star-plan
sudo journalctl -u star-plan -n 30 --no-pager
systemctl list-timers star-plan-backup.timer certbot.timer
sudo journalctl -u star-plan-backup -n 20 --no-pager
df -h /srv/star-plan
sudo find /srv/star-plan/snapshots -maxdepth 2 -name backup-complete.json | sort | tail -3
openssl s_client -connect 127.0.0.1:443 -servername star-plan.com </dev/null 2>/dev/null | openssl x509 -noout -dates -subject
```

可从浏览器匿名检查首页、三个目录、登录入口和页脚。生产登录自检会建立正常会话、写审计并退出，不会新增活动或报名：

```sh
cd /srv/star-plan/current
sudo -u star-plan /opt/node-v24.20.0-linux-x64/bin/node \
  scripts/smoke-server.mjs /srv/star-plan/data /etc/star-plan/runtime.json
```

`acceptance-http.mjs`、`full-acceptance-http.mjs`、`campus-acceptance-http.mjs` 等流程脚本会写入测试数据，只在新的临时库或授权恢复副本上使用。

## 正式发布

从 GitHub 的干净提交构建。发布前记录 Git SHA 和上一版本标签，运行 `npm run typecheck`、`npm test` 及与改动相关的验收。以下命令在开发机仓库根目录执行，示例将 SSH 用户或主机别名保存在 `STAR_PLAN_SSH`。

```sh
git status --short
git rev-parse HEAD
npm ci
npm run build:node
STAR_PLAN_RELEASE=20261208-example
node scripts/package-node-release.mjs "$STAR_PLAN_RELEASE"
```

打包脚本把 Node 构建、服务端、脚本和配置模板放到 `work/<标签>/`，生成分片和哈希清单。上传分片、清单以及与提交一致的安装脚本：

```sh
ssh "$STAR_PLAN_SSH" "mkdir -m 700 /tmp/star-plan-$STAR_PLAN_RELEASE"
scp work/"$STAR_PLAN_RELEASE"/archive.part* work/"$STAR_PLAN_RELEASE"/manifest.json \
  scripts/install-node-release.mjs "$STAR_PLAN_SSH:/tmp/star-plan-$STAR_PLAN_RELEASE/"
ssh "$STAR_PLAN_SSH" \
  "sudo -n /opt/node-v24.20.0-linux-x64/bin/node /tmp/star-plan-$STAR_PLAN_RELEASE/install-node-release.mjs $STAR_PLAN_RELEASE"
```

安装器验证分片、压缩包哈希与路径，执行生产快照，切换 `current` 并重启服务，再跑健康和原有记录保留检查。切换后的验收失败时安装器恢复上一代码版本。手工回退前先核对数据库迁移是否向后兼容，避免用旧代码修改新库。

发布后复查应用返回、浏览器核心路径和业务数据完整性，并把提交 SHA、发布标签、包 SHA-256 和检查结果写入交接记录。上传中断时可在同一暂存目录补传完整分片；若已经进入安装并生成 `verified.tar.gz` 或释放了发布目录，先检查 `current` 和安装日志，再决定使用新标签重试。

## 备份与恢复

```sh
sudo systemctl start star-plan-backup.service
```

快照位于 `/srv/star-plan/snapshots/<UTC 时间戳>/`。脚本用 SQLite 在线备份 API 保存数据库并复制附件、索引和运行配置，检查数据库完整性与媒体哈希后写入 `backup-complete.json`。备份目录包含隐私数据和运行密钥，按私有资源保管。

脚本要求可用空间大于数据和配置总量的两倍加 2 GiB。当前同机定时备份未实现自动清理、告警或持续异地复制。接手后应确定保留周期、定期检查空间，并验证一份异地备份可以恢复。

恢复时先校验完成标记、数据库 SHA-256 和附件文件，再复制到新建私有目录，用独立端口运行 Node 服务并完成验收。进入维护窗口后停止正式进程，保留原库及 WAL 再切换数据目录。勿直接覆盖运行中的 SQLite、在唯一备份上启动应用，或把历史迁移导出工具当作日常快照恢复命令。

## 域名与 HTTPS

DNSPod 使用 `@` 与 `www` 的 A 记录指向正式服务器。修改时核对已有解析和 MX/TXT 记录。Nginx 配置模板位于 [deploy](../deploy)，ACME 验证路径使用 `/var/www/star-plan-acme`。证书续期后，由 [reload hook](../deploy/certbot-reload-nginx.sh) 检查并重载 Nginx。

```sh
sudo nginx -t
systemctl list-timers certbot.timer
sudo certbot renew --dry-run --run-deploy-hooks
```

修改 DNS 或防火墙后，验收域名解析、80 到 HTTPS 的跳转、`www` 到主域名的跳转、证书链、首页、登录入口及备案页脚。2026 年 9 月首次切换的证书时间已过时，后续以实际服务证书的 `notAfter` 为准。

## 邮件与管理权限

找回密码邮件由 [`lib/auth/mail.ts`](../lib/auth/mail.ts) 选择腾讯云 SES、Resend 或禁用模式。环境变量名见 [`.env.example`](../.env.example)，正式值放在私有运行配置。腾讯云模板变量为 `code`、`expires`、`product`。发信地址、SES 地域、模板和审批状态需要在对应账号核对。变更后应使用授权测试邮箱验证实际收件和找回密码流程。

唯一技术管理员凭证由 `platform_owner` 指向。已有生产库中仅改种子值不能完成轮换，历史多人密钥创建、恢复接口已停用。涉及移交或轮换时先备份并按受控的服务器流程更新数据库凭证、运行配置和旧会话状态，再验证新凭证与恢复路径。项目负责人、审核员和伙伴按业务角色授权，无需获取技术管理密钥。

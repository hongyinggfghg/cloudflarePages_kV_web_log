# Cloudflare Pages 部署

博客与 Oyama's HRT Tracker 由同一个 Cloudflare Pages 项目发布。博客保留根路径和现有 Pages Functions；Tracker 的静态应用在 `/hrt/`，API 在 `/hrt/api/*`。Pages Function 会去掉 `/hrt` 前缀，再调用 Tracker 原有 API Worker 逻辑，因此不会覆盖博客的 `/api/*`。

## Pages 项目设置

在现有博客 Pages 项目中设置：

| 设置 | 值 |
| --- | --- |
| Root directory | `/`（仓库根目录） |
| Framework preset | None |
| Build command | `npm --prefix HRT-Tracker ci && npm --prefix HRT-Tracker run pages:build` |
| Build output directory | `pages-output` |
| Production branch | 你要发布的分支，例如 `new_tools` |

构建会把博客的静态文件与 Tracker 的 Vite 输出组装到 `pages-output/`；该目录是构建产物，已加入 `.gitignore`。Cloudflare Pages 从仓库根目录发现 `functions/`，所以不要把 Pages Root directory 改为 `HRT-Tracker`。Tracker 的客户端、PWA、深链接和 API 客户端均使用 `/hrt/` 前缀。

Cloudflare Pages 的 Build command 必须完整填写为 `npm --prefix HRT-Tracker ci && npm --prefix HRT-Tracker run pages:build`。如果部署日志显示 `No build command specified. Skipping build step.`，说明 Pages 未运行依赖安装和构建，随后 Functions 打包会因找不到 `jose`、`bcryptjs` 等 Tracker 依赖而失败。保存设置后重新部署。

在 Pages 项目的 **Settings → Functions** 中，设置兼容日期为 `2025-12-04` 或更新日期，并启用 `nodejs_compat`。
在 Cloudflare 控制台里这样设置：
1. 打开 Workers & Pages，选择博客对应的 Pages 项目。
2. 进入 Settings → Runtime
3. 在 Production 环境设置：
   - Compatibility date：2025-12-04
   - Compatibility flags：添加 nodejs_compat
4. 对 Preview 环境也设置相同值，然后保存。
5. 重新部署 Pages；兼容性设置会在新部署中生效。

## 创建 Tracker 数据资源

在本机进入 `HRT-Tracker` 目录，安装依赖、登录并创建数据库和头像桶：

~~~~bash
cd HRT-Tracker
npm ci
npx wrangler login
npx wrangler d1 create hrt-tracker-prod
npx wrangler r2 bucket create hrt-tracker-avatars
~~~~

D1 数据库已创建，`HRT-Tracker/wrangler.toml` 中的 `database_id` 已填写为 `1961f907-0670-4557-a640-e6725e6c0e88`**不要填这个ID**；R2 桶名为 `hrt-tracker-avatars`。首次创建 R2 桶前需在 Cloudflare Dashboard 启用 R2。创建后应用远端迁移：

~~~~bash
npm run wrangler:migrate:reconcile
npm run wrangler:migrate:remote
~~~~

`HRT-Tracker/wrangler.toml` 中的 D1/R2 配置用于运行迁移命令和独立本地 Worker。Pages 项目需在 **Settings → Bindings** 配置以下资源绑定（截图核对）：

| 类型 | Pages 变量名 | 资源 |
| --- | --- | --- |
| KV 命名空间 | `BLOG_KV` | `blog_kv` |
| KV 命名空间 | `HRT_KV` | 独立创建的 HRT 曲线设置 namespace，例如 `hrt_curve_settings` |
| KV 命名空间 | `log_01` | `log_01` |
| D1 数据库 | `DB` | `hrt-tracker-prod`（ID：`1961f907-0670-4557-a640-e6725e6c0e88`）**示例ID不要填这个** |
| R2 存储桶 | `AVATAR_BUCKET` | `hrt-tracker-avatars` |
| R2 存储桶 | `IMG_R2` | `blog-img` |



创建 HRT 曲线设置 namespace：

~~~~bash
npx wrangler kv namespace create HRT_KV
~~~~

将命令返回的 namespace ID 绑定到 Pages 项目的 `HRT_KV`，并在 Production 与 Preview 环境分别配置。升级时，首次使用 `ADMIN_TOKEN` 连接管理页会把旧版 `BLOG_KV` 中的曲线选择设置迁移到 `HRT_KV`；确认管理页能读取设置后，可按需清理 `BLOG_KV` 中旧的 `public_hrt_curves` 键。

## Pages 环境变量与密钥

在 **Settings → Variables and Secrets** 添加：

| 名称 | 类型 | 值 |
| --- | --- | --- |
| `TRUSTED_IP_SOURCE` | Variable | `cf` |
| `JWT_SECRET` | Secret | 至少 32 字符的随机密钥 |

PowerShell 可生成 32 字节的 JWT 密钥：

~~~~powershell
$jwtSecretValue = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))"
$jwtSecretValue
~~~~

只把该变量的值粘贴到 Cloudflare Secret，不要提交到仓库。`PUBLIC_APP_ORIGIN` 由 Pages Function 按当前 Pages 域名自动设为 `https://你的域名/hrt`，所以生产和预览部署都会生成正确的分享与配对链接。若启用内置管理员账号，再同时添加 `ADMIN_USERNAME` 和 `ADMIN_PASSWORD` 两个 Secret。

部署时不要复用或改名表中已有的绑定。若启用 Pages Preview 部署，为预览环境建立独立 D1/R2 资源，避免预览版本读写生产 Tracker 数据。

## 速率限制与定时清理

Pages Functions 支持 Tracker 使用的 D1、R2，但不支持其 Worker 专用的 Rate Limiting bindings 和 Cron Trigger。没有速率限制 binding 时，Tracker 会使用代码内的 isolate 级限流回退；该限制不会跨 Cloudflare 实例共享。对公开部署，建议在 Cloudflare Security → WAF 中为 `/hrt/api/*` 的登录、注册和管理接口设置 Rate Limiting Rules。

Pages 不会调用 Tracker Worker 的 `scheduled()` 清理任务，因此旧会话、过期分享等记录不会按原 Worker 的 6 小时计划自动清理；应用仍会按有效期检查记录。若需要定期清理和原生边缘限流，应保留一个只负责 Cron/限流的 Worker，或将整个 Pages 项目迁移为 Worker Static Assets 部署。

## 后续发布

提交到 Pages 项目的生产分支后，Cloudflare 会执行 Pages 构建命令，并在同一次部署中更新博客和 Tracker。新增 D1 migration 时，先在 `HRT-Tracker` 中运行远端迁移命令，再发布新代码。博客工具栏会自动链接到本站 `/hrt/`，无需填写独立 Worker 域名。

## 上游与署名

`HRT-Tracker/` 保留上游 MIT LICENSE 和完整源码。公开部署请保留上游要求的 [药代模型出处](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test)。Tracker 默认将医疗记录保存在浏览器本地；云备份和分享由用户显式启用。

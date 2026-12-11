# Cloudflare 部署方案

本仓库包含两个独立部署的站点：博客继续作为 Cloudflare Pages 项目运行；HRT-Tracker/ 是 Oyama's HRT Tracker 1.6.0。上游应用由 Cloudflare Worker 同时提供静态资源和 /api/*，并连接 D1、R2；不能只把它作为 Pages 静态子目录发布，否则 Worker API、数据库迁移与 PWA 不会正常工作。

## 部署结构

- 博客 Pages：仓库根目录，沿用现有 Pages Functions、BLOG_KV 和可选 IMG_R2 绑定。
- HRT Tracker Worker：同一 Git 仓库中的独立 Workers Builds 项目，Root directory 设为 HRT-Tracker。建议使用自己的子域名，例如 hrt.example.com。
- 首页工具卡当前链接到上游公开实例 https://hrt.mahiro.uk。部署自己的 Worker 后，把根目录 index.html 的工具卡链接改为你的 Worker 域名，并重新部署 Pages。

### 博客 Pages 设置

现有博客项目继续关联同一仓库的仓库根目录：Framework preset 选 None，Build command 留空，Build output directory 使用现有根目录设置（当前项目 README 给出的值是 /）。博客的 KV/R2 绑定和 Pages Functions 维持在原 Pages 项目中；HRT Worker 则在单独的 Workers Builds 项目中部署。
## 首次部署

### 1. 创建 Cloudflare 资源

在本机进入 HRT-Tracker 目录，安装依赖、登录并创建 D1 与 R2：

~~~~bash
cd HRT-Tracker
npm ci
npx wrangler login
npx wrangler d1 create hrt-tracker-prod
npx wrangler r2 bucket create hrt-tracker-avatars
~~~~

把 D1 命令输出的 database_id 填入 HRT-Tracker/wrangler.toml 的 [[d1_databases]] 区块，替换 REPLACE_WITH_YOUR_D1_DATABASE_ID。R2 桶名已设为 hrt-tracker-avatars；如果你创建了其他名称，也同步修改 bucket_name；第一次创建前要在 Cloudflare Dashboard 启用 R2。上游维护者的数据库 ID 已从配置移除，预览资源区块也已移除。

### 2. 迁移数据库并首次部署

继续在 HRT-Tracker 目录运行：

~~~~bash
npm run wrangler:migrate:reconcile
npm run wrangler:migrate:remote
npm run build
npx wrangler deploy
~~~~

部署后先检查 Wrangler 输出的 workers.dev 地址，确认页面和 /api 可访问。之后在 Cloudflare Dashboard → Workers & Pages → 该 Worker → Settings → Domains & Routes 添加自己的子域名。使用自定义域名时，建议在 Worker 的 Variables and Secrets 设置 PUBLIC_APP_ORIGIN=https://hrt.example.com，以便分享链接和通行密钥使用正确来源。

首次部署后设置登录签名密钥 JWT_SECRET。PowerShell 可以生成 48 字节随机值并交给 Wrangler：

~~~~powershell
$jwtSecretValue = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64'))"
$jwtSecretValue | npx wrangler secret put JWT_SECRET
~~~~

ADMIN_USERNAME 与 ADMIN_PASSWORD 是可选的内置管理员账号；只有准备启用时才同时配置这两个密钥。不要把任何密钥提交到仓库。

### 3. 配置自动部署

Cloudflare Dashboard → Workers & Pages → Create → Connect to Git，选择本仓库并设置：

| 设置 | 值 |
| --- | --- |
| Root directory | HRT-Tracker |
| Production branch | 当前生产分支（例如 main 或 new_tools） |
| Build command | npm ci && npm run build |
| Deploy command | npx wrangler deploy |

Workers Builds 会从指定 Root directory 运行构建和部署命令，并读取该目录中的 wrangler.toml。博客 Pages 仍使用现有 Pages 项目从仓库根目录发布。若 Workers Builds 项目有分支预览，在启用前先配置独立 preview D1、R2 与限流绑定；不要让预览版本接触生产数据。

## 后续更新

如果上游更新新增 migrations/ 迁移文件，在 HRT-Tracker 目录先运行下列命令，再部署新版代码：

~~~~bash
npm run wrangler:migrate:reconcile
npm run wrangler:migrate:remote
npm run build
npx wrangler deploy
~~~~

使用自动部署时，也要在发布前给生产 D1 执行新增迁移；不能只发布 Worker 代码而跳过数据库迁移。

## 上游与署名

HRT-Tracker/ 保留上游 MIT LICENSE 和完整源码。上游要求公开部署时保留原药代模型出处：[HRT-Recorder-PKcomponent-Test](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test)。该应用默认在浏览器本地保存医疗记录；云备份和分享由用户显式启用。
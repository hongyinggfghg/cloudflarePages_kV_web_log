# cloudflarePages_kV_web_log

一个**纯静态、零构建、零框架依赖**的无服务器个人博客系统：前端采用原生 HTML / CSS / JavaScript（Material Design 3 风格），后端基于 Cloudflare Pages Functions，文章与时间线数据存储在 Cloudflare Workers KV，并可选集成 Cloudflare R2 作为原生图床与外链服务。自带开箱即用的在线管理后台 `admin.html`。

**HRT-Tracker**部署见[CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md)
> 引用项目SmirnovaOyama/Oyama-s-HRT-Tracker | Reference the project SmirnovaOyama/Oyama-s-HRT-Tracker

---

## ✨ 功能特性

### 博客前端（`index.html`）
- **单页路由**：基于 Hash 的客户端路由，支持 `#/`（首页）、`#/archive`（归档）、`#/tools`（常用工具）、`#/about`（关于）与 `#/post/:id`（文章详情）。
- **Material Design 3 视觉与双主题**：内置亮/暗配色令牌，支持随系统偏好自动初始化及 View Transition 圆形扩散主题切换动画（偏好存于 `localStorage`）。
- **首页布局与视差动效**：Hero 区域支持指针视差几何装饰；支持置顶大卡片（`featured: true`，缺省取最新文章）。
- **检索与过滤**：支持按分类（`全部` / `前端` / `生活` / `game`）筛选、标题/摘要/标签实时模糊搜索与关键字高亮、`/` 快捷键快速聚焦搜索框、`Esc` 清空并失焦、侧栏标签云点击联动检索。
- **文章阅读体验**：
  - 自动提取 `h2` / `h3` 生成右侧目录（TOC），支持点击平滑跳转与滚动高亮追踪；
  - 顶部阅读进度条、字数与阅读时长估算、上一篇/下一篇切换；
  - `<pre>` 代码块自动封装为带语言标签与“复制”按钮的代码卡片，支持原生字符免手动转义渲染；
  - 本地互动：喜欢（带粒子动画，基数按热度计算）、书签收藏与分享链接复制（状态存于 `localStorage`）。
- **归档与关于页**：按年份倒序归档文章列表；关于页展示站点文章数、建站天数、时间线、常用工具标签与个人社交链接。
- **响应式与离线兜底**：桌面端侧边导航栏（Nav Rail）+ 移动端底部导航栏（Bottom Nav）；在 `file://` 本地直接打开或 KV 请求失败时自动回落使用 `script.js` 内置演示文章。

### 管理后台与图床（`admin.html` + `functions/`）
- **文章管理**：新建、覆盖更新（同 `id`）、载入云端文章编辑、删除；提供 HTML 快捷插入工具栏、实时字数/阅读时长统计、HTML 实时预览与 `Ctrl/Cmd + Enter` 快捷发布。
- **时间线管理**：直接在后台追加、行内编辑（支持取消）与删除关于页的时间线条目（自动按日期倒序排列）。
- **R2 图床管理（可选）**：支持点击选择、拖拽与全局 `Ctrl + V` 粘贴上传（光标在正文编辑区时自动插入 `<figure>` 标签）；支持游标分页加载、复制外链 / Markdown、插入正文、设为封面及删除；兼容 PicGo / ShareX 第三方上传。
- **一键备份**：将云端全部文章与时间线打包导出为 `hongyun-blog-backup-YYYY-MM-DD.json`。

---

## 🏗️ 系统架构

```text
浏览器
 ├── 静态页面：index.html / style.css / script.js / admin.html  ← Cloudflare Pages
 │
 ├── 博客数据接口（functions/api/） ──► Workers KV (BLOG_KV / HRT_KV)
 │    ├── GET    /api/posts             ├─ 键 posts    : 文章 JSON 数组
 │    ├── POST   /api/post              └─ 键 timeline : 时间线 JSON 数组
 │    ├── DELETE /api/post?id=xxx
 │    ├── GET    /api/timeline
 │    ├── POST   /api/timeline
 │    ├── PUT    /api/timeline
 │    └── DELETE /api/timeline?i=idx
 │
 └── 图床服务（可选，functions/api/ & functions/images/） ──► R2 Bucket (绑定名: IMG_R2)
      ├── POST   /api/upload            ├─ 对象键: img/YYYY/MM/<timestamp>-<rand>.<ext>
      ├── DELETE /api/upload?key=xxx    └─ 读写分离：通过本站 /images/* 或 IMG_CDN_URL 访问
      ├── GET    /api/images
      └── GET    /images/*              (带 ETag / 强缓存 / CSP 沙箱头)
```

---

## 📁 目录结构

```text
.
├── index.html                                                # 博客前端单页入口
├── style.css                                                 # Material Design 3 前端样式
├── script.js                                                 # 前端路由、渲染、搜索、主题、互动与 KV 拉取逻辑
├── admin.html                                                # 独立在线管理后台（发布 / 图床 / 时间线 / 备份）
├── 1788099527648d80cbcbd6b06cbe7049e24d46d24d8a580a2.jpg     # 站点头像与 Favicon
├── functions/
│   ├── api/
│   │   ├── posts.js                                          # GET /api/posts
│   │   ├── post.js                                           # POST / DELETE /api/post
│   │   ├── timeline.js                                       # GET / POST / PUT / DELETE /api/timeline
│   │   ├── upload.js                                         # POST / DELETE /api/upload（上传/删除 R2 图片）
│   │   └── images.js                                         # GET /api/images（R2 图片列表游标分页）
│   └── images/
│       └── [[path]].js                                       # GET /images/*（从 R2 读取图片并返回）
├── LICENSE                                                   # MIT 开源协议
└── README.md                                                 # 项目说明文档
```

---

## 🚀 部署到 Cloudflare Pages

### 1. 创建存储资源

1. **Workers KV（必选）**  
   在 Cloudflare Dashboard 进入 **Workers & Pages → KV → Create namespace**，分别创建博客数据和 HRT 曲线设置命名空间：
   ```bash
   npx wrangler kv namespace create BLOG_KV
   npx wrangler kv namespace create HRT_KV
   ```
   `BLOG_KV` 保存文章与时间线；`HRT_KV` 单独保存首页公开显示的 HRT 曲线选择，不要将两个绑定指向同一命名空间。
2. **R2 存储桶（可选）**  
   若需要使用内置图床，进入 **R2 → Create bucket** 创建桶（如 `blog-img`）：
   ```bash
   npx wrangler r2 bucket create blog-img
   ```
   > 提示：开通 R2 需要绑定支付方式（享有免费额度）。如果暂不需要图床，可跳过此步，文章与时间线功能不受影响，文章封面可通过外链 URL 或内置分类自动配图展示。

### 2. 创建 Pages 项目

任选其一：
- **Git 仓库关联部署**：在 Cloudflare Pages 中关联本仓库，**Root directory** 使用仓库根目录，**Build command** 设置为 `npm --prefix HRT-Tracker ci && npm --prefix HRT-Tracker run pages:build`，**Build output directory** 设置为 `pages-output`。完整的 Tracker 绑定与兼容性设置见 [Cloudflare Pages 部署说明](CLOUDFLARE_DEPLOYMENT.md)。
- **Wrangler CLI 直传**：
  ```bash
  npm --prefix HRT-Tracker ci
  npm --prefix HRT-Tracker run pages:build
  npx wrangler pages deploy pages-output
  ```

### 3. 配置绑定与环境变量

在 Pages 项目的 **Settings → Bindings / Environment variables** 中配置（建议生产环境与预览环境均配置）：

| 类型 | 变量名 | 必填 | 说明 |
|---|---|:---:|---|
| KV namespace binding | `BLOG_KV` | ✅ | 绑定第 1 步创建的 KV 命名空间 |
| KV namespace binding | `HRT_KV` | ✅ | 绑定第 1 步创建的独立 HRT 曲线设置命名空间 |
| R2 bucket binding | `IMG_R2` | 可选 | 绑定第 1 步创建的 R2 存储桶（启用图床时必填） |
| Environment variable | `ADMIN_TOKEN` | ✅ | 后台管理与写接口鉴权密码（建议设为高强度随机串） |
| Environment variable | `IMG_CDN_URL` | 可选 | 绑定到 R2 桶的自定义域名（如 `https://img.example.com`），不填则默认走本站 `/images/` |

`functions/` 目录会被 Cloudflare Pages 自动识别为边缘函数，无需额外构建脚本。

### 4. 本地开发与预览

使用 Wrangler 在本地同时模拟 Pages 静态资源、Functions、KV 与 R2：

```bash
npx wrangler pages dev . --kv BLOG_KV --kv HRT_KV --r2 IMG_R2 --binding ADMIN_TOKEN=your-local-password
```

若升级前曾在 `BLOG_KV` 保存 HRT 曲线选择，首次使用带有 `ADMIN_TOKEN` 的管理页连接时会将该设置迁移到 `HRT_KV`；博客文章和时间线仍留在 `BLOG_KV`。

也可以直接双击打开 `index.html`（`file://` 协议），前端会自动跳过接口请求并展示 `script.js` 中的内置演示文章。

---

## 🛠️ 后台使用指南（`admin.html`）

部署后访问 `https://你的域名/admin.html`（页面已设置 `noindex`，且源码不含任何密码）：

1. **连接设置**：在 `http(s)://` 下打开时，`API 地址` 会自动填入当前站点 `origin`，并在页面加载时自动尝试拉取云端文章、时间线与图床图片；输入 `ADMIN_TOKEN` 后可点击“测试连接”。开启“记住密码”会将密钥保存在当前浏览器的 `localStorage` 中。
2. **发布与更新文章**：
   - `文章 ID`、`标题`、`正文（HTML）` 为后台表单必填项；
   - 使用已有 `id` 发布即为**覆盖更新**；点击右侧“云端文章”列表的编辑按钮即可一键载入表单修改；
   - 支持点击工具栏快捷包裹选中文本、开关“预览”、快捷键 `Ctrl+Enter`（macOS 为 `Cmd+Enter`）快速发布。
3. **封面设置**：可在“封面图片”栏填写外链 URL、点“上传”直接传图并填入、点“图库”从右侧已上传网格中点选一张，或点“恢复默认”清空自定义封面。
4. **R2 图床操作**：
   - 支持点击上传框、拖拽图片文件（可多选）或页面任意位置 `Ctrl+V` 粘贴剪贴板截图；若粘贴时焦点在正文输入框内，会自动插入 `<figure>` HTML；
   - 悬停图片卡片可进行：复制链接、复制 Markdown、插入正文、删除操作；图片超过 1000 张时底部显示“加载更多”分页按钮。
5. **时间线与备份**：右侧“时间线”卡片支持追加、行内修改与删除；“备份”卡片支持导出全部文章与时间线的 JSON 文件。

### 第三方图床工具对接（PicGo / ShareX）

- **PicGo（自定义 Web 图床）**：
  - API 地址：`https://你的域名/api/upload`
  - 请求方式：`POST`
  - 表单字段：`file`
  - 请求头：`X-Admin-Token: 你的ADMIN_TOKEN`
  - JSON 路径：`url`（注：接口响应根对象为 `{"ok": true, "url": "...", "key": "...", "size": ..., "contentType": "..."}`；`admin.html` 内折叠提示写为 `data.url`，请以实际所用 PicGo 插件的响应解析规则为准）
- **ShareX（自定义上传器）**：
  - Method：`POST`
  - URL：`https://你的域名/api/upload`
  - Headers：`X-Admin-Token` = `你的ADMIN_TOKEN`
  - Body：`Form data (multipart/form-data)`，文件字段名 `file`（接口也支持直接以 `image/*` 发送原始图片二进制，可选 `?filename=` 参数保留扩展名）

---

## 📝 数据结构与写作语法

### 1. 文章数据结构（KV 键：`posts`）

所有文章以 JSON 数组保存在 `BLOG_KV` 的 `posts` 键中，每次写入按 `date` 字段倒序排列：

```json
{
  "id": "hello",
  "title": "hello",
  "excerpt": "你看到这个时kv容器已经死了",
  "category": "前端",
  "tags": ["Workers", "KV", "前端"],
  "date": "2026-08-20",
  "content": "<h2>你好</h2><p>正文是一段 HTML。</p>",
  "heat": 51,
  "featured": true,
  "seed": "kvblog",
  "cover": "https://example.com/my-cover.jpg"
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|:---:|---|
| `id` | string | ✅ | 文章唯一标识，对应路由 `#/post/:id`；同 `id` 再次发布覆盖原文章 |
| `title` | string | ✅ | 文章标题 |
| `date` | string | ✅ | 发布日期（`YYYY-MM-DD`），用于排序、归档与统计；后台表单默认填入当天 |
| `content` | string | 后台必填 | 正文 HTML 字符串（`admin.html` 提交前校验非空；后端 `/api/post` 仅校验 `id`/`title`/`date`） |
| `category` | string |  | 分类，内置 `前端` / `生活` / `game` |
| `excerpt` | string |  | 列表摘要；后台留空时自动去除 HTML 标签与空白后截取前 60 字 |
| `tags` | string[] |  | 标签数组；后台留空时默认为 `["未分类"]` |
| `heat` | number |  | 热度值（后台默认 `20`），用于侧栏“热门文章 Top 4”排序；文章页基础喜欢数为 `Math.max(8, Math.round((heat || 40) / 5))` |
| `featured` | boolean |  | 为 `true` 时优先作为首页置顶大卡片展示 |
| `seed` | string |  | 默认封面锁定种子，留空则取 `id` |
| `cover` | string |  | 自定义封面图 URL；仅在首页置顶大卡片与文章列表卡片显示，详情页不展示封面 |

> **自动封面回落规则**：当 `cover` 为空时，前端会按分类关键词从 `loremflickr.com` 生成固定封面（`前端` → `computer,keyboard`，`生活` → `city,nature`，`game` → `game,military`，其他分类 → `landscape`），并使用 `seed` 计算哈希锁定图片。

### 2. 时间线数据结构（KV 键：`timeline`）

以 JSON 数组保存在 `BLOG_KV` 的 `timeline` 键中，后端新增或修改时自动按 `date` 倒序排列：

```json
[
  { "date": "2026-09-10", "text": "第一次用 KV 发文" },
  { "date": "2026-08-16", "text": "建站" }
]
```

### 3. 正文 HTML 写作语法

正文支持标准 HTML 标签，前端对其中的结构做以下增强处理：

- **自动目录（TOC）**：`<h2>...</h2>` 与 `<h3>...</h3>` 会自动提取生成文章右侧导航目录。
- **代码块（免手动转义）**：
  ```html
  <pre data-lang="js"><code>const ok = 1 < 2 && 3 > 2;
  console.log(ok);</code></pre>
  ```
  - 前端与后台预览都会将 `<pre><code>` 内部按纯文本重新转义渲染，无需手动将 `<`、`>`、`&` 写成 HTML 实体；
  - `data-lang` 显示在代码卡片左上角（省略时默认显示 `text`），并自动附带一键复制按钮。
- **常用排版标签**：`<p>`、`<strong>`、`<code>`、`<blockquote>`、`<ul><li>...</li></ul>`、`<figure><img src="..." alt="..." loading="lazy"><figcaption>...</figcaption></figure>`、`<a href="..." target="_blank" rel="noopener">...</a>`。
- **统计规则**：字数为正文剥离 HTML 标签与空白字符后的长度；阅读时长按每分钟 400 字四舍五入计算（最少 1 分钟）。

---

## 🔌 API 接口参考

所有接口返回 JSON（`/images/*` 返回图片流），均已开启 CORS（`Access-Control-Allow-Origin: *`）。

| 方法 | 路径 | 鉴权方式 | 说明 |
|---|---|---|---|
| `GET` | `/api/posts` | 无 | 读取 KV `posts` 数组（空时返回 `[]`） |
| `POST` | `/api/post` | `X-Admin-Token` | 新建或按 `id` 覆盖更新文章，返回 `{ ok, action, total }` |
| `DELETE` | `/api/post?id=xxx` | `X-Admin-Token` | 删除指定 `id` 文章，返回 `{ ok, total }`（不存在返回 `404`） |
| `GET` | `/api/timeline` | 无 | 读取 KV `timeline` 数组 |
| `POST` | `/api/timeline` | `X-Admin-Token` | 追加时间线 `{ date, text }`，返回 `{ ok, total }` |
| `PUT` | `/api/timeline` | `X-Admin-Token` | 按索引更新 `{ i, date, text }`，返回 `{ ok, total }` |
| `DELETE` | `/api/timeline?i=0` | `X-Admin-Token` | 按索引删除条目，返回 `{ ok, total }` |
| `POST` | `/api/upload` | `X-Admin-Token` / `Bearer` / `?token=` | 上传图片到 R2，支持 `multipart/form-data`（优先取 `file` 字段）或 `image/*` 原始二进制（可选 `?filename=`）；单张上限 20MB，支持 `jpg/png/gif/webp/avif/bmp/ico`，返回 `{ ok, url, key, size, contentType }` |
| `DELETE` | `/api/upload?key=img/...` | `X-Admin-Token` / `Bearer` / `?token=` | 删除 R2 中指定图片（`key` 须以 `img/` 开头），返回 `{ ok: true }` |
| `GET` | `/api/images` | `X-Admin-Token` | 列出 R2 中 `img/` 前缀的图片，支持 `?cursor=` 分页（单页最多 1000 条），按创建时间键倒序返回 `{ images, truncated, cursor }` |
| `GET` | `/images/<key>` | 无 | 公开访问层，从 R2 读取图片并响应 `Cache-Control: public, max-age=31536000, immutable`、`ETag`（支持 `304`）、`X-Content-Type-Options: nosniff` 与 `Content-Security-Policy` 沙箱头 |

---

## 🎨 个性化自定义

| 自定义项 | 修改位置 |
|---|---|
| 站点标题与元信息 | `index.html` 的 `<title>`、`<meta name="description">`、`.brand-name`、`.site-footer`，以及 `script.js` 顶部的 `SITE_TITLE` |
| 跨站 API 基地址 | `script.js` 顶部的 `API_BASE`（前后端同域留空即可） |
| 建站日期 | `script.js` 顶部的 `SITE_START`（计算“建站天数”），以及 `index.html` 中的对应文案 |
| 首页 Hero 与关于页内容 | `index.html` 的 `.hero`、`.home-aside` 与 `#view-about` 区块 |
| 分类选项与图标/封面词 | `admin.html` 的 `<select id="pCat">` 与校验列表（第 570 行），同步更新 `script.js` 的 `CATEGORY_ICON` 与 `CAT_IMG` |
| 主题色系与字体 | `style.css` 与 `admin.html` 顶部的 `:root` / `[data-theme="dark"]` CSS 变量 |
| 头像与 Favicon | 替换根目录 `.jpg` 图片，并同步更新 `index.html` 与 `admin.html` 中的引用路径 |
| 离线兜底演示文章 | `script.js` 顶部的 `POSTS` 数组 |

---

## 🔒 安全说明

- `admin.html` 本身不包含任何硬编码密码，可安全托管在公开的 Cloudflare Pages 站点；开启“记住密码”时密钥仅保存在使用者本地浏览器的 `localStorage`。
- 所有数据写入与管理接口均在 Cloudflare Pages Functions 服务端校验 `env.ADMIN_TOKEN`，前端无法读取环境变量。
- `GET /api/posts` 与 `GET /api/timeline` 默认允许跨域读取（`Access-Control-Allow-Origin: *`）；如需限制第三方站点调用，可修改 `functions/api/*.js` 顶部的 `CORS` 配置。

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。

## Oyama's HRT Tracker 集成

上游应用源码、MIT 许可证和运行所需资源已集成在 [HRT-Tracker/](HRT-Tracker/)。Tracker 构建后发布在本站 Pages 的 `/hrt/`，API 由 Pages Function 转发到集成的 Tracker Worker 逻辑；博客已有的根目录和 API 路由保持不变。D1、R2、Pages 构建、兼容性设置和限流注意事项见 [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md)。公开部署请保留上游要求的 [药代模型出处](https://github.com/LaoZhong-Mihari/HRT-Recorder-PKcomponent-Test)。

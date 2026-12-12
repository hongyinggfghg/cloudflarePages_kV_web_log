# 🗺️ HRT-Tracker 项目地图

> 生成时间：2026-12-12 · 基于 `d:\Git\cloudflarePages_kV_web_log\HRT-Tracker`（v1.6.0）
> 权威参考：[docs/AI-GUIDE.md](HRT-Tracker/docs/AI-GUIDE.md) —— 代码与文档冲突时以代码为准

---

## 0. 项目定位

**Oyama's HRT Tracker** —— 隐私优先的激素替代疗法（HRT）记录 + 药代动力学（PK）模拟器。

- **本地优先**：剂量、化验、体重、库存记录默认存在浏览器 `localStorage`
- **端到端加密**：云备份与分享快照在浏览器内加密，服务器只存密文与路由元数据
- **双模式**：feminizing（雌二醇 + 环丙孕酮）/ masculinizing（睾酮），可记录无血药模型的外加药物
- **9 种语言**：zh、zh-TW、yue、en、ja、ko、ru、tr、uk
- **4 种部署形态**：PWA、Tauri 桌面、Cloudflare Worker、Docker 自托管
- **产品红线**：非医疗建议、无遥测、无广告、免订阅、MIT License

---

## 1. 系统总览

```
Browser / PWA ──HTTPS──┐
Desktop (Tauri) ───────┼─→ Cloudflare Worker (worker.ts + src/server/routes) ── D1 (元数据+密文)
hrt-tool (HTTPS) ──────┘         │
hrt-tool (raw hrt/1) ──→ hrt-server (Node 22, 可选) ──→ Worker
                                 └── R2 (头像)
```

两个半独立的半边：

| 半边 | 位置 | 职责 |
|---|---|---|
| **浏览器端** | `src/`、`src/domain/` | React UI、localStorage、PK 模型、校准、客户端加密、导入导出 |
| **服务端** | `worker.ts` + `src/server/routes/` | 静态资源、`/api/*`、认证、限流、D1/R2、定时清扫 |

**跨端共享纯 TS 模块**（禁止 React/DOM/Worker API）：`backupPolicy.ts`、`passwordStrength.ts`、`shareExpiry.ts`、`shareSnapshotSchema.ts`、`communityVote.ts`

**核心架构约束**

1. 本地优先——新增"上传健康数据"功能必须有用户显式选择
2. 端到端加密——Worker 收不到口令或明文快照
3. 无路由库——导航是 `src/hooks/useAppNavigation.ts` 的 `currentView` 状态机，唯一路径路由是 `/share`
4. 无 SSR——Worker 只服务构建产物 `dist/`

---

## 2. 仓库根目录速览

### 入口与共享模块（根级）

| 文件 | 职责 |
|---|---|
| `index.tsx` | 浏览器入口：SW 更新、防捏合缩放、`replaceJournal` 恢复 |
| `src/App.tsx` | 仅 Provider 组合 `<AppProviders><AppContent/></AppProviders>` |
| `worker.ts` | Worker 唯一入口：静态资源 + 中间件 + `/api/*` 分发 + `scheduled()` |
| `logic.ts` | PK 模型兼容门面，功能实现全部在 `src/domain/`，逐符号再导出 |
| `toolApi.ts` | `/api/tool/v1/*` 契约：版本、登录字段、快照路由 |
| `requestInput.ts` | 客户端 IP 提取与有界 JSON 请求体读取 |
| `workerUtil.ts` | `json()`/`error()`、SHA-256、hex/base64、常数时间比较 |
| `contentStore.ts` | 内容行 SQL（网站 + 工具 API 共用）与保留期清理 |
| `shbg.ts` | 默认模拟用 SHBG 结合常数 + 可选动态周转模型（纯函数，未接 UI） |

### 策略/协议根模块

| 文件 | 职责 |
|---|---|
| `backupPolicy.ts` | 云备份大小上限、版本数、保留期（客户端与 Worker 共用） |
| `backupEnvelope.ts` | 备份信封（加密包结构） |
| `passwordStrength.ts` | 密码长度/字节限制与强度估计（双端共用） |
| `shareExpiry.ts` | 分享链接过期边界与一年安全窗口（双端共用） |
| `shareSnapshotSchema.ts` | 从不可信输入重建/校验分享快照（双端共用） |
| `f2f.ts` | F2F 队列注册表：席位、成员密钥、CLI 码、托管信封 |
| `f2f.ts` + `communityVoteServer.ts` | `/api/vote` 处理器与社区投票规则 |
| `hrtPairing.ts` | `hrt://` 配对、设备指纹、挂起、可信 IP |
| `communityVote.ts` | 投票常量、选项 id、窗口、计票规则（页面与 Worker 共用） |

---

## 3. 前端源码地图

### 入口与应用壳 `src/app/`

| 文件 | 职责 |
|---|---|
| `AppProviders.tsx` | Provider 栈 + `/share` 路由判定；分享页不挂载账户/同步/本地数据层 |
| `AppContent.tsx` | 调 `useAppShell()` 渲染 `AppViews` |
| `useAppShell.ts` | 中枢：数据、导航、偏好、云同步、备份动作、plan 日志、视图守卫 |
| `AppViews.tsx` | 视图切换、侧栏/底导、站点公告、更新提示、引导、密码提示 |
| `useAccountFlows.ts` | 账户流程（登录注册等） |
| `useAppPreferences.ts` | 本地偏好（主题、语言、显示项等） |
| `useBackupActions.ts` | 备份动作封装 |
| `usePlanLog.ts` | 计划（plan）日志记录 |
| `guards.tsx` | 视图失效守卫（登出/dev 关闭时跳离） |

### 数据与状态流 `src/hooks/`

| 文件 | 职责 |
|---|---|
| `useAppData.ts` | **中心数据 Hook**：按 `账户|HRT模式` 命名空间读写 localStorage，跑模型，暴露全部 CRUD |
| `useCloudSync.ts` | 加密修订双端同步（拉取/对账/推送）；全量副本 ≤2MiB、保留 5 版 |
| `useLiveShareSync.ts` | 实时分享更新 |
| `useAppNavigation.ts` | `ViewKey`/`currentView`/`VIEW_ORDER`/`VIEW_TAB` 导航状态机 |
| `navHistory.ts` | 浏览器 History API 集成（Back 栈 + 滚动恢复） |
| `useSlidingMark.ts` | 滑动标记（消毒记录标记） |
| 其他 | `useElementSize`、`useEscape`、`useAppData` 等 |

### Domain 领域层 `src/domain/`（PK 核心）

```
src/domain/
├── index.ts            # 公共 API，逐符号再导出（不泄漏内部助手）
├── constants.ts        # 模型常量：酯类、给药途径、PK 默认参数、范围校验
├── types.ts            # HRTMode、DoseEvent、SimulationResult、LabResult、LabAssay、PKCustomParams
├── advisories.ts       # 剂量/激素水平建议（DoseAdvisory）
├── crypto.ts           # 云包加解密、压缩、密钥派生（CloudBundle）
├── dispatch.ts         # 生物利用度乘数分发
├── labs.ts             # 化验单位换算（pg/mL↔pmol/L、ng/dL）、E2 PK 采样偏移
├── pkSandbox.ts        # PK 沙箱：模型列表、事件构建、逐步推导计算
├── calibration/        # 校准：bayes、estimators、legacy(ekf/mipd)、mcmc、routeCurves、types
├── features/           # 特征模块：amenorrhea/assay/bodyComp/fiveAlpha/gnrh/gonadectomy/hct/hpg/lipids/popPK/testosterone/vte
├── shared/             # activeParams(参数覆盖)、amounts、eventModel、gel、math、module、params、patch、pellet
└── simulation/         # simulate：interpolate(浓度插值)、runSimulation、transmascIntegration
```

**给药途径与剂型**

| 模式 | 途径 | 模块 |
|---|---|---|
| transfem | 注射（苯甲酸/戊酸/环丙酸/庚酸/十一酸）、口服、舌下、凝胶、贴片 | `transfem/e2-*`、`cpa-oral`、`bica-oral` |
| transmasc | 注射（环丙酸/庚酸/十一酸）、凝胶、贴片、鼻喷、口服、皮下、植入丸 | `transmasc/t-*` |
| 无模型 | 螺内酯、比卡鲁胺、醋酸甲羟孕酮、雷洛昔芬、亮丙瑞林、曲普瑞林（记录但不画曲线） | `UNMODELLED_DRUGS` |

**校准方法**：`off / ekf / ou_kalman / mipd / bayes`（贝叶斯走 MCMC 采样）

**模型修改铁律**：变更须引用来源（论文/标签/上游 HRT-Recorder-PKcomponent-Test）；不得为通过测试而调参；测试是证据而非目标。

### 页面 `src/pages/`（每屏一文件，懒加载）

| 分组 | 页面 |
|---|---|
| 核心记录 | Home、History、Lab、Plan、Forecast、Supplies |
| 设置 | Settings、AppearanceSettings、LanguageSettings、HRTModeSettings、WeightSettings、AgeSettings、PKParams、ExportSettings、ImportSettings、TransparencySettings、Credits、CommunityVote、Disclaimer |
| 账户与安全 | Account、ChangePassword、DeleteAccount、EditProfile、EditAvatar、Sessions、TwoFactor、HrtSecurity、F2f、Admin（`src/pages/admin/`） |
| 公开/引导 | PublicShare（急切）、Onboarding（急切） |
| 开发者/彩蛋 | CatStates、MilkTeaEasterEgg（仅 dev 模式） |
| 其他 | ModelGuide、CalibrationGuide、PKDemos、PKCalculationSandbox、PKVisualization、Simulator、StorageDiagnostics、Lab |

新增页面的五处登记：`ViewKey` → `VIEW_ORDER` → `VIEW_TAB` → `lazyPages.ts` → `AppViews.tsx` 渲染分支。

### 组件 `src/components/`（约 70 个）

- **剂型表单** `dose_form/`：Gel、Injection、Oral、Patch、Sublingual 字段 + 凝胶换算器 + 快捷剂量按钮
- **图表**：ForecastChart、ModelChart、ResultChart、DoseHeatmap、CalibrationPlot、LevelRail、OnboardingCurve
- **杂项 UI**：BottomNav、Sidebar、Tabs、Switch、Segmented、Stepper、DateTimePicker、CustomSelect、Dialog、Prompt 系列
- **彩蛋/装饰**：PixelCat、PixelLights、PixelSnow、Doodle 系列（Dose/Log/Update/Vial/Calibration）
- **其他**：AnimatedNumber、RollingNumber、ErrorBoundary、SavePicture（导出图）、GuideArticle（文章渲染）

### Contexts、i18n、路由

| 目录 | 内容 |
|---|---|
| `src/contexts/` | AuthContext、DialogContext、HRTModeContext、LanguageContext、PixelCatContext |
| `src/i18n/locales/` | en、ja、ko、ru、tr、uk、yue、zh、zh-TW（UI 字符串包） |
| `src/i18n/` | `translations.ts`（聚合器）、`share.ts`（分享页文案）、`locale.ts`（探测） |
| `src/routes/lazyPages.ts` | 懒加载 + `lazyWithRetry`（chunk 重试）；Home/Onboarding/PublicShare 急切 |
| `src/data/` | developers.ts（致谢墙）、pkReferences.ts（文献）、updates.ts（更新日志数据） |

### Utils 工具 `src/utils/`（30+ 工具）

- **备份链**：`backupState.ts`（存储形状与旧键迁移）、`backupBundle.ts`（完整备份包）、`backupImport.ts`（合并/替换）、`backupWarnings.ts`（兼容性警告）、`backupEnvelope`/`backupPolicy`
- **同步**：`syncMerge.ts` 门面 + `utils/sync/`（tombstones、normalize、merge、fingerprint）
- **记录清洗**：`cleanDose.ts`、`recordMerge.ts`、`replaceJournal.ts`（原子替换日记）
- **校准/图表**：`calibrationAxis.ts`、`chartGeometry.ts`、`chartPicture.ts`、`levelPicture.ts`
- **单位**：`clinicalUnit.ts`、`gelUnits.ts`
- **计划/库存**：`plan.ts`、`planCalendar.ts`、`regimen.ts`、`regimenText.ts`
- **安全/杂项**：`cryptoCompat.ts`、`storageRecovery.ts`、`storageDiagnostics.ts`、`sessionCleanup.ts`、`authError.ts`

---

## 4. 服务端地图

### 入口 `worker.ts`

- 服务 `dist/`（ASSETS 绑定）
- 中间件：安全头 → CORS → 限流 → JWT 门禁
- 有序 `fetch` 分发 `/api/*`
- `scheduled()`：每 6h 清扫过期会话、分享、WebAuthn challenge、F2F 队列

### 路由分组（`src/server/routes/`）

| 分组 | 前缀/示例 | 主代码 |
|---|---|---|
| 公共 | transparency、notice、vote、donation、avatar GET、tool version | `public.ts` |
| 分享访问 | `POST /api/shares/access` | `sharesAccess.ts` |
| 认证 | register、login、`/api/tool/v1/login`、passkey | `auth.ts` |
| 用户资料 | profile、password、DELETE me、avatar | `userProfile.ts` |
| 会话 | `/api/user/sessions` | `sessions.ts` |
| 双因素 | `/api/user/2fa*` | `twoFactor.ts` |
| Passkey | `/api/user/passkeys*` | `passkeys.ts` |
| 分享 | shares、shares/live、shares/keys | `shares.ts` |
| 内容 | `/api/content` | `content.ts` |
| 管理 | `/api/admin/*` | `admin.ts` |
| 社区投票 | vote/me、POST vote | `communityVoteServer.ts` |
| 工具 | `/api/tool/v1/*` | `toolApi.ts` |
| F2F | `/api/f2f/*` | `f2f.ts` |
| HRT 配对 | `/api/hrt/*` | `hrtPairing.ts` |

### 服务端基础设施（`src/server/`）

| 文件 | 职责 |
|---|---|
| `env.ts` | Worker `Env`（绑定类型） |
| `rateLimit.ts` | Workers Rate Limiting 绑定封装；无绑定时回退每隔离内存限流 |
| `security.ts` | 常数时间比较等安全助手 |
| `totp.ts` | TOTP 双因素 |
| `webauthn.ts` + `webauthnChallenges.ts` | WebAuthn 与 challenge 管理 |
| `stepUp.ts` | 敏感操作升级认证 |
| `loginDevice.ts` | 登录设备 pass |
| `storageBudget.ts` | 存储预算 |
| `trocador.ts` | 捐赠（Trocador 聚合） |
| `donation.ts` | 捐赠设置 |
| `notice.ts` | 网站公告 |
| `shareHelpers.ts` / `shareConstants.ts` | 分享助手与常量（大小/过期/来源） |
| `userHelpers.ts` | 用户操作助手（含删除日志） |
| `validation.ts` | 用户名/密码/管理员保留名校验 |

### Worker 陷阱（重要）

1. **不从 `worker.ts` 导出纯值**——Workerd 视每个命名导出为入口点，纯值导出会拒绝启动（故 `requestInput.ts` 独立成模块）
2. **路由顺序敏感**——公共/未认证路由在 JWT 检查前；新增路由放进 `worker.ts` 对应分发块
3. **D1 访问按 `user_id` 作用域**——永远不信任客户端提供的 user id
4. **管理元为环境变量配置**——`ADMIN_USERNAME`/`ADMIN_PASSWORD`，无提升路由
5. **限流配置在 `wrangler.toml`**——新端点若需新类别加绑定并加前缀 key
6. **Preview 绑定独立**——`[[previews.*]]` 指向预览 D1/R2/限流，勿指向生产

---

## 5. 服务端客户端边界 `src/services/`

| 文件 | 职责 |
|---|---|
| `apiClient.ts` | `apiFetch`、`ApiError`（稳定 code）、401 → `UNAUTHORIZED_EVENT` |
| `auth.ts` | 登录、注册、会话、2FA、passkey、设备 pass |
| `cloud.ts` | 加密云备份 CRUD |
| `sharing.ts` | 分享创建/访问/实时更新/密钥轮换 |
| `shareCrypto.ts` | 分享链接密钥派生 + AES-GCM 加解密 |
| `shareSnapshot.ts` | 快照构建与校验（对共享 schema） |
| `export.ts` | 用户导出数据 |
| `hrt.ts` | `hrt://` 配对与能力调用 |
| `f2f.ts` | F2F 队列、密钥、CLI 码调用 |
| `notice.ts` / `admin.ts` | 公告 / 管理 API |
| `boundedDecompression.ts` | 有界解压缩 |

> **分享密钥绝不上传服务器**——只存在于 `/share#<token>.<key>` URL 片段，浏览器不发该片段。

---

## 6. 存储、备份与分享

### localStorage 数据流

```
useAppData (按 owner|mode 命名空间)
   ├─ 记录写入 localStorage（命名空间 key）
   ├─ backupState.ts 定义形状 + 旧键迁移
   ├─ backupBundle.ts 构建完整备份（.back/JSON）
   ├─ backupImport.ts 合并/替换导入
   └─ utils/sync/（tombstones/normalize/merge）→ syncMerge.ts
```

- 账户命名空间 `local`（本地未登录）；登录后 `用户id|mode`
- 兼容性契约：旧备份必须能导入；新备份给警告不清数据（验收向量见 `docs/backup-schema-audit/BACKUP_TEST_VECTORS.md`）
- 云修订：全量副本，≤2MiB，保留 5 版，按代际/时界保留

### 分享链路

```
浏览器加密快照 ──token──→ Worker（只存密文信封）
密钥在 /share#<token>.<key> 片段，绝不触网
查看方解密后先过 shareSnapshotSchema 校验再渲染
```

---

## 7. 数据库迁移（D1）`migrations/`

| 版本 | 内容 |
|---|---|
| 0000 | 基础表 |
| 0001–0003 | dosage shares、live shares、content 索引 |
| 0004 | site notice |
| 0005–0008 | TOTP 列、加密 shares、分享密码退避、登录退避 |
| 0009 | HRT 配对 |
| 0010–0012 | F2F 队列、托管、CLI 码 |
| 0013 | 社区投票 |
| 0014–0017 | 存储预算、纪念账户、捐赠地址、Trocador |
| 0018 | 清理明文 shares |
| 0019–0020 | WebAuthn challenge、HRT 设备 PQ（后量子） |

**规则**：新增编号文件，绝不要编辑已发布的迁移。本地/远程/Docker 三种应用方式见 `package.json` 的 `wrangler:migrate:*` 脚本。

---

## 8. 部署与工程化

### 部署形态

| 形态 | 说明 |
|---|---|
| Cloudflare Pages/Worker | 官方托管 `hrt.mahiro.uk`；`npm run pages:build` |
| Tauri 桌面 | `src-tauri/`（Rust 2.x），复用同一 Web 构建，非第二前端；macOS/Windows |
| Docker | `Dockerfile` + `compose.yaml` + `docker/`（entrypoint、reconcile.mjs 迁移对账） |
| hrt-server | Node 22 原始 `hrt/1` 协议 TLS 适配器（可选，`HRT_RAW_ENABLED=1` 启用） |

### CI / 质量

| 渠道 | 内容 |
|---|---|
| `.github/workflows/` | codeql、dependency-audit、desktop、docker-publish、release |
| `dependabot.yml` | 依赖机器人化 |
| `Dependency-Detection.sh` | 依赖检测脚本 |
| `scripts/` | `set_version.py`（版本同步）、`publish-wiki.sh`（GitHub wiki）、`apiOrigin.ts`、`bundle-size.mjs`、`copyPagesAssets.mjs` |
| `tests/` + `e2e/` | 上游含 Vitest + Playwright；本仓库精简版仅保留部署所需（AI-GUIDE 说明） |

### 打包预算与 PWA

- 入口 JS/CSS ≤ **550 KiB gzip**；安装预缓存 ≤ **3 MiB**
- Workbox 只预缓存应用壳；懒加载 chunk 按访问进入 `route-chunks-v1`，未访问页面离线打不开（刻意低带宽/Tor 折中）
- `/api` 走 `NetworkOnly`，账户/备份/分享响应禁止进 Cache Storage

---

## 9. 设置与偏好、引导、多语言

- 引导（Onboarding）：首启流程，`markOnboardingSeen` 记录
- 本地偏好：主题（明暗）、语言、显示预测（showPrediction）、自动同步、dev 模式、隐藏站点标签、库存预警天数、体重/出生年/年龄 β
- 翻译：每个可见字符串走 `t()`；新增 key 需补齐全部语言包，`translations.test.ts` 校验一致性

---

## 10. 安全与隐私不变量（硬约束）

1. 健康数据默认本地，无遥测/分析/三方明文
2. 服务器只存备份/分享密文，无解密路径、无密钥托管、不记明文日志
3. 分享密钥只在 fragment，绝不停留在 query/path/referrer/日志
4. 快照两端校验（发送方不外漏 profile/account 字段，查看方不渲染意外结构）
5. 密码 bcrypt、8–72 UTF-8 字节、强度检查、按账户/地址退避
6. JWT + 吊销 + 空闲过期 + 会话列表/终止 + TOTP + Passkey；401 清客户端会话
7. 管理元来自环境变量，无提升路由
8. 有界请求体（`readSmallJsonBody`），公开路由禁无界 `request.json()`
9. 私有响应不做公共缓存
10. 仓库无秘密（`.dev.vars`、`.env`、`data/`、`.wrangler/` 均忽略）
11. 依赖下限受测（`runtimeVersions.test.ts`、`rustDependencies.test.ts`）
12. 非医疗建议——不添加暗示模型可替代化验/临床医生的表述

---

## 11. 常用脚本速查

```bash
npm run dev              # Vite 开发
npm run build            # 普通构建
npm run pages:build      # Pages 构建 + 复制 assets
npm run size             # 打包预算检查
npm run wrangler:dev     # 构建后本地 Worker
npm run wrangler:migrate:local|remote|reconcile
npm run tauri:dev/build  # 桌面端
npm run lint / format
```

---

## 12. 新改动落位速查

| 改动 | 落点 |
|---|---|
| UI / 翻译 | `src/pages/`、`src/components/`、`src/i18n/` |
| 新增页面 | `ViewKey` → `VIEW_ORDER` → `VIEW_TAB` → `lazyPages.ts` → `AppViews.tsx` |
| Worker API / 认证 | `worker.ts`、`src/server/routes/`、`SECURITY.md` |
| D1 schema | `migrations/` 新增编号（禁改已发布） |
| 备份/分享格式 | 先审客户端加密与 schema 文档 |
| PK 模型 | 引用临床/科学来源 + 描述估算变化 + 上游验证套件 |
| 数据形状变更 | 同步更新 `backupState.ts`、`backupImport.ts`、`backupBundle.ts`、`utils/sync/` |
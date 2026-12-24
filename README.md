# Liquid Startpage

一个面向桌面与移动端浏览器的私密、高质感个人起始页。前端采用 React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui + Apple Liquid Glass 动效语言，支持纯本地开箱即用，也可自建 **Cloudflare Workers + Workers Static Assets + D1** 后端，实现零第三方追踪的 Local-First 跨端同步与严格设备级鉴权。

## 效果预览

| 浅色模式 | 深色极光模式 |
| :---: | :---: |
| ![Light Mode](./assets/screenshots/light-mode.png) | ![Dark Aurora Mode](./assets/screenshots/dark-aurora.png) |

<p align="center">
  <img src="./assets/screenshots/settings-panel.png" alt="Liquid Glass Settings Panel" width="760" />
</p>

## 核心特性

- **动态碎纸交互背景**：全屏 Retina `<canvas>` 碎纸粒子场，光标移动时产生平滑凹陷推开效果与点击涟漪，支持浅色 / 深色 / 随系统、纯净底色 / 极光氛围 / 自定义壁纸以及多种配色与物理参数微调。
- **动态变色时钟**：基于 Google Fonts `Syne` 打造的漆面质感大时钟，分钟数的个位与十位在每次数字跳动时独立随机变换色彩，搭配极简无边框日期与四点秒钟节拍。
- **Apple Liquid Glass 流光搜索栏**：超透液态玻璃胶囊搭配自研 `<canvas>` 波浪流光边框；支持 Google / Baidu / GitHub 三引擎切换，边框颜色随引擎主题平滑插值，聚焦时流光自然加速。
- **Windows 10 风格纯色品牌磁贴网格**：支持 `1×1`、`2×1`、`2×2`、`4×2` 四种比例密排 Bento 布局，集成 **Simple Icons + Iconify 双引擎**自动匹配纯白品牌矢量图标与官方主题色，支持拖拽排序（`@dnd-kit`）、右键调整尺寸、自定义颜色与图标名。
- **可折叠液态玻璃工具栏**：默认收起为右下角 `44×44` 圆形水滴按钮，点击后以物理弹簧曲线平滑形变展开，兼顾桌面与移动端体验（含 iOS Safari 顶栏动态融色与安全区适配）。
- **私有设备鉴权与 Local-First D1 同步**：
  - 未授权访问在 Worker 入口直接经无状态 HMAC-SHA256 拦截（**0 次 D1 读取**），返回独立锁屏页。
  - 首台浏览器通过 `ADMIN_SECRET` 激活，其余浏览器通过 **5 分钟单次有效配对码 / 本地离线 SVG 二维码** 扫码授权，支持随时查看设备列表、重命名或一键吊销。
  - 书签排布、默认搜索引擎与外观参数本地秒开，云端通过 `ETag/304` + 防抖单次写入 + 冲突自动 rebase 与 Cloudflare D1 保持同步，并自动保留最近 20 个历史快照。

---

## 技术栈

| 层级 | 技术方案 |
| --- | --- |
| 前端框架 | React 19 · TypeScript · Vite 8 |
| 样式与组件 | Tailwind CSS v4 · shadcn/ui · Radix UI · `@glasscn-app` · Lucide |
| 拖拽与图标 | `@dnd-kit/core` + `@dnd-kit/sortable` · Simple Icons · Iconify |
| 边缘托管与数据 | Cloudflare Workers · Workers Static Assets (`run_worker_first`) · Cloudflare D1 |

---

## 本地开发

需要 Node.js 20+：

```bash
npm install
npm run dev
```

打开 `http://localhost:5173` 即可预览完整 UI。在 `localhost` 下默认处于本地预览模式，所有修改保存在 `localStorage` 中，不依赖远端 Worker 接口。

构建与类型检查：

```bash
npm run typecheck
npm run build
```

---

## 部署到自己的 Cloudflare

### 1. 创建 D1 数据库并执行迁移

使用 Cloudflare 官方 CLI（`cf` 或 `wrangler`）：

```bash
# 创建 D1 数据库（记下返回的 database_id）
npx wrangler d1 create safari-homepage-db

# 初始化表结构
npx wrangler d1 execute safari-homepage-db --remote --file=./migrations/0001_init.sql
```

### 2. 配置部署文件

复制配置模板并填入你的 `database_id` 与自定义域名（`cloudflare.config.ts` 已在 `.gitignore` 中，不会提交到 Git）：

```bash
cp cloudflare.config.example.ts cloudflare.config.ts
```

修改 `cloudflare.config.ts` 中的：
- `d1_databases[0].database_id`
- `routes[0].pattern`（你的自定义域名，例如 `home.yourdomain.com`）

### 3. 构建并部署 Worker

```bash
npm run build
npx cf deploy
# 或使用 wrangler（需将配置转为 wrangler.jsonc / wrangler.toml）
```

### 4. 配置密钥（Secrets）

为 Worker 写入两个必备密钥（不会明文出现在任何代码中）：

```bash
# 用于首次激活第一台浏览器 / 紧急恢复的主密钥（请设置高强度随机串）
npx wrangler secret put ADMIN_SECRET

# 用于无状态签发/校验设备 Token 的 HMAC 密钥（建议 32+ 字节随机 Hex）
npx wrangler secret put TOKEN_HMAC_KEY
```

生成强随机密钥示例：

```bash
openssl rand -hex 32
```

### 5. 激活与多端配对

1. 在第一台浏览器访问你的域名，切换到 **「主密钥激活」**，输入 `ADMIN_SECRET` 即可完成授权。
2. 点击右下角液态玻璃按钮展开工具栏 → 点击云朵图标 → 生成 **5 分钟单次有效配对码与二维码**。
3. 在手机或其他浏览器扫码或打开 `/pair` 输入配对码，即可免输主密钥完成授权，且随时可在设备列表里吊销任意浏览器权限。

---

## Windows Edge / Chrome 本地新标签页扩展（0ms 秒开）

本仓库内置 Manifest V3 新标签页扩展构建脚本，无需架设任何第三方中转，按 `Ctrl + T` 纯本地 0ms 瞬开并通过 `Bearer Token` 与你的 Cloudflare D1 实时同步：

1. 直接从 [GitHub Releases](https://github.com/Jiongoh/liquid-startpage/releases) 下载最新的 `liquid-startpage-edge-v*.zip` 并解压（或本地运行 `npm run build:edge` 生成 `dist-edge/`）。
2. 在 Edge 打开 `edge://extensions`（Chrome 为 `chrome://extensions`），开启 **开发人员模式** → 点击 **加载解压缩的扩展**，选中解压后的文件夹。
3. 新建标签页 → 点击右下角液态玻璃圆形按钮展开工具栏 → 点击云朵图标 → 填入你的线上域名与在已授权浏览器中生成的 **5 分钟一次性配对码**，即可完成授权并自动拉取云端书签与外观配置。

---

## iPhone Safari 设为新标签页

iOS Safari 原生不支持直接修改新标签页网址，可通过免费开源扩展实现：

1. 安装 [Homepage for Safari](https://apps.apple.com/app/homepage-for-safari/id6481118559)，在 App 内填入你的线上域名。
2. 打开 iPhone **设置 → App → Safari 浏览器 → 扩展**，启用该扩展。
3. 在同一页面找到 **「打开新标签页」**，切换为 **Homepage for Safari** 即可。

---

## 项目结构

```text
├── index.html                    # 入口 HTML（含防闪烁主题与 iOS 顶栏融色脚本）
├── static/
│   ├── lock.html                 # 未授权访问锁屏与配对门禁页
│   └── manifest.json             # Web App Manifest
├── src/
│   ├── App.tsx                   # 主布局、可折叠液态玻璃工具栏与 D1 同步调度
│   ├── components/
│   │   ├── AntigravityBackground.tsx  # 碎纸粒子场 + 光标凹陷 + 动态顶栏融色
│   │   ├── AntigravityClock.tsx       # Syne 动态变色漆面时钟
│   │   ├── LiquidSearchBar.tsx        # 超透液态玻璃搜索栏 + 三引擎切换
│   │   ├── LiquidWaveBorder.tsx       # Canvas 波浪流光边框
│   │   ├── BookmarksGrid.tsx          # Windows 10 纯色品牌磁贴与拖拽网格
│   │   ├── BookmarkDialog.tsx         # 磁贴添加 / 编辑 / 品牌色定制弹窗
│   │   ├── DevicesDialog.tsx          # 云同步状态、已授权设备管理与配对码二维码
│   │   ├── glass/                     # Liquid Glass 基础组件
│   │   └── ui/                        # shadcn/ui 基础组件
│   └── lib/
│       ├── bookmarks.ts               # 磁贴模型与尺寸随机算法
│       ├── brands.ts                  # Simple Icons + Iconify 双引擎图标解析
│       ├── qr.ts                      # 零依赖本地 SVG 二维码生成器
│       └── sync.ts                    # Local-First D1 同步客户端与版本迁移
├── extension/
│   ├── manifest.json             # Edge / Chrome Manifest V3 新标签页扩展清单
│   └── icons/                    # 扩展图标（16 / 48 / 128）
├── worker/
│   └── src/index.js              # Cloudflare Worker（鉴权门禁、D1 API、图标代理）
├── migrations/
│   └── 0001_init.sql             # Cloudflare D1 数据库初始化脚本
└── cloudflare.config.example.ts  # Cloudflare 部署配置模板
```

---

## License

[MIT](./LICENSE)

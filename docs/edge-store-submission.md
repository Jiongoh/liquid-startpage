# Microsoft Edge Add-ons 商店上架材料清单

> 开发者后台入口：https://partner.microsoft.com/dashboard/microsoftedge/overview（免费注册，无需信用卡）

---

## 1. 上传扩展包（Packages）
- 直接上传 GitHub Release 的 `liquid-startpage-edge-v2.0.1.zip`（或本地运行 `npm run build:edge` 后打包 `dist-edge/` 根目录内容）。
- `manifest.json` 版本号：`2.0.1`（Manifest V3，仅声明 `chrome_url_overrides.newtab`，零敏感权限）。

---

## 2. 商店详情（Store Listings — English 必填，可追加 简体中文）

### Extension Name（扩展名称）
`Liquid Startpage`

### Short Description（简短描述，上限 132 字符）
- **English (123 chars)**:
  > Apple Liquid Glass new tab startpage with interactive confetti canvas, Bento brand tiles, and optional self-hosted D1 sync.
- **简体中文**:
  > Apple 液态玻璃风格新标签页：动态碎纸交互背景、Win10 纯色品牌磁贴网格，支持可选的自建 Cloudflare D1 跨端同步。

### Detailed Description（详细描述）
- **English**:
```text
Liquid Startpage transforms your Edge New Tab page into a fast, serene, and tactile personal workspace built with Apple Liquid Glass aesthetics.

Key Features:
• Interactive Confetti Canvas: Smooth cursor-following concave depression and click ripples with Light, Dark, System, Aurora, and custom wallpaper modes.
• Expressive Display Clock: Polished Syne typography with per-digit dynamic color transitions as each minute ticks.
• Liquid Glass Search Bar: Ultra-clear glass capsule with an animated wave border that adapts its color to Google, Baidu, and GitHub.
• Bento Brand Tile Grid: Windows 10-inspired solid color brand tiles in 4 sizes (1×1, 2×1, 2×2, 4×2) with drag-and-drop reordering, right-click resizing, and automatic vector icons via Simple Icons & Iconify.
• Collapsible Floating Toolbar: Stays tucked into a single unobtrusive glass button until you expand it.
• Optional Self-Hosted Sync: Works 100% locally out of the box with zero tracking. Power users can optionally pair it with their own self-hosted Cloudflare Workers + D1 instance for cross-browser sync across macOS, iOS, and Windows.

Open source (MIT License): https://github.com/Jiongoh/liquid-startpage
```

- **简体中文**:
```text
Liquid Startpage 为你的 Edge 新标签页带来纯净、高质感的 Apple 液态玻璃体验。

核心特性：
• 动态碎纸交互背景：光标跟随凹陷与点击涟漪，支持浅色 / 深色 / 随系统、纯净底色 / 极光氛围与自定义壁纸叠加。
• 动态变色漆面时钟：采用 Syne 展示字体，分钟数的每一位在跳动时独立变换主题色。
• 液态玻璃流光搜索栏：超透玻璃胶囊搭配波浪流光边框，支持 Google / Baidu / GitHub 快捷切换与引擎主题色联动。
• Win10 风格纯色品牌磁贴：支持 1×1、2×1、2×2、4×2 四种密排尺寸、拖拽排序、右键调整大小及 Simple Icons + Iconify 纯白矢量图标自动匹配。
• 可折叠悬浮工具栏：默认收起为右下角单个圆形玻璃按钮，点击弹性展开，绝不遮挡视线。
• 本地零追踪 + 可选云同步：开箱即用，数据默认全部保存在本地；也支持连接你自建的 Cloudflare Workers + D1 服务，与 Mac / iPhone Safari 实时同步。

开源地址（MIT 协议）：https://github.com/Jiongoh/liquid-startpage
```

---

## 3. 属性与链接（Properties & Metadata）
- **Category（分类）**：`Productivity`（效率工具）
- **Visibility（可见性）**：
  - 公开给所有人：`Public`
  - 或仅自己通过链接安装（不在商店搜索结果展示）：`Hidden`
- **Search Terms（搜索关键词，最多 7 个）**：
  `new tab`, `startpage`, `bookmarks`, `liquid glass`, `minimal`, `speed dial`, `cloudflare`
- **Privacy Policy URL（隐私政策链接）**：
  `https://github.com/Jiongoh/liquid-startpage/blob/main/PRIVACY.md`
- **Website URL（官网）**：
  `https://github.com/Jiongoh/liquid-startpage`
- **Support Contact（支持链接）**：
  `https://github.com/Jiongoh/liquid-startpage/issues`

---

## 4. 图形素材（Store Assets — 全部已备好）
- **Store Logo (`300×300` PNG)**：`extension/store/logo-300x300.png`
- **Screenshots（精确 `1280×800` PNG，共 3 张，直接上传）**：
  1. 浅色纯净主屏：`extension/store/screenshot-1-light-1280x800.png`
  2. 深色极光主屏：`extension/store/screenshot-2-dark-aurora-1280x800.png`
  3. 深色极光 + 液态玻璃外观设置面板：`extension/store/screenshot-3-settings-1280x800.png`

---

## 5. Notes for Certification（给微软审核员的说明 — 直接粘贴）
```text
This extension overrides the New Tab page with a local-first personal startpage.
1. No login or account is required to test or use all core features (dynamic confetti background, clock, search bar, drag-and-drop bookmark tiles, light/dark/system themes, and appearance settings all work immediately offline/locally).
2. The "Cloud Sync & Authorized Devices" dialog (accessible via the cloud icon inside the bottom-right expandable toolbar) is an optional feature for users who self-host the companion open-source Cloudflare Workers + D1 backend (documented in https://github.com/Jiongoh/liquid-startpage). No hardcoded server URL or developer-hosted backend exists in this package.
3. No sensitive browser permissions are requested (only chrome_url_overrides.newtab), and all JavaScript is bundled locally within the extension package in compliance with Manifest V3 CSP.
```

---

## 6. 首次上架后开启 GitHub Actions 全自动发布（Publish API v1.1）

仓库已内置 [`.github/workflows/publish-edge.yml`](../.github/workflows/publish-edge.yml)（直接调用微软官方 Publish API v1.1，零第三方 Action 依赖）。首次手动提交建好扩展后，只需配置 3 个 Secrets：

1. 在 Partner Center 左侧进入 **Publish API** → 开启 **v1.1**，点击生成并复制 **`Client ID`** 与 **`API Key`**。
2. 在扩展管理页面 URL 中复制 **`Product ID`**（格式如 `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`）。
3. 打开 GitHub 仓库 **Settings → Secrets and variables → Actions → New repository secret**，添加以下 3 项：
   - `EDGE_PRODUCT_ID`
   - `EDGE_CLIENT_ID`
   - `EDGE_API_KEY`
4. 以后每次需要发新版本，只需：
   - 推送新版本 tag（如 `git tag v2.0.2 && git push origin v2.0.2`），或
   - 在 GitHub 仓库的 **Actions → Build & Publish Edge Extension → Run workflow** 手动点击运行。
   GitHub Actions 会自动构建 `dist-edge`、打包 zip、同步发布 GitHub Release，并自动上传至微软 Edge 商店提交审核！


# Privacy Policy — Liquid Startpage

**Last updated:** December 23, 2026

Liquid Startpage is an open-source, local-first new tab startpage extension designed with strict privacy by default.

## 1. Data We Collect
**None.** Liquid Startpage does not collect, log, track, or sell any personal data, browsing history, search queries, telemetry, or analytics.

## 2. Local Storage
All bookmarks, tile sizes, search engine preferences, theme selections, and background settings are stored locally inside your browser (`localStorage`). When used without cloud sync, no user data ever leaves your device.

## 3. Optional Self-Hosted Cloud Sync
Liquid Startpage includes an optional cloud sync feature that connects **only** to a Cloudflare Workers + D1 server explicitly configured by you.
- The extension contains no built-in server URL and never contacts any developer-operated backend.
- If you choose to pair the extension with your own server, your bookmarks, appearance preferences, and an authentication token are transmitted directly between your browser and your own Cloudflare Worker over HTTPS.
- You can disconnect or revoke a paired browser at any time from the Cloud Sync dialog.

## 4. External Resources
To render typography and website icons, your browser may fetch static visual assets directly from public services:
- **Google Fonts** (`fonts.googleapis.com` / `fonts.gstatic.com`) for the `Syne` display typeface.
- **Simple Icons CDN** (`cdn.simpleicons.org`) and **Iconify** (`api.iconify.design`) for monochrome brand SVG icons.
- **Google Favicon Service** (`www.google.com/s2/favicons`) as a fallback when a bookmarked website has no matching brand icon.

When you submit a search in the search bar, your browser navigates directly to your selected search engine (Google, Baidu, or GitHub).

## 5. Permissions
Liquid Startpage only overrides the browser New Tab page (`chrome_url_overrides.newtab`). It does **not** request access to browsing history, open tabs, cookies, or web pages you visit.

## 6. Contact & Source Code
The full source code is publicly auditable at:
https://github.com/Jiongoh/liquid-startpage

---

# 隐私政策 — Liquid Startpage

**最后更新日期：** 2026 年 12 月 23 日

Liquid Startpage 是一款开源、坚持本地优先（Local-First）原则的新标签页扩展。

1. **零数据收集**：本扩展不收集、不统计、不上传、不出售任何个人身份信息、浏览历史、搜索词或使用遥测数据。
2. **本地存储**：所有书签、磁贴尺寸、默认搜索引擎、主题及动态背景参数均仅保存在浏览器本地（`localStorage`）。不开启云同步时，数据完全不会离开你的设备。
3. **可选的自建云同步**：云同步功能默认关闭且不内置任何开发者服务器地址。仅当你手动输入自己部署的 Cloudflare Workers 域名并完成配对后，数据才会通过 HTTPS 直接在你的浏览器与你自己的 Cloudflare D1 数据库之间同步，且随时可一键断开或吊销授权。
4. **外部静态资源**：页面渲染字体与网站图标时会按需请求公开静态资源（Google Fonts、Simple Icons CDN、Iconify 及站点 Favicon 兜底）；在搜索框提交查询时会直接跳转至你所选的搜索引擎（Google / Baidu / GitHub）。
5. **最小权限原则**：本扩展仅替换浏览器新标签页，不申请读取浏览历史、标签页列表、Cookie 或其他网页内容的权限。

完整开源代码可供审计：https://github.com/Jiongoh/liquid-startpage

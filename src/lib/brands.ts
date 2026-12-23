export interface BrandIdentity {
  slug: string;
  color: string;
}

/**
 * Curated domain -> Simple Icons slug & official brand hex color map.
 * Any unlisted brand can still use any of the 3,300+ Simple Icons slugs manually via `iconSlug`.
 */
const DOMAIN_BRANDS: Record<string, BrandIdentity> = {
  // Streaming, Media & Social
  "spotify.com": { slug: "spotify", color: "#1DB954" },
  "open.spotify.com": { slug: "spotify", color: "#1DB954" },
  "youtube.com": { slug: "youtube", color: "#FF0000" },
  "music.youtube.com": { slug: "youtubemusic", color: "#FF0000" },
  "netflix.com": { slug: "netflix", color: "#E50914" },
  "bilibili.com": { slug: "bilibili", color: "#00A1D6" },
  "twitch.tv": { slug: "twitch", color: "#9146FF" },
  "x.com": { slug: "x", color: "#14171A" },
  "twitter.com": { slug: "x", color: "#14171A" },
  "reddit.com": { slug: "reddit", color: "#FF4500" },
  "discord.com": { slug: "discord", color: "#5865F2" },
  "telegram.org": { slug: "telegram", color: "#26A5E4" },
  "web.telegram.org": { slug: "telegram", color: "#26A5E4" },
  "instagram.com": { slug: "instagram", color: "#E4405F" },
  "threads.net": { slug: "threads", color: "#101010" },
  "tiktok.com": { slug: "tiktok", color: "#161823" },
  "douyin.com": { slug: "tiktok", color: "#161823" },
  "weibo.com": { slug: "sinaweibo", color: "#E6162D" },
  "zhihu.com": { slug: "zhihu", color: "#0066FF" },
  "douban.com": { slug: "douban", color: "#007722" },
  "xiaohongshu.com": { slug: "xiaohongshu", color: "#FF2442" },
  "music.163.com": { slug: "neteasecloudmusic", color: "#D43C33" },
  "music.apple.com": { slug: "applemusic", color: "#FA243C" },
  "soundcloud.com": { slug: "soundcloud", color: "#FF5500" },

  // AI & Search
  "claude.ai": { slug: "claude", color: "#D97757" },
  "anthropic.com": { slug: "anthropic", color: "#191919" },
  "chatgpt.com": { slug: "openai", color: "#10A37F" },
  "openai.com": { slug: "openai", color: "#10A37F" },
  "gemini.google.com": { slug: "googlegemini", color: "#4E82EE" },
  "perplexity.ai": { slug: "perplexity", color: "#20808D" },
  "deepseek.com": { slug: "deepseek", color: "#4D6BFE" },
  "chat.deepseek.com": { slug: "deepseek", color: "#4D6BFE" },
  "grok.com": { slug: "grok", color: "#111111" },
  "x.ai": { slug: "grok", color: "#111111" },
  "google.com": { slug: "google", color: "#4285F4" },
  "mail.google.com": { slug: "gmail", color: "#EA4335" },
  "drive.google.com": { slug: "googledrive", color: "#0F9D58" },
  "calendar.google.com": { slug: "googlecalendar", color: "#4285F4" },
  "maps.google.com": { slug: "googlemaps", color: "#34A853" },
  "baidu.com": { slug: "baidu", color: "#2932E1" },
  "bing.com": { slug: "microsoftbing", color: "#008373" },
  "duckduckgo.com": { slug: "duckduckgo", color: "#DE5833" },
  "wikipedia.org": { slug: "wikipedia", color: "#3A3F47" },

  // Dev, Cloud & Productivity
  "github.com": { slug: "github", color: "#181717" },
  "gitlab.com": { slug: "gitlab", color: "#FC6D26" },
  "cursor.com": { slug: "cursor", color: "#111111" },
  "cloudflare.com": { slug: "cloudflare", color: "#F38020" },
  "dash.cloudflare.com": { slug: "cloudflare", color: "#F38020" },
  "vercel.com": { slug: "vercel", color: "#111111" },
  "netlify.com": { slug: "netlify", color: "#00C7B7" },
  "supabase.com": { slug: "supabase", color: "#3ECF8E" },
  "aws.amazon.com": { slug: "aws", color: "#FF9900" },
  "aliyun.com": { slug: "alibabacloud", color: "#FF6A00" },
  "alibabacloud.com": { slug: "alibabacloud", color: "#FF6A00" },
  "microsoft.com": { slug: "microsoft", color: "#00A4EF" },
  "outlook.live.com": { slug: "outlook", color: "#0078D4" },
  "outlook.office.com": { slug: "outlook", color: "#0078D4" },
  "adobe.com": { slug: "adobe", color: "#FF0000" },
  "figma.com": { slug: "figma", color: "#F24E1E" },
  "notion.so": { slug: "notion", color: "#1E1E1E" },
  "notion.site": { slug: "notion", color: "#1E1E1E" },
  "linear.app": { slug: "linear", color: "#5E6AD2" },
  "obsidian.md": { slug: "obsidian", color: "#7C3AED" },
  "slack.com": { slug: "slack", color: "#4A154B" },
  "stackoverflow.com": { slug: "stackoverflow", color: "#F58025" },
  "npmjs.com": { slug: "npm", color: "#CB3837" },
  "docker.com": { slug: "docker", color: "#2496ED" },
  "huggingface.co": { slug: "huggingface", color: "#D97706" },
  "dribbble.com": { slug: "dribbble", color: "#EA4C89" },
  "behance.net": { slug: "behance", color: "#1769FF" },

  // Shopping, Gaming & Everyday
  "amazon.com": { slug: "amazon", color: "#FF9900" },
  "taobao.com": { slug: "taobao", color: "#FF5000" },
  "jd.com": { slug: "jd", color: "#E1251B" },
  "wx.qq.com": { slug: "wechat", color: "#07C160" },
  "weixin.qq.com": { slug: "wechat", color: "#07C160" },
  "qq.com": { slug: "qq", color: "#12B7F5" },
  "apple.com": { slug: "apple", color: "#1D1D1F" },
  "icloud.com": { slug: "icloud", color: "#3693F3" },
  "store.steampowered.com": { slug: "steam", color: "#1B2838" },
  "steampowered.com": { slug: "steam", color: "#1B2838" },
  "linkedin.com": { slug: "linkedin", color: "#0A66C2" },
};

/**
 * Brands removed from cdn.simpleicons.org due to trademark takedowns,
 * routed directly to Iconify's preserved monochrome SVG sets so there are zero 404s.
 */
const ICONIFY_PREFERRED: Record<string, string[]> = {
  openai: ["simple-icons/openai", "ri/openai-fill"],
  chatgpt: ["simple-icons/openai", "ri/openai-fill"],
  slack: ["simple-icons/slack", "fa6-brands/slack"],
  amazon: ["simple-icons/amazon", "fa6-brands/amazon"],
  aws: ["fa6-brands/aws", "simple-icons/amazonaws"],
  linkedin: ["simple-icons/linkedin", "fa6-brands/linkedin-in"],
  microsoftbing: ["simple-icons/microsoftbing", "bi/bing"],
  bing: ["simple-icons/microsoftbing", "bi/bing"],
  microsoft: ["fa6-brands/microsoft", "ri/microsoft-fill"],
  outlook: ["mdi/microsoft-outlook", "simple-icons/microsoftoutlook"],
  vscode: ["mdi/microsoft-visual-studio-code"],
  adobe: ["cib/adobe"],
  grok: ["ri/grok-ai-fill", "hugeicons/grok"],
  twitter: ["simple-icons/x", "fa6-brands/twitter"],
};

/** Handpicked Windows Metro / Apple brand color swatches for the edit dialog */
export const BRAND_COLOR_SWATCHES = [
  "#1DB954", // Spotify Green
  "#007AFF", // Apple Blue
  "#5865F2", // Discord Indigo
  "#7C3AED", // Violet
  "#D97757", // Claude Coral
  "#E50914", // Netflix Red
  "#FF9500", // Warm Orange
  "#00A1D6", // Bilibili Cyan
  "#181717", // Obsidian Black
  "#475569", // Slate Steel
];

/** Deterministic pleasant fallback color for unknown domains */
const FALLBACK_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#0D9488",
  "#EA580C",
  "#E11D48",
  "#4F46E5",
  "#0284C7",
  "#334155",
];

export function resolveBrandByDomain(domain: string): BrandIdentity | null {
  const clean = domain.toLowerCase().replace(/^www\./, "");
  if (DOMAIN_BRANDS[clean]) return DOMAIN_BRANDS[clean];

  // Match parent domain (e.g. en.wikipedia.org -> wikipedia.org)
  const parts = clean.split(".");
  if (parts.length > 2) {
    const parent = parts.slice(-2).join(".");
    if (DOMAIN_BRANDS[parent]) return DOMAIN_BRANDS[parent];
  }
  return null;
}

export function fallbackColorForDomain(domain: string): string {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = (hash * 31 + domain.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

function buildIconifyUrl(iconPath: string, colorHex: string): string {
  const cleanColor = colorHex.replace(/^#/, "");
  return `https://api.iconify.design/${iconPath}.svg?color=%23${encodeURIComponent(cleanColor)}`;
}

/**
 * Build an ordered fallback list of crisp monochrome SVG URLs for a brand slug.
 * Supports:
 * - Plain Simple Icons slugs (e.g. "spotify", "openai", "chatgpt", "github")
 * - Explicit Iconify IDs (e.g. "ri:openai-fill", "lucide:terminal", "fa6-brands:aws")
 */
export function getBrandIconUrls(slug: string, colorHex = "ffffff"): string[] {
  const trimmed = slug.trim().toLowerCase();
  if (!trimmed) return [];
  const cleanColor = colorHex.replace(/^#/, "");

  // Direct Iconify `prefix:name` or `prefix/name` syntax
  if (trimmed.includes(":") || trimmed.includes("/")) {
    const [rawPrefix, rawName] = trimmed.split(/[:/]/, 2);
    const prefix = rawPrefix.replace(/[^a-z0-9-]/g, "");
    const name = (rawName || "").replace(/[^a-z0-9-]/g, "");
    if (!prefix || !name) return [];
    return [buildIconifyUrl(`${prefix}/${name}`, cleanColor)];
  }

  const cleanSlug = trimmed.replace(/[^a-z0-9-]/g, "");
  if (!cleanSlug) return [];

  // Brands removed from cdn.simpleicons.org route directly to Iconify first (zero 404s)
  const preferred = ICONIFY_PREFERRED[cleanSlug];
  if (preferred) {
    return preferred.map((path) => buildIconifyUrl(path, cleanColor));
  }

  // Default: cdn.simpleicons.org primary + Iconify simple-icons automatic fallback
  return [
    `https://cdn.simpleicons.org/${encodeURIComponent(cleanSlug)}/${encodeURIComponent(cleanColor)}?viewbox=auto`,
    buildIconifyUrl(`simple-icons/${encodeURIComponent(cleanSlug)}`, cleanColor),
  ];
}

/**
 * Legacy single-URL helper kept for compatibility.
 */
export function getSimpleIconUrl(slug: string, colorHex = "ffffff"): string {
  return getBrandIconUrls(slug, colorHex)[0] || "";
}

/** Returns true if a hex color is very dark (so we add a brighter glass rim in dark mode) */
export function isDarkHex(hex: string): boolean {
  const clean = hex.replace(/^#/, "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.25;
}

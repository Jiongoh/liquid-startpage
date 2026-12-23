import { fallbackColorForDomain, resolveBrandByDomain } from "@/lib/brands";

export type TileSize = "sm" | "bar" | "md" | "wide";

export interface BookmarkItem {
  id: string;
  name: string;
  url: string;
  size: TileSize;
  /** Optional Simple Icons slug override (e.g. "spotify", "github", "bilibili") */
  iconSlug?: string;
  /** Optional hex brand color override (e.g. "#1DB954") */
  brandColor?: string;
}

export const TILE_SIZE_META: Record<
  TileSize,
  { label: string; shortLabel: string; gridClass: string }
> = {
  sm: {
    label: "小磁贴 (1×1)",
    shortLabel: "1×1",
    gridClass: "col-span-1 row-span-1",
  },
  bar: {
    label: "横条 (2×1)",
    shortLabel: "2×1",
    gridClass: "col-span-2 row-span-1",
  },
  md: {
    label: "中磁贴 (2×2)",
    shortLabel: "2×2",
    gridClass: "col-span-2 row-span-2",
  },
  wide: {
    label: "宽磁贴 (4×2)",
    shortLabel: "4×2",
    gridClass: "col-span-4 row-span-2",
  },
};

export const BOOKMARKS_STORAGE_KEY = "safari-homepage-bookmarks-bento-v2";

/**
 * Default 10 bookmarks arranged into authentic Windows 10 Start Menu proportions
 * on a 6-column unit grid, featuring Spotify as the signature 4x2 wide brand tile.
 */
export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { id: "bm-claude", name: "Claude", url: "https://claude.ai", size: "md" },
  { id: "bm-github", name: "GitHub", url: "https://github.com", size: "md" },
  { id: "bm-google", name: "Google", url: "https://www.google.com", size: "sm" },
  { id: "bm-gmail", name: "Gmail", url: "https://mail.google.com", size: "sm" },
  { id: "bm-x", name: "X", url: "https://x.com", size: "sm" },
  { id: "bm-reddit", name: "Reddit", url: "https://www.reddit.com", size: "sm" },
  { id: "bm-spotify", name: "Spotify", url: "https://open.spotify.com", size: "wide" },
  { id: "bm-youtube", name: "YouTube", url: "https://www.youtube.com", size: "bar" },
  { id: "bm-netflix", name: "Netflix", url: "https://www.netflix.com", size: "sm" },
  { id: "bm-bilibili", name: "Bilibili", url: "https://www.bilibili.com", size: "sm" },
];

export function isValidTileSize(v: unknown): v is TileSize {
  return v === "sm" || v === "bar" || v === "md" || v === "wide";
}

export function normalizeBookmarkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(normalizeBookmarkUrl(rawUrl));
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return rawUrl.trim();
  }
}

export function deriveTitleFromUrl(rawUrl: string): string {
  const domain = extractDomain(rawUrl);
  const first = domain.split(".")[0] || domain;
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : "Bookmark";
}

/** Resolve effective Simple Icons slug & brand hex color for any bookmark */
export function resolveBookmarkBrand(item: Pick<BookmarkItem, "url" | "iconSlug" | "brandColor">): {
  slug: string | null;
  color: string;
} {
  const domain = extractDomain(item.url);
  const preset = resolveBrandByDomain(domain);
  const slug = item.iconSlug?.trim() || preset?.slug || null;
  const color =
    item.brandColor && /^#[0-9a-f]{6}$/i.test(item.brandColor.trim())
      ? item.brandColor.trim()
      : preset?.color || fallbackColorForDomain(domain);
  return { slug, color };
}

/**
 * Fallback favicon URL when a site has no Simple Icons vector slug.
 */
export function getFaviconUrl(rawUrl: string): string | null {
  const domain = extractDomain(rawUrl);
  if (!domain || !domain.includes(".")) return null;
  const isLocalOrExtension =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "chrome-extension:" ||
      window.location.protocol === "moz-extension:" ||
      window.location.protocol === "safari-web-extension:");
  if (isLocalOrExtension) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
  }
  return `/api/icon?domain=${encodeURIComponent(domain)}`;
}

export function randomizeTileSizes(items: BookmarkItem[]): BookmarkItem[] {
  const n = items.length;
  if (n === 0) return items;

  const sizes: TileSize[] = items.map((_, idx) => {
    if (idx === 0 && n >= 5) return Math.random() < 0.65 ? "wide" : "md";
    const r = Math.random();
    if (r < 0.44) return "sm";
    if (r < 0.72) return "md";
    if (r < 0.92) return "bar";
    return "wide";
  });

  let wideCount = 0;
  for (let i = 0; i < sizes.length; i++) {
    if (sizes[i] === "wide") {
      wideCount++;
      if (wideCount > 2) sizes[i] = "md";
    }
  }

  for (let i = sizes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [sizes[i], sizes[j]] = [sizes[j], sizes[i]];
  }

  return items.map((item, i) => ({ ...item, size: sizes[i] }));
}

export function loadBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return DEFAULT_BOOKMARKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOOKMARKS;
    return parsed
      .filter(
        (x): x is BookmarkItem =>
          x &&
          typeof x.id === "string" &&
          typeof x.name === "string" &&
          typeof x.url === "string"
      )
      .map((x) => ({
        id: x.id,
        name: x.name,
        url: x.url,
        size: isValidTileSize(x.size) ? x.size : "md",
        iconSlug: typeof x.iconSlug === "string" ? x.iconSlug : undefined,
        brandColor: typeof x.brandColor === "string" ? x.brandColor : undefined,
      }));
  } catch {
    return DEFAULT_BOOKMARKS;
  }
}

export function saveBookmarks(items: BookmarkItem[]): void {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function createBookmarkId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `bm-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

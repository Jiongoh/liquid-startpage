import {
  isExtensionContext,
  loadExtensionAuth,
  type SearchEngineId,
} from "@/lib/sync";

export interface RemoteSuggestion {
  kind: "suggest" | "repo";
  text: string;
  url: string;
  subtitle?: string;
  meta?: string;
}

interface CacheEntry {
  items: RemoteSuggestion[];
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const cache = new Map<string, CacheEntry>();

function getCacheKey(engine: SearchEngineId, query: string): string {
  return `${engine}:${query.trim().toLowerCase()}`;
}

export function getCachedSuggestions(
  engine: SearchEngineId,
  query: string
): RemoteSuggestion[] | null {
  const key = getCacheKey(engine, query);
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.items;
}

function setCachedSuggestions(
  engine: SearchEngineId,
  query: string,
  items: RemoteSuggestion[]
): void {
  const key = getCacheKey(engine, query);
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, {
    items,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function formatStars(n: unknown): string {
  const num = Number(n || 0);
  if (num >= 1000) return `${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
  return String(num);
}

async function fetchGitHubDirect(
  query: string,
  signal?: AbortSignal
): Promise<RemoteSuggestion[]> {
  const res = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=5&sort=stars`,
    {
      headers: { Accept: "application/vnd.github+json" },
      signal,
    }
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    items?: Array<{
      full_name?: string;
      html_url?: string;
      description?: string;
      stargazers_count?: number;
    }>;
  };
  return (data.items ?? [])
    .filter((r) => r.full_name && r.html_url)
    .slice(0, 5)
    .map((r) => ({
      kind: "repo",
      text: r.full_name!,
      url: r.html_url!,
      subtitle: typeof r.description === "string" ? r.description.slice(0, 120) : "",
      meta: `★ ${formatStars(r.stargazers_count)}`,
    }));
}

/**
 * Fetches live official search suggestions:
 * - Google Suggest API, Baidu Sugrec API, GitHub Search Repositories API
 * - Routed through Cloudflare Worker `/api/suggest` (or local Vite dev middleware)
 *   for zero CORS errors, zero extra extension permissions, and edge caching.
 * - Falls back to direct GitHub CORS API when running an unpaired offline extension.
 */
export async function fetchSuggestions(
  engine: SearchEngineId,
  rawQuery: string,
  signal?: AbortSignal
): Promise<RemoteSuggestion[]> {
  const q = rawQuery.trim();
  if (!q) return [];

  const cached = getCachedSuggestions(engine, q);
  if (cached) return cached;

  const lang =
    typeof navigator !== "undefined" && navigator.language
      ? navigator.language
      : "zh-CN";
  const path = `/api/suggest?engine=${encodeURIComponent(engine)}&q=${encodeURIComponent(q)}&hl=${encodeURIComponent(lang)}`;

  let items: RemoteSuggestion[] = [];

  if (isExtensionContext()) {
    const auth = loadExtensionAuth();
    if (auth?.origin && auth?.token) {
      const res = await fetch(`${auth.origin}${path}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
        credentials: "omit",
        signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { items?: RemoteSuggestion[] };
        items = Array.isArray(data.items) ? data.items : [];
      }
    } else if (engine === "github") {
      items = await fetchGitHubDirect(q, signal);
    }
  } else {
    const res = await fetch(path, {
      credentials: "include",
      signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { items?: RemoteSuggestion[] };
      items = Array.isArray(data.items) ? data.items : [];
    }
  }

  if (items.length > 0) {
    setCachedSuggestions(engine, q, items);
  }
  return items;
}

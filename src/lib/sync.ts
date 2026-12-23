import type {
  PalettePreset,
  SurfaceStyle,
} from "@/components/AntigravityBackground";
import {
  createBookmarkId,
  DEFAULT_BOOKMARKS,
  isValidTileSize,
  normalizeBookmarkUrl,
  type BookmarkItem,
  type TileSize,
} from "@/lib/bookmarks";

export type SearchEngineId = "google" | "baidu" | "github";

export interface SyncedBgConfig {
  surfaceStyle: SurfaceStyle;
  palette: PalettePreset;
  craterRadius: number;
  craterDepth: number;
  spacing: number;
  motionSpeed: number;
  particleOpacity: number;
  showCursorGlow: boolean;
  glassRefraction: boolean;
}

export interface SyncedHomepagePayload {
  schemaVersion: 2;
  engineId: SearchEngineId;
  tiles: BookmarkItem[];
  bgConfig: SyncedBgConfig;
}

export interface AuthorizedDevice {
  id: string;
  name: string;
  clientType: "safari-mac" | "safari-ios" | "edge-ext" | "web";
  createdAt: number;
  lastSeenAt: number;
  isCurrent: boolean;
}

export interface PairCodeResult {
  code: string;
  pairUrl: string;
  expiresAt: number;
  ttlSeconds: number;
}

export type SyncStatus =
  | "local"
  | "syncing"
  | "synced"
  | "offline"
  | "unauthorized";

export const SYNC_META_STORAGE_KEY = "safari-homepage-sync-meta-v2";
export const BG_CONFIG_STORAGE_KEY = "safari-homepage-bg-config-v2";
export const EXT_AUTH_STORAGE_KEY = "safari-homepage-ext-auth-v2";

export interface ExtensionAuthConfig {
  origin: string;
  token: string;
}

export const DEFAULT_BG_CONFIG: SyncedBgConfig = {
  surfaceStyle: "solid",
  palette: "antigravity",
  craterRadius: 190,
  craterDepth: 1.05,
  spacing: 34,
  motionSpeed: 1.0,
  particleOpacity: 0.9,
  showCursorGlow: true,
  glassRefraction: false,
};

/** Returns true when running as a local browser extension (Edge / Chrome / Firefox MV3) */
export function isExtensionContext(): boolean {
  if (typeof window === "undefined") return false;
  const proto = window.location.protocol;
  return (
    proto === "chrome-extension:" ||
    proto === "moz-extension:" ||
    proto === "safari-web-extension:"
  );
}

export function normalizeServerOrigin(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

export function loadExtensionAuth(): ExtensionAuthConfig | null {
  try {
    const raw = localStorage.getItem(EXT_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const origin =
      typeof parsed?.origin === "string"
        ? normalizeServerOrigin(parsed.origin)
        : "";
    const token = typeof parsed?.token === "string" ? parsed.token.trim() : "";
    if (!origin && !token) return null;
    return { origin, token };
  } catch {
    return null;
  }
}

export function saveExtensionAuth(cfg: ExtensionAuthConfig): void {
  try {
    localStorage.setItem(EXT_AUTH_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function clearExtensionToken(keepOrigin = true): void {
  try {
    if (keepOrigin) {
      const prev = loadExtensionAuth();
      if (prev?.origin) {
        saveExtensionAuth({ origin: prev.origin, token: "" });
        return;
      }
    }
    localStorage.removeItem(EXT_AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Returns true when cloud sync is active:
 * - On deployed Cloudflare Worker origin (Cookie auth)
 * - Or inside Edge/Chrome Extension once paired with a server origin + Bearer token
 */
export function isCloudOrigin(): boolean {
  if (typeof window === "undefined") return false;
  if (isExtensionContext()) {
    const auth = loadExtensionAuth();
    return Boolean(auth?.origin && auth?.token);
  }
  const host = window.location.hostname;
  return host !== "localhost" && host !== "127.0.0.1" && host !== "";
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (isExtensionContext()) {
    const auth = loadExtensionAuth();
    if (!auth?.origin || !auth?.token) {
      throw new Error("扩展尚未连接到云端服务器");
    }
    headers.set("Authorization", `Bearer ${auth.token}`);
    return fetch(`${auth.origin}${path}`, {
      ...init,
      headers,
      credentials: "omit",
    });
  }
  return fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });
}

export function loadBgConfig(): SyncedBgConfig {
  try {
    const raw = localStorage.getItem(BG_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_BG_CONFIG;
    const parsed = JSON.parse(raw);
    return sanitizeBgConfig(parsed);
  } catch {
    return DEFAULT_BG_CONFIG;
  }
}

export function saveBgConfig(cfg: SyncedBgConfig): void {
  try {
    localStorage.setItem(BG_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function loadSyncMeta(): { version: number; etag: string | null } {
  try {
    const raw = localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) return { version: 0, etag: null };
    const parsed = JSON.parse(raw);
    return {
      version: typeof parsed?.version === "number" ? parsed.version : 0,
      etag: typeof parsed?.etag === "string" ? parsed.etag : null,
    };
  } catch {
    return { version: 0, etag: null };
  }
}

export function saveSyncMeta(version: number, etag: string | null): void {
  try {
    localStorage.setItem(
      SYNC_META_STORAGE_KEY,
      JSON.stringify({ version, etag })
    );
  } catch {
    // ignore
  }
}

function sanitizeEngineId(raw: unknown): SearchEngineId {
  if (raw === "google" || raw === "baidu" || raw === "github") return raw;
  if (typeof raw === "string") {
    const lower = raw.toLowerCase();
    if (lower.includes("baidu")) return "baidu";
    if (lower.includes("github")) return "github";
  }
  return "google";
}

function sanitizeBgConfig(raw: unknown): SyncedBgConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const surfaceStyle: SurfaceStyle =
    obj.surfaceStyle === "solid" ||
    obj.surfaceStyle === "aurora" ||
    obj.surfaceStyle === "image"
      ? obj.surfaceStyle
      : DEFAULT_BG_CONFIG.surfaceStyle;
  const palette: PalettePreset =
    obj.palette === "antigravity" ||
    obj.palette === "pastel" ||
    obj.palette === "monochrome"
      ? obj.palette
      : DEFAULT_BG_CONFIG.palette;

  const num = (v: unknown, def: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.max(min, Math.min(max, v))
      : def;

  return {
    surfaceStyle,
    palette,
    craterRadius: num(obj.craterRadius, DEFAULT_BG_CONFIG.craterRadius, 90, 340),
    craterDepth: num(obj.craterDepth, DEFAULT_BG_CONFIG.craterDepth, 0.3, 2.0),
    spacing: num(obj.spacing, DEFAULT_BG_CONFIG.spacing, 22, 54),
    motionSpeed: num(obj.motionSpeed, DEFAULT_BG_CONFIG.motionSpeed, 0, 2),
    particleOpacity: num(
      obj.particleOpacity,
      DEFAULT_BG_CONFIG.particleOpacity,
      0.2,
      1
    ),
    showCursorGlow:
      typeof obj.showCursorGlow === "boolean"
        ? obj.showCursorGlow
        : DEFAULT_BG_CONFIG.showCursorGlow,
    glassRefraction:
      typeof obj.glassRefraction === "boolean"
        ? obj.glassRefraction
        : DEFAULT_BG_CONFIG.glassRefraction,
  };
}

/**
 * Backward-compatibly normalizes both v1 ({ engine, tiles: [{name,url}] })
 * and v2 ({ schemaVersion: 2, engineId, tiles: [{id,name,url,size,...}], bgConfig }) payloads.
 */
export function normalizeCloudPayload(
  raw: unknown,
  fallbackBg: SyncedBgConfig
): { payload: SyncedHomepagePayload; migratedFromV1: boolean } {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const isV2 = obj.schemaVersion === 2;

  const engineId = sanitizeEngineId(obj.engineId ?? obj.engine);
  const bgConfig = obj.bgConfig ? sanitizeBgConfig(obj.bgConfig) : fallbackBg;

  const defaultSizes: TileSize[] = [
    "md",
    "md",
    "sm",
    "sm",
    "sm",
    "sm",
    "wide",
    "bar",
    "sm",
    "sm",
  ];

  let tiles: BookmarkItem[] = DEFAULT_BOOKMARKS;
  if (Array.isArray(obj.tiles) && obj.tiles.length > 0) {
    tiles = obj.tiles
      .filter((t): t is Record<string, unknown> => {
        if (!t || typeof t !== "object") return false;
        const rawUrl = (t as Record<string, unknown>).url;
        if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
        const trimmed = rawUrl.trim();
        // Reject dangerous non-HTTP schemes (e.g. javascript:, data:, vbscript:)
        if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:/i.test(trimmed)) {
          return false;
        }
        return true;
      })
      .map((t, idx) => ({
        id:
          typeof t.id === "string" && t.id.trim()
            ? t.id
            : createBookmarkId(),
        name:
          typeof t.name === "string" && t.name.trim()
            ? t.name.trim()
            : "Bookmark",
        url: normalizeBookmarkUrl(String(t.url)),
        size: isValidTileSize(t.size)
          ? t.size
          : defaultSizes[idx % defaultSizes.length],
        iconSlug:
          typeof t.iconSlug === "string" && t.iconSlug.trim()
            ? t.iconSlug.trim()
            : undefined,
        brandColor:
          typeof t.brandColor === "string" && t.brandColor.trim()
            ? t.brandColor.trim()
            : undefined,
      }));
  }

  return {
    payload: {
      schemaVersion: 2,
      engineId,
      tiles,
      bgConfig,
    },
    migratedFromV1: !isV2,
  };
}

export async function fetchCloudState(etag: string | null): Promise<
  | { kind: "not_modified" }
  | { kind: "unauthorized" }
  | {
      kind: "ok";
      version: number;
      etag: string | null;
      updatedAt: number;
      payload: unknown;
      device?: { id: string; name: string; clientType: string };
    }
> {
  const headers: Record<string, string> = {};
  if (etag) headers["If-None-Match"] = etag;

  const res = await apiFetch("/api/state", {
    method: "GET",
    headers,
    cache: "no-store",
  });

  if (res.status === 304) return { kind: "not_modified" };
  if (res.status === 401) {
    if (isExtensionContext()) clearExtensionToken(true);
    return { kind: "unauthorized" };
  }
  if (!res.ok) throw new Error(`GET /api/state failed (${res.status})`);

  const data = await res.json();
  return {
    kind: "ok",
    version: Number(data.version) || 1,
    etag: res.headers.get("ETag") || `"v${Number(data.version) || 1}"`,
    updatedAt: Number(data.updatedAt) || Date.now(),
    payload: data.payload,
    device: data.device,
  };
}

export async function pushCloudState(
  baseVersion: number,
  payload: SyncedHomepagePayload
): Promise<
  | { kind: "ok"; version: number; etag: string }
  | { kind: "conflict"; version: number; payload: unknown }
  | { kind: "unauthorized" }
> {
  const res = await apiFetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      baseVersion: baseVersion > 0 ? baseVersion : undefined,
      payload,
    }),
  });

  if (res.status === 401) {
    if (isExtensionContext()) clearExtensionToken(true);
    return { kind: "unauthorized" };
  }
  const data = await res.json().catch(() => ({}));

  if (res.status === 409) {
    return {
      kind: "conflict",
      version: Number(data.version) || baseVersion,
      payload: data.payload,
    };
  }
  if (!res.ok) {
    throw new Error(data.error || `PUT /api/state failed (${res.status})`);
  }

  const version = Number(data.version) || baseVersion + 1;
  const etag = res.headers.get("ETag") || `"v${version}"`;
  return { kind: "ok", version, etag };
}

export async function fetchDevices(): Promise<{
  devices: AuthorizedDevice[];
  currentDeviceId: string;
}> {
  const res = await apiFetch("/api/devices", {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GET /api/devices failed (${res.status})`);
  return res.json();
}

export async function createPairCode(
  deviceName: string,
  clientType: AuthorizedDevice["clientType"]
): Promise<PairCodeResult> {
  const res = await apiFetch("/api/devices/pair-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceName, clientType }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "生成配对码失败");
  return data;
}

export async function renameDevice(id: string, name: string): Promise<void> {
  const res = await apiFetch(`/api/devices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("重命名设备失败");
}

export async function revokeDevice(id: string, force = false): Promise<void> {
  const suffix = force ? "?force=1" : "";
  const res = await apiFetch(`/api/devices/${encodeURIComponent(id)}${suffix}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("吊销设备失败");
}

export async function logoutCurrentDevice(revoke = false): Promise<void> {
  try {
    await apiFetch(`/api/auth/logout${revoke ? "?revoke=1" : ""}`, {
      method: "POST",
    });
  } catch {
    // ignore network errors on logout
  } finally {
    if (isExtensionContext()) {
      clearExtensionToken(true);
    }
  }
}

export function extractPairingCodeInput(raw: string): string {
  const s = String(raw || "").trim();
  const m = s.match(/[?&]code=([A-Za-z0-9-]+)/i);
  const target = m ? m[1] : s;
  const clean = target.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export async function pairExtensionWithCode(
  rawOrigin: string,
  rawCode: string,
  deviceName: string
): Promise<{ device: AuthorizedDevice; token: string }> {
  const origin = normalizeServerOrigin(rawOrigin);
  if (!origin) throw new Error("请输入有效的服务器地址（如 https://home.example.com）");
  const code = extractPairingCodeInput(rawCode);
  if (code.replace(/-/g, "").length !== 8) {
    throw new Error("请输入完整的 8 位配对码");
  }

  const res = await fetch(`${origin}/api/auth/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body: JSON.stringify({
      code,
      deviceName: deviceName.trim() || "Windows Edge",
      clientType: "edge-ext",
      mode: "token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new Error(data.error || "配对失败，请确认配对码未过期");
  }
  saveExtensionAuth({ origin, token: data.token });
  saveSyncMeta(0, null);
  return { device: data.device, token: data.token };
}

export async function bootstrapExtensionWithAdmin(
  rawOrigin: string,
  adminSecret: string,
  deviceName: string
): Promise<{ device: AuthorizedDevice; token: string }> {
  const origin = normalizeServerOrigin(rawOrigin);
  if (!origin) throw new Error("请输入有效的服务器地址（如 https://home.example.com）");
  if (!adminSecret.trim()) throw new Error("请输入主恢复密钥");

  const res = await fetch(`${origin}/api/auth/bootstrap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body: JSON.stringify({
      adminSecret: adminSecret.trim(),
      deviceName: deviceName.trim() || "Windows Edge",
      clientType: "edge-ext",
      mode: "token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new Error(data.error || "主密钥验证失败");
  }
  saveExtensionAuth({ origin, token: data.token });
  saveSyncMeta(0, null);
  return { device: data.device, token: data.token };
}

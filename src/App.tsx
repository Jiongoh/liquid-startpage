import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Cloud,
  CloudOff,
  Dices,
  Eye,
  EyeOff,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  AntigravityBackground,
  type PalettePreset,
  type SurfaceStyle,
} from "@/components/AntigravityBackground";
import { AntigravityClock } from "@/components/AntigravityClock";
import { BookmarkDialog } from "@/components/BookmarkDialog";
import { BookmarksGrid } from "@/components/BookmarksGrid";
import { DevicesDialog } from "@/components/DevicesDialog";
import { LiquidGlass } from "@/components/glass/liquid-glass";
import { LiquidSearchBar } from "@/components/LiquidSearchBar";
import { ModeToggle } from "@/components/mode-toggle";
import { useTheme, type Theme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  createBookmarkId,
  DEFAULT_BOOKMARKS,
  loadBookmarks,
  randomizeTileSizes,
  saveBookmarks,
  type BookmarkItem,
  type TileSize,
} from "@/lib/bookmarks";
import {
  DEFAULT_BG_CONFIG,
  fetchCloudState,
  isCloudOrigin,
  isExtensionContext,
  loadBgConfig,
  loadSyncMeta,
  normalizeCloudPayload,
  pushCloudState,
  saveBgConfig,
  saveSyncMeta,
  type SearchEngineId,
  type SyncedBgConfig,
  type SyncedHomepagePayload,
  type SyncStatus,
} from "@/lib/sync";

const ENGINE_STORAGE_KEY = "safari-homepage-engine";

function loadInitialEngine(): SearchEngineId {
  try {
    const saved = localStorage.getItem(ENGINE_STORAGE_KEY);
    if (saved === "google" || saved === "baidu" || saved === "github") {
      return saved;
    }
  } catch {
    // ignore
  }
  return "google";
}

export default function App() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [config, setConfig] = useState<SyncedBgConfig>(() => loadBgConfig());
  const [engineId, setEngineId] = useState<SearchEngineId>(() =>
    loadInitialEngine()
  );
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    loadBookmarks()
  );

  const [wallpaperUrl, setWallpaperUrl] = useState<string>("");
  const [showForeground, setShowForeground] = useState<boolean>(true);
  const [toolbarExpanded, setToolbarExpanded] = useState<boolean>(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(
    null
  );
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  // Auto-collapse toolbar when clicking outside on empty page (unless a popup/dialog is open)
  useEffect(() => {
    if (!toolbarExpanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (toolbarRef.current?.contains(target)) return;
      if (
        target.closest(
          "[data-radix-popper-content-wrapper], [role='dialog'], [role='menu']"
        )
      ) {
        return;
      }
      setToolbarExpanded(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [toolbarExpanded]);

  // Local-First Cloudflare D1 Sync State
  const initialMeta = loadSyncMeta();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isCloudOrigin() ? "syncing" : isExtensionContext() ? "unauthorized" : "local"
  );
  const [syncVersion, setSyncVersion] = useState<number>(initialMeta.version);
  const syncMetaRef = useRef(initialMeta);
  const pushTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<{
    engineId: SearchEngineId;
    bookmarks: BookmarkItem[];
    config: SyncedBgConfig;
  }>({ engineId, bookmarks, config });
  latestStateRef.current = { engineId, bookmarks, config };

  const applyCloudPayload = useCallback(
    (payload: SyncedHomepagePayload) => {
      setEngineId(payload.engineId);
      setBookmarks(payload.tiles);
      setConfig(payload.bgConfig);
      try {
        localStorage.setItem(ENGINE_STORAGE_KEY, payload.engineId);
      } catch {
        // ignore
      }
      saveBookmarks(payload.tiles);
      saveBgConfig(payload.bgConfig);
    },
    []
  );

  const flushPushToCloud = useCallback(async () => {
    if (!isCloudOrigin()) return;
    const { engineId: curEngine, bookmarks: curTiles, config: curCfg } =
      latestStateRef.current;
    const payload: SyncedHomepagePayload = {
      schemaVersion: 2,
      engineId: curEngine,
      tiles: curTiles,
      bgConfig: curCfg,
    };
    setSyncStatus("syncing");
    try {
      const res = await pushCloudState(syncMetaRef.current.version, payload);
      if (res.kind === "unauthorized") {
        setSyncStatus("unauthorized");
        return;
      }
      if (res.kind === "conflict") {
        // Another device updated first: rebase version and retry once with our local edit
        syncMetaRef.current = { version: res.version, etag: `"v${res.version}"` };
        setSyncVersion(res.version);
        const retry = await pushCloudState(res.version, payload);
        if (retry.kind === "ok") {
          syncMetaRef.current = { version: retry.version, etag: retry.etag };
          saveSyncMeta(retry.version, retry.etag);
          setSyncVersion(retry.version);
          setSyncStatus("synced");
        } else {
          setSyncStatus("offline");
        }
        return;
      }
      syncMetaRef.current = { version: res.version, etag: res.etag };
      saveSyncMeta(res.version, res.etag);
      setSyncVersion(res.version);
      setSyncStatus("synced");
    } catch {
      setSyncStatus("offline");
    }
  }, []);

  const scheduleCloudPush = useCallback(() => {
    if (!isCloudOrigin()) return;
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    setSyncStatus("syncing");
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      flushPushToCloud();
    }, 600);
  }, [flushPushToCloud]);

  const pullFromCloud = useCallback(
    async (forceFresh = false) => {
      if (!isCloudOrigin()) {
        setSyncStatus(isExtensionContext() ? "unauthorized" : "local");
        return;
      }
      setSyncStatus("syncing");
      try {
        const res = await fetchCloudState(
          forceFresh ? null : syncMetaRef.current.etag
        );
        if (res.kind === "unauthorized") {
          setSyncStatus("unauthorized");
          return;
        }
        if (res.kind === "not_modified") {
          setSyncStatus("synced");
          return;
        }
        const { payload, migratedFromV1 } = normalizeCloudPayload(
          res.payload,
          latestStateRef.current.config
        );
        syncMetaRef.current = { version: res.version, etag: res.etag };
        saveSyncMeta(res.version, res.etag);
        setSyncVersion(res.version);
        applyCloudPayload(payload);
        setSyncStatus("synced");

        // Seamlessly upgrade v1 D1 payload to v2 in the background
        if (migratedFromV1) {
          scheduleCloudPush();
        }
      } catch {
        setSyncStatus("offline");
      }
    },
    [applyCloudPayload, scheduleCloudPush]
  );

  // Silent background sync on initial mount and when tab regains focus
  useEffect(() => {
    if (!isCloudOrigin()) return;
    pullFromCloud(false);

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !pushTimerRef.current) {
        pullFromCloud(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [pullFromCloud]);

  const updateConfig = (
    updater: SyncedBgConfig | ((prev: SyncedBgConfig) => SyncedBgConfig)
  ) => {
    setConfig((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveBgConfig(next);
      return next;
    });
    scheduleCloudPush();
  };

  const updateEngine = (next: SearchEngineId) => {
    setEngineId(next);
    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    scheduleCloudPush();
  };

  const updateBookmarks = (next: BookmarkItem[]) => {
    setBookmarks(next);
    saveBookmarks(next);
    scheduleCloudPush();
  };

  const handleOpenAdd = () => {
    setEditingBookmark(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: BookmarkItem) => {
    setEditingBookmark(item);
    setDialogOpen(true);
  };

  const handleSaveBookmark = (data: {
    name: string;
    url: string;
    size: TileSize;
    iconSlug?: string;
    brandColor?: string;
  }) => {
    if (editingBookmark) {
      updateBookmarks(
        bookmarks.map((b) =>
          b.id === editingBookmark.id ? { ...b, ...data } : b
        )
      );
    } else {
      updateBookmarks([
        ...bookmarks,
        {
          id: createBookmarkId(),
          name: data.name,
          url: data.url,
          size: data.size,
          iconSlug: data.iconSlug,
          brandColor: data.brandColor,
        },
      ]);
    }
  };

  const handleResizeBookmark = (id: string, size: TileSize) => {
    updateBookmarks(bookmarks.map((b) => (b.id === id ? { ...b, size } : b)));
  };

  const handleDeleteBookmark = (id: string) => {
    updateBookmarks(bookmarks.filter((b) => b.id !== id));
  };

  const handleRandomizeSizes = () => {
    updateBookmarks(randomizeTileSizes(bookmarks));
  };

  const handleWallpaperUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setWallpaperUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return url;
    });
    updateConfig((c) => ({ ...c, surfaceStyle: "image" }));
  };

  const toolbarIconBtnClass =
    "relative inline-flex size-9 items-center justify-center rounded-full text-zinc-800 dark:text-zinc-100 hover:bg-zinc-900/8 dark:hover:bg-white/14 active:scale-95 transition-all duration-150 cursor-pointer outline-none";

  return (
    <TooltipProvider delayDuration={200}>
      <AntigravityBackground
        resolvedTheme={resolvedTheme}
        surfaceStyle={config.surfaceStyle}
        wallpaperUrl={wallpaperUrl}
        palette={config.palette}
        craterRadius={config.craterRadius}
        craterDepth={config.craterDepth}
        spacing={config.spacing}
        motionSpeed={config.motionSpeed}
        particleOpacity={config.particleOpacity}
        showCursorGlow={config.showCursorGlow}
      />

      <main
        data-glass-optics={config.glassRefraction ? undefined : "off"}
        className="relative z-10 min-h-dvh w-full flex flex-col items-center justify-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-32 sm:py-12 sm:pb-24"
      >
        {showForeground && (
          <div className="w-full max-w-2xl flex flex-col items-center gap-8">
            {/* Polished Syne Clock with Per-Digit Antigravity Color Mutation */}
            <AntigravityClock />

            {/* Ultra-Clear Liquid Glass Search Bar with Engine-Themed Wave Rim */}
            <LiquidSearchBar
              glassRefraction={config.glassRefraction}
              engineId={engineId}
              onEngineChange={updateEngine}
              bookmarks={bookmarks}
            />

            {/* Windows 10 Solid Brand Bento Tiles */}
            <BookmarksGrid
              items={bookmarks}
              glassRefraction={config.glassRefraction}
              onReorder={updateBookmarks}
              onResize={handleResizeBookmark}
              onAddClick={handleOpenAdd}
              onEditClick={handleOpenEdit}
              onDelete={handleDeleteBookmark}
            />
          </div>
        )}

        {/* Add / Edit Tile Dialog */}
        <BookmarkDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          editing={editingBookmark}
          onSave={handleSaveBookmark}
        />

        {/* Cloud Sync & Authorized Devices / QR Pairing Dialog */}
        <DevicesDialog
          open={devicesOpen}
          onOpenChange={setDevicesOpen}
          syncStatus={syncStatus}
          syncVersion={syncVersion}
          onForceSync={() => pullFromCloud(true)}
          onPaired={() => pullFromCloud(true)}
        />

        {/* Apple iOS 26 / macOS Tahoe Morphing Floating Ultra-Clear Liquid Glass Toolbar */}
        <div
          ref={toolbarRef}
          data-ui-interactive="true"
          className="fixed right-4 sm:right-5 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-5 z-20"
        >
          <LiquidGlass
            variant="clear"
            optics={config.glassRefraction}
            followLight
            className="flex h-11 max-w-[calc(100vw-2rem)] items-center rounded-full p-1 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_12px_32px_rgba(15,23,42,0.14),inset_0_1px_1px_rgba(255,255,255,0.88),inset_0_-1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.54),inset_0_1px_1px_rgba(255,255,255,0.24),inset_0_-1px_2px_rgba(0,0,0,0.35)]"
          >
            {/* Spring-Expanding Left Action Strip (0fr <-> 1fr using @glasscn-app --glass-ease) */}
            <div
              aria-hidden={!toolbarExpanded}
              className={`grid transition-[grid-template-columns] duration-500 ease-[var(--glass-ease)] ${
                toolbarExpanded ? "grid-cols-[1fr]" : "grid-cols-[0fr]"
              }`}
            >
              <div className="min-w-0 overflow-hidden">
                <div
                  className={`flex items-center gap-0.5 pr-1 whitespace-nowrap transition-[opacity,transform,filter] duration-300 ease-out ${
                    toolbarExpanded
                      ? "opacity-100 translate-x-0 scale-100 blur-0 delay-75 pointer-events-auto"
                      : "opacity-0 translate-x-4 scale-90 blur-[2px] pointer-events-none"
                  }`}
                >
                  {/* Shuffle Win10 Tile Sizes */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        tabIndex={toolbarExpanded ? 0 : -1}
                        onClick={handleRandomizeSizes}
                        aria-label="随机打乱磁贴大小排布"
                        className={toolbarIconBtnClass}
                      >
                        <Dices className="size-[17px]" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={10}>随机磁贴大小</TooltipContent>
                  </Tooltip>

                  {/* Light / Dark / System Mode Toggle */}
                  <ModeToggle glassRefraction={config.glassRefraction} />

                  {/* Toggle Foreground Visibility */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        tabIndex={toolbarExpanded ? 0 : -1}
                        onClick={() => setShowForeground((v) => !v)}
                        aria-label={
                          showForeground ? "隐藏前景以纯看背景" : "显示前景"
                        }
                        className={toolbarIconBtnClass}
                      >
                        {showForeground ? (
                          <EyeOff className="size-[17px]" />
                        ) : (
                          <Eye className="size-[17px]" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={10}>
                      {showForeground ? "隐藏前景，纯看动态背景" : "显示前景内容"}
                    </TooltipContent>
                  </Tooltip>

                  {/* Cloud Sync & Device Management Dialog Trigger */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        tabIndex={toolbarExpanded ? 0 : -1}
                        onClick={() => setDevicesOpen(true)}
                        aria-label="云同步与已授权浏览器管理"
                        className={toolbarIconBtnClass}
                      >
                        {syncStatus === "offline" ||
                        syncStatus === "unauthorized" ? (
                          <CloudOff className="size-[17px]" />
                        ) : (
                          <Cloud className="size-[17px]" />
                        )}
                        <span
                          className={`absolute top-2 right-2 size-1.5 rounded-full ${
                            syncStatus === "synced"
                              ? "bg-emerald-500"
                              : syncStatus === "syncing"
                                ? "bg-sky-500 animate-pulse"
                                : syncStatus === "local"
                                  ? "bg-zinc-400"
                                  : "bg-amber-500"
                          }`}
                        />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={10}>
                      云同步与设备管理
                    </TooltipContent>
                  </Tooltip>

                  <div className="mx-0.5 h-4 w-px bg-zinc-900/15 dark:bg-white/18 shrink-0" />

                  {/* Appearance & Background Settings Popover */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        tabIndex={toolbarExpanded ? 0 : -1}
                        aria-label="外观与背景设置"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 sm:px-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-900/8 dark:hover:bg-white/14 active:scale-95 transition-all duration-150 cursor-pointer outline-none select-none shrink-0"
                      >
                        <SlidersHorizontal className="size-[15px]" />
                        <span>设置</span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      sideOffset={14}
                      collisionPadding={16}
                      onCloseAutoFocus={(e) => e.preventDefault()}
                      className="glass-liquid glass-materialize [--glass-liquid-opacity:66%] dark:[--glass-liquid-opacity:72%] [--glass-liquid-blur:20px] w-[min(20rem,calc(100vw-2rem))] max-h-[78dvh] overflow-y-auto overflow-x-hidden rounded-[26px] border-0 p-4 space-y-4 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_18px_46px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,0.88)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.22)]"
                    >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-4 text-primary" />
                    <span className="text-sm font-semibold">起始页外观与背景</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground rounded-full"
                    onClick={() => updateConfig(DEFAULT_BG_CONFIG)}
                  >
                    <RotateCcw className="size-3.5 mr-1" />
                    重置背景
                  </Button>
                </div>

                <Separator className="bg-zinc-900/10 dark:bg-white/12" />

                {/* Bento Tile Quick Actions */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    磁贴排布
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRandomizeSizes}
                      className="h-8 rounded-full text-xs gap-1.5 bg-white/35 dark:bg-white/8 border-zinc-900/10 dark:border-white/12"
                    >
                      <Dices className="size-3.5" />
                      随机尺寸
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => updateBookmarks(DEFAULT_BOOKMARKS)}
                      className="h-8 rounded-full text-xs gap-1.5 bg-white/35 dark:bg-white/8 border-zinc-900/10 dark:border-white/12"
                    >
                      <RotateCcw className="size-3.5" />
                      恢复默认
                    </Button>
                  </div>
                </div>

                {/* Appearance Mode (Light / Dark / System) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-muted-foreground">
                      外观模式
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      当前：{resolvedTheme === "dark" ? "深色" : "浅色"}
                    </span>
                  </div>
                  <Tabs
                    value={theme}
                    onValueChange={(v) => setTheme(v as Theme)}
                  >
                    <TabsList className="grid w-full grid-cols-3 h-8">
                      <TabsTrigger value="light" className="text-xs">
                        浅色
                      </TabsTrigger>
                      <TabsTrigger value="dark" className="text-xs">
                        深色
                      </TabsTrigger>
                      <TabsTrigger value="system" className="text-xs">
                        随系统
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                {/* Surface Style */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    背景质感
                  </Label>
                  <Tabs
                    value={config.surfaceStyle}
                    onValueChange={(v) =>
                      updateConfig((c) => ({
                        ...c,
                        surfaceStyle: v as SurfaceStyle,
                      }))
                    }
                  >
                    <TabsList className="grid w-full grid-cols-3 h-8">
                      <TabsTrigger value="solid" className="text-xs">
                        纯净底色
                      </TabsTrigger>
                      <TabsTrigger value="aurora" className="text-xs">
                        极光氛围
                      </TabsTrigger>
                      <TabsTrigger value="image" className="text-xs">
                        自定义壁纸
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>

                  {config.surfaceStyle === "image" && (
                    <div className="flex items-center gap-2 pt-1">
                      <Label
                        htmlFor="wallpaper-upload"
                        className="inline-flex items-center gap-1.5 cursor-pointer rounded-full border border-zinc-900/12 dark:border-white/14 bg-white/45 dark:bg-white/8 px-3 py-1.5 text-xs font-medium hover:bg-white/65 dark:hover:bg-white/14 transition-colors w-full justify-center"
                      >
                        <ImagePlus className="size-3.5" />
                        <span>选择本地图片预览叠加效果</span>
                      </Label>
                      <input
                        id="wallpaper-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleWallpaperUpload}
                      />
                    </div>
                  )}
                </div>

                {/* Palette */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    碎纸配色
                  </Label>
                  <Tabs
                    value={config.palette}
                    onValueChange={(v) =>
                      updateConfig((c) => ({
                        ...c,
                        palette: v as PalettePreset,
                      }))
                    }
                  >
                    <TabsList className="grid w-full grid-cols-3 h-8">
                      <TabsTrigger value="antigravity" className="text-xs">
                        Antigravity
                      </TabsTrigger>
                      <TabsTrigger value="pastel" className="text-xs">
                        柔彩
                      </TabsTrigger>
                      <TabsTrigger value="monochrome" className="text-xs">
                        极简黑白
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                <Separator className="bg-zinc-900/10 dark:bg-white/12" />

                {/* Sliders */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <Label className="text-xs">凹陷半径</Label>
                      <span className="text-muted-foreground tabular-nums">
                        {config.craterRadius}px
                      </span>
                    </div>
                    <Slider
                      min={90}
                      max={340}
                      step={10}
                      value={[config.craterRadius]}
                      onValueChange={([v]) =>
                        updateConfig((c) => ({ ...c, craterRadius: v }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <Label className="text-xs">凹陷推开力度</Label>
                      <span className="text-muted-foreground tabular-nums">
                        {config.craterDepth.toFixed(2)}x
                      </span>
                    </div>
                    <Slider
                      min={0.3}
                      max={2.0}
                      step={0.05}
                      value={[config.craterDepth]}
                      onValueChange={([v]) =>
                        updateConfig((c) => ({ ...c, craterDepth: v }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <Label className="text-xs">碎纸间距（越小越密）</Label>
                      <span className="text-muted-foreground tabular-nums">
                        {config.spacing}px
                      </span>
                    </div>
                    <Slider
                      min={22}
                      max={54}
                      step={2}
                      value={[config.spacing]}
                      onValueChange={([v]) =>
                        updateConfig((c) => ({ ...c, spacing: v }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <Label className="text-xs">自然飘动速度</Label>
                      <span className="text-muted-foreground tabular-nums">
                        {config.motionSpeed.toFixed(1)}x
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={2}
                      step={0.1}
                      value={[config.motionSpeed]}
                      onValueChange={([v]) =>
                        updateConfig((c) => ({ ...c, motionSpeed: v }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <Label className="text-xs">碎纸透明度</Label>
                      <span className="text-muted-foreground tabular-nums">
                        {Math.round(config.particleOpacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={[config.particleOpacity]}
                      onValueChange={([v]) =>
                        updateConfig((c) => ({ ...c, particleOpacity: v }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Label htmlFor="cursor-glow" className="text-xs">
                      光标微弱凹陷光晕
                    </Label>
                    <Switch
                      id="cursor-glow"
                      checked={config.showCursorGlow}
                      onCheckedChange={(v) =>
                        updateConfig((c) => ({ ...c, showCursorGlow: v }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Label htmlFor="glass-refraction" className="text-xs">
                      光学折射滤镜（仅 Edge/Chrome）
                    </Label>
                    <Switch
                      id="glass-refraction"
                      checked={config.glassRefraction}
                      onCheckedChange={(v) =>
                        updateConfig((c) => ({ ...c, glassRefraction: v }))
                      }
                    />
                  </div>
                </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>

            {/* Right-Anchored Morph Toggle Button (Zero-Shift Sliders <-> X Cross-Rotation) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setToolbarExpanded((v) => !v)}
                  aria-expanded={toolbarExpanded}
                  aria-label={toolbarExpanded ? "收起工具栏" : "展开快捷工具与设置"}
                  className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full text-zinc-800 dark:text-zinc-100 hover:bg-zinc-900/8 dark:hover:bg-white/14 active:scale-92 transition-all duration-150 cursor-pointer outline-none"
                >
                  <SlidersHorizontal
                    className={`size-[17px] transition-all duration-350 ease-[var(--glass-ease)] ${
                      toolbarExpanded
                        ? "rotate-90 scale-50 opacity-0"
                        : "rotate-0 scale-100 opacity-100"
                    }`}
                  />
                  <X
                    className={`absolute size-[17px] transition-all duration-350 ease-[var(--glass-ease)] ${
                      toolbarExpanded
                        ? "rotate-0 scale-100 opacity-100"
                        : "-rotate-90 scale-50 opacity-0"
                    }`}
                  />
                  <span
                    className={`absolute top-1.5 right-1.5 size-1.5 rounded-full transition-all duration-250 ${
                      toolbarExpanded ? "scale-0 opacity-0" : "scale-100 opacity-100"
                    } ${
                      syncStatus === "synced"
                        ? "bg-emerald-500"
                        : syncStatus === "syncing"
                          ? "bg-sky-500 animate-pulse"
                          : syncStatus === "local"
                            ? "bg-zinc-400"
                            : "bg-amber-500"
                    }`}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side={toolbarExpanded ? "top" : "left"} sideOffset={10}>
                {toolbarExpanded ? "收起" : "展开工具栏与设置"}
              </TooltipContent>
            </Tooltip>
          </LiquidGlass>
        </div>
      </main>
    </TooltipProvider>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  deriveTitleFromUrl,
  extractDomain,
  getFaviconUrl,
  normalizeBookmarkUrl,
  resolveBookmarkBrand,
  TILE_SIZE_META,
  type BookmarkItem,
  type TileSize,
} from "@/lib/bookmarks";
import { BRAND_COLOR_SWATCHES, getBrandIconUrls } from "@/lib/brands";

interface BookmarkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: BookmarkItem | null;
  onSave: (data: {
    name: string;
    url: string;
    size: TileSize;
    iconSlug?: string;
    brandColor?: string;
  }) => void;
}

const SIZE_ORDER: TileSize[] = ["sm", "bar", "md", "wide"];

export function BookmarkDialog({
  open,
  onOpenChange,
  editing,
  onSave,
}: BookmarkDialogProps) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [size, setSize] = useState<TileSize>("md");
  const [iconSlug, setIconSlug] = useState("");
  const [brandColor, setBrandColor] = useState("");
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [favFailed, setFavFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setUrl(editing?.url ?? "");
      setName(editing?.name ?? "");
      setSize(editing?.size ?? "md");
      setIconSlug(editing?.iconSlug ?? "");
      setBrandColor(editing?.brandColor ?? "");
      setCandidateIdx(0);
      setFavFailed(false);
    }
  }, [open, editing]);

  const resolvedBrand = resolveBookmarkBrand({
    url: url || "https://example.com",
    iconSlug: iconSlug || undefined,
    brandColor: brandColor || undefined,
  });

  const iconCandidates = resolvedBrand.slug
    ? getBrandIconUrls(resolvedBrand.slug, "ffffff")
    : [];
  const previewSvg = iconCandidates[candidateIdx] ?? null;
  const previewFavicon =
    !previewSvg && url.trim() && !favFailed ? getFaviconUrl(url) : null;
  const previewDomain = url.trim() ? extractDomain(url) : "";
  const previewTitle =
    name.trim() || (previewDomain ? deriveTitleFromUrl(url) : "磁贴预览");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeBookmarkUrl(url);
    if (!normalized) return;
    const finalName = name.trim() || deriveTitleFromUrl(normalized);
    onSave({
      name: finalName,
      url: normalized,
      size,
      iconSlug: iconSlug.trim() || undefined,
      brandColor: brandColor.trim() || undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-ui-interactive="true"
        className="glass-liquid-clear sm:max-w-md max-h-[86dvh] overflow-y-auto overflow-x-hidden rounded-[26px] sm:rounded-[28px] border-0 p-4 sm:p-6 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_24px_60px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,0.88)] dark:shadow-[0_28px_64px_rgba(0,0,0,0.62),inset_0_1px_1px_rgba(255,255,255,0.24)]"
      >
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            {editing ? "编辑磁贴" : "添加新磁贴"}
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-600 dark:text-zinc-400">
            自动匹配 Simple Icons / Iconify 纯白矢量图标与官方主题色，也支持手动输入图标名（如 <code className="font-mono">openai</code> 或 <code className="font-mono">ri:grok-ai-fill</code>）。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Live Spotify-style Solid Brand Tile Preview */}
          <div
            className="flex h-20 items-center justify-center gap-3.5 rounded-2xl px-5 text-white shadow-md transition-colors duration-200 ring-1 ring-inset ring-white/20"
            style={{ backgroundColor: resolvedBrand.color }}
          >
            {previewSvg ? (
              <img
                key={previewSvg}
                src={previewSvg}
                alt=""
                className="size-9 shrink-0 object-contain"
                onError={() => setCandidateIdx((i) => i + 1)}
              />
            ) : previewFavicon ? (
              <img
                src={previewFavicon}
                alt=""
                className="size-8 shrink-0 rounded-lg bg-white/90 p-1 object-contain"
                onError={() => setFavFailed(true)}
              />
            ) : (
              <Globe className="size-8 shrink-0 text-white/90" />
            )}
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold tracking-tight text-white">
                {previewTitle}
              </div>
              <div className="truncate text-[11px] text-white/75">
                {previewDomain || "example.com"} · {TILE_SIZE_META[size].label}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bm-url" className="text-xs font-medium">
              网址 URL
            </Label>
            <Input
              id="bm-url"
              type="text"
              required
              autoFocus
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setCandidateIdx(0);
                setFavFailed(false);
              }}
              placeholder="例如 open.spotify.com 或 github.com"
              className="h-10 rounded-xl bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14 text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-500/80 dark:placeholder:text-zinc-400/80"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bm-name" className="text-xs font-medium">
                显示名称（可选）
              </Label>
              <Input
                id="bm-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="自动取域名"
                className="h-9 rounded-xl bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14 text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-500/80 dark:placeholder:text-zinc-400/80"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bm-slug" className="text-xs font-medium">
                图标名 (Simple Icons / Iconify)
              </Label>
              <Input
                id="bm-slug"
                type="text"
                value={iconSlug}
                onChange={(e) => {
                  setIconSlug(e.target.value);
                  setCandidateIdx(0);
                }}
                placeholder={resolvedBrand.slug || "如 openai / spotify"}
                className="h-9 rounded-xl bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14 text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-500/80 dark:placeholder:text-zinc-400/80"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium">磁贴品牌色</Label>
              {brandColor ? (
                <button
                  type="button"
                  onClick={() => setBrandColor("")}
                  className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                >
                  恢复自动配色
                </button>
              ) : (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  自动：{resolvedBrand.color}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {BRAND_COLOR_SWATCHES.map((hex) => {
                const selected =
                  (brandColor || resolvedBrand.color).toLowerCase() ===
                  hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`选择颜色 ${hex}`}
                    onClick={() => setBrandColor(hex)}
                    className={`size-6 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                      selected
                        ? "ring-2 ring-offset-2 ring-zinc-900 dark:ring-white ring-offset-transparent scale-110"
                        : "ring-1 ring-black/15 dark:ring-white/20"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
              <label
                title="自定义任意 Hex 颜色"
                className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-zinc-500/50 text-[10px] font-medium cursor-pointer hover:scale-110 transition-transform overflow-hidden"
              >
                <input
                  type="color"
                  value={resolvedBrand.color}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="size-8 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">磁贴尺寸</Label>
            <Tabs value={size} onValueChange={(v) => setSize(v as TileSize)}>
              <TabsList className="grid w-full grid-cols-4 h-9">
                {SIZE_ORDER.map((s) => (
                  <TabsTrigger key={s} value={s} className="text-xs">
                    {TILE_SIZE_META[s].shortLabel}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <DialogFooter className="pt-1 gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="rounded-full"
            >
              取消
            </Button>
            <Button
              type="submit"
              className="rounded-full bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 px-5"
            >
              {editing ? "保存修改" : "添加磁贴"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

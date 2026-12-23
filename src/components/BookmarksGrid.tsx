import { useEffect, useState, type CSSProperties } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Maximize2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  extractDomain,
  getFaviconUrl,
  resolveBookmarkBrand,
  TILE_SIZE_META,
  type BookmarkItem,
  type TileSize,
} from "@/lib/bookmarks";
import { getBrandIconUrls, isDarkHex } from "@/lib/brands";

const GLASS_MENU_SURFACE =
  "glass-liquid [--glass-liquid-opacity:66%] dark:[--glass-liquid-opacity:72%] [--glass-liquid-blur:18px] min-w-44 rounded-[22px] border-0 p-1.5 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_16px_40px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.88)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.58),inset_0_1px_1px_rgba(255,255,255,0.22)]";

const SIZE_ORDER: TileSize[] = ["sm", "bar", "md", "wide"];

function TileBrandIcon({
  item,
  sizeClass = "size-8",
}: {
  item: BookmarkItem;
  sizeClass?: string;
}) {
  const { slug } = resolveBookmarkBrand(item);
  const candidates = slug ? getBrandIconUrls(slug, "ffffff") : [];
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [favFailed, setFavFailed] = useState(false);

  useEffect(() => {
    setCandidateIdx(0);
    setFavFailed(false);
  }, [slug, item.url]);

  // 1. Primary: Pure white vector silhouette (Simple Icons + Iconify multi-tier fallback)
  const activeSvg = candidates[candidateIdx];
  if (activeSvg) {
    return (
      <img
        key={activeSvg}
        src={activeSvg}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setCandidateIdx((i) => i + 1)}
        className={`${sizeClass} object-contain select-none pointer-events-none`}
      />
    );
  }

  // 2. Fallback: Site favicon for niche/custom URLs
  const fav = getFaviconUrl(item.url);
  if (fav && !favFailed) {
    return (
      <img
        src={fav}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setFavFailed(true)}
        className={`${sizeClass} rounded-lg bg-white/90 p-1 shadow-xs object-contain select-none pointer-events-none`}
      />
    );
  }

  // 3. Last resort: Crisp white monogram letter
  const letter = (item.name.trim()[0] || extractDomain(item.url)[0] || "?")
    .toUpperCase();
  return (
    <span
      className={`inline-flex ${sizeClass} items-center justify-center rounded-xl bg-white/18 text-base font-bold text-white select-none`}
    >
      {letter}
    </span>
  );
}

function getSolidSurfaceStyle(color: string): CSSProperties {
  const darkBrand = isDarkHex(color);
  return {
    backgroundColor: color,
    boxShadow: darkBrand
      ? "inset 0 0 0 1px rgba(255,255,255,0.16), 0 10px 26px rgba(0,0,0,0.28)"
      : undefined,
  };
}

interface MetroTileVisualProps {
  item: BookmarkItem;
  isDragging?: boolean;
  isOverlay?: boolean;
}

function MetroTileVisual({
  item,
  isDragging = false,
  isOverlay = false,
}: MetroTileVisualProps) {
  const { color } = resolveBookmarkBrand(item);
  const domain = extractDomain(item.url);
  const surfaceStyle = getSolidSurfaceStyle(color);

  const solidBaseClass =
    "text-white ring-1 ring-inset ring-white/16 hover:ring-white/45 shadow-[0_10px_26px_rgba(15,23,42,0.16)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.48)]";
  const interactiveClass = isOverlay
    ? "scale-[1.03] shadow-[0_24px_54px_rgba(15,23,42,0.28)] cursor-grabbing"
    : "hover:-translate-y-0.5 hover:scale-[1.018] active:scale-[0.975] cursor-pointer";

  // 1x1 Small Tile: Pure white centered logo
  if (item.size === "sm") {
    const tile = (
      <a
        href={item.url}
        draggable={false}
        aria-label={item.name}
        style={surfaceStyle}
        onClick={(e) => {
          if (isDragging || isOverlay) e.preventDefault();
        }}
        className={`group/tile ${solidBaseClass} ${interactiveClass} relative flex size-full items-center justify-center rounded-[15px] transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50`}
      >
        <TileBrandIcon
          item={item}
          sizeClass="size-7 sm:size-8 transition-transform duration-200 group-hover/tile:scale-110"
        />
      </a>
    );

    if (isOverlay || isDragging) return tile;
    return (
      <Tooltip>
        <TooltipTrigger asChild>{tile}</TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {item.name}
        </TooltipContent>
      </Tooltip>
    );
  }

  // 2x1 Slim Horizontal Brand Brick
  if (item.size === "bar") {
    return (
      <a
        href={item.url}
        draggable={false}
        style={surfaceStyle}
        onClick={(e) => {
          if (isDragging || isOverlay) e.preventDefault();
        }}
        className={`group/tile ${solidBaseClass} ${interactiveClass} relative flex size-full items-center gap-3 rounded-[15px] px-4 transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50`}
      >
        <TileBrandIcon
          item={item}
          sizeClass="size-6 sm:size-7 shrink-0 transition-transform duration-200 group-hover/tile:scale-110"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold tracking-tight leading-tight text-white">
            {item.name}
          </div>
          <div className="truncate text-[11px] leading-tight mt-0.5 text-white/75">
            {domain}
          </div>
        </div>
      </a>
    );
  }

  // 2x2 Classic Windows 10 Medium Square Tile (centered white logo + bottom-left label)
  if (item.size === "md") {
    return (
      <a
        href={item.url}
        draggable={false}
        style={surfaceStyle}
        onClick={(e) => {
          if (isDragging || isOverlay) e.preventDefault();
        }}
        className={`group/tile ${solidBaseClass} ${interactiveClass} relative flex size-full flex-col items-center justify-center rounded-[16px] p-4 transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50`}
      >
        <ArrowUpRight className="absolute top-3 right-3 size-3.5 text-white opacity-0 -translate-x-0.5 translate-y-0.5 transition-all duration-200 group-hover/tile:opacity-85 group-hover/tile:translate-x-0 group-hover/tile:translate-y-0" />
        <TileBrandIcon
          item={item}
          sizeClass="mb-3 size-11 sm:size-12 transition-transform duration-200 group-hover/tile:scale-110"
        />
        <div className="absolute bottom-2.5 left-3.5 right-3.5 truncate text-xs font-medium text-white/95">
          {item.name}
        </div>
      </a>
    );
  }

  // 4x2 Wide Hero Tile — Iconic Spotify Start Menu style: centered white logo + bold wordmark
  return (
    <a
      href={item.url}
      draggable={false}
      style={surfaceStyle}
      onClick={(e) => {
        if (isDragging || isOverlay) e.preventDefault();
      }}
      className={`group/tile ${solidBaseClass} ${interactiveClass} relative flex size-full items-center justify-center gap-4 rounded-[16px] px-6 transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50`}
    >
      <ArrowUpRight className="absolute top-3.5 right-3.5 size-4 text-white opacity-0 -translate-x-0.5 translate-y-0.5 transition-all duration-200 group-hover/tile:opacity-85 group-hover/tile:translate-x-0 group-hover/tile:translate-y-0" />
      <TileBrandIcon
        item={item}
        sizeClass="size-12 sm:size-14 shrink-0 transition-transform duration-200 group-hover/tile:scale-108"
      />
      <div className="min-w-0">
        <div className="truncate text-2xl sm:text-[28px] font-bold tracking-tight leading-none text-white">
          {item.name}
        </div>
      </div>
    </a>
  );
}

interface SortableMetroTileProps {
  item: BookmarkItem;
  glassRefraction: boolean;
  onEdit: (item: BookmarkItem) => void;
  onResize: (id: string, size: TileSize) => void;
  onDelete: (id: string) => void;
}

function SortableMetroTile({
  item,
  glassRefraction,
  onEdit,
  onResize,
  onDelete,
}: SortableMetroTileProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.25 : 1,
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={setNodeRef}
          style={style}
          {...attributes}
          {...listeners}
          className={`${TILE_SIZE_META[item.size].gridClass} touch-manipulation`}
        >
          <MetroTileVisual item={item} isDragging={isDragging} />
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent
        data-ui-interactive="true"
        data-glass-optics={glassRefraction ? undefined : "off"}
        className={GLASS_MENU_SURFACE}
      >
        <ContextMenuItem
          onClick={() =>
            window.open(item.url, "_blank", "noopener,noreferrer")
          }
          className="rounded-full px-3 py-2 cursor-pointer gap-2.5 focus:bg-white/40 dark:focus:bg-white/12"
        >
          <ExternalLink className="size-3.5 text-zinc-600 dark:text-zinc-300" />
          <span>新标签页打开</span>
        </ContextMenuItem>

        <ContextMenuSub>
          <ContextMenuSubTrigger className="rounded-full px-3 py-2 cursor-pointer gap-2.5 focus:bg-white/40 dark:focus:bg-white/12 data-[state=open]:bg-white/35 dark:data-[state=open]:bg-white/12">
            <Maximize2 className="size-3.5 text-zinc-600 dark:text-zinc-300" />
            <span>调整磁贴大小</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent
            data-ui-interactive="true"
            data-glass-optics={glassRefraction ? undefined : "off"}
            className={GLASS_MENU_SURFACE}
          >
            {SIZE_ORDER.map((sz) => (
              <ContextMenuItem
                key={sz}
                onClick={() => onResize(item.id, sz)}
                className="flex items-center justify-between gap-3 rounded-full px-3 py-2 cursor-pointer focus:bg-white/40 dark:focus:bg-white/12"
              >
                <span>{TILE_SIZE_META[sz].label}</span>
                {item.size === sz && (
                  <Check className="size-3.5 text-zinc-900 dark:text-white" />
                )}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuItem
          onClick={() => onEdit(item)}
          className="rounded-full px-3 py-2 cursor-pointer gap-2.5 focus:bg-white/40 dark:focus:bg-white/12"
        >
          <Pencil className="size-3.5 text-zinc-600 dark:text-zinc-300" />
          <span>编辑磁贴与配色</span>
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            navigator.clipboard?.writeText(item.url).catch(() => {});
          }}
          className="rounded-full px-3 py-2 cursor-pointer gap-2.5 focus:bg-white/40 dark:focus:bg-white/12"
        >
          <Copy className="size-3.5 text-zinc-600 dark:text-zinc-300" />
          <span>复制网址</span>
        </ContextMenuItem>
        <ContextMenuSeparator className="my-1 bg-zinc-900/10 dark:bg-white/12" />
        <ContextMenuItem
          variant="destructive"
          onClick={() => onDelete(item.id)}
          className="rounded-full px-3 py-2 cursor-pointer gap-2.5 focus:bg-red-500/14"
        >
          <Trash2 className="size-3.5" />
          <span>删除磁贴</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

interface BookmarksGridProps {
  items: BookmarkItem[];
  glassRefraction: boolean;
  onReorder: (nextItems: BookmarkItem[]) => void;
  onResize: (id: string, size: TileSize) => void;
  onAddClick: () => void;
  onEditClick: (item: BookmarkItem) => void;
  onDelete: (id: string) => void;
}

export function BookmarksGrid({
  items,
  glassRefraction,
  onReorder,
  onResize,
  onAddClick,
  onEditClick,
  onDelete,
}: BookmarksGridProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const activeItem = activeId
    ? items.find((i) => i.id === activeId) ?? null
    : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onReorder(arrayMove(items, oldIndex, newIndex));
    }
  };

  return (
    <section
      data-ui-interactive="true"
      aria-label="磁贴收藏夹"
      className="w-full max-w-[540px] sm:max-w-[640px] pointer-events-auto"
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <SortableContext
          items={items.map((i) => i.id)}
          strategy={rectSortingStrategy}
        >
          <div className="grid grid-cols-4 sm:grid-cols-6 auto-rows-[68px] sm:auto-rows-[78px] grid-flow-dense gap-2.5 sm:gap-3">
            {items.map((item) => (
              <SortableMetroTile
                key={item.id}
                item={item}
                glassRefraction={glassRefraction}
                onEdit={onEditClick}
                onResize={onResize}
                onDelete={onDelete}
              />
            ))}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onAddClick}
                  aria-label="添加新磁贴"
                  data-glass-optics={glassRefraction ? undefined : "off"}
                  className="col-span-1 row-span-1 glass-liquid-clear flex size-full items-center justify-center rounded-[15px] border border-dashed border-zinc-900/22 dark:border-white/22 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer select-none"
                >
                  <Plus className="size-5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                添加新磁贴
              </TooltipContent>
            </Tooltip>
          </div>
        </SortableContext>

        <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
          {activeItem ? (
            <div
              className={
                activeItem.size === "wide"
                  ? "w-[320px] h-[168px]"
                  : activeItem.size === "md"
                    ? "w-[168px] h-[168px]"
                    : activeItem.size === "bar"
                      ? "w-[168px] h-[78px]"
                      : "w-[78px] h-[78px]"
              }
            >
              <MetroTileVisual item={activeItem} isOverlay />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </section>
  );
}

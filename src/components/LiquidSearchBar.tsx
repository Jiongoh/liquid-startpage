import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import {
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { BaiduIcon, GitHubIcon, GoogleIcon } from "@/components/EngineIcons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/glass/dropdown-menu";
import { LiquidGlass } from "@/components/glass/liquid-glass";
import { LiquidWaveBorder } from "@/components/LiquidWaveBorder";
import {
  extractDomain,
  resolveBookmarkBrand,
  type BookmarkItem,
} from "@/lib/bookmarks";
import {
  fetchSuggestions,
  getCachedSuggestions,
  type RemoteSuggestion,
} from "@/lib/suggest";

export interface SearchEngine {
  id: "google" | "baidu" | "github";
  name: string;
  domain: string;
  url: string;
  placeholder: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  iconClassName?: string;
}

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: "google",
    name: "Google",
    domain: "google.com",
    url: "https://www.google.com/search?q=",
    placeholder: "用 Google 搜索，或输入网址…",
    icon: GoogleIcon,
  },
  {
    id: "baidu",
    name: "Baidu",
    domain: "baidu.com",
    url: "https://www.baidu.com/s?wd=",
    placeholder: "用百度搜索，或输入网址…",
    icon: BaiduIcon,
  },
  {
    id: "github",
    name: "GitHub",
    domain: "github.com",
    url: "https://github.com/search?q=",
    placeholder: "搜索 GitHub 仓库或代码…",
    icon: GitHubIcon,
    iconClassName: "text-zinc-900 dark:text-zinc-50",
  },
];

const ENGINE_STORAGE_KEY = "safari-homepage-engine";

function looksLikeUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(s);
}

function normalizeUrl(raw: string): string {
  const s = raw.trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

interface SuggestionRow {
  id: string;
  kind: "url" | "bookmark" | "search" | "suggest" | "repo";
  url: string;
  text: string;
  subtitle?: string;
  badge?: string;
  fillText?: string;
  brandColor?: string;
  engine?: SearchEngine;
}

interface LiquidSearchBarProps {
  glassRefraction?: boolean;
  engineId?: SearchEngine["id"];
  onEngineChange?: (id: SearchEngine["id"]) => void;
  bookmarks?: BookmarkItem[];
}

/** Renders Google/Safari-style prefix highlight: typed prefix subtle, predicted completion bold */
function HighlightedSuggestion({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const q = query.trim();
  if (!q) {
    return <span className="font-medium text-zinc-900 dark:text-zinc-50">{text}</span>;
  }
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQ);

  if (idx === -1) {
    return (
      <span className="font-medium text-zinc-900 dark:text-zinc-50">{text}</span>
    );
  }

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);

  return (
    <span className="truncate">
      {before ? (
        <strong className="font-semibold text-zinc-950 dark:text-white">
          {before}
        </strong>
      ) : null}
      <span className="font-normal text-zinc-600 dark:text-zinc-300">
        {match}
      </span>
      {after ? (
        <strong className="font-semibold text-zinc-950 dark:text-white">
          {after}
        </strong>
      ) : null}
    </span>
  );
}

export function LiquidSearchBar({
  glassRefraction = false,
  engineId: controlledEngineId,
  onEngineChange,
  bookmarks = [],
}: LiquidSearchBarProps) {
  const [uncontrolledEngineId, setUncontrolledEngineId] = useState<
    SearchEngine["id"]
  >(() => {
    try {
      const saved = localStorage.getItem(ENGINE_STORAGE_KEY);
      if (saved === "google" || saved === "baidu" || saved === "github") {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return "google";
  });

  const engineId = controlledEngineId ?? uncontrolledEngineId;

  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteItems, setRemoteItems] = useState<RemoteSuggestion[]>([]);
  const [isLoadingRemote, setIsLoadingRemote] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const focusInputAfterCloseRef = useRef(false);
  const isComposingRef = useRef(false);
  const [composing, setComposing] = useState(false);

  const activeEngine = useMemo(
    () => SEARCH_ENGINES.find((e) => e.id === engineId) ?? SEARCH_ENGINES[0],
    [engineId]
  );

  const secondaryEngines = useMemo(
    () => SEARCH_ENGINES.filter((e) => e.id !== activeEngine.id),
    [activeEngine]
  );

  const selectEngine = (id: SearchEngine["id"]) => {
    setUncontrolledEngineId(id);
    onEngineChange?.(id);
    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, id);
    } catch {
      // ignore
    }
    focusInputAfterCloseRef.current = true;
  };

  // Press "/" outside editable fields to focus search bar immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Debounced live official autocomplete fetch (Google / Baidu / GitHub)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !focused || menuOpen || composing || looksLikeUrl(trimmed)) {
      if (!trimmed || looksLikeUrl(trimmed)) {
        setRemoteItems([]);
        setIsLoadingRemote(false);
      }
      return;
    }

    const cached = getCachedSuggestions(activeEngine.id, trimmed);
    if (cached) {
      setRemoteItems(cached);
      setIsLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    const delayMs = activeEngine.id === "github" ? 280 : 160;
    setIsLoadingRemote(true);

    const timer = window.setTimeout(() => {
      fetchSuggestions(activeEngine.id, trimmed, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setRemoteItems(items);
            setIsLoadingRemote(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setIsLoadingRemote(false);
          }
        });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, activeEngine.id, focused, menuOpen, composing]);

  const navigate = (targetUrl: string) => {
    window.location.assign(targetUrl);
  };

  const handleSubmit = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (looksLikeUrl(trimmed)) {
      navigate(normalizeUrl(trimmed));
      return;
    }
    navigate(`${activeEngine.url}${encodeURIComponent(trimmed)}`);
  };

  const fillInput = (nextText: string) => {
    setQuery(nextText);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  // Instant 0ms local bookmark matching
  const matchedBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || bookmarks.length === 0) return [];
    return bookmarks
      .filter((bm) => {
        const name = bm.name.toLowerCase();
        const domain = extractDomain(bm.url).toLowerCase();
        return name.includes(q) || domain.includes(q);
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts;
      })
      .slice(0, 2);
  }, [query, bookmarks]);

  const suggestions = useMemo<SuggestionRow[]>(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const rows: SuggestionRow[] = [];

    // 1. Direct URL jump when input looks like a domain/URL
    if (looksLikeUrl(trimmed)) {
      rows.push({
        id: `url:${trimmed}`,
        kind: "url",
        url: normalizeUrl(trimmed),
        text: trimmed,
        badge: "直达",
      });
    }

    // 2. Instant local bookmark matches
    for (const bm of matchedBookmarks) {
      const brand = resolveBookmarkBrand(bm);
      rows.push({
        id: `bm:${bm.id}`,
        kind: "bookmark",
        url: bm.url,
        text: bm.name,
        subtitle: extractDomain(bm.url),
        badge: "书签",
        brandColor: brand.color,
      });
    }

    // 3. Primary direct search action (always clear for GitHub, or when no exact live match tops the list)
    const lowerTrimmed = trimmed.toLowerCase();
    const hasExactRemoteSuggest = remoteItems.some(
      (item) =>
        item.kind === "suggest" && item.text.toLowerCase() === lowerTrimmed
    );

    if (activeEngine.id === "github" || !hasExactRemoteSuggest) {
      rows.push({
        id: `search:${activeEngine.id}:${trimmed}`,
        kind: "search",
        engine: activeEngine,
        url: `${activeEngine.url}${encodeURIComponent(trimmed)}`,
        text: trimmed,
        badge: "Enter",
      });
    }

    // 4. Official live autocomplete suggestions / GitHub repository previews
    for (const item of remoteItems) {
      if (item.kind === "repo") {
        rows.push({
          id: `repo:${item.url}`,
          kind: "repo",
          engine: activeEngine,
          url: item.url,
          text: item.text,
          subtitle: item.subtitle,
          badge: item.meta,
        });
      } else {
        rows.push({
          id: `sug:${activeEngine.id}:${item.text}`,
          kind: "suggest",
          url: item.url,
          text: item.text,
          fillText: item.text,
          badge:
            item.text.toLowerCase() === lowerTrimmed ? "Enter" : undefined,
        });
      }
    }

    return rows;
  }, [query, activeEngine, matchedBookmarks, remoteItems]);

  // Clamp activeIndex if suggestion list shrinks
  useEffect(() => {
    if (activeIndex >= suggestions.length) {
      setActiveIndex(-1);
    }
  }, [activeIndex, suggestions.length]);

  const showSuggestions = focused && !menuOpen && suggestions.length > 0;
  const ActiveEngineIcon = activeEngine.icon;

  return (
    <div
      data-ui-interactive="true"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="group relative w-full max-w-2xl pointer-events-auto"
    >
      {/* iOS 26 Ultra-Clear Liquid Glass Capsule + Organic Undulating Apple Wave Rim */}
      <LiquidGlass
        variant="clear"
        optics={glassRefraction}
        followLight
        className={`before:hidden relative flex h-13 w-full items-center gap-2 rounded-full px-2.5 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] transition-[transform,box-shadow] duration-300 ease-out ${
          focused
            ? "scale-[1.015] shadow-[0_18px_46px_rgba(15,23,42,0.16),inset_0_1px_1.5px_rgba(255,255,255,0.96),inset_0_-1px_2px_rgba(15,23,42,0.08)] dark:shadow-[0_22px_52px_rgba(0,0,0,0.62),inset_0_1px_1.5px_rgba(255,255,255,0.34),inset_0_-1px_2px_rgba(0,0,0,0.4)]"
            : "scale-100 shadow-[0_12px_32px_rgba(15,23,42,0.10),inset_0_1px_1px_rgba(255,255,255,0.88),inset_0_-1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.48),inset_0_1px_1px_rgba(255,255,255,0.24),inset_0_-1px_2px_rgba(0,0,0,0.35)]"
        }`}
      >
        {/* Real-time undulating liquid wave: engine-specific palette + smooth +15% speed-up & pulse on focus */}
        <LiquidWaveBorder
          theme={activeEngine.id}
          hovered={hovered || menuOpen}
          focused={focused}
          cycleSeconds={3.6}
          focusSpeedMultiplier={1.15}
          waveAmplitude={2.0}
        />

        {/* Custom Liquid Glass Engine Switcher */}
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={`搜索引擎：${activeEngine.name}（点击切换）`}
              aria-label={`当前搜索引擎：${activeEngine.name}，点击切换`}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-transparent hover:bg-zinc-900/8 dark:hover:bg-white/12 border-0 transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <ActiveEngineIcon
                className={`size-[18px] shrink-0 ${activeEngine.iconClassName ?? ""}`}
              />
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="start"
            sideOffset={12}
            data-glass-optics={glassRefraction ? undefined : "off"}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (focusInputAfterCloseRef.current) {
                focusInputAfterCloseRef.current = false;
                inputRef.current?.focus();
              }
            }}
            className="glass-liquid [--glass-liquid-opacity:62%] dark:[--glass-liquid-opacity:68%] [--glass-liquid-blur:18px] min-w-52 rounded-[26px] p-2 space-y-1.5 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_16px_40px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.88),inset_0_-1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.58),inset_0_1px_1px_rgba(255,255,255,0.22),inset_0_-1px_2px_rgba(0,0,0,0.35)]"
          >
            {SEARCH_ENGINES.map((engine) => {
              const active = engine.id === activeEngine.id;
              const Icon = engine.icon;
              return (
                <DropdownMenuItem
                  key={engine.id}
                  onClick={() => selectEngine(engine.id)}
                  className={`group/pill flex h-11 items-center justify-between gap-3 rounded-full px-2.5 py-1.5 cursor-pointer transition-all duration-150 ${
                    active
                      ? "bg-white/45 dark:bg-white/14 ring-1 ring-inset ring-zinc-900/10 dark:ring-white/20 shadow-xs"
                      : "bg-white/18 dark:bg-white/5 hover:bg-white/38 dark:hover:bg-white/12 focus:bg-white/38 dark:focus:bg-white/12"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white/70 dark:bg-zinc-900/65 shadow-xs ring-1 ring-black/6 dark:ring-white/12">
                      <Icon
                        className={`size-4 ${engine.iconClassName ?? ""}`}
                      />
                    </span>
                    <span className="flex flex-col leading-tight min-w-0">
                      <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
                        {engine.name}
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">
                        {engine.domain}
                      </span>
                    </span>
                  </span>

                  {active ? (
                    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900">
                      <Check className="size-3 stroke-[2.5] text-current!" />
                    </span>
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="h-4 w-px bg-zinc-900/15 dark:bg-white/18 shrink-0" />

        {isLoadingRemote ? (
          <Loader2 className="size-4 text-zinc-500 dark:text-zinc-300 shrink-0 ml-0.5 animate-spin" />
        ) : (
          <Search className="size-4 text-zinc-600 dark:text-zinc-300 shrink-0 ml-0.5" />
        )}

        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onCompositionStart={() => {
            isComposingRef.current = true;
            setComposing(true);
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            setComposing(false);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || isComposingRef.current) return;

            if (
              showSuggestions &&
              (e.key === "ArrowDown" || e.key === "ArrowUp")
            ) {
              e.preventDefault();
              const n = suggestions.length;
              setActiveIndex((prev) =>
                e.key === "ArrowDown" ? (prev + 1) % n : (prev - 1 + n) % n
              );
            } else if (e.key === "Tab" && showSuggestions) {
              const target =
                activeIndex >= 0
                  ? suggestions[activeIndex]
                  : suggestions.find((s) => s.fillText);
              if (target?.fillText) {
                e.preventDefault();
                fillInput(target.fillText);
              }
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (showSuggestions && activeIndex >= 0) {
                navigate(suggestions[activeIndex].url);
              } else {
                handleSubmit(query);
              }
            } else if (e.key === "Escape") {
              e.preventDefault();
              if (query) {
                setQuery("");
                setActiveIndex(-1);
              } else {
                inputRef.current?.blur();
              }
            }
          }}
          placeholder={activeEngine.placeholder}
          aria-label="搜索或输入网址"
          aria-expanded={showSuggestions}
          aria-autocomplete="list"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-500/85 dark:placeholder:text-zinc-400/85 outline-none [&::-webkit-search-cancel-button]:appearance-none"
        />

        {query ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              setRemoteItems([]);
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
            aria-label="清空输入"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900/8 dark:bg-white/12 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/14 dark:hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => handleSubmit(query)}
          aria-label="开始搜索"
          className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 cursor-pointer active:scale-95 ${
            focused || query
              ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 shadow-sm"
              : "bg-zinc-900/8 dark:bg-white/12 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-900/15 dark:hover:bg-white/22"
          }`}
        >
          <ArrowRight className="size-4" />
        </button>
      </LiquidGlass>

      {/* Floating Frosted Liquid Glass Live Suggestions Panel */}
      {showSuggestions && (
        <div className="glass-liquid [--glass-liquid-opacity:76%] dark:[--glass-liquid-opacity:82%] [--glass-liquid-blur:20px] absolute inset-x-0 top-full z-50 mt-2.5 overflow-hidden rounded-[24px] p-2 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_18px_46px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,0.9),inset_0_-1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_52px_rgba(0,0,0,0.62),inset_0_1px_1px_rgba(255,255,255,0.22),inset_0_-1px_2px_rgba(0,0,0,0.35)]">
          <ul
            role="listbox"
            aria-label="搜索建议"
            className="grid gap-0.5 max-h-[340px] overflow-y-auto"
          >
            {suggestions.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const RowEngineIcon = item.engine?.icon;
              return (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerMove={() => setActiveIndex(idx)}
                  onClick={() => navigate(item.url)}
                  className={`group/row flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl px-3 transition-colors ${
                    item.kind === "repo" && item.subtitle
                      ? "py-2"
                      : "h-10"
                  } ${
                    isSelected
                      ? "bg-zinc-900/10 dark:bg-white/14"
                      : "hover:bg-zinc-900/6 dark:hover:bg-white/8"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 flex-1">
                    {item.kind === "url" ? (
                      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-zinc-900/8 dark:bg-white/12 text-zinc-700 dark:text-zinc-200">
                        <ArrowUpRight className="size-3.5" />
                      </span>
                    ) : item.kind === "bookmark" ? (
                      <span
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                        style={{ backgroundColor: item.brandColor || "#2563eb" }}
                      >
                        <Bookmark className="size-3 fill-current" />
                      </span>
                    ) : item.kind === "search" || item.kind === "repo" ? (
                      RowEngineIcon ? (
                        <RowEngineIcon
                          className={`size-4 shrink-0 ${
                            item.engine?.iconClassName ?? ""
                          }`}
                        />
                      ) : (
                        <Search className="size-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                      )
                    ) : (
                      <Search className="size-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                    )}

                    <span className="flex flex-col min-w-0 flex-1 leading-snug">
                      {item.kind === "url" ? (
                        <span className="truncate text-sm text-zinc-600 dark:text-zinc-300">
                          直接访问{" "}
                          <strong className="font-semibold text-zinc-950 dark:text-white">
                            {item.text}
                          </strong>
                        </span>
                      ) : item.kind === "search" ? (
                        <span className="truncate text-sm text-zinc-600 dark:text-zinc-300">
                          用 {item.engine?.name} 搜索{" "}
                          <strong className="font-semibold text-zinc-950 dark:text-white">
                            {item.text}
                          </strong>
                        </span>
                      ) : item.kind === "bookmark" ? (
                        <span className="flex items-baseline gap-2 min-w-0">
                          <span className="truncate text-sm font-medium text-zinc-950 dark:text-white">
                            {item.text}
                          </span>
                          {item.subtitle ? (
                            <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {item.subtitle}
                            </span>
                          ) : null}
                        </span>
                      ) : item.kind === "repo" ? (
                        <>
                          <span className="truncate text-sm font-medium text-zinc-950 dark:text-white">
                            {item.text}
                          </span>
                          {item.subtitle ? (
                            <span className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                              {item.subtitle}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="truncate text-sm">
                          <HighlightedSuggestion
                            text={item.text}
                            query={query}
                          />
                        </span>
                      )}
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {item.fillText ? (
                      <button
                        type="button"
                        title="填入搜索框继续编辑 (Tab)"
                        aria-label={`填入 ${item.fillText}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          fillInput(item.fillText!);
                        }}
                        className={`inline-flex size-6 items-center justify-center rounded-full text-zinc-500 dark:text-zinc-400 hover:bg-zinc-900/10 dark:hover:bg-white/14 hover:text-zinc-900 dark:hover:text-white transition-opacity cursor-pointer ${
                          isSelected
                            ? "opacity-100"
                            : "opacity-0 group-hover/row:opacity-100"
                        }`}
                      >
                        <ArrowUpLeft className="size-3.5" />
                      </button>
                    ) : null}

                    {item.badge ? (
                      <span className="rounded-full bg-zinc-900/7 dark:bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {item.badge}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Compact Footer: Quick Switch to Other Engines + Keyboard Hints */}
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-zinc-900/8 dark:border-white/10 px-2.5 pt-2 pb-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="shrink-0">改用：</span>
              {secondaryEngines.map((eng) => {
                const Icon = eng.icon;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      navigate(`${eng.url}${encodeURIComponent(query.trim())}`)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-900/6 dark:bg-white/8 hover:bg-zinc-900/12 dark:hover:bg-white/16 px-2 py-0.5 text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <Icon className={`size-3 ${eng.iconClassName ?? ""}`} />
                    <span>{eng.name}</span>
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 shrink-0 text-[10px] text-zinc-500/90 dark:text-zinc-400/90">
              <span>↑↓ 选择</span>
              <span>·</span>
              <span>Tab 补全</span>
              <span>·</span>
              <span>Enter 搜索</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

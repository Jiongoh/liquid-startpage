import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/glass/dropdown-menu";
import { useTheme, type Theme } from "@/components/theme-provider";

const THEME_OPTIONS: Array<{
  value: Theme;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "浅色模式", icon: Sun },
  { value: "dark", label: "深色模式", icon: Moon },
  { value: "system", label: "跟随系统", icon: Monitor },
];

interface ModeToggleProps {
  glassRefraction?: boolean;
}

export function ModeToggle({ glassRefraction = false }: ModeToggleProps) {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="切换浅色 / 深色 / 跟随系统"
          aria-label="切换主题模式"
          className="relative inline-flex size-9 items-center justify-center rounded-full text-zinc-800 dark:text-zinc-100 hover:bg-zinc-900/8 dark:hover:bg-white/14 active:scale-95 transition-all duration-150 cursor-pointer outline-none"
        >
          <Sun className="size-[17px] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
          <Moon className="absolute size-[17px] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
          <span className="sr-only">切换主题模式</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={14}
        data-glass-optics={glassRefraction ? undefined : "off"}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="glass-liquid [--glass-liquid-opacity:64%] dark:[--glass-liquid-opacity:70%] [--glass-liquid-blur:18px] min-w-40 rounded-[22px] border-0 p-1.5 space-y-1 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_16px_40px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.88)] dark:shadow-[0_18px_46px_rgba(0,0,0,0.58),inset_0_1px_1px_rgba(255,255,255,0.22)]"
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = theme === value;
          return (
            <DropdownMenuItem
              key={value}
              onClick={() => setTheme(value)}
              className={`flex h-9 items-center justify-between gap-2 rounded-full px-3 cursor-pointer transition-colors ${
                active
                  ? "bg-white/45 dark:bg-white/14 font-medium"
                  : "hover:bg-white/35 dark:hover:bg-white/10 focus:bg-white/35 dark:focus:bg-white/10"
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon className="size-3.5 text-zinc-600 dark:text-zinc-300" />
                <span className="text-xs">{label}</span>
              </span>
              {active && (
                <Check className="size-3.5 text-zinc-900 dark:text-white" />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

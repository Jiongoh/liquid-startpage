import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTheme } from "@/components/theme-provider";

const SYNE_FONT_FAMILY =
  '"Syne", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

const ANTIGRAVITY_DIGIT_COLORS = {
  light: [
    "#3B82F6", // Polished Azure
    "#6366F1", // Electric Indigo
    "#7C3AED", // Deep Violet
    "#EF4444", // Enamel Coral Red
    "#F59E0B", // Warm Amber Gold
    "#10B981", // Vivid Emerald
    "#06B6D4", // Gloss Cyan
    "#EC4899", // Satin Rose
  ],
  dark: [
    "#60A5FA",
    "#818CF8",
    "#A78BFA",
    "#FB7185",
    "#FBBF24",
    "#34D399",
    "#22D3EE",
    "#F472B6",
  ],
} as const;

const GOOGLE_DOTS = ["#4285F4", "#EA4335", "#FBBC04", "#34A853"];

function pickDistinctColorIndex(exclude: number[]): number {
  const count = ANTIGRAVITY_DIGIT_COLORS.light.length;
  const candidates: number[] = [];
  for (let i = 0; i < count; i++) {
    if (!exclude.includes(i)) candidates.push(i);
  }
  const pool = candidates.length > 0 ? candidates : [0, 1, 2, 3, 4, 5, 6, 7];
  return pool[Math.floor(Math.random() * pool.length)];
}

interface TimeParts {
  hours: string;
  m1: string;
  m2: string;
  secondsNum: number;
  dateLabel: string;
  weekdayZh: string;
}

function getTimeParts(now: Date): TimeParts {
  const hours = String(now.getHours()).padStart(2, "0");
  const mins = String(now.getMinutes()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const weekdaysZh = [
    "星期日",
    "星期一",
    "星期二",
    "星期三",
    "星期四",
    "星期五",
    "星期六",
  ];
  return {
    hours,
    m1: mins[0],
    m2: mins[1],
    secondsNum: now.getSeconds(),
    dateLabel: `${month} / ${day}`,
    weekdayZh: weekdaysZh[now.getDay()],
  };
}

/**
 * Builds a studio-lit polished enamel/glass gradient + subtle color-matched shadow
 * for each individual minute digit.
 */
function buildPolishedDigitStyle(
  baseColor: string,
  isDark: boolean
): CSSProperties {
  const topHighlight = isDark
    ? `color-mix(in srgb, ${baseColor} 58%, white 42%)`
    : `color-mix(in srgb, ${baseColor} 72%, white 28%)`;
  const bottomDepth = isDark
    ? `color-mix(in srgb, ${baseColor} 88%, black 12%)`
    : `color-mix(in srgb, ${baseColor} 78%, black 22%)`;

  return {
    backgroundImage: `linear-gradient(180deg, ${topHighlight} 0%, ${baseColor} 48%, ${bottomDepth} 100%)`,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
  };
}

export function AntigravityClock() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [time, setTime] = useState<TimeParts>(() => getTimeParts(new Date()));

  // Fresh distinct Antigravity colors on every page load / refresh
  const [m1ColorIdx, setM1ColorIdx] = useState<number>(() =>
    pickDistinctColorIndex([])
  );
  const [m2ColorIdx, setM2ColorIdx] = useState<number>(() =>
    pickDistinctColorIndex([])
  );

  const initFixedRef = useRef(false);
  useEffect(() => {
    if (!initFixedRef.current) {
      initFixedRef.current = true;
      if (m1ColorIdx === m2ColorIdx) {
        setM2ColorIdx(pickDistinctColorIndex([m1ColorIdx]));
      }
    }
  }, [m1ColorIdx, m2ColorIdx]);

  const [m1AnimKey, setM1AnimKey] = useState(0);
  const [m2AnimKey, setM2AnimKey] = useState(0);

  const prevDigitsRef = useRef({ m1: time.m1, m2: time.m2 });
  const colorIdxRef = useRef({ m1: m1ColorIdx, m2: m2ColorIdx });
  colorIdxRef.current = { m1: m1ColorIdx, m2: m2ColorIdx };

  useEffect(() => {
    const update = () => {
      const next = getTimeParts(new Date());
      setTime(next);

      const prev = prevDigitsRef.current;
      const m1Changed = next.m1 !== prev.m1;
      const m2Changed = next.m2 !== prev.m2;

      if (m1Changed || m2Changed) {
        let nextM1Color = colorIdxRef.current.m1;
        let nextM2Color = colorIdxRef.current.m2;

        if (m1Changed) {
          nextM1Color = pickDistinctColorIndex([
            colorIdxRef.current.m1,
            m2Changed ? -1 : colorIdxRef.current.m2,
          ]);
          setM1ColorIdx(nextM1Color);
          setM1AnimKey((k) => k + 1);
        }

        if (m2Changed) {
          nextM2Color = pickDistinctColorIndex([
            colorIdxRef.current.m2,
            nextM1Color,
          ]);
          setM2ColorIdx(nextM2Color);
          setM2AnimKey((k) => k + 1);
        }

        prevDigitsRef.current = { m1: next.m1, m2: next.m2 };
      }
    };

    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const palette = isDark
    ? ANTIGRAVITY_DIGIT_COLORS.dark
    : ANTIGRAVITY_DIGIT_COLORS.light;
  const activeDot = time.secondsNum % 4;
  const colonDim = time.secondsNum % 2 === 1;

  const m1Color = palette[m1ColorIdx % palette.length];
  const m2Color = palette[m2ColorIdx % palette.length];

  return (
    <header
      className="flex flex-col items-center justify-center select-none text-center"
      style={{ fontFamily: SYNE_FONT_FAMILY }}
    >
      {/* Polished Syne Display Clock with Per-Digit Antigravity Enamel Gradient */}
      <div className="flex items-baseline tabular-nums leading-none text-[76px] sm:text-[92px] font-bold tracking-[-0.03em]">
        <span className="bg-gradient-to-b from-zinc-950 via-zinc-800 to-zinc-600/90 dark:from-white dark:via-zinc-100 dark:to-zinc-400/90 bg-clip-text text-transparent">
          {time.hours}
        </span>

        <span
          className={`mx-1.5 font-semibold text-zinc-400/85 dark:text-zinc-500 transition-opacity duration-500 ${
            colonDim ? "opacity-40" : "opacity-90"
          }`}
        >
          :
        </span>

        <span className="inline-flex items-baseline">
          <span
            key={`m1-${m1AnimKey}`}
            className="inline-block"
            style={{
              ...buildPolishedDigitStyle(m1Color, isDark),
              animation:
                m1AnimKey > 0
                  ? "digit-pop 380ms cubic-bezier(0.22, 1, 0.36, 1)"
                  : undefined,
            }}
          >
            {time.m1}
          </span>
          <span
            key={`m2-${m2AnimKey}`}
            className="inline-block"
            style={{
              ...buildPolishedDigitStyle(m2Color, isDark),
              animation:
                m2AnimKey > 0
                  ? "digit-pop 380ms cubic-bezier(0.22, 1, 0.36, 1)"
                  : undefined,
            }}
          >
            {time.m2}
          </span>
        </span>
      </div>

      {/* Borderless Syne Date Capsule + Google 4-Dot Seconds Rhythm */}
      <div className="mt-3 inline-flex items-center gap-2.5 rounded-full border-0 bg-white/30 dark:bg-white/[0.06] backdrop-blur-md px-4 py-1.5 text-xs font-semibold tracking-[0.04em] text-zinc-700 dark:text-zinc-200">
        <span>
          {time.dateLabel} · {time.weekdayZh}
        </span>
        <span className="h-2.5 w-px bg-zinc-900/12 dark:bg-white/15" />
        <span className="flex items-center gap-1" aria-hidden="true">
          {GOOGLE_DOTS.map((color, idx) => (
            <span
              key={color}
              className="size-1.5 rounded-full transition-transform duration-300"
              style={{
                backgroundColor: color,
                transform: activeDot === idx ? "scale(1.45)" : "scale(0.85)",
                opacity: activeDot === idx ? 1 : 0.38,
              }}
            />
          ))}
        </span>
      </div>
    </header>
  );
}

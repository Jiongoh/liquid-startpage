import { useEffect, useRef } from "react";

export type WaveTheme = "google" | "baidu" | "github";

interface LiquidWaveBorderProps {
  /** Engine-specific flowing rim palette */
  theme?: WaveTheme;
  /** True when mouse hovers over the search bar */
  hovered?: boolean;
  /** True when the search input is actively focused */
  focused?: boolean;
  /** Base seconds per full iridescent color revolution at rest */
  cycleSeconds?: number;
  /** Speed multiplier when actively focused (e.g. 1.15 = +15% faster) */
  focusSpeedMultiplier?: number;
  /** Peak organic wave amplitude in CSS pixels at rest */
  waveAmplitude?: number;
  className?: string;
}

type RgbaStop = [number, number, number, number];
type PaletteStops = [RgbaStop, RgbaStop, RgbaStop, RgbaStop, RgbaStop, RgbaStop];

const STOP_POSITIONS = [0.0, 0.18, 0.36, 0.52, 0.68, 0.84] as const;

const WAVE_PALETTES: Record<
  WaveTheme,
  { light: PaletteStops; dark: PaletteStops }
> = {
  google: {
    light: [
      [59, 130, 246, 0.78],   // Clear Azure
      [139, 92, 246, 0.74],   // Violet
      [236, 72, 153, 0.68],   // Apple Rose
      [245, 158, 11, 0.6],    // Soft Amber
      [14, 165, 233, 0.76],   // Crisp Sky
      [148, 163, 184, 0.34],  // Silver Glass
    ],
    dark: [
      [96, 165, 250, 0.88],   // Sky Blue
      [167, 139, 250, 0.84],  // Orchid
      [244, 114, 182, 0.78],  // Rose
      [251, 191, 36, 0.7],    // Warm Gold
      [56, 189, 248, 0.86],   // Cyan
      [226, 232, 240, 0.4],   // Frosted Rim
    ],
  },
  baidu: {
    light: [
      [37, 99, 235, 0.82],    // Baidu Royal Blue
      [48, 108, 255, 0.8],    // Signature Baidu Blue
      [56, 189, 248, 0.76],   // Bright Sky Blue
      [14, 165, 233, 0.72],   // Crisp Ocean Sky
      [125, 211, 252, 0.68],  // Ice Mist Blue
      [147, 197, 253, 0.36],  // Translucent Sky Rim
    ],
    dark: [
      [59, 130, 246, 0.9],    // Electric Blue
      [56, 189, 248, 0.88],   // Bright Sky
      [34, 211, 238, 0.82],   // Ice Cyan
      [125, 211, 252, 0.78],  // Glacier Blue
      [96, 165, 250, 0.86],   // Cobalt Glow
      [186, 230, 253, 0.38],  // Cool Frost
    ],
  },
  github: {
    light: [
      [9, 9, 11, 0.86],       // Jet Ink Black
      [39, 39, 42, 0.78],     // Deep Charcoal
      [82, 82, 91, 0.68],     // Graphite Gray
      [24, 24, 27, 0.82],     // Obsidian
      [113, 113, 122, 0.56],  // Slate Steel
      [161, 161, 170, 0.3],   // Smoked Silver
    ],
    dark: [
      [248, 250, 252, 0.88],  // Titanium White
      [203, 213, 225, 0.76],  // Brushed Silver
      [148, 163, 184, 0.62],  // Cool Steel
      [226, 232, 240, 0.84],  // Platinum
      [100, 116, 139, 0.52],  // Deep Graphite
      [148, 163, 184, 0.32],  // Frosted Pewter
    ],
  },
};

function cloneStops(stops: PaletteStops): PaletteStops {
  return stops.map((s) => [...s] as RgbaStop) as PaletteStops;
}

/**
 * Sample a point + outward unit normal along a rounded-pill (stadium) perimeter.
 */
function samplePillPerimeter(
  t: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): { px: number; py: number; nx: number; ny: number } {
  const straight = Math.max(0, w - 2 * r);
  const arc = Math.PI * r;
  const total = 2 * straight + 2 * arc;
  let d = (((t % 1) + 1) % 1) * total;

  if (d <= straight) {
    return { px: x + r + d, py: y, nx: 0, ny: -1 };
  }
  d -= straight;

  if (d <= arc) {
    const a = -Math.PI * 0.5 + (d / arc) * Math.PI;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    return { px: x + w - r + nx * r, py: y + r + ny * r, nx, ny };
  }
  d -= arc;

  if (d <= straight) {
    return { px: x + w - r - d, py: y + h, nx: 0, ny: 1 };
  }
  d -= straight;

  const a = Math.PI * 0.5 + (d / arc) * Math.PI;
  const nx = Math.cos(a);
  const ny = Math.sin(a);
  return { px: x + r + nx * r, py: y + r + ny * r, nx, ny };
}

/**
 * Organic multi-wave height along the pill perimeter (non-repeating traveling ripples)
 */
function waveOffset(u: number, time: number, phaseShift: number): number {
  const theta = u * Math.PI * 2;
  const w1 = Math.sin(theta * 3 - time * 2.4 + phaseShift);
  const w2 = Math.sin(theta * 5 + time * 1.75 + phaseShift * 1.6) * 0.55;
  const w3 = Math.sin(theta * 8 - time * 3.1 + phaseShift * 0.7) * 0.3;
  const env = 0.72 + 0.28 * Math.sin(theta * 2 + time * 0.9 + phaseShift);
  return ((w1 + w2 + w3) / 1.85) * env;
}

export function LiquidWaveBorder({
  theme = "google",
  hovered = false,
  focused = false,
  cycleSeconds = 3.6,
  focusSpeedMultiplier = 1.15,
  waveAmplitude = 2.0,
  className = "",
}: LiquidWaveBorderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ theme, hovered, focused });
  const pulseRef = useRef(0);
  const paramsRef = useRef({
    cycleSeconds,
    focusSpeedMultiplier,
    waveAmplitude,
  });

  useEffect(() => {
    const prev = stateRef.current;
    // Trigger a silky wake-up pulse on focus engagement or engine theme switch
    if (focused && !prev.focused) {
      pulseRef.current = 1;
    } else if (theme !== prev.theme) {
      pulseRef.current = Math.max(pulseRef.current, 0.7);
    }
    stateRef.current = { theme, hovered, focused };
  }, [theme, hovered, focused]);

  useEffect(() => {
    paramsRef.current = { cycleSeconds, focusSpeedMultiplier, waveAmplitude };
  }, [cycleSeconds, focusSpeedMultiplier, waveAmplitude]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const PAD = 10;
    let boxW = parent.clientWidth;
    let boxH = parent.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      boxW = parent.clientWidth;
      boxH = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = boxW + PAD * 2;
      const ch = boxH + PAD * 2;
      canvas.width = Math.max(1, Math.floor(cw * dpr));
      canvas.height = Math.max(1, Math.floor(ch * dpr));
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    let rafId = 0;
    let lastNow = performance.now();
    let colorAngle = 0;
    let waveTime = 0;
    let hoverEnergy = 0;
    let focusEnergy = 0;
    const initialDark = document.documentElement.classList.contains("dark");
    const liveStops: PaletteStops = cloneStops(
      WAVE_PALETTES[stateRef.current.theme][initialDark ? "dark" : "light"]
    );
    const SAMPLES = 180;

    const drawWaveStroke = (
      t: number,
      phaseShift: number,
      amp: number,
      lineWidth: number,
      alpha: number,
      gradient: CanvasGradient,
      blurPx: number
    ) => {
      const r = boxH * 0.5;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const u = i / SAMPLES;
        const { px, py, nx, ny } = samplePillPerimeter(
          u,
          PAD,
          PAD,
          boxW,
          boxH,
          r
        );
        const disp = prefersReducedMotion
          ? 0
          : waveOffset(u, t, phaseShift) * amp;
        const x = px + nx * disp;
        const y = py + ny * disp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      ctx.strokeStyle = gradient;
      if (blurPx > 0) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      ctx.stroke();
      ctx.restore();
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      const dtSec = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      if (document.hidden || boxW < 4 || boxH < 4) return;

      const {
        theme: currentTheme,
        hovered: isHovered,
        focused: isFocused,
      } = stateRef.current;
      const {
        cycleSeconds: cycle,
        focusSpeedMultiplier: focusMult,
        waveAmplitude: baseAmp,
      } = paramsRef.current;

      const lerpRate = 1 - Math.exp(-8 * dtSec);
      const colorLerp = 1 - Math.exp(-7 * dtSec);
      hoverEnergy += ((isHovered ? 1 : 0) - hoverEnergy) * lerpRate;
      focusEnergy += ((isFocused ? 1 : 0) - focusEnergy) * lerpRate;

      // Smoothly interpolate active RGBA palette when engine or light/dark theme switches
      const isDark = document.documentElement.classList.contains("dark");
      const targetStops = WAVE_PALETTES[currentTheme][isDark ? "dark" : "light"];
      for (let i = 0; i < 6; i++) {
        for (let c = 0; c < 4; c++) {
          liveStops[i][c] += (targetStops[i][c] - liveStops[i][c]) * colorLerp;
        }
      }

      if (pulseRef.current > 0.002) {
        pulseRef.current *= Math.exp(-6.5 * dtSec);
      } else {
        pulseRef.current = 0;
      }
      const pulse = pulseRef.current;

      const speedMult =
        1 + hoverEnergy * 0.04 + focusEnergy * (focusMult - 1) + pulse * 0.35;

      if (!prefersReducedMotion) {
        colorAngle += (dtSec / Math.max(1, cycle)) * Math.PI * 2 * speedMult;
        waveTime += dtSec * speedMult;
      }

      const cw = boxW + PAD * 2;
      const ch = boxH + PAD * 2;
      ctx.clearRect(0, 0, cw, ch);

      const cx = cw * 0.5;
      const cy = ch * 0.5;

      const makeGradient = (rotOffset: number, alphaBoost: number) => {
        const grad =
          typeof ctx.createConicGradient === "function"
            ? ctx.createConicGradient(colorAngle + rotOffset, cx, cy)
            : ctx.createLinearGradient(PAD, PAD, PAD + boxW, PAD + boxH);

        for (let i = 0; i < 6; i++) {
          const [r, g, b, a] = liveStops[i];
          grad.addColorStop(
            STOP_POSITIONS[i],
            `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.min(1, a * alphaBoost).toFixed(3)})`
          );
        }
        const [r0, g0, b0, a0] = liveStops[0];
        grad.addColorStop(
          1.0,
          `rgba(${Math.round(r0)}, ${Math.round(g0)}, ${Math.round(b0)}, ${Math.min(1, a0 * alphaBoost).toFixed(3)})`
        );
        return grad;
      };

      const amp =
        baseAmp * (1 + hoverEnergy * 0.1 + focusEnergy * 0.35 + pulse * 0.55);

      const g2 = makeGradient(
        Math.PI * 0.72,
        0.82 + hoverEnergy * 0.08 + focusEnergy * 0.22 + pulse * 0.18
      );
      drawWaveStroke(
        waveTime * 0.85,
        2.1,
        amp * 1.18,
        2.1 + focusEnergy * 0.6 + pulse * 0.8,
        0.34 + hoverEnergy * 0.08 + focusEnergy * 0.22 + pulse * 0.18,
        g2,
        1.6 + focusEnergy * 1.1
      );

      const g1 = makeGradient(
        0,
        0.92 + hoverEnergy * 0.06 + focusEnergy * 0.18 + pulse * 0.12
      );
      drawWaveStroke(
        waveTime,
        0,
        amp,
        1.95 + focusEnergy * 0.5 + pulse * 0.45,
        0.74 + hoverEnergy * 0.08 + focusEnergy * 0.22,
        g1,
        0
      );
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute -inset-2.5 z-10 block ${className}`}
    />
  );
}

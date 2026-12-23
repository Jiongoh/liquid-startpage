import { useEffect, useRef } from "react";
import type { ResolvedTheme } from "@/components/theme-provider";

export type PalettePreset = "antigravity" | "pastel" | "monochrome";
export type SurfaceStyle = "solid" | "aurora" | "image";

export interface AntigravityBackgroundProps {
  /** Resolved light or dark theme from ThemeProvider */
  resolvedTheme: ResolvedTheme;
  /** Backdrop surface style behind the dynamic confetti layer */
  surfaceStyle: SurfaceStyle;
  /** Optional custom wallpaper URL or Object URL when surfaceStyle === "image" */
  wallpaperUrl?: string;
  /** Color scheme of the confetti shreds */
  palette: PalettePreset;
  /** Radius of the cursor-following concave depression in CSS pixels */
  craterRadius: number;
  /** Displacement strength of the concave well (0.3 - 2.0) */
  craterDepth: number;
  /** Target spacing between particles (lower = denser, e.g. 24 - 52) */
  spacing: number;
  /** Ambient drift speed multiplier (0 - 2) */
  motionSpeed: number;
  /** Overall opacity of the confetti layer (0.2 - 1) */
  particleOpacity: number;
  /** Whether to show subtle tactile depression light/shadow beneath cursor */
  showCursorGlow: boolean;
}

const PALETTES: Record<PalettePreset, { light: string[]; dark: string[] }> = {
  antigravity: {
    light: [
      "#4285F4", // Google Blue
      "#5E72EB", // Periwinkle Indigo
      "#7C4DFF", // Electric Violet
      "#EA4335", // Coral Red
      "#FBBC04", // Warm Amber
      "#34A853", // Fresh Emerald
      "#00ACC1", // Clear Cyan
    ],
    dark: [
      "#60A5FA",
      "#818CF8",
      "#A78BFA",
      "#FB7185",
      "#FBBF24",
      "#34D399",
      "#22D3EE",
    ],
  },
  pastel: {
    light: [
      "#60A5FA",
      "#A78BFA",
      "#F472B6",
      "#FBBF24",
      "#34D399",
      "#38BDF8",
    ],
    dark: [
      "#93C5FD",
      "#C4B5FD",
      "#F9A8D4",
      "#FDE68A",
      "#6EE7B7",
      "#7DD3FC",
    ],
  },
  monochrome: {
    light: ["#18181B", "#3F3F46", "#52525B", "#71717A", "#27272A"],
    dark: ["#FAFAFA", "#E4E4E7", "#D4D4D8", "#A1A1AA", "#F4F4F5"],
  },
};

interface Particle {
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  thickness: number;
  baseAngle: number;
  angle: number;
  colorIndex: number;
  phase: number;
  flutterSpeed: number;
  driftAmp: number;
  shape: "capsule" | "chip" | "dot";
  baseAlpha: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
  born: number;
}

function resolveChromeColor(
  resolvedTheme: ResolvedTheme,
  surfaceStyle: SurfaceStyle
): string {
  const isDark = resolvedTheme === "dark";
  if (surfaceStyle === "solid") {
    return isDark ? "#12192a" : "#f5f7fb";
  }
  if (surfaceStyle === "image") {
    return isDark ? "#0f172a" : "#e2e8f0";
  }
  // aurora (default) — closely matches top edge of the radial aurora backdrop
  return isDark ? "#0e172a" : "#edf2fb";
}

export function AntigravityBackground({
  resolvedTheme,
  surfaceStyle,
  wallpaperUrl,
  palette,
  craterRadius,
  craterDepth,
  spacing,
  motionSpeed,
  particleOpacity,
  showCursorGlow,
}: AntigravityBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Store live interactive params in a ref so theme/slider updates apply seamlessly without recreating particles
  const configRef = useRef({
    resolvedTheme,
    surfaceStyle,
    palette,
    craterRadius,
    craterDepth,
    motionSpeed,
    particleOpacity,
    showCursorGlow,
  });

  useEffect(() => {
    configRef.current = {
      resolvedTheme,
      surfaceStyle,
      palette,
      craterRadius,
      craterDepth,
      motionSpeed,
      particleOpacity,
      showCursorGlow,
    };
  }, [
    resolvedTheme,
    surfaceStyle,
    palette,
    craterRadius,
    craterDepth,
    motionSpeed,
    particleOpacity,
    showCursorGlow,
  ]);

  useEffect(() => {
    const chromeColor = resolveChromeColor(resolvedTheme, surfaceStyle);
    // Only tint <html> + meta[name="theme-color"] so <body> stays transparent and never paints over the background canvas
    document.documentElement.style.backgroundColor = chromeColor;
    document.body.style.backgroundColor = "transparent";

    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = chromeColor;

    const statusBarMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (statusBarMeta) {
      statusBarMeta.content = resolvedTheme === "dark" ? "black-translucent" : "default";
    }
  }, [resolvedTheme, surfaceStyle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: Particle[] = [];
    const ripples: Ripple[] = [];

    const pointer = {
      targetX: width * 0.5,
      targetY: height * 0.5,
      x: width * 0.5,
      y: height * 0.5,
      vx: 0,
      vy: 0,
      active: false,
      presence: 0,
    };

    const seedParticles = () => {
      const cell = Math.max(22, Math.min(58, spacing));
      const cols = Math.ceil(width / cell) + 2;
      const rows = Math.ceil(height / cell) + 2;
      const offsetX = (width - (cols - 1) * cell) * 0.5;
      const offsetY = (height - (rows - 1) * cell) * 0.5;

      const next: Particle[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hexShift = r % 2 === 0 ? 0 : cell * 0.48;
          const jitterX = (Math.random() - 0.5) * cell * 0.78;
          const jitterY = (Math.random() - 0.5) * cell * 0.78;
          const hx = offsetX + c * cell + hexShift + jitterX;
          const hy = offsetY + r * cell + jitterY;

          const roll = Math.random();
          const shape: Particle["shape"] =
            roll < 0.7 ? "capsule" : roll < 0.9 ? "chip" : "dot";

          const length =
            shape === "capsule"
              ? 4.6 + Math.random() * 4.4
              : shape === "chip"
                ? 4.0 + Math.random() * 3.2
                : 2.2 + Math.random() * 1.4;
          const thickness =
            shape === "capsule"
              ? 1.7 + Math.random() * 1.1
              : shape === "chip"
                ? 2.2 + Math.random() * 1.4
                : length;

          const baseAngle = Math.random() * Math.PI;
          next.push({
            hx,
            hy,
            x: hx,
            y: hy,
            vx: 0,
            vy: 0,
            length,
            thickness,
            baseAngle,
            angle: baseAngle,
            colorIndex: Math.floor(Math.random() * 7),
            phase: Math.random() * Math.PI * 2,
            flutterSpeed: 0.6 + Math.random() * 1.1,
            driftAmp: 2.2 + Math.random() * 3.8,
            shape,
            baseAlpha: 0.52 + Math.random() * 0.42,
          });
        }
      }
      particles = next;
    };

    const resize = () => {
      width = window.innerWidth;
      height = Math.max(window.innerHeight, document.documentElement.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedParticles();
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;

      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-ui-interactive='true']")) return;

      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 12,
        maxRadius: Math.max(260, configRef.current.craterRadius * 1.9),
        strength: 16 * configRef.current.craterDepth,
        born: performance.now(),
      });
      if (ripples.length > 4) ripples.shift();
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("blur", onPointerLeave);

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 16.6667, 2.2);
      lastTime = now;
      const t = now * 0.001;

      const cfg = configRef.current;
      const dark = cfg.resolvedTheme === "dark" || cfg.surfaceStyle === "image";
      const colors = dark
        ? PALETTES[cfg.palette].dark
        : PALETTES[cfg.palette].light;

      const prevPx = pointer.x;
      const prevPy = pointer.y;
      const followLerp = 1 - Math.pow(0.8, dt);
      pointer.x += (pointer.targetX - pointer.x) * followLerp;
      pointer.y += (pointer.targetY - pointer.y) * followLerp;
      pointer.vx = pointer.x - prevPx;
      pointer.vy = pointer.y - prevPy;

      const targetPresence = pointer.active ? 1 : 0;
      pointer.presence +=
        (targetPresence - pointer.presence) * (1 - Math.pow(0.88, dt));

      ctx.clearRect(0, 0, width, height);

      if (cfg.showCursorGlow && pointer.presence > 0.01) {
        const glowRadius = cfg.craterRadius * 1.15;
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          glowRadius
        );
        if (dark) {
          grad.addColorStop(0, `rgba(0, 0, 0, ${0.3 * pointer.presence})`);
          grad.addColorStop(
            0.55,
            `rgba(96, 165, 250, ${0.08 * pointer.presence})`
          );
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          grad.addColorStop(
            0,
            `rgba(15, 23, 42, ${0.055 * pointer.presence})`
          );
          grad.addColorStop(
            0.58,
            `rgba(66, 133, 244, ${0.045 * pointer.presence})`
          );
          grad.addColorStop(1, "rgba(66, 133, 244, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.radius += 7.5 * dt;
        if (rp.radius > rp.maxRadius) {
          ripples.splice(i, 1);
        }
      }

      const R = cfg.craterRadius;
      const outerR = R * 1.55;
      const depth = cfg.craterDepth;
      const speed = prefersReducedMotion ? 0 : cfg.motionSpeed;
      const springK = 0.075 * dt;
      const damping = Math.pow(0.82, dt);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        const waveX =
          speed > 0
            ? Math.cos(t * 0.75 * speed + p.phase + p.hy * 0.008) * p.driftAmp
            : 0;
        const waveY =
          speed > 0
            ? Math.sin(t * 0.65 * speed + p.phase * 1.3 + p.hx * 0.008) *
              p.driftAmp
            : 0;

        let targetX = p.hx + waveX;
        let targetY = p.hy + waveY;
        let rimFactor = 0;
        let pitFactor = 0;
        let targetAngle =
          p.baseAngle +
          (speed > 0
            ? Math.sin(t * p.flutterSpeed * speed + p.phase) * 0.28
            : 0);

        if (pointer.presence > 0.005) {
          const dx = targetX - pointer.x;
          const dy = targetY - pointer.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < outerR * outerR && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const norm = dist / R;

            const pushCurve = Math.exp(-norm * norm * 1.35);
            const displacement =
              R * 0.52 * depth * pushCurve * pointer.presence;

            const nx = dx / dist;
            const ny = dy / dist;

            const wake = Math.exp(-norm * norm * 1.6) * pointer.presence * 0.35;

            targetX += nx * displacement + pointer.vx * wake;
            targetY += ny * displacement + pointer.vy * wake;

            const rimDist = Math.abs(norm - 0.92);
            rimFactor = Math.max(0, 1 - rimDist / 0.58) * pointer.presence;
            pitFactor = Math.max(0, 1 - norm / 0.85) * pointer.presence;

            const radialAngle = Math.atan2(ny, nx);
            const tangentAngle = radialAngle + Math.PI * 0.5;
            const alignWeight = Math.min(
              1,
              rimFactor * 0.85 + pitFactor * 0.55
            );
            const diff = Math.atan2(
              Math.sin(tangentAngle - targetAngle),
              Math.cos(tangentAngle - targetAngle)
            );
            targetAngle += diff * alignWeight;
          }
        }

        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const rdx = p.x - rp.x;
          const rdy = p.y - rp.y;
          const rDist = Math.hypot(rdx, rdy);
          const band = Math.abs(rDist - rp.radius);
          if (band < 48 && rDist > 1) {
            const falloff = (1 - band / 48) * (1 - rp.radius / rp.maxRadius);
            const impulse = rp.strength * falloff * 0.14 * dt;
            p.vx += (rdx / rDist) * impulse;
            p.vy += (rdy / rDist) * impulse;
            rimFactor = Math.min(1.2, rimFactor + falloff * 0.7);
          }
        }

        p.vx = (p.vx + (targetX - p.x) * springK) * damping;
        p.vy = (p.vy + (targetY - p.y) * springK) * damping;
        p.x += p.vx;
        p.y += p.vy;

        const angleDiff = Math.atan2(
          Math.sin(targetAngle - p.angle),
          Math.cos(targetAngle - p.angle)
        );
        p.angle += angleDiff * Math.min(1, 0.16 * dt);

        const scale =
          1 + rimFactor * 0.36 * Math.min(depth, 1.4) - pitFactor * 0.34;
        const alpha = Math.max(
          0.08,
          Math.min(
            1,
            (p.baseAlpha - pitFactor * 0.42 + rimFactor * 0.35) *
              cfg.particleOpacity
          )
        );

        const flutter =
          speed > 0
            ? 0.72 +
              0.28 * Math.abs(Math.cos(t * p.flutterSpeed * speed + p.phase))
            : 1;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colors[p.colorIndex % colors.length];

        if (p.shape === "dot") {
          const rad = Math.max(0.8, p.length * 0.5 * scale);
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const w = Math.max(1.5, p.length * scale);
          const h = Math.max(1.1, p.thickness * scale * flutter);
          const radius =
            p.shape === "capsule" ? h * 0.5 : Math.min(h * 0.3, 1.2);
          ctx.beginPath();
          ctx.roundRect(-w * 0.5, -h * 0.5, w, h, radius);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
    };
  }, [spacing]);

  const isDark = resolvedTheme === "dark";

  return (
    <div
      className="fixed inset-x-0 top-0 min-h-lvh bottom-0 z-0 pointer-events-none overflow-hidden select-none transition-colors duration-500"
      aria-hidden="true"
    >
      {/* Layer 1: Backdrop surface adapting cleanly to Light / Dark / System theme */}
      {surfaceStyle === "solid" && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background: isDark
              ? "radial-gradient(circle at 50% 0%, #12192a 0%, #090d16 62%, #05070c 100%)"
              : "radial-gradient(circle at 50% 0%, #f5f7fb 0%, #edf1f7 56%, #e4eaf3 100%)",
          }}
        />
      )}

      {surfaceStyle === "aurora" && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background: isDark
              ? "linear-gradient(180deg, #0e172a 0%, rgba(14, 23, 42, 0) 20%), radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.30), transparent 45%), radial-gradient(circle at 82% 28%, rgba(139, 92, 246, 0.32), transparent 48%), radial-gradient(circle at 52% 85%, rgba(236, 72, 153, 0.22), transparent 50%), linear-gradient(145deg, #0b1020 0%, #111827 52%, #0f172a 100%)"
              : "linear-gradient(180deg, #edf2fb 0%, rgba(237, 242, 251, 0) 20%), radial-gradient(circle at 18% 22%, rgba(96, 165, 250, 0.26), transparent 48%), radial-gradient(circle at 82% 26%, rgba(167, 139, 250, 0.24), transparent 50%), radial-gradient(circle at 52% 88%, rgba(244, 114, 182, 0.18), transparent 52%), linear-gradient(145deg, #f5f8fd 0%, #eff4fb 55%, #eef2ff 100%)",
          }}
        />
      )}

      {surfaceStyle === "image" && (
        <>
          <div
            className="absolute inset-0 bg-cover bg-center scale-[1.02] transition-opacity duration-500"
            style={{
              backgroundImage: wallpaperUrl
                ? `url("${wallpaperUrl}")`
                : isDark
                  ? "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #312e81 100%)"
                  : "linear-gradient(135deg, #dbeafe 0%, #e0e7ff 50%, #fae8ff 100%)",
            }}
          />
          <div
            className={
              isDark
                ? "absolute inset-0 bg-black/35 transition-colors duration-500"
                : "absolute inset-0 bg-black/15 transition-colors duration-500"
            }
          />
        </>
      )}

      {/* Layer 2: Interactive Confetti Field + Cursor Concave Crater Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 block" />
    </div>
  );
}

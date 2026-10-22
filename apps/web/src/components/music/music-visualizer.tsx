"use client";

import { useEffect, useRef } from "react";

type Props = {
  analyser: AnalyserNode | null;
  active?: boolean;
  className?: string;
  bars?: number;
};

type Palette = { start: string; end: string; idle: string };

/** Read the theme's visualizer tokens (falls back to the iris accent). */
function readPalette(el: Element): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  const start = v("--z-viz-start", v("--z-accent", "#5b5bd6"));
  return {
    start,
    end: v("--z-viz-end", "#8e4ec6"),
    idle: v("--z-viz-idle", start),
  };
}

/**
 * Rounded, theme-coloured bars driven by a Web Audio AnalyserNode.
 * Colours come from CSS variables and refresh when the theme changes;
 * heights are eased per bar so playback doesn't flicker, and bars are
 * clamped inside the canvas so caps never clip.
 */
export function MusicVisualizer({
  analyser,
  active = true,
  className = "",
  bars = 36,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let palette = readPalette(canvas);
    let grad: CanvasGradient | null = null;
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      grad = null;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Theme switches flip data-theme / class on <html>.
    const mo = new MutationObserver(() => {
      palette = readPalette(canvas);
      grad = null;
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 64);
    const level = new Float32Array(bars); // eased 0..1 per bar
    let raf = 0;

    const fillFor = () => {
      if (!grad) {
        grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, palette.start);
        grad.addColorStop(1, palette.end);
      }
      return grad;
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      if (w < 2 || h < 2) return;
      const live = !!analyser && active;
      if (live) analyser!.getByteFrequencyData(data);

      const gap = Math.max(2, Math.min(4, w / bars / 3));
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      const radius = Math.min(barW / 2, 3);
      const minH = Math.max(barW, 3);
      // Most musical energy sits in the lower ~70% of bins; spread bars over that.
      const usable = Math.max(bars, Math.floor(data.length * 0.7));

      for (let i = 0; i < bars; i++) {
        let target: number;
        if (live) {
          const lo = Math.floor((i / bars) ** 1.4 * usable);
          const hi = Math.max(lo + 1, Math.floor(((i + 1) / bars) ** 1.4 * usable));
          let sum = 0;
          for (let j = lo; j < hi; j++) sum += data[j] ?? 0;
          // Gentle compression so loud low bins don't pin every bar to the top.
          target = Math.pow(sum / (hi - lo) / 255, 1.6) * 0.92;
        } else {
          target = reduceMotion ? 0.12 : 0.1 + 0.12 * (Math.sin(t / 520 + i * 0.42) + 1) * 0.5;
        }
        // Fast attack, slow release: smooth without lag on beats.
        const k = target > level[i] ? 0.45 : 0.12;
        level[i] += (target - level[i]) * k;

        const bh = Math.min(h, Math.max(minH, level[i] * h));
        const x = i * (barW + gap);
        const y = h - bh;
        ctx.globalAlpha = live ? 0.55 + level[i] * 0.45 : 0.35;
        ctx.fillStyle = live ? fillFor() : palette.idle;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, barW, bh, radius);
        else ctx.rect(x, y, barW, bh);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
    };
  }, [analyser, active, bars]);

  return (
    <canvas
      ref={canvasRef}
      className={["block h-12 w-full", className].join(" ")}
      aria-hidden
    />
  );
}

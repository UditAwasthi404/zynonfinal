"use client";

import { useEffect, useRef } from "react";

type Props = {
  analyser: AnalyserNode | null;
  active?: boolean;
  className?: string;
  bars?: number;
};

/** Canvas bars driven by Web Audio AnalyserNode (client-only). */
export function MusicVisualizer({
  analyser,
  active = true,
  className = "",
  bars = 40,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const data = new Uint8Array(analyser?.frequencyBinCount ?? 64);

    const drawIdle = (t: number) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const gap = 2;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      for (let i = 0; i < bars; i++) {
        const wave = (Math.sin(t / 400 + i * 0.35) + 1) * 0.5;
        const bh = Math.max(3, wave * h * 0.35);
        ctx.fillStyle = `rgba(10,10,10,${0.2 + wave * 0.35})`;
        ctx.fillRect(i * (barW + gap), h - bh, barW, bh);
      }
    };

    const tick = (t: number) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      if (!analyser || !active) {
        drawIdle(t);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      analyser.getByteFrequencyData(data);
      const gap = 2;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      const step = Math.max(1, Math.floor(data.length / bars));
      for (let i = 0; i < bars; i++) {
        const v = data[i * step] ?? 0;
        const bh = Math.max(2, (v / 255) * h * 0.92);
        const alpha = 0.35 + (v / 255) * 0.65;
        ctx.fillStyle = `rgba(10,10,10,${alpha})`;
        ctx.fillRect(i * (barW + gap), h - bh, barW, bh);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, [analyser, active, bars]);

  return (
    <canvas
      ref={canvasRef}
      className={["h-14 w-full", className].join(" ")}
      aria-hidden
    />
  );
}

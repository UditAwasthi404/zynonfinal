"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/lib/use-media-query";

/**
 * 1. SpotlightCard — Mouse-Tracking Radial Spotlight & Border Glow
 * Inspired by Animmaster Lib Mouse Effects & Hover Effects.
 */
export function SpotlightCard({
  children,
  className,
  spotlightColor = "rgba(215, 25, 33, 0.13)",
  borderGlowColor = "rgba(255, 40, 49, 0.42)",
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  borderGlowColor?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const [hovered, setHovered] = useState(false);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  }

  const spotlightBg = useMotionTemplate`radial-gradient(380px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 75%)`;
  const borderBg = useMotionTemplate`radial-gradient(240px circle at ${mouseX}px ${mouseY}px, ${borderGlowColor}, transparent 80%)`;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group/spot relative overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] transition-shadow duration-300",
        className,
      )}
    >
      {!reduced ? (
        <>
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -inset-px z-0 rounded-[inherit] transition-opacity duration-300"
            style={{
              background: borderBg,
              opacity: hovered ? 1 : 0,
            }}
          />
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
            style={{
              background: spotlightBg,
              opacity: hovered ? 1 : 0,
            }}
          />
        </>
      ) : null}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * 2. MagneticWrap — Spring Physics Cursor Attraction Wrapper
 * Inspired by Animmaster Lib Physics Effects & Mouse Effects.
 */
export function MagneticWrap({
  children,
  className,
  strength = 0.28,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 18, mass: 0.5 });
  const springY = useSpring(y, { stiffness: 260, damping: 18, mass: 0.5 });

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    x.set((e.clientX - centerX) * strength);
    y.set((e.clientY - centerY) * strength);
  }

  function handleLeave() {
    x.set(0);
    y.set(0);
  }

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ x: springX, y: springY }}
      className={cn("inline-flex", className)}
    >
      {children}
    </motion.div>
  );
}

/**
 * 3. Tilt3DCard — Interactive 3D Perspective Tilt & Glare Shimmer
 * Inspired by Animmaster Lib 3D Animations.
 */
export function Tilt3DCard({
  children,
  className,
  maxTilt = 6,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);

  const rotateX = useSpring(useTransform(py, [0, 1], [maxTilt, -maxTilt]), {
    stiffness: 240,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(px, [0, 1], [-maxTilt, maxTilt]), {
    stiffness: 240,
    damping: 22,
  });

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    px.set((e.clientX - rect.left) / rect.width);
    py.set((e.clientY - rect.top) / rect.height);
  }

  function onLeave() {
    px.set(0.5);
    py.set(0.5);
  }

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 1000,
        transformStyle: "preserve-3d",
      }}
      className={cn("will-change-transform", className)}
    >
      {children}
    </motion.div>
  );
}

/**
 * 4. ScrollRevealItem — Viewport Scroll-Triggered 3D / Blur Reveal
 * Inspired by Animmaster Lib Scroll Animations.
 */
export function ScrollRevealItem({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px 0px" });

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={
        inView
          ? { opacity: 1, y: 0, scale: 1 }
          : { opacity: 0, y: 18, scale: 0.985 }
      }
      transition={{
        duration: 0.42,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * 5. SplitTextReveal — Staggered Word / Character Kinetic Reveal
 * Inspired by Animmaster Lib Text Animations.
 */
export function SplitTextReveal({
  text,
  className,
  gradientLastWord = false,
}: {
  text: string;
  className?: string;
  gradientLastWord?: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const words = text.split(" ");

  if (reduced) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={cn("inline-flex flex-wrap gap-x-[0.28em]", className)}>
      {words.map((word, idx) => {
        const isLast = gradientLastWord && idx === words.length - 1;
        return (
          <span key={`${word}-${idx}`} className="inline-block overflow-hidden py-0.5">
            <motion.span
              initial={{ y: "110%", opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              transition={{
                duration: 0.52,
                delay: idx * 0.055,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={cn(
                "inline-block",
                isLast &&
                  "bg-[linear-gradient(135deg,#ff3b42_0%,#d71921_55%,#9e0e14_100%)] bg-clip-text text-transparent",
              )}
            >
              {word}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * 6. AuroraShaderCanvas — Bluish-Purple Interactive Fluid Mesh Canvas
 * Inspired by Animmaster Lib WebGL Shaders & Background Animations.
 */
export function AuroraShaderCanvas({
  className,
  intensity = 1,
}: {
  className?: string;
  intensity?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    };

    resize();
    window.addEventListener("resize", resize);

    const onPointerMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = (e.clientX - rect.left) / rect.width;
      pointerY = (e.clientY - rect.top) / rect.height;
    };
    window.addEventListener("mousemove", onPointerMove, { passive: true });

    const orbs = [
      { r: 215, g: 25, b: 33, speed: 0.008, phase: 0.2, radius: 0.58 }, // Crimson #d71921
      { r: 255, g: 40, b: 49, speed: 0.011, phase: 2.1, radius: 0.55 }, // Bright Red #ff2831
      { r: 165, g: 15, b: 21, speed: 0.009, phase: 4.2, radius: 0.52 }, // Deep Ruby #a50f15
      { r: 255, g: 75, b: 82, speed: 0.007, phase: 5.4, radius: 0.42 }, // Warm Red Glow #ff4b52
    ];

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const orb of orbs) {
        const ox =
          w *
          (0.5 +
            0.32 * Math.cos(t * orb.speed + orb.phase) +
            (pointerX - 0.5) * 0.14);
        const oy =
          h *
          (0.5 +
            0.28 * Math.sin(t * orb.speed * 1.2 + orb.phase) +
            (pointerY - 0.5) * 0.14);
        const rad = Math.max(w, h) * orb.radius;

        const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad);
        const alpha = (0.28 * intensity).toFixed(3);
        grad.addColorStop(0, `rgba(${orb.r}, ${orb.g}, ${orb.b}, ${alpha})`);
        grad.addColorStop(
          0.55,
          `rgba(${orb.r}, ${orb.g}, ${orb.b}, ${(0.1 * intensity).toFixed(3)})`,
        );
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      if (!reduced) {
        t += 1;
        raf = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onPointerMove);
    };
  }, [intensity, reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full",
        className,
      )}
    />
  );
}

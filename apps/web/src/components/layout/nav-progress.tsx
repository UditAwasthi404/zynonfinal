"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Thin top progress bar for client-side navigations. Starts when an
 * internal link is clicked (or history back/forward), completes when the
 * pathname changes. Under reduced motion it simply appears and disappears.
 */
export function NavProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const last = useRef(pathname);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return;
      clear();
      setState("loading");
      // Safety: never leave the bar hanging if navigation is cancelled.
      timers.current.push(window.setTimeout(() => setState("idle"), 8000));
    }
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [
      window.setTimeout(() => setState("done"), 0),
      window.setTimeout(() => setState("idle"), 320),
    ];
  }, [pathname]);

  if (state === "idle") return null;
  return (
    <div
      aria-hidden
      className={["z-nav-progress", state === "done" ? "is-done" : ""].join(" ")}
    />
  );
}

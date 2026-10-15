"use client";

const marks = new Map<string, number>();

export function perfMark(name: string) {
  if (typeof performance === "undefined") return;
  marks.set(name, performance.now());
  try {
    performance.mark(`zynon:${name}`);
  } catch {
    /* ignore */
  }
}

/** Time-to-first-content helper (cold vs warm). */
export function perfMeasureTTFC(label: string, startMark = "app-start") {
  if (typeof performance === "undefined") return;
  const start = marks.get(startMark) ?? 0;
  const now = performance.now();
  const ms = Math.round(now - start);
  const warm = Boolean(
    typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem("zynon.warm") === "1",
  );
  // eslint-disable-next-line no-console
  console.info(`[perf] TTFC ${label}`, { ms, warm });
  try {
    sessionStorage.setItem("zynon.warm", "1");
  } catch {
    /* ignore */
  }
  return { ms, warm };
}

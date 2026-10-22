/**
 * One shared AudioContext and one MediaElementSourceNode per <audio>.
 * A media element can only ever be bound to a single source node, so these
 * must survive re-renders, StrictMode double-mounts, theme changes, replays
 * and remounts. Never close the shared context.
 */
let sharedCtx: AudioContext | null = null;
const graphs = new WeakMap<HTMLMediaElement, AnalyserNode>();

function context(): AudioContext | null {
  if (sharedCtx) return sharedCtx;
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  sharedCtx = new Ctor();
  return sharedCtx;
}

/** Analyser for this element, created at most once. Returns null on failure. */
export function analyserFor(el: HTMLMediaElement): AnalyserNode | null {
  const hit = graphs.get(el);
  if (hit) return hit;
  try {
    const ctx = context();
    if (!ctx) return null;
    const source = ctx.createMediaElementSource(el);
    const node = ctx.createAnalyser();
    node.fftSize = 256;
    node.smoothingTimeConstant = 0.7;
    source.connect(node);
    node.connect(ctx.destination);
    graphs.set(el, node);
    return node;
  } catch (err) {
    console.warn("[audio-graph] visualizer unavailable", err);
    return null;
  }
}

/** Resume the shared context after a user gesture (autoplay policy). */
export async function resumeAudioGraph() {
  if (sharedCtx?.state === "suspended") {
    try {
      await sharedCtx.resume();
    } catch (err) {
      console.warn("[audio-graph] resume failed", err);
    }
  }
}

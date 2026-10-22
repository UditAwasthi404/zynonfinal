"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Portal } from "@/components/ui/portal";
import { api } from "@/lib/api";
import type { GifItem, ProfileListUser, StorySticker, StoryTextStyle } from "@/lib/types";
import {
  MusicSearchPicker,
  trackLabel,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { Avatar } from "@/components/profile/avatar";
import { useEscapeLayer } from "@/lib/escape-stack";
import {
  DrawingLayer,
  STORY_COLORS,
  STORY_FONTS,
  StickerVisual,
  placementStyle,
} from "./sticker-visual";

/** An editor sticker carries a stable local id plus guaranteed placement. */
export type EditorSticker = StorySticker & {
  id: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
};

type Stroke = { color: string; width: number; points: number[] };

type Tool =
  | null
  | "tray"
  | "text"
  | "music"
  | "mention"
  | "hashtag"
  | "location"
  | "poll"
  | "question"
  | "link"
  | "emoji"
  | "gif"
  | "draw"
  | "addyours";

const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const SNAP = 0.018;
const ROT_SNAP = 5;
const EMOJIS = "😂 😍 🔥 ✨ 🥹 😭 🙌 💯 ❤️ 🎉 😎 🤯 👀 🫶 🥳 💀 🌈 ☕ 📚 🎧 🏀 🍕 🌙 ⭐".split(" ");

export type StoryCanvasResult = {
  stickers: StorySticker[];
  music: MusicTrack | null;
};

/**
 * Full-screen, Instagram-style story canvas. Stickers can be dragged with
 * mouse/touch/pen, pinched (two fingers) or scaled/rotated with the corner
 * handle or mouse wheel (shift = rotate), snapped to centre guides and
 * dropped on the trash zone to delete. Positions are normalized 0..1 so the
 * viewer renders them identically.
 */
export function StoryCanvasEditor({
  open,
  mediaUrl,
  isVideo,
  initialStickers = [],
  initialMusic = null,
  lockedAddYours,
  onCancel,
  onDone,
}: {
  open: boolean;
  mediaUrl: string;
  isVideo: boolean;
  initialStickers?: StorySticker[];
  initialMusic?: MusicTrack | null;
  lockedAddYours?: { prompt: string; rootId: string } | null;
  onCancel: () => void;
  onDone: (result: StoryCanvasResult) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [stickers, setStickers] = useState<EditorSticker[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [music, setMusic] = useState<MusicTrack | null>(initialMusic);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overTrash, setOverTrash] = useState(false);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [penColor, setPenColor] = useState("#ffffff");
  const [penWidth, setPenWidth] = useState(0.012);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  // hydrate once per open
  useEffect(() => {
    if (!open) return;
    const base: EditorSticker[] = [];
    const draw: Stroke[] = [];
    initialStickers.forEach((s, i) => {
      if (s.type === "drawing") {
        draw.push(...s.strokes);
        return;
      }
      base.push({
        ...s,
        id: uid(),
        x: s.x ?? 0.5,
        y: s.y ?? 0.35 + i * 0.12,
        scale: s.scale ?? 1,
        rotation: s.rotation ?? 0,
      } as EditorSticker);
    });
    if (lockedAddYours && !base.some((s) => s.type === "add_yours")) {
      base.push({
        id: uid(),
        type: "add_yours",
        prompt: lockedAddYours.prompt,
        rootId: lockedAddYours.rootId,
        x: 0.5,
        y: 0.72,
        scale: 1,
        rotation: 0,
      });
    }
    setStickers(base);
    setStrokes(draw);
    setMusic(initialMusic);
    setSelected(null);
    setTool(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const dirty = stickers.length > 0 || strokes.length > 0;

  useEscapeLayer(open, () => {
    if (tool) {
      setTool(null);
      setEditingId(null);
      return;
    }
    if (selected) {
      setSelected(null);
      return;
    }
    if (dirty) setConfirmDiscard(true);
    else onCancel();
  });

  const update = useCallback((id: string, patch: Partial<EditorSticker>) => {
    setStickers((list) =>
      list.map((s) => (s.id === id ? ({ ...s, ...patch } as EditorSticker) : s)),
    );
  }, []);

  const countRef = useRef(0);
  const add = useCallback((s: StorySticker, at?: Partial<EditorSticker>) => {
    // cascade new stickers so they never land exactly on top of each other
    const n = countRef.current++;
    const next = {
      x: 0.5 + ((n % 3) - 1) * 0.12,
      y: 0.28 + (n % 5) * 0.11,
      scale: 1,
      rotation: 0,
      ...s,
      ...at,
      id: uid(),
    } as EditorSticker;
    setStickers((list) => [...list, next]);
    setSelected(next.id);
    return next.id;
  }, []);

  const remove = useCallback((id: string) => {
    setStickers((list) => list.filter((s) => s.id !== id));
    setSelected((cur) => (cur === id ? null : cur));
  }, []);

  const reorder = useCallback((id: string, dir: "front" | "back" | "up" | "down") => {
    setStickers((list) => {
      const i = list.findIndex((s) => s.id === id);
      if (i < 0) return list;
      const copy = [...list];
      const [item] = copy.splice(i, 1);
      const to =
        dir === "front" ? copy.length : dir === "back" ? 0 : dir === "up" ? Math.min(copy.length, i + 1) : Math.max(0, i - 1);
      copy.splice(to, 0, item);
      return copy;
    });
  }, []);

  // ---------- gestures ----------
  const gesture = useRef<{
    id: string;
    pointers: Map<number, { x: number; y: number }>;
    start: { x: number; y: number; scale: number; rotation: number };
    startPointers: Map<number, { x: number; y: number }>;
    mode: "move" | "handle";
    moved: boolean;
  } | null>(null);

  const rect = () => canvasRef.current?.getBoundingClientRect();

  const onStickerPointerDown = (e: ReactPointerEvent, s: EditorSticker, mode: "move" | "handle" = "move") => {
    if (tool === "draw") return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const g = gesture.current;
    if (g && g.id === s.id) {
      // second finger joins → pinch
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      g.startPointers = new Map(g.pointers);
      g.start = { x: s.x, y: s.y, scale: s.scale, rotation: s.rotation };
      return;
    }
    gesture.current = {
      id: s.id,
      pointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
      startPointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
      start: { x: s.x, y: s.y, scale: s.scale, rotation: s.rotation },
      mode,
      moved: false,
    };
    setSelected(s.id);
  };

  const onStickerPointerMove = (e: ReactPointerEvent) => {
    const g = gesture.current;
    const r = rect();
    if (!g || !r || !g.pointers.has(e.pointerId)) return;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...g.pointers.values()];
    const startPts = [...g.startPointers.values()];

    if (g.mode === "handle") {
      // corner handle: scale + rotate around the sticker centre
      const cx = r.left + g.start.x * r.width;
      const cy = r.top + g.start.y * r.height;
      const p0 = startPts[0];
      const p1 = pts[0];
      const d0 = Math.hypot(p0.x - cx, p0.y - cy) || 1;
      const d1 = Math.hypot(p1.x - cx, p1.y - cy);
      const a0 = Math.atan2(p0.y - cy, p0.x - cx);
      const a1 = Math.atan2(p1.y - cy, p1.x - cx);
      let rot = g.start.rotation + ((a1 - a0) * 180) / Math.PI;
      const near = Math.round(rot / 90) * 90;
      if (Math.abs(rot - near) < ROT_SNAP) rot = near;
      update(g.id, { scale: clamp(g.start.scale * (d1 / d0), 0.3, 5), rotation: rot });
      g.moved = true;
      return;
    }

    if (pts.length >= 2 && startPts.length >= 2) {
      const [a, b] = pts;
      const [a0, b0] = startPts;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
      const d1 = Math.hypot(b.x - a.x, b.y - a.y);
      const ang0 = Math.atan2(b0.y - a0.y, b0.x - a0.x);
      const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
      const mid0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
      const mid1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      update(g.id, {
        scale: clamp(g.start.scale * (d1 / d0), 0.3, 5),
        rotation: g.start.rotation + ((ang1 - ang0) * 180) / Math.PI,
        x: clamp(g.start.x + (mid1.x - mid0.x) / r.width, 0, 1),
        y: clamp(g.start.y + (mid1.y - mid0.y) / r.height, 0, 1),
      });
      g.moved = true;
      return;
    }

    const p0 = startPts[0];
    const p1 = pts[0];
    const dx = (p1.x - p0.x) / r.width;
    const dy = (p1.y - p0.y) / r.height;
    if (!g.moved && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 3) return;
    g.moved = true;
    setDragging(g.id);
    let nx = clamp(g.start.x + dx, 0, 1);
    let ny = clamp(g.start.y + dy, 0, 1);
    const v = Math.abs(nx - 0.5) < SNAP;
    const h = Math.abs(ny - 0.5) < SNAP;
    if (v) nx = 0.5;
    if (h) ny = 0.5;
    setGuides({ v, h });
    // trash zone: bottom-centre circle
    const tx = r.left + r.width / 2;
    const ty = r.bottom - 56;
    setOverTrash(Math.hypot(p1.x - tx, p1.y - ty) < 48);
    update(g.id, { x: nx, y: ny });
  };

  const onStickerPointerUp = (e: ReactPointerEvent, s: EditorSticker) => {
    const g = gesture.current;
    if (!g) return;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size > 0) {
      g.startPointers = new Map(g.pointers);
      g.start = { x: s.x, y: s.y, scale: s.scale, rotation: s.rotation };
      return;
    }
    const wasTap = !g.moved;
    gesture.current = null;
    setDragging(null);
    setGuides({ v: false, h: false });
    if (overTrash) {
      remove(s.id);
      setOverTrash(false);
      return;
    }
    setOverTrash(false);
    if (wasTap) {
      reorder(s.id, "front");
    }
  };

  const onWheel = (e: React.WheelEvent, s: EditorSticker) => {
    e.stopPropagation();
    if (e.shiftKey) update(s.id, { rotation: s.rotation + (e.deltaY > 0 ? 4 : -4) });
    else update(s.id, { scale: clamp(s.scale * (e.deltaY > 0 ? 0.94 : 1.06), 0.3, 5) });
  };

  // keyboard nudges
  useEffect(() => {
    if (!open || !selected || tool) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const s = stickers.find((x) => x.id === selected);
      if (!s) return;
      const step = e.shiftKey ? 0.05 : 0.01;
      const map: Record<string, Partial<EditorSticker>> = {
        ArrowLeft: { x: clamp(s.x - step, 0, 1) },
        ArrowRight: { x: clamp(s.x + step, 0, 1) },
        ArrowUp: { y: clamp(s.y - step, 0, 1) },
        ArrowDown: { y: clamp(s.y + step, 0, 1) },
        "+": { scale: clamp(s.scale * 1.08, 0.3, 5) },
        "=": { scale: clamp(s.scale * 1.08, 0.3, 5) },
        "-": { scale: clamp(s.scale / 1.08, 0.3, 5) },
        "[": { rotation: s.rotation - 5 },
        "]": { rotation: s.rotation + 5 },
      };
      if (map[e.key]) {
        e.preventDefault();
        update(s.id, map[e.key]);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove(s.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, stickers, tool, update, remove]);

  // ---------- drawing ----------
  const drawingRef = useRef<Stroke | null>(null);
  const onDrawDown = (e: ReactPointerEvent) => {
    if (tool !== "draw") {
      setSelected(null);
      return;
    }
    const r = rect();
    if (!r) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const stroke: Stroke = {
      color: penColor,
      width: penWidth,
      points: [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)],
    };
    drawingRef.current = stroke;
    setStrokes((s) => [...s, stroke]);
  };
  const onDrawMove = (e: ReactPointerEvent) => {
    const st = drawingRef.current;
    const r = rect();
    if (!st || !r) return;
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const lx = st.points[st.points.length - 2];
    const ly = st.points[st.points.length - 1];
    if (Math.hypot((x - lx) * r.width, (y - ly) * r.height) < 3) return;
    st.points.push(+x.toFixed(4), +y.toFixed(4));
    setStrokes((s) => [...s.slice(0, -1), { ...st, points: [...st.points] }]);
  };
  const onDrawUp = () => {
    drawingRef.current = null;
  };

  // ---------- music preview ----------
  const toggleMusic = () => {
    const url = music?.audioUrl ?? music?.previewUrl;
    if (!url) return;
    if (!audioRef.current || audioRef.current.src !== url) {
      audioRef.current?.pause();
      audioRef.current = new Audio(url);
      audioRef.current.loop = true;
      audioRef.current.onpause = () => setPlaying(false);
      audioRef.current.onplay = () => setPlaying(true);
    }
    if (audioRef.current.paused) void audioRef.current.play().catch(() => undefined);
    else audioRef.current.pause();
  };

  const finish = () => {
    audioRef.current?.pause();
    const out: StorySticker[] = stickers.map((s) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, ...rest } = s;
      return {
        ...rest,
        x: +rest.x.toFixed(4),
        y: +rest.y.toFixed(4),
        scale: +rest.scale.toFixed(3),
        rotation: +(((rest.rotation % 360) + 360) % 360).toFixed(1),
      } as StorySticker;
    });
    if (strokes.length) {
      // keep the payload small: thin very dense strokes down to ~6k points
      const total = strokes.reduce((n, st) => n + st.points.length / 2, 0);
      const every = Math.max(1, Math.ceil(total / 6000));
      const thin = strokes.map((st) => {
        if (every === 1) return st;
        const pts: number[] = [];
        for (let k = 0; k < st.points.length; k += 2 * every) pts.push(st.points[k], st.points[k + 1]);
        pts.push(st.points[st.points.length - 2], st.points[st.points.length - 1]);
        return { ...st, points: pts };
      });
      out.unshift({ type: "drawing", strokes: thin });
    }
    onDone({ stickers: out, music });
  };

  const selectedSticker = stickers.find((s) => s.id === selected) ?? null;
  const editing = stickers.find((s) => s.id === editingId) ?? null;

  if (!open) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[270] flex flex-col bg-[#050507] text-white z-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label="Story editor"
      >
        {/* top bar */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2">
          <RoundBtn label="Close editor" onClick={() => (dirty ? setConfirmDiscard(true) : onCancel())}>
            <path d="M6 6l12 12M18 6 6 18" />
          </RoundBtn>
          <div className="flex items-center gap-2">
            <ToolBtn label="Text" active={tool === "text"} onClick={() => {
              const id = add({ type: "text", text: "", font: "classic", color: "#ffffff", bg: "none", align: "center" });
              setEditingId(id);
              setTool("text");
            }}>
              <span className="text-[17px] font-bold leading-none">Aa</span>
            </ToolBtn>
            <ToolBtn label="Stickers" active={tool === "tray"} onClick={() => setTool(tool === "tray" ? null : "tray")}>
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9"><path strokeLinejoin="round" d="M15 3H8a5 5 0 0 0-5 5v8a5 5 0 0 0 5 5h5l8-8V8a5 5 0 0 0-5-5Z" /><path strokeLinejoin="round" d="M13 21v-3a5 5 0 0 1 5-5h3" /></svg>
            </ToolBtn>
            <ToolBtn label="Music" active={tool === "music"} onClick={() => setTool("music")}>
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>
            </ToolBtn>
            <ToolBtn label="Draw" active={tool === "draw"} onClick={() => { setSelected(null); setTool(tool === "draw" ? null : "draw"); }}>
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9"><path strokeLinecap="round" strokeLinejoin="round" d="m15 5 4 4L8 20H4v-4L15 5Z" /></svg>
            </ToolBtn>
          </div>
          <button
            type="button"
            onClick={finish}
            className="z-press h-10 rounded-full bg-white px-5 text-[14px] font-semibold text-black shadow-[0_8px_24px_-8px_rgba(255,255,255,0.5)] transition hover:bg-white/90"
          >
            Done
          </button>
        </div>

        {/* canvas */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div
            ref={canvasRef}
            className="relative aspect-[9/16] h-full max-h-full max-w-full touch-none select-none overflow-hidden rounded-[28px] bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
            style={{ containerType: "inline-size" }}
            onPointerDown={onDrawDown}
            onPointerMove={onDrawMove}
            onPointerUp={onDrawUp}
            onPointerCancel={onDrawUp}
          >
            {isVideo ? (
              <video src={mediaUrl} className="absolute inset-0 h-full w-full object-cover" autoPlay loop muted playsInline />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
            )}

            <DrawingLayer strokes={strokes} />

            {/* snap guides */}
            {guides.v ? <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-px -translate-x-1/2 bg-[#3db8ff]" /> : null}
            {guides.h ? <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px -translate-y-1/2 bg-[#3db8ff]" /> : null}

            {stickers.map((s) => {
              const isSel = s.id === selected && !dragging;
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${s.type} sticker`}
                  aria-pressed={s.id === selected}
                  style={{
                    ...placementStyle(s),
                    zIndex: 5,
                    cursor: tool === "draw" ? "crosshair" : dragging === s.id ? "grabbing" : "grab",
                    pointerEvents: tool === "draw" ? "none" : "auto",
                    transition: dragging === s.id ? "none" : "transform 120ms var(--z-ease-spring)",
                    opacity: dragging === s.id && overTrash ? 0.45 : 1,
                  }}
                  onPointerDown={(e) => onStickerPointerDown(e, s)}
                  onPointerMove={onStickerPointerMove}
                  onPointerUp={(e) => onStickerPointerUp(e, s)}
                  onPointerCancel={(e) => onStickerPointerUp(e, s)}
                  onWheel={(e) => onWheel(e, s)}
                  onFocus={() => setSelected(s.id)}
                  onDoubleClick={() => {
                    if (s.type === "text") {
                      setEditingId(s.id);
                      setTool("text");
                    } else if (s.type === "music") {
                      const order: NonNullable<Extract<StorySticker, { type: "music" }>["variant"]>[] = ["card", "chip", "lyrics"];
                      const cur = order.indexOf(s.variant ?? "card");
                      update(s.id, { variant: order[(cur + 1) % order.length] } as Partial<EditorSticker>);
                    }
                  }}
                >
                  <div
                    className={isSel ? "rounded-[3cqw] outline outline-[1.5px] outline-offset-[1.2cqw] outline-white/80" : ""}
                    style={{ opacity: s.type === "text" && !s.text ? 0.4 : 1 }}
                  >
                    <StickerVisual sticker={s.type === "text" && !s.text ? { ...s, text: "Type…" } : s} />
                  </div>
                  {isSel ? (
                    <span
                      role="slider"
                      aria-label="Resize and rotate"
                      aria-valuenow={Math.round(s.scale * 100)}
                      tabIndex={-1}
                      onPointerDown={(e) => onStickerPointerDown(e, s, "handle")}
                      onPointerMove={onStickerPointerMove}
                      onPointerUp={(e) => onStickerPointerUp(e, s)}
                      className="absolute -bottom-[3.5cqw] -right-[3.5cqw] flex h-[22px] w-[22px] cursor-nwse-resize items-center justify-center rounded-full bg-white text-black shadow-lg"
                      style={{ transform: `scale(${1 / s.scale})` }}
                    >
                      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M7 17 17 7M9 7h8v8" /></svg>
                    </span>
                  ) : null}
                </div>
              );
            })}

            {/* trash zone */}
            {dragging ? (
              <div
                aria-hidden
                className={[
                  "pointer-events-none absolute bottom-8 left-1/2 z-30 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full border transition-all duration-150",
                  overTrash ? "scale-125 border-transparent bg-[#ff3b5c]" : "border-white/50 bg-black/40 backdrop-blur",
                ].join(" ")}
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9"><path strokeLinecap="round" d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
              </div>
            ) : null}

            {/* music chip (top) */}
            {music && !stickers.some((s) => s.type === "music") ? (
              <button
                type="button"
                onClick={toggleMusic}
                className="absolute left-3 top-3 z-20 inline-flex max-w-[75%] items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 text-[12px] font-semibold backdrop-blur"
              >
                <span aria-hidden>{playing ? "❚❚" : "▶"}</span>
                <span className="truncate">{trackLabel(music)}</span>
              </button>
            ) : null}
          </div>

          {/* selection toolbar */}
          {selectedSticker && !tool && !dragging ? (
            <div className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-[#16161b]/90 p-1.5 shadow-2xl backdrop-blur-xl z-scale-in">
              {selectedSticker.type === "text" ? (
                <PillBtn onClick={() => { setEditingId(selectedSticker.id); setTool("text"); }}>Edit</PillBtn>
              ) : null}
              {selectedSticker.type === "music" ? (
                <>
                  <PillBtn onClick={toggleMusic}>{playing ? "Pause" : "Play"}</PillBtn>
                  <PillBtn onClick={() => {
                    const order = ["card", "chip", "lyrics"] as const;
                    const cur = order.indexOf(selectedSticker.variant ?? "card");
                    update(selectedSticker.id, { variant: order[(cur + 1) % 3] } as Partial<EditorSticker>);
                  }}>Style</PillBtn>
                </>
              ) : null}
              <PillBtn label="Send backward" onClick={() => reorder(selectedSticker.id, "down")}>↓ Back</PillBtn>
              <PillBtn label="Bring forward" onClick={() => reorder(selectedSticker.id, "up")}>↑ Front</PillBtn>
              <PillBtn onClick={() => update(selectedSticker.id, { rotation: 0, scale: 1 })}>Reset</PillBtn>
              {selectedSticker.type !== "add_yours" || !lockedAddYours ? (
                <PillBtn
                  onClick={() => {
                    // eslint-disable-next-line @typescript-eslint/no-unused-vars
                    const { id, ...rest } = selectedSticker;
                    add(rest as StorySticker, { x: clamp(rest.x + 0.04, 0, 1), y: clamp(rest.y + 0.04, 0, 1) });
                  }}
                >
                  Duplicate
                </PillBtn>
              ) : null}
              <PillBtn danger onClick={() => remove(selectedSticker.id)}>Delete</PillBtn>
            </div>
          ) : null}

          {!selectedSticker && !tool && stickers.length === 0 && strokes.length === 0 ? (
            <p className="pointer-events-none absolute bottom-[max(28px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 rounded-full bg-black/45 px-4 py-2 text-[12px] font-medium text-white/80 backdrop-blur">
              Add text, music or stickers · drag, pinch or use the corner handle
            </p>
          ) : null}

          {/* draw toolbar */}
          {tool === "draw" ? (
            <div className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-[24px] border border-white/10 bg-[#16161b]/90 px-3 py-2 shadow-2xl backdrop-blur-xl z-scale-in">
              {STORY_COLORS.map((c) => (
                <Swatch key={c} color={c} active={penColor === c} onClick={() => setPenColor(c)} />
              ))}
              <span className="mx-1 h-6 w-px bg-white/15" aria-hidden />
              {[0.006, 0.012, 0.024].map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-label={`Pen size ${w}`}
                  aria-pressed={penWidth === w}
                  onClick={() => setPenWidth(w)}
                  className={["flex h-8 w-8 items-center justify-center rounded-full", penWidth === w ? "bg-white/20" : "hover:bg-white/10"].join(" ")}
                >
                  <span className="rounded-full bg-white" style={{ width: w * 600, height: w * 600 }} />
                </button>
              ))}
              <PillBtn onClick={() => setStrokes((s) => s.slice(0, -1))}>Undo</PillBtn>
              <PillBtn onClick={() => setStrokes([])}>Clear</PillBtn>
              <PillBtn onClick={() => setTool(null)}>Done</PillBtn>
            </div>
          ) : null}
        </div>

        {/* text editor overlay */}
        {tool === "text" && editing && editing.type === "text" ? (
          <TextEditor
            sticker={editing}
            onChange={(patch) => update(editing.id, patch as Partial<EditorSticker>)}
            onDone={() => {
              if (!editing.text.trim()) remove(editing.id);
              setEditingId(null);
              setTool(null);
            }}
          />
        ) : null}

        {tool === "tray" ? (
          <Sheet title="Stickers" onClose={() => setTool(null)}>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {(
                [
                  ["mention", "@ Mention"],
                  ["music", "♪ Music"],
                  ["hashtag", "# Hashtag"],
                  ["location", "📍 Location"],
                  ["poll", "📊 Poll"],
                  ["question", "❓ Questions"],
                  ["link", "🔗 Link"],
                  ["emoji", "😊 Emoji"],
                  ["gif", "GIF"],
                ] as [Tool, string][]
              ).map(([t, label]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTool(t)}
                  className="z-press flex h-14 items-center justify-center rounded-[18px] bg-white/[0.07] text-[14px] font-semibold transition hover:bg-white/[0.12]"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  add({ type: "time", label: d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) });
                  setTool(null);
                }}
                className="z-press flex h-14 items-center justify-center rounded-[18px] bg-white/[0.07] text-[14px] font-semibold transition hover:bg-white/[0.12]"
              >
                🕒 Time
              </button>
              {!lockedAddYours ? (
                <button
                  type="button"
                  onClick={() => setTool("addyours")}
                  className="z-press flex h-14 items-center justify-center rounded-[18px] bg-white/[0.07] text-[14px] font-semibold transition hover:bg-white/[0.12]"
                >
                  ➕ Add Yours
                </button>
              ) : null}
            </div>
          </Sheet>
        ) : null}

        {tool === "mention" ? (
          <MentionTool
            onPick={(u) => {
              add({ type: "mention", username: u });
              setTool(null);
            }}
            onClose={() => setTool(null)}
          />
        ) : null}

        {tool === "music" ? (
          <Sheet title="Music" onClose={() => setTool(null)}>
            <div className="z-dark-scope rounded-[20px] bg-white p-3 text-black">
              <MusicSearchPicker value={music} onChange={setMusic} />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              {music ? (
                <PillBtn danger onClick={() => { setMusic(null); setStickers((l) => l.filter((s) => s.type !== "music")); }}>
                  Remove music
                </PillBtn>
              ) : null}
              <PillBtn
                disabled={!music}
                onClick={() => {
                  if (!music) return;
                  setStickers((l) => l.filter((s) => s.type !== "music"));
                  add({
                    type: "music",
                    title: trackLabel(music),
                    artist: music.artist,
                    artworkUrl: music.thumbnailUrl,
                    url: music.audioUrl ?? music.previewUrl ?? undefined,
                    variant: "card",
                  }, { y: 0.3 });
                  setTool(null);
                }}
              >
                Add sticker
              </PillBtn>
            </div>
          </Sheet>
        ) : null}

        {tool === "hashtag" ? (
          <FieldTool
            title="Hashtag"
            prefix="#"
            placeholder="hashtag"
            sanitize={(v) => v.replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 40)}
            onSubmit={(v) => { add({ type: "hashtag", tag: v }); setTool(null); }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "location" ? (
          <FieldTool
            title="Location"
            placeholder="Where are you?"
            onSubmit={(v) => { add({ type: "location", name: v.slice(0, 60) }); setTool(null); }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "question" ? (
          <FieldTool
            title="Questions"
            placeholder="Ask me a question"
            initial="Ask me a question"
            onSubmit={(v) => { add({ type: "question", prompt: v.slice(0, 80) }); setTool(null); }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "addyours" ? (
          <FieldTool
            title="Add Yours"
            placeholder="Show your desk setup"
            onSubmit={(v) => {
              setStickers((l) => l.filter((s) => s.type !== "add_yours"));
              add({ type: "add_yours", prompt: v.slice(0, 80) }, { y: 0.72 });
              setTool(null);
            }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "link" ? (
          <LinkTool
            onSubmit={(url, label) => { add({ type: "link", url, ...(label ? { label } : {}) }); setTool(null); }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "poll" ? (
          <PollTool
            onSubmit={(q, opts) => { add({ type: "poll", question: q, options: opts }); setTool(null); }}
            onClose={() => setTool(null)}
          />
        ) : null}
        {tool === "emoji" ? (
          <Sheet title="Emoji" onClose={() => setTool(null)}>
            <div className="grid grid-cols-8 gap-1">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  aria-label={em}
                  onClick={() => { add({ type: "emoji", emoji: em }); setTool(null); }}
                  className="z-press flex aspect-square items-center justify-center rounded-[14px] text-[26px] hover:bg-white/10"
                >
                  {em}
                </button>
              ))}
            </div>
          </Sheet>
        ) : null}
        {tool === "gif" ? (
          <GifTool onPick={(url) => { add({ type: "gif", url }); setTool(null); }} onClose={() => setTool(null)} />
        ) : null}

        {confirmDiscard ? (
          <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/60 p-4 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="discard-title">
            <div className="w-full max-w-[360px] rounded-[28px] bg-[#16161b] p-6 text-center shadow-2xl z-scale-in">
              <h2 id="discard-title" className="text-[17px] font-semibold">Discard edits?</h2>
              <p className="mt-1.5 text-[13px] text-white/60">Your stickers and drawings will be lost.</p>
              <div className="mt-5 grid gap-2">
                <button type="button" autoFocus onClick={() => { setConfirmDiscard(false); onCancel(); }} className="h-11 rounded-full bg-[#ff3b5c] text-[14px] font-semibold">Discard</button>
                <button type="button" onClick={() => setConfirmDiscard(false)} className="h-11 rounded-full bg-white/10 text-[14px] font-semibold">Keep editing</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Portal>
  );
}

/* ---------------- small building blocks ---------------- */

function RoundBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="z-press flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur transition hover:bg-white/20">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{children}</svg>
    </button>
  );
}

function ToolBtn({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={["z-press flex h-10 w-10 items-center justify-center rounded-full transition", active ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"].join(" ")}
    >
      {children}
    </button>
  );
}

function PillBtn({ children, onClick, danger, label, disabled }: { children: ReactNode; onClick: () => void; danger?: boolean; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={["z-press h-9 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition disabled:opacity-40", danger ? "text-[#ff6b81] hover:bg-[#ff3b5c]/15" : "hover:bg-white/10"].join(" ")}
    >
      {children}
    </button>
  );
}

function Swatch({ color, active, onClick }: { color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Colour ${color}`}
      aria-pressed={active}
      onClick={onClick}
      className={["h-7 w-7 shrink-0 rounded-full border-2 transition", active ? "scale-110 border-white" : "border-white/30"].join(" ")}
      style={{ background: color }}
    />
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[285] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative max-h-[78dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[32px] bg-[#16161b] p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[32px] z-sheet-up">
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-white/60 hover:bg-white/10 hover:text-white">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const darkInput =
  "h-12 w-full rounded-[16px] border border-white/10 bg-white/[0.06] px-4 text-[15px] text-white outline-none transition placeholder:text-white/35 focus:border-white/40 focus:bg-white/[0.09]";

function FieldTool({ title, placeholder, prefix, initial = "", sanitize, onSubmit, onClose }: {
  title: string; placeholder: string; prefix?: string; initial?: string;
  sanitize?: (v: string) => string; onSubmit: (v: string) => void; onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }} className="space-y-3">
        <div className="relative">
          {prefix ? <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/50">{prefix}</span> : null}
          <input autoFocus value={v} onChange={(e) => setV(sanitize ? sanitize(e.target.value) : e.target.value)} placeholder={placeholder} className={darkInput + (prefix ? " pl-8" : "")} aria-label={title} />
        </div>
        <button type="submit" disabled={!v.trim()} className="h-11 w-full rounded-full bg-white text-[14px] font-semibold text-black disabled:opacity-40">Add</button>
      </form>
    </Sheet>
  );
}

function LinkTool({ onSubmit, onClose }: { onSubmit: (url: string, label?: string) => void; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const normalized = useMemo(() => {
    const raw = url.trim();
    if (!raw) return null;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return u.hostname.includes(".") ? u.toString() : null;
    } catch {
      return null;
    }
  }, [url]);
  return (
    <Sheet title="Link" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (normalized) onSubmit(normalized, label.trim() || undefined); }} className="space-y-3">
        <input autoFocus inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" className={darkInput} aria-label="URL" aria-invalid={Boolean(url) && !normalized} />
        {url && !normalized ? <p className="text-[12px] text-[#ff6b81]">Enter a valid web address</p> : null}
        <input value={label} onChange={(e) => setLabel(e.target.value.slice(0, 30))} placeholder="Sticker text (optional)" className={darkInput} aria-label="Sticker text" />
        <button type="submit" disabled={!normalized} className="h-11 w-full rounded-full bg-white text-[14px] font-semibold text-black disabled:opacity-40">Add link</button>
      </form>
    </Sheet>
  );
}

function PollTool({ onSubmit, onClose }: { onSubmit: (q: string, opts: string[]) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["Yes", "No"]);
  const ok = q.trim() && opts.every((o) => o.trim());
  return (
    <Sheet title="Poll" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit(q.trim().slice(0, 80), opts.map((o) => o.trim().slice(0, 24))); }} className="space-y-3">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question…" className={darkInput} aria-label="Poll question" />
        <div className="grid grid-cols-2 gap-2">
          {opts.map((o, i) => (
            <input key={i} value={o} onChange={(e) => setOpts((l) => l.map((x, k) => (k === i ? e.target.value : x)))} className={darkInput} aria-label={`Option ${i + 1}`} />
          ))}
        </div>
        <button type="submit" disabled={!ok} className="h-11 w-full rounded-full bg-white text-[14px] font-semibold text-black disabled:opacity-40">Add poll</button>
      </form>
    </Sheet>
  );
}

function MentionTool({ onPick, onClose }: { onPick: (username: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<ProfileListUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const term = q.replace(/^@/, "").trim();
    if (!term) {
      setRows([]);
      return;
    }
    setLoading(true);
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(term)
        .then((r) => { setRows(r.slice(0, 8)); setActive(0); })
        .catch(() => setRows([]))
        .finally(() => setLoading(false));
    }, 180);
    return () => window.clearTimeout(t);
  }, [q]);
  return (
    <Sheet title="Mention" onClose={onClose}>
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          if (e.key === "Enter" && rows[active]) { e.preventDefault(); onPick(rows[active].username); }
        }}
        placeholder="Search people"
        className={darkInput}
        role="combobox"
        aria-expanded={rows.length > 0}
        aria-controls="mention-results"
        aria-label="Search people to mention"
      />
      <ul id="mention-results" role="listbox" className="mt-3 space-y-1">
        {loading && !rows.length ? (
          [0, 1, 2].map((i) => <li key={i} className="h-14 animate-pulse rounded-[18px] bg-white/[0.05]" />)
        ) : null}
        {rows.map((u, i) => (
          <li key={u.id} role="option" aria-selected={i === active}>
            <button type="button" onClick={() => onPick(u.username)} onMouseEnter={() => setActive(i)} className={["flex w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition", i === active ? "bg-white/10" : "hover:bg-white/[0.06]"].join(" ")}>
              <Avatar src={u.avatarUrl} name={u.fullName ?? u.username} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{u.username}</span>
                {u.fullName ? <span className="block truncate text-[12px] text-white/50">{u.fullName}</span> : null}
              </span>
            </button>
          </li>
        ))}
        {!loading && q.trim() && !rows.length ? <li className="py-6 text-center text-[13px] text-white/50">No one found</li> : null}
      </ul>
    </Sheet>
  );
}

function GifTool({ onPick, onClose }: { onPick: (url: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<GifItem[]>([]);
  const [err, setErr] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => {
      void api
        .searchGifs(q.trim() || "hello", "sticker")
        .then((r) => { setRows(r); setErr(false); })
        .catch(() => setErr(true));
    }, 220);
    return () => window.clearTimeout(t);
  }, [q]);
  return (
    <Sheet title="GIF stickers" onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GIFs" className={darkInput} aria-label="Search GIFs" />
      {err ? <p className="mt-4 text-center text-[13px] text-white/50">GIFs are unavailable right now.</p> : null}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {rows.map((g) => (
          <button key={g.id} type="button" onClick={() => onPick(g.url)} className="z-press overflow-hidden rounded-[14px] bg-white/[0.05] p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.previewUrl || g.url} alt="" className="aspect-square w-full object-contain" loading="lazy" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function TextEditor({ sticker, onChange, onDone }: {
  sticker: Extract<StorySticker, { type: "text" }>;
  onChange: (patch: Partial<Extract<StorySticker, { type: "text" }>>) => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const bgOrder: NonNullable<StoryTextStyle["bg"]>[] = ["none", "solid", "soft"];
  const alignOrder: NonNullable<StoryTextStyle["align"]>[] = ["center", "left", "right"];
  return (
    <div className="fixed inset-0 z-[290] flex flex-col bg-black/70 backdrop-blur-sm z-fade-in" role="dialog" aria-modal="true" aria-label="Edit text">
      <div className="flex items-center justify-between px-4 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex gap-2">
          <button type="button" aria-label="Text alignment" onClick={() => onChange({ align: alignOrder[(alignOrder.indexOf(sticker.align ?? "center") + 1) % 3] })} className="z-press flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {sticker.align === "left" ? <path d="M4 6h16M4 12h10M4 18h14" /> : sticker.align === "right" ? <path d="M4 6h16M10 12h10M6 18h14" /> : <path d="M4 6h16M7 12h10M5 18h14" />}
            </svg>
          </button>
          <button type="button" aria-label="Text background" onClick={() => onChange({ bg: bgOrder[(bgOrder.indexOf(sticker.bg ?? "none") + 1) % 3] })} className="z-press flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[15px] font-bold">
            <span className={sticker.bg === "solid" ? "rounded bg-white px-1 text-black" : sticker.bg === "soft" ? "rounded bg-white/30 px-1" : "px-1"}>A</span>
          </button>
        </div>
        <button type="button" onClick={onDone} className="h-10 rounded-full bg-white px-5 text-[14px] font-semibold text-black">Done</button>
      </div>
      <div className="flex flex-1 items-center justify-center px-6" style={{ containerType: "inline-size" }}>
        <div className="w-full max-w-[420px]" style={{ containerType: "inline-size" }}>
          <textarea
            ref={ref}
            value={sticker.text}
            onChange={(e) => onChange({ text: e.target.value.slice(0, 220) })}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onDone(); }}
            rows={3}
            aria-label="Story text"
            placeholder="Start typing…"
            className="w-full resize-none bg-transparent outline-none placeholder:text-white/40"
            style={{
              fontFamily: STORY_FONTS[sticker.font ?? "classic"].family,
              fontWeight: STORY_FONTS[sticker.font ?? "classic"].weight,
              textTransform: STORY_FONTS[sticker.font ?? "classic"].transform,
              fontSize: "7.4cqw",
              textAlign: sticker.align ?? "center",
              color: sticker.bg === "solid" ? "#fff" : sticker.color ?? "#fff",
            }}
          />
        </div>
      </div>
      <div className="space-y-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="flex justify-center gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Font">
          {(Object.keys(STORY_FONTS) as (keyof typeof STORY_FONTS)[]).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={(sticker.font ?? "classic") === f}
              onClick={() => onChange({ font: f })}
              className={["z-press h-9 shrink-0 rounded-full px-4 text-[13px] transition", (sticker.font ?? "classic") === f ? "bg-white text-black" : "bg-white/10 text-white"].join(" ")}
              style={{ fontFamily: STORY_FONTS[f].family, fontWeight: STORY_FONTS[f].weight }}
            >
              {STORY_FONTS[f].label}
            </button>
          ))}
        </div>
        <div className="flex justify-center gap-2" role="radiogroup" aria-label="Colour">
          {STORY_COLORS.map((c) => (
            <Swatch key={c} color={c} active={(sticker.color ?? "#ffffff") === c} onClick={() => onChange({ color: c })} />
          ))}
        </div>
      </div>
    </div>
  );
}

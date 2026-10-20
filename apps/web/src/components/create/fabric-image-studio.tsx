"use client";

/**
 * Local image studio powered by Fabric.js — same canvas engine used by
 * vue-fabric-editor style editors. Runs 100% in the browser.
 */
import { useEffect, useRef, useState } from "react";
import {
  Canvas,
  Circle,
  FabricImage,
  FabricText,
  PencilBrush,
  Rect,
  type FabricObject,
} from "fabric";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Tool = "select" | "draw" | "text" | "rect" | "circle";

const EMOJIS = ["✨", "🔥", "💛", "🎬", "🌙", "⚡", "🌿", "🎵", "📸", "🚀", "💜", "⭐"];
const PICSUM = ["zynon-a", "zynon-b", "zynon-c", "zynon-d", "zynon-e", "zynon-f"];

function picsum(seed: string) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/256/256`;
}

/** Decode a local File without crossOrigin — blob:+anonymous fails in Chromium. */
function imageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load image"));
    };
    img.src = url;
  });
}

export function FabricImageStudio({
  file,
  onExport,
  onCancel,
}: {
  file: File;
  onExport: (next: File) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const hostRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const history = useRef<string[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState("#ffffff");
  const [brush, setBrush] = useState(4);
  const [busy, setBusy] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let dead = false;
    setBusy(true);
    setError(null);
    const canvas = new Canvas(el, {
      selection: true,
      preserveObjectStacking: true,
      backgroundColor: "#0a0a0a",
    });
    fabricRef.current = canvas;

    void (async () => {
      try {
        const element = await imageElementFromFile(file);
        if (dead) return;
        const img = new FabricImage(element);
        const maxW = Math.min(720, window.innerWidth - 48);
        const maxH = Math.min(520, window.innerHeight * 0.5);
        const scale = Math.min(maxW / (img.width || 1), maxH / (img.height || 1), 1);
        canvas.setDimensions({
          width: Math.round((img.width || maxW) * scale),
          height: Math.round((img.height || maxH) * scale),
        });
        img.set({
          scaleX: scale,
          scaleY: scale,
          selectable: false,
          evented: false,
          originX: "left",
          originY: "top",
        });
        canvas.backgroundImage = img;
        canvas.requestRenderAll();
        pushHistory(canvas);
        setBusy(false);
      } catch {
        if (!dead) {
          setError(t("Could not open this media."));
          setBusy(false);
        }
      }
    })();

    const onChange = () => pushHistory(canvas);
    canvas.on("object:added", onChange);
    canvas.on("object:modified", onChange);
    canvas.on("path:created", onChange);

    return () => {
      dead = true;
      canvas.dispose();
      fabricRef.current = null;
    };
  }, [file, t]);

  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const drawing = tool === "draw";
    canvas.isDrawingMode = drawing;
    canvas.selection = tool === "select";
    canvas.forEachObject((o) => {
      if (o === canvas.backgroundImage) return;
      o.selectable = tool === "select";
      o.evented = tool === "select";
    });
    if (drawing) {
      const brushObj = new PencilBrush(canvas);
      brushObj.color = color;
      brushObj.width = brush;
      canvas.freeDrawingBrush = brushObj;
    }
    canvas.requestRenderAll();
  }, [tool, color, brush]);

  function pushHistory(canvas: Canvas) {
    try {
      const json = JSON.stringify(canvas.toJSON());
      history.current.push(json);
      if (history.current.length > 40) history.current.shift();
    } catch {
      /* ignore */
    }
  }

  async function undo() {
    const canvas = fabricRef.current;
    if (!canvas || history.current.length < 2) return;
    history.current.pop();
    const prev = history.current[history.current.length - 1];
    if (!prev) return;
    await canvas.loadFromJSON(prev);
    canvas.requestRenderAll();
  }

  function addText() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const text = new FabricText(t("Your text"), {
      left: 40,
      top: 40,
      fill: color,
      fontSize: 36,
      fontFamily: "Space Grotesk, system-ui, sans-serif",
      fontWeight: "700",
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    setTool("select");
  }

  function addShape(kind: "rect" | "circle") {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj: FabricObject =
      kind === "rect"
        ? new Rect({
            left: 60,
            top: 60,
            width: 140,
            height: 90,
            fill: "transparent",
            stroke: color,
            strokeWidth: 3,
          })
        : new Circle({
            left: 80,
            top: 80,
            radius: 50,
            fill: "transparent",
            stroke: color,
            strokeWidth: 3,
          });
    canvas.add(obj);
    canvas.setActiveObject(obj);
    setTool("select");
  }

  function addEmoji(emoji: string) {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const text = new FabricText(emoji, {
      left: 100 + Math.random() * 80,
      top: 100 + Math.random() * 80,
      fontSize: 64,
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    setTool("select");
  }

  async function addSticker(seed: string) {
    const canvas = fabricRef.current;
    if (!canvas) return;
    try {
      const img = await FabricImage.fromURL(picsum(seed), {
        crossOrigin: "anonymous",
      });
      img.scaleToWidth(120);
      img.set({ left: 120, top: 160 });
      canvas.add(img);
      canvas.setActiveObject(img);
      setTool("select");
    } catch {
      setError(t("Could not load sticker"));
    }
  }

  function removeSelected() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    active.forEach((o) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.requestRenderAll();
  }

  async function exportPng() {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setExporting(true);
    setError(null);
    try {
      const dataUrl = canvas.toDataURL({
        format: "png",
        multiplier: 2,
        quality: 1,
      });
      const blob = await (await fetch(dataUrl)).blob();
      const name = file.name.replace(/\.[^.]+$/, "") + "-studio.png";
      onExport(new File([blob], name, { type: "image/png" }));
    } catch {
      setError(t("Could not save edit"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="z-glyph">Fabric studio</p>
          <p className="text-[10px] text-[var(--z-muted)]">
            {t("Local canvas · draw · text · shapes · stickers")}
          </p>
        </div>
        <div className="flex gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => void undo()}>
            {t("Undo")}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={removeSelected}>
            {t("Delete")}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["select", t("Select")],
            ["draw", t("Draw")],
            ["text", t("Text")],
            ["rect", t("Box")],
            ["circle", t("Circle")],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id === "text") {
                addText();
                return;
              }
              if (id === "rect" || id === "circle") {
                addShape(id);
                return;
              }
              setTool(id);
            }}
            className={[
              "rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold",
              tool === id
                ? "border-[var(--z-text)] bg-[var(--z-text)] text-[var(--z-bg)]"
                : "border-[var(--z-border)] text-[var(--z-muted)]",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
        <label className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--z-border)] px-2 text-[11px] text-[var(--z-muted)]">
          {t("Color")}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-6 w-7 cursor-pointer bg-transparent"
          />
        </label>
        <label className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--z-border)] px-2 text-[11px] text-[var(--z-muted)]">
          {t("Brush")}
          <input
            type="range"
            min={1}
            max={32}
            value={brush}
            onChange={(e) => setBrush(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="relative overflow-hidden rounded-[14px] border border-[var(--z-border)] bg-black">
        <canvas ref={hostRef} className="mx-auto max-w-full" />
        {busy ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Spinner />
          </div>
        ) : null}
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--z-muted)]">
          {t("Stickers")}
        </p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => addEmoji(e)}
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--z-border)] text-lg"
            >
              {e}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {PICSUM.map((seed) => (
            <button
              key={seed}
              type="button"
              onClick={() => void addSticker(seed)}
              className="overflow-hidden rounded-[8px] border border-[var(--z-border)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picsum(seed)} alt="" className="aspect-square w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
        <p className="mt-1 text-[10px] text-[var(--z-muted)]">
          Picsum open photos · Fabric.js engine (vue-fabric-editor stack)
        </p>
      </div>

      {error ? <p className="text-[12px] text-[var(--z-danger)]">{error}</p> : null}

      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t("Back")}
        </Button>
        <Button type="button" size="sm" disabled={busy || exporting} onClick={() => void exportPng()}>
          {exporting ? t("Saving…") : t("Use edited image")}
        </Button>
      </div>
    </div>
  );
}

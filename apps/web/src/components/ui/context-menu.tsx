"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Portal } from "@/components/ui/portal";
import { useEscapeLayer } from "@/lib/escape-stack";

export type ContextMenuItem =
  | {
      label: string;
      icon?: ReactNode;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
    }
  | "separator";

type OpenState = { x: number; y: number } | null;

/**
 * Right-click (desktop) and long-press (touch) context menu.
 *
 *   const menu = useContextMenu(() => items);
 *   <div {...menu.bind}>…</div>
 *   {menu.element}
 *
 * Long-press fires after 450ms without movement and suppresses the click
 * that follows. Menu is keyboard navigable (↑/↓/Home/End/Enter/Esc) and
 * stays inside the viewport.
 */
export function useContextMenu(getItems: () => ContextMenuItem[]) {
  const [open, setOpen] = useState<OpenState>(null);
  const [items, setItems] = useState<ContextMenuItem[]>([]);
  const press = useRef<{ t: number; x: number; y: number; fired: boolean } | null>(null);
  const getRef = useRef(getItems);
  getRef.current = getItems;

  const show = useCallback((x: number, y: number) => {
    setItems(getRef.current());
    setOpen({ x, y });
  }, []);

  const bind = {
    onContextMenu: (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,[contenteditable=true]")) return;
      // Innermost menu wins (e.g. a reply inside a comment thread). Mark the
      // native event instead of stopping propagation so parents' own
      // gesture handlers keep working.
      const ne = e.nativeEvent as Event & { __zMenu?: boolean };
      if (ne.__zMenu) return;
      ne.__zMenu = true;
      e.preventDefault();
      show(e.clientX, e.clientY);
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") return;
      const ne = e.nativeEvent as Event & { __zMenu?: boolean };
      if (ne.__zMenu) return;
      ne.__zMenu = true;
      const st = { t: 0, x: e.clientX, y: e.clientY, fired: false };
      st.t = window.setTimeout(() => {
        st.fired = true;
        navigator.vibrate?.(8);
        show(st.x, st.y);
      }, 450);
      press.current = st;
    },
    onPointerMove: (e: React.PointerEvent) => {
      const st = press.current;
      if (st && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) {
        window.clearTimeout(st.t);
        press.current = null;
      }
    },
    onPointerUp: () => {
      const st = press.current;
      if (st) window.clearTimeout(st.t);
    },
    onPointerCancel: () => {
      const st = press.current;
      if (st) window.clearTimeout(st.t);
      press.current = null;
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (press.current?.fired) {
        e.preventDefault();
        e.stopPropagation();
      }
      press.current = null;
    },
  };

  const element = open ? (
    <ContextMenuPanel x={open.x} y={open.y} items={items} onClose={() => setOpen(null)} />
  ) : null;

  return { bind, element, open: show, isOpen: Boolean(open) };
}

function ContextMenuPanel({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const actionable = items
    .map((it, i) => (it !== "separator" && !it.disabled ? i : -1))
    .filter((i) => i >= 0);
  const [active, setActive] = useState(actionable[0] ?? -1);

  useEscapeLayer(true, onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 8;
    setPos({
      left: Math.min(Math.max(pad, x), window.innerWidth - r.width - pad),
      top: y + r.height + pad > window.innerHeight ? Math.max(pad, y - r.height) : y,
    });
    el.focus();
  }, [x, y]);

  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [onClose]);

  const run = (i: number) => {
    const it = items[i];
    if (!it || it === "separator" || it.disabled) return;
    onClose();
    it.onSelect();
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[275]" onPointerDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div
        ref={ref}
        role="menu"
        tabIndex={-1}
        aria-orientation="vertical"
        style={{ left: pos.left, top: pos.top }}
        onKeyDown={(e) => {
          const k = actionable.indexOf(active);
          if (e.key === "ArrowDown") { e.preventDefault(); setActive(actionable[(k + 1) % actionable.length]); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive(actionable[(k - 1 + actionable.length) % actionable.length]); }
          else if (e.key === "Home") { e.preventDefault(); setActive(actionable[0]); }
          else if (e.key === "End") { e.preventDefault(); setActive(actionable[actionable.length - 1]); }
          else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(active); }
          else if (e.key === "Tab") { e.preventDefault(); onClose(); }
        }}
        className="fixed z-[276] min-w-[220px] max-w-[280px] rounded-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow)] outline-none z-scale-in"
      >
        {items.map((it, i) =>
          it === "separator" ? (
            <div key={`s${i}`} role="separator" className="mx-2 my-1 h-px bg-[var(--z-border)]" />
          ) : (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              tabIndex={-1}
              onMouseEnter={() => setActive(i)}
              onClick={() => run(i)}
              className={[
                "flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left text-[14px] font-medium transition-colors disabled:opacity-40",
                i === active ? "bg-[var(--z-hover)]" : "",
                it.danger ? "text-[var(--z-danger)]" : "text-[var(--z-text)]",
              ].join(" ")}
            >
              {it.icon ? <span aria-hidden className="flex h-4 w-4 items-center justify-center opacity-80">{it.icon}</span> : null}
              {it.label}
            </button>
          ),
        )}
      </div>
    </Portal>
  );
}

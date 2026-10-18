"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";
import { api } from "@/lib/api";

type Suggestion = { username: string; fullName: string | null };

type Props = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
> & {
  value: string;
  onChange: (value: string) => void;
  /** Called when user picks @mention — also inserts into text */
  onMentionSelect?: (username: string) => void;
};

/**
 * Caption field with WAI-ARIA Combobox 1.2 @mention autocomplete.
 * Focus stays in the textarea; aria-activedescendant drives screen readers.
 */
export function CaptionComposer({
  value,
  onChange,
  onMentionSelect,
  maxLength = 2200,
  className = "",
  ...rest
}: Props) {
  const listId = useId();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const genRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [triggerStart, setTriggerStart] = useState<number | null>(null);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setItems([]);
    setQuery("");
    setTriggerStart(null);
    setActive(0);
  }, []);

  useEffect(() => {
    if (!open || query.length < 1) {
      setItems([]);
      return;
    }
    const gen = ++genRef.current;
    setLoading(true);
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(query)
        .then((rows) => {
          if (gen !== genRef.current) return;
          setItems(
            rows.slice(0, 8).map((r) => ({
              username: r.username,
              fullName: r.fullName,
            })),
          );
          setActive(0);
        })
        .catch(() => {
          if (gen !== genRef.current) return;
          setItems([]);
        })
        .finally(() => {
          if (gen === genRef.current) setLoading(false);
        });
    }, 300);
    return () => window.clearTimeout(t);
  }, [open, query]);

  function detectMention(next: string, caret: number) {
    const before = next.slice(0, caret);
    const m = before.match(/(^|[\s])@([a-zA-Z0-9._]{0,30})$/);
    if (!m) {
      closeMenu();
      return;
    }
    const q = m[2] ?? "";
    const start = caret - q.length - 1;
    setTriggerStart(start);
    setQuery(q);
    setOpen(true);
  }

  function applyMention(username: string) {
    if (triggerStart == null) return;
    const ta = taRef.current;
    const caret = ta?.selectionStart ?? value.length;
    const before = value.slice(0, triggerStart);
    const after = value.slice(caret);
    const insert = `@${username} `;
    const next = `${before}${insert}${after}`;
    onChange(next);
    onMentionSelect?.(username);
    closeMenu();
    requestAnimationFrame(() => {
      const pos = before.length + insert.length;
      ta?.focus();
      ta?.setSelectionRange(pos, pos);
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open || items.length === 0) {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        closeMenu();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const pick = items[active];
      if (pick) applyMention(pick.username);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    }
  }

  const activeId =
    open && items[active] ? `${listId}-opt-${items[active]!.username}` : undefined;

  return (
    <div className="relative">
      <textarea
        {...rest}
        ref={taRef}
        value={value}
        maxLength={maxLength}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={activeId}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          detectMention(next, e.target.selectionStart ?? next.length);
        }}
        onBlur={() => {
          // Delay so option click can fire
          window.setTimeout(() => closeMenu(), 150);
        }}
        className={[
          "min-h-[110px] w-full resize-none rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] px-3.5 py-3 text-[14px] outline-none focus:border-[var(--z-like)] focus:shadow-[0_0_0_3px_var(--z-ring)]",
          className,
        ].join(" ")}
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Mention suggestions"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-56 overflow-auto rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] py-1 shadow-[var(--z-shadow)]"
        >
          {loading && items.length === 0 ? (
            <li className="px-3 py-2 text-[12px] text-[var(--z-muted)]">
              Searching…
            </li>
          ) : null}
          {!loading && items.length === 0 && query.length > 0 ? (
            <li className="px-3 py-2 text-[12px] text-[var(--z-muted)]">
              No people found
            </li>
          ) : null}
          {items.map((s, i) => (
            <li
              key={s.username}
              id={`${listId}-opt-${s.username}`}
              role="option"
              aria-selected={i === active}
              className={[
                "cursor-pointer px-3 py-2 text-[13px]",
                i === active
                  ? "bg-[var(--z-accent-soft)] text-[var(--z-text)]"
                  : "hover:bg-[var(--z-hover)]",
              ].join(" ")}
              onMouseDown={(e) => {
                e.preventDefault();
                applyMention(s.username);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="font-semibold">@{s.username}</span>
              {s.fullName ? (
                <span className="ml-2 text-[var(--z-muted)]">{s.fullName}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-1 text-[11px] text-[var(--z-muted)]">
        {value.length}/{maxLength} · type @ to mention
      </p>
    </div>
  );
}

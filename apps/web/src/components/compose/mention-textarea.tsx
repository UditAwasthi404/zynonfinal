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
import { getActiveMention, insertMention } from "@zynon/shared";
import { api } from "@/lib/api";
import { Avatar } from "@/components/profile/avatar";

type Suggestion = {
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export function MentionTextarea({
  value,
  onChange,
  maxLength = 150,
  className = "",
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onChange: (next: string) => void;
  maxLength?: number;
}) {
  const autoId = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [caret, setCaret] = useState(0);

  const refreshCaret = useCallback(() => {
    const el = ref.current;
    if (el) setCaret(el.selectionStart ?? el.value.length);
  }, []);

  useEffect(() => {
    const active = getActiveMention(value, caret);
    if (!active) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(active.query.length ? active.query : "a")
        .then((rows) => {
          setSuggestions(
            rows.slice(0, 6).map((r) => ({
              username: r.username,
              fullName: r.fullName,
              avatarUrl: r.avatarUrl,
            })),
          );
          setOpen(true);
          setActiveIdx(0);
        })
        .catch(() => {
          setSuggestions([]);
          setOpen(false);
        });
    }, 160);
    return () => window.clearTimeout(t);
  }, [value, caret]);

  function apply(username: string) {
    const next = insertMention(value, caret, username);
    if (!next) return;
    onChange(next.text);
    setOpen(false);
    setSuggestions([]);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      const pick = suggestions[activeIdx];
      if (pick) {
        e.preventDefault();
        apply(pick.username);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <textarea
        id={autoId}
        ref={ref}
        value={value}
        maxLength={maxLength}
        rows={4}
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
        }}
        onClick={refreshCaret}
        onKeyUp={refreshCaret}
        onSelect={refreshCaret}
        onKeyDown={onKeyDown}
        className={[
          "w-full resize-none rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 py-3 text-[14px] leading-relaxed outline-none transition-[border-color,box-shadow,background] placeholder:text-[var(--z-muted)] focus:border-[var(--z-border-strong)] focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-ring)]",
          className,
        ].join(" ")}
        {...rest}
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[var(--z-muted)]">
        <span>Type @ to mention accounts</span>
        <span>
          {value.length}/{maxLength}
        </span>
      </div>
      {open && suggestions.length > 0 ? (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-56 overflow-auto rounded-[18px] border border-[var(--z-border)] bg-[var(--z-surface)] p-1 shadow-[var(--z-shadow)]"
        >
          {suggestions.map((s, i) => (
            <li key={s.username}>
              <button
                type="button"
                role="option"
                aria-selected={i === activeIdx}
                className={[
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--z-hover)]",
                  i === activeIdx ? "bg-[var(--z-hover)]" : "",
                ].join(" ")}
                onMouseDown={(e) => {
                  e.preventDefault();
                  apply(s.username);
                }}
              >
                <Avatar src={s.avatarUrl} name={s.username} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-[var(--z-text)]">
                    @{s.username}
                  </span>
                  {s.fullName ? (
                    <span className="block truncate text-xs text-[var(--z-muted)]">
                      {s.fullName}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

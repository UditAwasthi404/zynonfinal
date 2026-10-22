"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { getActiveMention, insertMention } from "@zynon/shared";
import { api } from "@/lib/api";
import { Avatar } from "@/components/profile/avatar";

type Suggestion = {
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export function MentionInput({
  value,
  onChange,
  placeholder,
  maxLength = 2200,
  className = "",
  inputRef: externalRef,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}) {
  const autoId = useId();
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef ?? localRef;
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [caret, setCaret] = useState(0);

  const refreshCaret = useCallback(() => {
    const el = inputRef.current;
    if (el) setCaret(el.selectionStart ?? el.value.length);
  }, [inputRef]);

  useEffect(() => {
    const active = getActiveMention(value, caret);
    if (!active) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const term = active.query;
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(term.length ? term : "a")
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
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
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
    <div className="relative min-w-0 flex-1">
      <input
        id={autoId}
        ref={inputRef}
        value={value}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
        }}
        onClick={refreshCaret}
        onKeyUp={refreshCaret}
        onSelect={refreshCaret}
        onKeyDown={onKeyDown}
        className={[
          "h-11 w-full rounded-full border border-transparent bg-[var(--z-surface-soft)] px-4 text-[14px] outline-none transition-colors placeholder:text-[var(--z-muted)] focus:border-[var(--z-border-strong)] focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-ring)]",
          className,
        ].join(" ")}
        autoComplete="off"
        spellCheck={false}
      />
      {open && suggestions.length > 0 ? (
        <ul
          role="listbox"
          className="absolute bottom-full left-0 z-40 mb-2 max-h-56 w-full min-w-[240px] overflow-auto rounded-[18px] border border-[var(--z-border)] bg-[var(--z-surface)] p-1 shadow-[var(--z-shadow)]"
        >
          {suggestions.map((s, i) => (
            <li key={s.username}>
              <button
                type="button"
                role="option"
                aria-selected={i === activeIdx}
                className={[
                  "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-[var(--z-hover)]",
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
                    {s.username}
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

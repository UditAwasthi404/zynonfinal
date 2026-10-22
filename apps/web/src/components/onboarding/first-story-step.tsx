"use client";

import { useEffect, useState } from "react";
import { FIRST_STORY_THEMES, renderFirstStory, type FirstStoryTheme } from "@/lib/first-story-template";
import { LazyNewStoryModal as NewStoryModal } from "@/components/lazy-modals";

/** Pick a hello-card theme, preview it, and open the story composer with it. */
export function FirstStoryStep({
  username,
  name,
  interests,
  onPosted,
}: {
  username: string;
  name?: string | null;
  interests: string[];
  onPosted: () => void;
}) {
  const [theme, setTheme] = useState<FirstStoryTheme>("sunset");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const interestKey = interests.join(",");
  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    void renderFirstStory({ username, name, interests: interestKey ? interestKey.split(",") : [], theme }).then((f) => {
      if (!alive) return;
      url = URL.createObjectURL(f);
      setFile(f);
      setPreview(url);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [username, name, interestKey, theme]);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <div className="aspect-[9/16] w-[180px] shrink-0 overflow-hidden rounded-[22px] bg-[var(--z-surface-soft)] shadow-[var(--z-shadow-lift)]">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="First story preview" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="w-full space-y-4">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Story theme">
          {FIRST_STORY_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={theme === t.id}
              onClick={() => setTheme(t.id)}
              className={[
                "flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-[13px] font-semibold transition",
                theme === t.id ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "bg-[var(--z-surface-soft)] hover:bg-[var(--z-hover)]",
              ].join(" ")}
            >
              <span
                aria-hidden
                className="h-6 w-6 rounded-full"
                style={{ background: `linear-gradient(135deg, ${t.stops.join(", ")})` }}
              />
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-[14px] leading-relaxed text-[var(--z-muted)]">
          Say hi with a ready-made card. You can add stickers, music or text before you share it.
        </p>
        <button
          type="button"
          disabled={!file}
          onClick={() => setOpen(true)}
          className="z-press h-11 rounded-full bg-[var(--z-accent)] px-5 text-[14px] font-semibold text-white disabled:opacity-50"
        >
          Edit &amp; share
        </button>
      </div>
      <NewStoryModal
        open={open}
        initialFile={file}
        onClose={() => setOpen(false)}
        onCreated={() => {
          setOpen(false);
          onPosted();
        }}
      />
    </div>
  );
}

"use client";

type Action = {
  id: string;
  label: string;
  hint: string;
  onClick: () => void;
  accent?: boolean;
};

export function HomeQuickActions({
  onPost,
  onStory,
  onReel,
  onNote,
}: {
  onPost: () => void;
  onStory: () => void;
  onReel: () => void;
  onNote: () => void;
}) {
  const actions: Action[] = [
    { id: "post", label: "Post", hint: "Still / clip", onClick: onPost, accent: true },
    { id: "story", label: "Story", hint: "24h burn", onClick: onStory },
    { id: "reel", label: "Reel", hint: "Vertical", onClick: onReel },
    { id: "note", label: "Note", hint: "Tiny text", onClick: onNote },
  ];

  return (
    <section
      className="mb-6 rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-3 shadow-[var(--z-shadow-soft)] z-scale-in"
      aria-label="Create"
    >
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[15px] font-semibold">Create</p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={a.onClick}
            className={[
              "z-press flex flex-col items-start gap-1.5 rounded-[18px] px-3 py-3 text-left transition-[transform,background-color,box-shadow] duration-[var(--z-dur-fast)]",
              a.accent
                ? "bg-[var(--z-accent)] text-white shadow-[0_8px_20px_-10px_var(--z-accent)]"
                : "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-surface-high)]",
            ].join(" ")}
          >
            <ActionGlyph id={a.id} />
            <span className="text-[13px] font-semibold">
              {a.label}
            </span>
            <span className={["text-[11px]", a.accent ? "text-white/80" : "text-[var(--z-muted)]"].join(" ")}>{a.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ActionGlyph({ id }: { id: string }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 18,
    height: 18,
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.9,
  };
  switch (id) {
    case "post":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="1" />
          <path strokeLinecap="square" d="M12 8v8M8 12h8" />
        </svg>
      );
    case "story":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case "reel":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="1" />
          <path strokeLinecap="square" d="M9 4v16M15 4v16M4 9h16M4 15h16" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path
            strokeLinecap="square"
            d="M4 6h16v10H10l-4 3v-3H4V6z"
          />
        </svg>
      );
  }
}

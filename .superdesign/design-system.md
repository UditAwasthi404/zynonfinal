# Zynon Design System

> Aligned with UX/UI Blueprint v2 (18 Oct 2026). Spec and code agree on cobalt actions.

## Product

**Zynon** — live social channel for moments, pulses, messages. Feels like a sharp editorial app for adults in their 20s–30s: confident restraint — not meme stickers, not Instagram chrome, not playground neo-brutalism.

## Visual direction

**Monogram editorial** — monochrome first. One crisp cobalt accent. Typography carries hierarchy. Color is rare and intentional.

### Palette (exact)

| Token | Light | Use |
|---|---|---|
| `--z-bg` | `#f5f6f9` | Page ground |
| `--z-surface` | `#ffffff` | Cards / panels |
| `--z-surface-soft` | `#ebedf3` | Soft fills |
| `--z-text` | `#171923` | Primary ink |
| `--z-muted` | `#5c657a` | Secondary |
| `--z-border` | `#d8dce6` | Hairlines |
| `--z-accent` | `#1d4ed8` | Cobalt — actions, tabs, links, focus |
| `--z-accent-press` | `#1e40af` | Pressed accent |
| `--z-accent-soft` | `#e8eefc` | Soft cobalt wash |
| `--z-like` | `#ef233c` | Like heart / live ring only |
| `--z-danger` | `#d92d20` | Destructive / errors |
| `--z-success` | `#067647` | Success |
| `--z-warning` | `#b54708` | Warning |

**Dark:** bg `#171923`, surface `#2b2d42`, accent `#60a5fa`, like stays `#ef233c`.

**Rules:** crimson survives only in the logo and the like heart. Colour never carries meaning alone.

### Typography

- **Display:** Syne 600–700, tracking `-0.035em`
- **Body:** Plus Jakarta Sans 400–600
- Minimum 12px. Sentence case. No forced lowercase meme chrome.

### Geometry & elevation

- **Radius:** sm 8 · md 12 · lg 20 · full
- Borders: 1px hairlines
- Elevation: e0 flat · e1 hairline · e2 popovers · e3 sheets with scrim
- Tap targets: 44×44 minimum

### Motion

| Token | Value |
|---|---|
| `--z-dur-press` | 80ms |
| `--z-dur-fast` | 150ms |
| `--z-dur-base` | 220ms |
| `--z-dur-slow` | 320ms |
| `--z-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` |

Respect `prefers-reduced-motion`. Animate transform and opacity only.

### Navigation

- **Phones:** Home · Reels · Create (+) · Messages · Profile (labels always visible)
- **Desktop:** Home · Explore · Reels · Messages · Notifications · Create · Profile · More
- Search + Notifications live in Home’s top bar on phones
- Live and roadmap stay behind feature flags / internal-only

### Anti-patterns

- Acid lime / hot pink / purple playground
- Hard 4–6px ink borders + hard shadows
- Emoji stickers, wobble, bounce
- Softly-pastel wellness blush, indigo-500 AI defaults, purple glow
- Dead buttons and “ships next” developer copy

# Zynon web — "Slate + Iris" design system

> Replaced "Soft Studio" (coral-rose #ff3b5c) on 2026-10-22. Shapes,
> spacing and motion from Soft Studio are kept; the colour system is new.

## Why this palette

Research inputs: Radix Colors (12-step scales with a defined job per
step), Tailwind's neutral scales, Material 3 tonal palettes and surface
containers, Linear/Vercel/Arc (neutral-first chrome, one accent), Threads
and Instagram (content carries the colour, chrome stays quiet), and dark-
mode guidance from Material and others (no pure black, lighter and
desaturated accents on dark, elevation by lighter surfaces).

Decisions:

- **Neutral-first.** All chrome is Radix **Slate**, a cool, slightly blue
  grey. It reads crisp and modern next to photos and does not tint them
  the way warm greys or coral do.
- **One confident accent: Radix Iris `#5b5bd6`.** An indigo-violet that is
  distinct from Instagram pink, Bluesky/X blue and the old Zynon red. It is
  solid with white text (5.4:1) in both modes, so buttons look the same in
  light and dark.
- **Accent text is its own token.** On dark surfaces `#5b5bd6` is only
  about 3.5:1, so links and labels use `--z-accent-text` (Iris 11:
  `#4f4fc4` light, `#b1a9ff` dark, 6.5:1 and 8.4:1 or better).
- **Red means like or danger only.** Hearts use `--z-like` (Radix red), so
  brand and like never compete.
- **Flat, not glossy.** Primary gradients are now a 1-step vertical sheen
  (`#6363dd → #5b5bd6`), and the coloured glows are gone.
- **Dark mode is Slate dark** (`#111113` canvas, `#18191b` cards), not
  black. Surfaces get lighter as they rise.

Sources: radix-ui.com/colors (scale use cases), m3.material.io /
developer.android.com color roles & surface containers,
design.google "Material Design dark theme", atmos.style dark-mode best
practices, WCAG 2.2 SC 1.4.3 / 1.4.11.

## Tokens

All tokens live in `apps/web/src/app/globals.css` on `:root` /
`html[data-theme]`. Contrast ratios come from
`/workspace/zynon-media/retheme/contrast.py`.

### Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--z-bg` | `#fcfcfd` (slate1) | `#111113` (slate1) | App canvas |
| `--z-surface` | `#ffffff` | `#18191b` (slate2) | Cards, sheets, sections |
| `--z-surface-soft` | `#f0f0f3` (slate3) | `#212225` (slate3) | Inputs, chips, wells |
| `--z-surface-high` | `#e8e8ec` (slate4) | `#272a2d` (slate4) | Pressed/selected |
| `--z-surface-overlay` | slate1 82% | slate1 80% | Blurred bars |
| `--z-text` | `#1c2024` (16:1) | `#edeef0` (16:1) | Primary text |
| `--z-muted` | `#60646c` (5.9:1) | `#b0b4ba` (8.5:1) | Secondary text |
| `--z-tertiary` | `#6f727b` (4.8:1) | `#8b8d98` (5.3:1) | Meta, timestamps |
| `--z-border` | navy 9% | white 7.5% | Hairlines |
| `--z-border-strong` | navy 17% | white 14% | Inputs, emphasis |
| `--z-accent` | `#5b5bd6` | `#5b5bd6` | Solid CTA / active fill |
| `--z-accent-hover` / `-press` | `#5151cd` / `#4747c2` | `#6e6ade` / `#5151cd` | States |
| `--z-accent-fg`, `--z-accent-ink` | `#fff` (5.4:1) | `#fff` (5.4:1) | Text on accent |
| `--z-accent-text` | `#4f4fc4` (6.5:1) | `#b1a9ff` (8.4:1) | Links, accent labels |
| `--z-accent-soft` / `-tint` | iris 10% / 5% | iris 18% / 9% | Tinted backgrounds |
| `--z-ring` | iris 35% | iris 50% | Focus ring |
| `--z-glow` | iris 28% | iris 35% | Coloured shadow under CTAs |
| `--z-like` | `#e5484d` | `#ff6369` | Like / heart only |
| `--z-danger` | `#ce2c31` (5.2:1) | `#ff9592` (8.4:1) | Destructive |
| `--z-success` | `#218358` (4.7:1) | `#3dd68c` (9.4:1) | Success |
| `--z-warning` | `#ab6400` (4.6:1) | `#ffca16` (11:1) | Warning |
| `--z-info` | `#0d74ce` | `#70b8ff` | Informational |
| `--z-*-soft` | 10–18% | 14–16% | Status backgrounds |
| `--z-scrim` | navy 45% | black 60% | Modal backdrop |
| `--z-story-grad` | iris → violet → plum conic | lighter variant | Unseen story ring |

Rules:
- Text in accent colour uses `text-[var(--z-accent-text)]`. Never use
  `--z-accent` as a text colour on surfaces.
- Don't hardcode hex values in components. User-content palettes (story
  text colours, backgrounds, templates) are the only exception.
- Home sections use `.z-section`: borderless, 28px radius, 20px padding,
  soft shadow in light and hairline in dark. Wells inside them are
  `surface-soft` with no border, so there are no boxes inside boxes.

### Radius

| Token | Value | Use |
|---|---|---|
| `--z-radius-sm` | 12px | Inputs, small chips, thumbnails |
| `--z-radius` | 18px | Buttons (non-pill), list rows |
| `--z-radius-md` | 22px | Cards |
| `--z-radius-lg` | 28px | Modals, sheets, story canvas |
| `--z-radius-xl` | 32px | Hero panels, bottom-sheet tops |
| `--z-radius-full` | 9999px | Pills, avatars, icon buttons |
| Tailwind `rounded-lg/xl/2xl/3xl` | 14/18/24/32px | Legacy utilities |

### Spacing (4px grid)

`--z-space-1..12` = 4, 8, 12, 16, 20, 24, 32, 40, 48px.
Page inset `--z-pad` = 20px, nav height 64px, sidebar 260px (80px collapsed).

### Elevation

| Token | Use |
|---|---|
| `--z-shadow-soft` | Resting cards, chips |
| `--z-shadow` | Popovers, menus, modals |
| `--z-shadow-lift` | Hover-lifted cards, dragged items |

### Typography

| Role | Font | Size / line-height |
|---|---|---|
| Body / UI | Inter (`--font-body`) | 14 / 1.5, tracking −0.006em |
| Display | Geist (`--font-display`) | 20–32, weight 700, tracking −0.02em |
| Numerals / code | Geist Mono (`--font-mono`) | 11–13 |

### Motion

| Token | Value |
|---|---|
| `--z-dur-press` | 100ms |
| `--z-dur-fast` | 180ms |
| `--z-dur-base` | 280ms |
| `--z-ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| `--z-ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` |

`prefers-reduced-motion` and the in-app *Reduce motion* setting disable
animation globally.

## Story canvas

Story stickers are stored in `Story.stickers` with normalized placement
(`x`, `y` = centre in 0..1 of the 9:16 frame, `scale`, `rotation` in deg).
`StickerVisual` sizes everything in `cqw` (container-width units) so the
editor and viewer render identically at any size.

## Surfaces and patterns

### Page anatomy
- Title: `.z-page-title` (Geist, sentence case, no gradient words). Pages no longer
  use `SplitTextReveal gradientLastWord` for headings.
- Section titles: 17px / 600 / -0.01em in `--z-text`. Uppercase or monospace
  eyebrows are retired; a muted 13px line under the title explains the section.
- Cards: 22px radius, `--z-surface`, `--z-shadow-soft`, no gradient wash. Lists
  inside cards use a 6px inset with 16px-rounded hover rows instead of dividers.

### Dialogs and sheets
- `ConfirmDialog`, `PromptDialog`, `BottomSheet`, profile `Modal`: 28px radius,
  `--z-shadow-lift`, 24px padding, scrim `bg-black/40` + 6px blur. No gradient
  hairline across the top.
- Sheet rows are 56px tall; section labels are 13px sentence case.

### Chips and filters
- Active chip: ink (`--z-text` background, `--z-bg` text) so it works in both
  themes without a red glow. Inactive: `--z-surface-soft`, no border.

### Chat
- Own bubble: flat `--z-accent`, white text, 1px shadow. Peer bubble:
  `--z-surface` + hairline (one step lighter in dark). 16/10px padding.
- Interactive messages (quick poll, Rock Paper Scissors, listen-together) are
  plain TEXT/MUSIC payloads plus reactions, so older clients read them as text.
  The bubble shrinks to a 4px inset and the card supplies its own padding.

### Media stages
- Reels and the story viewer use a 28px stage radius on desktop with a deep
  soft shadow; overlay controls are 48px frosted circles (`bg-white/12`,
  `ring-white/10`, `backdrop-blur-md`).

### Context menus
- `useContextMenu()` — right-click on desktop, 450ms long-press on touch,
  keyboard navigable. Used on feed posts, inbox rows, profile grid tiles and
  the profile photo. Destructive items go last after a separator.

### Onboarding
- `/setup` is a six-step flow (profile → interests → college → people →
  first story → invite) with a segmented progress bar and Back / Not now /
  Continue; every step after the first is skippable.

# Zynon web — "Soft Studio" design system

## Why this theme

We looked at how current consumer social products present themselves
(Instagram/Threads, Bluesky, Xiaohongshu/RED, Lemon8, Arc, Linear, and
community references on Mobbin, Dribbble and Figma Community). The common
thread among the ones that feel premium *and* friendly:

- **Content is the colour.** Chrome is calm, warm-neutral and quiet; user
  photos and video carry the saturation (RED, Lemon8, Threads).
- **One accent, used sparingly.** A single brand colour for primary CTAs,
  active states and likes — never two saturated colours competing.
- **Soft, not boxy.** Large radii on cards and sheets (≈20–28px, Bluesky
  cards are ~21px, Lemon8 sheets 20px) and full pills for buttons/chips.
- **Depth from spacing, not heavy shadows.** Layered, low-opacity shadows
  and hairline borders (Linear/Arc) instead of hard drop shadows.
- **Generous rhythm.** A 4px grid with 16–24px insets and breathing room
  between sections.
- **Calm, springy motion.** Short spring-ish easing on press/hover/sheets,
  skeletons instead of spinners, and full reduced-motion support.

Zynon's previous "Carbon, Chalk & Crimson" theme leaned techy and hard
(Space Grotesk/Mono, crimson #d71921, 10–22px radii). Soft Studio keeps the
red family for brand continuity but warms it into a friendlier coral-rose
and softens every surface.

## Tokens

All tokens live in `apps/web/src/app/globals.css` as CSS variables on
`:root`/`html[data-theme]`. Tailwind's `rounded-*` scale is re-mapped in
`@theme inline` so legacy utility classes follow the new radii.

### Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--z-bg` | `#f6f6f3` | `#0b0b0d` | App canvas |
| `--z-surface` | `#ffffff` | `#141417` | Cards, sheets |
| `--z-surface-soft` | `#efefeb` | `#1c1c21` | Inputs, chips, wells |
| `--z-surface-high` | `#e6e6e1` | `#26262c` | Pressed/selected wells |
| `--z-text` | `#15151a` | `#f3f3f5` | Primary text |
| `--z-muted` | `#6c6c74` | `#93939c` | Secondary text |
| `--z-border` | ink 7% | white 7% | Hairlines |
| `--z-border-strong` | ink 14% | white 14% | Inputs, emphasis |
| `--z-accent` | `#ff3b5c` | `#ff5470` | Brand / primary CTA / like |
| `--z-accent-soft` | accent 10% | accent 14% | Tinted backgrounds |
| `--z-danger` | `#e5484d` | `#ff6369` | Destructive |
| `--z-success` | `#18a058` | `#3dd68c` | Success |
| `--z-warning` | `#d97706` | `#f5b44a` | Warning |
| `--z-ring` | accent 28% | accent 36% | Focus ring |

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

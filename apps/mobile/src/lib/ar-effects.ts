/** Lightweight visual “effects” (not true device AR). Overlay looks for compose. */

export type EffectId = "none" | "vignette" | "bloom" | "noir" | "dusk" | "mint";

export type ArEffect = {
  id: EffectId;
  label: string;
  /** Outer overlay color / gradient stand-in. */
  overlay?: string;
  /** Optional second layer (center glow, etc.). */
  glow?: string;
};

export const AR_EFFECTS: ArEffect[] = [
  { id: "none", label: "None" },
  {
    id: "vignette",
    label: "Vignette",
    overlay: "rgba(0,0,0,0.45)",
  },
  {
    id: "bloom",
    label: "Bloom",
    overlay: "rgba(255,255,255,0.12)",
    glow: "rgba(255,220,160,0.28)",
  },
  {
    id: "noir",
    label: "Noir",
    overlay: "rgba(20,10,40,0.4)",
  },
  {
    id: "dusk",
    label: "Dusk",
    overlay: "rgba(180,60,40,0.28)",
  },
  {
    id: "mint",
    label: "Mint",
    overlay: "rgba(40,160,140,0.22)",
  },
];

/**
 * Simple env-driven feature flags (Z0).
 * Override with FEATURE_<FLAG>=true|false or FEATURE_FLAGS JSON.
 * Dark-ship rank / reels / e2e-default without redeploying code paths.
 */

export const FEATURE_FLAG_KEYS = [
  'ranked_feed',
  'suggested_feed',
  'reels',
  'e2e_default',
  'story_highlights',
  'carousel',
  'public_roadmap',
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

/** Defaults: ship safe surfaces on; experimental off. */
const DEFAULTS: Record<FeatureFlagKey, boolean> = {
  ranked_feed: false,
  suggested_feed: false,
  reels: false,
  e2e_default: false,
  story_highlights: false,
  carousel: true,
  public_roadmap: true,
};

function parseBool(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const v = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return undefined;
}

function fromJsonEnv(): Partial<Record<FeatureFlagKey, boolean>> {
  const raw = process.env.FEATURE_FLAGS;
  if (!raw?.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<FeatureFlagKey, boolean>> = {};
    for (const key of FEATURE_FLAG_KEYS) {
      if (typeof parsed[key] === 'boolean') out[key] = parsed[key];
    }
    return out;
  } catch {
    return {};
  }
}

export function isFeatureEnabled(flag: FeatureFlagKey): boolean {
  const envKey = `FEATURE_${flag.toUpperCase()}`;
  const fromEnv = parseBool(process.env[envKey]);
  if (fromEnv !== undefined) return fromEnv;
  const fromJson = fromJsonEnv()[flag];
  if (fromJson !== undefined) return fromJson;
  return DEFAULTS[flag];
}

export function getAllFeatureFlags(): Record<FeatureFlagKey, boolean> {
  const out = {} as Record<FeatureFlagKey, boolean>;
  for (const key of FEATURE_FLAG_KEYS) {
    out[key] = isFeatureEnabled(key);
  }
  return out;
}

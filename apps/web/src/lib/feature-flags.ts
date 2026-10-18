/**
 * Feature flags — unfinished work stays behind a flag (blueprint §1).
 * Default off in production until the surface works end-to-end.
 */
export const featureFlags = {
  /** Live broadcast UI. Off until WebRTC viewer is real. */
  live: false,
  /** Product roadmap link for end users. Internal only. */
  roadmap: false,
} as const;
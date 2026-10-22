/** Invite links: zynon.in/signup?ref=<username>. */
const KEY = "zynon.inviteRef";

export function inviteUrl(username: string, origin = typeof window !== "undefined" ? window.location.origin : "https://www.zynon.in") {
  return `${origin}/signup?ref=${encodeURIComponent(username)}`;
}

/** Remember ?ref= from the landing URL until sign-up completes. */
export function captureInviteRef(search: string) {
  try {
    const ref = new URLSearchParams(search).get("ref")?.replace(/^@/, "").trim();
    if (ref && /^[a-zA-Z0-9._]{1,30}$/.test(ref)) localStorage.setItem(KEY, ref);
  } catch {
    /* ignore */
  }
}

export function takeInviteRef(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}

/** Detect an active `@query` at the caret for mention autocomplete. */
export function getActiveMention(
  text: string,
  caret: number,
): { start: number; query: string } | null {
  const before = text.slice(0, Math.max(0, caret));
  const match = before.match(/(^|[\s([{])@([a-zA-Z0-9._]{0,30})$/);
  if (!match) return null;
  const query = match[2] ?? "";
  const start = before.length - query.length - 1;
  return { start, query };
}

/** Replace the active `@query` with `@username ` and return new text + caret. */
export function insertMention(
  text: string,
  caret: number,
  username: string,
): { text: string; caret: number } | null {
  const active = getActiveMention(text, caret);
  if (!active) return null;
  const handle = username.replace(/^@/, "").trim();
  if (!handle) return null;
  const before = text.slice(0, active.start);
  const after = text.slice(caret);
  const inserted = `@${handle} `;
  const next = `${before}${inserted}${after}`;
  return { text: next, caret: before.length + inserted.length };
}

const MENTION_OR_TAG =
  /(@[a-zA-Z0-9._]{1,30})|(#[\p{L}\p{N}_]{1,50})/gu;

export type CaptionToken =
  | { type: "text"; value: string }
  | { type: "mention"; value: string; username: string }
  | { type: "hashtag"; value: string; tag: string };

/** Split caption into text / @mention / #hashtag tokens for rich rendering. */
export function tokenizeCaption(caption: string): CaptionToken[] {
  const tokens: CaptionToken[] = [];
  let last = 0;
  for (const match of caption.matchAll(MENTION_OR_TAG)) {
    const idx = match.index ?? 0;
    if (idx > last) {
      tokens.push({ type: "text", value: caption.slice(last, idx) });
    }
    const raw = match[0];
    if (raw.startsWith("@")) {
      tokens.push({
        type: "mention",
        value: raw,
        username: raw.slice(1),
      });
    } else {
      tokens.push({
        type: "hashtag",
        value: raw,
        tag: raw.slice(1),
      });
    }
    last = idx + raw.length;
  }
  if (last < caption.length) {
    tokens.push({ type: "text", value: caption.slice(last) });
  }
  return tokens;
}

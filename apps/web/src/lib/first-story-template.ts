/**
 * Renders a "first story" card (1080×1920) on a canvas so a new user can
 * post something on day one without hunting for a photo. Returns a PNG
 * File that drops straight into the story composer.
 */
export const FIRST_STORY_THEMES = [
  { id: "sunset", label: "Sunset", stops: ["#ff3b5c", "#ff8a3d", "#ffd36e"], ink: "#ffffff" },
  { id: "ocean", label: "Ocean", stops: ["#2b5cff", "#16b5c9", "#7ef0c5"], ink: "#ffffff" },
  { id: "paper", label: "Paper", stops: ["#f6f1e7", "#efe6d6", "#e6dccb"], ink: "#1d1b18" },
  { id: "night", label: "Night", stops: ["#0d0d14", "#271a46", "#4b1e5c"], ink: "#ffffff" },
] as const;
export type FirstStoryTheme = (typeof FIRST_STORY_THEMES)[number]["id"];

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderFirstStory(opts: {
  username: string;
  name?: string | null;
  interests?: string[];
  theme?: FirstStoryTheme;
}): Promise<File> {
  const W = 1080;
  const H = 1920;
  const theme = FIRST_STORY_THEMES.find((t) => t.id === opts.theme) ?? FIRST_STORY_THEMES[0];
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  theme.stops.forEach((s, i) => g.addColorStop(i / (theme.stops.length - 1), s));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // soft orbs
  for (const [x, y, r, a] of [
    [180, 360, 340, 0.18],
    [920, 1500, 420, 0.14],
    [860, 520, 180, 0.12],
  ] as const) {
    const o = ctx.createRadialGradient(x, y, 0, x, y, r);
    o.addColorStop(0, `rgba(255,255,255,${a})`);
    o.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = o;
    ctx.fillRect(0, 0, W, H);
  }
  try {
    await document.fonts?.ready;
  } catch {
    /* ignore */
  }
  ctx.fillStyle = theme.ink;
  ctx.textAlign = "center";
  ctx.font = "600 64px Inter, system-ui, sans-serif";
  ctx.globalAlpha = 0.85;
  ctx.fillText("new here 👋", W / 2, 640);
  ctx.globalAlpha = 1;
  ctx.font = "800 132px Geist, Inter, system-ui, sans-serif";
  const hello = wrap(ctx, `Hi, I’m ${opts.name?.trim() || `@${opts.username}`}`, W - 160);
  hello.forEach((l, i) => ctx.fillText(l, W / 2, 820 + i * 150));
  const after = 820 + hello.length * 150 + 40;
  const tags = (opts.interests ?? []).slice(0, 4);
  if (tags.length) {
    ctx.font = "600 54px Inter, system-ui, sans-serif";
    ctx.globalAlpha = 0.9;
    ctx.fillText("into", W / 2, after + 30);
    ctx.globalAlpha = 1;
    ctx.font = "700 60px Inter, system-ui, sans-serif";
    wrap(ctx, tags.join(" · "), W - 200).forEach((l, i) => ctx.fillText(l, W / 2, after + 120 + i * 78));
  }
  ctx.font = "600 52px Inter, system-ui, sans-serif";
  ctx.globalAlpha = 0.85;
  ctx.fillText("say hi → @" + opts.username, W / 2, H - 260);
  ctx.globalAlpha = 1;
  const blob = await new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not render"))), "image/png"),
  );
  return new File([blob], "first-story.png", { type: "image/png" });
}

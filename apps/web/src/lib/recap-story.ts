/** Renders a 1080×1920 "my week on Zynon" card for sharing the weekly recap as a story. */
export async function renderRecapStory(stats: { label: string; value: number; delta?: string | null }[]): Promise<File> {
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#14121c");
  g.addColorStop(0.55, "#2a1630");
  g.addColorStop(1, "#ff3b5c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  try {
    await document.fonts?.ready;
  } catch {
    /* ignore */
  }
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.globalAlpha = 0.75;
  ctx.font = "600 52px Inter, system-ui, sans-serif";
  ctx.fillText("my week on zynon", 110, 420);
  ctx.globalAlpha = 1;
  ctx.font = "800 120px Geist, Inter, system-ui, sans-serif";
  ctx.fillText("7 days,", 110, 560);
  ctx.fillText("in numbers", 110, 690);
  let y = 900;
  for (const s of stats.slice(0, 3)) {
    // card
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    const x = 110;
    const w = W - 220;
    const h = 220;
    const r = 48;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.75;
    ctx.font = "600 44px Inter, system-ui, sans-serif";
    ctx.fillText(s.label, x + 56, y + 80);
    ctx.globalAlpha = 1;
    ctx.font = "800 96px Geist, Inter, system-ui, sans-serif";
    const v = s.value.toLocaleString();
    ctx.fillText(v, x + 56, y + 180);
    if (s.delta) {
      const vw = ctx.measureText(v).width;
      ctx.font = "700 48px Inter, system-ui, sans-serif";
      ctx.fillStyle = s.delta.startsWith("-") ? "rgba(255,255,255,0.6)" : "#7ef0c5";
      ctx.fillText(s.delta, x + 56 + vw + 28, y + 176);
      ctx.fillStyle = "#ffffff";
    }
    y += h + 48;
  }
  const blob = await new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not render"))), "image/png"),
  );
  return new File([blob], "weekly-recap.png", { type: "image/png" });
}

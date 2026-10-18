/** Quick CI helper: white on --z-accent must be ≥ 4.5:1 */

function luminance(hex) {
  const n = hex.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  const lin = [r, g, b].map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a, b) {
  const L1 = luminance(a);
  const L2 = luminance(b);
  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

const accent = "#1d4ed8";
const white = "#ffffff";
const ratio = contrast(white, accent);
if (ratio < 4.5) {
  console.error(`FAIL: white on ${accent} is ${ratio.toFixed(2)}:1 (need ≥ 4.5)`);
  process.exit(1);
}
console.log(`OK: white on ${accent} is ${ratio.toFixed(2)}:1`);

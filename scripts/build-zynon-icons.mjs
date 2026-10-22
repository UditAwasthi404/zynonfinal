import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const sharp = require(
  path.join(
    root,
    "node_modules",
    ".pnpm",
    "sharp@0.35.5_@types+node@20.19.43",
    "node_modules",
    "sharp",
  ),
);

const pack = path.join(root, "apps", "zynon-logo", "assets");
const webPublic = path.join(root, "apps", "web", "public");
const webApp = path.join(root, "apps", "web", "src", "app");
const mobile = path.join(root, "apps", "mobile", "assets");

const BACKGROUND = "#111016";
// Rounded tile inside the 1024px master artwork.
const TILE = { left: 191, top: 191, width: 642, height: 642 };
const TILE_RADIUS = 0.22;

const fromPack = (name) => path.join(pack, name);

function copy(name, dest) {
  fs.copyFileSync(fromPack(name), dest);
}

/** The logo tile cropped out of the master, with transparent rounded corners. */
async function tile(size) {
  const r = Math.round(size * TILE_RADIUS);
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`,
  );
  return sharp(fromPack("zynon-logo-master.png"))
    .extract(TILE)
    .resize(size, size)
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** ICO container with embedded PNG frames. */
function ico(frames) {
  const header = Buffer.alloc(6 + frames.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = header.length;
  frames.forEach(({ size, data }, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...frames.map((f) => f.data)]);
}

async function main() {
  if (!fs.existsSync(fromPack("zynon-logo-master.png"))) {
    throw new Error(`Missing logo pack: ${pack}`);
  }

  // Mobile (Expo)
  copy("icon.png", path.join(mobile, "icon.png"));
  copy("adaptive-icon.png", path.join(mobile, "adaptive-icon.png"));
  copy("splash-icon.png", path.join(mobile, "splash-icon.png"));
  copy("favicon.png", path.join(mobile, "favicon.png"));
  fs.writeFileSync(path.join(mobile, "zynon-mark.png"), await tile(256));

  // Web (Next.js)
  copy("icon.png", path.join(webPublic, "icon.png"));
  copy("android-xxxhdpi-192.png", path.join(webPublic, "icon-192.png"));
  await sharp(fromPack("icon.png")).resize(512, 512).png().toFile(path.join(webPublic, "icon-512.png"));
  await sharp(fromPack("icon.png")).resize(512, 512).png().toFile(path.join(webPublic, "zynon-icon.png"));
  await sharp(fromPack("ios-180.png"))
    .flatten({ background: BACKGROUND })
    .png()
    .toFile(path.join(webPublic, "apple-touch-icon.png"));
  fs.writeFileSync(path.join(webPublic, "zynon-mark.png"), await tile(256));

  const frames = await Promise.all(
    [16, 32, 48].map(async (size) => ({ size, data: await tile(size) })),
  );
  fs.writeFileSync(path.join(webApp, "favicon.ico"), ico(frames));

  console.log("Zynon icons written from apps/zynon-logo.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

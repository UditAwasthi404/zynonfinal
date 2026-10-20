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

const genJpg = path.join(
  process.env.USERPROFILE || "",
  ".cursor",
  "projects",
  "D-CODE-ZynonFinal",
  "assets",
  "zynon-icon.jpg",
);
const svgMark = path.join(root, "apps", "web", "public", "zynon-mark.svg");
const webPublic = path.join(root, "apps", "web", "public");
const webApp = path.join(root, "apps", "web", "src", "app");
const mobile = path.join(root, "apps", "mobile", "assets");

async function main() {
  if (!fs.existsSync(genJpg)) {
    throw new Error(`Missing generated icon: ${genJpg}`);
  }

  await sharp(genJpg).resize(1024, 1024, { fit: "cover" }).png().toFile(path.join(mobile, "icon.png"));
  await sharp(genJpg).resize(1024, 1024, { fit: "cover" }).png().toFile(path.join(webPublic, "icon.png"));
  await sharp(genJpg).resize(512, 512, { fit: "cover" }).png().toFile(path.join(webPublic, "zynon-icon.png"));
  await sharp(genJpg).resize(48, 48, { fit: "cover" }).png().toFile(path.join(mobile, "favicon.png"));
  await sharp(genJpg).resize(32, 32, { fit: "cover" }).png().toFile(path.join(webApp, "favicon.ico"));
  await sharp(genJpg).resize(180, 180, { fit: "cover" }).png().toFile(path.join(webPublic, "apple-touch-icon.png"));
  await sharp(genJpg).resize(192, 192, { fit: "cover" }).png().toFile(path.join(webPublic, "icon-192.png"));
  await sharp(genJpg).resize(512, 512, { fit: "cover" }).png().toFile(path.join(webPublic, "icon-512.png"));

  await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#0A0A0A" },
  })
    .png()
    .toFile(path.join(mobile, "android-icon-background.png"));

  const whiteMarkSvg = fs.readFileSync(svgMark, "utf8").replace(/currentColor/g, "#F2F2F2");
  const whiteMark = await sharp(Buffer.from(whiteMarkSvg)).resize(560, 560).ensureAlpha().toBuffer();

  await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: whiteMark, gravity: "centre" }])
    .png()
    .toFile(path.join(mobile, "android-icon-foreground.png"));

  await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: whiteMark, gravity: "centre" }])
    .png()
    .toFile(path.join(mobile, "android-icon-monochrome.png"));

  const splashMark = await sharp(Buffer.from(whiteMarkSvg)).resize(280, 280).ensureAlpha().toBuffer();
  await sharp({
    create: { width: 1284, height: 2778, channels: 3, background: "#0A0A0A" },
  })
    .composite([{ input: splashMark, gravity: "centre" }])
    .png()
    .toFile(path.join(mobile, "splash-icon.png"));

  console.log("Zynon glyph icons written.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

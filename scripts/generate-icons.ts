/** Generuje ikony PWA z wektorowego znaku SERIA (npm run icons). */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const OUT = path.join(process.cwd(), "public", "icons");
const BG = "#0e1012";
const LIME = "#c8f25a";

/** Znak: pierścień + kropka. `pad` – margines (maskable wymaga strefy bezpiecznej ~80%). */
function svg(size: number, pad: number, rounded: boolean) {
  const c = size / 2;
  const inner = size * (1 - 2 * pad);
  const ringR = inner * 0.39;
  const stroke = inner * 0.094;
  const dotR = inner * 0.14;
  const r = rounded ? size * 0.22 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${BG}"/>
  <circle cx="${c}" cy="${c}" r="${ringR}" fill="none" stroke="${LIME}" stroke-width="${stroke}"/>
  <circle cx="${c}" cy="${c}" r="${dotR}" fill="${LIME}"/>
</svg>`;
}

async function png(name: string, size: number, pad: number, rounded = false) {
  await sharp(Buffer.from(svg(size, pad, rounded)))
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT, name));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  await writeFile(path.join(OUT, "icon.svg"), svg(512, 0.1, true));
  await png("favicon-32.png", 32, 0.04, true);
  await png("apple-touch-icon.png", 180, 0.14);
  await png("icon-192.png", 192, 0.1, true);
  await png("icon-512.png", 512, 0.1, true);
  await png("maskable-512.png", 512, 0.2);
  console.log("Ikony zapisane w public/icons");
}

void main();

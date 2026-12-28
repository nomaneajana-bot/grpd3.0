// Redraws the icons and the link picture from src/art.ts:
//   npx tsx scripts/pictures.ts
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

import { scene } from "../src/art";

const font = readFileSync("assets/fonts/Archivo-Logo.ttf").toString("base64");
const page = (body: string, bg: string) =>
  `<style>@font-face{font-family:L;src:url(data:font/ttf;base64,${font})}*{margin:0}body{background:${bg};overflow:hidden;font-family:L;color:#fff}svg{position:absolute;inset:0;width:100vw;height:100vh}.r2{opacity:0}</style>${body}`;

async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const shot = async (path: string, w: number, h: number, html: string, bg = "#e6194f", clear = false) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(page(html, clear ? "transparent" : bg));
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path, omitBackground: clear });
    await p.close();
  };
  // The "g" of the logo over the sun and the sea.
  const mark = (k = 1) =>
    `<svg viewBox="0 0 100 100"><g transform="translate(50 50) scale(${k}) translate(-50 -50)"><circle cx="50" cy="50" r="36" fill="#ffdd33"/><text x="49" y="66" font-family="L" font-size="62" text-anchor="middle" fill="#062b3a">g</text></g></svg>`;
  await shot("assets/images/icon.png", 1024, 1024, mark(1.1));
  await shot("assets/images/favicon.png", 96, 96, mark(1.25));
  await shot("public/icone.png", 180, 180, mark(1.1));
  await shot("assets/images/splash-icon.png", 1024, 1024, mark(), "", true);
  await shot("assets/images/android-icon-foreground.png", 1024, 1024, mark(0.8), "", true);
  await shot("assets/images/android-icon-background.png", 1024, 1024, "");
  await shot(
    "public/partage.png",
    1200,
    630,
    scene("corniche", 210, 4) +
      `<div style="position:absolute;left:408px;top:52px;font-size:120px;letter-spacing:-.05em">grpd</div>`,
  );
  await b.close();
}
void main();

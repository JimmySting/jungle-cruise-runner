/* global Buffer, URL, console, window, document, Image */
// PROTOTYPE. Saves each specimen at 1x and 4x, plus HUD widths, so the
// shortlist can be reviewed on GitHub without running anything.
// With `pnpm dev` running: node prototypes/font-shortlist/render.js
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PAGE = 'http://localhost:8080/jungle-cruise-runner/prototypes/font-shortlist.PROTOTYPE.html';
const OUT = new URL('./renders/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(PAGE);
await page.waitForSelector('body[data-ready="true"]');
const results = await page.evaluate(() => window.specimenResults);

for (const [key, r] of Object.entries(results)) {
  const png = Buffer.from(r.png.split(',')[1], 'base64');
  writeFileSync(new URL(`${key}-1x.png`, OUT), png);
  // 4x: nearest-neighbour upscale done by the browser on a canvas.
  const big = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width * 4;
    c.height = img.height * 4;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }, r.png);
  writeFileSync(new URL(`${key}-4x.png`, OUT), Buffer.from(big.split(',')[1], 'base64'));
}

const widths = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, r.hudWidths]));
writeFileSync(new URL('hud-widths.json', OUT), JSON.stringify(widths, null, 2) + '\n');
console.log(widths);
await browser.close();

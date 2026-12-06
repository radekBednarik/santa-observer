// Render apps/web/public/favicon.svg to the 180 x 180 apple-touch-icon.png (specs/008 R4).
// iOS shows touch icons on an opaque square, so the hat sits on the app's dark green.
// Usage (from the repo root): node scripts/render-touch-icon.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const publicDir = fileURLToPath(new URL('../apps/web/public/', import.meta.url));
const svg = readFileSync(`${publicDir}favicon.svg`, 'utf8');
const SIZE = 180;
const BACKGROUND = '#0f3d2e';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  await page.setContent(
    `<html><body style="margin:0;background:${BACKGROUND};display:grid;place-items:center;` +
      `width:${SIZE}px;height:${SIZE}px">` +
      `<div style="width:${SIZE * 0.8}px;height:${SIZE * 0.8}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>` +
      `</body></html>`,
  );
  await page.screenshot({ path: `${publicDir}apple-touch-icon.png`, omitBackground: false });
} finally {
  await browser.close();
}

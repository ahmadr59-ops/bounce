import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = 'C:\\Users\\Predator\\.gemini\\antigravity\\brain\\47ee9523-a77d-42be-b6f4-8b8ac49089d2';
const port = 4183;
const url = `http://127.0.0.1:${port}/`;

async function waitForServer(targetUrl, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(targetUrl);
      if (resp.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms`);
}

async function run() {
  fs.mkdirSync(outDir, { recursive: true });
  const server = spawn('npm.cmd', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: rootDir,
    shell: true,
    stdio: 'pipe',
  });

  try {
    await waitForServer(url);
    const browser = await chromium.launch({ headless: true });

    try {
      // 1. Mobile (390x844 @2x) Menu + Rule Plaque + Live Drag Preview + Club 5 Cosmetics
      const mobileCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      const page = await mobileCtx.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);

      await page.screenshot({ path: path.join(outDir, 'phase1-mobile-menu.png') });

      // Launch Shift 1 -> captures Wordless Vector Rule Plaque
      await page.click('[data-action="play-career"]');
      await page.waitForTimeout(260);
      await page.screenshot({ path: path.join(outDir, 'phase1-mobile-rule-plaque.png') });

      // Dismiss rule plaque after 450ms -> start dragging Guest 0 right to show reactive conduit + stamp + gate glow
      await page.waitForTimeout(350);
      const box = await page.locator('.game-canvas').boundingBox();
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(160);

      const cx = box.x + box.width * 0.5;
      const cy = box.y + box.height * 0.65;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 88, cy, { steps: 6 });
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(outDir, 'phase1-mobile-gameplay-drag.png') });
      await page.mouse.up();
      await mobileCtx.close();

      // 2. Club 5 (cyber-cellar) + Gilded Chain Rope + Gold Stamp (390x844 @2x)
      const club5Ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      await club5Ctx.addInitScript(() => {
        if (!localStorage.getItem('bounce_save_v1') && !localStorage.getItem('bounce_save')) {
          localStorage.setItem(
            'bounce_save',
            JSON.stringify({
              unlockedShift: 60,
              tips: 5000,
              cosmetics: {
                unlockedIds: [
                  'rope_velvet',
                  'stamp_classic',
                  'trail_spark',
                  'theme_neon_alley',
                  'theme_high_contrast',
                  'rope_gold',
                  'stamp_gold',
                  'trail_laser',
                ],
                equippedRopeId: 'rope_gold',
                equippedStampId: 'stamp_gold',
                equippedTrailId: 'trail_laser',
                equippedThemeId: 'theme_neon_alley',
              },
            }),
          );
        }
      });
      const c5Page = await club5Ctx.newPage();
      await c5Page.goto(url, { waitUntil: 'networkidle' });
      await c5Page.click('[data-action="open-clubs"]');
      await c5Page.click('[data-select-club="5"]');
      await c5Page.click('[data-launch-shift="48"]');
      await c5Page.waitForTimeout(600);
      const box5 = await c5Page.locator('.game-canvas').boundingBox();
      await c5Page.mouse.click(box5.x + box5.width * 0.5, box5.y + box5.height * 0.55);
      await c5Page.waitForTimeout(180);
      const cx5 = box5.x + box5.width * 0.5;
      const cy5 = box5.y + box5.height * 0.65;
      await c5Page.mouse.move(cx5, cy5);
      await c5Page.mouse.down();
      await c5Page.mouse.move(cx5 - 88, cy5, { steps: 6 });
      await c5Page.waitForTimeout(120);
      await c5Page.screenshot({ path: path.join(outDir, 'phase1-club5-cosmetics.png') });
      await c5Page.mouse.up();
      await club5Ctx.close();

      // 2. Desktop (1440x900) Gameplay View
      const desktopCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const dPage = await desktopCtx.newPage();
      await dPage.goto(url, { waitUntil: 'networkidle' });
      await dPage.click('[data-action="play-career"]');
      await dPage.waitForTimeout(600);
      const dBox = await dPage.locator('.game-canvas').boundingBox();
      await dPage.mouse.click(dBox.x + dBox.width * 0.5, dBox.y + dBox.height * 0.55);
      await dPage.waitForTimeout(180);
      await dPage.screenshot({ path: path.join(outDir, 'phase1-desktop-gameplay.png') });
      await desktopCtx.close();

      console.log('Captured all 5 Phase 1 visual verification screenshots.');
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

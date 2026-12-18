import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = 'C:\\Users\\Predator\\.gemini\\antigravity\\brain\\47ee9523-a77d-42be-b6f4-8b8ac49089d2';
const port = 4184;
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

function killServerTree(proc) {
  if (!proc?.pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    // Ignore already exited
  }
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
      const mobileCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      const page = await mobileCtx.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });

      // Start Shift 1 and dismiss rule plaque
      await page.click('[data-action="play-career"]');
      await page.waitForTimeout(550);
      const box = await page.locator('.game-canvas').boundingBox();
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(120);

      const cx = box.x + box.width * 0.5;
      const cy = box.y + box.height * 0.65;

      // 1. Mobile Active Drag Tension + Tether + Camera Lead + Diegetic Heart Lamps
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 92, cy, { steps: 6 });
      await page.waitForTimeout(90);
      await page.screenshot({ path: path.join(outDir, 'phase2-mobile-drag-tension.png') });

      // 2. Release Right to capture Vortex Attract + Shockwave + Popup
      await page.mouse.up();
      await page.waitForTimeout(65);
      await page.screenshot({ path: path.join(outDir, 'phase2-mobile-admit-vortex.png') });

      // Sort 3 more cleanly to activate 2x Fever Orbiting Arcs on Stage Plinth (Shift 1: 1=L, 2=R, 3=L)
      await page.waitForTimeout(120);
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(100);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(100);
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(100);

      // 3. Sort wrong to capture Mistake Shatter Shards + Dual Shockwaves + Cracked Diegetic Heart Lamp
      // Guest 4 is CLEAN (expects RIGHT) -> press LEFT deliberately
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(95);
      await page.screenshot({ path: path.join(outDir, 'phase2-mobile-mistake-shockwave.png') });

      // Wait out flashback, build back 4 combo for 2x Fever? No, continue cleanly or wait patience down on Guest 5
      await page.waitForTimeout(1000);
      // Sort Guest 5..7 wait until patience drops < 25% for Low-Patience Danger Vignette
      await page.waitForTimeout(3600);
      await page.screenshot({ path: path.join(outDir, 'phase2-mobile-fever-danger.png') });
      await mobileCtx.close();

      // 4. Desktop (1440x900) Mid-Action Shockwave & Confetti/Vortex
      const desktopCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const dPage = await desktopCtx.newPage();
      await dPage.goto(url, { waitUntil: 'networkidle' });
      await dPage.click('[data-action="play-career"]');
      await dPage.waitForTimeout(550);
      const dBox = await dPage.locator('.game-canvas').boundingBox();
      await dPage.mouse.click(dBox.x + dBox.width * 0.5, dBox.y + dBox.height * 0.55);
      await dPage.waitForTimeout(120);
      await dPage.keyboard.press('ArrowRight');
      await dPage.waitForTimeout(75);
      await dPage.screenshot({ path: path.join(outDir, 'phase2-desktop-action.png') });
      await desktopCtx.close();

      console.log('Captured all 5 Phase 2 action screenshots.');
    } finally {
      await browser.close();
    }
  } finally {
    killServerTree(server);
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

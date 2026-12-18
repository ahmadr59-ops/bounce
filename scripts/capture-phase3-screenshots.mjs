import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = 'C:\\Users\\Predator\\.gemini\\antigravity\\brain\\47ee9523-a77d-42be-b6f4-8b8ac49089d2';
const port = 4185;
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
    // ignore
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
      const errors = [];
      const mobileCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      const page = await mobileCtx.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });

      await page.goto(url, { waitUntil: 'networkidle' });

      // 1. Mobile Audio & Music Settings modal
      await page.click('[data-action="open-settings"]');
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, 'phase3-mobile-audio-settings.png') });
      await page.click('[data-screen="settings"] [data-action="close-modal"]');

      // 2. Launch Shift 1, unlock Web Audio, sort 4 guests to enter Fever 2x with live ambient + groove
      await page.click('[data-action="play-career"]');
      await page.waitForTimeout(550);
      const box = await page.locator('.game-canvas').boundingBox();
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(140);

      for (const dir of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
        await page.keyboard.press(dir);
        await page.waitForTimeout(110);
      }
      await page.waitForTimeout(90);
      await page.screenshot({ path: path.join(outDir, 'phase3-mobile-vip-fever-gameplay.png') });
      await mobileCtx.close();

      // 3. Desktop live gameplay screenshot
      const dCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const dPage = await dCtx.newPage();
      dPage.on('pageerror', (e) => errors.push(e.message));
      await dPage.goto(url, { waitUntil: 'networkidle' });
      await dPage.click('[data-action="play-career"]');
      await dPage.waitForTimeout(550);
      const dBox = await dPage.locator('.game-canvas').boundingBox();
      await dPage.mouse.click(dBox.x + dBox.width * 0.5, dBox.y + dBox.height * 0.55);
      await dPage.waitForTimeout(120);
      await dPage.keyboard.press('ArrowRight');
      await dPage.waitForTimeout(90);
      await dPage.screenshot({ path: path.join(outDir, 'phase3-desktop-gameplay.png') });
      await dCtx.close();

      if (errors.length > 0) {
        throw new Error(`Console/page errors detected during Phase 3 verification: ${errors.join('; ')}`);
      }
      console.log('Captured all 3 Phase 3 screenshots with 0 audio/runtime errors.');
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

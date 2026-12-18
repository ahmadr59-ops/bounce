import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = 'C:\\Users\\Predator\\.gemini\\antigravity\\brain\\47ee9523-a77d-42be-b6f4-8b8ac49089d2';
const port = 4186;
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
    // Ignore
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

      // 1. Mobile (390x844 @2x) Performance Stress Benchmark + Bilingual Visual Audit
      const mobileCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      await mobileCtx.addInitScript(() => {
        const samples = [];
        const intervals = [];
        let lastFrameTs = 0;
        let activeBurstUntil = 0;
        const origRaf = window.requestAnimationFrame.bind(window);

        window.requestAnimationFrame = (cb) =>
          origRaf((ts) => {
            if (lastFrameTs > 0 && ts < activeBurstUntil) {
              intervals.push(ts - lastFrameTs);
            }
            lastFrameTs = ts;
            const t0 = performance.now();
            cb(ts);
            const dt = performance.now() - t0;
            if (ts < activeBurstUntil) {
              samples.push(dt);
            }
          });

        window.__startPerfBench = (durationMs) => {
          samples.length = 0;
          intervals.length = 0;
          lastFrameTs = 0;
          activeBurstUntil = performance.now() + durationMs;
        };

        window.__readPerfBench = () => {
          const sortedSamples = [...samples].sort((a, b) => a - b);
          const avgRenderMs =
            samples.length > 0 ? samples.reduce((a, b) => a + b, 0) / samples.length : 0;
          const p95RenderMs =
            sortedSamples.length > 0
              ? sortedSamples[Math.min(sortedSamples.length - 1, Math.floor(sortedSamples.length * 0.95))]
              : 0;
          const avgIntervalMs =
            intervals.length > 0 ? intervals.reduce((a, b) => a + b, 0) / intervals.length : 16.67;
          return {
            frameCount: samples.length,
            fps: Number((1000 / Math.max(1, avgIntervalMs)).toFixed(1)),
            avgRenderMs: Number(avgRenderMs.toFixed(2)),
            p95RenderMs: Number(p95RenderMs.toFixed(2)),
          };
        };
      });

      const page = await mobileCtx.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('ERR_FAILED') && !m.text().includes('fonts.')) {
          errors.push(m.text());
        }
      });

      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(450);

      // (2) English Mobile Main Menu
      await page.screenshot({ path: path.join(outDir, 'phase4-en-mobile-menu.png') });

      // Clear Shift 1 in English -> (7) English Mobile Result
      await page.click('[data-action="play-career"]');
      await page.waitForTimeout(550);
      const box = await page.locator('.game-canvas').boundingBox();
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(100);
      for (const dir of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
        await page.keyboard.press(dir);
        await page.waitForTimeout(90);
      }
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, 'phase4-en-mobile-result.png') });

      // Switch to Persian (fa RTL) -> (5) Settings & (1) Main Menu
      await page.click('[data-screen="result"] [data-action="menu"]');
      await page.click('[data-action="open-settings"]');
      await page.click('[data-lang-select="fa"]');
      await page.waitForTimeout(220);
      await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-settings.png') });
      await page.click('[data-screen="settings"] [data-action="close-modal"]');
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-menu.png') });

      // (8) Persian Mobile Locker (Achievements & Cosmetics)
      await page.click('[data-action="open-locker"]');
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-locker.png') });
      await page.click('[data-screen="locker"] [data-action="close-modal"]');

      // (4) Persian Mobile Tonight's Guestlist (Daily)
      await page.click('[data-action="play-daily"]');
      await page.waitForTimeout(550);
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-daily.png') });
      await page.click('[data-btn-pause]');
      await page.click('[data-screen="pause"] [data-action="menu"]');

      // Launch Shift 1 in Persian -> Heavy Stress Benchmark + (3) Gameplay + (6) Result
      await page.click('[data-action="open-clubs"]');
      await page.click('[data-launch-shift="0"]');
      await page.waitForTimeout(550);
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
      await page.waitForTimeout(100);

      await page.evaluate(() => window.__startPerfBench(2400));
      for (let cycle = 0; cycle < 3; cycle++) {
        for (const dir of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
          await page.keyboard.press(dir);
          await page.waitForTimeout(130);
        }
        if (cycle === 0) {
          await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-gameplay.png') });
        }
        if (cycle < 2) {
          await page.keyboard.press('r');
          await page.waitForTimeout(520);
          await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
          await page.waitForTimeout(80);
        }
      }
      const perf = await page.evaluate(() => window.__readPerfBench());

      // Complete Shift 1 in Persian -> (6) Persian Result
      for (const dir of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
        await page.keyboard.press(dir);
        await page.waitForTimeout(90);
      }
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, 'phase4-fa-mobile-result.png') });
      await mobileCtx.close();

      // 2. Desktop (1440x900) Bilingual Views
      const dCtxFa = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const dPageFa = await dCtxFa.newPage();
      await dPageFa.addInitScript(() => {
        localStorage.setItem('bounce_save', JSON.stringify({ language: 'fa', unlockedShift: 12, tips: 1450 }));
      });
      await dPageFa.goto(url, { waitUntil: 'domcontentloaded' });
      await dPageFa.waitForTimeout(350);
      await dPageFa.screenshot({ path: path.join(outDir, 'phase4-fa-desktop-menu.png') });
      await dCtxFa.close();

      const dCtxEn = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const dPageEn = await dCtxEn.newPage();
      await dPageEn.goto(url, { waitUntil: 'domcontentloaded' });
      await dPageEn.click('[data-action="play-career"]');
      await dPageEn.waitForTimeout(550);
      const dBox = await dPageEn.locator('.game-canvas').boundingBox();
      await dPageEn.mouse.click(dBox.x + dBox.width * 0.5, dBox.y + dBox.height * 0.55);
      await dPageEn.waitForTimeout(120);
      await dPageEn.keyboard.press('ArrowRight');
      await dPageEn.waitForTimeout(80);
      await dPageEn.screenshot({ path: path.join(outDir, 'phase4-en-desktop-gameplay.png') });
      await dCtxEn.close();

      if (errors.length > 0) {
        throw new Error(`Console/page errors detected: ${errors.join('; ')}`);
      }
      console.log('PHASE4_PERF_METRICS:' + JSON.stringify(perf));
      console.log('Captured all 10 bilingual Phase 4 screenshots with 0 runtime errors.');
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

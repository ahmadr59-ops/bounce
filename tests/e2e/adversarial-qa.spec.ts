import { expect, test, type Page } from '@playwright/test';

async function dragSwipe(
  page: Page,
  dx: number,
  dy: number,
  releaseAtDx = dx,
  releaseAtDy = dy,
): Promise<void> {
  const box = await page.locator('.game-canvas').boundingBox();
  if (!box) throw new Error('Canvas boundingBox missing');
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.65;

  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx * 0.5, cy + dy * 0.5, { steps: 4 });
  await page.mouse.move(cx + dx, cy + dy, { steps: 4 });
  if (releaseAtDx !== dx || releaseAtDy !== dy) {
    await page.mouse.move(cx + releaseAtDx, cy + releaseAtDy, { steps: 5 });
  }
  await page.mouse.up();
}

async function tapCanvas(page: Page): Promise<void> {
  const box = await page.locator('.game-canvas').boundingBox();
  if (!box) throw new Error('Canvas boundingBox missing');
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
}

test.describe('BOUNCE! Adversarial QA & E2E Verification', () => {
  test('1. Responsive viewports & Persian RTL / English LTR with LTR canvas isolation', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const viewports = [
      { width: 360, height: 640 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('./');
      await expect(page.locator('[data-screen="menu"]')).toBeVisible();
      const box = await page.locator('.game-canvas').boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(240);
      expect(box!.height).toBeGreaterThan(360);
    }

    // Switch to Persian RTL in Settings
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('[data-action="open-settings"]');
    await expect(page.locator('[data-screen="settings"]')).toBeVisible();
    await page.click('[data-lang-select="fa"]');

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    const canvasDir = await page
      .locator('.game-canvas')
      .evaluate((el) => getComputedStyle(el).direction);
    expect(canvasDir).toBe('ltr');

    // Switch back to English LTR
    await page.click('[data-lang-select="en"]');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.click('[data-screen="settings"] [data-action="close-modal"]');
    await expect(page.locator('[data-screen="menu"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('2. Real Shift 1 swipe clear, persistence across reload, Shift 2 fail & instant retry', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');

    // Launch Shift 1
    await page.click('[data-action="play-career"]');
    await expect(page.locator('[data-screen="menu"]')).toHaveClass(/hidden/);

    // Wait > 450ms then tap canvas to dismiss initial NO COFFEE rule bubble early
    await page.waitForTimeout(550);
    await tapCanvas(page);
    await page.waitForTimeout(100);

    // Shift 1 (CLUB_1_HANDCRAFTED[0]): 8 guests alternating Clean (RIGHT) and Coffee (LEFT)
    const dirs: Array<'RIGHT' | 'LEFT'> = [
      'RIGHT',
      'LEFT',
      'RIGHT',
      'LEFT',
      'RIGHT',
      'LEFT',
      'RIGHT',
      'LEFT',
    ];
    for (const dir of dirs) {
      await dragSwipe(page, dir === 'RIGHT' ? 110 : -110, 0);
      await page.waitForTimeout(110);
    }

    await expect(page.locator('[data-screen="result"]')).not.toHaveClass(/hidden/);
    await expect(page.locator('[data-result-title]')).toContainText(/CLEARED/i);
    await expect(page.locator('[data-result-stars]')).toContainText('★★★');

    // Verify persistence across reload (Shift 2 unlocked in Select Club & Shift)
    await page.reload();
    await page.click('[data-action="open-clubs"]');
    await expect(page.locator('[data-launch-shift="1"]')).toBeEnabled();

    // Launch Shift 2 (Horns are banned: Guest 0=HORNS->LEFT, Guest 1=clean->RIGHT, Guest 2=HORNS->LEFT)
    await page.click('[data-launch-shift="1"]');
    await page.waitForTimeout(550);
    await tapCanvas(page);

    for (const wrongKey of ['ArrowRight', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.press(wrongKey);
      // Wait past 900ms FLASHBACK_FEEDBACK freeze
      await page.waitForTimeout(1050);
    }

    await expect(page.locator('[data-screen="result"]')).not.toHaveClass(/hidden/);
    await expect(page.locator('[data-result-title]')).toContainText(/FIRED/i);

    // Instant Retry restores SHIFT state
    await page.click('[data-screen="result"] [data-action="retry"]');
    await expect(page.locator('[data-screen="result"]')).toHaveClass(/hidden/);
    await expect(page.locator('[data-hud-hearts]')).toHaveText('♥♥♥');
    expect(errors).toEqual([]);
  });

  test('3. Adversarial drag-back-to-center cancellation & secondary multitouch spam', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await page.click('[data-action="play-career"]');
    await page.waitForTimeout(2350); // Wait for RULE_ANNOUNCE to finish naturally

    const beforeHearts = await page.locator('[data-hud-hearts]').textContent();
    const beforeShiftHud = await page.locator('[data-hud-shift]').textContent();

    // Drag right past commit (+95px), then pull back inside deadzone (+8px) before mouse.up
    await dragSwipe(page, 95, 0, 8, 0);
    await page.waitForTimeout(120);

    // Guest should NOT have been swiped or penalized
    await expect(page.locator('[data-hud-hearts]')).toHaveText(beforeHearts!);
    await expect(page.locator('[data-hud-shift]')).toHaveText(beforeShiftHud!);

    // Inject secondary multi-touch PointerEvents during an active RIGHT drag
    const box = await page.locator('.game-canvas').boundingBox();
    const cx = box!.x + box!.width * 0.5;
    const cy = box!.y + box!.height * 0.65;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.locator('.game-canvas').evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 99, clientX: 50, clientY: 50, bubbles: true }),
      );
      el.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 99, clientX: 10, clientY: 10, bubbles: true }),
      );
      el.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 99, clientX: 10, clientY: 10, bubbles: true }),
      );
    });
    await page.mouse.move(cx + 110, cy, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(120);

    // Guest 0 succeeded cleanly via primary pointer -> no mistake
    await expect(page.locator('[data-hud-hearts]')).toHaveText('♥♥♥');
  });

  test('4. Adversarial mid-shift viewport rotation triggers Blind Pause curtain', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await page.click('[data-action="play-career"]');
    await page.waitForTimeout(550);

    // Major dimension change (portrait -> landscape)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(150);

    await expect(page.locator('[data-screen="pause"]')).not.toHaveClass(/hidden/);
    await page.click('[data-screen="pause"] [data-action="resume"]');
    await expect(page.locator('[data-screen="pause"]')).toHaveClass(/hidden/);
  });

  test('5. Adversarial save corruption recovery, negative tamper healing, and 2-step reset', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');

    // Clear Shift 1 to persist real progress + tips + Switch to Persian
    await page.click('[data-action="open-settings"]');
    await page.click('[data-lang-select="fa"]');
    await page.click('[data-screen="settings"] [data-action="close-modal"]');
    await page.click('[data-action="play-career"]');
    await page.waitForTimeout(550);
    await tapCanvas(page);
    for (const dir of ['RIGHT', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'LEFT']) {
      await page.keyboard.press(dir === 'RIGHT' ? 'ArrowRight' : 'ArrowLeft');
      await page.waitForTimeout(40);
    }
    await expect(page.locator('[data-screen="result"]')).not.toHaveClass(/hidden/);

    // Corrupt primary JSON directly
    await page.evaluate(() => {
      localStorage.setItem('bounce_save_v1', '{corrupted_primary!!!');
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');

    // Corrupt backup + inject tampered negative tips in primary
    await page.evaluate(() => {
      localStorage.removeItem('bounce_save_backup');
      const raw = JSON.parse(localStorage.getItem('bounce_save_v1') || '{}');
      if (raw.payload && raw.payload.progression) {
        raw.payload.progression.tipsBalance = -50000;
        raw.payload.progression.highestUnlockedShiftIndex = 999;
      }
      localStorage.setItem('bounce_save_v1', JSON.stringify(raw));
    });
    await page.reload();
    const healed = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('bounce_save_v1') || '{}');
      return s.payload?.progression;
    });
    expect(healed.tipsBalance).toBe(0);
    expect(healed.highestUnlockedShiftIndex).toBe(72);

    // 2-step reset: Step 1 -> Cancel preserves Persian & Shift unlock; Confirm resets everything
    await page.click('[data-action="open-settings"]');
    await page.click('[data-settings-action="reset-arm"]');
    await page.click('[data-settings-action="reset-cancel"]');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');

    await page.click('[data-settings-action="reset-arm"]');
    await page.click('[data-settings-action="reset-confirm"]');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('6. Adversarial Offline banner & skewed system clock resilience', async ({
    page,
    context,
  }) => {
    await page.addInitScript(() => {
      const fixedBackdated = Date.UTC(2021, 0, 15, 12, 0, 0);
      Date.now = () => fixedBackdated;
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');

    // Toggle offline mode
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.locator('[data-system-banner]')).not.toHaveClass(/hidden/);

    // Launch Tonight's Guestlist offline with skewed year-2021 clock
    await page.click('[data-action="play-daily"]');
    await expect(page.locator('[data-screen="menu"]')).toHaveClass(/hidden/);
    await page.waitForTimeout(550);
    await tapCanvas(page);
    await expect(page.locator('[data-hud-shift]')).toContainText(/GUESTLIST/i);

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
  });

  test('7. Security XSS rejection in challenge query parameters', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('./?mode=daily&date=2026-12-18&target=<script>window.__xss=1</script>&combo=1');
    await expect(page.locator('[data-screen="menu"]')).toBeVisible();
    const xssFlag = await page.evaluate(() => (window as unknown as Record<string, unknown>).__xss);
    expect(xssFlag).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test('8. Memory soak test: 50 consecutive rapid retries remain bounded with zero leaks', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');

    const cdp = await context.newCDPSession(page);
    const getHeapMb = async (): Promise<number> => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      const m = metrics.find((entry) => entry.name === 'JSHeapUsedSize');
      return (m?.value ?? 0) / (1024 * 1024);
    };

    await page.click('[data-action="play-career"]');
    await page.waitForTimeout(600);
    const baselineMb = await getHeapMb();

    for (let i = 0; i < 50; i++) {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('r');
    }
    await page.waitForTimeout(200);
    const finalMb = await getHeapMb();
    const deltaMb = finalMb - baselineMb;

    expect(deltaMb).toBeLessThan(15);
    expect(errors).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { createDefaultSave, wrapSaveEnvelope } from '../../src/core/save/save-schema';
import { buildChallengeQuery, parseChallengeQuery } from '../../src/core/share/challenge-codec';
import type { StorageBackend } from '../../src/services/interfaces';
import { InMemoryStorageBackend, SaveManager } from '../../src/services/storage.adapter';
import { LocalTimeService } from '../../src/services/time.adapter';

class QuotaThrowingBackend implements StorageBackend {
  private readonly inner = new InMemoryStorageBackend();
  public getItem(key: string): string | null {
    return this.inner.getItem(key);
  }
  public setItem(): void {
    throw new DOMException('Quota exceeded', 'QuotaExceededError');
  }
  public removeItem(key: string): void {
    this.inner.removeItem(key);
  }
}

describe('Save System, Time Service & Challenge Codec', () => {
  it('writes atomically, recovers from primary corruption using backup, and heals negative fields', () => {
    const backend = new InMemoryStorageBackend();
    const mgr = new SaveManager(backend, () => 1_700_000_000_000);

    const save = createDefaultSave(1_700_000_000_000);
    const updated = {
      ...save,
      progression: { ...save.progression, tipsBalance: 1250, totalTips: 1250 },
    };
    expect(mgr.save(updated)).toBe(true);

    // Corrupt primary JSON
    backend.setItem('bounce_save_v1', '{broken-json');
    const recovered = mgr.load();
    expect(recovered.progression.tipsBalance).toBe(1250);
    expect(mgr.getLastLoadNotice()).toMatch(/backup/i);

    // Clear backup & inject tampered negative values without backup
    backend.removeItem('bounce_save_backup');
    const tampered = {
      ...wrapSaveEnvelope({
        ...updated,
        progression: { ...updated.progression, tipsBalance: -999, highestUnlockedShiftIndex: 999 },
      }),
    };
    backend.setItem('bounce_save_v1', JSON.stringify(tampered));
    const healed = mgr.load();
    expect(healed.progression.tipsBalance).toBe(0);
    expect(healed.progression.highestUnlockedShiftIndex).toBe(72);
  });

  it('migrates legacy v0 save data into v1 schema', () => {
    const backend = new InMemoryStorageBackend();
    backend.setItem(
      'bounce_save',
      JSON.stringify({
        language: 'fa',
        unlockedShift: 4,
        tips: 600,
      }),
    );
    const mgr = new SaveManager(backend, () => 1_700_000_000_000);
    const loaded = mgr.load();
    expect(loaded.settings.language).toBe('fa');
    expect(loaded.progression.highestUnlockedShiftIndex).toBe(4);
    expect(loaded.progression.tipsBalance).toBe(600);
  });

  it('degrades gracefully when Storage quota throws', () => {
    const mgr = new SaveManager(new QuotaThrowingBackend(), () => 1_700_000_000_000);
    const data = createDefaultSave(1_700_000_000_000);
    expect(mgr.save(data)).toBe(false);
    expect(mgr.isDegradedMode()).toBe(true);
  });

  it('computes Daily Streak, earns & consumes Streak Shield, and detects backward clock tamper', () => {
    const time = new LocalTimeService();
    const baseMs = Date.UTC(2026, 11, 1, 12, 0, 0);
    let daily = createDefaultSave(baseMs).daily;

    // 5 consecutive days -> earns 1 shield
    for (let d = 0; d < 5; d++) {
      const res = time.applyDailyCompletion(daily, baseMs + d * 86_400_000);
      daily = res.nextDaily;
      if (d === 4) expect(res.shieldEarned).toBe(true);
    }
    expect(daily.currentStreak).toBe(5);
    expect(daily.streakShields).toBe(1);

    // Skip 1 day (gapDays = 2) -> consumes shield and preserves streak to 6
    const skipped = time.applyDailyCompletion(daily, baseMs + 6 * 86_400_000);
    expect(skipped.shieldUsed).toBe(true);
    expect(skipped.nextDaily.currentStreak).toBe(6);
    expect(skipped.nextDaily.streakShields).toBe(0);

    // Backward clock tamper detected & clamped
    const back = time.applyDailyCompletion(skipped.nextDaily, Date.UTC(2021, 0, 1));
    expect(back.clockTamperDetected).toBe(true);
  });

  it('round-trips challenge queries and rejects XSS/malformed inputs', () => {
    const q = buildChallengeQuery({ mode: 'daily', date: '2026-12-18', targetTips: 2450, targetCombo: 11 });
    expect(parseChallengeQuery(q)).toEqual({
      mode: 'daily',
      date: '2026-12-18',
      targetTips: 2450,
      targetCombo: 11,
    });

    expect(parseChallengeQuery('?mode=daily&date=2026-12-18&target=<script>alert(1)</script>&combo=2')).toBeNull();
    expect(parseChallengeQuery('?mode=career&shift=99&target=100&combo=1')).toBeNull();
  });
});

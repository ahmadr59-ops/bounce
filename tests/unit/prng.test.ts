import { describe, expect, it } from 'vitest';
import { fnv1a32, fnv1aHex, seedFromDateString } from '../../src/core/prng/hash';
import { createRng } from '../../src/core/prng/mulberry32';

describe('PRNG & Hashing Determinism', () => {
  it('produces consistent FNV-1a 32-bit and hex hashes', () => {
    const a = fnv1a32('bounce:daily:2026-12-18');
    const b = fnv1a32('bounce:daily:2026-12-18');
    const c = fnv1a32('bounce:daily:2026-12-19');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(fnv1aHex('test')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('derives stable date seeds', () => {
    expect(seedFromDateString('2026-12-18')).toBe(seedFromDateString('2026-12-18'));
    expect(seedFromDateString('2026-12-18')).not.toBe(seedFromDateString('2026-12-19'));
  });

  it('produces identical sequences from Mulberry32 with identical seeds', () => {
    const rng1 = createRng(1337);
    const rng2 = createRng(1337);
    const seq1 = Array.from({ length: 20 }, () => rng1.nextInt(0, 1000));
    const seq2 = Array.from({ length: 20 }, () => rng2.nextInt(0, 1000));

    expect(seq1).toEqual(seq2);

    const rng3 = createRng(1338);
    const seq3 = Array.from({ length: 20 }, () => rng3.nextInt(0, 1000));
    expect(seq3).not.toEqual(seq1);
  });
});

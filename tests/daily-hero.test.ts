import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DAILY_HERO_IMAGES, cairoDayNumber, dailyHeroFor } from '../src/lib/dailyHero.ts';

test('every rotation image exists and is webp', () => {
  for (const img of DAILY_HERO_IMAGES) {
    assert.ok(img.src.endsWith('.webp'), img.src);
    assert.ok(existsSync(`public${img.src}`), img.src);
  }
});
test('same image all day in Cairo, new image at Cairo midnight, cycles through every image', () => {
  const a = Date.parse('2026-12-05T00:00:30+02:00'), b = Date.parse('2026-12-05T23:59:30+02:00'), c = Date.parse('2026-12-06T00:00:30+02:00');
  assert.equal(dailyHeroFor(a).src, dailyHeroFor(b).src);
  assert.notEqual(dailyHeroFor(b).src, dailyHeroFor(c).src);
  assert.equal(cairoDayNumber(c) - cairoDayNumber(a), 1);
  const seen = new Set(Array.from({ length: DAILY_HERO_IMAGES.length }, (_, i) => dailyHeroFor(a + i * 86_400_000).src));
  assert.equal(seen.size, DAILY_HERO_IMAGES.length);
});

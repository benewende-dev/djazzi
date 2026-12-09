import { describe, expect, it } from 'vitest';
import { IMAGE_STAGES, imageAspect, imageProgress } from '../assets/image-draft/progress.js';
import { FR } from '../src/i18n/fr.js';

describe('the image draft', () => {
  it('starts at the first draft and climbs without ever claiming it is done', () => {
    expect(imageProgress(0)).toEqual({ percent: 0, label: 'Sketching the first draft' });
    const shares = [2_000, 5_000, 10_000, 20_000, 40_000, 120_000].map((ms) => imageProgress(ms).percent);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(Math.max(...shares)).toBeLessThan(100);
    expect(imageProgress(120_000).label).toBe('Finishing touches');
  });

  it('takes the shape the person asked for, square otherwise', () => {
    expect(imageAspect({ aspectRatio: '16:9' })).toBeCloseTo(16 / 9);
    expect(imageAspect({ aspectRatio: '9:16' })).toBeCloseTo(9 / 16);
    expect(imageAspect({ aspectRatio: 'auto' })).toBe(1);
    expect(imageAspect({})).toBe(1);
    expect(imageAspect(null)).toBe(1);
    expect(imageAspect({ aspectRatio: '100:1' })).toBe(2.5);
  });

  it('says every stage in French', () => {
    for (const { label } of IMAGE_STAGES) expect(FR.exact[label], label).toBeTruthy();
  });
});

import { describe, expect, it, vi } from 'vitest';

// The desktop's price helper (media-credits.ts) on a device in French: what
// translate.ts frenchFormats does at start (decided 29/11/2026, amounts follow
// the device's language, like the dates).
vi.mock('@/lib/say', () => ({ say: (text: string) => text }));
vi.mock('@/lib/usage-reset', () => import('../../../../x/apps/renderer/src/lib/usage-reset.js'));

const { frenchFormats } = await import('../src/i18n/translate.js');
frenchFormats();
const { priceText } = await import('../../../../x/apps/renderer/src/lib/media-credits.js');
const spaces = (s: string) => s.replace(/[  ]/g, ' ');

describe('amounts on a device in French', () => {
  it('writes euros and CFA francs the French way', () => {
    expect(spaces(priceText(500, 'EUR'))).toBe('5 €');
    expect(spaces(priceText(1620, 'EUR'))).toBe('16,20 €');
    expect(spaces(priceText(3280, 'XOF'))).toBe('3 280 F CFA');
  });

  it('turns a number asked in English into French', () => {
    expect(spaces((1234.5).toLocaleString('en-US'))).toBe('1 234,5');
    expect(spaces(new Intl.NumberFormat('en-US').format(13119))).toBe('13 119');
  });
});

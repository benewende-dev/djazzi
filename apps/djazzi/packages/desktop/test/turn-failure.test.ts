import { describe, expect, it, vi } from 'vitest';

// The phone's copies, as brand.mjs places them: the runtime and the desktop's usage-reset.ts.
vi.mock('@/djazzi-i18n/mobile/runtime', () => import('../src/i18n/mobile/runtime.js'));
vi.mock('@/lib/usage-reset', () => import('../../../../x/apps/renderer/src/lib/usage-reset.js'));

const { setLanguage } = await import('../src/i18n/mobile/runtime.js');
const { frenchFormats } = await import('../src/i18n/translate.js');
// What runtime.ts does on a French phone: the dates written in English come out in French.
frenchFormats();
const { quotaFailure, turnFailure } = await import('../assets/mobile/turn-failure.js');

// What the phone receives when the control plane refuses (llm-proxy.ts, 429 quota_reached).
const refusal = (window: 'session' | 'week', resetsAt: string) =>
  `Failed after 3 attempts. Last error: AI_APICallError: Usage limit reached for this ${window} [status 429 — ` +
  JSON.stringify({ error: { code: 'quota_reached', window, resets_at: resetsAt, message: `Usage limit reached for this ${window}` } }) + ']';
const NOW = Date.parse('2026-11-29T14:10:00Z');

describe('a failed turn on the phone', () => {
  it('says the 5-hour session is used up and when it starts over, in French', () => {
    setLanguage('fr');
    expect(quotaFailure(refusal('session', '2026-11-29T18:00:00.000Z'), NOW)).toEqual({
      title: 'Limite de la session de 5 heures atteinte',
      when: 'Elle repart à zéro à 18:00 GMT.',
    });
  });

  it('says the week is used up and the day it renews', () => {
    setLanguage('fr');
    expect(quotaFailure(refusal('week', '2026-12-02T09:00:00.000Z'), NOW)).toEqual({
      title: 'Limite de la semaine atteinte',
      when: 'Elle se renouvelle mercredi 2 déc. à 09:00 GMT.',
    });
  });

  it('is no longer « too many requests »', () => {
    setLanguage('en');
    expect(turnFailure(refusal('week', '2026-12-02T09:00:00.000Z'))).not.toMatch(/too many requests/i);
    expect(turnFailure('Usage limit reached for this session')).toBe('5-hour session limit reached. It starts over within 5 hours.');
  });

  it('leaves a saturated provider as it was', () => {
    setLanguage('en');
    expect(quotaFailure('rate limit [status 429]')).toBeNull();
    expect(turnFailure('Provider is rate-limited [status 429 — {"error":{"code":429}}]')).toBe('Too many requests at once. Please try again in a moment.');
  });
});

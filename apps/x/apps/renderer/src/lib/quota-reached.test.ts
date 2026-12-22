import { describe, expect, it } from 'vitest'
import { isBusyModelError, isServiceRefusal, matchBillingError } from './billing-error'
import { quotaReached, quotaReachedTitle, quotaReachedWhen } from './usage-reset'

// The text that reaches the chat, as core's errorMessage builds it from the
// OpenRouter SDK's error once its retries are spent (checked 29/11/2026
// against @openrouter/ai-sdk-provider 3.0.0 and a 429 shaped like llm-proxy.ts).
const refusal = (window: 'session' | 'week', resetsAt: string) =>
  `Failed after 3 attempts. Last error: AI_APICallError: Usage limit reached for this ${window} [status 429 — ` +
  JSON.stringify({ error: { code: 'quota_reached', window, resets_at: resetsAt, message: `Usage limit reached for this ${window}` } }) + ']'

const NOW = Date.parse('2026-11-29T14:10:00Z')

describe('quotaReached', () => {
  it('reads the session refusal and when it starts over', () => {
    const q = quotaReached(refusal('session', '2026-11-29T18:00:00.000Z'))
    expect(q).toEqual({ window: 'session', resetsAt: '2026-11-29T18:00:00.000Z' })
    expect(quotaReachedTitle(q!.window)).toBe('5-hour session limit reached')
    expect(quotaReachedWhen(q!, NOW)).toBe('It starts over at 18:00 GMT.')
  })

  it('names the day when the session starts over after midnight', () => {
    const q = quotaReached(refusal('session', '2026-11-30T01:30:00.000Z'))!
    expect(quotaReachedWhen(q, Date.parse('2026-11-29T22:00:00Z'))).toBe('It starts over Monday, Nov 30 at 01:30 GMT.')
  })

  it('reads the week refusal and the day it renews', () => {
    const q = quotaReached(refusal('week', '2026-12-02T09:00:00.000Z'))!
    expect(q.window).toBe('week')
    expect(quotaReachedTitle(q.window)).toBe('Weekly limit reached')
    expect(quotaReachedWhen(q, NOW)).toBe('It renews Wednesday, Dec 2 at 09:00 GMT.')
  })

  it('says no time it was not given', () => {
    const session = quotaReached('Usage limit reached for this session')!
    expect(session).toEqual({ window: 'session', resetsAt: undefined })
    expect(quotaReachedWhen(session, NOW)).toBe('It starts over within 5 hours.')
    expect(quotaReachedWhen(quotaReached('Usage limit reached for this week')!, NOW)).toBe('It renews at the end of your week.')
    const bare = quotaReached('{"error":{"code":"quota_reached"}}')!
    expect(quotaReachedTitle(bare.window)).toBe('Usage limit reached')
    expect(quotaReachedWhen(bare, NOW)).toBeUndefined()
  })

  it('does not count down a time already passed (the notice stays in the conversation)', () => {
    expect(quotaReachedWhen(quotaReached(refusal('session', '2026-11-29T12:00:00.000Z'))!, NOW)).toBe('It has started over since then.')
  })

  it('is neither the billing dialog nor a busy model', () => {
    const text = refusal('session', '2026-11-29T18:00:00.000Z')
    expect(matchBillingError(text)).toBeNull()
    expect(isBusyModelError(text)).toBe(false)
  })

  it('leaves a saturated model to its own message', () => {
    const busy = 'Failed after 3 attempts. Last error: AI_APICallError: [Alibaba] qwen/qwen3.8-flash is temporarily rate-limited upstream. [status 429 — {"error":{"code":429}}]'
    expect(quotaReached(busy)).toBeNull()
    expect(isBusyModelError(busy)).toBe(true)
    expect(isServiceRefusal(busy)).toBe(false)
  })

  it('does not call the model busy when our provider account refused (22/12/2026)', () => {
    const refused = 'Failed after 3 attempts. Last error: AI_APICallError: Djazzi cannot answer right now. Please try again in a few minutes. [status 503 — {"error":{"code":"provider_credits"}}]'
    expect(isServiceRefusal(refused)).toBe(true)
    expect(isBusyModelError(refused)).toBe(false)
    expect(quotaReached(refused)).toBeNull()
  })
})

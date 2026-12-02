// DJAZZI(02/12/2026): a person's answer to a pending ask (« Autoriser »,
// « Refuser », an ask-human reply) must never be lost. On 02/12/2026 the
// founder's instance froze for seconds while the agent worked; the click's
// request failed or hung, the card did not change, and a second click came
// back as an error. An answer is now sent again after a transient failure,
// and an answer the turn already holds counts as delivered: the first
// request landed during the freeze, or the phone answered first.

/** Waits before each new attempt; three retries cover a ~7 s freeze. */
export const ANSWER_RETRY_DELAYS_MS = [1_000, 2_000, 4_000]

/**
 * The runtime's words when the answer matches nothing pending anymore
 * (packages/core runtime/turns/runtime.ts applyInput, advance): the decision
 * is already recorded, or the turn is over. Sending again cannot help.
 */
const ALREADY_SETTLED = /no pending permission|no pending async tool call|is terminal; input rejected/

export function isAlreadySettled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return ALREADY_SETTLED.test(message)
}

/** `settled`: the turn already had an answer, so the screen is behind and should be read again. */
export type Delivery = 'delivered' | 'settled'

export async function deliverAnswer(
  send: () => Promise<void>,
  delaysMs: readonly number[] = ANSWER_RETRY_DELAYS_MS,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Delivery> {
  for (let attempt = 0; ; attempt++) {
    try {
      await send()
      return 'delivered'
    } catch (error) {
      if (isAlreadySettled(error)) return 'settled'
      if (attempt >= delaysMs.length) throw error
      await sleep(delaysMs[attempt])
    }
  }
}

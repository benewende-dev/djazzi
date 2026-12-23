const FIRST_DELAY_MS = 2_000
const MAX_DELAY_MS = 30_000

/**
 * Asks again, less and less often, until `ask` answers (resolves true). For
 * what the window must end up knowing: a server that starts fails a question
 * or two, and nobody asks them again (Djazzi, 23/12/2026). Returns the stop.
 */
export function askUntilAnswered(ask: () => Promise<boolean>): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let delay = FIRST_DELAY_MS
  const turn = async () => {
    if ((await ask()) || stopped) return
    timer = setTimeout(() => void turn(), delay)
    delay = Math.min(delay * 2, MAX_DELAY_MS)
  }
  void turn()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

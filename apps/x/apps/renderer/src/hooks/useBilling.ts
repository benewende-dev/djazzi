import { useState, useEffect, useCallback, useRef } from 'react'
import type { BillingInfo } from '@x/shared/dist/billing.js'
import { askUntilAnswered } from '@/lib/ask-until-answered'

/**
 * The account and its plan. `connected` is null while unknown
 * (use-rowboat-connection): what is on screen stays as it is.
 *
 * DJAZZI(23/12/2026): a failed read keeps what was known and is asked again,
 * on its own and when the server is back. Read only once, the account stayed "?"
 * until the next launch.
 *
 * `onFailed` asks the connection again: a read refused because the session
 * expired is what marks it so (core auth/tokens.ts), and nothing announces it.
 */
export function useBilling(connected: boolean | null, onFailed?: () => void) {
  const [billing, setBilling] = useState<BillingInfo | null>(null)
  // When the numbers on screen were read, for « Last updated ».
  const [loadedAt, setLoadedAt] = useState(() => Date.now())
  const [isLoading, setIsLoading] = useState(false)
  // The latest question: an answer to an older one, or to one asked before a
  // sign-out, is dropped.
  const latest = useRef(0)

  /** False when nothing new came of it: the read failed, or a newer one replaced it. */
  const refresh = useCallback(async (): Promise<boolean> => {
    if (!connected) return true
    const id = ++latest.current
    setIsLoading(true)
    try {
      const result = await window.ipc.invoke('billing:getInfo', null)
      if (id === latest.current) {
        setBilling(result)
        setLoadedAt(Date.now())
      }
      return id === latest.current
    } catch (error) {
      console.error('Failed to fetch billing info:', error)
      if (id === latest.current) onFailed?.()
      return false
    } finally {
      if (id === latest.current) setIsLoading(false)
    }
  }, [connected, onFailed])

  useEffect(() => {
    if (connected === null) return
    if (!connected) {
      latest.current++
      setBilling(null)
      setIsLoading(false)
      return
    }
    let stop = askUntilAnswered(refresh)
    const again = () => {
      stop()
      stop = askUntilAnswered(refresh)
    }
    // A sign-in may be another account's: `connected` alone does not change.
    const offs = [window.ipc.on('server:resync', again), window.ipc.on('oauth:didConnect', again)]
    return () => {
      stop()
      for (const off of offs) off()
    }
  }, [connected, refresh])

  return { billing, loadedAt, isLoading, refresh }
}

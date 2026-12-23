import { useCallback, useEffect, useRef, useState } from 'react'
import { askUntilAnswered } from '@/lib/ask-until-answered'

/**
 * The cloud gateway refuses this computer (control gateway.ts): its device was
 * removed (401), the account suspended (403), no instance (409). An answer,
 * unlike a server that starts: asking again would say « Connecting… » for ever.
 * Main's forwarder only passes the status in its message (rpc-forwarder.ts).
 */
const refused = (error: unknown) => /failed with status (401|403|409)\b/.test(error instanceof Error ? error.message : String(error))

/**
 * Whether the person is signed in, as the server says it. `connected` is null
 * until it has said so: a server still starting, or a question that failed,
 * is not a signed-out person (Djazzi, 23/12/2026: the app offered to sign in
 * again while the session was there). Asked again on a sign-in, when the
 * server is back, and on its own while it does not answer.
 */
export function useRowboatConnection(active = true) {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [hasOauthError, setHasOauthError] = useState(false)
  const stop = useRef(() => {})

  const refresh = useCallback(() => {
    stop.current()
    let live = true
    const cease = askUntilAnswered(async () => {
      try {
        const { config } = await window.ipc.invoke('oauth:getState', null)
        if (!live) return true
        setConnected(config?.rowboat?.connected ?? false)
        setHasOauthError(Object.values(config ?? {}).some((entry) => Boolean(entry?.error)))
        return true
      } catch (error) {
        console.error('Failed to fetch OAuth state:', error)
        if (!refused(error)) return false
        if (live) setConnected(false)
        return true
      }
    })
    stop.current = () => { live = false; cease() }
  }, [])

  useEffect(() => {
    if (!active) return
    refresh()
    const offs = [
      window.ipc.on('oauth:didConnect', ({ provider, success, error }) => {
        // A sign-out (a failed sign-in says why) is its own answer: joined to an
        // instance, the question would go to the instance, which stays signed in.
        if (provider !== 'rowboat' || success || error) return refresh()
        stop.current()
        setConnected(false)
      }),
      window.ipc.on('server:resync', refresh),
    ]
    return () => {
      stop.current()
      for (const off of offs) off()
    }
  }, [active, refresh])

  return { connected, hasOauthError, setConnected, recheck: refresh }
}

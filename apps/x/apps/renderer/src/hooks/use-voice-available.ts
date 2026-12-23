import { useEffect, useState } from 'react'

/**
 * Whether voice input (push-to-talk STT) is configured: a local Deepgram key
 * or a connected Rowboat account. The same probe App runs for the assistant
 * composer's mic button, re-checked when sign-in state changes.
 */
export function useVoiceInputAvailable(): boolean {
    const [available, setAvailable] = useState(false)
    useEffect(() => {
        let disposed = false
        const probe = () => {
            void Promise.all([
                window.ipc.invoke('voice:getConfig', null),
                window.ipc.invoke('oauth:getState', null),
            ]).then(([config, oauthState]) => {
                if (disposed) return
                const rowboatConnected = oauthState.config?.rowboat?.connected ?? false
                setAvailable(!!config.deepgram || rowboatConnected)
            }).catch(() => {
                // No answer is not « no voice »: what was known stays.
            })
        }
        probe()
        const off = window.ipc.on('oauth:didConnect', probe)
        // DJAZZI(23/12/2026): a question asked while the server started read as « no voice ».
        const offResync = window.ipc.on('server:resync', probe)
        return () => {
            disposed = true
            off()
            offResync()
        }
    }, [])
    return available
}

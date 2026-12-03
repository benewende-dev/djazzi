import { useState } from 'react'
import { CheckIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

// DJAZZI(29/11/2026): no browser opens on its own for a Composio sign-in. The
// person picks one of the browsers installed on this machine (core
// auth/browsers.ts, through Electron main); an ad blocker in the default one
// may cut the consent page. The link can also be copied, and where no browser
// can be listed (the web app), the page opens in a new tab.

const TOAST_ID = 'composio-connect-link'

export interface InstalledBrowser {
  id: string
  name: string
}

async function listBrowsers(): Promise<InstalledBrowser[]> {
  try {
    const result = await window.ipc.invoke('shell:listBrowsers', {})
    return result.browsers
  } catch {
    return []
  }
}

function copyLink(url: string): void {
  void navigator.clipboard.writeText(url).then(
    () => toast.success('Link copied'),
    () => toast.error('Could not copy link'),
  )
}

export function ConnectBrowserPicker({ url, browsers }: { url: string; browsers: InstalledBrowser[] }) {
  const [opened, setOpened] = useState<string | null>(null)

  const open = async (id: string) => {
    try {
      const result = await window.ipc.invoke('shell:openInBrowser', { id, url })
      if (result.ok) {
        setOpened(id)
        return
      }
    } catch {
      // reported below
    }
    toast.error('Could not open this browser')
  }

  return (
    <div className="w-[356px] rounded-xl border border-border/60 bg-popover/90 p-4 text-popover-foreground shadow-xl shadow-black/10 backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Choose a browser to sign in</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            The sign-in page opens in the browser you pick.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={() => toast.dismiss(TOAST_ID)}
        >
          <XIcon className="size-3.5" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {browsers.length > 0 ? (
          browsers.map((browser) => (
            <Button key={browser.id} size="sm" variant={opened === browser.id ? 'default' : 'outline'} onClick={() => void open(browser.id)}>
              {opened === browser.id && <CheckIcon className="size-3.5" />}
              {browser.name}
            </Button>
          ))
        ) : (
          <Button size="sm" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            Open sign-in page
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => copyLink(url)}>
          Copy link
        </Button>
      </div>
    </div>
  )
}

// DJAZZI(03/12/2026, review of PR #215): the picker no longer times out, so
// it closes itself once Composio reports the account, whichever screen
// started the sign-in. `pending` is the link being offered: a dismiss that
// lands while the browsers are still being listed wins, and the picker never
// shows up after it.
let pending: string | null = null
let stopListening: (() => void) | null = null

function listenForConnection(): void {
  stopListening?.()
  stopListening = null
  try {
    if (typeof window.ipc?.on === 'function') {
      stopListening = window.ipc.on('composio:didConnect', () => dismissConnectLinkHelp())
    }
  } catch {
    // the web app has no IPC events: the person closes the picker
  }
}

export function showConnectLinkHelp(redirectUrl: string | undefined): void {
  if (!redirectUrl) return
  pending = redirectUrl
  listenForConnection()
  void listBrowsers().then((browsers) => {
    if (pending !== redirectUrl) return
    toast.custom(() => <ConnectBrowserPicker url={redirectUrl} browsers={browsers} />, {
      id: TOAST_ID,
      duration: Infinity,
    })
  })
}

export function dismissConnectLinkHelp(): void {
  pending = null
  stopListening?.()
  stopListening = null
  toast.dismiss(TOAST_ID)
}

import { useState } from 'react'
import { CheckIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

// DJAZZI(29/11/2026): no browser is imposed for a Composio sign-in. The
// person picks one of the browsers installed on this machine (core
// auth/browsers.ts, through Electron main); an ad blocker in the default one
// may cut the consent page. The link can also be copied, and where no browser
// can be listed (the web app), the page opens in a new tab.
// DJAZZI(04/12/2026): the founder wants a click on « Connecter » to open the
// browser. The browser picked last time is remembered on this computer and
// opens at once; the picker then only offers another one or the link. The
// first sign-in still asks, so no browser is chosen for the person.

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

const REMEMBERED = 'djazzi.connectBrowser.v1'

function rememberedBrowser(): string | null {
  try {
    return localStorage.getItem(REMEMBERED)
  } catch {
    return null
  }
}

function remember(id: string): void {
  try {
    localStorage.setItem(REMEMBERED, id)
  } catch {
    // private storage off: the person picks again next time
  }
}

async function openIn(id: string, url: string): Promise<boolean> {
  try {
    const result = await window.ipc.invoke('shell:openInBrowser', { id, url })
    return result.ok
  } catch {
    return false
  }
}

function copyLink(url: string): void {
  void navigator.clipboard.writeText(url).then(
    () => toast.success('Link copied'),
    () => toast.error('Could not copy link'),
  )
}

export function ConnectBrowserPicker({ url, browsers, openedIn = null }: { url: string; browsers: InstalledBrowser[]; openedIn?: string | null }) {
  const [opened, setOpened] = useState<string | null>(openedIn)

  const open = async (id: string) => {
    if (await openIn(id, url)) {
      remember(id)
      setOpened(id)
      return
    }
    toast.error('Could not open this browser')
  }

  // DJAZZI(04/12/2026): pointer-events-auto, because an open Radix dialog
  // (Settings › Connections) sets pointer-events:none on <body>, and sonner
  // gives its toasts nothing back: the browsers could not be clicked.
  return (
    <div data-connect-picker className="pointer-events-auto w-[356px] rounded-xl border border-border/60 bg-popover/90 p-4 text-popover-foreground shadow-xl shadow-black/10 backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{opened ? 'Sign-in page opened' : 'Choose a browser to sign in'}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            {opened ? 'Not loading? Open it in another browser.' : 'The sign-in page opens in the browser you pick.'}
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
      stopListening = window.ipc.on('composio:didConnect', (event) => {
        // DJAZZI(04/12/2026): the person is left on the browser's « C'est
        // connecté » page; the app comes back to the front by itself. Only on
        // success, and only while a sign-in from this picker is waiting.
        if (pending && event?.success) void window.ipc.invoke('app:focusMainWindow', null).catch(() => {})
        dismissConnectLinkHelp()
      })
    }
  } catch {
    // the web app has no IPC events: the person closes the picker
  }
}

export function showConnectLinkHelp(redirectUrl: string | undefined): void {
  if (!redirectUrl) return
  pending = redirectUrl
  listenForConnection()
  void (async () => {
    const browsers = await listBrowsers()
    if (pending !== redirectUrl) return
    const last = rememberedBrowser()
    const openedIn = last && browsers.some((b) => b.id === last) && (await openIn(last, redirectUrl)) ? last : null
    if (pending !== redirectUrl) return
    toast.custom(() => <ConnectBrowserPicker url={redirectUrl} browsers={browsers} openedIn={openedIn} />, {
      id: TOAST_ID,
      duration: Infinity,
    })
  })()
}

export function dismissConnectLinkHelp(): void {
  pending = null
  stopListening?.()
  stopListening = null
  toast.dismiss(TOAST_ID)
}

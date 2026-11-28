import { toast } from 'sonner'

// DJAZZI(28/11/2026): a Composio consent page opens in Safari (Mac) or Edge
// (Windows), not the default browser, whose ad blocker may cut it (core
// auth/system-browser.ts). Say where it opens, and keep the link at hand to
// open it elsewhere.

const TOAST_ID = 'composio-connect-link'

function systemBrowser(): 'safari' | 'edge' | null {
  const platform = typeof navigator === 'undefined' ? '' : navigator.userAgent
  if (/Mac OS X|Macintosh/.test(platform)) return 'safari'
  if (/Windows/.test(platform)) return 'edge'
  return null
}

export function showConnectLinkHelp(redirectUrl: string | undefined): void {
  if (!redirectUrl) return
  const options = {
    id: TOAST_ID,
    duration: 20_000,
    description: 'Not loading? Copy the link and open it in another browser.',
    action: {
      label: 'Copy link',
      onClick: () => {
        void navigator.clipboard.writeText(redirectUrl).then(
          () => toast.success('Link copied'),
          () => toast.error('Could not copy link'),
        )
      },
    },
  }
  const browser = systemBrowser()
  if (browser === 'safari') toast('The sign-in page opens in Safari', options)
  else if (browser === 'edge') toast('The sign-in page opens in Edge', options)
  else toast('The sign-in page opens in your browser', options)
}

export function dismissConnectLinkHelp(): void {
  toast.dismiss(TOAST_ID)
}

import { afterEach, describe, expect, it, vi } from 'vitest'

// DJAZZI(28/11/2026): where the consent page opens, and its link at hand.

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
import { showConnectLinkHelp } from './connect-link-help'

const link = 'https://connect.composio.dev/link/lk_1'

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('showConnectLinkHelp', () => {
  it('says the page opens in Safari on a Mac, and copies the link on demand', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', clipboard: { writeText } })
    showConnectLinkHelp(link)
    expect(toast).toHaveBeenCalledWith('The sign-in page opens in Safari', expect.objectContaining({ id: 'composio-connect-link' }))
    const options = toast.mock.calls[0]![1] as { action: { label: string; onClick: () => void } }
    expect(options.action.label).toBe('Copy link')
    options.action.onClick()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Link copied'))
    expect(writeText).toHaveBeenCalledWith(link)
  })

  it('names Edge on Windows', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', clipboard: { writeText: vi.fn() } })
    showConnectLinkHelp(link)
    expect(toast.mock.calls[0]![0]).toBe('The sign-in page opens in Edge')
  })

  it('says nothing without a link', () => {
    showConnectLinkHelp(undefined)
    expect(toast).not.toHaveBeenCalled()
  })
})

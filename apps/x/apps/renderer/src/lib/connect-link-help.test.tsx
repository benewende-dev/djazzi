import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// DJAZZI(29/11/2026): the person picks the browser a sign-in page opens in.
// DJAZZI(04/12/2026): the browser picked last time opens at once.

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), dismiss: vi.fn(), custom: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
import { ConnectBrowserPicker, dismissConnectLinkHelp, showConnectLinkHelp } from './connect-link-help'

const link = 'https://connect.composio.dev/link/lk_1'
const browsers = [{ id: 'safari', name: 'Safari' }, { id: 'comet', name: 'Comet' }]

function stubIpc(handler: (channel: string, args: unknown) => unknown) {
  const invoke = vi.fn(async (channel: string, args: unknown) => handler(channel, args))
  vi.stubGlobal('ipc', { invoke })
  ;(window as unknown as { ipc: unknown }).ipc = { invoke }
  return invoke
}

// The browser remembered on this computer, in a store of its own per test.
beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('showConnectLinkHelp', () => {
  it('asks which browser to use, with no browser opened on its own', async () => {
    const invoke = stubIpc((channel) => (channel === 'shell:listBrowsers' ? { browsers } : { ok: true }))
    showConnectLinkHelp(link)
    await waitFor(() => expect(toast.custom).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ id: 'composio-connect-link', duration: Infinity })))
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('shell:listBrowsers', {})
  })

  it('opens the browser picked last time at once', async () => {
    localStorage.setItem('djazzi.connectBrowser.v1', 'comet')
    const invoke = stubIpc((channel) => (channel === 'shell:listBrowsers' ? { browsers } : { ok: true }))
    showConnectLinkHelp(link)
    await waitFor(() => expect(toast.custom).toHaveBeenCalled())
    expect(invoke).toHaveBeenCalledWith('shell:openInBrowser', { id: 'comet', url: link })
  })

  it('asks again when the remembered browser is gone', async () => {
    localStorage.setItem('djazzi.connectBrowser.v1', 'arc')
    const invoke = stubIpc((channel) => (channel === 'shell:listBrowsers' ? { browsers } : { ok: true }))
    showConnectLinkHelp(link)
    await waitFor(() => expect(toast.custom).toHaveBeenCalled())
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('closes itself once the account is connected', async () => {
    let onConnect: ((event: unknown) => void) | undefined
    const off = vi.fn()
    const invoke = vi.fn(async () => ({ browsers }))
    const ipc = { invoke, on: vi.fn((_channel: string, handler: (event: unknown) => void) => { onConnect = handler; return off }) }
    vi.stubGlobal('ipc', ipc)
    ;(window as unknown as { ipc: unknown }).ipc = ipc
    showConnectLinkHelp(link)
    expect(ipc.on).toHaveBeenCalledWith('composio:didConnect', expect.any(Function))
    onConnect!({ toolkitSlug: 'gmail', success: true })
    expect(invoke).toHaveBeenCalledWith('app:focusMainWindow', null)
    expect(toast.dismiss).toHaveBeenCalledWith('composio-connect-link')
    expect(off).toHaveBeenCalled()
  })

  it('stays in the browser when the connection failed', async () => {
    let onConnect: ((event: unknown) => void) | undefined
    const invoke = vi.fn(async () => ({ browsers }))
    const ipc = { invoke, on: vi.fn((_channel: string, handler: (event: unknown) => void) => { onConnect = handler; return vi.fn() }) }
    vi.stubGlobal('ipc', ipc)
    ;(window as unknown as { ipc: unknown }).ipc = ipc
    showConnectLinkHelp(link)
    onConnect!({ toolkitSlug: 'gmail', success: false, error: 'denied' })
    expect(invoke).not.toHaveBeenCalledWith('app:focusMainWindow', null)
  })

  it('never shows up after being dismissed while the browsers are listed', async () => {
    let answer: (value: unknown) => void = () => {}
    const invoke = vi.fn(() => new Promise((resolve) => { answer = resolve }))
    vi.stubGlobal('ipc', { invoke })
    ;(window as unknown as { ipc: unknown }).ipc = { invoke }
    showConnectLinkHelp(link)
    dismissConnectLinkHelp()
    answer({ browsers })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(toast.custom).not.toHaveBeenCalled()
  })

  it('says nothing without a link', () => {
    showConnectLinkHelp(undefined)
    expect(toast.custom).not.toHaveBeenCalled()
  })
})

describe('ConnectBrowserPicker', () => {
  it('opens the page in the browser picked', async () => {
    const invoke = stubIpc(() => ({ ok: true }))
    render(<ConnectBrowserPicker url={link} browsers={browsers} />)
    fireEvent.click(screen.getByRole('button', { name: 'Comet' }))
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('shell:openInBrowser', { id: 'comet', url: link }))
    expect(toast.error).not.toHaveBeenCalled()
    await waitFor(() => expect(localStorage.getItem('djazzi.connectBrowser.v1')).toBe('comet'))
    expect(screen.getByText('Sign-in page opened')).toBeTruthy()
  })

  it('says when the browser could not be opened', async () => {
    stubIpc(() => ({ ok: false, error: 'browser not found' }))
    render(<ConnectBrowserPicker url={link} browsers={browsers} />)
    fireEvent.click(screen.getByRole('button', { name: 'Safari' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not open this browser'))
  })

  it('stays clickable over an open dialog', () => {
    // Radix sets pointer-events:none on <body> while Settings is open.
    const { container } = render(<ConnectBrowserPicker url={link} browsers={browsers} />)
    expect(container.querySelector('[data-connect-picker]')?.className).toContain('pointer-events-auto')
  })

  it('copies the link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    render(<ConnectBrowserPicker url={link} browsers={browsers} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Link copied'))
    expect(writeText).toHaveBeenCalledWith(link)
  })

  it('opens a new tab where no browser can be listed (web app)', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    render(<ConnectBrowserPicker url={link} browsers={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open sign-in page' }))
    expect(open).toHaveBeenCalledWith(link, '_blank', 'noopener,noreferrer')
  })
})

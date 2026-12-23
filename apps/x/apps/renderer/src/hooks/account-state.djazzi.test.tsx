import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BillingInfo } from '@x/shared/dist/billing.js'
import { useBilling } from './useBilling'
import { useRowboatConnection } from './use-rowboat-connection'
import { useConnectors } from './useConnectors'
import { useVoiceInputAvailable } from './use-voice-available'

// DJAZZI(23/12/2026): a server slow to start is not a signed-out person. The
// app offered to sign in again while the session was there, and the account
// stayed "?" until the next launch.

type Answer = () => Promise<unknown>
const answers: Record<string, Answer | undefined> = {}
const listeners = new Map<string, Set<(event: unknown) => void>>()
const invoke = vi.fn((channel: string) => (answers[channel] ?? down)())
const emit = async (channel: string, event: unknown = {}) => {
  await act(async () => { for (const l of listeners.get(channel) ?? []) l(event) })
}
const wait = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const asked = (channel: string) => invoke.mock.calls.filter(([c]) => c === channel).length

const signedIn = { config: { rowboat: { connected: true } } }
const signedOut = { config: { rowboat: { connected: false } } }
const info = (userEmail: string) => ({ userEmail }) as BillingInfo
const down: Answer = () => Promise.reject(new Error('instance_waking'))

function Account() {
  const { connected, recheck } = useRowboatConnection()
  const { billing } = useBilling(connected, recheck)
  return <p>{connected === null ? 'unknown' : connected ? 'in' : 'out'} {billing?.userEmail ?? 'nobody'}</p>
}
const shown = () => screen.getByText(/./).textContent

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  invoke.mockClear()
  for (const channel of Object.keys(answers)) delete answers[channel]
  listeners.clear()
  ;(window as unknown as { ipc: unknown }).ipc = {
    invoke,
    on: (channel: string, listener: (event: unknown) => void) => {
      const set = listeners.get(channel) ?? new Set()
      listeners.set(channel, set.add(listener))
      return () => set.delete(listener)
    },
  }
  answers['oauth:getState'] = async () => signedIn
  answers['billing:getInfo'] = async () => info('awa@example.com')
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('the account while the server starts', () => {
  it('is unknown, not signed out, until the server answers', async () => {
    let answer: (v: unknown) => void = () => {}
    answers['oauth:getState'] = () => new Promise((r) => { answer = r })
    render(<Account />)
    await wait(60_000)
    expect(shown()).toBe('unknown nobody')
    await act(async () => answer(signedIn))
    expect(shown()).toBe('in awa@example.com')
  })

  it('stays unknown when the question fails, and asks again on its own', async () => {
    answers['oauth:getState'] = down
    render(<Account />)
    await wait(0)
    expect(shown()).toBe('unknown nobody')
    answers['oauth:getState'] = async () => signedIn
    await wait(2_000)
    expect(shown()).toBe('in awa@example.com')
  })

  it('says signed out only when the server says so', async () => {
    answers['oauth:getState'] = async () => signedOut
    render(<Account />)
    await wait(0)
    expect(shown()).toBe('out nobody')
    expect(asked('billing:getInfo')).toBe(0)
  })

  it('keeps what it knew when a later question fails', async () => {
    render(<Account />)
    await wait(0)
    answers['oauth:getState'] = down
    answers['billing:getInfo'] = down
    await emit('server:resync')
    expect(shown()).toBe('in awa@example.com')
  })

  it('reads the account again after a failure, without a relaunch', async () => {
    answers['billing:getInfo'] = down
    render(<Account />)
    await wait(0)
    expect(shown()).toBe('in nobody')
    answers['billing:getInfo'] = async () => info('awa@example.com')
    await wait(2_000)
    expect(shown()).toBe('in awa@example.com')
  })

  it('reads the account again when the server is back', async () => {
    answers['billing:getInfo'] = down
    render(<Account />)
    await wait(0)
    answers['billing:getInfo'] = async () => info('awa@example.com')
    await emit('server:resync')
    expect(shown()).toBe('in awa@example.com')
  })

  it('forgets the account on sign-out, even with an answer still on its way', async () => {
    let answer: (v: unknown) => void = () => {}
    answers['billing:getInfo'] = () => new Promise((r) => { answer = r })
    render(<Account />)
    await wait(0)
    answers['oauth:getState'] = async () => signedOut
    await emit('oauth:didConnect', { provider: 'rowboat', success: false })
    await act(async () => answer(info('awa@example.com')))
    expect(shown()).toBe('out nobody')
  })

  it.each([401, 403, 409])('reads a refusal of this computer (%i) as signed out, and does not insist', async (status) => {
    answers['oauth:getState'] = () => Promise.reject(new Error(`Error invoking remote method 'oauth:getState': Error: rpc oauth:getState failed with status ${status}`))
    render(<Account />)
    await wait(60_000)
    expect(shown()).toBe('out nobody')
    expect(asked('oauth:getState')).toBe(1)
  })

  it('takes a sign-out at its word: the instance, asked, would still say signed in', async () => {
    render(<Account />)
    await wait(0)
    await emit('oauth:didConnect', { provider: 'rowboat', success: false })
    expect(shown()).toBe('out nobody')
  })

  it('does not take a sign-in that failed for a sign-out', async () => {
    render(<Account />)
    await wait(0)
    await emit('oauth:didConnect', { provider: 'rowboat', success: false, error: 'Sign-in was cancelled in the browser.' })
    expect(shown()).toBe('in awa@example.com')
  })

  it('notices a session that expired while reading the account', async () => {
    answers['billing:getInfo'] = async () => {
      answers['oauth:getState'] = async () => signedOut
      throw new Error('Your session has expired. Sign in again.')
    }
    render(<Account />)
    await wait(0)
    expect(shown()).toBe('out nobody')
  })

  it('goes on asking when the answer it had was replaced by a read that failed', async () => {
    let first: (v: unknown) => void = () => {}
    answers['billing:getInfo'] = () => new Promise((r) => { first = r })
    const { result } = renderHook(() => useBilling(true))
    await wait(0)
    answers['billing:getInfo'] = down
    await act(async () => { await result.current.refresh() })
    await act(async () => first(info('old@example.com')))
    expect(result.current.billing).toBeNull()
    answers['billing:getInfo'] = async () => info('awa@example.com')
    await wait(2_000)
    expect(result.current.billing?.userEmail).toBe('awa@example.com')
  })

  it('asks less and less often, and stops once closed or answered', async () => {
    answers['oauth:getState'] = down
    const { unmount } = render(<Account />)
    await wait(10 * 60_000)
    expect(asked('oauth:getState')).toBeLessThan(30)
    unmount()
    const before = asked('oauth:getState')
    await wait(5 * 60_000)
    expect(asked('oauth:getState')).toBe(before)
  })
})

describe('what is asked again when the server is back', () => {
  function Voice() { return <p>{useVoiceInputAvailable() ? 'voice' : 'no voice'}</p> }

  it('voice comes with the answer, and a failed question does not take it away', async () => {
    answers['voice:getConfig'] = async () => ({})
    answers['oauth:getState'] = down
    render(<Voice />)
    await wait(0)
    expect(shown()).toBe('no voice')
    answers['oauth:getState'] = async () => signedIn
    await emit('server:resync')
    expect(shown()).toBe('voice')
    answers['oauth:getState'] = down
    await emit('server:resync')
    expect(shown()).toBe('voice')
  })

  const serve = () => {
    answers['oauth:list-providers'] = async () => ({ providers: ['google'] })
    answers['oauth:getState'] = async () => ({ config: { google: { connected: true } } })
    answers['knowledgeSources:getConfig'] = async () => ({ sources: [{ id: 'slack', enabled: true, scopes: [{ type: 'channel', id: 'c', name: '#saved' }] }] })
  }

  it('connections come back after a failed start', async () => {
    const { result } = renderHook(() => useConnectors(true))
    await wait(0)
    expect(result.current.providers).toEqual([])
    serve()
    await emit('server:resync')
    await wait(0)
    expect(result.current.providerStates.google?.isConnected).toBe(true)
  })

  it('a short drop leaves the Slack channels being typed', async () => {
    serve()
    const { result } = renderHook(() => useConnectors(true))
    await wait(0)
    expect(result.current.slackKnowledgeChannels).toBe('#saved')
    act(() => result.current.setSlackKnowledgeChannels('#being-typed'))
    await emit('server:resync')
    await wait(0)
    expect(result.current.slackKnowledgeChannels).toBe('#being-typed')
  })
})
